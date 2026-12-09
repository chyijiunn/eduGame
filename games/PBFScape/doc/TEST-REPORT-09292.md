# PBFScape / CruxFlow v0.929.2 測試報告

基底：本對話交付的 `PBFScape_v0.929.1.zip`。修改 `junction/simulation.js`（穿越區禁停與預約淨空）、`index.html`（版本及 cache busting）、`junction/bridge.js`（版本），新增 `tests/junction-09292.test.cjs` 及文件。保留其他程式、儲存鍵、原網址。

## 結果

- `node --check junction/simulation.js`、`node --check junction/bridge.js`：通過。
- `node --test tests/*.test.cjs`：最終 74/74 通過（既有 63 項及新增 11 項）。
- 新增測試：完整公車車身與斜向包絡／高架分離、汽車、公車、貨車、機車、自行車分別遇下游堵塞在線外等待且移除障礙後通過、連續穿越區合併、人工綠燈遇下游堵塞、紅燈停止位置落於穿越道時上游等待、行人占用及清空、轉彎貨車掃掠受阻與恢復。測試使用合成幾何與靜止阻擋物，不等於真實城市校準。
- 既有 `tools/test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs`：5 組通過。上述測試在最後微調預約承諾門檻之前執行，最終核心測試重跑通過。
- `tests/integration_09291.py`：Chromium 桌機 1366×768、手機 390×844、平板 768×1024、1024×768 通過；桌機與手機在最後微調前，平板於最終程式測試。驗證既有雙路口、選取、觸控、快捷鍵、重置與保留設定；非真實斑馬線動態瀏覽器專項測試。
- 全部 TEST-REPORT 均存於 `/doc`。

## 尚待驗證

真實臺南／Praha 圖資、iPhone Safari、真實 JSCAD／Rapier 套件、多路口動態交錯的穿越區占用及所有死鎖情境。下游空間檢查不能保證未來不發生突發阻擋，安全避碰優先於禁止停車，不強制移除或穿透車輛。此版未重設號誌策略。
