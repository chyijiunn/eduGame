# SIM DRIVE v0.8 — 大型城市分區載入

以 v0.7 為基礎，維持多資料夾架構與 eduGame Skill UI 原則。遊戲與圖資製作工具分離，正式分區模式不使用 Overpass 即時行駛查詢。未部署至 GitHub。

## 快速試玩
- ZIP 解壓縮後，將所有檔案與資料夾上傳至既有 `eduGame/games/sim_drive/`，保留自己的 `maps/tainan/osm.json`、其他城市檔及自訂 catalog 項目（先備份及合併 catalog.json）。透過 HTTP(S) 開啟 index.html。
- 設定「場景圖資」→ 預載城市 → 分區測試城（自製，非台南）→ 載入預載城市。自製 3×3 km、36 區、每區 500 m。可沿道路跨區行駛。
- 單檔版可直接開啟，在場景圖資點「匯入分區地圖包 JSON」，選擇另附的 sim_drive_v0.8_demo.json。單檔/本機包整份原始 JSON 留在記憶體，並非網路分區節省記憶體的完整示範；只切換解析後啟用場景。
- 保留舊版 Overpass JSON / OSM XML 匯入及小範圍查詢。首次載入分區城市選擇目錄或本機包；不自動還原上次分區城市。OSM 地圖快取及車輛設定 key 不改。

## 地圖工具 map_editor.html
1. 開啟工具，輸入名稱、資料夾 ID、中心經緯度、250/500/1000 m 邊長與東西/南北格數。上限 2500 區；不是效能保證。
2. 匯入完整 OSM JSON 或 XML（80 MB 上限）；小於等於 1 km × 1 km 可手動發出一次 Overpass 請求（120 秒等待）。大型資料用合法區域資料集經外部工具轉成 XML/JSON，非本頁直接解析 PBF。勿以公共 Overpass 批次掃描城市。
3. 核對圖資覆蓋、勾選確認、建立分區。預覽顏色及筆數不等於完整率；空白可能缺圖。匯出 ZIP 或本機 JSON。
4. ZIP 內城市資料夾放進 maps/，將 catalog-entry.json 內容加入 maps/catalog.json 的 maps 陣列（ID 必須唯一）；不覆蓋已有目錄。重製版本會變更，避免使用過期快取。

## 分區設計與限制
- 固定地圖投影原點，x 東、z 北，公尺；地方平面近似，非全球精密投影。道路長線切段（保留 OSM way ID 與分段識別），跨界保留 25m 重疊資料，建物保留完整輪廓；依 ID/分段去重，跨區的道路圖使用同一座標。尚不處理複雜 multipolygon、橋隧與地形高程。
- 玩家所在區周圍最多 3×3 啟用（邊界較少），5×5 原始圖資預讀，依速度投影 10 秒位置排序；最多 3 個同時請求，單區 20 秒上限。已下載且不在使用範圍的原始區塊自工作集合移除，網站模式使用 IndexedDB 以來源、地圖版本、區塊為 key 保存。切換過渡期可暫留舊區塊；未實作獨立遠景 LOD 或每個碰撞體增量更新。
- 新窗口全部就緒才更新世界及空間索引；保留玩家位置、速度、RPM、輪速、時間。附近 AI 依道路端點與原 ID 重接，其餘離開有效窗口的 AI 可卸載。缺檔保留已啟用場景，可手動重試；到未載入區域邊緣則限制位置與法向速度（不是實體牆或完整煞停模型）。競速期間固定啟用窗口，賽道可跨窗口內多個區塊，非整城任意路線。分區模式僅支援自訂四輪物理，Rapier 未做動態碰撞整合。
- 圖資重建在主執行緒進行，密集城市可能卡頓；未測真實大城市、手機或高速網路延遲。記憶體工作集合與 IndexedDB 容量無法等同整機記憶體，沒有全域持久快取淘汰政策。

## 授權
真實圖資 © OpenStreetMap contributors，ODbL 1.0：https://www.openstreetmap.org/copyright 。匯出 ZIP 附來源與授權聲明，公開衍生資料庫須遵守 ODbL。附帶測試城為自製合成資料、非真實台南，不使用 OSM 資料。維持既有第三方套件授權及外部 Rapier 限制；不新增 GA4。

## 測試
`python tools/build_single.py` 生成備用單檔。`python tests/test_stream.py`、`python tests/test_stream_transport.py`、`python tests/test_browser.py`、`python tests/test_environment.py`、`python tests/test_garage.py`、`python tests/test_touch_garage.py`。`test_stream_http.py` 是允許 HTTP 導航的環境選用測試，此執行環境阻止導航，未完成。詳見 TEST-REPORT.md。
