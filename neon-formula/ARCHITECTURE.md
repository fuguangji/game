# NEON-FORMULA 前端架構

原本單一的 `main.js`（13,700 行、87 個全域 `let`、11 個被「猴子補丁」改寫的函式）已拆成下列模組。
所有模組都是 ES module，**必須透過 http(s) 伺服器開啟**（例如 `npx serve neon-formula`），直接雙擊 `index.html`（file://）瀏覽器會擋住。

## 設計原則

- **共用狀態集中在 `G`**（`core/game-state.js`）：所有可變的全域狀態都是 `GameState` 的欄位，物件建構後立刻 `Object.seal`，
  拼錯欄位名稱會直接報錯，不會悄悄新增新欄位。
- **狀態由 `fsm` 管理**（`core/state-machine.js`）：menu / play / pause / shop / over 的合法轉移集中在一處；
  可用 `addTransition` / `addGuard` / `onEnter` / `onExit` 擴充（也可透過 `window.NEON_SHARD_API`），全部回傳「取消」函式。
- **事件取代猴子補丁**（`core/event-bus.js`）：核心函式只「宣告發生了什麼」（`PLAYER_SHOT`、`ENEMY_KILLED`…），
  教學等系統自行訂閱；單一監聽者出錯不會影響遊戲。
- **所有存檔讀寫走 `SaveStore`**（`core/save-store.js`）：隱私模式、容量滿、資料損毀都會回傳預設值而不是讓遊戲當掉。
  `mergeSave` 只接受型別相符的欄位，並擋掉 `__proto__` 等原型污染。
- **路徑場在 Web Worker 計算**（`core/flow-field.js`）：失敗時自動退回主執行緒。
- **載入順序安全**：模組載入時才需要執行的程式（填入資料表、註冊事件…）放在各模組的 `export function init()`，
  由 `main.js` 依原本順序呼叫，所以模組之間互相引用（循環匯入）不會碰到「變數尚未初始化」。
  只有「純資料」常數會留在模組頂層。

## 模組

| 檔案 | 行數 | 內容 |
|---|---:|---|
| `js/account/account-service.js` | 157 |  |
| `js/account/account-view.js` | 169 |  |
| `js/account/api-client.js` | 98 |  |
| `account/shared-auth.js` | — | 全站共用 Firebase Auth default app、browser-local persistence、登入狀態與 ID Token |
| `js/account/cloud-crypto.js` | 345 |  |
| `js/account/config.js` | 17 |  |
| `js/account/index.js` | — | 帳號系統組裝：共用 Auth、Render API 與加密服務 |

