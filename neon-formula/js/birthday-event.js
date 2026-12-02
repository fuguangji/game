/**
 * NEON-FORMULA 限時生日活動設定。
 * 活動日期、提示與通關祝福集中在這裡，方便日後修改。
 */
let cachedMinute = -1;
let cachedActive = false;

/** 依台灣時間判斷活動是否開放；起訖日均包含在內。 */
export function isBirthdayEventActive(now = new Date()) {
  const timestamp = now.getTime();
  if (!Number.isFinite(timestamp)) return false;
  const minute = Math.floor(timestamp / 60000);
  if (minute !== cachedMinute) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Taipei",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(now).map(({ type, value }) => [type, value]),
    );
    const date = Number(`${parts.year}${parts.month}${parts.day}`);
    cachedActive = date >= 20261201 && date <= 20261215;
    cachedMinute = minute;
  }
  return cachedActive;
}

export const BIRTHDAY_EVENT_PROMPT = {
  title: "特別活動：未寄出的星光",
  body: "有一份特別的邀請，已經在星光裡等著了……你願意過去看看嗎？",
  confirmText: "前往限定關卡",
  cancelText: "稍後再說",
};

export const BIRTHDAY_CLEAR_MESSAGE = {
  title: "HAPPY BIRTHDAY",
  body: "{placeholder}，生日快樂！希望新的一歲能有更多值得期待的事，也希望每一次探索，都能遇見屬於你自己的星光。",
  confirmText: "收下祝福",
  cancelText: "關閉",
};
