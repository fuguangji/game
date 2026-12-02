/**
 * ui/feedback — 讓操作「有回應」：toast 通知與確認對話框
 *
 * - toast：不擋操作的小提示（購買成功、裝備完成、錯誤…），自動消失，螢幕閱讀器會朗讀
 * - confirmDialog：取代瀏覽器內建的 window.confirm（樣式一致、可用鍵盤、可顯示多行說明）
 *
 * 兩者都只在第一次呼叫時才建立 DOM，所以載入模組本身沒有副作用。
 */
import { h } from "../core/dom-utils.js";

const MAX_TOASTS = 4;
let toastHost = null;
let activeDialog = null;

function ensureToastHost() {
  if (toastHost?.isConnected) return toastHost;
  toastHost = h("div", { class: "ns-toasts", role: "status", "aria-live": "polite", "aria-atomic": "false" });
  document.body.append(toastHost);
  return toastHost;
}

/**
 * 顯示一則 toast
 * @param {string} message
 * @param {{type?: "info"|"success"|"warn"|"error", duration?: number}} [options]
 * @returns {() => void} 手動關閉的函式
 */
export function toast(message, { type = "info", duration = 3200 } = {}) {
  const host = ensureToastHost();
  const item = h("div", { class: `ns-toast ns-toast-${type}` }, String(message));
  host.append(item);
  while (host.children.length > MAX_TOASTS) host.children[0].remove?.();
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    item.classList.add("out");
    setTimeout(() => item.remove?.(), 200);
  };
  if (duration > 0) setTimeout(close, duration);
  item.addEventListener("click", close);
  return close;
}

/**
 * 顯示確認對話框
 * @param {{title: string, body?: string|Node, confirmText?: string, cancelText?: string, danger?: boolean}} options
 * @returns {Promise<boolean>} 按「確定」回傳 true；按取消、Esc 或點背景回傳 false
 */
export function confirmDialog({ title, body = "", confirmText = "確定", cancelText = "取消", danger = false }) {
  activeDialog?.(false); // 同一時間只留一個對話框
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const confirmBtn = h("button", { type: "button", class: `x-btn ${danger ? "dng" : "pri"}` }, confirmText);
    const cancelBtn = h("button", { type: "button", class: "x-btn" }, cancelText);
    const lines = typeof body === "string" ? body.split("\n").map((line) => h("p", {}, line)) : [body];
    const sheet = h("div", { class: "ns-dialog-sheet", role: "alertdialog", "aria-modal": "true", "aria-label": title },
      h("h2", {}, title),
      h("div", { class: "ns-dialog-body" }, ...lines),
      h("div", { class: "ns-dialog-actions" }, cancelBtn, confirmBtn));
    const overlay = h("div", { class: "ns-dialog" }, sheet);
    const finish = (result) => {
      if (activeDialog !== finish) return;
      activeDialog = null;
      globalThis.removeEventListener?.("keydown", onKey, true);
      overlay.remove?.();
      previousFocus?.focus?.();
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault?.(); e.stopPropagation?.(); finish(false); }
      else if (e.key === "Tab") { // 把焦點鎖在對話框內
        e.preventDefault?.();
        (document.activeElement === confirmBtn ? cancelBtn : confirmBtn).focus();
      }
    };
    confirmBtn.addEventListener("click", () => finish(true));
    cancelBtn.addEventListener("click", () => finish(false));
    overlay.addEventListener("pointerdown", (e) => { if (e.target === overlay) finish(false); });
    activeDialog = finish;
    globalThis.addEventListener?.("keydown", onKey, true);
    document.body.append(overlay);
    (danger ? cancelBtn : confirmBtn).focus(); // 危險操作預設停在「取消」，避免手滑
  });
}

/**
 * 多選項對話框（確認框只有「確定／取消」，遇到要三選一的情況用這個）
 * @param {{title: string, body?: string|Node, choices: {value: string, label: string, hint?: string, danger?: boolean, primary?: boolean}[], cancelText?: string}} options
 * @returns {Promise<string|null>} 玩家選的 value；按取消、Esc 或點背景回傳 null
 */
