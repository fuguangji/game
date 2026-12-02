/** game/progress — 存檔、關卡、結算、暫停 */
import { GameEvents, bus } from "../core/event-bus.js";
import { G } from "../core/game-state.js";
import { KEYS, isPlainObject, store } from "../core/save-store.js";
import { fsm } from "../core/state-machine.js";
import { $ } from "../core/viewport.js";
import { keys, mouse, ta, tm } from "./battle.js";
import { bankChips } from "./chips.js";
import { bossCatalog } from "../config/index.js";
import { endTrain } from "./training.js";
import { xPause } from "../ui/menu.js";
import { showOv } from "../ui/render.js";
import { onlineState } from "./online-state.js";
import { birthdayCelebrationDialog } from "../ui/feedback.js";
import { BIRTHDAY_CLEAR_MESSAGE, isBirthdayEventActive } from "../birthday-event.js";

export const SV = {
  coins: 0,
  up: {},
  own: [7], // 起始武器：符咒（見 weapons.js 的 STARTER_WEAPON）
  clr: [],
  sb: [],
  sel: 0,
  sh: 0,
  co: 0,
  chips: {},
  mods: {},
  chars: [0],
  char: 0,
  items: { heal: 2, shield: 1, ammo: 1 },
  bagSel: ["heal", "shield", "ammo"],
  birthdayUnlocked: false, // 隱藏生日關卡是否已被發現
  sv: 1, // 關卡表版本（見 migrateSave）；舊存檔沒有這個欄位，載入時會補成 1
};
/** 把存檔合併進預設值；型別不符或不是有限數的欄位一律忽略（防止存檔損毀或被竄改） */
export function mergeSave(target, saved, { allowUnknown = true } = {}) {
  for (const k of Object.keys(saved)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue; // 防止原型污染
    const a = target[k], b = saved[k];
    if (!(k in target)) { if (allowUnknown) target[k] = b; continue; }
    const ok = Array.isArray(a) ? Array.isArray(b)
      : typeof a === "number" ? typeof b === "number" && Number.isFinite(b)
      : a !== null && typeof a === "object" ? isPlainObject(b)
      : typeof a === typeof b;
    if (ok) target[k] = b;
  }
}
export let SV_DEFAULTS; // 初始化在 init()

/** 存檔寫入後的通知（雲端同步用來知道「本機有變動」）。回傳取消訂閱的函式 */
const saveListeners = new Set();
export function onSave(fn) {
  saveListeners.add(fn);
  return () => saveListeners.delete(fn);
}

/**
 * 把任意來源的存檔（雲端、匯入…）整理成目前版本的完整存檔：以預設值為底、只接受型別相符的欄位、搬移舊版關卡編號。
 * 不會修改傳入的物件，也不會動到 SV。
 */
export function normalizeSave(raw) {
  const next = JSON.parse(JSON.stringify(SV_DEFAULTS));
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const copy = JSON.parse(JSON.stringify(raw));
    migrateSave(copy); // 先搬移再合併：舊存檔的 sv 欄位才不會被預設值蓋掉
    mergeSave(next, copy, { allowUnknown: false });
  }
  return next;
}

/** 關卡表版本。2 = 在「無盡深淵」前面新增 4 關，無盡從第 8 個變成最後一個（第 12 個） */
export const SAVE_STAGE_LAYOUT = 2;
const LEGACY_ENDLESS_INDEX = 8;

/**
 * 把舊版存檔搬到目前的關卡表：舊存檔的「無盡深淵」紀錄（sb[8]、選取中的關卡）移到新的最後一格，
 * 原本那一格變成新關卡（從 0 開始）。就地修改並回傳同一個物件；已經是新版或不是物件就不動。
 */
