# 群島 3D 代表物開發包 v0.490

此開發包為 **開發分檔、發佈單檔**：不同 3D 代表物放在不同 JS 檔案，但輸出 Editor 及 Editor 匯出的 Public HTML 仍是單檔，適合 GitHub Pages。

## 用法

1. 修改 `src/objects/` 中對應的 `.js`（或新增一個檔案）；先確認 `GAME_LIST` 中的 **實際** `id`；本版已核對四個頁面：奇蝦 `anomalocaris`、乘馳 `PBFScape`、恆星 `stella`、沙丘 `dune`。
2. 在 `.js` 內使用 `registerIsland3DModel('遊戲ID', (parent, game, seed) => { ... });`。現有模型函式：`THREE`、`put`、`geoBox`、`geoSphere`、`cylinder`、`cone`，動畫使用 `animations.push(t => { ... })`。
3. 於這個開發包的根資料夾執行 `python3 tools/build.py`。Windows 若有 Python Launcher 可以用 `py tools/build.py`。
4. 開啟 `dist/island_editor_v0.490.html` 確認外觀與點選功能。完成島嶼編輯後在 Editor 匯出 **`index.html`** 和 **`obj.json`**。
5. 若 Editor 內修改了物件配置，建置下次版本前，把最新匯出的 `obj.json` 複製覆蓋 `src/obj.json`，否則建置後會回到舊位置。另外，現有 Editor 會優先讀取舊的 localStorage 配置；如果沒有看到新嵌入的位置，請先備份／匯出舊配置，再用 Editor「匯入 JSON」載入新版 `obj.json`，不要直接清除整個網站儲存資料。

## 檔案分工

- `src/editor.template.html`：原本 Editor 的完整程式，保留物理、地形、交通、UI、編輯器與公開版匯出功能；在 `3D-OBJ-00 ~ 07` 註解處可以找到擴充入口。
- `src/objects/*.js`：每個新遊戲的 3D 造型與待機動畫，**只在開發期**注入，**發佈時不需要上傳**這些 JS。
- `src/obj.json`：使用者最新確認的 12 島、91 遊戲及 8 地標的配置數據（位置、旋轉、縮放）；不要把模型外觀混進這份資料。
- `tools/build.py`：無外部依賴的合併工具。
- `dist/island_editor_v0.490.html`：可直接開啟的單檔 Editor；部署時請先用其匯出 `index.html`。

## 注意

- 四個 `objects/*.js` 目前是**有註解的待實作區段**，未建立新模型，也不會改變既有的物件外觀；這是為了避免不經模型驗收就動到正式頁面。
- 使用 JSCAD 編輯的車輛物理系統不因代表物 Registry 自動更新；需要碰撞的專屬模型仍需檢查 Rapier 碰撞建置。
- `file://` 下自訂程式可以建置為單檔後使用，但 CDN 的 Three.js / Rapier 仍需連線，不等於離線可用。
- 當模型在測試場景完成並確認物件的著作權／授權後，再將專屬模型啟用。
- 若將來拆分實際物理引擎、交通與路線，不宜在本次純 3D 代表物擴充同時進行；需另做核心回歸測試。

## 制度化建議

參考 `proposals/skill-source-modules-proposal.md`；此為提案，不代表 homeRepo / Skill 已變更。
