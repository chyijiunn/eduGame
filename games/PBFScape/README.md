# PBFScape v0.88.7

**PBFScape: Interactive 3D Map & Building Generator from PBF & Photomap**

PBFScape 專注於自動化三維城市建模。以 OpenStreetMap 的 PBF（Protocolbuffer Binary Format）及其他原始圖資建立道路、地形與建築；透過 OSM2World 本機轉換、GLB 分區及 WebGL 2 在瀏覽器中漫遊、互動與模擬。Photomap API 高解析度航照整合為後續目標，目前支援選用已授權的 OBJ/MTL/UV 照片材質及 DTM；幾何與物理並非測量級。

原 SIM DRIVE / GEO FIELD。這次重心轉為圖資處理、城市探索及科學交通模型。部署路徑、城市資料 schema、LocalStorage / IndexedDB 名稱均保持相容；**不必改名舊網站資料夾**。

## v0.88.7 介面與視角
- 追尾／俯視模式：滑鼠左鍵拖曳、單指拖曳繞車輛旋轉，上下改變俯仰；滾輪／雙指開合縮放。雙擊畫面或設定→觀察工具→重設視角恢復既有模式；切換視角同樣復位。車內及引擎蓋模式停用環繞；沒有自由平移。搖桿、小地圖與設定不觸發環繞。鏡頭為近似觀察功能，沒有新增場景遮擋／碰撞求解。
- 右欄 300px（窄螢幕 280px 或更窄），三欄正方形圖磚，輸入框及選單依欄寬配置。預載城市選擇＋載入圖磚，單行狀態；精細模型、UV、碰撞、Protomaps 金鑰與 GPS 下載操作統一圖磚。
- 右上 ⓘ 原位，11 個分類說明與詳細即時診斷。必要操作／錯誤提示仍保留在各區，來源署名保留。
- Protomaps Hosted API 是動態向量地圖，Photomap 航照 API 尚未實作。原有本機 UV、城市資料、外部碰撞格式及物理保持不變。本版不含 0.89 LOD 優化。

## 安裝
解壓縮 0.88.7.zip，將內容覆蓋到原網站 sim-drive 資料夾。保留現有 `cities/` 及自行安裝的 `libs/rapier/`。本包不含城市資料、舊版單檔 HTML、合成測試城、測試場程式或測試圖片。舊站已經存在的過時檔不會因覆蓋而消失，可刪除舊版 `sim_drive_v*.html` 與 `maps/stream_demo/`。不要刪除自己建立的城市或材質。只需用 `index.html`，不需要單檔測試頁。

啟動時先從城市目錄選 ID `praha`，也支援查找 `cities/praha/manifest.json`；無 Praha 則提示匯入／搜尋，不會轉入合成測試場。選其他城市、匯入、Overpass、動態圖資及原有城市 ZIP、GLB 格式不變。網站必須使用 HTTP(S)，file:// 需要手動匯入；舊版 localStorage 的 sedan 遷移至 SUV，不清除其他設定。

## 右側介面
- 地圖製作工具、3D 模型實驗在最上方。城市圖資、畫面與效能、交通工具、觀察工具、日夜天氣音效、交通與競速依序排列。i 展開說明，最上方顯示版本。
- eduGame 深藍無框線圖磚；選取青藍。桌面及足夠寬度採 3 欄，380px 以下或窄橫向採 2 欄。文字／座標／API Key 仍保留原生輸入，預載城市與載入同列。滑桿維持適合觸控的高度。點外關閉。
- 刪除場景測試場入口、場景生成及專用渲染／物理分支；移除獨立物理引擎 UI，Rapier 背景自動嘗試，失敗採自訂模型。保留車輛復位按鈕及原地切換。遊戲化控制在最後。
- 主畫面不顯示版本及左下重複來源訊息。圖資授權不能完全省略，將必要 OSM、Protomaps 及高程來源簡短放在小地圖旁，i 提供完整來源及授權。

## 六種交通方式（通用近似模型，非特定實車）
| 交通方式 | 預設質量 | 動力 |
|---|---:|---:|
| 跑車 | 1180 kg | 420 Nm |
| 休旅車 | 1950 kg | 340 Nm |
| 小型卡車 | 3200 kg | 490 Nm |
| 重機（含騎士） | 260 kg | 105 Nm |
| 腳踏車（人車） | 85 kg | 150 W |
| 行人 | 70 kg | 85 W（有效機械功率） |

