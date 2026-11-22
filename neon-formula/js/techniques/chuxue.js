/**
 * 初雪笛：冰雪系的機動與支援術式。
 *   冰步  — 沿瞄準方向滑行並留下寒霜軌跡（路徑上敵人被凍住），之後短暫加速
 *   暖霧  — 回復 25% 最大生命並解除中毒與灼燒
 *   雪崩  — 由內而外連續三波衝擊，一波比一波大
 *   寂雪  — 5 秒內身邊的敵方子彈幾乎靜止
 *   術式場「長夜白雪」— 場內敵人持續受傷並被凍住，你在場內持續回血
 */
import { isBossType } from "../config/index.js";
import { G } from "../core/game-state.js";
import { applyEnemyFx } from "../game/enemy-effects.js";
import { applyStatus, clearStatus } from "../game/status-effects.js";
import { addFx, aoe, beam, bulletsIn, domain, enemiesIn, healPlayer, hitEnemy, moveAlong, registerTechnique, ring, strokeRing } from "../game/techniques.js";
import { burst } from "../game/world-helpers.js";

const COL = "#e4f4ff";
const ICE = "#8fd8ff";

registerTechnique({
  weapon: "初雪笛",
  color: COL,
  skills: [
    {
      name: "冰步", cost: 15, cd: 6,
      desc: "朝瞄準方向滑行最多 260 像素（被牆擋住就停下），路徑上的敵人受傷並被凍住 0.7 秒，之後加速 1.5 秒",
      cast({ p, aim }) {
        const x0 = p.x, y0 = p.y, moved = moveAlong(p, aim, 260);
        if (moved <= 0) return;
        beam(x0, y0, aim, moved, 50, 28, { tag: "ice", col: ICE, fx: [["frozen", { duration: 0.7 }]] });
        applyStatus(p, "fast", { duration: 1.5 });
        burst(x0, y0, COL, 16, 240, 3, 0.4);
        burst(p.x, p.y, COL, 16, 240, 3, 0.4);
      },
    },
    {
      name: "暖霧", cost: 30, cd: 18,
      desc: "回復 25% 最大生命，並解除中毒與灼燒",
      cast({ p }) {
        healPlayer(0.25);
        clearStatus(p, "poison");
        clearStatus(p, "burn");
        ring(p.x, p.y, 110, "#ffe9c9", 0.5);
        burst(p.x, p.y, "#fff3dd", 26, 200, 3, 0.7);
      },
    },
    {
      name: "雪崩", cost: 40, cd: 16, backlash: 0.06,
      desc: "以自己為中心連續三波衝擊（半徑 140 / 220 / 300 像素，各 45 傷害、強擊退），最後一波會凍住敵人 1 秒（Boss 減半）",
      cast({ p }) {
        const waves = [[0.1, 140], [0.5, 220], [0.9, 300]];
        let next = 0, clock = 0;
        addFx({
          t: 1.0,
          update(dt) {
            clock += dt;
            while (next < waves.length && clock >= waves[next][0]) {
              const [, r] = waves[next], last = next === waves.length - 1;
              aoe(p.x, p.y, r, 45, { tag: "ice", kb: 320, ...(last ? { fx: [["frozen", { duration: 1 }]] } : {}) });
              ring(p.x, p.y, r, last ? ICE : COL, 0.45);
              burst(p.x, p.y, COL, 20 + next * 8, 300 + next * 80, 3, 0.5);
              G.shake = Math.max(G.shake, 8 + next * 3);
              next++;
            }
          },
        });
      },
    },
    {
      name: "寂雪", cost: 20, cd: 20,
      desc: "5 秒內，身邊 520 像素內的敵方子彈速度驟降到 1/4",
      cast({ p }) {
        addFx({
          t: 5,
          update() {
            for (const b of bulletsIn(p.x, p.y, 520)) if (!b.hush) { b.hush = 1; b.vx *= 0.25; b.vy *= 0.25; }
          },
          draw(cx, f) { strokeRing(cx, p.x, p.y, 520, COL, { alpha: 0.35 * Math.min(1, f.t), width: 2, dash: [4, 10], offset: G.time * 20 }); },
        });
        ring(p.x, p.y, 520, COL, 0.5);
      },
    },
  ],
  domains: [
    {
      name: "長夜白雪", color: COL, energyFrac: 0.2,
      desc: "10 秒：場內敵人每 0.5 秒受到最大生命 2% 的傷害（Boss 0.5%）並每 2 秒被凍住 0.5 秒；你站在場內時每秒回復 2% 最大生命。消耗 20% 能量",
      cast({ p }) {
        let hit = 0, pulse = 0;
        domain({
          x: p.x, y: p.y, r: 420, t: 10, color: COL,
          update(dt, f) {
            hit += dt; pulse += dt;
            if (Math.hypot(G.pl.x - f.x, G.pl.y - f.y) < f.r) healPlayer(0.02 * dt);
            if (hit >= 0.5) {
              hit -= 0.5;
              for (const e of enemiesIn(f.x, f.y, f.r)) hitEnemy(e, e.mhp * (isBossType(e.t) ? 0.005 : 0.02), { from: f, ult: 0.02, tag: "ice" });
            }
            if (pulse >= 2) {
              pulse -= 2;
              for (const e of enemiesIn(f.x, f.y, f.r)) applyEnemyFx(e, "frozen", { duration: 0.5 });
            }
          },
          draw(cx, f) {
            cx.save();
            cx.fillStyle = "#ffffff";
            for (let i = 0; i < 28; i++) {
              const a = i * 2.4 + G.time * 0.25, d = ((i * 37) % 100) / 100 * f.r * 0.95, y = ((G.time * 40 + i * 53) % (f.r * 2)) - f.r;
              cx.globalAlpha = 0.5;
              cx.fillRect(f.x + Math.cos(a) * d, f.y + y * 0.9, 2.5, 2.5);
            }
            cx.restore();
          },
        });
      },
    },
  ],
});
