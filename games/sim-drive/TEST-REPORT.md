# v0.88.3 本次驗收

- 所有新增/變更 JS 與單檔生成工具語法檢查。與 v0.88.2 ZIP 比對確認 Map Editor、物理 core/vehicle/Rapier、Protomaps/stream/expansion、OBJ 分區工具位元組未變。
- Chromium headless（WebGL 被環境禁用，正式 file:///HTTP 導航受環境限制，使用單檔 set_content）：自動 Canvas 備援、手動切換 Canvas、手機倍率 900×620 視窗變成 585×403、固定步長 DT=1/120。390×844、844×390、768×1024、1366×768 UI 無水平溢出，無 pageerror。
- Chromium WebGL 介面替身：程序化測試場 620 三角面、橋隧測試場 1302、建築測試場 822、水域測試場 4407，GL 指令流程正常（非 GPU 實際圖像）。原有分區示範城 890 面，使用 v0.88.2 分區器生成的真實 GLB 位元組及檔案選取 API 匯入 1 三角面，靜態 GPU 緩衝接口正確上傳，累計 891 面，全部 buffer 值有限，draw count 合法。模擬 context lost 後回到 Canvas。固定步長 120 次油門測試車從 z=-90 到 -87.17 m、速度 5.73 m/s。這不是完整物理回歸。
- Mesa llvmpipe OpenGL ES 3.2 軟體渲染：實際編譯/連結本版 GLSL ES 300 頂點及片段著色器，成功。兩個重疊三角形以前後相反順序繪製，中心像素均為前景紅色 [255,0,0,255]，GL error=0。此為獨立原生 GL 測試，不代表瀏覽器 WebGL 2 或 GPU 硬體 FPS 驗收。
- 未驗證實際 Praha 大型 GLB、真正瀏覽器 WebGL 2、Safari/iOS/Android、GPU 硬體效能、地形/橋隧實景遮蔽、各種複雜多邊形及完整 Rapier WASM。自動細節調整閾值屬初始預算，非實測 FPS 保證。未重測既有 Rapier 碰撞生命週期問題或正式 Protomaps 網路。

---

# v0.88.2 本次驗收

