> v0.92：BBBike 已擷取的較小 `.osm.pbf` / `.pbf` 可直接在 Map Editor 網頁匯入，不需安裝 Osmium。全國或較大區域仍建議依下列離線方式擷取。網頁原始、解壓與 JSON 估算各 80 MB，並有 60 萬物件限制。

# PBFScape v0.84.1 大型地圖離線製作（Mac）

1. 從 Geofabrik 網站下載原始 `.osm.pbf`，**不需要解壓**：
   - 台灣：https://download.geofabrik.de/asia/taiwan.html
   - 捷克：https://download.geofabrik.de/europe/czech-republic.html
   - 其他國家：https://download.geofabrik.de/
2. 若 Mac 已有 Homebrew，在終端機執行一次 `brew install python osmium-tool node`。若無 Homebrew，請先參考 https://brew.sh/ 安裝；本工具不會自動安裝或要求管理員權限。
3. 在本次解壓的 `tools/` 雙擊 `convert_pbf_mac.command`。若 Finder 不允許直接開啟，可在終端機輸入 `bash `（末尾空格），把該 `.command` 檔拖到終端機再按 Enter。
4. 將 PBF 檔拖到終端機，依提示輸入地圖中心、資料夾 ID、名稱及格數。建議 500 m、10 × 10 格（5 × 5 km）；較密集城市先用 4 × 4 格。若有同範圍高程 JSON，可拖入或直接 Enter 略過；選擇 y 確認。
5. 結果在 Downloads 下的新資料夾；將其中 `ID_tiles.zip` 匯入遊戲。若沒有 ZIP（超出瀏覽器直接匯入上限），將其中 ID 城市資料夾複製到 `cities/`，將 `catalog-entry.json` 內容合併至 `cities/catalog.json` 的 maps 陣列。不要覆蓋其他城市。`conversion-report.json` 顯示資料量、缺幾何與來源資訊。

## 高程（選用）
離線 PBF 不含完整地表高程。可先於 Map Editor 輸入完全相同的中心及範圍，按下載全球高程，再匯出高程 JSON。之後在 Mac 工具中拖入高程檔，或用命令列 `--elevation` 將它一起打包。未提供即使用平面；不會自行生成假高程。

命令列範例（在解壓後的資料夾執行；自行替換來源與輸出位置）：

```sh
python3 tools/pbf_convert.py ~/Downloads/taiwan-latest.osm.pbf --id tainan_large --name 台南 --lat 22.9927 --lon 120.2045 --size 500 --cols 10 --rows 10 --output ~/Downloads/tainan_simdrive --source-url https://download.geofabrik.de/asia/taiwan.html
```

加入 `--elevation ~/Downloads/tainan_elevation.json` 即使用相同原點與涵蓋範圍的高程。`--keep-json` 保留轉換後的原始 JSON（若小於 Map Editor 80 MB 上限，可在地圖工具另外匯入）。已有擷取的 `.osm` / `.xml` 可使用 `--xml`，不需 Osmium，但使用者負責原始資料是否完整；仍需 Node.js。

## 注意
- 只處理使用者指定區域，不把全國 PBF 載入瀏覽器。Osmium smart 策略需多次掃描來源、保留完整道路及指定關聯；仍需足夠記憶體及暫存磁碟，先從小區域驗證。250 m 擷取緩衝不能保證捕捉所有跨邊界且無節點落在框內的長線。區域是否被國家 extract 完整涵蓋未自動驗證。
- 保留道路節點 ID、標籤、相關建築／水域／限制關聯，沿用既有分區格式。多層道路及建築通道仍待後續版本。
- 最大 50 × 50 格；XML 650 MB、轉換 JSON 350 MB、Node heap 3 GB。這些是防護上限，不是已驗證可達的實際規模。ZIP 直接匯入限制 160 MB / 單一 JSON 30 MB，超過時不產生 ZIP；可部署靜態分區，個別區塊仍受遊戲讀取限制，必要時縮小格長／範圍。
- 不會自動下載國家圖資、不會上傳 GitHub、不修改既有城市或原始檔。資料 © OpenStreetMap contributors，ODbL 1.0；原始與衍生資料庫公開須依授權。高程來源另計。
- 真實 Geofabrik PBF 與 macOS 安裝尚未在開發環境實測。Osmium 文件：https://docs.osmcode.org/osmium/latest/osmium-extract.html 。