| `js/api/extension.js` | 29 | 對外擴充 API（window.NEON_SHARD_API） |
| `js/config/boss-catalog.js` | 91 |  |
| `js/config/bullet-catalog.js` | 121 |  |
| `js/config/creature-definition.js` | 81 |  |
| `js/config/enemy-catalog.js` | 127 |  |
| `js/config/index.js` | 40 |  |
| `js/core/dom-utils.js` | 28 | 把任意文字轉成可安全放進 innerHTML 的字串（暱稱等使用者輸入一律先經過這裡） |
| `js/core/event-bus.js` | 50 |  |
| `js/core/flow-field.js` | 97 |  |
| `js/core/game-state.js` | 91 |  |
| `js/core/input.js` | 299 | 鍵盤、滑鼠、觸控輸入 |
| `js/core/save-store.js` | 86 |  |
| `js/core/sim-governor.js` | 150 | 自動調頻：依負載調整模擬頻率與粒子預算，最後手段才通知降畫質 |
| `js/core/settings-store.js` | 53 |  |
| `js/core/state-machine.js` | 144 |  |
| `js/core/viewport.js` | 35 | 畫布、座標常數與視窗縮放 |
| `js/enemy-config.js` | 155 |  |
| `js/game-config.js` | 49 | 與敵人、子彈、Boss 無關的遊戲設定（敵方單位設定已搬到 config/） |
| `js/game/ai-helpers.js` | 173 | 敵人 AI 共用輔助：預判彈道、閃避玩家子彈 |
| `js/game/battle.js` | 277 | 戰鬥核心：開局、受傷、射擊、大招入口 |
| `js/game/boss-ai.js` | 478 | Boss 行為決策：階段切換、招式選擇、移動、衝鋒、分身與節點 |
| `js/game/boss-attacks.js` | 383 | Boss 的攻擊招式：彈幕、炸彈、地磚、落石、蜂群、傳送門、毒區、射線等 |
| `js/game/boss-telegraph.js` | 138 | Boss 攻擊預警（直線、圓圈、扇形、光束、地磚）的計算與繪製 |
| `js/game/boss-visuals.js` | 391 | Boss 登場、死亡、光環、氛圍等視覺效果與繪製 |
| `js/game/boss.js` | 44 | Boss 與特效 |
| `js/game/chip-effects.js` | 234 | 琈觸發效果：命中、持續、連鎖、重力井、充能 |
| `js/game/chips.js` | 562 | 琈資料與改裝運算 |
| `js/game/elite.js` | 47 | 精英怪詞綴與數值 |
| `js/game/enemy-ai.js` | 691 | 敵人 AI：開火與每幀行為 |
| `js/game/enemy-death.js` | 154 | 敵人死亡：得分、掉落、分裂與特效 |
| `js/game/laser-zones.js` | 378 | 雷射地帶：發射、判定、更新與繪製 |
| `js/game/pathfinding.js` | 143 | 路徑場與敵人尋路 |
| `js/game/physics.js` | 250 | 爆炸、自動瞄準、追蹤 |
| `js/game/pickups.js` | 367 | 掉落物、經濟、道具 |
| `js/game/player-attacks.js` | 602 | 玩家攻擊：開火、子彈建立、大招（SUPER）加成與施放 |
| `js/game/player.js` | 175 | 玩家：衝刺、輸入、每幀更新 |
| `js/game/progress.js` | 183 | 存檔、關卡、結算、暫停 |
| `js/game/redeem.js` | 230 | 兌換碼 |
| `js/game/simulation.js` | 548 | 區域效果、擊殺、整體每幀模擬 |
| `js/game/training.js` | 236 | 訓練場 |
| `js/game/tutorial.js` | 392 | 教學模式（TutorialController） |
| `js/game/ultimate-effects.js` | 203 | 大招與訓練用的視覺輔助：假人、閃電折線、飄字、雲層火花 |
| `js/game/ultimates.js` | 774 | 各把槍的大招（SUPER）與雷射地帶 |
| `js/game/weapons.js` | 627 | 武器資料表與出戰配置 |
| `js/game/world-helpers.js` | 156 | 地圖格子、碰撞、射線、移動、粒子與掉落等世界基礎工具 |
| `js/game/zone-update.js` | 409 | 地面區域效果（炸彈、牽引、毒區、地雷等）的每幀更新 |
| `js/icons.js` | 274 |  |
| `js/main.js` | 84 | 啟動流程與主迴圈 |
| `js/profile/appearance.js` | 185 |  |
| `js/profile/profile-page.js` | 100 |  |
| `js/profile/realtime-client.js` | 120 |  |
| `js/profile/sections/appearance-section.js` | 109 |  |
| `js/profile/sections/cloud-section.js` | 20 |  |
| `js/profile/sections/online-section.js` | 96 |  |
| `js/profile/sections/overview-section.js` | 63 |  |
| `js/profile/sections/profile-section.js` | 24 | 個人檔案頁面的一個分頁區塊：持有自己的 DOM，並在顯示／隱藏／移除時收到通知 |
| `js/profile/sections/settings-section.js` | 49 |  |
| `js/ui/account.js` | 54 | 個人檔案頁面（遊戲端接合）：把遊戲的資料與動作包成 ProfileBridge，交給 ProfilePage 顯示 |
| `js/ui/aim.js` | 477 | 瞄準線與彈道預測 |
| `js/ui/hud.js` | 684 | 補給站、血條彈藥條、瞄準輔助 HUD |
| `js/ui/menu-bag.js` | 334 | 背包分頁：琈改裝、裝備與庫存 |
| `js/ui/menu-techdex.js` | 120 | 術式圖鑑分頁：術式武器的技能與術式場、術士施放的術式（內容由註冊表自動產生） |
| `js/ui/menu-codex.js` | 295 | 圖鑑分頁：敵人與道具介紹、敵人比較 |
| `js/ui/menu-lobby.js` | 358 | 大廳、備戰、關卡選擇、結算與暫停畫面 |
| `js/ui/menu-shop.js` | 242 | 商城分頁：武器、角色、琈與升級的購買 |
| `js/ui/menu.js` | 252 | 主頁、備戰、背包、關卡、商城、圖鑑 |
| `js/ui/render.js` | 1327 | 場景繪製與主頁／結算顯示 |
| `js/ui/workshop.js` | 319 | 琈工坊與訓練場改裝 |

## 敵人、子彈、Boss 設定（`js/config/`）

以前這些設定散在 `game-config.js` 的 9 張表（用位置編號對照）、`battle.js` 的陣列、`boss.js` 的 `EXT/BN/BK/BPF`，
以及散落各處的 `eb(e, a, 400, 20)` 這種數字。現在各自是一個類別，屬性全用完整名稱：

| 類別 | 內容 | 主要成員 |
|---|---|---|
| `EnemyCatalog` / `EnemyDefinition` | 一般敵人（數量不限，編號自動配發；圖鑑說明、精英資料、宣告式攻擊都寫在同一列） | `radius`、`maxHealth`、`moveSpeed`、`scoreValue`、`mass`、`unlockWave`、`preferredDistance`、`attackCooldown`、`recoveryTime`、`telegraphDuration`、`dodge`… |
| `BossCatalog` / `BossDefinition` | Boss（數量不限，編號自動配發）+ 2 種召喚物 | `name`、`attackPatternCount`、`preferredDistance`，並繼承上面的基礎屬性 |
| `BulletCatalog` / `BulletDefinition` | 16 種具名敵方子彈 | `speed`、`damage`、`radius`、`lifetimeSeconds`、`effect`（`BulletEffect`）、`color` |

