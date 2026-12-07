# v0.92.5 智慧路口整合測試

基準：使用者上傳 `PBFScape_v0.92.4(1).zip`；將 Preview 01 模組直接整合至 index.html。未修改原有駕駛、物理、GPS、航照及城市核心程式。版本顯示改為 v0.92.5；新模組快取版本 0925。原有測試報告集中至 doc/，README 中測試報告路徑同步調整。

## 實際執行

- `node --test tests/core.test.cjs`：5/5 通過；候選路口與高度、裁切、出入口與 OSM 號誌提取、投影逆轉換、無效參數拒絕。
- `python tests/integration_test.py`：四個 Chromium viewport（1366×768、390×844、768×1024、1024×768）全部通過。載入完整原版 HTML/CSS/JS 與新模組，透過原 driveLab.load 載入合成 OSM 十字路口。檢查暫停、建置、四個入口、號誌、3D 拖曳、2D、需求修改、抽屜與 Escape、JSON 內容、暫停期間車輛及交通時間不變、返回後恢復；未發現 pageerror。
- `node tools/test_09.cjs`：通過；立體道路、橋隧、碰撞、原自訂物理六種交通工具。
- `node tools/test_091.cjs`：通過；OSRM 替身、導航及取消。
- `node tools/test_092.cjs`：通過；合成 PBF 解碼、打包及異常資料。
- `node tools/test_0921_preview.cjs`：通過；PBF 預覽、打包、錯誤處理、JSON/GZip。
- `node tools/test_0923_camera.cjs`：通過；地面與隧道相機限制。

## 測試環境與未驗收
Chromium 禁止直接 URL 導覽（ERR_BLOCKED_BY_ADMINISTRATOR），故整合測試採原始 HTML 內嵌本地 CSS/JS，使用合成 OSM 與 fetch 替身；不是正式 GitHub Pages HTTP 測試。原 ZIP 無真實城市包、Rapier WASM；未測 Praha、台南、外部 API、串流分區、Rapier 真實 WASM、Safari 或實體手機效能。四種尺寸是瀏覽器 viewport 而非實機。新模組的 JSCAD、移動個體、號誌控制及 AI 尚未開發，無相關通過宣稱。
