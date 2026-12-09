# PBFScape / CruxFlow 0.932 測試報告

基底：PBFScape_v0.931.zip。修改 junction/simulation.js、junction/core.js、junction/bridge.js、index.html、README、ROADMAP；新增 tests/junction-0932.test.cjs、tests/integration_0932.py、tests/stress-0932.cjs。歷史報告保留，既有 schema 斷言更新為3；舊版物理阻擋測試顯式請求欲驗證的綠燈時相，不依賴新版已更動的初始時相順序。

- 既有92項及新增9項核心測試（共101）：最終結果見下方 release 驗證。
- 5 組主頁回歸 `test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs` 全部退出碼0。
- 新增專項：上下游壓力、阻擋出口、MPC預測車團及行人、預測時域、兩策略實際通行與資料匯出、6m對向直行相容、共用號誌無相容時相的行人專用回退、路旁行人不阻擋淨空、固定基準長度與零分母。
- 整頁測試覆蓋1366×768、390×844、768×1024、1024×768；含既有操作及新增模式、預測時域、i 說明及 schema3 匯出。Chromium 離線合成圖資、JSCAD API替身；不是 Safari 或實地套件驗證。

## 高需求壓力測試（績效未通過）

合成四方向8m路口、半徑100m、各方向每小時650機動車及100自行車、Seed42、180s。4種模式均157筆抵達需求、無碰撞，生成/完成/場內數守恆；固定6、全感應7、Max Pressure6、MPC5完成行程。MPC 90至180秒沒有新增完成，雖回堵等待指標較低，不等於改善通行效率。詳見 STRESS-0932.json。不得宣稱兩種演算法優於固定時制，亦不得宣稱所有死鎖已排除。

## 未驗證及限制

未取得使用者截圖路口的 scene JSON、Seed與同一交通實驗，未重現#114的實際停滯或SG2/SG3的特定配對。合成測試只支持修正機制。多路口、複雜圓環、真實 JSCAD/Rapier、Safari 及交通資料校準仍待驗證。MPC為簡化有限寬搜尋，未進行真實流量最佳化。控制器皆不得越過安全層。

## 最終封裝驗證

- 最終 `node --test tests/*.test.cjs`：101/101 通過，退出碼0。
- 最終 `python tests/integration_0932.py`：四種視窗全部通過，退出碼0。
- 五組既有主頁回歸：5/5 退出碼0。
- ZIP 封裝後執行完整性檢查。
