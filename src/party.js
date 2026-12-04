/* 局域网组队：渲染进程侧的房间状态与事件分发
 * ---------------------------------------------------------------
 * 真正的 UDP socket 在主进程（main-net.js），这里只做三件事：
 *   1. 把队伍状态（谁在队里、第几关、BOSS 状态）维护成 RPG.Party.state；
 *   2. 把主机指令转成战斗场景动作（同步关卡 / 全员阵亡退回）；
 *   3. 负责定时上报自己的血量、倒下状态。
 *
 * 金币、掉落、背包一律本地结算，不经过网络。
 */
(function () {
  const RPG = (window.RPG = window.RPG || {});
  const api = window.rpgAPI || {};

  const state = {
    role: 'none', // none | host | client
    roomId: '',
    roomName: '',
    hostId: '',
    stage: 1,
    boss: false,
    players: [],
    selfId: '',
    maxPlayers: 4,
    localIp: '',
    scanning: false,
    lastRoomList: [],
    error: ''
  };

  const listeners = {}; // event -> [fn]
  let updateTimer = null;

  function on(evt, fn) {
    if (typeof fn !== 'function') return () => {};
    (listeners[evt] = listeners[evt] || []).push(fn);
    return () => {
      listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn);
    };
  }

  function emit(evt, payload) {
    (listeners[evt] || []).slice().forEach((fn) => {
      try {
        fn(payload);
      } catch (e) {
        console.error('[party] 监听器出错', e);
      }
    });
  }

  function applyRoom(room) {
    if (!room) return;
    state.role = room.role || 'none';
    state.roomId = room.roomId || '';
    state.roomName = room.roomName || '';
    state.hostId = room.hostId || '';
    state.stage = Number(room.stage) || 1;
    state.boss = !!room.boss;
    state.players = (Array.isArray(room.players) ? room.players : []).map((p) => ({
      ...p,
      isHost: p.id === room.hostId,
      isSelf: p.id === (room.selfId || state.selfId)
    }));
    state.selfId = room.selfId || state.selfId || '';
    state.maxPlayers = Number(room.maxPlayers) || 4;
    state.localIp = room.localIp || state.localIp || '';
    emit('room', getState());
  }

  function getState() {
    return {
      role: state.role,
      roomId: state.roomId,
      roomName: state.roomName,
      hostId: state.hostId,
      selfId: state.selfId,
      stage: state.stage,
      boss: state.boss,
      players: state.players,
      maxPlayers: state.maxPlayers,
      localIp: state.localIp,
      scanning: state.scanning,
      rooms: state.lastRoomList,
      error: state.error
    };
  }

  function meId() {
    return state.selfId || '';
  }

  function isInRoom() {
    return state.role === 'host' || state.role === 'client';
  }
  function isHost() {
    return state.role === 'host';
  }
  function isClient() {
    return state.role === 'client';
  }

  function selfInfo() {
    const s = RPG.state || {};
    return {
      name: s.playerName || '无名侠客',
      character: s.characterId || '',
      level: s.level || 1,
      power: RPG.Stats ? RPG.Stats.powerFor(s.level || 1) : 0,
      hp: Math.round(s.hp || 0),
      maxHp: RPG.Stats ? RPG.Stats.maxHpFor(s.level || 1) : 1
    };
  }

  // ---------- 对外操作 ----------
  async function createRoom() {
    if (!api.netCreate) return { ok: false, error: '当前版本不支持组队' };
    // 注意别再写 name: state.roomName（那会把玩家名覆盖成空值，房间和成员列表就变「无名侠客」了）
    const r = await api.netCreate({ ...selfInfo(), roomName: state.roomName || undefined });
    if (r && r.ok) applyRoom(r.room);
    else state.error = (r && r.error) || '创建房间失败';
    emit('room', getState());
    return r;
  }

  async function scan() {
    if (!api.netScan) return { ok: false, error: '当前版本不支持组队' };
    state.scanning = true;
    state.lastRoomList = [];
    emit('room', getState());
    const r = await api.netScan();
    state.scanning = false;
    if (r && r.ok) state.lastRoomList = r.rooms || [];
    else state.error = (r && r.error) || '扫描失败';
    emit('room', getState());
    return r;
  }

  async function join(room) {
    if (!room || !api.netJoin) return { ok: false, error: '房间信息不完整' };
    const r = await api.netJoin({ ...selfInfo(), address: room.address, port: room.port });
    if (r && r.ok) applyRoom(r.room);
    else state.error = (r && r.error) || '加入失败';
    emit('room', getState());
    return r;
  }

  async function leave() {
    if (!api.netLeave) return { ok: false };
    const r = await api.netLeave();
    state.lastRoomList = [];
    emit('room', getState());
    return r;
  }

  async function kick(playerId) {
    if (!isHost()) return { ok: false, error: '只有主机可以踢人' };
    if (!api.netKick) return { ok: false };
    return api.netKick(playerId);
  }

  async function disband() {
    if (!isHost()) return { ok: false, error: '只有主机可以解散队伍' };
    if (!api.netDisband) return { ok: false };
    return api.netDisband();
  }

  /** 主机开始关卡：把当前关卡号 / BOSS 状态广播给全队 */
  async function startStage(payload) {
    if (!isHost()) return { ok: false, error: '只有主机可以开始关卡' };
    if (!api.netStart) return { ok: false };
    return api.netStart(payload || {});
  }

  /** 上报本机状态（血量、倒下） */
  function report(patch) {
    if (api.netUpdate && isInRoom()) api.netUpdate(patch || {});
  }

  function reportDown(down) {
    if (!isInRoom()) return;
    report({ down: !!down, ...selfInfo() });
  }

  // ---------- 主进程事件 ----------
  function handleEvent(payload) {
    if (!payload || !payload.type) return;
    switch (payload.type) {
      case 'room':
        applyRoom(payload.room);
        break;
      case 'stage': {
        state.stage = Number(payload.stage) || state.stage;
        state.boss = !!payload.isBoss;
        emit('room', getState());
        emit('stage', { stage: state.stage, isBoss: state.boss });
        break;
      }
      case 'wipe': {
        emit('wipe', { stage: Number(payload.stage) || state.stage });
        break;
      }
      case 'kicked':
        state.error = payload.message || '你已被移出队伍';
        emit('kicked', { message: state.error });
        emit('room', getState());
        break;
      case 'disbanded':
        state.error = payload.message || '队伍已解散';
        emit('disbanded', { message: state.error });
        emit('room', getState());
        break;
      case 'error':
        state.error = payload.message || '组队出错';
        emit('error', { message: state.error });
        break;
      default:
        break;
    }
  }

  function startTicker() {
    if (updateTimer) clearInterval(updateTimer);
    updateTimer = setInterval(() => {
      if (!isInRoom()) return;
      const info = selfInfo();
      report({ ...info, dead: !!(RPG.battle && RPG.battle.dead), down: !!(RPG.battle && RPG.battle.dead) });
    }, 3000);
  }

  async function init() {
    if (api.onNetEvent) api.onNetEvent(handleEvent);
    if (api.netSnapshot) {
      try {
        const snap = await api.netSnapshot();
        applyRoom(snap);
      } catch (e) {
        /* 主进程还没准备好就跳过 */
      }
    }
    startTicker();
  }

  RPG.Party = {
    state,
    init,
    on,
    getState,
    isInRoom,
    isHost,
    isClient,
    meId,
    selfInfo,
    createRoom,
    scan,
    join,
    leave,
    kick,
    disband,
    startStage,
    report,
    reportDown
  };
})();
