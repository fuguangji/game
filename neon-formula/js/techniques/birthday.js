/** 生日限定術式：星願。完成隱藏關卡「未寄出的星光」後取得武器即可使用。 */
import { aoe, domain, enemiesIn, hitEnemy, moveAlong, registerTechnique, ring, strokeRing } from "../game/techniques.js";
import { applyStatus } from "../game/status-effects.js";
import { burst, mv } from "../game/world-helpers.js";
import { TAU } from "../core/viewport.js";
import { G } from "../core/game-state.js";

/** 把瞄準點限制在離玩家 maxD 以內 */
const clampAim = ({ p, x, y }, maxD) => {
  const a = Math.atan2(y - p.y, x - p.x), d = Math.min(Math.hypot(x - p.x, y - p.y), maxD);
  return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
};

registerTechnique({
  weapon: "星願",
  color: "#e8b8ff",
  skills: [
    {
      name: "星願迴響",
      cost: 28,
      cd: 8,
      desc: "在瞄準處引發星環共鳴，對範圍內敵人造成傷害並向外震退",
      cast(ctx) {
        const { x, y } = clampAim(ctx, 420);
        ring(x, y, 150, "#e8b8ff", 0.55);
        ring(x, y, 92, "#ffffff", 0.35);
        aoe(x, y, 150, 96, { kb: 380 });
        burst(x, y, "#e8b8ff", 38, 320, 3, 0.75);
      },
    },
    {
      name: "許願流星",
      cost: 22,
      cd: 7,
      desc: "化作流星朝瞄準方向瞬間掠過，途中帶起星塵並給予自身短暫護盾",
      cast({ p, aim }) {
        const L = 320;
        p.aim = aim;
        burst(p.x, p.y, "#e8b8ff", 24, 260, 3, 0.5);
        moveAlong(p, aim, L);
        applyStatus(p, "guard", { duration: 0.6 });
        ring(p.x, p.y, 110, "#ffffff", 0.4);
        aoe(p.x, p.y, 110, 64, { kb: 260 });
        burst(p.x, p.y, "#ffffff", 28, 300, 3, 0.6);
      },
    },
    {
      name: "星光祝福",
      cost: 35,
      cd: 14,
      desc: "以星光包覆自身，立刻回復少量生命並在 5 秒內提升移動與恢復節奏",
      cast({ p }) {
        p.hp = Math.min(p.mhp, p.hp + p.mhp * 0.14);
        applyStatus(p, "regen", { duration: 5 });
        ring(p.x, p.y, 95, "#e8b8ff", 0.55);
        ring(p.x, p.y, 60, "#ffffff", 0.4);
        burst(p.x, p.y, "#e8b8ff", 30, 220, 3, 0.7);
      },
    },
  ],
  domains: [
    {
      name: "未寄出的星海",
      color: "#e8b8ff",
      desc: "7 秒：展開靜謐的星光領域，場內敵人動作被星軌緩慢牽引減速，自身在領域內持續回復生命與能量",
      cast({ p }) {
        let acc = 0;
        domain({
          x: p.x,
          y: p.y,
          r: 340,
          t: 7,
          color: "#e8b8ff",
          update(dt, f) {
            acc += dt;
            const tick = acc >= 0.5;
            if (tick) acc -= 0.5;

            if (Math.hypot(p.x - f.x, p.y - f.y) <= f.r && tick) {
              p.hp = Math.min(p.mhp, p.hp + p.mhp * 0.03);
            }

            for (const e of enemiesIn(f.x, f.y, f.r)) {
              const dx = f.x - e.x, dy = f.y - e.y, d = Math.hypot(dx, dy) || 1;
              mv(e, (dx / d) * 65 * dt, (dy / d) * 65 * dt);
              if (tick) hitEnemy(e, 14, { from: f, ult: 0.04 });
            }
          },
          draw(cx, f) {
            strokeRing(cx, f.x, f.y, f.r * 0.65, "#ffffff", { alpha: 0.25, width: 1.5 });
            for (let i = 0; i < 6; i++) {
              const a = G.time * 0.6 + (i * TAU) / 6;
              cx.save();
              cx.fillStyle = i % 2 === 0 ? "#e8b8ff" : "#ffffff";
              cx.globalAlpha = 0.8;
              cx.beginPath();
              cx.arc(f.x + Math.cos(a) * f.r * 0.65, f.y + Math.sin(a) * f.r * 0.65, 4, 0, TAU);
              cx.fill();
              cx.restore();
            }
          },
        });
      },
    },
  ],
});