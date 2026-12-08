# PBFScape / CruxFlow v0.929.1 測試報告

基底：使用本對話交付的 PBFScape_v0.929.zip，直接修改 `junction/bridge.js`、`junction/style.css`、HTML 版本與快取參數，以及文件；新增雙路口整合測試。既有交通物理、狀態機、城市資產不替換。

## 測試結果

- `node --check junction/bridge.js`：通過。
- `node --test tests/*.test.cjs`：63/63 通過（模擬核心未改動）。
- `tools/test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs`：5 組通過。
- `tests/integration_09291.py`：1366×768、390×844、768×1024、1024×768 Chromium 通過。使用同一合成 OSM 場景內相距 34m 的兩個有號誌交會點；測試 50m 預設、中心選取、只列所屬群組、2D/3D 點選、觸控微移（合成 PointerEvent）與實際 touchscreen.tap、按鈕順序與尺寸、開始／暫停、重置後保留同一場景物件、曲線、中心、號誌選取及實驗起始時刻。關閉抽屜後檢查 Canvas 原點和滿版範圍。初次手機測試失敗，發現 scrollIntoView 令外層可捲動容器水平移動，修正 overflow:clip、抽屜隱藏命中及外層捲動保護後通過。
- 最後補強候選路口切換前保存、未建置訊息與 50m fallback；以 `tests/integration_0929.py` 重跑桌機、手機完整既有工作流程均通過。上述兩處 UI 補強後未另重跑雙路口四尺寸測試。
- JSCAD 以既有替身 API 測試，非真實 CDN、WASM 或 Safari 實機驗證。

## 限制

本次只修改操作與選取，未重寫死鎖處理或號誌安全規則。研究區域內路口共用同一模擬世界，重置清除整個研究區域的實驗狀態，不重建道路或清除需求設定；未標記號誌且沒有推估群組的路口需重新選擇候選中心建置。使用者實際城市及 iPhone Safari 仍待驗證，無法宣稱所有死鎖已排除。保留 `junction/`、`junction.json`、既有 LocalStorage 鍵以相容既有資料。原部署網址不變。
