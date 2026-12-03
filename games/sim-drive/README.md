# SIM DRIVE v0.41｜模組化部署

基於 v0.4，經使用者同意採多資料夾發布（eduGame Skill 單檔原則的專案例外），另提供單檔備用版。沒有更改車輛物理公式或新增遊戲玩法。各 JS 依 index.html 中的順序載入，共用既有狀態；本版是按職責拆檔，不是已完成完全隔離的 ES Modules。請勿單獨上傳 index.html。未修改正式網站或 GitHub。

## 部署
將本 ZIP 內所有檔案與資料夾放入既有 `eduGame/games/sim_drive/`；先備份舊版。保留 `index.html` 與原有網址。若使用其他既有路徑，沿用即可。正式版使用 GitHub Pages 或一般 HTTP(S) 靜態伺服器。直接開啟單檔備用版可使用原有測試場及 JSON 匯入功能；外部 Overpass、Rapier 仍需網路。

## 預載台南圖資（不需程式操作）
1. 在舊版已成功載入圖資的瀏覽器，打開右下角「⋯」→ 場景圖資 → 下載原始圖資 JSON。
2. 將下載的 `osm-source.json`（v0.4）改名 `osm.json`（v0.41 已直接用此名稱）。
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
- `gameplay/main.js`：啟動及主迴圈；不包含新競速模式。
- `traffic/`、`textures/`、`sounds/`、`libs/`：後續擴充預留（只有說明，無新增功能）。
- `LICENSES/`：授權來源；`tools/`：本地開發工具。

進階：若要依類型分離 JSON，可在本資料夾執行 `python tools/pack_map.py /path/to/osm.json tainan "台南市區"`，會生成道路、建物、節點、其他元素及 metadata.json 並更新 catalog。若已有資料需備份後使用 `--replace`。未增加真實地形，仍沿用平面近似。此工具只是選用，無需操作即可使用上方單一 JSON 方式。發布時仍須將 catalog 與所有 parts 一起上傳。可使用 `python tools/build_single.py` 重新產生單檔版（不內嵌城市資料）。

## 相容性及限制
原有 LocalStorage keys 與 IndexedDB `sim_drive_maps_v1` 均保留；同一瀏覽器、同一網站來源下可沿用舊快取，但瀏覽器可自行清除資料。新檔案仍使用原始 OSM elements 格式，不改舊資料。沒有加入追蹤、沒有新 CDN。Rapier 仍為未校準、未實測的外部 WASM 實驗模式；物理仍為 120 Hz 自訂近似模型，非工程級。城市視覺仍有推估路寬、建築高度、路緣與標線；未完成真實橋隧／高程與 AI。大型地圖仍有既有尺寸及元素數量上限；本版尚未做分區串流。

## 授權
OSM © OpenStreetMap contributors，ODbL 1.0：https://www.openstreetmap.org/copyright 。保留來源、授權與日期；公開衍生資料庫應遵守 ODbL。程式與第三方素材授權需各自核對；本版不替使用者決定整體專案授權。詳見 LICENSES/README.md。

## 測試
詳見 TEST-REPORT.md。