export function migrateSave(save) {
  if (!save || typeof save !== "object") return save;
  const version = Number.isFinite(save.sv) ? save.sv : 1;
  if (version >= SAVE_STAGE_LAYOUT) return save;
  const endless = STG.length - 1;
  if (endless > LEGACY_ENDLESS_INDEX) {
    if (Array.isArray(save.sb) && Number.isFinite(save.sb[LEGACY_ENDLESS_INDEX])) {
      save.sb[endless] = Math.max(Number(save.sb[endless]) || 0, save.sb[LEGACY_ENDLESS_INDEX]);
      save.sb[LEGACY_ENDLESS_INDEX] = 0;
    }
    if (Array.isArray(save.clr) && save.clr[LEGACY_ENDLESS_INDEX]) save.clr[LEGACY_ENDLESS_INDEX] = 0; // 舊的無盡紀錄不是新關卡的通關紀錄
    if (save.sel === LEGACY_ENDLESS_INDEX) save.sel = endless;
  }
  save.sv = SAVE_STAGE_LAYOUT;
  return save;
}
// 功能：保存或讀取「save」相關資料。
export let save, UL, WPR, WPC, UC, UB, CC, CN, UPD; // 初始化在 init()
export const STG = [
    // 每關欄位：n 名稱、d 一句話簡介、g 目標波數（0 = 無盡）、hm 敵人血量倍率、cm 金幣倍率、dn 牆密度、c 代表色、
    //   foes 這關的「主力術士」（名稱見 config/enemy-catalog.js；生成時權重 ×3，其餘已解鎖的術士仍會零星出現）、
    //   terrain 特殊地形密度（方塊名稱 → 每格機率，見 tiles.js）、boss 指定 Boss 編號（省略 = 關卡順序）
    { n: "試煉場", d: "入門試煉：幾名低階術士陪你練手，先熟悉閃避與術式。", g: 5, hm: 0.8, cm: 1, dn: 0.16, c: "#3dff8f",
      foes: ["疾行術士", "穿心術士", "焚天術士"], terrain: {} },
    { n: "符籙街區", d: "貼滿符籙的舊街區：爆符與扇影在巷口埋伏，小心連環爆炸。", g: 8, hm: 1, cm: 1.2, dn: 0.235, c: "#22e6ff",
      foes: ["爆符術士", "扇影術士", "疾行術士"], terrain: { 治療泉: 0.006 } },
    { n: "咒文峽谷", d: "回聲不絕的峽谷，凝霜與尋蹤術士會從兩側封鎖你的走位。", g: 10, hm: 1.2, cm: 1.5, dn: 0.3, c: "#bd70ff",
      foes: ["凝霜術士", "尋蹤術士", "扇影術士"], terrain: { 炸藥桶: 0.012, 治療泉: 0.006 } },
    { n: "結界核心", d: "層層結界圍成的迷宮，結界與引力術士會逼你進入縮影術士的射程。", g: 12, hm: 1.4, cm: 2, dn: 0.2, c: "#ff51a5",
      foes: ["結界術士", "引力術士", "縮影術士"], terrain: { 炸藥桶: 0.012, 岩漿地板: 0.03, 治療泉: 0.006 } },
    { n: "霜華港灣", d: "冰封的港口，冰面讓你滑行；設伏術士在冰下佈滿地網。", g: 14, hm: 1.6, cm: 2.4, dn: 0.22, c: "#9ae6ff",
      foes: ["凝霜術士", "設伏術士", "穿心術士"], terrain: { 炸藥桶: 0.012, 冰面: 0.07, 治療泉: 0.006 } },
    { n: "瘴氣巢穴", d: "毒瘴瀰漫的巢穴，瘴癘、役靈與蠱術士以數量壓制你。", g: 16, hm: 1.8, cm: 2.8, dn: 0.28, c: "#9dff3d",
      foes: ["瘴癘術士", "役靈術士", "蠱術士"], terrain: { 炸藥桶: 0.012, 毒氣地板: 0.06, 治療泉: 0.006 } },
    { n: "虛空術場", d: "沒有上下的術場：縮影、封印與引力術士輪番封住你的術式。", g: 18, hm: 2, cm: 3.2, dn: 0.2, c: "#8787ff",
      foes: ["縮影術士", "封印術士", "引力術士"], terrain: { 炸藥桶: 0.012, 毒氣地板: 0.02, 治療泉: 0.006 } },
    { n: "天階塔", d: "通往終焉的高塔：天光與落星術士的遠程火力幾乎沒有死角。", g: 20, hm: 2.2, cm: 4, dn: 0.24, c: "#ff53a0",
      foes: ["天光術士", "落星術士", "封印術士"], terrain: { 炸藥桶: 0.012, 岩漿地板: 0.03, 治療泉: 0.006 } },
    // 第 8~11 關：每關有自己的地形主題，Boss 沿用既有的（boss 欄位 = Boss 編號）
    { n: "熔爐祭壇", d: "以岩漿獻祭的祭壇：焚天、殉爆與破陣術士要把你逼進熔岩。", g: 22, hm: 2.4, cm: 4.4, dn: 0.22, c: "#ff7a3d", boss: 1,
      foes: ["焚天術士", "殉爆術士", "落星術士", "破陣術士"], terrain: { 炸藥桶: 0.012, 岩漿地板: 0.06, 治療泉: 0.006 } },
    { n: "雷鳴原野", d: "磁暴籠罩的原野，磁化地板會拖慢你；雷鳴術士的雷環封鎖整片空地。", g: 24, hm: 2.6, cm: 4.8, dn: 0.18, c: "#ffe14a", boss: 4,
      foes: ["雷鳴術士", "天光術士", "輪轉術士"], terrain: { 炸藥桶: 0.012, 磁化地板: 0.06, 治療泉: 0.006 } },
    { n: "稜鏡迴廊", d: "折射一切的迴廊：縮影、輪轉、封印與尋蹤術士從各個角度同時出手。", g: 26, hm: 2.8, cm: 5.2, dn: 0.26, c: "#7fffe0", boss: 2,
      foes: ["縮影術士", "輪轉術士", "封印術士", "尋蹤術士"], terrain: { 炸藥桶: 0.012, 磁化地板: 0.03, 治療泉: 0.006 } },
    { n: "終焉黎明", d: "最後的試煉：各系術士精銳齊聚，連回春術士都會替他們續命。", g: 28, hm: 3, cm: 6, dn: 0.2, c: "#ff5a7a", boss: 7,
      foes: ["天光術士", "落星術士", "雷鳴術士", "回春術士", "破陣術士"], terrain: { 炸藥桶: 0.012, 岩漿地板: 0.04, 治療泉: 0.006 } },
    // 無盡模式必須是最後一個（g = 0）；新增關卡請插在它前面，並把 SAVE_STAGE_LAYOUT 加 1、補 migrateSave
    { n: "無盡深淵", d: "沒有終點的深淵：所有術士與所有地形，撐得越久越強。", g: 0, hm: 2.4, cm: 3, dn: 0.235, c: "#ffd23a",
      terrain: { 炸藥桶: 0.012, 冰面: 0.02, 岩漿地板: 0.02, 毒氣地板: 0.02, 磁化地板: 0.02, 治療泉: 0.006 } },
  ],
  ST = () => (isBirthdayEventActive() && SV.sel === STG.length ? BIRTHDAY_STAGE : STG[SV.sel]) || STG[0];

