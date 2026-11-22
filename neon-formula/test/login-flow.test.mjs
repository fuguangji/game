/**
 * 登入流程：登入在共用的帳號中心完成，遊戲從同源的共用登入狀態讀取，並在本機設定／解鎖加密金鑰。
 *   1. 帳號中心登入／登出 → 遊戲（先開著或之後才開）都讀得到
 *   2. 加密金鑰：第一次設定、解鎖、密碼錯誤
 *   3. 遊戲內的登入畫面：只有「前往帳號中心」，沒有密碼欄位；導向網址與回來後的提示
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../js/account/api-client.js";
import { AccountService, autoKeyPassphrase } from "../js/account/account-service.js";
import { AccountView, LOGIN_REDIRECT_FLAG, markLoginRedirect, takeLoginRedirect } from "../js/account/account-view.js";
import { FakeElement, fakeDocument, installFakeDom } from "./fake-dom.mjs";

installFakeDom();

/* ───────────── 假的「共用登入」：和 account/shared-auth.js 同樣的介面，狀態放在「瀏覽器本機持久化」裡 ───────────── */
function makeBrowser() {
  const persisted = { user: null }; // 同源頁面共用的那一份（模擬 Firebase browser-local persistence）
  const observers = new Set(); // 所有已載入共用登入的頁面（帳號中心、遊戲…），跨分頁會被通知
  const notify = () => { for (const fn of [...observers]) fn(persisted.user); };
  /** 每個「頁面」各自一份 auth 介面（像各自載入一次 shared-auth.js），但背後是同一份持久化狀態 */
  const page = () => ({
    signIn: async (email) => { persisted.user = { uid: "u1", email, displayName: "Pilot" }; notify(); return persisted.user; },
    signUp: async (email) => { persisted.user = { uid: "u2", email, displayName: "New" }; notify(); return persisted.user; },
    signOut: async () => { persisted.user = null; notify(); },
    getIdentityToken: async () => `token-for-${persisted.user?.uid}`,
    waitForAuthState: async () => persisted.user, // 重新整理後：從持久化還原
    observeAuth: async (fn) => { observers.add(fn); return () => observers.delete(fn); },
  });
  return { page, persisted };
}

function makeApi(state = {}) {
  const log = [];
  state.registered ??= true;
  const api = {
    log, state,
    request: async (path, { method = "GET", body } = {}) => {
      log.push(`${method} ${path}`);
      if (path === "/api/health") return null;
      if (path === "/api/identity/me") return { uid: "x" };
      if (path === "/api/profile/me") return { userId: "u1", displayName: "Pilot" };
      if (path === "/api/profile" && method === "PUT") return { displayName: body.displayName };
      if (path === "/api/keys" && method === "GET") return { registered: state.registered, ...(state.registered ? { blob: "x" } : {}) };
      if (path === "/api/keys" && method === "PUT") { state.registered = true; state.registration = body; return {}; }
      if (path === "/api/auth/logout") return null;
      throw new Error(`unexpected ${method} ${path}`);
    },
  };
  return api;
}

const cryptoFake = {
  unlockAccountKeys: async (_uid, password) => { if (password !== "correct-horse") throw new ApiError("密碼錯誤，無法解開加密金鑰。", { code: "BAD_PASSWORD" }); return { id: "k1" }; },
  createAccountKeys: async (_uid, password) => ({ keys: { id: "k-new", password }, registration: { keyId: "k-new" } }),
};

const makeService = (browser, apiState) => {
  const api = makeApi(apiState);
  return { service: new AccountService({ api, auth: browser.page(), crypto: cryptoFake }), api };
};

/* ───────────── 1. 共用登入 ───────────── */

test("帳號中心登入 → 已經開著的遊戲頁立刻變成已登入（跨分頁通知）", async () => {
  const browser = makeBrowser();
  const game = makeService(browser).service;
  await game.restore();
  assert.equal(game.signedIn, false);
  const center = makeService(browser).service; // 帳號中心那一頁
  await center.restore();
  await center.logIn({ email: "a@b.co", password: "correct-horse" });
  assert.equal(game.signedIn, true);
  assert.equal(game.userId, "u1");
  assert.equal(game.unlocked, false, "這個帳號是舊版自訂密碼加密的 → 自動金鑰解不開，等玩家輸入舊密碼");
  assert.equal(game.needsPassword, true);
});

