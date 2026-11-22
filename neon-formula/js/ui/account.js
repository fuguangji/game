/** ui/account — 個人檔案頁面（遊戲端接合）：把遊戲的資料與動作包成 ProfileBridge，交給 ProfilePage 顯示 */
import { API_BASE } from "../account/config.js";
import { AccountView, accountService } from "../account/index.js";
import { settings } from "../core/settings-store.js";
import { KEYS, isPlainObject, store } from "../core/save-store.js";
import { fsm } from "../core/state-machine.js";
import { CloudSync } from "../account/cloud-sync.js";
import { takeLoginRedirect } from "../account/account-view.js";
import { onlineState } from "../game/online-state.js";
import { toast } from "./feedback.js";
import { G } from "../core/game-state.js";
import { MW } from "../core/viewport.js";
import { CHS } from "../game/chips.js";
import { STG, SV, SV_DEFAULTS, normalizeSave, onSave, save } from "../game/progress.js";
import { startTutorial } from "../game/tutorial.js";
import { startShopGuide } from "./shop-guide.js";
import { ALLWEAPON, applyLO } from "../game/weapons.js";
import { ProfilePage } from "../profile/profile-page.js";
import { RealtimeClient, toRealtimeUrl } from "../profile/realtime-client.js";
import { onlineMatch } from "../game/online-match.js";
import { AAH, setAA } from "./hud.js";
import { xGo } from "./menu.js";
import { showOv } from "./render.js";

/** 把雲端存檔安全地套用到本機：以預設值為底，只接受型別相符的欄位，並刷新畫面與出戰配置 */
export function applyRemoteSave(remoteSave) {
  const next = normalizeSave(remoteSave); // 補預設值、只收型別相符的欄位、搬移舊版關卡編號（見 progress.js）
  for (const key of Object.keys(SV)) delete SV[key];
  Object.assign(SV, next);
  G.CHR = CHS[SV.char] || CHS[0];
  save();
  applyLO();
  if (window.upd) window.upd();
}

/**
 * 從帳號中心登入回到遊戲後的提示（只有「是從遊戲按『前往帳號中心』離開的」才會顯示）。
 * 登入狀態本身由 Firebase 共用登入（同源、瀏覽器本機持久化）還原，這裡只負責告訴玩家下一步。
 */
export async function announceLoginReturn() {
  if (!takeLoginRedirect()) return;
  await accountService.restore().catch(() => {});
  if (accountService.signedIn) toast(`已從帳號中心登入：${accountService.displayName}。雲端存檔會自動啟用並開始同步，不需要設定密碼。`, { type: "success", duration: 6000 });
  else toast("沒有完成登入，目前仍是訪客模式（進度保存在這台裝置）。", { type: "info", duration: 5000 });
}

/** 雲端同步引擎（由 main.js 呼叫 configureCloudSync() 後才存在；之前是 null） */
export let cloudSync = null;

/**
 * 建立雲端同步並接上遊戲：本機存檔一有變動就排程上傳；回到分頁、恢復網路、回到主選單時檢查雲端有沒有新進度。
 * 只在瀏覽器環境啟動；沒登入或沒解鎖金鑰時什麼都不會發生，不影響單機遊玩。
 */
export function configureCloudSync() {
  if (cloudSync) return cloudSync;
  cloudSync = new CloudSync({
    service: accountService,
    bridge: {
      getSave: () => JSON.parse(JSON.stringify(SV)),
      applySave: applyRemoteSave,
      normalize: normalizeSave,
      canApply: () => fsm.state === "menu" && !onlineState.active, // 戰鬥、商店、線上對戰中不替換存檔
    },
    storage: {
      get: () => store.getJSON(KEYS.cloudSync, isPlainObject, null),
      set: (meta) => store.setJSON(KEYS.cloudSync, meta),
      clear: () => store.remove(KEYS.cloudSync),
    },
    defaults: SV_DEFAULTS,
    autoEnabled: () => settings.get("cloudAutoSync"),
  });
  onSave(() => cloudSync.markDirty());
  fsm.onEnter("menu", () => cloudSync.poke("pending"));
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") cloudSync.poke("poll");
      else cloudSync.flush();
    });
    globalThis.addEventListener?.("online", () => cloudSync.poke("poll"));
    globalThis.addEventListener?.("pagehide", () => cloudSync.flush());
    const timer = setInterval(() => { if (document.visibilityState === "visible") cloudSync.poke("poll"); }, 300_000);
    timer?.unref?.(); // 不要讓這個計時器拖住 Node（測試）結束
  }
  return cloudSync;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** 線上對戰的設定（由 main.js 在所有模組載入完成後呼叫一次；放在載入時執行會碰到循環匯入）：用登入帳號的 token 連後端，結算後回到「個人檔案」分頁 */
export function configureOnline() {
  onlineMatch.configure({
    createClient: () => new RealtimeClient({ url: toRealtimeUrl(API_BASE), getToken: () => accountService.getFreshAccessToken() }),
    backToMenu: () => { showOv(0); xGo("a"); },
  });
}

/** 個人檔案頁面需要的遊戲資料與動作（頁面本身不直接碰遊戲內部） */
const profileBridge = {
  getSave: () => JSON.parse(JSON.stringify(SV)),
  applySave: applyRemoteSave,
  getProgress: () => ({
    clearedStages: (Array.isArray(SV.clr) ? SV.clr : []).filter(Boolean).length, // 存檔欄位被改壞時也不會讓頁面崩潰
    totalStages: STG.length,
    bestScore: G.best ?? 0,
    ownedWeapons: (SV.own || []).length,
    totalWeapons: ALLWEAPON.getWeapon().length,
    ownedCharacters: (SV.chars || []).length,
    totalCharacters: CHS.length,
  }),
  getRoleColor: () => (HEX_COLOR.test(G.CHR?.c) ? G.CHR.c : "#8fe3cf"),
  getAutoAim: () => G.AA,
  setAutoAim: (mode) => setAA(mode),
  get autoAimLabels() { return AAH; }, // 用到時才讀取（避免模組載入順序問題）
  replayTutorial: () => startTutorial(),
  replayShopGuide: () => startShopGuide(),
  goTo: (tab) => xGo(tab),
  get online() { return onlineMatch; }, // 線上對戰控制器（連線、開始、結算都在這裡；頁面只是它的檢視）
  getPlayerPosition: () => (G.pl ? { x: Math.max(0, Math.min(1, G.pl.x / MW)), y: Math.max(0, Math.min(1, G.pl.y / MW)) } : null),
};

// 功能：建立「個人檔案」頁面（個人檔案、設定、外觀、雲端同步、線上聯機）。
export function xAccount(v) {
  ProfilePage.mount(v, { bridge: profileBridge, accountService, AccountView, settings, apiBase: API_BASE, cloudSync: configureCloudSync() });
}
