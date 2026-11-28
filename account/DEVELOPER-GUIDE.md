# 共用帳號中心｜開發者整合手冊

> 目標：讓遊戲開發者能直接知道「要連到哪裡」、「怎麼讀登入狀態」及「怎麼使用目前支援的雲端資料功能」。  
> 適用入口：`/game/account/`  
> 正式網址：<https://fuguangji.github.io/game/account/>

本文件以可直接使用的程式碼為主。它只公開遊戲整合所需的介面，不包含伺服器秘密、私密金鑰或內部安全實作。

---

## 1. 帳號頁面應該導向哪裡？

所有遊戲的登入／註冊入口都應導向同一個帳號中心：

```text
https://fuguangji.github.io/game/account/
```

不要為每款遊戲另外製作一套登入頁，也不要導向網站根目錄的 `/account/`（GitHub Pages 專案站台有 `/game/` 路徑）。

### 1.1 最簡單的連結

若只需要前往帳號中心：

```html
<a href="https://fuguangji.github.io/game/account/">
  前往帳號中心
</a>
```

### 1.2 登入後返回原遊戲（建議）

遊戲應將目前頁面網址作為 `returnTo`，讓玩家登入後回到原頁面。

在 NEON-FORMULA 中，請直接使用已存在的網址工具：

```js
import { accountPageUrl } from "./account/config.js";

const url = accountPageUrl({
  returnTo: window.location.href,
});

window.location.assign(url);
```

`accountPageUrl()` 會處理正式帳號中心網址及返回網址。返回位置只接受同一網站來源，避免登入完成後被導向不相關的外部網站。

若是其他遊戲，沒有使用 NEON-FORMULA 的模組，可以使用明確的正式網址：

```js
const accountUrl = new URL(
  "https://fuguangji.github.io/game/account/"
);

accountUrl.searchParams.set("returnTo", window.location.href);

window.location.assign(accountUrl.href);
```

注意：不要把密碼、登入權杖或其他敏感資料放進網址參數。

### 1.3 `returnTo` 允許的路徑

帳號中心只接受「同一網站來源」且位於已登記路徑下的 `returnTo`；其他網址（外部網站、帳號中心自己、未登記的路徑）一律改為返回 NEON-FORMULA。目前已登記：

| 路徑 | 用途 |
|---|---|
| `/game/…` | 本儲存庫內的所有遊戲（帳號中心頁面本身除外） |
| `/Hanexo/…` | HANEXO，獨立儲存庫與 GitHub Pages 專案站台（<https://fuguangji.github.io/Hanexo/>） |

新增一個獨立部署的遊戲專案站台時，需在 `account/index.html` 的 `RETURN_PATH_PREFIXES` 加入該站台路徑（以 `/` 開頭與結尾），並更新上表。否則玩家登入後會被導向 NEON-FORMULA，而不是回到該遊戲。

### 1.4 獨立儲存庫的遊戲如何載入登入狀態

登入狀態以網站來源（`https://fuguangji.github.io`）為單位保存，所以位於 `/Hanexo/` 這類專案站台的遊戲，只要用絕對網址載入 `auth-bootstrap.js` 就能共用同一份登入狀態：

```js
await import("https://fuguangji.github.io/game/account/auth-bootstrap.js");
const initial = await window.SITE_AUTH.readyPromise;
```

在本機開發網址（如 `localhost`）上讀不到這份登入狀態：Firebase 的登入保存是依來源隔離的，遊戲應顯示「帳號服務暫不可用」，並保持訪客模式可玩。HANEXO 的實作可參考其 `src/account/account.js`。

---

## 2. 如何讀取玩家是否已登入？

有兩種使用情境，請選擇符合專案的方式。

### 方法 A：一般遊戲只需要知道登入狀態

載入共用狀態入口：

```html
<script type="module" src="../account/auth-bootstrap.js"></script>
```

上面的相對路徑適用於頁面位於 `/game/<遊戲資料夾>/` 的情況；若資料夾層級不同，請調整相對路徑，或使用：

```js
import "/game/account/auth-bootstrap.js";
```

載入後可讀取 `window.SITE_AUTH`：

| 欄位 | 意義 |
|---|---|
| `SITE_AUTH.ready` | 是否已完成第一次登入狀態判定 |
| `SITE_AUTH.user` | 使用者基本資料；未登入為 `null` |
| `SITE_AUTH.user.uid` | 使用者識別碼 |
| `SITE_AUTH.user.email` | 電子郵件，可能為 `null` |
| `SITE_AUTH.user.displayName` | 顯示名稱，可能為 `null` |
| `SITE_AUTH.error` | 初始化錯誤；正常時為 `null` |
| `SITE_AUTH.readyPromise` | 等待初始狀態完成 |

