# v0.91 測試報告

基礎：v0.9 完整網站，保留城市、物理、航照、Rapier 載入及其他工具。新增 maps/routing.js、maps/navigation.js，整合既有 geocoder、minimap、stream、主程式與 UI。沒有更換圖資來源。

## 已執行
- `node tools/test_091.cjs`：通過，使用合成地理路徑、mock fetch、DOM stub 與 canvas 呼叫 stub。驗證經緯度順序、車種 profile、無效／過長回應拒絕、地圖原點投影、剩餘距離與右轉提示、原位置保持、候選分區排序不擴張、繪圖呼叫、偏航自動重算、取消後遲到回應不恢復導航、車種／城市切換、抵達、429 Retry-After。
- `node tools/test_09.cjs`：全部通過。原橋隧、立體道路、六種自訂物理步進、合成橋隧駕駛、外部碰撞與製圖工作區回歸。
- HTML 靜態檢查：唯一 ID、所有本機 script 存在、GPS 六顆固定按鈕＋三顆原有 JS 循環按鈕。
- 全站 JavaScript 語法及 ZIP 完整性檢查。

## 未驗證及限制
- 實際 FOSSGIS HTTPS 請求測試：容器 DNS 無法解析 routing.openstreetmap.de，沒有得到實際回應與 CORS header。不是已證明服務異常。
- Chromium Playwright 啟動成功，載入本機 index.html 失敗：ERR_BLOCKED_BY_ADMINISTRATOR。未完成 DOM 互動、Canvas/WebGL 畫面、iOS/Android 或 FPS 實測。
- 公共服務規範摘要已核對：https://routing.openstreetmap.de/about.html 。未確認完整使用條款對大規模課堂用途之許可。請勿大量使用。
- 進度投影是二維近似，無法可靠區別重疊高架／地下道路；複雜迴圈或重新定位可能錯判。車輛位置與導航路網可能不同步；路線不保證模擬道路可通行。仍未驗證真實 Rapier WASM 或真實城市駕駛。
- 地圖編輯工具無功能變更；原 v0.9 限制仍有效。未將任何城市圖資或 API key 打包；未部署 GitHub。