機動車維持原本固定 120 Hz 車輛模型，各車使用不同質量、扭力、懸吊、阻尼、重心及抓地範圍。重機與人力交通使用相容模型而非 Rapier；重機原有黑色矩形投影移除。自行車使用踩踏功率、滾阻、坡度、空氣阻力、抓地與自動平衡；踩踏速度上限不是下坡硬限速。行人使用有效步行功率、步速、質量與抓地、坡度近似；有簡化步態視覺，不是肌肉骨骼模型。腳踏車與行人不顯示引擎 RPM、檔位、扭力或汽車懸吊；其賽事按鈕停用。人力模式仍沿用簡化建物、橋墩及交通接觸，沒有人體傷害、摔車或完整三維剛體物理。

鍵盤 W/↑ 前進、A/D 或 ←/→ 轉向、S/↓ 煞車（自行車不倒車；行人可後退）、Space 煞停、C 視角、R 回到當前城市起點、P 物理資訊。手機以搖桿操作。各模式參數獨立保存，可重置本模式；換模式保留位置、方向及地面層級，速度歸零。

## 模型與材質
- 舊版 `visual` 及城市 GLB 繼續可用，不要求重新轉換。模型疊加及替換均仍屬視覺功能，不會取代物理碰撞。
- 共用建築色彩：圖資原色（來源標籤優先）、區域風格（依地理區域推估色盤與窗戶間距）、中性。無新增大型材質資產；不是逐棟攝影測量。
- 可選用 `tools/partition_city_model_mac.command` 重新從原 OBJ 的 MTL / map_Kd / UV 取得每三角面中心材質顏色（需 Pillow）。此為低容量材質色彩烘焙，不保存 UV 或照片貼圖，GLB 格式與舊版相同。預設關閉，不必重轉。支援普通相對貼圖路徑，不支援所有 MTL 選項。貼圖解析度、快取有上限。詳見 tools/OSM2WORLD-GUIDE.md。
- 0.88.5 選用 OBJ/MTL UV 貼圖：共用 JPEG 輸出最高 512 px、每檔最多 30,000 三角面；GPU 載入，Canvas 使用取樣色彩。已知 CRS、軸向和垂直基準的外部 OBJ 可透過 pyproj 配準。GeoTIFF DTM 可複製出新城市，沿用原有道路及碰撞地形；外圍擴展鎖定，避免高程基準混用。官方橋梁／建物獨立碰撞、任意 GLB、貼圖 atlas、Photomap API 尚未完成。官方原始資料及材質須核對授權後才可公開部署。Map Editor 最終流程統整保留至 v0.95。

## 授權與服務
OpenStreetMap © OpenStreetMap contributors / ODbL 1.0 (https://www.openstreetmap.org/copyright)。依 OSMF 歸屬指引保留可見署名；公開分發衍生資料庫須確認 ODbL 共享義務。Protomaps Hosted API 自備金鑰、按需下載，遵守服務條款及既有請求限額。高程依 Mapzen/Tilezen AWS 資料來源條款（LICENSES/TERRAIN.md）；本機外部資料需另保存來源及授權。沒有附官方布拉格模型或第三方照片素材。

## 已知限制
測試以 Chromium 內嵌模組及合成圖資／fetch 替身完成，並非正式 HTTP 網站實測；本環境禁止 Chromium 導覽外部或 file URL，GPU / Rapier WASM、Safari、實體手機效能及真實 Praha 均待驗證。原先查理大橋、東門陸橋問題尚未被本版解決。歷史測試見 TEST-REPORT.md，本版整合測試見 TEST-REPORT-0886.md。

## 0.88.5 操作入口
- 一般教學主線：原 `convert_pbf_mac.command` / Map Editor → OSM2World → `partition_city_model_mac.command`（原色或選用 UV）→ 載入 visual。無需官方資料。
- 官方已知 CRS 的 OBJ：見 `tools/OSM2WORLD-GUIDE.md` 的 0.88.5 節。
- 官方 DTM：`tools/import_dtm_mac.command`，見 `tools/DTM-GUIDE.md`。原城市不改動。
- Photomap 僅為產品方向。待確認實際 API 供應者與其航照下載、快取、衍生材質、公開再發布權利後，才進行串接。

## 0.88.6
詳見 tools/V0886-GUIDE.md。UV 逐面備援與材質比較；舊 GLB 相容。外部牆面與橋墩僅 Rapier 獨立附加，橋面不取代現有路網；未完成真實城市驗收及 Photomap API。