- Python 所有 tools/*.py 語法檢查通過；新增 JS 語法檢查通過。
- 合成 OBJ：6 頂點、正負索引、MTL Kd、標頭原點與北向，自動分成 2 個 GLB。解析位置、顏色及三角形數符合輸入。
- Chromium（以頁面內注入真實測試 GLB 位元組及城市 JSON 的 fetch 替身）：載入既有分區測試城、啟用近區模型、取得 1 個視覺分區並繪製 1 三角面，無 pageerror；正式 HTTP 導航被執行環境封鎖，不宣稱 HTTP 或 WebGL 驗收。
- gzip、含空格原始／輸出路徑、刻意拆分參數的啟動器替身、modern CLI 自動判斷、Heap/LOD 參數、OBJ 非空面：測試通過。
- 未驗證：真正 OSM2World 啟動、osmium 分批轉換、真實 Praha 1.47 GB OBJ、最新 OBJ 群組命名、配準精度、實際 Safari、正式 HTTP、完整物理回歸、WebGL 混合渲染。近區建物替換屬實驗，近似輪廓配對可能錯誤。

---

# v0.88 測試報告

Chromium headless：合成水域，2.5 m 水深、河岸漸變、橋上不涉水、正阻力/浮力、驅動衰減、柱體接觸高度隔離、有限 Rapier 網格、實際固定步長涉水減速（初速 8 m/s，3 s 後 0.100 m/s）、完整跨河（z=-90 至 +75 m，最高車身中心 5.53 m）及渲染無頁面錯誤。橋隧、AI 110 秒立體循環、建物通道、分區與 Protomaps 合成二進位替身回歸通過（最後小幅水域網格快取調整前；水域測試於調整後重跑通過）。未驗證真實 Praha、東門陸橋、Safari、真正 Rapier WASM 及長距離水域效能。v0.87 已知 Rapier 分區碰撞體生命週期未通過，本版未修復或重測該項。

## 舊版紀錄
# v0.87 測試紀錄

實際 Chromium / Playwright 單檔版及模組內嵌測試；未使用真實 Praha/台南、正式 Hosted API 或 Rapier WASM。

- test_traffic_v087.py：分層圖、平面交叉隔離、明示 node ID、私人與行人道路排除、反向單行；AI 110 秒循環，10 次路段切換，橋面 +5.5 m、地下 -5.5 m，無卡住；不同層不碰撞，同層接觸；多 AI 有限狀態及渲染。通過。最初測試車距玩家超過 220 m 被正常移除，調整測試玩家位置；接觸測試改為接近車身端部，並非深度穿透測試。
- test_browser.py：固定步長交通、號誌、競速 AI 完賽、檢查點、重置、碰撞動量、OSM 篩選、五種視窗、無 JS 錯誤。通過。
- test_buildings_v086_v087.py：城門、架空建物、騎樓、中庭、碰撞幾何回歸。通過。
- test_vertical_v086_v087.py：橋隧、跨河、跨窗高度、車輛實際行駛與網格回歸。通過。
- test_stream_v087.py：9/25 區、去重、實際跨窗、記憶體卸載、邊界、城市 ZIP。通過。
- test_protomaps_v086_v087.py：真實二進位 MVT 格式替身、自動請求、清除金鑰、UI。通過。
- test_rapier_ai_v087.py：獨立高度更新替身測試。非真實 WASM。
- test_rapier_adapter_v087.py：舊碰撞體分區生命週期組合斷言失敗；同一測試改用原 v0.86 也失敗，尚未定位原因。額外帶 streaming 狀態的 AI body lifecycle 替身斷言也失敗；不宣稱 Rapier 分區或 AI 剛體全面驗收。此版主要驗證相容模式；實際 Safari、長時間效能及真實城市仍待測。

## 歷史測試紀錄

# v0.86 測試紀錄

本次在 Chromium / Playwright 中測試單檔版，測試場與道路資料為合成；Protomaps 使用 MVT 二進位替身服務。未測 Safari、真實 Rapier WASM 或真實 Praha/台南圖資。

- `test_buildings_v086.py`：城門拱口、兩側保留碰撞、車輛穿越城門及架空建物（到 z=45.0134 m）、原輪廓扣除架空分部、屋頂/碰撞網格有限且索引有效、標記騎樓開放側、中庭、普通建物不任意挖孔。通過。初次騎樓案例將指定開放側放在遠離外牆的一側而失敗，修正測試圖資使指定開放側與外牆相符後通過。
- `test_vertical_v086.py`：橋隧、跨河、地形切口、不同高度獨立、跨窗高程及 Rapier 網格生成通過。
- `test_junction_v086.py`：匝道口護欄、對側保留、橋面接合網格通過。
- `test_bridge_connections_v086.py`：橋段推估與分區延續通過。
- `test_swap_bike_v086.py`：重機雙輪、煞車、原地換車通過。
- `test_protomaps_v086.py`：MVT 替身背景下載、金鑰、快取及四寬度 UI 通過。
- 新建物 mesh 未進行實際 Rapier 碰撞測試；自訂物理僅為高度區間與平面接觸近似。真實城門、轉彎通道、短或不完整來源、複雜屋頂及跨分區建物效能仍待驗證。

## 歷史版本測試

# v0.85.3 驗收

Chromium Playwright，單檔版 set_content；實際 WASM、Safari、真實城市未驗證。

| 測試 | 結果 |
|---|---|
| test_swap_bike_v0853.py | PASS：高架原地換車、方向和時間保留、雙輪接地靜態載荷、加速煞車、換回汽車 |
| test_bridge_connections_v0853.py | PASS：同名橋面中間原始無 bridge 標籤路段、不同寬度、地面交叉獨立、共點 layer 1/2 高度一致、部分分區重建後 1.8 m 高度保留 |
| test_junction_v0853.py | PASS：匝道入口護欄開放，對側保留，交叉層級獨立，接合網格 |
| test_vertical_v0853.py | PASS：深河谷跨橋、地下道、橋下、兩岸高差、跨窗與網格幾何 |
| test_garage_v0853.py | PASS：四種既有車輛、保存與競速分離、四尺寸 UI（Storage 替身） |
| test_protomaps_v0853.py | PASS：合成 MVT 二進位、HTTP 回應替身、自動下載、快取、金鑰清除與 UI |

限制：未取得使用者實際 Praha 與台南圖資；本版不宣稱現實案例已通過。重機平衡是輔助模型，不代表真實動力學。Canvas 非完整深度緩衝，仍可能遮蔽。

---

# v0.85.1 測試

Chromium / Playwright，單檔建置；合成圖資，非實際 Praha。

```text
scene {'roads': 11, 'vertical': 92, 'cut': 24, 'spawn': {'x': -60, 'z': -135, 'y': 0.7100000000000002, 'yaw': 0, 'vx': 0, 'vz': 0, 'vy': 0, 'wy': 0, 'pitch': 0, 'roll': 0, 'wp': 0, 'wr': 0, 'steer': 0, 'rpm': 900, 'gear': 1, 'shift': 0, 'slip': 0, 'ax': 0, 'az': 0, 'hit': 0}}
PASS independent bridge, surface, tunnel levels at crossing
PASS connected approaches, 9% relative grade, portal and covered interior
PASS Rapier deck/rail/roof/portal mesh generation (not WASM)
PASS terrain opening clips physical and rendered ground
PASS continuous deck profile
PASS custom physics drives up bridge {'z': 5.022225088562745, 'y': 6.109673100893264, 'max': 6.145877339488928}
PASS custom physics drives down tunnel {'z': -0.050121432674013255, 'y': -4.89031802681129, 'min': -4.9392404515537205}
PASS surface drive underneath bridge and above tunnel without teleporting
PASS stable bridge height across overlapping stream windows
PASS pedestrian bridge independent of valley terrain; unequal banks
PASS full valley crossing under custom physics {'z': 180.1121050130326, 'y': 2.608828191955824, 'min': 6.622826816242966, 'max': 7.6772760141950664}
PASS provisional overlapping bridge datum reused
PASS render without page errors
PASS Protomaps 模擬 HTTP 二進位 MVT 自動擴展、金鑰清除、快取及 UI 四寬度
PASS 150 m 合成接縫缺漏填補、原道路保留
```

未驗證：實際 Praha／查理大橋、真實 Rapier WASM、Safari、跨視窗兩岸資料不完整時的所有情境。橋塔通道未修改。

---

# v0.85 測試報告

實測環境：本機 Chromium / Playwright，合成地圖、固定步長相容物理、模擬遠端服務。未使用真正的 Protomaps 金鑰或真實 Praha，也未取得 Rapier WASM 執行環境。

| 測試 | 結果 |
|---|---|
| `test_vertical_v085.py`：橋上、橋下、隧道內及地面交叉高度選擇 | 通過 |
| 同一測試：9% 相對坡度、入口地形裁切、連續橋面、Rapier 網格 | 通過（網格生成非 WASM） |
| 同一測試：固定步長自訂四輪實際上橋、下隧道、從地面穿越橋下與隧道上方 | 通過 |
| 同一測試：兩組分區視窗重疊範圍橋面高度一致 | 通過 |
| 同一測試：橋上及隧道內繪製，無頁面錯誤 | 通過 |
| `test_browser.py`：原交通、競速、5 種視窗尺寸 | 通過 |
| `test_stream.py`：分區載入、跨區駕駛、ZIP 匯出、邊界 | 通過 |
| `test_seam_v08441.py`：150m 原始缺口、重疊去重 | 合成 MVT 通過 |
| `test_protomaps_v0844.py`：BYOK、MVT、背景擴展及清除金鑰 | 模擬 HTTP 通過 |
| `test_rapier_adapter.py`：靜態物件更新及車輛保持 | 替身通過，非真實碰撞 |
| `test_combined_elevation.py`：高程、建築基腳、取消與快取 | 模擬來源通過 |

限制：道路垂直尺寸、入口坡度、淨空為估計。沒有測量資料就不能保證實際橋下通行高度，短結構可能缺少完整覆土/淨空。相容模式不提供完整立體側壁碰撞；AI 保持地面交通。真實城市、Safari、實際 Rapier WASM 物理及長時間效能待驗證。既有舊測試集並非全部重跑。

---

歷史報告（非本版新驗收）：

# v0.84.4.1 本次測試
- PASS JavaScript 語法：tile-format.js、protomaps.js、expansion.js。
- PASS `test_seam_v08441.py`：Chromium 以合成 MVT 二進位及替身 HTTP 補入 150 m 原始資料缺口、保留原始道路、避免重複中心線、不捏造缺失道路、使用新快取版本。
- PASS `test_protomaps_v0844.py`：自動擴展、金鑰、快取替身及四種寬度 UI。
- PASS `test_expansion.py`：授權來源、跨界、高程接縫、車輛狀態、快取替身、公共背景 API 禁用。
- NOT TESTED：使用者實際 Praha 圖資、正式 Hosted 回應、Safari、真實 Rapier WASM、實際長距離 FPS。建築外框去重屬啟發式，並非完整多邊形匹配。

# v0.84.4 本次測試
- PASS `test_protomaps_v0844.py`：Chromium 合成 MVT 二進位及替身 HTTP，金鑰驗證、城市座標和舊訊息、無手動點擊的外擴展、區塊接入、近似資料來源紀錄、快取不含金鑰、清除金鑰、快取重用、320/390/768/1366 寬度城市同列、無 pageerror。
- PASS `test_expansion.py`：授權來源、GPS 提升、跨界、高程接縫、狀態維持、快取替身、公共 API 背景禁止。
- PASS `test_expansion_retry.py`：手動 502/429、退避與重試。
- PASS `test_archive_range.py`：專用 PMTiles 實際二進位、模擬 Range、跨界及快取。
- PASS `test_stream.py`：既有分區、跨界駕駛、記憶體工作集合、安全邊界、ZIP。
- NOT TESTED：真實 Hosted 金鑰、CORS、即時服務及實際 Praha 連續駕駛、真實跨來源接縫、長距離 FPS/記憶體、持久 IndexedDB、Safari、Rapier WASM。合成 MVT 不代表實地資料完整，不能據此宣布 v0.84 系列正式驗收。
- 無 GitHub 修改；不含 cities/；Map Editor 未改。

# v0.84.3 測試紀錄（本次）
- PASS `test_archive_range.py`：實際生成 PMTiles v3 custom JSON 二進位、模擬 206 Range、sidecar 配對、種子外擴展、高程接縫、HUD 隱藏、相容物理跨界、替身快取重用。
- PASS `test_expansion.py`：授權靜態來源、原始 GPS 提升、跨界及高程、快取替身、公共背景端點禁止。
- PASS `test_expansion_retry.py`：手動 502/429、冷卻與重試成功接入。
- PASS `test_stream.py`：既有分區預載、去重、工作集合、固定步長跨區、安全邊界、ZIP。
- BLOCKED `test_archive_http.py`：Chromium localhost 導航被管理員策略禁止（ERR_BLOCKED_BY_ADMINISTRATOR），沒有實際 HTTP 或 IndexedDB 持久性證據。
- `test_sources_v0842.py` 本次執行逾時，未宣稱通過；最新版 Map Editor v0.84.2.2 保留。一般 MVT PMTiles 近似擴展、靜態 JSON 新封裝選項、真實遠端服務、Rapier WASM、實際 Praha 與 Safari 未完整驗證。
- 以上合成圖資不等同真實城市。未修改 GitHub；未內附使用者城市。

## 先前版本紀錄
# v0.84.2.1 實際回歸測試

- PASS `node --check tools/editor.js` / `maps/source-index.js`。
- PASS `tests/test_sources_v0842.py`：Geofabrik 本機合成索引匯入、名稱篩選、有效官方 PBF 連結、錯誤格式、無 fetch；五種寬度及三頁籤顯示控制、選用高程面板、來源範圍限制；PMTiles 合成檔案、模擬 HTTP Range、ZIP 匯出、遊戲讀取。
- PASS `tests/test_editor_flow_v0832.py`：六種寬度、44px 欄位、無橫向溢出、地名搜尋、模擬 Overpass 載入、預覽、分區、舊請求拒絕、遊戲搜尋。
- PASS `tests/test_elevation.py`：合成高程、坡地、接縫、碰撞幾何與 ZIP 匯出匯入。
- 外部 Geofabrik 下載、真實 PBF 轉換、Safari、Rapier WASM 和線上圖磚未重新驗證；不涉及遊戲物理或動態載入變更。無內建全球索引（改用官方目錄或手動匯入），不會把公共服務當背景查詢來源。

以下為歷史紀錄，非本版重新執行的測試。

# v0.84.2 新增測試（本版）

- PASS `node --check maps/pmtiles-import.js`、`node --check tools/editor.js`、`python -m py_compile tools/pbf_convert.py`、`bash -n tools/convert_pbf_mac.command`。
- PASS `tests/test_sources_v0842.py`：Geofabrik 合成 GeoJSON 多邊形／內洞／巢狀區域查找與連結；圖資來源切換、範圍限制、分區大小獨立控制。獨立 Python 編碼的合成 gzip PMTiles v3 MVT（根目錄、葉目錄、道路、橋梁、負 layer 隧道、建築、水域）實際經 Chromium File API 解碼，建立城市 ZIP、CRC 完整性、來源 metadata；既有遊戲分區載入器成功開啟 ZIP 並生成道路。模擬 HTTP Response 串流驗證 206 Range 讀取、拒絕 HTTP 200 整檔下載；非真實網路服務測試。
- PASS `tests/test_editor_flow_v0832.py`、`tests/test_geocoder_v0831.py`：1366/1024/816/768/390/320 六寬度，44px 控制、無橫向溢出；地名搜尋、選擇、下載、預覽、分區、舊請求作廢；布拉格離線搜尋、Photon 失敗與逾時替代（模擬 API）。
- PASS `tests/test_pbf_converter.py`：400 區合成 XML → PBF 工具共用後端（不經 Osmium）→ ZIP → 遊戲，固定步進跨區、9 區啟用與最多 25 區預讀。SKIP 真實 PBF round trip：未安裝 Osmium。
- PASS `tests/test_expansion.py`、`tests/test_expansion_retry.py`：原有擴展、接縫、車輛狀態、重試、退避及快取替身；未修改遊戲引擎。
- 尚未驗證：真實 Geofabrik 網路與國家 PBF，真實 Protomaps 或自架 PMTiles，Safari，Rapier WASM，實地長距離駕駛及 IndexedDB 持久化。此次新增 PMTiles 僅製圖轉換；未部署任何新線上圖資庫，公共 Overpass 仍不作背景服務。未修改 GitHub。

以下為歷史紀錄，非本版重新執行的測試。

# v0.84.1 新增測試（本版）

- PASS `python -m py_compile tools/pbf_convert.py`、`node --check tools/pbf_pack.cjs`、`bash -n tools/convert_pbf_mac.command`。
- PASS `python tests/test_pbf_converter.py`：自製 10 × 10 km 道路格網 XML → Python/Node 轉換 → 400 個 500 m 區塊、ZIP CRC、拒絕覆寫，保留橋梁標籤、道路節點、含內環的水域及轉向限制關聯。
- PASS Chromium：實際遊戲 ZIP 解碼器載入 400 區合成包，初始 9 區啟用、預讀工作集合 ≤25，固定步進行駛越過 500 m 區界；無 pageerror。整個匯入包仍保留於測試的 JS bundle，不能將工作集合大小當成整機記憶體或長距離效能驗證。
- SKIP PBF round trip：環境無 osmium CLI，Geofabrik 網址 DNS 無法解析。實際 PBF 擷取、Homebrew 安裝、真實地圖容量、Safari、Rapier WASM、實際網路及持久 IndexedDB 未驗證。下次裝有 Osmium 時，同一測試會額外做 synthetic XML→PBF→轉換 round trip。
- 本版不變更現有遊戲引擎與地圖格式；下列為前版紀錄，非本版重跑。

# v0.84.0.1 測試追加

實際執行：test_expansion_retry.py（502、429、Retry-After、冷卻期不發請求、重試同區塊、成功擴展）；test_expansion.py（原有擴展與坡地連續性）；test_stream.py（分區、跨界、記憶體及安全邊界）；test_stream_transport.py（靜態檔案、快取與缺圖）。全部通過。HTTP 回應與 IndexedDB 為替身，真實 Overpass、Safari 和 Rapier WASM 未實測。

以下為 v0.84 的原始驗收紀錄。

# SIM DRIVE v0.84 驗收報告

測試日期：2026-12-04。Chromium / Playwright；外部網路服務用替身，測試資料為合成，不是台南或布拉格。

## 新增動態擴展
`python tests/test_expansion.py`：
- PASS：預設不向公共 Overpass 背景請求。
- PASS：指定授權靜態來源，從 1 個區塊向東擴展，保留玩家座標、RPM、輪速、模擬時間。
- PASS：合成坡地同一 reference，原始邊界兩側高度連續。
- PASS：跨區道路 ID 去重，signed tile key（負座標）。
- PASS：相容四輪模型實際固定步進駕駛越過原始邊界。
- PASS：重新進入城市讀取已保存擴展區塊（IndexedDB 替身）。
- PASS：關閉自動擴展阻止新背景請求，拒絕已知公共 Overpass 背景配置。
- PASS：原始 GPS／非分區城市轉入同一引擎，玩家狀態保留，授權查詢來源替身驗證。

## 回歸測試
下列腳本均實際執行通過：test_stream.py、test_combined_elevation.py、test_rapier_adapter.py、test_browser.py、test_elevation.py、test_stream_transport.py、test_editor_flow_v0832.py、test_garage.py、test_touch_garage.py、test_v081.py、test_geocoder_v0831.py。包含既有分區跨界與邊界限制、圖資包匯出匯入、坡地、建築地基、快取與失敗處理、車庫、觸控、六尺寸地圖工具。Rapier 為介面替身及幾何檢查，並非真實 WASM 驗證。

## 尚待驗證／未實作
- 未部署真實線上預製圖資服務；PBF 轉換、全球索引、R2/PMTiles 等列入 ROADMAP.md。
- 真實網路 Overpass、全球高程服務、實際 IndexedDB 持久性、Safari、Rapier WASM 跨區、實地城市接合均尚未驗證。已知不同快照可能有重疊幾何與道路變更誤差；平面起始地圖不會自動改成高程地圖。啟動的資料範圍取整及高程重採樣有近似。
- 未重新執行 test_stream_http.py（此前 HTTP 導航受限）及 test_environment.py（環境子系統未改）。
- 未驗證公用服務可持續使用，故預設不作背景請求。手動下載需遵守該服務政策，正式發布請配置授權來源。
- 不包含 cities/；未修改 GitHub，未部署任何伺服器。使用者自建圖資與已安裝 Rapier 套件須保留。

## v0.85.2（本次實測）
Chromium standalone：`tests/test_vertical_v0852.py` 全部通過（上下橋、地下道、地面穿越、跨窗、河谷橋、渲染無 pageerror）；`tests/test_junction_v0852.py` 通過（合成 T 匝道、斜向轉角、接合網格、對側護欄及上下層保留、接地）。Rapier 只驗證幾何生成，未執行真實 WASM。未取得使用者東門陸橋資料，無法確認實地高差及遮蔽問題；本次未改 Canvas 深度排序。

## v0.88.1 驗收（本次）

- Chromium `page.set_content` 內嵌單檔測試：地標搜尋位於座標前、Photon JSON 替身結果選擇與座標同步、Enter 送搜尋、不自動發送 Overpass、手動刷新使用新座標、HTTP 503 顯示、手動座標及城市座標更新後清除舊地標、Praha 離線代表點。320/390/768/1366 px 無 GPS 區橫向溢出，無頁面 JS 例外。未連線真實服務。
- Chromium Canvas 備援：合成房屋 10 頂點、14 三角形、2 材質；匯入負索引 OBJ、MTL 基礎色、錯誤索引檔案保留上一模型，均通過。WebGL 被本環境禁用，未實測 GPU 繪製。
- CLI 以本機啟動器替身驗證 legacy/modern、含空格路徑、來源 SHA-256、基本 GLB 標頭與拒絕既有輸出。這不是 OSM2World 的真實轉換；官方程式無法在此環境下載。GLB 替身只驗證標頭，不是完整 GLB。
- node --check 修改之 JS、Python 語法檢查、ZIP 完整性檢查。既有物理、Rapier、Protomaps、實城、Safari 未做全面回歸，本版未改動核心程式。
