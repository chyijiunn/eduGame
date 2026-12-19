# edu-data 參考來源
查閱日期 2026-12-19。僅整理方法及 API 事實，未散布外部原文或程式；以原來源及實際版本/瀏覽器為準。專案使用時另填來源紀錄、授權和實際驗證。

| ID | 來源 | 對應 |
|---|---|---|
| SRC01 | RFC 4180（2005，Informational）：https://www.rfc-editor.org/info/rfc4180/ | CSV 格式參考；各試算表方言、字元編碼/BOM 仍須實測。 |
| SRC02 | OWASP CSV Injection：https://community.owasp.org/attacks/CSV_Injection | 文字欄位公式注入風險；安全化可能影響資料往返，無法宣稱跨所有試算表保證。 |
| SRC03 | MDN IDBTransaction abort event：https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/abort_event | 交易中止、配額/寫入失敗；儲存測試。 |
| SRC04 | MDN HTMLCanvasElement.width：https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/width | 同值尺寸指派亦重設畫布。 |
| SRC05 | MDN Window afterprint：https://developer.mozilla.org/en-US/docs/Web/API/Window/afterprint_event | 列印/關閉預覽的生命週期；不代表已儲存 PDF。 |
| SRC06 | MDN VideoFrame.timestamp：https://developer.mozilla.org/en-US/docs/Web/API/VideoFrame/timestamp | WebCodecs 微秒時間戳；不同取樣、裝置和檔案需驗證。 |
| M01 | maker GYRO LASER LAB v0.75，MODEL-SPEC_v0.75.md、TEST-REPORT_v0.75.md、LEARNING-PROPOSAL_v0.75.md | 本次實際檢視使用者交付的 ZIP 內文件及測試；個案發現、限制和可遷移經驗見觀察紀錄。原始專案與影片不公開於 Skill。 |

此清單未取代物理方程、統計方法、教學設計、個資及法規的專業來源；新增來源依 homeRepo 公開規則。