- **資料表是 `#` 私有欄位**：`Reflect.ownKeys(catalog)` 是空的，外部讀不到、列舉不到、也無法序列化；
  定義實例已凍結，改寫會直接丟錯；`all()`、`names()`、`ids()` 回傳的都是副本。
- **建構時驗證**：顏色格式、血量與半徑範圍、解鎖波數…寫錯會當場報錯，不會悄悄變成 `NaN`。
- **查詢失敗會丟錯**：`bulletCatalog.get("拼錯了")` 與 `requireCreature(999)` 不會射出奇怪的子彈或生出奇怪的敵人。
- 發射子彈：`fireBullet(enemy, angle, "SNIPER_SHOT")`；Boss 依階段變動的子彈用 `eb(...)`（內部走 `bulletCatalog.custom`）。
- 原本散在 9 張表裡的數字，已用 359 項逐值比對確認轉抄無誤（見 `test/config.test.mjs` 的不變量測試）。

## 個人檔案頁面（`js/profile/`）

原本的 `account-features.js`（每行塞滿程式的單一檔案）已拆成：

| 類別 | 責任 |
|---|---|
| `ProfilePage` | 分頁外殼（個人檔案／設定／外觀／雲端同步／線上聯機），支援方向鍵與 aria |
| `OverviewSection` | 頭像（含目前外觀）、暱稱、帳號狀態、遊戲進度 |
| `SettingsSection` | 自動瞄準、職業光環、自訂外觀顯示、重看教學、還原 |
| `AppearanceSection` | 皮膚編輯器 + 遊戲內實際大小預覽 |
| `CloudSection` | 雲端登入與加密存檔（掛上 `AccountView`） |
| `OnlineSection` | 線上聯機（使用 `RealtimeClient`；離開頁面自動中斷） |
| `SettingsStore`（`core/`） | 只接受已宣告欄位與正確型別的顯示設定 |

頁面完全不直接碰遊戲內部：遊戲的資料與動作由 `ui/account.js` 組成 `ProfileBridge` 傳入。

### 皮膚渲染的修正

1. **編輯器與遊戲對不上**：舊版把 360px 畫布整個 0~1 拉伸到玩家身體上，筆畫粗細又乘 `r/18`，
   結果遊戲裡的線寬約是編輯器的 8 倍、圖案被擠在約 67% 的範圍內。現在兩邊共用同一支 `paintStrokes()`，
   以「圓圈半徑」換算位置與粗細（所見即所得）；玩家半徑只有約 12px，所以遊戲內有最小線寬，
   編輯器另外提供「遊戲內實際大小 ×4」預覽。
2. **每一幀讀 `localStorage` 並重畫所有筆畫**（最多 200 筆 × 1000 點）：改成載入時驗證一次，
   `SkinRenderer` 把皮膚畫到離屏貼圖，之後每幀只 `drawImage` 一次；內容或螢幕大小改變才重畫。
3. 資料驗證：顏色、粗細、座標與數量都限制在合理範圍；其他分頁修改時會同步；儲存失敗（隱私模式、空間滿）會明確告知。
4. 光環與皮膚可在「設定」中關閉。

## 拆分

`boss`（1,524→54 行入口 + 6 個模組）、`ultimates`、`menu`、`battle`、`simulation` 已依功能拆開；
原模組以 `export … from` 轉發，所以其他檔案的 import 完全不用改。拆分用的 `tools/split-module.cjs` 會自動算出新檔案需要的 import，
並拒絕搬移會改寫原模組變數的程式碼。

## 帳號系統（`js/account/`）

| 類別 | 責任 |
|---|---|
| `AccountService` | 訂閱共用 Firebase Auth；跨分頁登入／登出同步；管理 Render profile、金鑰與雲端存檔；狀態改變發出 `change` 事件 |
| `ApiClient` | 逾時、錯誤碼、使用共用 Firebase ID Token；401 時強制更新 Token 並重試一次，不擅自登出共用帳號 |
| `AccountView` | 個人檔案「雲端同步」分頁的登入／註冊／登出、金鑰解鎖與存檔操作畫面 |
| `AccountView` | 畫面：使用 `<form>`、所有文字走 `textContent`、訊息不會被重繪吃掉 |

### 這次修掉的帳號頁面問題

1. **儲存型 XSS**：頁面標題用 `innerHTML` 放入伺服器傳回的暱稱，而後端只擋控制字元、`%`、`_`，`<img src=x onerror=…>` 可通過。
   前端改為先 `escapeHtml`、帳號頁一律 `textContent`；後端同步拒絕 `< > & " ' \` \\ `（雙重防線）。