test("帳號中心登入、導回遊戲（重新載入頁面）→ 遊戲從共用登入還原，不需要再輸入帳號", async () => {
  const browser = makeBrowser();
  const center = makeService(browser).service;
  await center.restore();
  await center.logIn({ email: "a@b.co", password: "correct-horse" });
  const reloadedGame = makeService(browser).service; // 新載入的頁面
  assert.equal(reloadedGame.signedIn, false, "還原之前是未登入");
  await reloadedGame.restore();
  assert.equal(reloadedGame.signedIn, true);
  assert.equal(reloadedGame.userId, "u1");
  assert.equal(await reloadedGame.getFreshAccessToken(), "token-for-u1", "API / WebSocket 用的 token 來自共用登入");
});

test("在帳號中心登出 → 遊戲頁同步登出，加密金鑰一併清掉", async () => {
  const browser = makeBrowser();
  const center = makeService(browser).service, game = makeService(browser).service;
  await center.restore();
  await center.logIn({ email: "a@b.co", password: "correct-horse" });
  await game.restore();
  await game.unlock("correct-horse");
  assert.equal(game.unlocked, true);
  await center.logOut();
  assert.equal(game.signedIn, false);
  assert.equal(game.unlocked, false, "登出後記憶體裡的金鑰不能留著");
  assert.equal(await game.getFreshAccessToken(), null);
});

/* ───────────── 2. 加密金鑰 ───────────── */

test("金鑰：查得到是否已設定；已設定的帳號用密碼解鎖，密碼錯誤維持鎖定", async () => {
  const browser = makeBrowser();
  const { service } = makeService(browser, { registered: true });
  await service.restore();
  await service.signIn?.call;
  await browser.page().signIn("a@b.co");
  await service.restore();
  assert.equal(await service.keysRegistered(), true);
  await assert.rejects(service.unlock("wrong"), (e) => e.code === "BAD_PASSWORD");
  assert.equal(service.unlocked, false);
  assert.deepEqual(await service.unlock("correct-horse"), { created: false });
  assert.equal(service.unlocked, true);
});

test("金鑰：新帳號登入後自動建立並註冊金鑰（用自動密語，不需要玩家輸入密碼）", async () => {
  const browser = makeBrowser();
  const { service, api } = makeService(browser, { registered: false });
  await browser.page().signIn("new@b.co");
  await service.restore();
  assert.equal(service.unlocked, true, "restore 之後已自動啟用");
  assert.equal(service.needsPassword, false);
  assert.ok(api.log.includes("PUT /api/keys"), "新金鑰已註冊到伺服器");
  assert.deepEqual(api.state.registration, { keyId: "k-new" });
  assert.equal(await service.keysRegistered(), true);
  const before = api.log.length;
  assert.equal(await service.enableCloud(), true, "已啟用時重複呼叫直接成功");
  assert.equal(api.log.length, before, "不會再打伺服器");
});

test("金鑰：已用自動密語建立過的帳號，換一台裝置登入也能自動解開", async () => {
  const browser = makeBrowser();
  const seen = [];
  const crypto = {
    unlockAccountKeys: async (uid, secret) => { seen.push(secret); if (secret !== autoKeyPassphrase(uid)) throw new Error("wrong"); return { id: "k1" }; },
    createAccountKeys: cryptoFake.createAccountKeys,
  };
  const service = new AccountService({ api: makeApi({ registered: true }), auth: browser.page(), crypto });
  await browser.page().signIn("a@b.co");
  await service.restore();
  assert.equal(service.unlocked, true);
  assert.deepEqual(seen, [autoKeyPassphrase("u1")], "只需要試自動密語");
});

test("金鑰：舊版用自訂密碼加密的帳號 → 自動解不開，標示需要密碼，輸入舊密碼後解鎖", async () => {
  const browser = makeBrowser();
  const { service } = makeService(browser, { registered: true }); // cryptoFake 只認得 correct-horse
  await browser.page().signIn("a@b.co");
  await service.restore();
  assert.equal(service.unlocked, false);
  assert.equal(service.needsPassword, true);
  await assert.rejects(service.unlock("wrong"), (e) => e.code === "BAD_PASSWORD");
  assert.equal(service.needsPassword, true, "密碼錯誤維持需要密碼");
  await service.unlock("correct-horse");
  assert.equal(service.unlocked, true);
  assert.equal(service.needsPassword, false);
});

