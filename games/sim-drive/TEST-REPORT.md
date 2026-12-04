# v0.84.0.1 測試追加

實際執行：test_expansion_retry.py（502、429、Retry-After、冷卻期不發請求、重試同區塊、成功擴展）；test_expansion.py（原有擴展與坡地連續性）；test_stream.py（分區、跨界、記憶體及安全邊界）；test_stream_transport.py（靜態檔案、快取與缺圖）。全部通過。HTTP 回應與 IndexedDB 為替身，真實 Overpass、Safari 和 Rapier WASM 未實測。

以下為 v0.84 的原始驗收紀錄。

# SIM DRIVE v0.84 驗收報告

測試日期：2026-12-04。Chromium / Playwright；外部網路服務用替身，測試資料為合成，不是台南或布拉格。

## 新增動態擴展
`python tests/test_expansion.py`：
- PASS：預設不向公共 Overpass 背景請求。
- PASS：指定授權靜態來源，從 1 個區塊向東擴展，保留玩家座標、RPM、輪速、模擬時間。
- PASS：合成坡地同一 reference，原始邊界兩側高度連續。
- PASS：跨區道路 ID 去重，signed tile key（負座標）。
- PASS：相容四輪模型實際固定步進駕駛越過原始邊界。
- PASS：重新進入城市讀取已保存擴展區塊（IndexedDB 替身）。
- PASS：關閉自動擴展阻止新背景請求，拒絕已知公共 Overpass 背景配置。
- PASS：原始 GPS／非分區城市轉入同一引擎，玩家狀態保留，授權查詢來源替身驗證。

## 回歸測試
下列腳本均實際執行通過：test_stream.py、test_combined_elevation.py、test_rapier_adapter.py、test_browser.py、test_elevation.py、test_stream_transport.py、test_editor_flow_v0832.py、test_garage.py、test_touch_garage.py、test_v081.py、test_geocoder_v0831.py。包含既有分區跨界與邊界限制、圖資包匯出匯入、坡地、建築地基、快取與失敗處理、車庫、觸控、六尺寸地圖工具。Rapier 為介面替身及幾何檢查，並非真實 WASM 驗證。

## 尚待驗證／未實作
- 未部署真實線上預製圖資服務；PBF 轉換、全球索引、R2/PMTiles 等列入 ROADMAP.md。
- 真實網路 Overpass、全球高程服務、實際 IndexedDB 持久性、Safari、Rapier WASM 跨區、實地城市接合均尚未驗證。已知不同快照可能有重疊幾何與道路變更誤差；平面起始地圖不會自動改成高程地圖。啟動的資料範圍取整及高程重採樣有近似。
- 未重新執行 test_stream_http.py（此前 HTTP 導航受限）及 test_environment.py（環境子系統未改）。
- 未驗證公用服務可持續使用，故預設不作背景請求。手動下載需遵守該服務政策，正式發布請配置授權來源。
- 不包含 cities/；未修改 GitHub，未部署任何伺服器。使用者自建圖資與已安裝 Rapier 套件須保留。
