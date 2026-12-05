# v0.88.2 精細模型分區指南

## 已有大型 OBJ（推薦先用此方式）
1. 保留 OBJ 及同目錄 MTL（本版只讀 Kd 顏色，不使用貼圖）；不必再下載 OSM。
2. 找到原城市的 `cities/praha/manifest.json`。如果在城市 ZIP 中，先解壓縮。不要選 tiles/0_0.json。
3. 桌面建立空的 `praha_models` 父資料夾（至少保留數 GB 額外磁碟空間，建議 5–10 GB 以上；依實際頂點、三角面而異）。
4. 執行 `tools/partition_city_model_mac.command`（Python 3.8+），依序拖入 OBJ、manifest.json、praha_models，選 1（建物）或 2（全部）。建物篩選依 OBJ 的 Building/BuildingPart 群組命名，並不保證適用所有 OSM2World 版本。若無資料，重新選 2 或使用 --groups 自訂正規式；若原點／北向不明，程式拒絕猜測。
5. 輸出 `praha_models/visual/visual.json` 和 GLB 檔案。請選擇整個 visual 資料夾，不要只選單個 GLB。進入遊戲、先載入同一城市，再開「場景圖資／精細 3D 模型（實驗）」並選取本機 visual 資料夾。先疊加檢查位置，確認後才選「近區建築替換」。若未顯示，查看模型狀態、移動到有覆蓋處。模型目錄與城市 ID、版本、座標不一致時拒絕載入。
6. 若希望網站直接按需下載，可在核對授權與檔案總量後將 `visual/` 放在該城市 manifest.json 旁，例如 `cities/praha/visual/`。啟用精細模型後讀取。無需修改 catalog.json。注意 GitHub Pages 網站總量與流量，不宜直接部署未驗證的大型輸出。

## 可選命令列
`python3 tools/partition_city_model.py --obj /path/model.obj --manifest /path/praha/manifest.json --output /path/new/visual --buildings-only`

`--model-origin LAT LON`、`--north negative-z`（或 positive-z）：僅在確知來源座標時使用。預設採 OBJ 標頭，東向 +X，北向依標頭。`--vertical ground-relative`（預設：逐頂點加原城市地形高度；會使坡地建物變形）或 `--vertical city-local`（已知與城市相同垂直基準時使用）；`--y-offset` 可調已知高度偏移。水平為局部近似尺度與平移，不是完整攝影測量配準或任意 CRS 轉換。模型檔案採小區格、三角面中心分配，每 500m 物理區細分 25 格，GLB 每檔最多 50,000 三角形；不裁切跨界長三角形，沒有紋理、完整材質或網格簡化。輸出不覆蓋既有資料夾；失敗時可選新路徑。若上次中斷留下 .partial，確認無需使用後自行移除。

## 新城市：原始 OSM 分批轉換（實驗）
`tools/batch_city_model_mac.command` 需要官方 OSM2World、Java、Python 3、osmium-tool（Mac: `brew install osmium-tool`）。依序選啟動檔、原始 OSM/PBF、城市 manifest、輸出父資料夾。預設先轉中心一格，輸入 ALL 才處理全部；每格增加 50m 邊界，預設 LOD 2，分批裁取 complete_ways、獨立執行 OSM2World、將三角面按中心歸入本格。可能缺少 relation 成員，分批模型之間可能有接縫。真正 osmium/OSM2World 分批流程尚未實測。使用已完成 OBJ 的方式不需要 osmium、Java。

`convert_osm2world_mac.command` 已加入 GZIP/BZIP2 自動解壓縮、無空格暫存輸入輸出路徑、新舊 CLI 初步自動辨識、Java Heap 估計（約實體記憶體一半，上限 32g，可自訂）、LOD 0–4、非空 OBJ 面及 GLB 長度檢查。官方啟動器仍可能覆寫 Java 參數；如自動判斷失敗請明確選新版 2。