範例：等待初始狀態，再顯示玩家資訊：

```js
import "/game/account/auth-bootstrap.js";

const auth = window.SITE_AUTH;

const initialState = await auth.readyPromise;

if (initialState.user) {
  console.log("已登入", initialState.user.displayName);
} else {
  console.log("目前是訪客");
}
```

### 2.1 監聽登入與登出

玩家可能在另一個分頁登入或登出，因此不要只在頁面載入時讀取一次。

使用 `site:auth-state` 事件：

```js
window.addEventListener("site:auth-state", (event) => {
  const user = event.detail.user;

  if (user) {
    console.log("玩家已登入：", user.displayName);
  } else {
    console.log("玩家已登出");
  }
});
```

事件資料中的 `user` 為使用者基本識別資料，登出時為 `null`。

### 2.2 重要：先等待 ready

不要在 `SITE_AUTH.ready === false` 時就把玩家判定成訪客。此時 Firebase 可能還在還原瀏覽器原有的登入狀態。

正確判斷方式：

```js
if (!window.SITE_AUTH.ready) {
  // 顯示「正在確認登入狀態」
} else if (window.SITE_AUTH.user) {
  // 已登入
} else {
  // 未登入
}
```

---

## 3. NEON-FORMULA：如何讀取完整帳號服務狀態？

NEON-FORMULA 已經有整合好的 `accountService`。如果你是在維護這款遊戲，**優先使用它，不要再自行建立第二套登入監聽器。**

匯入方式：

```js
import { accountService } from "./account/index.js";
```

先還原登入狀態：

```js
await accountService.restore();
```

常用狀態：

| 指令 | 回傳內容 |
|---|---|
| `accountService.signedIn` | 是否已登入（布林值） |
| `accountService.authReady` | 初始登入狀態是否已確認 |
| `accountService.displayName` | 玩家顯示名稱 |
| `accountService.userId` | 目前帳號識別碼；未登入時為 `null` |
| `accountService.profile` | 已載入的帳號個人資料 |
| `accountService.unlocked` | 雲端存檔金鑰是否已可用 |
| `accountService.needsPassword` | 是否需要舊版密碼才能解鎖 |

範例：

```js
import { accountService } from "./account/index.js";

await accountService.restore();

if (accountService.signedIn) {
  console.log("玩家：", accountService.displayName);
} else {
  console.log("訪客模式");
}
```

### 3.1 監聽帳號服務變化

NEON-FORMULA 的服務會在登入狀態、個人資料或雲端解鎖狀態改變時發出 `change` 事件：

```js
function refreshAccountUI() {
  const signedIn = accountService.signedIn;
  const name = accountService.displayName;

  // 在這裡更新遊戲介面
}

accountService.addEventListener("change", refreshAccountUI);

// 不要忘記在模組／頁面不再使用時移除
// accountService.removeEventListener("change", refreshAccountUI);
```

請用事件更新 UI，不要每一幀輪詢帳號狀態。

---

## 4. 如何讀取雲端存檔？

這裡要區分兩種資料：

- **帳號資料**：顯示名稱、帳號識別碼等。
- **遊戲雲端存檔**：遊戲進度、資源、設定等完整存檔內容。

NEON-FORMULA 目前提供的是「完整遊戲存檔」讀取介面，不是任意 Firestore 欄位讀取器。

### 4.1 下載並解密雲端存檔

```js
const result = await accountService.downloadSave();

const cloudSave = result.save;
const revision = result.revision;

console.log("雲端存檔：", cloudSave);
console.log("雲端版本：", revision);
```

回傳值：

| 欄位 | 意義 |
|---|---|
| `result.save` | 解密後的完整遊戲存檔物件 |
| `result.revision` | 雲端存檔版本號 |

讀取前必須符合：

1. 玩家已登入。
2. 雲端存檔金鑰已解鎖（`accountService.unlocked === true`）。
3. 雲端確實存在存檔。

若未登入、尚未解鎖、網路失敗或雲端沒有存檔，呼叫可能會丟出錯誤。請使用 `try/catch`：

```js
try {
  const { save, revision } = await accountService.downloadSave();

  console.log("取得雲端存檔", save);
  console.log("版本", revision);
} catch (error) {
  console.error("讀取雲端存檔失敗：", error.message);
}
```

### 4.2 上傳完整存檔

```js
const newRevision = await accountService.uploadSave(localSave);

console.log("雲端存檔已更新，版本：", newRevision);
```

其中 `localSave` 必須是遊戲自己的完整存檔物件。

若已經取得雲端版本號，可以傳入版本號，讓更新使用該版本作為基準：

```js
const { revision } = await accountService.downloadSave();

const newRevision = await accountService.uploadSave(localSave, {
  expectedRevision: revision,
});
```

