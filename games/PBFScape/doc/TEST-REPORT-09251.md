# PBFScape v0.92.5.1 — 智慧路口 UI 修正測試

基準：前版完整 PBFScape_v0.92.5.zip。保留 0.926 路口拓樸版本規劃；本版只改 UI 與工作區焦點管理。原網址、GA4、道路拓樸、投影、需求資料格式、物理與渲染核心不變。比對原版 `ui/layout-0887.css`、`ui/tiles.js`、`ui/edu-theme.css`，並實際讀取 GitHub `eduGame/skill/skills/edu-ui-design/SKILL.md` 與 `edu-deployment/SKILL.md`。

## 變更
- 主畫面「交通與競速」最下方新增獨立三欄圖磚列的智慧路口入口，移除原觀察工具入口。
- 路口畫布滿版；無頁首、頁尾控制列、畫面狀態列。保留必要 OSM 署名及右下 ⋯。
- 右側抽屜滑出，點外或 Escape 關閉。分類：路口場景、觀察工具、圖層顯示、交通需求、返回。i 說明及版號僅在抽屜內。
- 研究半徑採單顆循環圖磚，候選路口採原版下拉樣式；圖層與視角以 aria-pressed 和反白呈現。
- 建置後關閉抽屜；點入口自動展開交通需求，保留原拉桿及匯出。背景駕駛暫停；進出時管理焦點及 inert 狀態。

## 實際測試
- `node --test tests/core.test.cjs`：5/5 通過。
- `python tests/integration_test.py`：在加入最後焦點隔離強化之前，四種 Chromium 尺寸 1366×768、390×844、768×1024、1024×768 全部通過；使用完整原版 HTML/CSS/JS 和合成 OSM。驗證入口位置、畫布滿版、狀態與說明移入抽屜、圖層反白、半徑循環、建置、2D/3D、拖曳、需求、匯出、返回及暫停狀態。
- `python tests/browser_test.py`：同四種尺寸獨立宿主 UI 測試通過（焦點隔離強化前）。
- 最後焦點隔離強化後，完整宿主桌機與手機測試通過，手機採觸控點選入口；兩種平板最終重測因執行逾時未取得結果，不能視為最後版平板測試通過。手機抽屜截圖目視檢查通過。
- 原有回歸：`node tools/test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs` 均通過。這些核心檔案未修改。
- `node --check junction/bridge.js` 通過。

## 限制
測試為 Chromium viewport 與合成 OSM、替代網路資料，非實體手機、平板或 Safari；未使用真實 Praha/台南城市包、Rapier WASM 或 GitHub Pages 正式部署。原始 ZIP 不含這些外部城市及 WASM 資產，合併覆蓋時須保留原有資產。JSCAD、動態人車流、實際號誌及 AI 尚未導入。沒有新增外部資料請求、追蹤事件或第三方依賴。保留 OSM 署名；公開匯出仍須遵循 ODbL 及相關資料授權。
