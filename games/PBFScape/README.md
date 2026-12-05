# PBFScape v0.89.1｜航照合併匯入、Canvas 貼圖、水域補繪

## 更新方式
覆蓋網站程式，保留 `cities/`、自訂圖資、Rapier 本機函式庫與既有部署設定。城市 manifest 與 Photomap v1 schema 不變。ZIP 不附真實城市資料。

## v0.89.1 修正
- 主畫面「匯入航照 ZIP（可多選）」一次選取同城市的所有分包；逐包驗證後以單次 IndexedDB 交易保存。相同區塊優先保留既有資料、略過重複；不同解析度需確認替換，批次中的城市或解析度不一致則整批拒絕。單包仍限制 256 MiB，城市合併上限 768 MiB，實際受瀏覽器儲存限制。所有 ZIP 可再選取一次，不必清除原資料。
- Canvas 支援航照紋理（裁切、透視細分與仿射貼圖），每幀最多 3600 貼圖三角形；WebGL 2 維持原 GPU 貼圖路徑。小地圖青色網格為航照覆蓋區；設定顯示所在地的航照載入狀態及實際引擎。原始模式不貼圖。
- 航照模式僅對明確非建築專用、ground-relative GLB 的同一完整不透明圖磚內、近地面三角形進行視覺抑制；未知或高架模型不移除。混合模式保留道路。碰撞不變。
- 水域多邊形在地表／航照後繪製；每一河流中心線只補繪未被已知水域外框涵蓋的河段，保留島嶼內環，排除涵管、地下或覆蓋水道。僅視覺補繪，推估寬度不作為水深與浮力資料。若原始 OSM 沒有河流中心線或完整水域資料，或高程遮蔽水面，仍可能缺水。
- 未驗收真實 PRAHA 圖資及 GPU/Canvas 完整駕駛；詳見 TEST-REPORT-0891.md。

## 航照第一階段：自動批次
- 選城市及選區 → 搜尋並取得 → 核對來源、服務條款和授權 → 一次確認。每批 50 區、每批 HTTP 100 次上限，單一請求間隔至少 750 ms，每批休息 10 秒後自動繼續。單次工作最多 2500 區。這些預設不是服務允許的使用量；禁止批次時不得開始。
- 403、不可重試格式錯誤、儲存失敗停止；408、429、5xx、暫時性網路錯誤有限重試最多 3 次；429 遵守可讀取的 Retry-After，超過 60 秒時停止並提示稍後續傳。無法取得服務限制資訊時不推定獲准。無代理繞過 CORS。
- 每區完成後持久化；保留原本的工作 ID 算法及 IndexedDB 名稱。0.88.13 的工作只要城市、來源、參數完全一致即可續傳。已登錄的捷克及 Helsinki 來源會保存工作設定，重新開啟須再次確認授權後續傳；關閉分頁不會背景下載。
- 進度、區塊顏色、暫停及自動分包。完成後檢查對位並輸出；支援 File System Access 的瀏覽器可選擇資料夾一次寫出全部 ZIP，否則一次下載一包，成功觸發後自動選取下一包。既有容量預算不變。

## 航照第二階段與大型城市
- 依距離以原始像素（通常 512）、256、128 顯示；低解析原圖不放大。近區完整、遠區低解析，切換具遲滯，遠處降級時不重新取同一 PNG（保留常駐區的原始 Blob）。WebGL2 mipmap，GPU 航照紋理預算估算約 12/24/40 MiB，最多 16/24/32 區，依效能 profile 調整。
- 航照及詳細模型共用方向預測及載入優先原則，基礎 PBF 保留原來的物理有效窗口。細部模型近區 UV、中區顏色、遠區原始 OSM 建築；不隨視覺 LOD 移除碰撞。建築可見範圍使用既有空間索引。原有自動畫質與 FPS 診斷沿用，新增航照估計、LOD 及模型統計（`driveLab.rendering`）。
- `python3 tools/compress_visual.py /path/to/city/visual` 建立可選 `.glb.gz` 傳輸副檔，保留原始 GLB 與座標，支援解壓失敗回原檔。這不是 Meshopt 或 Draco；真正幾何壓縮仍待實作，無需重新轉換既有圖資。
- 既有 manifest `assets.base` / `assets.detail` / `assets.photomap` 可分別指定 HTTPS 外部目錄或相對路徑，例如 `{"assets":{"detail":"https://your-authorized-cdn.example/praha/visual/","photomap":"https://your-authorized-cdn.example/praha/photomap/"}}`。外部伺服器需提供 CORS 並確保有再散布權。未建立 R2 帳戶或搬遷資料。
- 本版未改 Rapier 物理公式，真實航照端點、實際瀏覽器 GPU、低階手機、Rapier 真實 WASM 仍須實測；參見 TEST-REPORT-089.md。