這可以避免不小心覆蓋另一台裝置剛剛上傳的新進度。若版本已被其他裝置更新，更新可能回報版本衝突；此時應重新讀取並處理衝突，不要直接無條件覆蓋。

### 4.3 可以只讀取雲端存檔中的某個欄位嗎？

可以先下載完整存檔，再讀取 JavaScript 物件的欄位：

```js
const { save } = await accountService.downloadSave();

const coins = save.coins;
const bestScore = save.best;
const settings = save.settings;
```

以上欄位名稱只是示意，實際欄位必須以該遊戲的存檔結構為準。

**目前沒有提供通用的 `getCloudValue("任意欄位")` 指令。** 不要自行猜測 Firestore 路徑，也不要讓遊戲直接讀取帳號資料庫。若新遊戲需要獨立的雲端設定或排行榜，應設計明確的遊戲服務介面，而不是把它偽裝成 NEON-FORMULA 的存檔欄位。

---

## 5. 如何取得帳號中心連結？

NEON-FORMULA 已提供 `accountPageUrl()`，會依目前遊戲頁面位置產生帳號中心網址：

```js
import { accountPageUrl } from "./account/config.js";

// 只前往帳號中心
const url = accountPageUrl();

// 前往帳號中心，登入後返回目前頁面
const returnUrl = accountPageUrl({
  returnTo: window.location.href,
});
```

若只是要顯示一個按鈕：

```js
loginButton.addEventListener("click", () => {
  window.location.assign(
    accountPageUrl({ returnTo: window.location.href })
  );
});
```

若不是 NEON-FORMULA 專案，正式帳號中心網址為：

```text
https://fuguangji.github.io/game/account/
```

---

## 6. 常見錯誤與正確做法

| 不建議的做法 | 正確做法 |
|---|---|
| 頁面一載入就假設玩家未登入 | 等待 `readyPromise` 或 `accountService.restore()` |
| 每款遊戲重新做一套登入表單 | 導向共用帳號中心 |
| 只讀取一次登入狀態 | 監聽 `site:auth-state` 或服務的 `change` 事件 |
| 把 UID 當成授權證明 | UID 只作為識別；重要操作由服務端驗證 |
| 直接從遊戲前端讀取 Firestore 私有資料 | 使用已提供的帳號服務介面 |
| 把完整存檔當成任意欄位資料庫 | 使用遊戲自己的存檔結構 |
| 未確認版本就覆蓋雲端存檔 | 使用 `expectedRevision` 並處理版本衝突 |
| 把密碼或權杖放進 URL | 絕不在網址傳遞敏感憑證 |

---

## 7. 最小整合範例

如果你正在建立一款新的同站遊戲，且目前只需要「登入狀態 + 前往帳號中心」，可以先使用這個最小範例：

```html
<button id="login">登入／建立帳號</button>
<p id="account-status">正在確認登入狀態…</p>

<script type="module">
  import "/game/account/auth-bootstrap.js";

  const status = document.querySelector("#account-status");
  const loginButton = document.querySelector("#login");

  function render(user) {
    status.textContent = user
      ? `已登入：${user.displayName || "玩家"}`
      : "目前以訪客身分遊玩";
  }

  const initial = await window.SITE_AUTH.readyPromise;
  render(initial.user);

  window.addEventListener("site:auth-state", (event) => {
    render(event.detail.user);
  });

  loginButton.addEventListener("click", () => {
    const url = new URL(
      "https://fuguangji.github.io/game/account/"
    );
    url.searchParams.set("returnTo", window.location.href);
    window.location.assign(url.href);
  });
</script>
```

這個範例只負責登入狀態顯示與帳號中心導向，不會讓新遊戲自動取得 NEON-FORMULA 的雲端存檔服務。

---

## 8. 開發者應記住的三個入口

| 需求 | 使用方式 |
|---|---|
| 前往登入／註冊頁 | `https://fuguangji.github.io/game/account/` |
| 讀取一般登入狀態 | `window.SITE_AUTH`（先載入 `/game/account/auth-bootstrap.js`） |
| NEON-FORMULA 讀取雲端存檔 | `accountService.downloadSave()` |

最後提醒：`SITE_AUTH.user` 只提供基本識別資料；它不包含密碼，也不應被當成伺服器授權依據。雲端存檔請使用遊戲已提供的服務介面，不要直接操作私有資料庫。

---

文件版本：2.1（新增 `returnTo` 允許路徑與獨立儲存庫遊戲的整合說明）  
適用路徑：`fuguangji/game/account/DEVELOPER-GUIDE.md`  
依據：目前 `main` 分支的 `auth-bootstrap.js`、`shared-auth.js`、NEON-FORMULA `accountService` 與 `accountPageUrl()` 實作。