2. **套用雲端存檔不安全**：原本把 `SV` 清空後直接塞入解密內容，缺欄位會讓帳號頁當場崩潰（`SV.clr.filter`），
   也不會刷新出戰配置與角色。現在以預設值為底、型別驗證後合併，並更新 `CHR`、出戰配置與畫面；覆蓋前會要求確認。
3. **成功訊息永遠看不到**：先顯示訊息又立刻整頁重繪，訊息被清掉。訊息現在由畫面保存。
4. **登入逾時（401）後畫面卡在已登入**：現在由 Firebase SDK 管理 Token 更新；Render 連續拒絕時顯示 API 錯誤，不擅自登出跨遊戲共用帳號。
5. Firebase SDK 統一管理 ID Token 與 refresh；前端不再自行保存或更新 refresh token。
6. **雲端伺服器冷啟動時畫面永久鎖死**：`fetch` 沒有逾時。現在 25 秒逾時並提示「免費主機閒置後需要 30～60 秒喚醒」。
7. **用訊息字串判斷「沒有存檔」**（`includes("No save exists")`）：改用錯誤碼 `SAVE_NOT_FOUND`；版本衝突（`REVISION_CONFLICT`）也有明確提示。
8. **個人資料卡的狀態標籤永遠是「尚未連結線上帳號」**，登入後也不變；重新整理後暱稱也回到「訪客」。現在會隨登入狀態更新，並在載入時補抓暱稱。
9. **表單**：原本沒有 `<form>`，按 Enter 不能送出、登入欄位卻標成 `new-password`。現在登入與註冊分開，欄位屬性正確。
10. API 網址只接受 `https`（或本機 `http://localhost`），避免登入資料走明文。
11. 變數名稱 `accoutInfo` 的拼字錯誤一併移除。

## 原始程式中發現的錯誤

- `fire()` 使用 `REC`（敵人開火後恢復時間表），它有在 `game-config.js` 匯出，但 `main.js` 的 import 清單漏掉，
  **任何敵人第一次開火都會丟出 `ReferenceError`**。拆分時已自動補上。
- 拆分工具會掃描整份程式的未宣告名稱；除 `REC` 外沒有其他。

## 測試與靜態檢查

```bash
cd neon-formula
node --import ./test/stubs.mjs --test test/*.test.mjs      # 40 項
node --expose-internals tools/check-imports.cjs js         # 每個 import 都有對應的 export
node --expose-internals tools/check-undefined.cjs js       # 用到卻沒宣告／沒 import 的名稱
```

| 測試檔 | 內容 |
|---|---|
| `account.test.mjs` | Session、API 用戶端（refresh／逾時／錯誤碼）、帳號服務、`escapeHtml` |
| `config.test.mjs` | 設定類別：私有資料表讀不到／改不了、定義已凍結、副本、建構驗證、查詢失敗會丟錯、原始碼中的子彈名稱都存在 |
| `enemies.behavior.test.mjs` | 全部 28 種敵方單位（18 一般 + 8 Boss + 2 召喚物）生成並模擬、`fireBullet` 產生的子彈與設定一致 |
| `appearance.test.mjs` | 皮膚換算（所見即所得）、最小線寬、快取、皮膚與設定儲存的驗證與持久化 |
| `game.behavior.test.mjs` | 第一次遊玩自動進教學、教學 15 步、900 幀戰鬥、24 把槍的大招、狀態機、事件匯流排、存檔損毀與原型污染 |
| `extension.test.mjs` | 擴充點：狀態效果、特殊方塊、宣告式攻擊、Boss 輪替 |

`stubs.mjs` 用假的 DOM 讓遊戲在 Node 裡執行，**只能驗證邏輯，看不到畫面**；排版、動畫與手感仍需在瀏覽器實際操作。
後端另有 16 項測試（`neon-shard-api`：`RoomManager`、`TokenBucket`、暱稱驗證、加密、安全）。

## 下一步（尚未做）

- **`ui/render.js` 的 `render()` 是一個 1,100 多行的單一函式**，`update()`（約 500 行）也是；它們沒辦法靠「搬函式」拆開，
  需要先把內容整理成多個繪製／更新階段，這次沒有處理。
- **執行期的實體物件仍是欄位縮寫的普通物件**（`e.hp`、`b.dmg`、`pl.r`…）。目前完成的是「靜態設定」的類別
  （`EnemyDefinition`、`BulletDefinition`、`BossDefinition`）；`Enemy`、`Bullet`、`Player` 等執行期類別還沒做，
  因為這些欄位被數百處直接讀寫，需要逐一確認每個呼叫點。
- 精英怪詞綴（`enemy-config.js` 的 `ELITE`）仍是一張以編號為鍵的表，尚未類別化。
- 少數 Boss 招式仍直接以數字呼叫 `eb(...)`（速度與傷害依階段變動，走 `bulletCatalog.custom`），尚未全部具名。
- 線上聯機只在個人檔案頁面開啟期間連線；與實際戰鬥畫面的同步還沒有接上。
- 真實瀏覽器中的視覺驗證（皮膚線寬、頭像、分頁排版）。

## 擴充點與資料流（新增）

