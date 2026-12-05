# PBFScape v0.88.10 測試紀錄

## 驗證環境
Chromium headless、Python Rasterio/Pillow/pyproj、Node 語法檢查。環境阻擋直接 HTTP 頁面導覽，因此將正式 HTML、JS、CSS 內嵌至 Chromium 進行實際 DOM/Canvas 操作測試；網路請求用合成回應。非正式 GitHub Pages、真實航照 API 或實體 Safari 驗收。

## 通過項目
- 駕駛設定頁有三個圖資工具入口；四頁載入無 pageerror，1366×768 與 390×844 無橫向溢出。
- Map Editor 的來源頁籤、右上 ⓘ、合成 OSM JSON 匯入、核對、建立分區及下載城市 ZIP；ZIP CRC 通過，該 ZIP 再由 Photomap Editor 成功讀取。
- OSM2World 合成 OBJ 模型預覽（Canvas 備援）、模型統計、說明開關。
- 本機合成 EPSG:4326 RGB GeoTIFF：無壓縮與 Deflate tiled/Predictor 2 均成功匯入；已知 80% 覆蓋率正確。WGS84 UTM Praha 中心座標對比 pyproj 誤差小於 1cm（單一檢核點，非全域測量精度）。
- 64px 航照區實際匯出 20 個有效 PNG；北向紅、南向藍、缺圖區未輸出；ZIP CRC 及城市 ID 符合預期。換影像後取消授權及對位確認。
- 模擬 WCS GeoTIFF、WMS PNG（GetMap、EPSG:4326、城市範圍）、WMTS XYZ 相容圖磚拼接；HTTP 403 正確拒絕輸出。輸出需填來源/署名/授權、手動確認對位及使用權。
- 回歸測試發現共用 CSS 的 :empty 規則誤隱藏來源輸入框；已改限定 small 元素並重測。

## 尚未驗收
- 真實 Praha／其他城市的正射航照及服務端 CORS、服務條款、實際對位精度。
- WebGL2 航照材質與原物理的實車渲染（本版未改原渲染模組）。
- 實體 iOS/Safari 檔案選擇器與下載、接近預算上限的大型影像、任意 WMTS 矩陣與各 CRS。
- 未實作全球航照來源自動搜尋、自動 LOD、GPU/影像串流最佳化。

所有合成測試圖資皆僅供測試，不列入正式 ZIP。
