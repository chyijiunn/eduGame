# PBFScape / CruxFlow v0.930 測試報告

基底：PBFScape_v0.929.3.zip。變更 `junction/simulation.js`、`junction/bridge.js`、`junction/style.css`、`index.html` 快取版本、README、ROADMAP；新增操作文件與測試。

## 已執行

- `node --check junction/simulation.js`、`node --check junction/bridge.js`：通過。
- `node --test tests/*.test.cjs`：81/81 通過（原有 74 項與新增前 7 項）；其後增加固定行人時相及人潮事件測試，單獨重跑 `node --test tests/junction-0930.test.cjs`：8/8 通過。合計 82 個不同測試案例通過。
- 五組主頁既有離線回歸工具 `test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs`：全數通過。
- 新增測試：分離的對向直行通行相容性與衝突排除；人工請求合法時相及黃／紅淨空；週期調整與最低綠燈；車種比重及事件精確釋放與 JSON 往返；混合高流量及突發車團 240 模擬秒持續完成行程；兩台相容對向車實際同時預約及前進；固定／人工同 Seed 獨立抵達需求；固定行人專用時相、倒數與人潮事件。
- 8 m 合成十字路口高流量與突發事件實驗：測試在 120 及 240 模擬秒均持續有行程完成，沒有記錄碰撞事故；不是正式實地道路容量或事故率證明。
- `tests/integration_0930.py`：Chromium 1366×768、390×844、768×1024、1024×768。原本中心/號誌選取、UI 快捷鈕、倍率、重置、i、道路過濾及新增時相、名目週期、車種比重、事件、基準保存、JSON 下載與內容檢查通過，使用離線圖資與 JSCAD API 替身。

## 尚未驗證

- 真實臺南／布拉格路口、所有複雜圓環、長時多路口高密度及 Safari 實機。
- 真實 JSCAD／Rapier 套件執行環境及運算效能。
- 矩陣為保守初版；曲線轉向未認證為相容同步、行人使用專用互斥時相。固定週期為名目值，額外淨空可延長實際週期。保護轉向目前人工請求。
- 完整跨策略個體 OD／車種逐筆重播、完整自由流延滯、多目標 AI 獎勵與 SUMO 轉換屬後續工作。
- 未部署至 GitHub，無真實道路控制驗證或資格。
