// 离线复算关卡节奏（不依赖游戏进程）：验证「只数单调不回落」
const P = {
  timeBase: 390, timeGrowth: 1.2, timeCap: 108000,
  hitBase: 2, hitGrowth: 1.05, hitCap: 11,
  maxKill: 20000, bossEvery: 10
};
function stageSeconds(s) {
  return Math.min(P.timeCap, P.timeBase * Math.pow(P.timeGrowth, s - 1));
}
function plannedHits(s) {
  const raw = P.hitBase * Math.pow(P.hitGrowth, s - 1);
  return Math.max(1, Math.min(P.hitCap, Math.round(raw)));
}
const cache = {};
function killTarget(s) {
  if (s <= 1) {
    const base = Math.round(stageSeconds(1) / plannedHits(1));
    cache[1] = base;
    return base;
  }
  if (cache[s]) return cache[s];
  const raw = Math.round(stageSeconds(s) / plannedHits(s));
  const prev = killTarget(s - 1);
  cache[s] = Math.min(P.maxKill, Math.max(raw, prev)); // 单调：不许回落
  return cache[s];
}
let drops = [];
let hours = 0;
const marks = {};
for (let s = 1; s <= 80; s++) {
  const boss = s % P.bossEvery === 0;
  const sec = boss ? 0 : killTarget(s) * plannedHits(s);
  if (!boss) {
    if (s > 1) {
      const prev = killTarget(s - 1);
      if (killTarget(s) < prev) drops.push(s);
    }
  }
  hours += sec / 3600 + (boss ? 0.4 : 0); // BOSS 关按 25 分钟计
  if ([1, 5, 9, 17, 27, 32, 47, 57, 77].includes(s)) {
    marks[s] = {
      kills: boss ? 0 : killTarget(s), hits: plannedHits(s),
      h: +(sec / 3600).toFixed(2), cumH: +hours.toFixed(1), cumD: +(hours / 24).toFixed(1)
    };
  }
}
console.log('回落关卡:', drops.length ? drops.join(',') : '无');
console.log(JSON.stringify(marks, null, 0));
console.log('1→10级(到第7关):', +( (()=>{ let h=0; for(let s=1;s<=7;s++){ h += s%P.bossEvery===0?0.4:killTarget(s)*plannedHits(s)/3600; } return h; })() ).toFixed(2), 'h');
