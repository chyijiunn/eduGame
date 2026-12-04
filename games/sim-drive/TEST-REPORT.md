# v0.83 驗收紀錄

本次執行 Node --check（engine/maps/world/tools 全部 JS）；Chromium Playwright：
- test_elevation.py：合成 Terrarium 像素解碼、取樣與共同高程基準、三角面內插、坡地重生高度、跨區高程/速度保持、Rapier 三角網格資料產生（非 WASM）、相容模式無油門下坡、實際 ZIP 匯出與匯入（含來源聲明）通過。
- test_stream.py：9 區啟用、25 區預讀、去重、卸載、跨區物理連續、缺圖邊界、地圖工具 ZIP CRC 通過。
- test_v081.py：雙頁地點搜尋（模擬 API）、手機說明、OSM 標籤/水域、ZIP 匯入、模擬本機保存/刪除通過。
- test_garage.py：四種車型固定步進加速、煞車與靜止載荷（平面）、獨立改裝/AI 參數、競速紀錄、四種手機/平板尺寸通過。
- test_rapier_adapter.py：替身 API 驗證碰撞體生命週期、玩家剛體跨區保留、AI 管理通過，不代表真實 Rapier 運算。

未驗證：AWS 真實 PNG 下載（環境 DNS 無法解析 s3.amazonaws.com）、真實 Rapier WASM、真實 Photon/Overpass、實體 Safari、正式 GitHub Pages 與 IndexedDB 持久保存、真實大型城市高程效能。全球來源尚未與當地 DTM 校準；橋隧、多層道路、建築開口與水域物理留待後續。原有其他回歸測試保留，未在本次全部重跑。

# v0.83.1 補充驗收
- Node `--check maps/geocoder.js` 通過。
- `test_geocoder_v0831.py`：Chromium 1366、1024、816、768、390、320 px 六種視窗；桌面四欄同列、區塊三欄等寬等高 44px、無水平溢出、搜尋按鈕無邊框；Praha 實際內建資料離線填入、主遊戲中文別名填入、模擬 Photon abort 與掛起逾時後切換 Open-Meteo、兩來源無結果保留座標，無 page error。
- `test_v081.py`：雙頁搜尋模擬回應、說明、OSM 資料檢驗、ZIP 匯出/匯入與模擬本機城市管理通過。
- 真實服務：此環境 curl 兩個服務均 DNS 失敗，無法驗證真實 HTTP/CORS 或 Safari。Open-Meteo 備援主要城市地名，非完整地址搜尋；離線只有 Praha、Tainan。未修改物理、DEM、城市資料格式，也未重跑物理全部測試。