每種內容只有一個「來源」，其他表都由它推導，新增時不必同步多處：

| 要新增 | 來源（只改這裡） | 自動推導出 |
|---|---|---|
| 一般敵人 | `config/enemy-catalog.js` 一列 | 名稱表 `EN`、圖鑑圖例 `LEG_B`、精英表 `ELITE`、訓練場按鈕、生成池 |
| Boss | `config/boss-catalog.js` 一列 + `game/boss-custom.js` 以名稱註冊招式 | Boss 圖鑑、訓練場按鈕、無盡模式輪替 |
| 玩家狀態效果 | `game/status-effects.js` 的 `STATUS` | 倒數、HUD 圖示、角色光環、速度／受傷倍率 |
| 地圖方塊 | `game/tiles.js` 底部 `registerTile` | 生成、繪製、站立效果、打破效果 |
| 敵人狀態效果 | `game/enemy-effects.js` 的 `ENEMY_FX` | 倒數、頭上光環、禁止攻擊／移動 |
| 術式（技能與術式場） | `js/techniques/` 新增檔案 + `registerTechnique` | 技能鈕、能量條、冷卻、按鍵（核心在 `game/techniques.js`，畫面在 `ui/technique-ui.js`） |

編號由程式配發，並在啟動時檢查任兩種單位不重複；Boss／小單位用資料判斷（`isBossType`、`isMinionType`），不再有編號範圍。

## UI 人性化層

| 檔案 | 職責 |
|---|---|
| `js/ui/feedback.js` | `toast()` 非阻擋提示、`confirmDialog()` 取代 `window.confirm` |
| `js/ui/coach.js` | `Coach`：聚光燈導覽引擎（步驟可用條件自動前進、可跳過、Esc 離開） |
| `js/ui/shop-guide.js` | 商店與琈導覽的 11 個步驟、新手補給、大廳「下一步建議」 |
| `css/ui-kit.css` | 上述元件、訓練場面板、雲端帳號畫面的樣式 |

- 導覽靠 `data-coach="…"` 屬性找目標（商城、背包、琈包卡片等），重繪後每幀重新定位。
- 新增存檔鍵：`shopGuideDone`、`starterGift`（新手補給只送一次）、`trainingTip`。

## 主迴圈、平台與輸入（效能與手機／電腦分離）

### 模擬與繪製分離（`core/game-loop.js`、`core/interpolation.js`）
- **模擬**以固定步長前進，頻率由 `core/sim-governor.js` 依負載**自動調整**（60 → 45 → 30 Hz，上限 60，沒有手動設定），`update(dt)` 每次收到的 dt 永遠相同；
  掉幀時用「補跑幾步」追上（一次最多 6 步，再落後就放棄追趕，寧可慢動作也不卡死）。以前 dt 隨螢幕幀率變動並被夾在 0.033，
  低幀率時等於慢動作、子彈穿牆。
- **繪製**每個 `requestAnimationFrame` 一次，可設幀率上限。戰鬥中帶一個 `alpha`（距離下次模擬多遠）給**動態補償**：
  繪製前把玩家、敵人、子彈、粒子、鏡頭、動畫時鐘暫時換成「上一步 → 目前」之間的插值，繪製後立刻還原
  （`finally` 保證還原，模擬永遠看到真實座標）。一步位移 > 160 像素視為瞬移（衝刺、傳送）不插值；新生成的物件第一幀不插值。
- 選單、暫停是靜止畫面：只在進入時畫最後一幀，之後主迴圈**休眠**（不排 rAF）；狀態切換、任何輸入、視窗縮放會喚醒。
- 打擊停頓（`G.TSt/TSv`）縮放的是模擬時間，不影響繪製頻率。

### 畫質與渲染設定（`core/render-profile.js`，設定頁「畫面效能」）
畫質（自動／低／中／高）＝ 一組檔位（發光倍率、粒子倍率、解析度比例、震動、光環）。**自動模式維持「高」畫質**：卡頓時由 `SimGovernor`
先調模擬頻率與粒子預算（`setParticleBudget`，乘進粒子密度與上限）；只有這兩種程式面手段都用到底、仍然吃力，才呼叫 `degradeAutoTier()` 降一檔。發光（`shadowBlur`）是 Canvas 2D 最貴的效果：直接把 `ctx.shadowBlur`
改成「寫入時乘上倍率」，倍率 0 時瀏覽器完全不算陰影，不必改六十幾處繪圖程式。解析度比例乘進 `G.DPR`（CSS 大小不變）。

### 平台（`core/platform.js`）與輸入（`core/input*.js`）
- `platform.mode` = `"mobile" | "desktop"`：設定「操作配置」＝ 自動（依指標類型；觸控螢幕筆電會跟著最近用的輸入切換）／電腦／手機。
  改變時更新 `<html data-platform>`（CSS 依此分版面）、`G.touchOn`（舊程式沿用），並通知訂閱者。