## 遊戲端限制
- 只支援此工具生成的 GLB subset，不接受任意外部 GLB/3D Tiles。視覺與物理分離，不能修復原橋面斷裂或碰撞。
- 原生 Canvas 混合原型，精細半徑依負載 45/30/20/12m 自動縮小，每幀至多 12,000 面；每個視覺區至多 250,000 面，至多 4 個鄰近區快取。超限或下載失敗保持原模型。資料密集時仍可能無法呈現精細模型或效能不佳。並非網格 LOD 簡化或 GPU WebGL 完整渲染。
- 選用建築替換僅做近似輪廓範圍比對，對密集相鄰建築或缺漏可能誤判，預設關閉，特別建物不替換。請先驗證疊加座標。
- OSM © OpenStreetMap contributors / https://www.openstreetmap.org/copyright ; OSM2World / https://osm2world.org/ 。發布前核對原始 OSM ODbL、來源署名、生成模型與素材授權；本版不含外部模型或素材。
- 真實 1.47 GB Praha、最新 OSM2World、Safari 與完整 WebGL 均未驗收。本機處理不會自行上傳檔案。

## v0.88.4 選用材質顏色取樣
既有 visual 不必重做。若有 OBJ、MTL、UV 及相對路徑 map_Kd 貼圖，可以在新輸出資料夾選擇貼圖取樣（需 Pillow，建議 Python 虛擬環境安裝 `python3 -m pip install Pillow`），或 CLI 加 `--bake-colors`。將每個三角面中心的貼圖色彩烘焙進原本的 GLB 頂點顏色，不增加每面資料容量；不是保留完整 UV／照片紋理。若無 UV 或貼圖則採 MTL Kd；不處理 map_Kd 命令選項，貼圖尺寸與記憶體快取有上限。只有使用者主動選擇才執行。真實官方掃描需另外完成地理投影及高程基準配準，現有分區工具僅適用具已知局部原點、北向及尺度的模型。舊版的操作說明中「場景圖資」現名為「城市圖資」。

## 0.88.5：UV 材質（選用）
執行原有 `partition_city_model_mac.command`，選擇 3（UV 照片貼圖）；需要 Python Pillow。保留 OBJ、MTL 及原始貼圖相對路徑，輸出新 `visual`，不覆寫既有模型。CLI 可加 `--textures`；未選擇時仍產生原色 GLB。每個材質圖像輸出為共用 JPEG（最大 512×512，最多 256 張來源貼圖），各有 UV 的 GLB 每檔最多 30,000 三角面。來源貼圖需是普通相對路徑的 `map_Kd`，不處理帶選項的 MTL、法線圖、透明材質等。GPU 對近區模型按貼圖分批，超出貼圖預算、讀取失敗或 Canvas 備援時使用取樣顏色。新模型的 GLB、JPEG、visual.json 必須一起保存。僅使用者主動選擇的本地模型；無 Photomap API 下載。本版不對 1.47 GB 真實 OBJ 重做強制要求。

## 0.88.5：外部已知座標系 OBJ（實驗）
先確認資料供應者文件中的水平 CRS、軸向、單位、垂直基準以及任何局部原點偏移。若缺資料，不要猜。以下範例 EPSG:32633、數字偏移僅為合成範例，不是 Praha 官方資料實際參數。Python 需 pyproj（若使用貼圖再加 Pillow）。建議使用虛擬環境安裝；不由工具自動安裝。

```sh
python3 tools/partition_city_model.py --obj /path/model.obj \
  --manifest /path/cities/praha/manifest.json --output /path/new/visual \
  --source-crs EPSG:32633 --axis xyz-z-up --vertical city-local \
  --y-offset -240 --vertical-note '已核對來源高度基準及城市 reference' \
  --attribution '依該資料集授權填寫完整署名' --textures
```

`--axis xyz-z-up` 表示 X=東、Y=北、Z=高；`xzy-y-up-north` 表示 X=東、Y=高、Z=北；`xzy-y-up-south` 表示 X=東、Y=高、Z=南。`--xy-offset E N` 供具有已知局部投影偏移的模型。`--y-offset` 是已核對後加到來源高度的公尺偏移；同一垂直基準且輸入為絕對高程時通常需減城市 manifest.elevation.reference。**pyproj 只處理水平 CRS，本工具不會自動做垂直基準轉換。** 僅支援 OBJ（任意 GLB/CityGML/3D Tiles 暫不支援），攝影測量模型的整體地形可能與原場景重疊；先疊加檢查，不應宣稱獨立建築或橋面碰撞已還原。不勾建築替換，除非來源確定是獨立建築，且群組篩選與配準均驗證通過。
