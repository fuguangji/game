/** 生日限定術式：星願。完成隱藏關卡後取得「星願」武器即可使用。 */
import { aoe, registerTechnique, ring } from "../game/techniques.js";
import { burst } from "../game/world-helpers.js";

registerTechnique({
  weapon: "星願",
  color: "#e8b8ff",
  skills: [
    {
      name: "星願迴響",
      cost: 28,
      cd: 8,
      desc: "在瞄準處引發星環共鳴，對範圍內敵人造成傷害並向外震退。",
      cast({ p, x, y }) {
        const a = Math.atan2(y - p.y, x - p.x);
        const d = Math.min(420, Math.hypot(x - p.x, y - p.y));
        const tx = p.x + Math.cos(a) * d;
        const ty = p.y + Math.sin(a) * d;
        ring(tx, ty, 150, "#e8b8ff", 0.55);
        ring(tx, ty, 92, "#ffffff", 0.35);
        aoe(tx, ty, 150, 96, { kb: 380 });
        burst(tx, ty, "#e8b8ff", 38, 320, 3, 0.75);
      },
    },
  ],
});
