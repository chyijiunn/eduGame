# SIM DRIVE v0.82 — Rapier 三維整合與城市資料隔離

以 v0.81 為基礎，保留車輛模型、交通、競速、天氣、分區及原有設定。未部署 GitHub。

## 快速開始
1. **第一次升級至 v0.82 前**：先備份舊版。在原 sim_drive/ 下建立 cities/，將自訂城市資料夾（如 maps/praha/）及 maps/catalog.json 複製至 cities/，確認目錄內路徑相對於 cities/。若 catalog 含系統 stream_demo 項目，請移除該項（系統目錄獨立提供）。亦可用 `python3 /新解壓位置/tools/migrate_cities.py /舊版/sim_drive` 安全複製已有登記的城市，程式不會刪除舊資料或覆寫目標。確認無缺檔再拖曳覆蓋新版；此 ZIP **不含 cities/**，不含 maps/catalog.json。未登記的城市請手動複製與登記。舊 maps/catalog.json 若仍存在則可相容讀取。
2. 開啟 `map_editor.html`，右上 i 有完整說明。可使用經緯度旁放大鏡輸入地名，點選結果填入 GPS；不會自動下載。
3. 設定範圍，下載或匯入圖資、核對覆蓋與統計、建立分區、匯出城市 ZIP。
4. 遊戲設定 → 場景圖資 → 匯入城市 ZIP / JSON。可直接載入，並嘗試以 IndexedDB 逐區保存。下次選擇「本機」城市載入，不需手改 catalog。刪除本機城市前須確認，先切換其他城市或測試場。清除一般快取不會刪除本機城市。若儲存失敗，僅本次以完整地圖包使用。
5. 若分享網站城市，仍可把 ZIP 內城市資料夾放入 cities/，將 catalog-entry.json 的物件合併入 cities/catalog.json 的 maps 陣列（格式 {"schema":1,"maps":[...]}）；系統目錄 maps/system-catalog.json 不需修改。若重複 ID，cities 優先於舊 maps 與系統。單檔 HTML 不含網站預載城市，支援本機包或 Overpass。

## v0.82 變更與限制
- 地圖工具採五步驟、i 右側說明、預設 1×1 km。匯入檔案自動依來源 bounds 或物件外框套用範圍，預覽可拖移選區與角點調整區塊數；不是線上底圖，尚未下載時只有網格。外框不代表完整覆蓋；整數格向外取整可能超出原範圍，須核對。最多 50×50 區；XML/JSON/GZ 80 MB 原始/解壓上限；PBF 尚未支援。
- 兩個頁面共用 Photon 地理編碼模組：手動搜尋、最多 6 筆結果、記憶體快取、15 秒逾時、請求間隔 1.5 秒。公共示範服務允許合理低量使用，沒有 SLA；不可批次查詢，公開大量使用需另行安排服務。搜尋字詞送往 Photon，無自動完成、無追蹤。資料來源 OSM，服務條款 https://github.com/komoot/photon 。真實 API / CORS 未驗證。
- OSM 查詢增加水域、土地使用、海岸線、建築分部、限制關聯與高程標籤節點。保留道路原始端點 ID（原資料提供時）、分段連接標識、way 標籤及關聯成員。完整水域多邊形（含內環）與公園林地可視覺化；河流中心線在沒有水面多邊形時作推估寬度顯示。複雜或不完整關聯不保證可重建。海岸線、建築分部、屋頂、道路限制關聯尚未進入物理/交通模型。地形仍為平面，橋隧與城門尚未實作，水面僅視覺，不是浮力或落水物理。
- 舊版 v0.8 分區包相容，但不能還原原先沒有下載或保留的資料；要取得水域與節點等新資料須用新版下載或匯入完整原始檔重切。一般圖資快取仍可讀舊版，重新下載才取得新欄位。
- 啟動時自動嘗試 Rapier 3D；優先讀取 libs/rapier/rapier.mjs，否則使用鎖定 0.19.3 CDN；初始化失敗時使用相容四輪模型並顯示重試。移除過渡水平碰撞實作。分區與 AI 共享 Rapier 世界的程式整合已加入，但僅通過介面替身測試，未實測 WASM。AI 仍為平面導引、鎖定垂直與俯仰側傾的動態剛體，不是四輪懸吊。比賽成績依引擎區分；Rapier 碰撞次數與滑移率尚無統計。套件因環境無網路未內附，可選用 tools/install_rapier.sh 安裝官方版本（需要 npm 與網路，會保存授權）；安裝後再發布 libs/rapier/。後續 Finder 取代 libs/ 前也需保留該套件。
- ZIP 匯入支援本工具無壓縮 ZIP，亦支援具 deflate-raw 的瀏覽器解壓一般 ZIP；校驗 CRC、路徑、大小、分區數。上限 160 MB（解壓 JSON 合計亦 160 MB），個別 JSON 30 MB，不支援加密、ZIP64 或多城市 ZIP。持久保存受瀏覽器儲存政策與容量影響。匯入後保留授權/來源 manifest；來源資料庫公開須符合 ODbL。

## 分區設計與限制
- 固定地圖投影原點，x 東、z 北，公尺；地方平面近似，非全球精密投影。道路長線切段（保留 OSM way ID 與分段識別），跨界保留 25m 重疊資料，建物保留完整輪廓；依 ID/分段去重，跨區的道路圖使用同一座標。支援基本水域與土地使用 multipolygon；複雜關聯、橋隧與地形高程尚未完整處理。
- 玩家所在區周圍最多 3×3 啟用（邊界較少），5×5 原始圖資預讀，依速度投影 10 秒位置排序；最多 3 個同時請求，單區 20 秒上限。已下載且不在使用範圍的原始區塊自工作集合移除，網站模式使用 IndexedDB 以來源、地圖版本、區塊為 key 保存。切換過渡期可暫留舊區塊；未實作獨立遠景 LOD；Rapier 靜態碰撞體以幾何 key 增量新增及移除。
- 新窗口全部就緒才更新世界及空間索引；保留玩家位置、速度、RPM、輪速、時間。附近 AI 依道路端點與原 ID 重接，其餘離開有效窗口的 AI 可卸載。缺檔保留已啟用場景，可手動重試；到未載入區域邊緣則限制位置與法向速度（相容模式為位置限制；Rapier 為實體邊界牆，不是完整煞停模型）。競速期間固定啟用窗口，賽道可跨窗口內多個區塊，非整城任意路線。Rapier 分區更新不重建玩家剛體；僅介面替身驗證，真實引擎跨區駕駛仍需測試。
- 圖資重建在主執行緒進行，密集城市可能卡頓；未測真實大城市、手機或高速網路延遲。記憶體工作集合與 IndexedDB 容量無法等同整機記憶體，沒有全域持久快取淘汰政策。

## 授權
真實圖資 © OpenStreetMap contributors，ODbL 1.0：https://www.openstreetmap.org/copyright 。匯出 ZIP 附來源與授權聲明，公開衍生資料庫須遵守 ODbL。附帶測試城為自製合成資料、非真實台南，不使用 OSM 資料。維持既有第三方套件授權及外部 Rapier 限制；不新增 GA4。

## 測試
`python tools/build_single.py` 生成備用單檔。`python tests/test_v081.py`、`python tests/test_stream.py`、`python tests/test_stream_transport.py`、`python tests/test_browser.py`、`python tests/test_environment.py`、`python tests/test_garage.py`、`python tests/test_touch_garage.py`。`test_stream_http.py` 是允許 HTTP 導航的環境選用測試，此執行環境阻止導航，未完成。詳見 TEST-REPORT.md。