- `input-desktop.js`（鍵盤、滑鼠、滾輪）與 `input-mobile.js`（觸控搖桿、按鈕）**各自獨立**，切換平台時整組監聽一次移除（AbortController）。
  `input.js` 只做分派與兩平台共用的快捷鍵（暫停、全螢幕、Enter）。
- **手機技能**：點技能鈕只「選定」（`tapSkill`，不施放）→ 右半邊拖曳瞄準（`ui/skill-aim.js` 畫落點預覽，落點距離 = 搖桿推動程度）
  → 放開才施放（`releaseAim`）；搖桿拖回中心放開 = 取消；施放後預設自動切回普攻（蓄力類技能除外）。
  以前點技能鈕會直接施放，所以「想選技能」會誤觸發動。電腦版維持原行為（滾輪選定＋左鍵／ZXCVBN）。

### 教學與首頁簡圖
- 教學依平台分成兩份獨立步驟：`game/tutorial-desktop.js`、`game/tutorial-mobile.js`，場景型關卡共用 `game/tutorial-common.js`。
  每步有 `title`、`text`、`tip`（補充提示）、`progress`。手機版把技能拆成「點選／瞄準放開／取消」三步練習。
- 第一次遊玩不再一載入就自動進入戰鬥，而是在大廳最上面顯示「開始教學」建議卡（載入時不跑整個遊戲迴圈，首頁才開得快）。
- `ui/control-diagrams.js`：操作簡圖（內嵌 SVG，電腦／手機可切換），用在首頁與圖鑑「操作」分頁。

## 建置與效能（Lighthouse）
- `index.dev.html` = 開發版（直接載入 `js/` 原始 ES 模組）；`npm run build`（`tools/build.mjs`，需 esbuild）把它打包成
  `dist/app.js`＋`dist/app.css` 並產生上線用 `index.html`（資源加內容雜湊 `?v=`）。**要改首頁 HTML 請改 `index.dev.html`，不要手改 `index.html`。**
  載入請求從 97 個降到 4 個。
- 首屏由 HTML 直接給（大廳骨架、`<h1>`、favicon、meta），不必等 JavaScript；骨架與真實大廳結構一致，避免版面位移（CLS）。
- 啟動工作切成三段，段間 `await yieldToMain()`；`platform` 屬性由 `<head>` 內嵌小腳本在第一次繪製前設好。
- 無障礙：移除 `user-scalable=no`、補 `aria-label`、`<main>`、`<h1>`、對比度修正、選單開著時隱藏戰鬥按鈕。

## 後端整合（neon-shard-api）

- **登入**：個人檔案的「雲端同步」透過 repo root `account/shared-auth.js` 使用共用 Firebase SDK 註冊／登入／登出；所有同源遊戲共用同一份 Auth persistence。
  後端的 `/api/auth/signup|login|refresh` 一律回 410；`ApiClient` 直接向共用 Auth 取得 ID Token，401 時要求 SDK 強制更新後重試一次。
- **第一次登入**：先呼叫 `GET /api/identity/me`（後端在這時建立 Firestore 使用者與暱稱保留），註冊時再 `PUT /api/profile` 設定暱稱，最後 `GET /api/profile/me`。
  加密金鑰的 `userId` 現在是 Firebase UID；舊版（Supabase UUID）建立的雲端存檔與金鑰無法沿用，需要重新註冊。
- **雲端存檔**：流程不變（金鑰註冊 `PUT /api/keys`、存檔 `POST/PUT /api/player-data`、ECDSA 簽章、`expectedRevision`），前後端簽章格式有跨專案測試（`neon-shard-api/test/browser-crypto.test.js`）。
- **線上聯機**：`profile/realtime-client.js` 連 `wss://<API>/api/realtime`，用 `AccountService.getFreshAccessToken()` 取得共用 Firebase Auth ID Token。跨分頁登出會同步關閉聯機。
- **對戰**：`game/online-match.js`（控制器）、`game/online-state.js`（旗標）、`ui/online-hud.js`（資訊條與結算）。連線屬於控制器、不屬於頁面，所以頁面重繪不會斷線。戰鬥核心只在四處接入：`simulation.update`（tick、跳過波次與商店、子彈對幽靈）、`battle.hurt`（競爭模式忽略本地傷害、對戰不發獎勵）、`progress.pause`（不凍結）、`render`（畫幽靈與對方子彈）。
- **喚醒**：打開「雲端同步」分頁時 `warmUp()` 先打 `/api/health` 喚醒休眠中的 Render（5 分鐘內只打一次）。
- 已移除的重複／未使用檔案：`js/cloud-account.js`、`js/cloud-crypto.js`、`js/cloud-config.js`、`js/online/online.js`、`js/account/account-features.js`、`js/profile/firebase-room-client.js`、`js/profile/firebase-config.js`、`firebase.database.rules.json`。
- **更正**：上面這句清單裡的 `js/online/online.js`、`js/profile/firebase-room-client.js`、`js/profile/firebase-config.js`、`firebase.database.rules.json` 其實仍留在 repo 裡，遊戲本體沒有任何地方匯入它們（線上聯機走 Render WebSocket，見 `js/profile/realtime-client.js`）。其中 Firebase WebRTC 這一組（`firebase-room-client.js`＋`firebase-config.js`＋規則檔）已修好並有整合測試（`test/firebase-room-client.test.mjs`），可作為「不經伺服器的 P2P 房間」的備用方案；`js/online/online.js` 是舊版殘留，可以放心刪除。