test("金鑰：自動啟用遇到網路錯誤不會丟例外，之後可以再試一次", async () => {
  const browser = makeBrowser();
  const state = { registered: true, fail: true };
  const api = makeApi(state);
  const base = api.request;
  api.request = async (path, opts) => { if (path === "/api/keys" && state.fail) throw new ApiError("net", { code: "NETWORK" }); return base(path, opts); };
  const crypto = { ...cryptoFake, unlockAccountKeys: async (uid, secret) => { if (secret !== autoKeyPassphrase(uid)) throw new Error("wrong"); return { id: "k1" }; } };
  const service = new AccountService({ api, auth: browser.page(), crypto });
  await browser.page().signIn("a@b.co");
  await service.restore();
  assert.equal(service.unlocked, false);
  assert.equal(service.needsPassword, false, "只是暫時連不上，不是舊密碼帳號");
  state.fail = false;
  assert.equal(await service.enableCloud(), true);
  assert.equal(service.unlocked, true);
});

test("金鑰：沒登入時查詢或解鎖會得到明確的錯誤", async () => {
  const { service } = makeService(makeBrowser());
  await service.restore();
  await assert.rejects(service.keysRegistered(), (e) => e.code === "NOT_SIGNED_IN");
  await assert.rejects(service.unlock("x"), (e) => e.code === "NOT_SIGNED_IN");
});

/* ───────────── 3. 遊戲內的登入畫面 ───────────── */

function withGlobals(fn) {
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  return async () => {
    const had = { location: Object.getOwnPropertyDescriptor(globalThis, "location"), sessionStorage: Object.getOwnPropertyDescriptor(globalThis, "sessionStorage") };
    const mem = new Map();
    set("location", { href: "https://fuguangji.github.io/game/neon-formula/", origin: "https://fuguangji.github.io", assign() {} });
    set("sessionStorage", { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) });
    try { await fn({ mem }); }
    finally { // 不論測試怎麼改，都把全域變數還原成進來之前的樣子
      for (const [name, descriptor] of Object.entries(had)) descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name];
    }
  };
}

/** 給畫面用的假服務：只有畫面會碰到的成員 */
function fakeViewService(overrides = {}) {
  const svc = new EventTarget();
  const calls = { unlock: [] };
  Object.assign(svc, {
    signedIn: false, unlocked: false, userId: null, profile: null, authReady: true,
    restore: async () => {}, warmUp() {}, downloadSave: async () => { throw new Error("n/a"); }, uploadSave: async () => 1,
    logOut: async () => {},
    keysRegistered: async () => true,
    unlock: async (password, options) => { calls.unlock.push({ password, options }); svc.unlocked = true; svc.dispatchEvent(new CustomEvent("change", { detail: {} })); return { created: !!options?.createIfMissing }; },
  }, overrides);
  svc.calls = calls;
  return svc;
}
const mountView = (service, bridge = {}) => {
  const host = new FakeElement("div");
  fakeDocument.body.append(host);
  const view = AccountView.mount(host, service, { getSave: () => ({}), applySave() {}, ...bridge });
  return { host, view };
};
const buttons = (host) => host.findAll((el) => el.tagName === "BUTTON");
const byText = (host, text) => buttons(host).find((b) => b.textContent.includes(text));
const inputs = (host) => host.findAll((el) => el.tagName === "INPUT");

test("未登入：只有「前往帳號中心登入／註冊」，沒有帳號密碼欄位", withGlobals(() => {
  const { host } = mountView(fakeViewService());
  assert.ok(byText(host, "前往帳號中心登入／註冊"));
  assert.equal(inputs(host).filter((i) => ["password", "email"].includes(i.type)).length, 0, "遊戲內不再輸入密碼");
  assert.ok(!byText(host, "建立帳號"));
}));

