# v0.89.4｜高密度分區自動接合

動態串流與單次匯入資料量上限分離：串流 24,000 way / 160,000 道路座標，單次匯入維持 15,000 / 100,000。超限時保留現有場景，跳過該工作窗並自動試其他含車輛的連續矩形；臨界邊界優先前方通行。仍需有效地形與碰撞，不任意刪除道路或牆。未實測實際遠端與行車；若單一區塊本身超限，仍可能無法接合。

# v0.89.3 邊界診斷

先在「動態地圖擴展」確認自動擴展及合法來源可用。行駛接近現有地圖邊界時，新版優先接合前方已取得區塊，不需等整個 3×3 矩形下載完成。若出現安全邊界訊息，依提示檢查來源、等待地形或重試；無授權圖資時可單次確認後下載，不會對公共 Overpass 發出背景請求。官方 DTM 不可混用未知垂直基準。競速時鎖定。

# v0.84.3 動態圖資使用方式

## 已有的 Praha
原有 `cities/praha` 及 `cities/catalog.json` 不需要修改，照常載入。原本已製作的全部分區可依位置載入；超出其全部覆蓋範圍仍需要新的圖資。新版不會向公共 Overpass 自動連續查詢。

## 以已有較大城市 ZIP 製作動態版本
可用 BBBike 或 Geofabrik 取得原始資料，再用既有 Map Editor / PBF 工具做城市 ZIP（建議附上高程）。本工具不需要重新下載已擁有的原始資料。例：完整城市 10×10 區，起始 2×2 區，其餘 96 區按需下載。各方向奇偶性需與原始區塊數相同（例如 9→3，10→2）。

在解壓的 PBFScape 根目錄執行（Python 3.11+）：

```sh
python3 tools/make_stream_archive.py "$HOME/Downloads/praha_tiles.zip" --output "$HOME/Downloads/praha_dynamic" --cols 2 --rows 2
```

也可雙擊 `tools/make_stream_archive_mac.command` 按提示操作。輸出的 `praha-stream_tiles.zip` 解壓後將 `praha-stream/` 放入 `cities/`，將 `catalog-entry.json` 內容追加到 `cities/catalog.json` 的 maps 陣列。新 ID 預設為原 ID 加 `-stream`，不覆蓋 Praha。發布新增城市及 catalog。載入該城市後，`expansion.json` 自動配對；行車時自動下載外圍區。請留意 GitHub Pages 的網站大小、單檔及流量限制。若託管服務不支援 HTTP 206 Range，使用 `--format json` 重新生成（每區靜態 JSON），不需 PMTiles Range。兩種格式都有限定覆蓋範圍；不會憑空取得更遠地圖。

## 來源設定（進階）
`cities/stream-sources.json`（使用者自行新增，不隨更新覆蓋）可配置既有城市、GPS 升級的分區及本機 ZIP 的授權遠端來源。每項須與 manifest 的 id/version/origin/size/cols/rows 完全對應。對於 GPS 原始城市，自動提升為 500m seed-v084 格網；設定精確的來源格網需核對提升後的 manifest。城市目錄內 `expansion.json` 的相對 URL 以該城市目錄為基準。`type: sd-pmtiles` 為專用 JSON 載荷（PMTiles v3 unknown tile type，以 z18 地理中心定位；不是可供 MapLibre 顯示的普通 MVT）。`type: json` 或省略 type 為現有 JSON 區塊 URL 範本。`type: mvt-pmtiles` 且 `allowApproximate: true` 才允許一般 Protomaps 相容圖磚作為近似擴展來源；可能與原始 OSM 重疊或不連續，不建議用於正式物理場景。`revision` 建議使用不可變版本，避免快取混用。`authorized: true` 代表管理者確認服務及資料授權，不是程式授予權限。

專用圖磚保留原始 OSM 道路 ID、geometry、標籤、分段與高程，並使用原始地形格網裁切。初始城市、外圍圖資由同份資料生成，以減少接縫問題。普通 ZIP 匯入只保存起始資料，不會自動將 ZIP 中的 PMTiles 上傳或作為遠端服務；要背景下載，仍需網站託管或配置授權網址。

## 限制
目前實作仍以單一遠端區塊下載、1 秒預製區塊冷卻、1000 區工作階段上限，與原本公共 API 手動下載 15 秒/24 次上限分離。超出圖資、失敗或未配置來源時保留安全邊界；可在右側重試。真正跨區圖資、公共託管服務、Safari、真實 Rapier WASM 與長距離效能須 v0.84.4 實測。高架、地下道及建築通道尚未支援。無需改動原有 80 MB Map Editor 匯入限制，本版不處理此項。

PMTiles 規格： https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md 。使用 OSM 遵守 ODbL 1.0 及相關署名、散布義務，另依高程資料來源授權。任何遠端服務都需確認允許 Range、CORS 及遊戲背景請求。不要將公共下載網址當作長期遊戲後端。
