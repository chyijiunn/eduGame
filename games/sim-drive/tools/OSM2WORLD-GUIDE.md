# v0.88.1：OSM2World 整合實驗

目標：測試原始 OSM → 外部建模工具 → 可預覽模型的工作流程。此版**不**將模型放入駕駛場景，沒有地理配準或碰撞模型轉換，不會更改既有城市或道路。下一階段才加入真實城市模型的配準、分塊和匯入。

## Mac 使用方式

1. 至 https://osm2world.org/download/ 下載官方 OSM2World 並安裝其要求的 Java（依所選版本文件）。解壓後保留官方材質及啟動檔；本包不含 Java、OSM2World 或其素材。
2. 保留 BBBike 的原始 `.osm.gz`、`.osm`，或先將 Geofabrik 的大型 `.osm.pbf` 裁成小範圍。不要用已簡化的 Protomaps MVT 取代原始圖資。建議先測 250–500 m；實際複雜度取決於建物及材質數。
3. 在解壓後的正式部署包 `tools/` 雙擊 `convert_osm2world_mac.command`，依提示拖入官方啟動檔、原始圖資及輸出資料夾。需 Python 3。若 macOS 不允許雙擊，可在終端機執行 `bash tools/convert_osm2world_mac.command`。只使用可信任的官方啟動檔。
4. 預設輸出 `osm2world_model.obj`，若有 MTL 檔一併保留。可改選 GLB；GLB 暫供下一階段，這版預覽僅支援 OBJ。新版 CLI 若需要 `convert` 子命令，選 CLI 2；舊版選 CLI 1。
5. Map Editor 或遊戲「場景圖資」點「3D 模型實驗」，先選 MTL（如有）再選 OBJ。可拖曳旋轉及縮放。顯示原始模型尺寸、頂點及三角形數。WebGL 上限 300,000 三角形、500,000 頂點及 60 MB OBJ；Canvas 備援上限 20,000 三角形，建議縮小區域或降低模型 LOD。MTL 只讀取 Kd 顏色，不載入貼圖。非三角面以扇形拆解，凹多邊形可能不正確。
6. 來源 JSON 保存原始檔名、SHA-256、模型檔名、格式及署名。尚未保存地理投影、原點、垂直基準或物件配對；不能用這版進行實際城市碰撞推估。

命令列：`python3 tools/convert_osm2world.py --launcher /path/to/osm2world.sh --source /path/to/map.osm.gz --output /path/to/new/model.obj --cli legacy`。新版使用 `--cli modern`。輸出或來源紀錄已存在會拒絕覆寫。轉換器只在本機啟動使用者已安裝的官方程式，不上傳圖資、不自行下載套件、不修改城市 ZIP；原工具可能有自己的資料存取行為，須依其設定確認。

## 授權及限制

OSM © OpenStreetMap contributors，ODbL：https://www.openstreetmap.org/copyright 。OSM2World 官方：https://osm2world.org/ ；文件：https://osm2world.org/docs/ ；新版 CLI：https://osm2world.org/blog/2025/02/24/cli-subcommands/ 。程式碼及素材開放授權不代表所有輸出都可無條件轉散布，發布前需核對所選版本、材質及圖資的個別授權與署名義務。正式包未附第三方模型或素材。

本次實際驗證：本地轉換啟動器替身、舊/新 CLI 參數、檔名含空格、輸出保護、來源雜湊與基本 GLB 標頭檢查；Canvas 2D 預覽合成 OBJ、MTL、負索引與錯誤檔案處理。未執行真正的 OSM2World（環境不能下載本體），未驗證實際 OSM2World 匯出相容性、WebGL GPU、Safari、真實 Praha 或材質貼圖。合成模型不是 OSM2World 成果。
