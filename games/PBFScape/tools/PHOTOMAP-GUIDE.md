# PBFScape v0.88.9｜Photomap 地表航照

本功能與 Protomaps 向量圖資、DTM、GLB 完全分離。使用者須自行取得有明確 CRS、可合法下載、轉換及使用的 8-bit RGB/RGBA 正射 GeoTIFF。不是建築立面貼圖、攝影測量或碰撞模型。不能將 Google/Esri 等網路圖磚擅自保存或公開重製。公開部署前核對實際資料授權及署名要求，不是只填授權欄位就取得權利。

## Mac 轉換流程
1. 找到**已建立的城市** `cities/praha/manifest.json`，不需重做 PBF、DTM 或 visual。
2. Python 3 建議使用虛擬環境（`python3 -m venv .venv`，`source .venv/bin/activate`，`python -m pip install rasterio numpy Pillow`）。若終端與 Finder 環境不同，請在啟用虛擬環境的終端執行 `python tools/import_photomap.py`，避免 Finder 使用不同 Python。
3. 雙擊 `tools/import_photomap_mac.command`，依序拖入原城市 manifest、RGB GeoTIFF、輸出父資料夾，輸入來源、署名、授權、拍攝日期（可空白）及像素數。預設 512 px，每原城市區塊切成 5×5 小區（500m 城市區塊對應 100m 航照區，即約 0.195m/輸出像素；不是資料原生解析度）。低解析度影像放大不會增加真實細節。
4. 輸出 `photomap/photomap.json`、`0_0.png` 等及 `LICENSE.txt`。既有城市不變；輸出已存在時拒絕覆寫。只要影像與城市部分重疊即可；無覆蓋透明，完全無覆蓋區不輸出。
5. 載入同一座**分區城市**，開設定 → 畫面與效能 → Photomap 航照 → 選擇航照，選整個 `photomap` 資料夾。會切到混合模式。或將整個資料夾置於 `cities/praha/photomap/`，選擇航照或混合後由同站按需取得。城市切換需重新選擇本機資料夾。原始模式不發出影像請求。
6. 地表材質按鈕依序循環原始、航照、混合。航照模式在有資料的地面道路使用影像；混合模式保留程序道路，其他陸地以 85% 航照混合原色。標線、人行道、橋隧、水面、建築及碰撞保持原模型。圖片內原有車輛、屋頂和陰影仍可能出現在地表。
7. 在 `ⓘ → Photomap 航照` 查看狀態、來源、授權與輸出像素間距。無資料、缺區、格式不符、PNG 透明處使用原始材質。Canvas 與 WebGL 2 均可繪製航照；Canvas 貼圖有每幀預算限制。設定會顯示目前位置的覆蓋狀態。重新讀取可重試缺圖。

CLI 範例（請更換路徑、真實資料來源和署名）：

```sh
python tools/import_photomap.py --manifest /path/praha/manifest.json --raster /path/ortho.tif --output /path/new/photomap --source '資料集名稱' --attribution '資料所要求署名' --license '實際授權及連結' --pixels 512
```

地理對位採現有 PBFScape 城市局部近似投影（x 東，z 北），GeoTIFF 轉成 EPSG:4326 的對齊像素網格，PNG 第一列北向；不支援跨換日線、任意影像格式或多影像拼接。近區最多 16 張圖片，512px RGBA 解碼本體約 16 MiB，另有 GPU 副本及幾何開銷，最多 300,000 航照頂點/幀，超限回退。尚未做 mipmap LOD、全球動態影像 API、永久影像快取或 Map Editor 流程整合。Protomaps 擴展仍照常，外圍沒有影像則用程序化材質。未附真實 Praha 航照。
