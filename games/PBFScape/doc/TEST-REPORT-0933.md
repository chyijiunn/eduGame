# TEST-REPORT-0933

基底 PBFScape_v0.932.zip。修改 junction/simulation.js、pedestrian-area.js、core.js、bridge.js、style.css、index.html、版本與文件；新增 dqn.js、dqn-worker.js、dqn-ui.js、version.js、tests/junction-0933.test.cjs、tests/integration_0933.py。無變更 GitHub 部署，所有歷史報告保留。

## 執行結果

- 最終 `node --test tests/*.test.cjs`：107/107 通過，退出碼 0（約 36.8 秒）。其中六項新增：網路更新/Huber loss、合法行動遮罩、獎勵方向與事故扣分、原生引擎訓練及 replay/檢查點/獨立驗證、面域繞行與禁止未標記道路穿越、12 人障礙物人潮（65 秒至少 10 人完成）。
- `tools/test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs`：五組均退出碼 0。
- `python tests/integration_0932.py`：1366×768、390×844、768×1024、1024×768 既有整頁回歸通過（在最後小幅行人與版本修正之前執行；最終核心及工作台測試已重跑）。
- 最終 `python tests/integration_0933.py`：四種尺寸全部通過。真實 dedicated Blob Worker 執行相同模擬及 DQN 原始碼（測試頁內嵌 Worker importScripts 來源，不使用假訓練曲線）。每尺寸兩個 20 秒訓練回合、至少一次 replay 更新、獨立驗證回合、下載真實 JSON、兩處版本文字確認。由於行政環境阻擋實際 HTTP/HTTPS 頁面導航，無法驗證部署來源直接 Worker URL 載入；IndexedDB 持久化儲存亦未能在真實來源驗證。UI 儲存狀態／錯誤提示有執行。JSCAD CDN 為替身 API，不聲稱真實套件驗證。
- 高流量重跑 `node tests/stress-0932.cjs`：同一 Seed 各 157 筆需求，180 秒完成量：固定 6、全感應 7、Max Pressure 6、MPC 5。詳見 `STRESS-0933.json`。容量未達標，未宣稱訓練出有效策略，未提供收斂的預訓練模型。

## 驗收限制

DQN 實際進行更新與驗證，尚無統計證據顯示 DQN 勝過固定時制；短回合不是收斂證據。無實測布拉格/臺南圖資、Safari 實機、真實 Rapier/JSCAD 整合、完整 NavMesh、部署來源 IndexedDB 與 Worker 路徑驗證。須於真實部署後測試及回報。行人導航仍採路網骨架與面域內修復，不應宣稱所有堆積已消除。所有現實道路控制不在授權範圍。
