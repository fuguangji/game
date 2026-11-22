/**
 * 琉璃盞：玻璃折射系術式。
 *   裂紋  — 瞬間貫穿的細光，命中的敵人留下裂紋（最多 5 層，每層多受 8% 傷害）
 *   折射  — 往前方扇形射出 7 道折射光，每道都會留下裂紋
 *   稜鏡  — 放置一枚稜鏡，6 秒內自動朝最近的 3 個敵人射光
 *   碎裂  — 引爆周圍所有帶裂紋的敵人：層數越多越痛，並清除裂紋
 *   術式場「萬華鏡」— 範圍內敵人持續被疊上裂紋並受傷
 */
import { isBossType } from "../config/index.js";
import { G } from "../core/game-state.js";
import { applyEnemyFx, clearEnemyFx, hasEnemyFx } from "../game/enemy-effects.js";
import { beam, domain, enemiesIn, field, hitEnemy, registerTechnique, ring, strokeRing } from "../game/techniques.js";
import { burst } from "../game/world-helpers.js";

const COL = "#a8f0ff";
const WHITE = "#ffffff";

/** 裂紋層數（沒有或過期就是 0） */
const cracks = (e) => (hasEnemyFx(e, "crack") ? e.fx.crack.n : 0);
/** 先套用裂紋的加成再造成傷害，然後再疊一層裂紋 */
const crackHit = (e, dmg, opts = {}) => {
  const n = cracks(e);
  const dd = hitEnemy(e, dmg * (1 + 0.08 * n), { tag: "glass", ...opts });
  if (e.hp > 0) applyEnemyFx(e, "crack", { stack: true, duration: 8 });
  return dd;
};

/** 在 (x0,y0) 朝 ang 射出一道光，命中的所有敵人受傷並疊裂紋（自己判定，不使用 beam 的傷害，才能套用裂紋加成） */
function ray(x0, y0, ang, len, width, dmg, { first = false } = {}) {
  beam(x0, y0, ang, len, width, 0, { tag: "glass", col: COL, first });
  const cos = Math.cos(ang), sin = Math.sin(ang);
  let list = enemiesIn(x0 + cos * len * 0.5, y0 + sin * len * 0.5, len * 0.5 + 20).filter((e) => {
    const dx = e.x - x0, dy = e.y - y0, along = dx * cos + dy * sin;
    return along >= 0 && along <= len && Math.abs(-dx * sin + dy * cos) <= width * 0.5 + e.r;
  });
  list.sort((a, b) => Math.hypot(a.x - x0, a.y - y0) - Math.hypot(b.x - x0, b.y - y0));
  if (first) list = list.slice(0, 1);
  for (const e of list) crackHit(e, dmg, { from: { x: x0, y: y0 } });
  return list.length;
}

registerTechnique({
  weapon: "琉璃盞",
  color: COL,
  skills: [
    {
      name: "裂紋", cost: 15, cd: 3,
      desc: "朝瞄準方向射出一道 700 像素的細光，命中的所有敵人受傷並留下裂紋（最多 5 層，每層多受 8% 傷害，8 秒）",
      cast({ p, aim }) { ray(p.x, p.y, aim, 700, 20, 38); },
    },
    {
      name: "折射", cost: 25, cd: 9, backlash: 0.03,
      desc: "朝前方扇形射出 7 道折射光（各 520 像素），每道都造成傷害並留下一層裂紋",
      cast({ p, aim }) {
        for (let i = -3; i <= 3; i++) ray(p.x, p.y, aim + i * 0.17, 520, 16, 26);
        ring(p.x, p.y, 90, COL, 0.3);
      },
    },
    {
      name: "稜鏡", cost: 30, cd: 12, backlash: 0.04,
      desc: "在瞄準處（最遠 380 像素）放置稜鏡 6 秒：每 0.6 秒自動朝最近的 3 個敵人射出光束，造成傷害並留下裂紋",
      cast({ p, x, y }) {
        const a = Math.atan2(y - p.y, x - p.x), d = Math.min(Math.hypot(x - p.x, y - p.y), 380);
        const px = p.x + Math.cos(a) * d, py = p.y + Math.sin(a) * d;
        field({
          x: px, y: py, r: 36, t: 6, col: COL, every: 0.6,
          tick(f) {
            const list = enemiesIn(f.x, f.y, 520).sort((u, v) => Math.hypot(u.x - f.x, u.y - f.y) - Math.hypot(v.x - f.x, v.y - f.y)).slice(0, 3);
            for (const e of list) ray(f.x, f.y, Math.atan2(e.y - f.y, e.x - f.x), 560, 14, 30, { first: true });
          },
          draw(cx, f) { strokeRing(cx, f.x, f.y, 14 + 4 * Math.sin(G.time * 6), WHITE, { alpha: 0.8, width: 2 }); },
        });
        ring(px, py, 60, COL, 0.4);
      },
    },
    {
      name: "碎裂", cost: 35, cd: 14, backlash: 0.05,
      desc: "引爆身邊 450 像素內所有帶裂紋的敵人：傷害 = 40 + 55 × 層數（Boss 只吃 40%），並清除裂紋",
      cast({ p }) {
        let any = false;
        for (const e of enemiesIn(p.x, p.y, 450)) {
          const n = cracks(e);
          if (!n) continue;
          any = true;
          hitEnemy(e, (40 + 55 * n) * (isBossType(e.t) ? 0.4 : 1), { tag: "glass", from: { x: e.x, y: e.y } });
          clearEnemyFx(e, "crack");
          burst(e.x, e.y, WHITE, 8 + n * 3, 320, 2.5, 0.5);
        }
        ring(p.x, p.y, 450, COL, any ? 0.55 : 0.25);
        if (any) G.shake = Math.max(G.shake, 10);
      },
    },
  ],
  domains: [
    {
      name: "萬華鏡", color: COL, energyFrac: 0.25,
      desc: "8 秒：範圍內的敵人每 0.4 秒被疊上一層裂紋並受傷，場內的光斑持續旋轉折射。消耗 25% 能量",
      cast({ p }) {
        let acc = 0;
        domain({
          x: p.x, y: p.y, r: 380, t: 8, color: COL,
          update(dt, f) {
            acc += dt;
            if (acc < 0.4) return;
            acc -= 0.4;
            for (const e of enemiesIn(f.x, f.y, f.r)) crackHit(e, 22, { from: f, ult: 0.03 });
          },
          draw(cx, f) {
            cx.save();
            cx.globalAlpha = 0.35;
            cx.strokeStyle = WHITE;
            cx.lineWidth = 2;
            for (let i = 0; i < 6; i++) {
              const a = G.time * 0.7 + (i * Math.PI) / 3;
              cx.beginPath();
              cx.moveTo(f.x, f.y);
              cx.lineTo(f.x + Math.cos(a) * f.r, f.y + Math.sin(a) * f.r);
              cx.stroke();
            }
            cx.restore();
          },
        });
      },
    },
  ],
});
