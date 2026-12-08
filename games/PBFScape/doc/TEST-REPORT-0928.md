# PBFScape v0.928 測試報告

基底：使用者先前收到的 PBFScape_v0.927.zip。未部署至 GitHub。測試環境 Chromium headless、Node.js 22、合成 OSM，無外網 DNS。

- 修正 JSCAD API：geometry → geometries。官方源碼及 UMD 全域已查核，真實套件下載受限。替身 API 亦改複數，新增拒絕舊單數 API 測試，不能用替身通過宣稱真實 JSCAD 成功。
- `node --test tests/*.test.cjs`：21/21 通過。包含既有 16 項及 5 個新增 GIS、週間／週末、流量曲線、OD 轉向、固定 Seed／數量守恆及 API 測試。
- `tools/test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs`：通過（離線／合成資料）。
- `tests/integration_0928.py`：1366×768、390×844、768×1024、1024×768 通過。完整宿主腳本＋合成 OSM＋JSCAD 替身，驗證建置、R 代號、右側展開、流量控制點、循環圖磚、時間跳轉、渲染關閉、120 秒動態流量、JSON 匯出、返回駕駛。
- 最終新增圖面車道、號誌、停止線、穿越點定位，分段 OBB 檢查；四尺寸結果為此修改前版本，最終重測另記錄。
- 未測：真實 JSCAD UMD、真實 Rapier WASM、Praha／臺南城市、實機 Safari、低階裝置最大流量與倍率。完整 MOBIL/Social Force 與號誌控制未完成；不能宣稱完成工程級模擬或安全驗證。

最終修改後：1366×768、390×844 兩尺寸重新執行 integration_0928.py，通過；21/21 核心測試亦重新通過。平板最終重測未執行。