## 關卡表與存檔版本

- 關卡定義在 `game/progress.js` 的 `STG`；**無盡深淵必須是最後一個（`g: 0`）**。新增關卡請插在它前面，並把 `SAVE_STAGE_LAYOUT` 加 1、在 `migrateSave()` 補上舊存檔的搬移規則（目前 v2：無盡深淵從第 8 個變成最後一個，舊存檔的無盡最佳波數與選取關卡會自動搬過去，本機存檔與雲端存檔載入時都會執行）。
- 關卡解鎖是線性的（`SV.clr[i-1]`），所以無盡模式不能放在新關卡後面（它永遠不會「通關」）。
- 每關欄位：`n` 名稱、`d` 簡介、`g` 目標波數（0 = 無盡）、`hm`／`cm` 血量與金幣倍率、`dn` 牆密度、`c` 代表色、`foes` 主力術士（名稱，生成權重 ×3，其餘已解鎖的術士仍會出現）、`terrain` 特殊地形（方塊名稱 → 每格機率）、`boss` 指定 Boss。內建方塊的機率都寫在 `STG[i].terrain`；自訂方塊也可以在 `tiles.js` 用 `density(stage, index)`，關卡表的 `terrain` 優先。
- 地圖生成後會做一次洪水填色（`world-helpers.js` 的 `openSealedPockets`）：被打不破的外牆圍住、走不到的空地會補成可打破的牆，避免敵人或補給刷在孤島裡。

## 帳號登入頁網址

共用帳號中心在 `/game/account/`。遊戲內的「前往完整帳號中心」由 `js/account/config.js` 的 `accountPageUrl()` 依目前頁面位置推算，可用 `window.NEON_SHARD_ACCOUNT_URL` 覆寫；`returnTo` 只允許回到同一個網站。

## 雲端同步（自動同步與衝突合併）

- `js/account/cloud-sync.js`：同步引擎（不碰遊戲全域狀態，帳號、存檔存取、儲存、計時器都由外面注入，所以能完整測試）。本機存檔變動（`progress.js` 的 `onSave`）→ 去抖 8 秒後自動加密上傳；登入／解鎖、回到分頁、恢復網路、回到主選單、每 5 分鐘 → 檢查雲端有沒有別台裝置的新進度。狀態：`off / locked / idle / syncing / synced / pending / conflict / offline / error`。
- `js/account/save-merge.js`：三方合併（本機、雲端、上次同步時的存檔 `base`）。貨幣＝`base + 本機變化 + 雲端變化`；武器、角色取聯集；通關與最佳波數逐格取大；強化等級取大；晶片、道具逐項三方合併（道具上限 9）；選擇類欄位（關卡、角色、背包、武器晶片配置）只有一邊改過就用那邊、兩邊都改用本機。沒有 `base`（這台裝置從沒同步過）時貨幣一律取較大值，避免同一份進度被加總翻倍。新增存檔欄位時到 `MERGE_RULES` 補規則；沒列出的欄位用「選擇」規則，不會漏掉。
- 「上次同步」資訊（`neonShardCloudSync`：帳號、雲端版本號、當時的存檔）存在本機，以帳號區分；換帳號不會拿到別人的合併底。
- **只有一種情況不會自動決定**：第一次同步、兩邊都已經有進度 → 狀態 `conflict`，由玩家選「合併／以雲端為準／以本機為準」。
- 戰鬥、商店、線上對戰中不會把雲端進度套用到本機（`canApply`），狀態 `pending`，回到主選單後自動套用。上傳時撞到版本衝突（別台剛上傳）會重新取得雲端、重新合併再傳，最多 3 輪。網路錯誤／5xx／429 標示離線並指數退避重試（5 秒起、最多 5 分鐘）；4xx 不重試。
- 設定 `cloudAutoSync`（預設開）可關閉自動同步；個人檔案頁的「進階：強制覆蓋」保留原本的直接上傳／下載。
- 伺服器端 API 沒有改動；`AccountService.uploadSave(save, { expectedRevision })` 多了可選參數，呼叫端已知版本號時不必先多打一次 GET。
- 測試：`test/cloud-sync.test.mjs`（合併規則、兩台裝置的情境、版本衝突、離線重試、衝突選擇）。

## 建置：共用帳號檔不打包進 dist

倉庫根目錄的 `account/`（`shared-auth.js`、`firebase-config.js`…）是整個站台共用的登入程式，`tools/build.mjs` 的 `keepSharedAccountExternal` 外掛讓它**保持外部載入**：`dist/app.js` 裡的匯入會寫成 `../../account/shared-auth.js`（部署在 `/game/` 底下就是 `/game/account/shared-auth.js`，和 `index.dev.html` 直接載入原始模組時指到的是同一個檔案）。`js/account/` 底下遊戲自己的模組照常打包。

