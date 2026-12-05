# PBFScape 0.88.6 操作指南

## 1. 原本的 UV 功能在哪裡？

1. 在電腦用 `tools/partition_city_model_mac.command`，選擇材質 3（UV 照片貼圖），Pillow 必須先安裝。OBJ、MTL、map_Kd 相對路徑貼圖須一同保存。原本 GLB 無須重做。
2. 開啟 PBFScape，載入同一座分區城市。設定 → 城市圖資 → 精細 3D 模型（實驗）→ 選取本機 **整個 visual 資料夾**，或使用伺服器已部署的 visual。不是在 Web UI 重建 UV。
3. 勾選「使用 UV 照片貼圖」；關閉可比較取樣色彩。狀態列顯示快取中的 UV 面、已解碼面、GPU 批次選取面、貼圖失敗及預算限制。GPU 貼圖面數是提交給 GPU 的批次估計，不是可見像素統計。Canvas 不支援照片 UV 渲染。
4. 0.88.6 新轉換的 GLB 使用標準白色 COLOR_0，額外 `_FALLBACK_COLOR` 儲存每面取樣色；不會因 GLB 外部材質乘色而變暗。0.88.5 舊模型繼續讀取，仍是整批共用備援色；新格式需 0.88.6 以上的 PBFScape。每個新 UV GLB 最多 28,000 面，維持原 2.5MB 檔案限制。
5. 本機離線檢核：雙擊 `tools/verify_visual_mac.command`，或 `python3 tools/verify_visual.py /path/to/visual --city /path/to/manifest.json`。需要 Pillow 才能檢查 JPEG。報告包含面數、GLB 長度、UV 值、貼圖檔案與城市 ID 等。它不證明地理位置或影像授權正確，也不是 GPU 繪圖驗收。

## 2. 外部模型與碰撞（實驗，選用）

外部模型來源須確認水平 CRS、軸向、單位、高程基準和再散布授權。已知 CRS 匯入參考 OSM2WORLD-GUIDE.md；0.88.6 需明確 `--attribution`，避免把其他來源錯誤署名為 OSM。只可在授權範圍內使用。

先使用原本的模型分區工具產生**獨立、已對位、city-local** 的橋墩、建築牆或橋面模型。不要將整座城市、DSM、地形掃描或包含道路及屋頂的模型當作獨立碰撞檔。`ground-relative` 一律拒絕。地理配準須人工核對；程式不會自動判定物件 ID 或官方垂直基準。

- 雙擊 `tools/make_collision_mac.command`，拖入這份 visual.json，逐個拖入屬於它的 GLB，輸入 DONE，選擇類別、填入高度基準及完整署名。輸出 collision.json，不覆蓋既有檔案。
- CLI 例：`python3 tools/make_collision.py --visual /path/visual/visual.json --glb /path/visual/2_2_0.glb --kind bridge-pier --vertical-note '核對基準及偏移' --attribution '完整署名' --output /path/collision.json`。
- 城市圖資 → 外部碰撞（實驗）→ 匯入 collision.json。預設不生效；停車並遠離網格後明確勾選啟用。適用 Rapier 汽車，重機、腳踏車、行人及相容模式維持原碰撞。原本 OSM 牆面、橋墩、橋面不移除，重疊可能造成額外障礙；測完可關閉。切換城市後須重新匯入；不自動上傳、保存或網路下載。
- 橋面類別只用於比較：近水平三角面中心點抽樣，尋找目前活動區最近的正層級道路中心線，計算水平重疊樣本與平均高差、平均絕對差。交疊多層道路、曲面、邊緣及地理誤差會影響結果，不作為自動替換依據。
- 每份最多 20,000 面、8MB，每組 4,000 面；面邊長不得超過 100m。牆／橋墩只保留非近水平面，避免增加不可控的地板；切勿將整個建築掃描標為牆面。輸出只包含幾何和署名，不含原照片。

## 3. 保留功能

Protomaps Hosted API 動態向量地圖、原本六種交通方式、地形與碰撞、LocalStorage/IndexedDB、城市 schema 均不主動改動。UI1 深藍主題及高程長說明移入 i。保留小地圖旁來源署名。Photomap 航照 API 未指定供應者、端點與授權，不接入、不加入虛構 API。

## 4. 尚未完成

橋面正式替換需同時校準道路縱斷面、連接點、AI 路徑和相容物理；本版不實作自動替換。真實 Praha、台南、Safari、手機、WebGL2 GPU、Rapier WASM 的整站驗收仍需執行。完整網站 ZIP 不含真實城市或外部模型，請保留原資料。
