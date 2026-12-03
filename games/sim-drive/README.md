# SIM DRIVE v0.5｜交通與競速

以 v0.41 多檔架構為基礎，保留既有玩家四輪物理及圖資流程。另提供單檔備用版。未修改 GitHub。

## 新功能
- 右下 ⋯ → 交通與競速：AI 車流開關、4/12/24 輛密度、計時賽、與單一 AI 競速、退出。
- AI 跟隨道路拓樸、右側通行、單行道、前車減速及推估號誌；與玩家共用靜態碰撞及雙向質量衝量，但使用簡化平面自行車動力學，不是完整四輪模型。
- 競速依道路圖生成單程檢查點（非固定閉合賽道）；3 秒倒數、黃色路線、小地圖與計時、依路線／場景／模式本機保存最佳時間。AI 前方錯位起跑，非公平並排起跑；一般車流暫停。復位取消競速。檢查點採半徑判定，不是嚴格賽道邊界或防作弊系統。
- 測試場可直接試玩。城市須先載入真實 OSM，未附台南原始資料。圖資缺少連通道路或起跑長度不足時顯示提示。
- AI 車流與競速僅支援自訂四輪模式；Rapier 實驗模式暫停 AI。實際城市的複雜路口與交通行為仍待校準。

## 部署
將本 ZIP 內所有檔案與資料夾放入既有 `eduGame/games/sim_drive/`；先備份舊版。保留 `index.html` 與原有網址。若使用其他既有路徑，沿用即可。正式版使用 GitHub Pages 或一般 HTTP(S) 靜態伺服器。直接開啟單檔備用版可使用原有測試場及 JSON 匯入功能；外部 Overpass、Rapier 仍需網路。

## 預載台南圖資（不需程式操作）
1. 在舊版已成功載入圖資的瀏覽器，打開右下角「⋯」→ 場景圖資 → 下載原始圖資 JSON。
2. 將下載的 `osm-source.json`（v0.4）改名 `osm.json`（v0.5 已直接用此名稱）。
3. 放入本版 `maps/tainan/osm.json`，與 `maps/tainan/README.md` 同層。請確認是欲公開的台南區域，並記錄資料來源與日期（`metadata.example.json` 可複製為 `metadata.json` 填寫）。
4. 上傳整個版本至 GitHub Pages；遊戲內「⋯」→ 場景圖資 → 預載城市 → 台南（自訂預載）→ 載入預載城市。
5. 直接由本站下載 JSON，不經 Overpass；成功後仍使用既有 IndexedDB 保存最後一次地圖。原始快取／匯入／重新下載功能保留。若檔案缺失或格式不符，保留舊場景並顯示錯誤。網站的初次下載仍需要網路，速度取決於檔案大小與網路。直接 file:// 開啟多檔版時，可用本機匯入取代預載。

**本包未內附真實台南 OSM 資料**：環境 DNS 無法連線 Overpass，沒有以測試資料冒充。現有 catalog 的台南項目是待填入的預留項目，未放檔案前會提示缺檔。

## 模組與用途
- `engine/`：向量與固定步長、四輪物理、Rapier 實驗介面。
- `vehicles/`：車輛預設參數及車身渲染。
- `world/`：場景幾何、地形、建物及街道設施、Canvas3D 渲染。
- `maps/`：OSM 轉換、快取、預載目錄與資料。`catalog.json` 支援單一 `file` 或 `parts` 陣列，路徑均相對 maps/。
- `ui/`：CSS、小地圖、HUD、鍵盤與四向搖桿、設定。
- `gameplay/main.js`：啟動及主迴圈；競速、計時與主迴圈。
- `traffic/`：AI 車流、號誌及車輛碰撞；`textures/`、`sounds/`、`libs/`：後續擴充預留。
- `LICENSES/`：授權來源；`tools/`：本地開發工具。

進階：若要依類型分離 JSON，可在本資料夾執行 `python tools/pack_map.py /path/to/osm.json tainan "台南市區"`，會生成道路、建物、節點、其他元素及 metadata.json 並更新 catalog。若已有資料需備份後使用 `--replace`。未增加真實地形，仍沿用平面近似。此工具只是選用，無需操作即可使用上方單一 JSON 方式。發布時仍須將 catalog 與所有 parts 一起上傳。可使用 `python tools/build_single.py` 重新產生單檔版（不內嵌城市資料）。

## 相容性及限制
原有 LocalStorage keys 與 IndexedDB `sim_drive_maps_v1` 均保留；同一瀏覽器、同一網站來源下可沿用舊快取，但瀏覽器可自行清除資料。新檔案仍使用原始 OSM elements 格式，不改舊資料。沒有加入追蹤、沒有新 CDN。Rapier 仍為未校準、未實測的外部 WASM 實驗模式；物理仍為 120 Hz 自訂近似模型，非工程級。城市視覺仍有推估路寬、建築高度、路緣與標線；未完成真實橋隧／高程及完整交通規則。大型地圖仍有既有尺寸及元素數量上限；本版尚未做分區串流。

## 授權
OSM © OpenStreetMap contributors，ODbL 1.0：https://www.openstreetmap.org/copyright 。保留來源、授權與日期；公開衍生資料庫應遵守 ODbL。程式與第三方素材授權需各自核對；本版不替使用者決定整體專案授權。詳見 LICENSES/README.md。

## 測試
詳見 TEST-REPORT.md。
