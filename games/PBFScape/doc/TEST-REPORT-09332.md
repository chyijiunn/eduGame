# PBFScape 0.933.2 — 模擬驗收報告（G4–G7）
2026-12-14；0.933.1 → 0.933.2；基礎 ZIP SHA256 `c19988c56a872010d06678afdcaf6d7b1c45e2f67c0ee426a60e74f2a81c427e`。原部署 URL 不變，不部署。依 homeRepo SIM-STD v1.0 / SIM-AC v1.0；事前門檻見 MODEL-SPEC-09332.md。Linux 容器 Node 22.16.0、Chromium 144.0.7559.96（無 WebGL 2 context）、Playwright；合成水平地面及 OSM 十字道路，無真實 WASM。實際使用者裝置、圖資、Safari 未取得。結果原始資料見 MEASUREMENTS-09332.json。

## 實際測試
- `PBF_COMPARE_ROOT=/tmp/pbfbase node --test tests/*.test.cjs`：122/122（原版 111/111，新增 11），含 6 項重機數值、4 項畫布/時間、1 項 Rapier mock。原版比較目錄是解壓原 ZIP；重跑需自行提供基礎版路徑，未提供則略過比較案例。
- `PBF_PRINT_RESULTS=1 PBF_COMPARE_ROOT=/tmp/pbfbase node --test tests/motorcycle-09332.test.cjs`：6/6；原始數值已保存。
- `python tests/browser_09332.py`：四尺寸 1366×768、390×844、768×1024、1024×768，合成城市載入、重機 120 步、對角雙軸輸入、畫布同尺寸不重設、變更尺寸一次重設、Canvas 12 個取樣皆不透明、i 版號與診斷、無 pageerror。取樣非連續錄影，不能證明無任何瞬間閃爍；觸控是實際 handler 直接呼叫，不是真手機手勢。合成地圖單次渲染約 1.5–2.3 ms，非真實城市/裝置 FPS。
- `python tests/integration_09331.py`：四尺寸 CruxFlow 分頁、三人流模式、自動開始、Canvas 降級、注入場景交接及回駕位置，通過。沒有真實 URL/IndexedDB 導航，不算真實跨頁持久化驗證。
- WebGL 狀態機測試使用 mock GL API，確實執行正式程式的 setup/choose/draw/present、內環失敗、context lost/restore、冷卻與重試；未執行真實 shader/GPU。Rapier 接線亦使用 mock world，不驗證真實碰撞解算；嘗試取得官方固定版本套件因 DNS EAI_AGAIN 失敗，未增加依賴。

## 數值結果
相同原始車輛參數、平坦無碰撞、120 Hz；全油門前 5 s（轉向測試前 3 s），其後滑行或指定煞車。

| 量 | 0.933.1 | 0.933.2 |
|---|---:|---:|
| 預設抓地 1 s 速度 km/h | 17.62 | 16.89 |
| 預設抓地 5 s 速度 km/h | 97.77 | 98.42 |
| 預設抓地最大輪滑移率（10s含滑行） | 0.998 | 0.265 |
| 抓地倍率 0.4、1 s 檔位 | 3 | 1 |
| 抓地倍率 0.4、5 s 速度 km/h | 37.62 | 35.44 |
| 抓地倍率 0.4、最大輪滑移率 | 0.999 | 0.277 |
| 柏油、1–3 s 全幅右轉，3–5 s 收方向額外偏航 | 約 33.1° | 約 2.3° |
| 5 s 加速後連續煞車至 8 s 速度 km/h | 14.06 | 14.31 |
| 120/240/480 Hz 五秒速度 km/h（新） | — | 98.42 / 98.38 / 98.39 |

低抓地五秒速度下降約 5.8%，但符合事前 90% 門檻；不是宣稱所有路況更快。第一次 TCS 實作僅達 32.18 km/h，未達門檻，改為局部隱式輪胎力解後重跑。原模型會出現輪速數值震盪；新模型保留摩擦圓，實測案例摩擦比不超過 1.001（數值容差）。未校準真實輪胎。SUV、跑車及自行車的合成自訂動力輸出與基礎版完全一致。低 FPS 固定時間步測試：5 FPS、1 s 牆鐘，實際 0.5 s 模型時間、每幀 12 步；隱藏 10 秒後回來不補跑。UI 設定抽屜暫停時顯示暫停前倍率。

## SIM-AC 對照
| ID | 狀態 | 證據或限制 |
|---|---|---|
| P01 | PASS-STATIC | 基礎 ZIP、README、需求對照 |
| M01 | PASS-STATIC | MODEL-SPEC-09332.md，教育近似 |
| M02 | PASS-STATIC | 有界局部隱式求解、固定步長、渲染分離 |
| M03 | PASS-STATIC | 事前 N1–N5/R1–R2/U1/T1/E1 門檻 |
| V01 | PASS-RUN | N1、N2、N3、N5 合成模型規則驗證 |
| V02 | PASS-RUN | 摩擦圓容差、低抓地、煞車、有限狀態；非真實碰撞 |
| V03 | N/A | 無實車校準資料，不宣稱定量預測 |
| V04 | PASS-RUN | 三層步長差異 <15%（實際約 0.04%） |
| V05 | PASS-RUN | 低/高抓地敏感度、控制變因 |
| V06 | PASS-RUN | 原/新版配對，僅模型內比較，不認定真實根因 |
| V07 | NOT-RUN | 真實 Rapier WASM 與雙輪耦合未驗證；mock 接線通過 |
| T01 | PASS-RUN | 固定 120 Hz、5 FPS、背景返回的時間測試 |
| T02 | PASS-RUN | 合成重置、配對同條件重跑、原 key 保留；實際 IndexedDB 另列 E02 |
| U01 | PASS-RUN | 四尺寸重機選擇、輸入、渲染模式與診斷 |
| U02 | NOT-RUN | 四尺寸 Chromium 通過，Safari/iOS/Android 真機未測 |
| U03 | PASS-STATIC | i 內教學限制、診斷及操作說明 |
| E01 | NOT-RUN | 合成渲染耗時與固定步測試通過，真實城市/GPU/手機未測 |
| E02 | NOT-RUN | mock GPU 錯誤注入、Canvas 降級通過；實際 GPU/跨頁 IndexedDB 未測 |
| A01 | N/A | CruxFlow AI 模型不改，僅版本資源參數同步 |
| R01 | PASS-RUN | 122 項 Node、四尺寸 CruxFlow 及 PBF；無真實部署回歸 |
| R02 | PASS-STATIC | 版本 0.933.2、build 09332、入口/GA4/依賴保留，ZIP 檢查於交付前 |
| R03 | PASS-STATIC | 本報告、README、復原及限制 |

## 判定與復原
**未完整驗收的開發候選**，不是正式硬體修復認證。核心未測 V07/U02/E01/E02；實際靜止閃爍的確切根因未重現，僅確認並修正程式的畫布重設及失敗重試流程；若 WebGL 仍受不支援幾何或裝置限制，保留 Canvas 正確渲染，不強制使用 WebGL，不省略地圖資料。原有高流量 CruxFlow 限制不變。部署：備份原 PBFScape 目錄，ZIP 全部合併覆蓋（含 /cruxflow），保留自備 maps、libs；刷新確認 i 0.933.2。復原：覆蓋原 0.933.1 ZIP。未經授權不推送。若靜止仍閃，i 中記錄渲染模式、畫布重設、GPU loss/錯誤、實際倍率及 Rapier 回寫差，不收集精確 GPS。

跨專案提案見 LEARNING-PROPOSAL-09332.md；未修改 homeRepo 或正式 Skill。
