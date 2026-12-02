/**
 * ui/menu-techdex — 術式圖鑑
 *
 * 兩個分頁：
 *   「我的術式」：每把術式武器的資源條、技能（按鍵、消耗、冷卻、反噬、說明）與術式場。
 *   「術士術式」：每一種術士施放的術式、解鎖波數、在哪些關卡是主力。
 * 內容全部由註冊表產生（techniques.js 的 allTechniques()、enemy-catalog.js、progress.js 的 STG），
 * 新增術式、術士或關卡後不必再改這一頁。
 */
import { enemyCatalog } from "../config/index.js";
import { SKILL_LABELS, allTechniques } from "../game/techniques.js";
import { STG, SV } from "../game/progress.js";
import { isBirthdayEventActive } from "../birthday-event.js";
import { ALLWEAPON } from "../game/weapons.js";
import { XS, xSub, xSide, xbt, xh, xic } from "./menu.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** 技能費用：數字就顯示數字；函式（依狀況變動）顯示「依狀況」 */
const costText = (cost) => (typeof cost === "number" ? (cost > 0 ? `${cost} 能量` : "無消耗") : cost == null ? "無消耗" : "依狀況");
const pct = (f) => `${Math.round(f * 100)}%`;

/** 一個技能的詳細資料（純資料，方便測試） */
export function skillFacts(sk, i) {
  const parts = [costText(sk.cost)];
  if (sk.cd) parts.push(`冷卻 ${sk.cd} 秒`);
  if (sk.backlash) parts.push(`反噬 ${pct(sk.backlash)} 最大生命`);
  if (sk.hpCost) parts.push(`代價 ${pct(sk.hpCost)} 最大生命`);
  return { key: SKILL_LABELS[i] ?? "", name: sk.name, facts: parts.join(" · "), desc: sk.desc ?? "" };
}

/** 術式場的詳細資料 */
export function domainFacts(d) {
  const parts = [];
  if (d.energyFrac) parts.push(`需要並消耗 ${pct(d.energyFrac)} 能量`);
  if (d.hpFrac) parts.push(`消耗 ${pct(d.hpFrac)} 最大生命`);
  if (d.backlash) parts.push(`反噬 ${pct(d.backlash)} 最大生命`);
  return { name: d.name, color: d.color, facts: parts.join(" · ") || "無額外代價", desc: d.desc ?? "" };
}

/** 這隻術士是哪些關卡的主力 */
export const stagesOfFoe = (name) => STG.filter((s) => s.foes?.includes(name)).map((s) => s.n);

function mineView(v) {
  const techs = allTechniques().filter((t) => t.weapon !== "星願" || SV.own.includes(13));
  const weapons = ALLWEAPON.getWeapon();
  if (!techs.length) return v.append(xh("x-ds", "還沒有任何術式。"));
  if (!techs.some((t) => t.weapon === XS.tdSel)) XS.tdSel = techs[0].weapon;
  const L = xh("x-sc");
  L.dataset.sc = "l";
  L.append(xh("x-h", `術式武器 ${techs.length} 把`));
  const list = xh("x-lst");
  for (const t of techs) {
    const id = weapons.findIndex((w) => w.name === t.weapon);
    const own = id >= 0 && SV.own.includes(id);
    const b = xbt(
      "x-cd" + (XS.tdSel === t.weapon ? " on" : ""),
      `<span class="x-tx"><b>${esc(t.weapon)}</b><small>${t.skills.length} 個技能${t.domains.length ? ` · ${t.domains.length} 個術式場` : ""}${t.meter ? ` · ${esc(t.meter.name)}` : ""}</small></span><span class="rt" style="color:var(${own ? "--ok" : "--mu"});font-weight:700">${own ? "已擁有" : "未擁有"}</span>`,
      () => xSub("tdSel", t.weapon),
    );
    b.style.setProperty("--a", t.color);
    list.append(b);
  }
  L.append(list);

  const t = techs.find((x) => x.weapon === XS.tdSel);
  const dt = xh("x-pn x-dt");
  dt.style.setProperty("--a", t.color);
  dt.append(xh("x-stn", esc(t.weapon)));
  dt.firstChild.style.setProperty("--a", t.color);
  if (t.meter) dt.append(xh("x-ds", `專屬資源條：<b>${esc(t.meter.name)}</b>（顯示在能量條旁，由這套術式自己累積與消耗）`));
  dt.append(xh("x-h", "技能"));
  const sl = xh("x-lst");
  t.skills.forEach((sk, i) => {
    const f = skillFacts(sk, i);
    const r = xh("x-cd");
    r.style.setProperty("--a", t.color);
    r.append(xh("x-tx", `<b><kbd>${esc(f.key)}</kbd> ${esc(f.name)}</b><small>${esc(f.facts)}</small><p style="margin:4px 0 0">${esc(f.desc)}</p>`));
    sl.append(r);
  });
  dt.append(sl);
  if (t.domains.length) {
    dt.append(xh("x-h", "術式場"));
    const dl = xh("x-lst");
    for (const d of t.domains) {
      const f = domainFacts(d);
      const r = xh("x-cd");
      r.style.setProperty("--a", f.color ?? t.color);
      r.append(xh("x-tx", `<b>${esc(f.name)}</b><small>${esc(f.facts)}</small><p style="margin:4px 0 0">${esc(f.desc)}</p>`));
      dl.append(r);
    }
    dt.append(dl);
  }
  const w = xh("x-split sd");
  w.append(L, xSide([dt]));
  v.append(w);
}

function foeView(v) {
  const foes = enemyCatalog.all().filter((d) => d.art && (d.typeId !== 200 || isBirthdayEventActive()));
  const L = xh("x-sc");
  L.dataset.sc = "l";
  L.append(xh("x-h", `術士 ${foes.length} 種`));
  const list = xh("x-lst");
  for (const d of foes) {
    const where = stagesOfFoe(d.name);
    const r = xh("x-cd");
    r.style.setProperty("--a", d.color);
    r.append(
      xic("e" + d.typeId, d.color, 26),
      xh(
        "x-tx",
        `<b>${esc(d.name)} · 術式「${esc(d.art)}」</b><small>第 ${d.unlockWave} 波起出現 · 血量 ${d.maxHealth}${where.length ? ` · 主力於：${esc(where.join("、"))}` : ""}</small><p>${esc((d.legend ?? "").replace(/^[^：]*：/, ""))}${d.elite ? `　精英版「${esc(d.elite.n)}」` : ""}</p>`,
      ),
    );
    list.append(r);
  }
  L.append(list);
  v.append(L);
}

/** 術式圖鑑頁（選單分頁 s） */
export function xTechDex(v) {
  XS.td ??= "w";
  const fl = xh("x-flt");
  [["w", "我的術式"], ["e", "術士術式"]].forEach(([k, n]) => fl.append(xbt("x-f" + (XS.td === k ? " on" : ""), n, () => xSub("td", k))));
  v.append(fl);
  (XS.td === "e" ? foeView : mineView)(v);
}