---

# PBFScape v0.88.13｜航照預設化與物理診斷

以完整 v0.88.12 為基礎。覆蓋原網站程式，**保留既有 `cities/`、自訂圖資、以及若已有的本機 `libs/rapier/`**；沒有 Rapier 本機資料夾不必先安裝，程式仍會嘗試 CDN。此版未包含 Rapier WASM 套件，開發環境無法取得 npm 套件。

## 航照快速流程

1. 開啟 `photomap_editor.html`。優先恢復上次選擇的城市；沒有記錄則優先 PRAHA，或唯一已知城市。預設選取 PBF 有效區塊；地圖點選或拖曳取消／恢復選區，按「移動地圖」平移。
2. 點「搜尋並取得航照」。先比對內建官方來源外框；不足時搜尋 OAM STAC。自動套用候選來源；來源外框不是實測覆蓋。查看署名、授權與服務條款，確認確實獲准後按「確認授權並取得」。未知授權與署名不得自動核准。只下載所選且缺少的航照區塊；預設原始請求 25 cm，輸出 100 m（500 m 城市區塊的五分之一）、512 px。
3. 每批到達上限時自動休息後接續；中斷顯示原因並保留成功快取。不自動反覆重試服務拒絕。若 CORS 不允許，使用進階設定的單張 WCS 下載及合法 GeoTIFF 匯入工具，無代理。檢查對位後按「檢查對位並輸出 ZIP」；大型結果依分包選擇輸出。
4. 回駕駛頁設定 → 圖資 → 航照圖層 → 匯入航照 ZIP。內建城市圖資自動偵測與本機增量匯入維持 v0.88.12 行為。

原有手動 GeoTIFF、WCS/WMS/XYZ、來源、解析度、分區、授權、對位、工作快取控制都保留於進階設定。城市及部分顯示／解析度偏好本機保存；不保存授權核准。

## Rapier

四輪仍採原有物理公式，優先本機 `libs/rapier/rapier.mjs`，失敗再嘗試 jsDelivr 0.19.3。左上角顯示四輪相容模式警示；設定的 i → 物理引擎診斷顯示當前狀態、載入階段、來源、錯誤與成功步進次數。停車時可重試。Console 可輸入 `driveLab.physics`。

若 CDN 不可用，網站管理者可在有網路及 npm 的 Mac 終端機內執行 `sh tools/install_rapier.sh`（固定版本、保留授權、已有資料夾不覆寫），再把生成的 `libs/rapier/` 放入網站。這是可選的本機備援，不是一般遊玩者的必要安裝步驟。此版沒有完成真實 WASM 運作及懸吊回歸驗收。

詳細限制見 `TEST-REPORT-08813.md`。以下保留歷史版本文件。

---

# PBFScape v0.88.12

**PBFScape: Interactive 3D Map & Building Generator from PBF & Photomap**

PBFScape 專注於自動化三維城市建模。以 OpenStreetMap 的 PBF（Protocolbuffer Binary Format）及其他原始圖資建立道路、地形與建築；透過 OSM2World 本機轉換、GLB 分區及 WebGL 2 在瀏覽器中漫遊、互動與模擬。Photomap 現支援選用本機已授權正射影像、OBJ/MTL/UV 照片材質及 DTM，全球航照 API 仍待實作；幾何與物理並非測量級。

原 SIM DRIVE / GEO FIELD。這次重心轉為圖資處理、城市探索及科學交通模型。部署路徑、城市資料 schema、LocalStorage / IndexedDB 名稱均保持相容；**不必改名舊網站資料夾**。

