/**
 * 霜鏡扇：冰霧系控場術式（玻璃與霜的主題）。
 *   凝華  — 在瞄準處結出一片霜場，場內敵人不斷被短暫凍住
 *   霧隱  — 跟著你移動的濃霧：敵方子彈被吞掉、敵人迷失方向，你獲得防護
 *   碎冰  — 引爆範圍：被凍住的敵人受到重擊（並解除冰凍），沒凍住的只受輕傷
 *   凜風  — 前方扇形的寒風：擊退、擊落敵方子彈並凍住
 *   術式場「霜華千重」— 範圍內敵人週期性被凍住、敵方子彈凝滯
 */
import { isBossType } from "../config/index.js";
import { G } from "../core/game-state.js";
import { applyEnemyFx, clearEnemyFx, hasEnemyFx } from "../game/enemy-effects.js";
import { applyStatus } from "../game/status-effects.js";
import { bulletsIn, cone, domain, enemiesIn, field, hitEnemy, registerTechnique, ring, strokeRing } from "../game/techniques.js";
import { burst } from "../game/world-helpers.js";

const COL = "#bfeaff";
const WHITE = "#f2fbff";

/** 把瞄準點限制在離玩家 maxD 以內 */
const clampAim = ({ p, x, y }, maxD) => {
  const a = Math.atan2(y - p.y, x - p.x), d = Math.min(Math.hypot(x - p.x, y - p.y), maxD);
  return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
};

registerTechnique({
  weapon: "霜鏡扇",
  color: COL,
  skills: [
    {
      name: "凝華", cost: 20, cd: 8, backlash: 0.02,
      desc: "在瞄準處（最遠 450 像素）結出 5 秒霜場：場內敵人每 0.5 秒被凍住 0.6 秒（Boss 減半）並受到輕微傷害",
      cast(ctx) {
        const { x, y } = clampAim(ctx, 450);
        field({
          x, y, r: 190, t: 5, col: COL, every: 0.5, dmg: 12, tag: "ice",
          fx: [["frozen", { duration: 0.6 }]],
          tick(f) { ring(f.x, f.y, f.r * 0.5, WHITE, 0.3); },
        });
        ring(x, y, 190, COL, 0.5);
        burst(x, y, WHITE, 24, 260, 3, 0.5);
      },
    },
    {
      name: "霧隱", cost: 25, cd: 14,
      desc: "5 秒跟著你移動的濃霧（半徑 170）：吞掉場內敵方子彈、敵人看不見你的位置；期間你受到的傷害減半",
      cast({ p }) {
        applyStatus(p, "guard", { duration: 5 });
        field({
          x: p.x, y: p.y, r: 170, t: 5, col: "#dff3ff", follow: true, every: 0.5,
          each(dt, f) {
            for (const b of bulletsIn(f.x, f.y, f.r)) if (Math.random() < dt * 7) b.life = 0;
            for (const e of enemiesIn(f.x, f.y, f.r)) applyEnemyFx(e, "blind", { duration: 0.3 });
          },
        });
        ring(p.x, p.y, 170, "#dff3ff", 0.5);
      },
    },
    {
      name: "碎冰", cost: 30, cd: 10, backlash: 0.04,
      desc: "在瞄準處（最遠 420 像素）引爆範圍 170：被凍住的敵人受到 3 倍重擊並解除冰凍，沒被凍住的只受輕傷",
      cast(ctx) {
        const { x, y } = clampAim(ctx, 420);
        for (const e of enemiesIn(x, y, 170)) {
          const frozen = hasEnemyFx(e, "frozen") || e.frz > 0;
          hitEnemy(e, frozen ? 165 : 55, { tag: "ice", from: { x, y }, kb: frozen ? 220 : 120 });
          if (frozen) { clearEnemyFx(e, "frozen"); if (e.frz > 0) e.frz = 0; burst(e.x, e.y, WHITE, 14, 300, 2.5, 0.45); }
        }
        ring(x, y, 170, WHITE, 0.45);
        burst(x, y, COL, 36, 380, 3, 0.6);
        G.shake = Math.max(G.shake, 9);
      },
    },
    {
      name: "凜風", cost: 15, cd: 6,
      desc: "朝瞄準方向吹出 320 像素的寒風扇形：擊退、擊落敵方子彈並凍住 0.8 秒（Boss 減半）",
      cast({ p, aim }) {
        cone(p.x, p.y, aim, 320, 1.3, 35, { tag: "ice", kb: 380, cutBullets: true, fx: [["frozen", { duration: 0.8 }]] });
        ring(p.x, p.y, 120, COL, 0.35);
      },
    },
  ],
  domains: [
    {
      name: "霜華千重", color: COL, energyFrac: 0.25,
      desc: "10 秒：以自己為中心的大範圍霜域，每 1.5 秒凍住場內所有敵人 1 秒（Boss 減半）並持續受傷；敵方子彈進入後急速減速。消耗 25% 能量",
      cast({ p }) {
        let hit = 0, pulse = 0;
        domain({
          x: p.x, y: p.y, r: 400, t: 10, color: COL,
          update(dt, f) {
            for (const b of bulletsIn(f.x, f.y, f.r)) { const k = Math.max(0, 1 - dt * 4); b.vx *= k; b.vy *= k; }
            hit += dt; pulse += dt;
            if (hit >= 0.5) {
              hit -= 0.5;
              for (const e of enemiesIn(f.x, f.y, f.r)) hitEnemy(e, e.mhp * (isBossType(e.t) ? 0.004 : 0.03), { from: f, ult: 0.02, tag: "ice" });
            }
            if (pulse >= 1.5) {
              pulse -= 1.5;
              for (const e of enemiesIn(f.x, f.y, f.r)) applyEnemyFx(e, "frozen", { duration: 1 });
              ring(f.x, f.y, f.r * 0.6, WHITE, 0.4);
            }
          },
          draw(cx, f) {
            const k = (G.time * 0.6) % 1;
            strokeRing(cx, f.x, f.y, f.r * (0.3 + 0.7 * k), WHITE, { alpha: 0.35 * (1 - k), width: 3 });
          },
        });
      },
    },
  ],
});