test("按下「前往帳號中心」：導向 /game/account/、帶 returnTo 回到目前這一頁，並留下回來時顯示提示的標記", withGlobals(({ mem }) => {
  let target = null;
  const { host } = mountView(fakeViewService(), { navigate: (url) => { target = url; } });
  byText(host, "前往帳號中心登入／註冊").click();
  const url = new URL(target);
  assert.equal(url.origin + url.pathname, "https://fuguangji.github.io/game/account/");
  assert.equal(url.searchParams.get("returnTo"), "https://fuguangji.github.io/game/neon-formula/");
  assert.ok(mem.has(LOGIN_REDIRECT_FLAG), "有標記");
  assert.ok(![...mem.values()].some((v) => /token|password/i.test(v)), "標記裡沒有任何憑證");
}));

test("回來的提示標記：只能取一次、過期（30 分鐘）就失效、沒有標記或壞資料回傳 false", withGlobals(({ mem }) => {
  assert.equal(takeLoginRedirect(), false);
  markLoginRedirect(1_000_000);
  assert.equal(takeLoginRedirect(1_000_000 + 5 * 60_000), true);
  assert.equal(takeLoginRedirect(1_000_000 + 5 * 60_000), false, "取過就清掉");
  markLoginRedirect(1_000_000);
  assert.equal(takeLoginRedirect(1_000_000 + 31 * 60_000), false, "超過 30 分鐘");
  mem.set(LOGIN_REDIRECT_FLAG, "亂寫的");
  assert.equal(takeLoginRedirect(), false);
  assert.equal(mem.has(LOGIN_REDIRECT_FLAG), false, "壞資料也會被清掉");
}));

test("sessionStorage 不可用（無痕模式、被禁用）時，導向仍然可用，不丟例外", withGlobals(() => {
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get() { throw new Error("SecurityError"); } });
  let target = null;
  const { host } = mountView(fakeViewService(), { navigate: (url) => { target = url; } });
  assert.doesNotThrow(() => byText(host, "前往帳號中心登入／註冊").click());
  assert.ok(target.includes("/game/account/"));
  assert.equal(takeLoginRedirect(), false);
}));

test("已登入、一般帳號、金鑰還沒好：顯示「正在自動啟用」，不要求任何密碼，並主動觸發啟用", withGlobals(async () => {
  let enabled = 0;
  const svc = fakeViewService({ signedIn: true, userId: "u2", profile: { displayName: "New" }, needsPassword: false, enabling: false, enableCloud: async () => { enabled++; return false; } });
  const { host } = mountView(svc);
  await new Promise((r) => setImmediate(r));
  assert.ok(host.textContent.includes("自動啟用"));
  assert.equal(inputs(host).filter((i) => i.type === "password").length, 0, "不需要輸入密碼");
  assert.ok(byText(host, "重試"));
  assert.ok(enabled >= 1, "畫面會主動呼叫 enableCloud");
  assert.equal(svc.calls.unlock.length, 0);
}));

test("已登入、舊版密碼帳號：顯示「舊版雲端存檔密碼」，輸入後呼叫 unlock（不建立新金鑰）", withGlobals(async () => {
  const svc = fakeViewService({ signedIn: true, userId: "u1", profile: { displayName: "Pilot" }, needsPassword: true, enabling: false, enableCloud: async () => false });
  const { host } = mountView(svc);
  await new Promise((r) => setImmediate(r));
  assert.ok(host.textContent.includes("舊版"));
  const [pw] = inputs(host).filter((i) => i.type === "password");
  pw.value = "correct-horse";
  host.find((el) => el.tagName === "FORM").dispatch("submit");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(svc.calls.unlock, [{ password: "correct-horse", options: undefined }]);
}));

test("已登入、金鑰已啟用：顯示「雲端存檔已啟用」，不再出現任何密碼欄位", withGlobals(async () => {
  const svc = fakeViewService({ signedIn: true, unlocked: true, userId: "u1", profile: { displayName: "Pilot" }, needsPassword: false, enabling: false });
  const { host } = mountView(svc);
  await new Promise((r) => setImmediate(r));
  assert.ok(host.textContent.includes("雲端存檔已啟用"));
  assert.equal(inputs(host).filter((i) => i.type === "password").length, 0);
}));
