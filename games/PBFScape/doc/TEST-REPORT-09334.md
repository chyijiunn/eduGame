# PBFScape 0.933.4 — 重機 Rapier 3D B 方案驗收
2026-12-15；基礎 0.933.3 ZIP SHA256 `871c38b977dd3202e4195922aeb48e409d7304e3fcffaa5f473b068cd499c686`。依 eduGame/AGENTS、homeRepo v0.2 SIM-STD/SIM-AC、edu-physics、edu-debug、edu-performance、edu-simulation。事前規格 MODEL-SPEC-09334.md。Linux、Node 22.16.0、Chromium 144.0.7559.96、Playwright。教育近似，非實車或道路安全模型。

## 實際結果及證據
- `PBF_COMPARE_ROOT=/tmp/pbf9332base PBF_09332_ROOT=/tmp/pbf9332base node --test --test-concurrency=2 tests/*.test.cjs`：132/132 通過，無略過（解壓 v0.933.2 作基準）。完整輸出 NODE-REGRESSION-09334.log。首次整套執行超過工具時間限制，保留 NODE-REGRESSION-09334-incomplete.log，不視為失敗測試或完成證據；其後完整重跑通過。
- 重機相關 24/24 專項與回歸，NODE-TARGETED-09334.log；新增 5 項 B 方案 mock 接線：不鎖軸、不覆寫位置/速度、每步一次世界步進、讀取三維位置/姿態、輪胎力與摩擦圓、倒檔反向力、空中不施輪胎力及平衡力、持續卡住紀錄與失敗降級。Mock 只驗證程式控制流程及受力數值，不執行真正的碰撞求解。
- `python tests/browser_09334.py`：1366×768、390×844、768×1024、1024×768，版本、Canvas 降級、畫布同尺寸不重設/改尺寸重設一次、12 次靜止像素取樣不透明、獨立油門與方向、相容模式全油門 1s 16.87 km/h，未出現 pageerror。BROWSER-09334.log。無真實 GPU/手機，不能由此宣稱現場無閃爍。
- `python tests/integration_09331.py`：原 PBFScape/CruxFlow 分頁、注入資料交接、四視窗行人模式與自動開始、Canvas 備援通過。CRUX-REGRESSION-09334.log；不代表真實 IndexedDB 跨頁已驗收。
- `node tests/rapier-bike-wasm-09334.cjs /path/to/rapier.mjs`：實際 Rapier 平面/坡面/牆/倒車/轉向/步長測試腳本已加入。實際執行檢查套件缺失，NOT-RUN，WASM-09334.log。npm registry DNS 無法解析，CDN 亦無法取得，因此本次不能驗證 B 方案真實三維動力、路面卡住、牆面退出、步長收斂或手機效能。不得將先前自訂動力模型通過當作 B 方案通過。
- 使用者回報 0.933.3 同路段腳踏車可通過、重機急停後不能前進/後退，且排除車流；仍無實際接觸記錄與同路段資料，因此根因未唯一確認。

## 本次改動及取捨
重機使用自由三維剛體；自訂輪胎／懸吊／平衡輔助僅施加力和扭矩，不再平面位移後回寫。前後輪用射線支撐，非兩顆獨立輪胎剛體；車身多盒近似。真實牆/坡/碰撞仍由 Rapier 處理，不跳過碰撞、不強制傳送脫困。保留原引擎數值、換檔、TCS 與轉向角度控制，實際轉向反應可能因新的三維慣性和接觸力而異。自行車、行人及汽車未切換新架構；競速紀錄依新物理模式分開。渲染算法不變，僅修正診斷文字。i 顯示 `Rapier 3D · 重機（B 方案）`、支撐載荷與接觸物件、最近卡住（油門 >30%，速度 <0.4 m/s 持續 0.7s）及急減速。相容模式不會使用 B 方案。無新增追蹤、依賴或外部服務，原第三方授權與 GA4 保留。

| SIM-AC | 狀態 | 依據 |
|---|---|---|
| P01 | PASS-STATIC | 基礎 ZIP、版號、範圍 |
| M01 | PASS-STATIC | 模型規格、SI、限制 |
| M02 | PASS-STATIC | 單一剛體積分與施力耦合 |
| M03 | PASS-STATIC | 事前驗收門檻 |
| V01 | NOT-RUN | B 真實 Rapier 計算；mock 受力及舊模式通過 |
| V02 | NOT-RUN | 真實接縫、碰撞、退出；mock 邊界/失敗降級通過 |
| V03 | N/A | 教育近似，非定量實車預測 |
| V04 | NOT-RUN | 真實 B 120/240/480 Hz；舊模式通過 |
| V05 | NOT-RUN | 真實 B 轉向/摩擦敏感度；舊模式通過 |
| V06 | NOT-RUN | 無故障路段重現，不能確認根因 |
| V07 | NOT-RUN | 真實 WASM 與自訂輪胎力的耦合 |
| T01 | PASS-RUN | 原固定步長及背景回歸，mock 一步積分 |
| T02 | PASS-RUN | 舊重置／換車，存檔 key 不變；跨頁另列 E02 |
| U01 | PASS-RUN | 四視窗相容模式控制及版本，B 診斷接線 |
| U02 | NOT-RUN | 真實手機 Safari 等未測 |
| U03 | PASS-STATIC | i 內說明教育近似、降級 |
| E01 | NOT-RUN | 真實城市/手機效能及 B 成本 |
| E02 | NOT-RUN | WASM、硬體 WebGL 與真實跨頁 IndexedDB 未驗證；mock 失敗回復通過 |
| A01 | N/A | AI 模型未改 |
| R01 | PASS-RUN | 132 核心、四視窗兩頁；真正 B 回歸另列 V01/V02 |
| R02 | PASS-STATIC | 入口、版號、依賴及 ZIP 路徑 |
| R03 | PASS-STATIC | 限制及回復指示，未部署 |

## 判定與復原
未完整驗收開發候選。部署前備份 0.933.3；合併覆蓋，保留自行下載的 maps/cities/libs 及 cruxflow。確認 i 顯示 v0.933.4、Rapier 3D 重機且步進增加；若顯示相容模式，代表沒有使用新的架構。先關閉車流重走原路段，同速度比較腳踏車和重機、停車後 R 檔退出，並觀察載荷及接觸物件。若 B 仍有問題，保留 i 診斷後回復舊 ZIP。不保證已修復使用者實際場景。未推送或部署。提案見 LEARNING-PROPOSAL-09334.md。