- 好處：帳號檔只有一份、改了就生效，不會被「拍」進某次建置；在沒有真正帳號檔的機器（測試機、CI）建置也不會把替身寫進線上版。
- `npm run check:dist` 會檢查：sourcemap 裡沒有根目錄 `account/` 的來源、有外部匯入、沒有 `Error("stub")`。**部署流程（deploy-site.yml）不會重新建置，直接發佈 repo 裡的 `dist/`**，所以提交前一定要 `npm run build && npm run check:dist`。

## 登入流程（帳號中心登入 → 遊戲讀取）

1. **登入只在帳號中心做**：遊戲內沒有帳號、密碼輸入欄位。遊戲的「雲端」頁在未登入時只有「前往帳號中心登入／註冊」按鈕，導向 `/game/account/?returnTo=<目前這一頁>`（`js/account/config.js` 的 `accountPageUrl()`；`returnTo` 只允許同一個網站）。離開前會在 `sessionStorage` 留一個**只含時間、不含任何憑證**的提示標記（`neonShardLoginRedirect`，30 分鐘過期）。
2. **登入狀態存在哪裡**：帳號中心用 Firebase Auth 登入，登入狀態由 Firebase 存在瀏覽器的本機持久化（IndexedDB，見 `dev.md`「同來源頁面透過 Firebase Auth browser-local persistence 共用登入狀態」）。`/game/account/` 與 `/game/neon-formula/` 是同一個來源，所以遊戲載入 `account/shared-auth.js` 後用 `waitForAuthState()` 直接還原，並用 `observeAuth()` 接收跨分頁的登入／登出（在帳號中心登出，遊戲頁會同步登出並清掉記憶體裡的加密金鑰）。API 與 WebSocket 用的 ID token 也由同一個來源提供（`getIdentityToken()`），短期有效、由 Firebase SDK 自動更新。
3. **回到遊戲**：`main.js` 啟動時還原登入狀態；若帶有提示標記，會顯示「已從帳號中心登入」或「沒有完成登入」的提示（`ui/account.js` 的 `announceLoginReturn()`）。
4. **雲端存檔的加密金鑰**：帳號密碼同時是存檔加密金鑰的來源，而遊戲不會拿到密碼，所以金鑰在遊戲內本機處理：
   - 帳號已設定過金鑰 → 顯示「解鎖」，輸入加密密碼（只在這台裝置的記憶體使用，不送出、不儲存）。每次開啟遊戲都要解鎖一次。
   - 在帳號中心新註冊、還沒有金鑰 → 顯示「第一次使用雲端存檔」，設定加密密碼（要輸入兩次）。`AccountService.unlock(password, { createIfMissing: true })` 才會建立；預設不會，避免打錯密碼就被當成新密碼。建議與帳號密碼相同。
5. **為什麼不把登入資訊另外寫進 Cookie**：Cookie 會隨每個請求送往 `fuguangji.github.io`（靜態主機根本不需要它），瀏覽器端 JS 寫的 Cookie 也不能設 `HttpOnly`，防不了 XSS；同一個網域下其他專案頁也讀得到。Firebase 的持久化已經是同源共用的瀏覽器儲存，Token 不放進 Cookie 反而比較安全。真正的 `HttpOnly` Cookie 必須由伺服器（Render）設定，但 GitHub Pages 與 Render 是不同網站，屬於第三方 Cookie，Safari／Firefox 會擋，不可靠。
6. 舊的遊戲內註冊／登入方法（`AccountService.signUp / logIn`）還在，給測試與需要內嵌登入的情境用，畫面不會呼叫。
- 測試：`test/login-flow.test.mjs`（共用登入的跨頁行為、金鑰設定／解鎖、導向與提示標記）。

## 效能：本輪的三項改動（可用 `node --cpu-prof` 重現）

| 位置 | 改法 | 擁擠場景（約 145 隻敵人）的效果 |
|---|---|---|
| `game/simulation.js` `separateEnemies()` | 敵人互推由「每一對都比」O(n²) 改成依 x 排序後掃描，並先用平方距離篩選才判斷 Boss | 模擬每幀約 3.9 → 1.8 ms |
| `game/pathfinding.js` `nav()` | 導航結果快取 0.1 秒，各敵人錯開重算（有視線時仍回傳即時的追擊角度） | 再降約 20% |
| `core/render-profile.js` `GLOW_BUDGET` | 每幀帶發光的繪製超過 60 次後，後面的改成不發光 | 瀏覽器（軟體渲染）擁擠場景約 26 → 19 ms；關掉所有發光約 17 ms，解析度比例則幾乎沒影響 |

量測方式：`test/performance.test.mjs` 驗證行為不變；時間數字來自本機 Node 與無 GPU 的 headless Chromium，只適合看相對差異，實機請用設定頁的「顯示效能資訊」確認。