/**
 * 第 wave 波（Boss 波）要出哪一隻 Boss 的順序。
 * - 一般關卡：該關的 boss 欄位；沒寫就等於關卡順序（第 N 關打第 N 隻）
 * - 無盡模式：每 5 波輪流，輪完自動回到第一隻，Boss 數量增減都不必改這裡
 */
export const bossIndexAt = (wave) => (ST().g ? (ST().boss ?? SV.sel) : (Math.max(1, Math.ceil(wave / 5)) - 1) % bossCatalog.count);

/** 圖鑑用：這隻 Boss 會在哪些關卡出現（由關卡表推導，不用手寫） */
export function bossAppearance(index) {
  const stages = STG.filter((s, i) => s.g && (s.boss ?? i) === index).map((s) => `${s.n}最終波`);
  const first = 5 * (index + 1), cycle = 5 * bossCatalog.count;
  return [...stages, `無盡模式第 ${first} 波起每 ${cycle} 波`].join("；");
}
// 關卡表之外的生日限定關卡；不改動既有關卡索引與無盡模式位置。
export const BIRTHDAY_STAGE = Object.freeze({
  n: "未寄出的星光",
  d: "星願守衛仍在星夜深處等候；焚天、雷鳴、封印、瘴癘與凝霜等術士也會輪番現身，讓這場星夜試煉更加多變。",
  g: 5,
  hm: 1.35,
  cm: 1,
  dn: 0.08,
  c: "#e8b8ff",
  hidden: true,
  hiddenEnemyType: 200,
  foes: ["焚天術士", "雷鳴術士", "封印術士", "瘴癘術士", "凝霜術士", "尋蹤術士", "輪轉術士"],
  terrain: {},
});