export function choiceDialog({ title, body = "", choices, cancelText = "先不處理" }) {
  activeDialog?.(null);
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const lines = typeof body === "string" ? body.split("\n").map((line) => h("p", {}, line)) : [body];
    const buttons = choices.map((c) => h("div", { class: "ns-choice" },
      h("button", { type: "button", class: `x-btn blk ${c.danger ? "dng" : c.primary ? "pri" : ""}`, "data-value": c.value }, c.label),
      c.hint ? h("small", { class: "ns-note" }, c.hint) : null));
    const cancelBtn = h("button", { type: "button", class: "x-btn" }, cancelText);
    const sheet = h("div", { class: "ns-dialog-sheet", role: "alertdialog", "aria-modal": "true", "aria-label": title },
      h("h2", {}, title),
      h("div", { class: "ns-dialog-body" }, ...lines),
      h("div", { class: "ns-choices" }, ...buttons),
      h("div", { class: "ns-dialog-actions" }, cancelBtn));
    const overlay = h("div", { class: "ns-dialog" }, sheet);
    const finish = (result) => {
      if (activeDialog !== finish) return;
      activeDialog = null;
      globalThis.removeEventListener?.("keydown", onKey, true);
      overlay.remove?.();
      previousFocus?.focus?.();
      resolve(result);
    };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault?.(); e.stopPropagation?.(); finish(null); } };
    choices.forEach((c, i) => buttons[i].querySelector("button").addEventListener("click", () => finish(c.value)));
    cancelBtn.addEventListener("click", () => finish(null));
    overlay.addEventListener("pointerdown", (e) => { if (e.target === overlay) finish(null); });
    activeDialog = finish;
    globalThis.addEventListener?.("keydown", onKey, true);
    document.body.append(overlay);
    buttons[0]?.querySelector("button")?.focus();
  });
}

/**
 * 生日通關專用的星夜祝賀畫面。保留確認對話框的鍵盤操作與焦點管理，
 * 但使用獨立的視覺層，避免影響全站其他確認視窗。
 */
export function birthdayCelebrationDialog({ title, body = "", confirmText = "收下祝福", cancelText = "關閉" }) {
  activeDialog?.(false);
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const confirmBtn = h("button", { type: "button", class: "x-btn pri" }, confirmText);
    const cancelBtn = h("button", { type: "button", class: "x-btn" }, cancelText);
    const stars = Array.from({ length: 16 }, () => h("span", { class: "ns-bday-star", "aria-hidden": "true" }, "✦"));
    const sky = h("div", { class: "ns-bday-sky", "aria-hidden": "true" },
      h("div", { class: "ns-bday-orbit ns-bday-orbit-a" }),
      h("div", { class: "ns-bday-orbit ns-bday-orbit-b" }),
      h("div", { class: "ns-bday-core" }, h("span", {}, "✦")),
      ...stars);
    const bodyNode = h("p", { class: "ns-bday-message" }, body);
    const sheet = h("section", { class: "ns-dialog-sheet ns-bday-sheet", role: "alertdialog", "aria-modal": "true", "aria-label": title },
      sky,
      h("div", { class: "ns-bday-kicker" }, "A NIGHT WRITTEN IN STARS"),
      h("div", { class: "ns-bday-title" }, title),
      h("div", { class: "ns-bday-name" }, "榆"),
      h("div", { class: "ns-bday-divider" }, "✧　✦　✧"),
      h("div", { class: "ns-dialog-body ns-bday-copy" }, bodyNode),
      h("div", { class: "ns-dialog-actions" }, cancelBtn, confirmBtn));
    const overlay = h("div", { class: "ns-dialog ns-bday-dialog" }, sheet);
    const finish = (result) => {
      if (activeDialog !== finish) return;
      activeDialog = null;
      globalThis.removeEventListener?.("keydown", onKey, true);
      overlay.remove?.();
      previousFocus?.focus?.();
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault?.(); e.stopPropagation?.(); finish(false); }
      else if (e.key === "Tab") {
        e.preventDefault?.();
        (document.activeElement === confirmBtn ? cancelBtn : confirmBtn).focus();
      }
    };
    confirmBtn.addEventListener("click", () => finish(true));
    cancelBtn.addEventListener("click", () => finish(false));
    overlay.addEventListener("pointerdown", (e) => { if (e.target === overlay) finish(false); });
    activeDialog = finish;
    globalThis.addEventListener?.("keydown", onKey, true);
    document.body.append(overlay);
    confirmBtn.focus();
  });
}