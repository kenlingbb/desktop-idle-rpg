/* AI 决策日志（临时展示，不写存档、不导出）
 * ---------------------------------------------------------------
 * 只保存最近 12 条关键决策，供 HUD 侧边的日志面板显示。
 * 用法：RPG.AiLog.push('识别词条：狂暴+减疗 → 保守打法');
 * HudScene 用 RPG.AiLog.bind(fn) 订阅，拿到整份列表重绘。
 */
(function () {
  const RPG = (window.RPG = window.RPG || {});
  const MAX = 12;
  const lines = [];
  let listener = null;

  function emit() {
    if (typeof listener === 'function') {
      try {
        listener(lines.slice());
      } catch (e) {
        console.error('[AiLog] 渲染回调出错', e);
      }
    }
  }

  function push(msg) {
    const text = String(msg == null ? '' : msg).trim();
    if (!text) return;
    lines.push(text);
    while (lines.length > MAX) lines.shift();
    console.log(`[AI-LOG] ${text}`);
    emit();
  }

  // 词条 → 一句话战术（只用于展示，不参与任何判定；控制在 10 字内，方便小面板单行显示）
  const SINGLE_TACTIC = {
    狂暴: '控血线，稳输出',
    破甲: '少挨打，别贴脸',
    回血: '先算DPS，打不动就撤',
    减疗: '提前补血',
    召小怪: '先清小怪'
  };
  const PAIR_TACTIC = {
    '狂暴+回血': '禁拉锯，不够就撤',
    '回血+狂暴': '禁拉锯，不够就撤',
    '狂暴+减疗': '保守，提前补给',
    '减疗+狂暴': '保守，提前补给',
    '狂暴+召小怪': '先清小怪，控血线',
    '召小怪+狂暴': '先清小怪，控血线',
    '破甲+回血': '别拉锯，不足就撤',
    '回血+破甲': '别拉锯，不足就撤',
    '破甲+减疗': '最保守，少承伤',
    '减疗+破甲': '最保守，少承伤',
    '破甲+召小怪': '清小怪优先',
    '召小怪+破甲': '清小怪优先',
    '回血+减疗': '不能拖，不足就撤',
    '减疗+回血': '不能拖，不足就撤',
    '回血+召小怪': '边清小怪边输出',
    '召小怪+回血': '边清小怪边输出'
  };

  function tacticOf(list) {
    const arr = Array.isArray(list) ? list.filter(Boolean) : [];
    if (!arr.length) return '无词条，按基础战术';
    const paired = PAIR_TACTIC[arr.slice(0, 2).join('+')];
    if (paired) return paired;
    return arr
      .map((a) => SINGLE_TACTIC[a] || '')
      .filter(Boolean)
      .join('；') || '综合判断';
  }

  RPG.AiLog = {
    MAX,
    push,
    list: () => lines.slice(),
    tacticOf,
    clear() {
      lines.length = 0;
      emit();
    },
    bind(fn) {
      listener = typeof fn === 'function' ? fn : null;
      if (listener) listener(lines.slice());
    }
  };
})();
