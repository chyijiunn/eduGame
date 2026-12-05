# PBFScape 0.88.5 — 選用 DTM（實驗）

此工具從已授權、具有 CRS 的單波段 GeoTIFF 地表高程（DTM，不是含建築的 DSM）重新取樣，建立**另一座城市**。原有城市不會變動。需 Python 3 及 rasterio、numpy。建議在 Python 虛擬環境內安裝；本工具不自動安裝，也不下載圖資。

1. 確認 GeoTIFF 完整涵蓋原城市，來源高度為公尺，確認垂直基準及授權；若官方資料並非 GeoTIFF，需先由適當 GIS 工具合法轉換。
2. 執行 `tools/import_dtm_mac.command`，拖入原 `manifest.json`、GeoTIFF、新城市父資料夾，輸入新 ID（例如 `praha-dtm`）、來源、署名、高程基準、已知偏移及間距。預設取樣 10 m；如超過 300,000 點自動增加間距。缺值拒絕匯出，不補造資料。
3. 將新 `praha-dtm/` 放入 `cities/`，將其 `catalog-entry.json` 合併至 `cities/catalog.json` 的 maps 陣列；原 Praha 保留。新城市使用獨立 ID 及版本，避免舊快取混用。若選用精細模型，需以新 manifest 重新配準，不能直接使用舊 visual.json。
4. 載入新城市確認高程、道路及地形碰撞。外圍擴展鎖定（避免混用不同高程基準），原 Praha 仍可正常使用 Protomaps。此為地形替換，不是橋面、建築碰撞或水深的直接測量。

CLI：`python3 tools/import_dtm.py --manifest /path/praha/manifest.json --raster /path/dtm.tif --output /path/new/praha-dtm --source '提供者資料集名稱' --attribution '授權所需署名' --datum '文件所列垂直基準' --spacing 10`。偏移選用 `--offset`（公尺）；工具不自動判定或轉換垂直基準。檔案可本機處理，公開發布前需確認各來源授權。
