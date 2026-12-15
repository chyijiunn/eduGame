# 0.933.4 B 方案模型規格（開發候選）
基礎：PBFScape 0.933.3；僅玩家重機。教育近似，非實車操控/安全模型。原都市資料、其他車種、CruxFlow、渲染不變。

## 規則與資料交換
Rapier 0.19.3 dynamic body 是位置、姿態、線速度與角速度的唯一積分器；世界重力 9.81 m/s²，DT=1/120 s。前後輪射線沿車身局部向下，僅查靜態碰撞面；法向 y>0.35 的命中可供支撐。接地距離扣除輪半徑後為懸吊長度。彈簧法向力 N=clamp(k(rest-gap)-c*v_relative_normal,0,1.8mg)，路面靜止。接觸點速度 v+ω×r；輪胎方向投影至接觸平面，既有隱式滑移輪胎解與 TCS、換檔、剎車扭矩不變，合成摩擦力 ≤ μN（容許 0.2% 數值誤差）。力施於接觸點；坡度重力由 Rapier 直接求解，不再額外加入坡度力或手動夾持車高。保留阻力，平衡 PD 施加扭矩而非設定姿態；有輪胎接地時抵銷輪胎造成的側傾力矩並追蹤原有側傾目標，空中不施加平衡扭矩。三維複合車身盒，輪胎以射線支撐（非輪胎實體剛體），質量與慣性由人工近似設定，質心在剛體原點。碰撞保留地形、橋隧、牆、車流；不以穿透/傳送恢復速度。退檔仍使用既有 driveInput。載入失敗明示相容模式。

## 事前驗收
- API/接線：重機走 bike3d，無軸鎖、每步一次世界 step、每步不得 setTranslation/setRotation/setLinvel；汽車、腳踏車維持原分支。真實 Rapier 測試若無套件列 NOT-RUN，mock 不冒充實測。
- 合成平路與坡/縫：實際 Rapier 應有限值、持續前進；無障礙坡面無卡住；牆前停止且 R 檔可退出；左右轉向一致且有足夠反應；空中無輪胎推進。以 120/240/480 Hz 比較 5 秒速度差 ≤15%，摩擦力不超出上限 0.2%。舊 fallback 數值回歸全通過。
- 真實城市、使用者故障路段、真機、效能：需部署驗證；未達核心條件僅提供開發候選。保留 0.933.3 可回復。
- 參考 Rapier JS API: https://rapier.rs/javascript3d/classes/World.html ; https://rapier.rs/javascript3d/classes/RigidBody.html ; https://rapier.rs/docs/user_guides/javascript/rigid_body_forces_and_impulses/ 。無新增依賴/追蹤；原有授權不變。