// 通關結算
export function win() {
  G.cor += Math.ceil(ST().g / 3);
  G.coins += Math.round(ST().g * 20 * ST().cm);
  fsm.transition("over");
  G.won = 1;
  SV.coins += G.coins;
  SV.sh += G.shd;
  SV.co += G.cor;
  bankChips();
  SV.clr[SV.sel] = 1;
  SV.sb[SV.sel] = Math.max(SV.sb[SV.sel] || 0, G.wave);
  const birthdayClear = !!ST().hidden;
  if (birthdayClear && !SV.own.includes(13)) SV.own.push(13); // 通關獎勵：限定術式武器「星願」
  save();
  if (birthdayClear && typeof document !== "undefined") {
    setTimeout(() => { void birthdayCelebrationDialog(BIRTHDAY_CLEAR_MESSAGE); }, 700);
  }
  G.overT = 0.6;
  G.shown = 0;
}
// 放棄本局並結算
export function quit() {
  const quitEvent = { cancel: false };
  bus.emit(GameEvents.QUIT_REQUESTED, quitEvent); // 監聽者可攔截
  if (quitEvent.cancel) return;
  if (fsm.state !== "play" && fsm.state !== "shop") return;
  if (!G.train) {
    bankChips();
    SV.coins += G.coins;
    SV.sh += G.shd;
    SV.co += G.cor;
    SV.sb[SV.sel] = Math.max(SV.sb[SV.sel] || 0, G.wave);
    save();
  }
  fsm.transition("over");
  G.shown = 1;
  $("sh").classList.add("h");
  showOv(G.train ? 0 : 1);
  endTrain();
}
// 暫停：清除輸入並顯示暫停選單
export function pause() {
  if (onlineState.active) { if (!document.hidden) onlineState.onPauseRequest?.(); return; } // 線上對戰：別人還在打，不能凍結
  if (fsm.state !== "play") return;
  fsm.transition("pause");
  xPause();
  for (const k in keys) keys[k] = false;
  mouse.down = false;
  tm.id = null;
  ta.id = null;
  ta.act = false;
  G.drag = null;
  $("ps").classList.remove("h");
}
// 從暫停回到戰鬥
export function resume() {
  if (fsm.state !== "pause") return;
  fsm.transition("play");
  $("ps").classList.add("h");
  bus.emit(GameEvents.GAME_RESUMED);
}
// 切換暫停
export function togglePause() {
  if (fsm.state === "play") pause();
  else if (fsm.state === "pause") resume();
}

/** 本模組「載入時才執行」的程式（填入資料表、註冊事件…）。由 main.js 依原本順序呼叫，避免模組互相引用時的載入順序問題。 */
export function init() {

G.AA = 1;
G.tgLast = null;
G.coins = 0;
G.RUN = { dmg: 0 };
SV_DEFAULTS = JSON.parse(JSON.stringify(SV));
 // 預設存檔（套用雲端存檔時當底）
mergeSave(SV, store.getJSON(KEYS.save, isPlainObject, {}));
migrateSave(SV);
save = () => {
    store.setJSON(KEYS.save, SV);
    for (const fn of saveListeners) {
      try { fn(); } catch (error) { console.error("[save] listener failed", error); }
    }
  };
UL = (k) => (SV.up[k] || 0) + ((G.CHR && G.CHR["L" + k]) || 0);
WPR = [
    // 武器價格（索引＝武器編號，見 weapons.js 的順序）：青羽鎩、未雨鎩、閃霰劍、塵流懸液、噐體熔融、銘骨衍枝曲、驥隱流楓、符咒（起始，免費）、泱懸伏鏢、霆淵弓、霜鏡扇、琉璃盞、初雪笛
    1000, 1000, 1300, 1000, 1200, 1000, 1400, 0, 1000, 1500, 1300, 1400, 1200, 0
  ];
WPC = Array(WPR.length).fill("coins");
UC = {
    hp: "sh",
    spd: "sh",
    dsh: "sh",
    mag: "sh",
    reg: "sh",
    dmg: "co",
    gold: "co",
  };
UB = { hp: 40, spd: 50, dsh: 50, mag: 60, reg: 60, dmg: 8, gold: 8 };
CC = { coins: "#ffd23a", sh: "#4de1ff", co: "#ff4dff" };
CN = { coins: "金幣", sh: "碎片", co: "晶核" };
UPD = [
    { k: "hp", n: "最大血量", d: "+10", b: 60, m: 10 },
    { k: "spd", n: "移動速度", d: "+4%", b: 80, m: 8 },
    { k: "mag", n: "彈匣容量", d: "+10%", b: 90, m: 8 },
    { k: "reg", n: "彈藥回復", d: "+8%", b: 90, m: 8 },
    { k: "dmg", n: "傷害", d: "+6%", b: 120, m: 10 },
    { k: "dsh", n: "衝刺冷卻", d: "-6%", b: 80, m: 6 },
    { k: "gold", n: "金幣加成", d: "+10%", b: 100, m: 8 },
  ];

G.won = 0;
G.shd = 0;
G.cor = 0;
G.pts = 0;
G.train = false;
G.god = true;
G.fz = false;
G.inf = true;

$("qt").onclick = pause;

$("rs").onclick = resume;

$("qb").onclick = () => {
  $("ps").classList.add("h");
  fsm.transition("play");
  quit();
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
}

