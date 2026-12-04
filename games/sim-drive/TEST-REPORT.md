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

# v0.83.2 補充驗收
- Node 語法檢查 tools/editor.js、maps/geocoder.js 通過。
- test_editor_flow_v0832.py：六種 Chromium 視窗、桌面欄位順序與 44 px、無水平溢出；Praha 離線選擇後未自動請求、經緯度按鈕只送出一次模擬 Overpass 請求、向量預覽與分區建立通過；改選台南時隱藏不重疊舊圖資、停用分區；Enter 載入、下載中顯示取消、選區改變拒絕過期回應、套用舊資料範圍復原、主遊戲搜尋通過。
- test_geocoder_v0831.py（更新編輯器按鈕選擇器）：六尺寸、離線城市搜尋、模擬備援/逾時/無結果及主遊戲搜尋通過。
- test_elevation.py（指向新版單檔）：合成高程、跨區接縫、地形碰撞幾何、相容模式下坡、高程 ZIP 匯出與遊戲匯入通過。
- Overpass 真實網路、Safari、Rapier WASM 未重新驗證；本版僅調整地圖工具流程、共用搜尋掛載方式與版號，未更動城市格式或物理。其他舊回歸測試未全部重跑。

# v0.83.3 補充驗收
- Node --check：maps/osm.js、maps/storage.js、maps/catalog.js、world/ground.js、world/elevation.js、engine/rapier.js 通過。
- test_combined_elevation.py：Chromium 模擬 OSM 與 DEM 來源、IndexedDB 替身；單鍵載入／完整快取無重複請求、地形失敗保留 OSM／手動補高程寫回 GPS 快取、取消不改場景、斜坡建築水平屋頂、基礎牆頂底高度、Rapier 外牆碰撞幾何及非平面網格對角線取樣通過，無 page error。
- test_elevation.py：合成 DEM 解碼／插值／坡度重力／跨區／ZIP 實際匯出匯入通過。
- test_rapier_adapter.py：Rapier API 替身的靜態碰撞體與 AI 生命週期通過；非真實 WASM。
- test_stream.py：跨區、去重、物理連續性、舊場景與 ZIP 測試通過。
- 未實測實際 AWS/Overpass、Safari、布拉格真實建築外觀、持久 IndexedDB、Rapier WASM；非分區網站預載整合未單獨進行 HTTP 實測。原始 OSM 檔案直接匯入及分區 ZIP 不主動補下載整座城市。其他舊測試未全部重跑。