## v0.88.12 航照整合

- Photomap Editor：依城市 manifest 的 `activeTiles`（未設定則 `tiles`）建立選區，或手動取消／拖選區塊；以 ČÚZK、Helsinki 與 OpenAerialMap STAC 候選來源搜尋，保留自訂 WCS/WMS/XYZ 與 GeoTIFF。
- 航照依授權取得，每批 50 個航照區、100 次 HTTP 請求上限，可取消、續傳及分包輸出；已完整覆蓋區可跳過。
- 主畫面：圖資 → 精細模型下方「航照圖層」→ 匯入航照 ZIP，IndexedDB 城市分開保存，增量合併／清除。選擇城市時自動讀取內建 `photomap/` 與本機資料；原始模式不渲染航照。
- 多包正式部署：使用 `python3 tools/merge_photomaps.py /path/cities/praha/photomap part1.zip part2.zip`，或 `tools/merge_photomaps_mac.command`；勿把多個 ZIP 的 photomap.json 直接覆蓋。
- 城市 manifest 可選用 `assets: {base: "./tiles/", detail: "https://cdn.example.org/city/visual/", photomap: "./photomap/"}`（example.org 僅示意）；設定 CORS 與合法公開讀取。無欄位維持舊版路徑。
- 真實端點、GPU 與瀏覽器尚待驗收；詳見 TEST-REPORT-08812.md。

## v0.88.10 三個製圖工作區
- 駕駛頁設定最上方三個並排入口：Map Editor、OSM2World、Photomap。各自獨立頁面，左側主預覽、右側 300px 三欄方形圖磚，右上角小型 ⓘ，手機版上方預覽、下方操作。
- Map Editor 保留原始圖資、PMTiles、Overpass、高程、範圍拖曳、城市分區及 ZIP/JSON 輸出；說明改分類展開。OSM2World Editor 保留 OBJ/MTL 預覽與本機工具流程。
- Photomap Editor（`photomap_editor.html`）接受既有城市 manifest、城市 ZIP／JSON 或資料夾、網站分區城市／IndexedDB 城市；可預覽本機 GeoTIFF，疊合實際道路與建築（最多 24 個城市分區），切割並輸出相容 `photomap/` ZIP。原城市及駕駛物理不變。
- 提供使用者自行指定且確認授權的 WCS GetCoverage URL、WMS 1.1.1 EPSG:4326 PNG，以及標準 Web Mercator XYZ 相容 WMTS 模板。並非全球來源自動搜尋或不限矩陣的 WMTS 客戶端；無代理，受 CORS、服務規則與授權限制。不保存影像、不預設第三方商業 API。
- 瀏覽器 GeoTIFF 支援北向 8-bit RGB/RGBA、EPSG:4326/3857/WGS84 UTM、無壓縮或 Deflate；64 MiB、16.8M 像素上限。輸出最多 128 有效區／32M 像素／128 MiB PNG，超限或其他 CRS/格式請使用 QGIS 或原 Mac/Rasterio 工具。保留來源、署名、授權與修改說明，並需人工核對對位。
- 操作詳見 `tools/PHOTOMAP-EDITOR-GUIDE.md`；本版無附真實航照或城市資料，未驗收真實第三方服務、Safari、GPU 航照渲染。0.89 LOD 優化尚未開始。

## v0.88.8 循環圖磚
- 城市下拉直接載入，英文名稱大寫 22px，正常載入不再顯示重複城市名稱；載入／錯誤狀態保留。載入失敗保留原場景，選單清空以便重試；詳細訊息仍在 i。
- 建築風格、城市細節、渲染引擎、效能、畫質各一顆循環鈕。效能自動合併依裝置預設與 FPS 動態畫質，低／中／高固定預設不再動態調整，解析度倍率仍可獨立設定；這不是新增 LOD 或效能最佳化。
- 六種車種一顆循環鈕；前／後／四驅採俯視亮輪圖示，不適用的交通方式停用驅動切換；重置同行。六色圓點即時套用；車燈移到交通工具。
- 視角循環與重設同行、圖資檢驗與物理資訊同行。晴／雨／自動及無霧／有霧／隨機三態，日夜循環同列；音效開關維持獨立。自動天氣／隨機霧氣每 60 秒模擬時間抽選（30% 機率），非即時天氣；競速期間固定抽選結果，手動切換取消競速。雨天保留原本雨霧視覺。
- AI 車流 0／低／中／高（0／4／12／24 輛目標），計時賽與 AI 競速同列，再按目前競速鈕取消並回自由駕駛。不另設自由駕駛按鈕。

