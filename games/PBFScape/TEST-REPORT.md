# 0.88.4 驗收紀錄

## 已實際完成
- Node.js `--check`：全部遊戲模組語法通過。
- Chromium：將部署 HTML、CSS 及 JS 模組原樣內嵌，注入 fetch / localStorage 替身。以原有合成城市分區作為 Praha fixture（並非真實 Praha）。啟動自動選 praha，9 個分區讀取成功。六種交通方式原地切換，水平位置誤差小於 1e-8 m。
- 600 個固定步長（5 秒）加速測試，關閉 AI。跑車 84.62 km/h、SUV 73.32、卡車 48.29、重機 97.33、腳踏車 13.45、行人 4.56。為合成地圖自訂物理結果，不是實車測量。
- 360 個步長（3 秒）功率測試：自行車 60 W → 5.35 km/h、350 W → 15.99；行人 40 W → 3.62、160 W → 4.56。功率確實影響位移／速度；不是生理能力校準。
- 各車輪數 4/4/4/2/2/0。腳踏車、行人不存在扭力滑桿；行人體重預設 70 kg；人力競速停用。選擇圖磚 aria-pressed=true，CSS 實際反白 RGB(220,224,227)。
- UI 1366、768、390、320 px：drawer scrollWidth 等於 clientWidth，3/3/3/2 欄。版本 i 展開收合通過；主要區段順序正確。瀏覽器無 pageerror。
- Python OBJ 分區器：合成含 UV / MTL / 8×8 PNG 的 OBJ，產出 1 個 GLB，756 bytes，metadata textureSampledFaces=1；實際檢查二進位色彩 RGBA=(200,100,50,255)，三個頂點相同。這不是完整照片貼圖。
- 程式碼檢查：移除三個測試場生成函式、內建測試場資料、專用分支、舊版 HTML、測試資產。重機和人力交通不繪製原黑色矩形投影。

## 尚未驗證
- Chromium 外部 URL 與 file URL 直接導覽被環境管理限制；使用內嵌模組和替身，非正式 GitHub Pages / HTTP 整合測試。
- 真實 Praha 資料、Safari、實體手機、真 WebGL、Rapier WASM、IndexedDB 跨瀏覽器保存未重新驗收。
- 原有橋面斷裂、護欄、地形／碰撞問題本版未修。未驗證完整材質貼圖、官方模型 CRS 或真實 1.47GB OBJ 的材質取樣。完整的 Protomaps 與 Overpass 線上請求仍待實測。
