const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rpgAPI', {
  load: () => ipcRenderer.invoke('rpg:load'),
  save: (data) => ipcRenderer.invoke('rpg:save', data),
  // 用户配置（AI 开关 / API Key）单独存 config.dat
  loadConfig: () => ipcRenderer.invoke('rpg:load-config'),
  saveConfig: (cfg) => ipcRenderer.invoke('rpg:save-config', cfg),
  // 角色抽取记录（防刷）：删档后仍按本机第一次抽到的角色建新档
  loadRoll: () => ipcRenderer.invoke('rpg:load-roll'),
  saveRoll: (rec) => ipcRenderer.send('rpg:save-roll', rec),
  // 关窗时用同步写，保证进程退出前存档（含 lastQuitTime）一定落盘
  saveSync: (data) => ipcRenderer.sendSync('rpg:save-sync', data),
  saveAndQuit: (data) => ipcRenderer.send('rpg:save-and-quit', data),
  quit: () => ipcRenderer.send('rpg:quit'),
  toggleInteractive: () => ipcRenderer.send('rpg:toggle-interactive'),
  setInteractive: (v) => ipcRenderer.send('rpg:set-interactive', !!v),
  // 上报可点击热区（穿透态下鼠标压在按钮上时主进程临时取消穿透）
  setHotzone: (payload) => ipcRenderer.send('rpg:set-hotzone', payload),
  onSettingsToggle: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('settings-toggle', handler);
    return () => ipcRenderer.removeListener('settings-toggle', handler);
  },
  onPotionUse: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('potion-use', handler);
    return () => ipcRenderer.removeListener('potion-use', handler);
  },
  getInteractive: () => ipcRenderer.invoke('rpg:get-interactive'),
  getCursor: () => ipcRenderer.invoke('rpg:get-cursor'),
  getLayout: () => ipcRenderer.invoke('rpg:get-layout'),
  // 美术素材位探测：返回哪些 PNG 真的存在（缺失的一律走占位图形，不报 404）
  assetScan: (list) => ipcRenderer.invoke('rpg:asset-scan', list),
  // 本地 Ollama 模型列表（设置面板「模型」下拉框）
  listOllamaModels: () => ipcRenderer.invoke('rpg:ollama-models'),
  // HUD 位置切换：写 config.dat + 挪窗口 + 通知渲染层
  setHudCorner: (corner) => ipcRenderer.invoke('rpg:set-hud-corner', corner),
  onCursorMove: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('cursor-move', handler);
    return () => ipcRenderer.removeListener('cursor-move', handler);
  },
  onLayout: (cb) => {
    const handler = (_event, corner) => cb(corner);
    ipcRenderer.on('layout-changed', handler);
    return () => ipcRenderer.removeListener('layout-changed', handler);
  },
  onInteractive: (cb) => {
    const handler = (_event, value) => cb(!!value);
    ipcRenderer.on('interactive-changed', handler);
    return () => ipcRenderer.removeListener('interactive-changed', handler);
  },
  // ---------- 更新检查（B 方案） ----------
  checkUpdate: () => ipcRenderer.invoke('rpg:check-update'),
  getUpdateState: () => ipcRenderer.invoke('rpg:get-update-state'),
  downloadUpdate: (info) => ipcRenderer.invoke('rpg:download-update', info),
  installUpdate: () => ipcRenderer.invoke('rpg:install-update'),
  openUpdatePage: (url) => ipcRenderer.send('rpg:open-update-page', url),
  onUpdateAvailable: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('update-available', handler);
    return () => ipcRenderer.removeListener('update-available', handler);
  },
  onUpdateProgress: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('update-progress', handler);
    return () => ipcRenderer.removeListener('update-progress', handler);
  },
  onUpdateCheckResult: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('update-check-result', handler);
    return () => ipcRenderer.removeListener('update-check-result', handler);
  },
  // ---------- 局域网组队 ----------
  netSnapshot: () => ipcRenderer.invoke('rpg:net-snapshot'),
  netCreate: (opts) => ipcRenderer.invoke('rpg:net-create', opts),
  netScan: () => ipcRenderer.invoke('rpg:net-scan'),
  netJoin: (opts) => ipcRenderer.invoke('rpg:net-join', opts),
  netLeave: () => ipcRenderer.invoke('rpg:net-leave'),
  netKick: (id) => ipcRenderer.invoke('rpg:net-kick', id),
  netDisband: () => ipcRenderer.invoke('rpg:net-disband'),
  netStart: (payload) => ipcRenderer.invoke('rpg:net-start', payload),
  netUpdate: (patch) => ipcRenderer.send('rpg:net-update', patch),
  netMaxPlayers: () => ipcRenderer.invoke('rpg:net-max-players'),
  onNetEvent: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('net-event', handler);
    return () => ipcRenderer.removeListener('net-event', handler);
  }
});