## v0.88.7 介面與視角
- 追尾／俯視模式：滑鼠左鍵拖曳、單指拖曳繞車輛旋轉，上下改變俯仰；滾輪／雙指開合縮放。雙擊畫面或設定→觀察工具→重設視角恢復既有模式；切換視角同樣復位。車內及引擎蓋模式停用環繞；沒有自由平移。搖桿、小地圖與設定不觸發環繞。鏡頭為近似觀察功能，沒有新增場景遮擋／碰撞求解。
- 右欄 300px（窄螢幕 280px 或更窄），三欄正方形圖磚，輸入框及選單依欄寬配置。城市下拉即選即載，正常載入後隱藏重複狀態；精細模型、UV、碰撞、Protomaps 金鑰與 GPS 下載操作統一圖磚。
- 右上 ⓘ 原位，11 個分類說明與詳細即時診斷。必要操作／錯誤提示仍保留在各區，來源署名保留。
- Protomaps Hosted API 是動態向量地圖，Photomap 航照 API 尚未實作。原有本機 UV、城市資料、外部碰撞格式及物理保持不變。本版不含 0.89 LOD 優化。

## 安裝
解壓縮 0.88.12.zip，將內容覆蓋到原網站 `games/PBFScape/` 資料夾。保留現有 `cities/` 及自行安裝的 `libs/rapier/`。本包不含城市資料、舊版單檔 HTML、合成測試城、測試場程式或測試圖片。舊站已經存在的過時檔不會因覆蓋而消失，可刪除舊版 `sim_drive_v*.html` 與 `maps/stream_demo/`。不要刪除自己建立的城市或材質。只需用 `index.html`，不需要單檔測試頁。

啟動時先從城市目錄選 ID `praha`，也支援查找 `cities/praha/manifest.json`；無 Praha 則提示匯入／搜尋，不會轉入合成測試場。選其他城市、匯入、Overpass、動態圖資及原有城市 ZIP、GLB 格式不變。網站必須使用 HTTP(S)，file:// 需要手動匯入；舊版 localStorage 的 sedan 遷移至 SUV，不清除其他設定。

## 右側介面
- 地圖製作工具、3D 模型實驗在最上方。城市圖資、畫面與效能、交通工具、觀察工具、日夜天氣音效、交通與競速依序排列。i 展開說明，最上方顯示版本。
- eduGame 深藍無框線圖磚；選取青藍。各尺寸均採 3 欄，窄螢幕縮小圖磚。文字／座標／API Key 仍保留原生輸入，城市下拉選單整列大字顯示。滑桿維持適合觸控的高度。點外關閉。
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
- Photomap 0.88.9 支援本機及同站分區正射影像；全球 API 待確認實際供應者與其航照下載、快取、衍生材質、公開再發布權利後才串接。

## 0.88.6
詳見 tools/V0886-GUIDE.md。UV 逐面備援與材質比較；舊 GLB 相容。外部牆面與橋墩僅 Rapier 獨立附加，橋面不取代現有路網；未完成真實城市驗收及 Photomap API。

## v0.88.9 Photomap
選用合法 RGB/RGBA GeoTIFF 航照，工具 `tools/import_photomap_mac.command` 對位、分區，輸出獨立 `photomap/`。設定 → 畫面與效能 → 地表材質（原始／航照／混合）；同區下「Photomap 航照」可選擇本機資料夾或重新讀取。亦可部署至 `cities/<id>/photomap/`。原始模式不請求航照；缺圖、錯誤及 Canvas 保留原始材質。每區最高 512px，近區最多 16 張常駐；非完整 LOD。未附真實影像，未串接全球 API。詳見 `tools/PHOTOMAP-GUIDE.md` 與 `TEST-REPORT-0889.md`。
