/* 局域网组队网络层（主进程） -------------------------------------------------
 * 只做同一局域网内的房间发现与状态同步，不做广域网联机、不做账号体系。
 *
 * 端口固定 41234（按需求「无端口设置项」）。
 *   主机：bind 41234，负责响应 discover、维护成员心跳、广播房间状态。
 *   客户端：bind 随机端口，广播 discover 找房间；加入后与主机单播通信。
 * 这样同一台机器上开两个实例（主机 + 客户端）也不会抢端口。
 *
 * 同步范围：房间名单、关卡号、是否 BOSS 战、每个成员的血量/阵亡状态。
 * 不同步：金币、套装掉落、背包（全部本地独立结算）。
 */
const dgram = require('node:dgram');
const os = require('node:os');

// 允许用环境变量指定端口：自测时避开玩家正在运行的游戏（它固定占着 41234）
const NET_PORT = Number(process.env.RPG_NET_PORT) || 41234;
const MAX_PLAYERS = 4;
const HEARTBEAT_MS = 2000;
const MEMBER_TIMEOUT_MS = 8000;
const ANNOUNCE_MS = 1500;

let seq = 0;
function uid(prefix) {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

function localIPv4() {
  const nets = os.networkInterfaces();
  const list = [];
  Object.keys(nets).forEach((name) => {
    (nets[name] || []).forEach((n) => {
      if (n.family === 'IPv4' && !n.internal) list.push(n.address);
    });
  });
  return list[0] || '127.0.0.1';
}

function encode(msg) {
  return Buffer.from(JSON.stringify(msg), 'utf8');
}

class LanRoom {
  constructor(notify, opts = {}) {
    this.notify = notify || (() => {});
    // 本机游戏版本：握手时带上，两端不一致直接拒绝入房，避免协议/数据对不上出怪问题
    this.version = String(opts.version || '').trim();
    this.role = 'none'; // none | host | client
    this.roomId = '';
    this.roomName = '';
    this.self = null; // { id, name, character, level, power, hp, maxHp, down }
    this.hostId = '';
    this.hostAddr = null; // client: { address, port }
    this.players = []; // 统一对外结构：[{id,name,character,level,power,hp,maxHp,down,isHost}]
    this.stage = 1;
    this.boss = false;
    this.socket = null;
    this.announceTimer = null;
    this.heartbeatTimer = null;
    this.cleanupTimer = null;
    this.memberSeen = new Map(); // host: id -> ts
    this.scanSocket = null;
    this.scanResults = null;
    this.scanTimer = null;
  }

  // ---------- 对外快照 ----------
  snapshot() {
    const selfId = this.self ? this.self.id : '';
    return {
      role: this.role,
      roomId: this.roomId,
      roomName: this.roomName,
      hostId: this.hostId,
      selfId,
      stage: this.stage,
      boss: !!this.boss,
      players: this.players.map((p) => ({ ...p, isHost: p.id === this.hostId, isSelf: p.id === selfId })),
      maxPlayers: MAX_PLAYERS,
      localIp: localIPv4()
    };
  }

  emitSnapshot(extra) {
    this.notify({ type: 'room', room: this.snapshot(), ...(extra || {}) });
  }

  // ---------- 创建房间（主机） ----------
  createRoom({ name, roomName, character, level, power, hp, maxHp }) {
    if (this.role !== 'none') return { ok: false, error: '已在一个房间里，请先离开' };
    return new Promise((resolve) => {
      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      let settled = false;
      const finish = (r) => {
        if (settled) return;
        settled = true;
        resolve(r);
      };
      socket.once('error', (err) => {
        console.warn('[net] 创建房间失败：', err.message);
        try { socket.close(); } catch (e) { /* ignore */ }
        finish({ ok: false, error: `端口 ${NET_PORT} 不可用：${err.message}` });
      });
      socket.bind(NET_PORT, () => {
        socket.setBroadcast(true);
        this.role = 'host';
        this.socket = socket;
        this.roomId = uid('room');
        // 房间名默认用玩家名（没填就叫「某某的房间」），不再拿角色名凑
        this.self = {
          id: uid('p'),
          name: String(name || '').trim() || String(character || '') || '无名侠客',
          character: String(character || ''),
          level: Number(level) || 1,
          power: Number(power) || 0,
          hp: Number(hp) || 0,
          maxHp: Number(maxHp) || 1,
          down: false
        };
        this.roomName = String(roomName || '').trim() || `${this.self.name}的房间`;
        this.hostId = this.self.id;
        this.players = [{ ...this.self }];
        this.memberSeen.set(this.self.id, Date.now());
        this.stage = Number(this.stage) || 1;
        this.boss = false;

        socket.on('message', (buf, rinfo) => this.onMessage(buf, rinfo));
        this.startAnnounce();
        this.cleanupTimer = setInterval(() => this.cleanupMembers(), MEMBER_TIMEOUT_MS / 2);
        console.log(`[net] 房间已创建：${this.roomName}（${this.roomId}），端口 ${NET_PORT}，本机 IP ${localIPv4()}`);
        this.emitSnapshot();
        finish({ ok: true, room: this.snapshot() });
      });
    });
  }

  startAnnounce() {
    if (this.announceTimer) clearInterval(this.announceTimer);
    this.announceTimer = setInterval(() => {
      // 主动广播 announce，便于同网段设备在没发 discover 时也能看到（部分系统会丢广播，仅作补充）
      if (!this.socket || this.role !== 'host') return;
      const msg = {
        type: 'announce',
        roomId: this.roomId,
        roomName: this.roomName,
        hostName: this.self ? this.self.name : '',
        hostId: this.hostId,
        count: this.players.length,
        max: MAX_PLAYERS,
        stage: this.stage,
        boss: this.boss,
        version: this.version,
        port: NET_PORT
      };
      try { this.socket.send(encode(msg), NET_PORT, '255.255.255.255'); } catch (e) { /* ignore */ }
    }, ANNOUNCE_MS);
  }

  // ---------- 扫描（客户端找房间） ----------
  scan(timeoutMs = 2200) {
    if (this.role !== 'none') return Promise.resolve({ ok: false, error: '已在房间中' });
    return new Promise((resolve) => {
      if (this.scanSocket) {
        try { this.scanSocket.close(); } catch (e) { /* ignore */ }
        this.scanSocket = null;
      }
      const socket = dgram.createSocket({ type: 'udp4' });
      const found = new Map();
      this.scanResults = found;
      socket.on('message', (buf, rinfo) => {
        let msg = null;
        try { msg = JSON.parse(buf.toString('utf8')); } catch (e) { return; }
        if (!msg || msg.type !== 'announce') return;
        found.set(msg.roomId, {
          roomId: msg.roomId,
          roomName: msg.roomName,
          hostName: msg.hostName,
          hostId: msg.hostId,
          count: Number(msg.count) || 1,
          max: Number(msg.max) || MAX_PLAYERS,
          stage: Number(msg.stage) || 1,
          boss: !!msg.boss,
          address: rinfo.address,
          port: Number(msg.port) || NET_PORT
        });
      });
      socket.once('error', () => { /* 扫描失败按无房间处理 */ });
      socket.bind(0, () => {
        socket.setBroadcast(true);
        this.scanSocket = socket;
        const probe = encode({ type: 'discover' });
        try { socket.send(probe, NET_PORT, '255.255.255.255'); } catch (e) { /* ignore */ }
        setTimeout(() => {
          try { socket.send(probe, NET_PORT, '255.255.255.255'); } catch (e) { /* ignore */ }
        }, 500);
      });
      this.scanTimer = setTimeout(() => {
        if (this.scanSocket) {
          try { this.scanSocket.close(); } catch (e) { /* ignore */ }
          this.scanSocket = null;
        }
        this.scanTimer = null;
        const rooms = Array.from(found.values());
        resolve({ ok: true, rooms });
      }, Math.max(600, timeoutMs));
    });
  }

  // ---------- 加入房间（客户端） ----------
  join({ address, port, name, character, level, power, hp, maxHp, version }) {
    if (this.role !== 'none') return Promise.resolve({ ok: false, error: '已在一个房间里' });
    if (!address) return Promise.resolve({ ok: false, error: '缺少主机地址' });
    return new Promise((resolve) => {
      const socket = dgram.createSocket({ type: 'udp4' });
      let settled = false;
      const finish = (r) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(r);
      };
      const timer = setTimeout(() => {
        try { socket.close(); } catch (e) { /* ignore */ }
        finish({ ok: false, error: '连接超时，主机可能已关闭' });
      }, 3500);

      socket.once('error', (err) => {
        try { socket.close(); } catch (e) { /* ignore */ }
        finish({ ok: false, error: `网络错误：${err.message}` });
      });

      socket.bind(0, () => {
        socket.setBroadcast(false);
        this.socket = socket;
        this.hostAddr = { address, port: Number(port) || NET_PORT };
        this.self = {
          id: uid('p'),
          name: String(name || '').trim() || String(character || '') || '无名侠客',
          character: String(character || ''),
          level: Number(level) || 1,
          power: Number(power) || 0,
          hp: Number(hp) || 0,
          maxHp: Number(maxHp) || 1,
          down: false
        };

        socket.on('message', (buf, rinfo) => this.onMessage(buf, rinfo));

        const joinMsg = {
          type: 'join',
          player: { ...this.self },
          stage: Number(this.stage) || 1,
          version: String(version || this.version || '')
        };
        try { socket.send(encode(joinMsg), this.hostAddr.port, this.hostAddr.address); } catch (e) { /* ignore */ }

        // 主机拒绝入房（版本不一致 / 房间已满）时立刻结束握手，别干等 3.5 秒超时
        this._onError = (payload) => {
          try { socket.close(); } catch (e) { /* ignore */ }
          this.socket = null;
          this.hostAddr = null;
          finish({ ok: false, error: String((payload && payload.message) || '加入房间失败') });
        };

        // 等 welcome
        const onWelcome = (payload) => {
          this.role = 'client';
          this.roomId = payload.roomId;
          this.roomName = payload.roomName;
          this.hostId = payload.hostId;
          this.players = Array.isArray(payload.players) ? payload.players : [];
          this.stage = Number(payload.stage) || 1;
          this.boss = !!payload.boss;
          this.startHeartbeat();
          console.log(`[net] 已加入房间：${this.roomName}（${this.roomId}）`);
          this.emitSnapshot();
          finish({ ok: true, room: this.snapshot() });
        };
        this._onWelcome = onWelcome;
      });
    });
  }

  startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    const beat = () => {
      if (this.role !== 'client' || !this.socket || !this.hostAddr) return;
      const msg = {
        type: 'heartbeat',
        player: { ...(this.self || {}), down: !!(this.self && this.self.down) },
        stage: this.stage,
        boss: this.boss
      };
      try { this.socket.send(encode(msg), this.hostAddr.port, this.hostAddr.address); } catch (e) { /* ignore */ }
    };
    beat();
    this.heartbeatTimer = setInterval(beat, HEARTBEAT_MS);
  }

  // ---------- 消息分发 ----------
  onMessage(buf, rinfo) {
    let msg = null;
    try { msg = JSON.parse(buf.toString('utf8')); } catch (e) { return; }
    if (!msg || !msg.type) return;
    if (this.role === 'host') this.onHostMessage(msg, rinfo);
    else if (this.role === 'client') this.onClientMessage(msg, rinfo);
    else if (msg.type === 'welcome' && this._onWelcome) {
      // join 过程中 role 还是 none，这里要放行 welcome，否则握手永远收不到
      const cb = this._onWelcome;
      this._onWelcome = null;
      this._onError = null;
      cb(msg);
    } else if (msg.type === 'error' && this._onError) {
      // 主机在握手阶段就拒绝（版本不一致 / 房间已满），把具体原因带回去
      const cb = this._onError;
      this._onError = null;
      this._onWelcome = null;
      cb(msg);
    }
  }

  onHostMessage(msg, rinfo) {
    switch (msg.type) {
      case 'discover': {
        this.sendTo(rinfo, {
          type: 'announce',
          roomId: this.roomId,
          roomName: this.roomName,
          hostName: this.self ? this.self.name : '',
          hostId: this.hostId,
          count: this.players.length,
          max: MAX_PLAYERS,
          stage: this.stage,
          boss: this.boss,
          version: this.version,
          port: NET_PORT
        });
        break;
      }
      case 'join': {
        const p = msg.player || {};
        if (!p.id) return;
        // 版本必须完全一致：两端协议/数值口径不同会直接打出诡异战报，不如先升级
        const peerVer = String(msg.version || '').trim();
        if (this.version && peerVer && peerVer !== this.version) {
          console.log(`[net] 拒绝入房：版本不一致（主机 ${this.version} / 对方 ${peerVer}）`);
          this.sendTo(rinfo, {
            type: 'error',
            code: 'version-mismatch',
            message: `双方版本不一致（主机 v${this.version}，你 v${peerVer}），请先升级到同一版本再组队`
          });
          return;
        }
        if (this.players.length >= MAX_PLAYERS) {
          this.sendTo(rinfo, { type: 'error', message: '房间已满（上限 4 人）' });
          return;
        }
        if (!this.players.some((x) => x.id === p.id)) {
          this.players.push({
            id: p.id,
            name: String(p.name || '无名侠客'),
            character: String(p.character || ''),
            level: Number(p.level) || 1,
            power: Number(p.power) || 0,
            hp: Number(p.hp) || 0,
            maxHp: Number(p.maxHp) || 1,
            down: false,
            addr: { address: rinfo.address, port: rinfo.port }
          });
          this.memberSeen.set(p.id, Date.now());
          console.log(`[net] ${p.name} 加入房间（${this.players.length}/${MAX_PLAYERS}）`);
        }
        this.sendTo(rinfo, {
          type: 'welcome',
          roomId: this.roomId,
          roomName: this.roomName,
          hostId: this.hostId,
          players: this.players.map((x) => this.publicPlayer(x)),
          stage: this.stage,
          boss: this.boss
        });
        this.broadcastRoom();
        break;
      }
      case 'heartbeat': {
        const p = msg.player || {};
        const member = this.players.find((x) => x.id === p.id);
        if (!member) return;
        member.hp = Number(p.hp) || 0;
        member.maxHp = Number(p.maxHp) || member.maxHp || 1;
        member.level = Number(p.level) || member.level;
        member.power = Number(p.power) || member.power;
        if (typeof p.down === 'boolean' && member.down !== p.down) {
          member.down = p.down;
          this.afterMemberStateChange();
        }
        this.memberSeen.set(p.id, Date.now());
        this.broadcastRoom();
        break;
      }
      case 'leave': {
        const p = msg.player || {};
        this.players = this.players.filter((x) => x.id !== p.id);
        this.memberSeen.delete(p.id);
        this.broadcastRoom();
        break;
      }
      case 'request-stage': {
        // 客户端上报自己的关卡（仅作展示，关卡以主机为准）
        break;
      }
      default:
        break;
    }
  }

  onClientMessage(msg, rinfo) {
    switch (msg.type) {
      case 'welcome': {
        if (this._onWelcome && this.role === 'none') {
          const fn = this._onWelcome;
          this._onWelcome = null;
          fn(msg);
        }
        break;
      }
      case 'room': {
        if (Array.isArray(msg.players)) this.players = msg.players;
        if (Number.isFinite(Number(msg.stage))) this.stage = Number(msg.stage);
        if (typeof msg.boss === 'boolean') this.boss = msg.boss;
        this.emitSnapshot();
        break;
      }
      case 'stage': {
        this.stage = Number(msg.stage) || this.stage;
        this.boss = !!msg.isBoss;
        this.emitSnapshot();
        this.notify({ type: 'stage', stage: this.stage, isBoss: this.boss });
        break;
      }
      case 'wipe': {
        this.notify({ type: 'wipe', stage: Number(msg.stage) || this.stage });
        break;
      }
      case 'kicked': {
        console.log('[net] 已被主机移出队伍');
        this.reset('被移出队伍');
        this.notify({ type: 'kicked', message: String(msg.message || '你已被主机移出队伍') });
        break;
      }
      case 'disband': {
        console.log('[net] 队伍已解散');
        this.reset('队伍已解散');
        this.notify({ type: 'disbanded', message: '队伍已解散' });
        break;
      }
      case 'error': {
        this.notify({ type: 'error', message: String(msg.message || '未知错误') });
        break;
      }
      default:
        break;
    }
  }

  publicPlayer(p) {
    return {
      id: p.id,
      name: p.name,
      character: p.character,
      level: p.level,
      power: p.power,
      hp: p.hp,
      maxHp: p.maxHp,
      down: !!p.down,
      isHost: p.id === this.hostId
    };
  }

  broadcastRoom() {
    if (this.role !== 'host') return;
    const players = this.players.map((x) => this.publicPlayer(x));
    this.players.forEach((p) => {
      if (!p.addr) return;
      this.sendTo(p.addr, {
        type: 'room',
        roomId: this.roomId,
        roomName: this.roomName,
        hostId: this.hostId,
        players,
        stage: this.stage,
        boss: this.boss
      });
    });
    this.emitSnapshot();
  }

  broadcast(payload) {
    if (this.role !== 'host') return;
    this.players.forEach((p) => {
      if (p.addr) this.sendTo(p.addr, payload);
    });
  }

  sendTo(addr, payload) {
    if (!this.socket) return;
    try {
      this.socket.send(encode(payload), addr.port, addr.address);
    } catch (e) {
      /* 单个成员发送失败不影响整体 */
    }
  }

  // 成员状态变化：全员倒下 → 广播 wipe（本次挑战失败，全员退回）
  afterMemberStateChange() {
    if (this.role !== 'host') return;
    const all = this.players.length > 0 && this.players.every((p) => p.down);
    if (all) {
      console.log('[net] 全员阵亡，本次挑战失败，通知全队退回');
      this.broadcast({ type: 'wipe', stage: this.stage });
      this.players.forEach((p) => { p.down = false; });
      this.notify({ type: 'wipe', stage: this.stage });
      setTimeout(() => this.broadcastRoom(), 50);
    }
  }

  cleanupMembers() {
    if (this.role !== 'host') return;
    const now = Date.now();
    let changed = false;
    this.players = this.players.filter((p) => {
      if (p.id === this.hostId) return true;
      const seen = this.memberSeen.get(p.id) || 0;
      if (now - seen > MEMBER_TIMEOUT_MS) {
        console.log(`[net] 成员超时离线：${p.name}`);
        this.memberSeen.delete(p.id);
        changed = true;
        return false;
      }
      return true;
    });
    if (changed) this.broadcastRoom();
  }

  // ---------- 主机操作 ----------
  kick(playerId) {
    if (this.role !== 'host') return { ok: false, error: '只有主机可以踢人' };
    if (playerId === this.hostId) return { ok: false, error: '不能踢自己' };
    const target = this.players.find((p) => p.id === playerId);
    if (!target) return { ok: false, error: '成员不存在' };
    if (target.addr) this.sendTo(target.addr, { type: 'kicked', message: '你已被主机移出队伍' });
    this.players = this.players.filter((p) => p.id !== playerId);
    this.memberSeen.delete(playerId);
    this.broadcastRoom();
    return { ok: true };
  }

  disband() {
    if (this.role !== 'host') return { ok: false, error: '只有主机可以解散队伍' };
    this.broadcast({ type: 'disband' });
    // UDP 是排队发送的，等一小会儿再关 socket，否则 disband 还没发出去就被 close 掉了
    setTimeout(() => this.reset('解散'), 150);
    return { ok: true };
  }

  /** 主机开始关卡：广播关卡与 BOSS 状态，客户端跟随 */
  startStage(payload) {
    if (this.role !== 'host') return { ok: false, error: '只有主机可以开始关卡' };
    this.stage = Number(payload && payload.stage) || this.stage || 1;
    this.boss = !!(payload && payload.isBoss);
    this.broadcast({ type: 'stage', stage: this.stage, isBoss: this.boss });
    this.broadcastRoom();
    return { ok: true, stage: this.stage, isBoss: this.boss };
  }

  /** 更新本机状态（血量/倒地上报） */
  updateSelf(patch) {
    if (!this.self) return { ok: false };
    Object.assign(this.self, patch || {});
    if (this.role === 'host') {
      const me = this.players.find((p) => p.id === this.hostId);
      if (me) {
        me.hp = this.self.hp;
        me.maxHp = this.self.maxHp;
        me.down = !!this.self.down;
        if (me.down) this.afterMemberStateChange();
      }
      this.broadcastRoom();
    } else if (this.role === 'client') {
      if (this.socket && this.hostAddr) {
        try {
          this.socket.send(
            encode({ type: 'heartbeat', player: { ...this.self }, stage: this.stage, boss: this.boss }),
            this.hostAddr.port,
            this.hostAddr.address
          );
        } catch (e) { /* ignore */ }
      }
    }
    return { ok: true };
  }

  /** 离开房间（主机离开 = 解散） */
  leave() {
    if (this.role === 'client') {
      if (this.socket && this.hostAddr && this.self) {
        try {
          this.socket.send(
            encode({ type: 'leave', player: { id: this.self.id } }),
            this.hostAddr.port,
            this.hostAddr.address
          );
        } catch (e) { /* ignore */ }
      }
      this.reset('主动离开');
      return { ok: true, disbanded: false };
    }
    if (this.role === 'host') {
      this.broadcast({ type: 'disband' });
      this.reset('主机离开');
      return { ok: true, disbanded: true };
    }
    return { ok: true, disbanded: false };
  }

  reset(reason) {
    if (this.announceTimer) clearInterval(this.announceTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    if (this.scanTimer) clearTimeout(this.scanTimer);
    this.announceTimer = null;
    this.heartbeatTimer = null;
    this.cleanupTimer = null;
    this.scanTimer = null;
    if (this.socket) {
      try { this.socket.close(); } catch (e) { /* ignore */ }
    }
    if (this.scanSocket) {
      try { this.scanSocket.close(); } catch (e) { /* ignore */ }
    }
    this.socket = null;
    this.scanSocket = null;
    this.role = 'none';
    this.roomId = '';
    this.roomName = '';
    this.players = [];
    this.memberSeen.clear();
    this.hostAddr = null;
    this.hostId = '';
    this.self = null;
    this.boss = false;
    console.log(`[net] 已离开房间（${reason}）`);
    this.emitSnapshot();
  }
}

module.exports = { LanRoom, NET_PORT, MAX_PLAYERS };
