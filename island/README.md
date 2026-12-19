# 科學小模擬實驗島 v0.491｜3D 模型自動載入

這一版只需**第一次**換上新版 `index.html`，日後新做的立體造型只需上傳 `objects/<遊戲ID>.js`，不必修改 HTML、維護 JS 清單、執行 Python 或重新匯出 Public。

## 首次部署（一次）

1. 備份目前 GitHub 儲存庫 `eduGame/island/index.html`。
2. 將本包 `island/index.html` 放到 GitHub 儲存庫 `eduGame/island/index.html`。
3. 將 `island/objects/` 內四個 JS 檔上傳到 GitHub 儲存庫的 `eduGame/island/objects/`。
4. 等待 GitHub Pages 更新，重新整理 `https://chyijiunn.github.io/eduGame/island/`；在瀏覽器的開發者工具可查看 `window.__islandObjectLoad` 以確認載入成功。

**不要把這個 ZIP 的外層 `island` 目錄放在原本的 `island` 目錄裡，避免變成 `eduGame/island/island/`。**

## 以後新增 3D 模型（只要一個動作）

向 AI 指定頁面，取得與 eduGame 根目錄 `index.html` 的 `GAME_LIST` **`id` 完全一致**的 JS 檔名，將檔案放到 `eduGame/island/objects/`，更新網站即可。

| 頁面 | 必須使用的檔名 |
|---|---|
| 模擬奇蝦 | `anomalocaris.js` |
| 乘馳虛擬城市 | `PBFScape.js`（注意大寫） |
| 恆星形成模擬 | `stella.js` |
| 沙丘 | `dune.js` |

沒有 JS 檔、404、檔案語法錯誤或模型建立函式失敗，皆使用原有通用造型，不需要手動維護任何檔案清單。此流程**不是**掃描 GitHub 資料夾，而是對目前遊戲 ID 逐一檢查對應檔案。不存在的 ID 因此會產生正常的 404 HEAD 回應，這是架構取捨。檢查有 10 個併發、每檔最多 5 秒，整體最多 7 秒，避免網路異常阻塞場景。

## Editor 維持原本的編輯與匯出方式

`dist/island_editor_v0.491.html` 是新版 Editor，可繼續調整群島、物件的位置、旋轉、大小，編輯後按原本按鈕匯出 `index.html` 與 `obj.json`。**新版 Editor 匯出的每一份 `index.html` 都會保留動態 JS 載入器**。不需要再次新增模型清單。

- 正式上線只需上傳 `island/index.html` 與所需的 `island/objects/*.js`；`dist/`、`README.md`、`obj.json` 不必公開。
- `obj.json` 是佈局的備份／編輯器匯入檔，不是本站啟動時動態抓取的佈局清單。這次保留既有資料結構與 LocalStorage Key，不修改原有配置流程。
- 如果使用 `file://` 開啟 Editor，瀏覽器會禁止讀取本機旁邊的 `.js` ES Module。新版 Editor 此時會嘗試載入**已上線的** `https://chyijiunn.github.io/eduGame/island/objects/`；要預覽尚未上傳的本機 JS，請將 Editor 與 `objects/` 放在相對的資料夾，使用本地 HTTP 測試伺服器或有靜態網頁預覽功能的開發工具，不需要 Python 建置。
- 若 Editor 放在 `island/dist/`，模組載入器會自動抓取上一層 `island/objects/`；Public `index.html` 在 `island/` 則抓同一層 `objects/`。

## 新 JS 格式（提供給後續設計用）

```js
/** 對應 eduGame/index.html 中 GAME_LIST 的 id: example */
export default function createModel({THREE, group, game, seed, addAnimation}) {
  const mat = new THREE.MeshStandardMaterial({color:0x80a8ab});
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.8,16,12), mat);
  mesh.position.set(0,1.3,0);
  // 純裝飾或會動的部分不要自動產生靜態 Rapier 碰撞體。
  mesh.userData.islandNoCollider = true;
  group.add(mesh);
  addAnimation(t => { mesh.rotation.y = t * 0.4; });
}
```

模型檔為標準瀏覽器 ES Module；不要在 JS 內再引入另一份 Three.js，也不要更改 `group.position` / `group.scale` / `group.rotation`（這些由 Editor 的配置控制）。`addAnimation` 回傳的回呼由主程式以動畫時間（秒）呼叫；不要在模型裡自建永久 `requestAnimationFrame`。

若需實體碰撞，保留靜態且可碰撞的可見 Mesh，並把動畫粒子、光暈、游動肢體標示 `mesh.userData.islandNoCollider = true`；現有 Rapier 會在駕駛初始化時根據載入後的場景建立碰撞。不可將純視覺風沙當作 CFD 或真實物理求解。

## 授權、安全與效能

- 四個代表物以原創程式幾何構成。定位圖釘只是通用地圖標記的原創設計，**不使用 Google 官方商標或圖像資產**。
- 本包 3D 圖是入口的視覺代表物，非奇蝦古生物精準復原、恆星核融合模型、沙丘 CFD 或真實地理資料。
- 上傳到 `objects/` 的 JS 會以網頁本身權限執行；**只接受可信賴且完成程式碼審查的 JS**，不允許陌生使用者任意上傳程式碼。不要放學生個資、金鑰或未授權貼圖。
- 靜態模型檔每次頁面載入都依 ID 查詢，屬 404 / HTTP 請求的效能成本。未來模型很多時可另評估自動產生 manifest，但**目前不要求使用者維護任何額外清單**。
- 模型請遵守小型低面數、一次建立幾何、每影格只更改必要位置的原則；Safari / iOS 實機效能尚未完成實測。
- `index.html` 目前仍從既有 CDN 載入 Three.js 等依賴，非完全離線網頁。

## 已驗證與尚未驗證

PASS-RUN（隔離 Chromium）：四個 JS 能依 ID 載入並建立幾何，動畫函式呼叫無例外；不存在檔案可自動退回。從 Editor 的匯出函式取得的 Public HTML 保留載入器與原有配置。

PASS-STATIC：Editor 與 Public 主程式 JavaScript 語法檢查；既有 12 座島、91 筆模型、8 個地標的 `obj.json` 佈局完全相同；車輛碰撞的 `islandNoCollider` 標記可在已知物件載入時保留。

NOT-RUN：完整 Three.js WebGL 場景實際渲染、Rapier 駕駛測試、iOS Safari / Android 實機測試、實際 GitHub Pages 上傳後的公開網址與 CDN 快取回歸。部署請先備份舊版，確認後再正式採用。

## 回復舊版

若出現無法接受的問題，恢復之前備份的 `eduGame/island/index.html` 即可。新版 `objects/*.js` 不會被舊版自動讀取，可留在儲存庫中待修正。

## homeRepo / Skill 建議提案（未修改正式規範）

建議未來將「網站頁面 ID 為唯一模型識別鍵、按需載入外部 JS、動靜態碰撞區分與錯誤降級」整理成 `edu-deployment` 或 `edu-ui-design` 的通用實務。這是本次技術驗證下的候選做法，尚未改動共享 Skill 或 homeRepo。
