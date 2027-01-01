# Otis #72 Machine エレベーター完全実物再現 実装計画・台帳（Fidelity Plan）

* **対象リポジトリ**: `teduryu/otis-72-elevator-simulator`

* **ベースライン**: PR #15 マージ時点（`7c778da`、自動テスト 28/28 通過、3層 ES Modules 構成）

* **目標**: 1945–1979 年代 Otis #72 ギアレス巻上機設備（500 fpm / 3,500 lb / 2:1 ダブルラップ / Ward-Leonard MG / 69UA / 6850BJ / Type F / Type B FGC / 6970A / 6940A / 2040・TD74）を、物理・電気・安全回路・3D機構・空間音響・実機運転モードの細部まで破綻なく再現する。

* **進捗サマリー**: **29 / 29 完了**（全 5 フェーズ・全 8 PR）

## 1. 実装ミス・漏れを防ぐ 5 つの運用ガードレール

1. **台帳駆動（本ファイルを唯一の進捗源とする）**
   全ギャップを `F-01`〜`F-29` の一意 ID で管理する。各 PR のマージ時に該当項目のみ `[x]` と PR 番号を追記し、口頭管理による抜け漏れを防ぐ。

2. **1 PR = 1 責務（縦切り・小粒化）**
   「物理・制御・安全ロジックの変更」と「3D ジオメトリの大規模造形」を同一 PR に混ぜない。1 PR あたり変更対象を 3〜6 ファイル、追加テストを 4〜6 本に収める。

3. **SSOT 原則の徹底（ハードコード撲滅）**
   新規パラメータ（摩擦係数 $\mu$、ロープ弾性係数 $E$、1LS/2LS 減速距離、ドア運動エネルギー上限など）は必ず `src/specs/` に `verified` / `estimated` / `derived` 出典付きで定義し、`src/sim/` と `src/scene/` の双方から参照する。

4. **既存アーキテクチャ制約と回帰ゼロの維持**
   既存の自動ガードレール（`src/specs/`・`src/sim/` で Three.js 禁止、`src/scene/`・`src/audio/` で `src/sim/` 直接参照禁止、Snapshot Contract 検証、`index.html` DOM/importmap 整合）を全 PR で維持し、`npm test` の既存 28 テストを絶対に壊さない。

5. **自動テスト＋ブラウザ実機確認の二重 DoD（完了条件）**
   各 PR は「`npm test` 全件通過」と「各 PR に定めた実機ブラウザ確認チェックリストの完遂」の双方を満たして初めて完了とする。

## 2. 全体ロードマップ（5 フェーズ・全 8 PR）

| Phase / PR | ステータス | テーマ | 主な対象ファイル | 担当 ID | テスト増分目標 | 先行依存 | 
| ----- | ----- | ----- | ----- | ----- | ----- | ----- | 
| **PR-A1** | `[x]` DONE | SSOT 統一 & 安全回路接点の厳密化 | `specs/*`, `safetySystem.js`, `door6970.js`, `controller69UA.js`, `roping2to1.js`, `guideRails.js` | `F-01`〜`F-05` | +5 本 | なし | 
| **PR-A2** | `[x]` DONE | 1LS/2LS 強制減速・CWT 緩衝器・FGC 作動連鎖 | `safetySystem.js`, `controller69UA.js`, `mechanics.js`, `pitEquipment.js` | `F-06`〜`F-09` | +5 本 | PR-A1 | 
| **PR-B1** | `[x]` DONE | 空間音響（Spatial Audio）& 実機サウンド拡充 | `elevatorAudio.js`, `verticalSliceScene.js`, `main.js` | `F-10`〜`F-12` | +4 本 | PR-A1 | 
| **PR-C1** | `[x]` DONE | Ward-Leonard & 69UA 実機電気ダイナミクス | `powerControl.js`, `wardLeonard.js`, `controller69UA.js`, `selector6850.js`, `mechanics.js` | `F-13`〜`F-16` | +6 本 | PR-A2 | 
| **PR-C2** | `[x]` DONE | トラクションスリップ & 6970A/6940A ドア力学 | `machine72.js`, `mechanics.js`, `door6970.js`, `carLanding.js`, `carSlingAndCab.js` | `F-17`〜`F-20` | +6 本 | PR-A1 | 
| **PR-D1** | `[x]` DONE | 機械室 & 昇降路・ピット 3D 機構ディテール | `scene/machineRoom/*`, `scene/hoistway/*`, `carSlingAndCab.js` | `F-21`, `F-22` | +4 本 | PR-A2 | 
| **PR-D2** | `[x]` DONE | かご・ドア・乗場意匠 & ライティング・PBR | `scene/carLanding/*`, `verticalSliceScene.js`, `materials.js` | `F-23`〜`F-25` | +4 本 | PR-C2 | 
| **PR-E1** | `[x]` DONE | 消防・独立・MG 自動停止・故障注入 & 実機復旧 | `elevatorSim.js`, `controller69UA.js`, `safetySystem.js`, `ui/*` | `F-26`〜`F-29` | +6 本 | PR-C1, C2, D2 | 

## 3. 全 29 項目 Fidelity 台帳（`F-01`〜`F-29`）

### Phase A：基盤整合・安全回路の厳密化

| 状態 | ID | PR | 重要度 | 領域 | 項目名 | 対象ファイル | 現在の簡略化と実物再現要件 | 
| ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | 
| `[x]` | **F-01** | PR-A1 | Critical | Sim / 3D | L7S ファイナルリミット座標の SSOT 統一 | `safetyHoistway.js`, `safetySystem.js`, `guideRails.js` | `safetySystem.js` の `±0.14 m` 直書きと `guideRails.js` の配置ズレを解消し、`SAFETY_HOISTWAY_SPEC.limitsAndComp.finalLimitOffset`（0.3 m）へ単一化。 | 
| `[x]` | **F-02** | PR-A1 | High | 3D / Specs | 2:1 セカンダリーシーブ 1/2 溝オフセット統一 | `machine72.js`, `roping2to1.js` | `roping2to1.js` L119 の `0.004 m` ハードコードを廃止し、`MACHINE_72_SPEC.secondarySheaveAxialOffset`（5/16 in = 7.94 mm）を参照。 | 
| `[x]` | **F-03** | PR-A1 | Critical | Sim | ゲートスイッチ（GS）と全 10 階直列 DL の分離 | `door6970.js`, `controller69UA.js`, `elevatorSim.js` | 単一 `interlockClosed` を `gateSwitchClosed`（かご戸 GS）と `landingLocks[0..9]`（全階 6940A 施錠 DL）へ分離し、`GS && every(DL)` で安全回路を評価。 | 
| `[x]` | **F-04** | PR-A1 | Medium | Sim | Type F 調速機の上昇・下降両方向電気過速（OS） | `safetySystem.js` | `-carV` の下降限定判定を改め、電気過速スイッチ（OS）は `Math.abs(carV)` で上昇・下降両方向トリップ、機械ジョー噛み合いは下降過速に限定。 | 
| `[x]` | **F-05** | PR-A1 | Medium | Sim | 69UA 保護リレー群・6850BJ TS・張り車スイッチ追加 | `controller69UA.js`, `selector6850.js`, `safetySystem.js` | `P`（Potential）・`B1`（ブレーキ補助）・`PR`（逆相/欠相）・`OL` の $I^2 t$ サーマル遮断ラッチ・6850BJ スラックテープスイッチ `TS`・コンペン/ガバナー張り車スイッチを追加。 | 
| `[x]` | **F-06** | PR-A2 | Critical | Sim | 1LS/2LS 強制減速の適正距離化と制御盤接続 | `safetyHoistway.js`, `safetySystem.js`, `controller69UA.js` | 1.25 m（500 fpm で停止不能）を 3.2〜4.0 m へ見直し、`controller69UA.js` 側で 1LS/2LS 作動時の強制減速・速度クランプを実装。 | 
| `[x]` | **F-07** | PR-A2 | High | Sim / 3D | 釣合おもり（CWT）側油圧緩衝器の衝突・ランバイ物理 | `safetySystem.js`, `mechanics.js`, `pitEquipment.js` | `void cwtBuffer;` を解消し、最上階オーバートラベル時の CWT ストライカー打撃・圧縮・3 in スイッチ作動・ランバイ検証と 3D プランジャー連動を実装。 | 
| `[x]` | **F-08** | PR-A2 | Medium | Sim | 油圧緩衝器の動的接触高・粘性復帰・スイッチラッチ | `safetySystem.js`, `safetyHoistway.js` | `pitFloorY + 1.78` 直書きを台座＋シリンダ＋ストロークから動的導出。復帰を指数粘性減衰（≤ 90 s 規定）＋完全伸長＆手動リセットラッチへ変更。 | 
| `[x]` | **F-09** | PR-A2 | High | Sim | Type B FGC の作動連鎖・滑走減速・SOS 分離 | `safetySystem.js`, `mechanics.js` | レリーシングキャリア解放力（300 lb）→リフトロッド遅延→ウェッジ噛み込み→ばね反力滑走（0.3g–1.0g、停止距離 20–68 in 検証）と独立 `sosTripped` をモデル化。 | 

### Phase B：空間音響・実機サウンドスケープ

| 状態 | ID | PR | 重要度 | 領域 | 項目名 | 対象ファイル | 現在の簡略化と実物再現要件 | 
| ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | 
| `[x]` | **F-10** | PR-B1 | Critical | Audio | カメラ位置・ゾーン別 Spatial Audio ミキシング | `elevatorAudio.js`, `verticalSliceScene.js`, `main.js` | カメラ座標とゾーン（機械室／かご内／かご上／昇降路／ピット／1F ロビー）に応じた距離減衰・壁遮音ローパス・`StereoPannerNode` を実装。 | 
| `[x]` | **F-11** | PR-B1 | High | Audio | ノイズ系実機音響レイヤー追加 | `elevatorAudio.js` | 共有ホワイトノイズバッファで昇降路風切音（$v^2$ 連動）、DC 整流子ブラシ摩擦 hiss、69UA アーク放電スナップ、ドア敷居走行ランブルを生成。 | 
| `[x]` | **F-12** | PR-B1 | High | Audio | レール継ぎ目・セレクター・ドア・ブレーキ・ゴング強化 | `elevatorAudio.js` | 既存算出済み `railJointImpulse` を 5.0 m 継ぎ目通過音へ接続。6850BJ クリック、6970A 速度連動音・ダッシュポット・ナッジングブザー、2 段ブレーキ Pick/Drop、真鍮ゴング非整数倍音を追加。 | 

### Phase C：駆動・制御・ドアの高度な実機物理

| 状態 | ID | PR | 重要度 | 領域 | 項目名 | 対象ファイル | 現在の簡略化と実物再現要件 | 
| ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | 
| `[x]` | **F-13** | PR-C1 | High | Sim | ロープ弾性伸びと Micro-Drive 自動再レベリング | `mechanics.js`, `selector6850.js`, `controller69UA.js` | 8×19 ロープ弾性伸び（$E \approx 55.8\text{–}75\text{ GPa}$）＋シャックルばね圧縮を導入し、ドア開中の荷重変動による段差→LU/LD 微速再レベリングを実装。 | 
| `[x]` | **F-14** | PR-C1 | High | Sim | 界磁スピードハンプ・実分流抵抗・熱ドリフト | `powerControl.js`, `wardLeonard.js` | 未使用の `genSeriesShuntResistance`（0.027 Ω）で並列分流を実計算。界磁インダクタンス（0.5–1.5 s）＋磁気飽和によるスピードハンプ、銅抵抗 $+0.393\%/^\circ\text{C}$ の熱ドリフトを追加。 | 
| `[x]` | **F-15** | PR-C1 | High | Sim | 発電機界磁 S 字ダンピングと残留磁気正帰還 | `wardLeonard.js` | 2 次遅れダンピング界磁モデルで段切りショックを抑制。残留磁束と直巻正帰還を直接計算させ、スーサイド断線時の循環電流暴走（pull through the brake）の物理基盤を構築。 | 
| `[x]` | **F-16** | PR-C1 | High | Sim | ブレーキスイッチ（BS）・ソフトストップ・MG Kloss 式・離散減速 | `mechanics.js`, `wardLeonard.js`, `controller69UA.js`, `selector6850.js` | `brakeFullyOpenSwitch` による励磁インターロック、着床前ソフトストップ抵抗段、MG セットの Kloss 式トルク曲線（Y 結線 33% トルク＋突入電流）、6850BJ カムによる離散ステップ減速とギアバックラッシュを導入。 | 
| `[x]` | **F-17** | PR-C2 | Critical | Sim | Euler-Eytelwein トラクション比とロープスリップ | `machine72.js`, `mechanics.js` | ダブルラップ U 溝の $\mu, \theta$（約 360°）を定義し、動的張力比 $T_1/T_2 > e^{\mu\theta}$ でシーブ角速度とかご速度を分離するスリップ物理と警告を実装。 | 
| `[x]` | **F-18** | PR-C2 | High | Sim | 6970A トルク・慣性モデルと ASME 運動エネルギー制限 | `carLanding.js`, `door6970.js`, `telemetryHud.js` | 固定時間進行をモーター電圧・抵抗段・有効質量（ロビー階扉重量差含む）の慣性モデルへ置換し、コードゾーン平均/ピーク運動エネルギー（上限 7.37 / 17 ft-lbf）を算出・HUD 表示。 | 
| `[x]` | **F-19** | PR-C2 | High | Sim | 6970A ナッジングモード・逆転遷移修正・近接検知 | `door6970.js`, `elevatorSim.js` | 長時間遮蔽時のナッジング（ブザー＋再開放無効＋≤ 2.5 ft-lbf 低速閉扉）、`UNLOCKING` 中の `requestClose()` バグ修正、非接触 Electronic Detector を追加。 | 
| `[x]` | **F-20** | PR-C2 | Medium | Sim / 3D | 6940A/Spirator 独立自閉力学と 2040/TD74 COP 統一 | `door6970.js`, `landingFixtures.js`, `carSlingAndCab.js` | 各階乗場戸に独立した開度・ラッチ・Spirator ばね復元トルクを持たせ、クラッチ離脱時の自閉・再施錠を再現。2040/TD74 の 60 Hz 脈流シマーと点弧モデルを COP・乗場双方へ統一。 | 

### Phase D：3D 機構・意匠・ライティングの L3 高精細化

| 状態 | ID | PR | 重要度 | 領域 | 項目名 | 対象ファイル | 現在の簡略化と実物再現要件 | 
| ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | 
| `[x]` | **F-21** | PR-D1 | High | 3D | 機械室 L3 機構ディテール拡充 | `otis72Machine.js`, `materials.js`, `controller69UA.js`, `selector6850BJ.js`, `governorTypeF.js`, `machineRoom/index.js` | #72 の半円 **U 溝シーブ**修正・手動ブレーキ解放レバー・BS・タコジェネレーター・ガラス油面計、69UA 背面（銅ブスバー・碍子・配線ハーネス・端子台・ヒューズ・整流器）、6850BJ（下部スプロケット・駆動チェーン・マスターフロア赤印・TS 箱）、Type F（床スリーブ・手動リセット・鉛封印）、主幹断路器・床ケーブルトラフを追加。 | 
| `[x]` | **F-22** | PR-D1 | High | 3D | 昇降路・ピット L3 機構ディテール拡充 | `roping2to1.js`, `guideRails.js`, `pitEquipment.js`, `hoistwayShaft.js`, `counterweight.js`, `carSlingAndCab.js` | 2:1 ロープガード＆円弧巻付、デッドエンド螺旋ばね＆ウェッジソケット、5 m フィッシュプレート＆クリップ＆デバイダビーム（`InstancedMesh`）、FGC リフトロッド・レリーシングキャリア・SOS 箱、6261C 鋳造ロッカーアーム、CWT ガード柵、下部ピットストップスイッチ、ケージ灯、サンプポンプ、カテナリ式テールコード、縦貫ワイヤウェイ＆切替式ファシアを追加。 | 
| `[x]` | **F-23** | PR-D2 | High | 3D | かご安全装備（トゥガード・非常口・安全柵）と内装 | `carSlingAndCab.js` | 高さ 1,220 mm トゥガード（エプロン）、クロスヘッドデータプレート、上部非常脱出口ハッチ、かご上安全柵・作業灯・GFCI、内装ディテール（キックプレート・壁パネル目地・拡散天井格子・換気扇・床タイル・積載銘板・検査証額縁）を追加。 | 
| `[x]` | **F-24** | PR-D2 | High | 3D | 6970A 伝達機構と乗場敷居・ハンガー・非常解錠穴 | `door6970A.js`, `landingFixtures.js` | 6970A の V ベルト・左扉同期リンク・カムスイッチ箱・GS 筐体、乗場の溝付き敷居・6178A フラットトラック・3-1/4 in ローラー・アップスラスト・ボトムギブ・三方枠・ゴムアストラル・非常解錠キーホールを追加。 | 
| `[x]` | **F-25** | PR-D2 | High | 3D | COP・1F 消防盤・照明コントラスト・PBR 質感 | `carSlingAndCab.js`, `landingFixtures.js`, `verticalSliceScene.js`, `materials.js` | COP に開/閉・赤 E-Stop・Alarm・電話・キースイッチ群・階数刻印、1F 乗場に Fire Recall Phase I スイッチ＆表示灯、2F–10F HPI を追加。かご内暖色照明・機械室照明・プロシージャル `bumpMap`/`roughnessMap`・画質設定連動シャドウを導入。 | 

### Phase E：実機運転モード・故障試験・3D 直接操作拡充

| 状態 | ID | PR | 重要度 | 領域 | 項目名 | 対象ファイル | 現在の簡略化と実物再現要件 | 
| ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | 
| `[x]` | **F-26** | PR-E1 | High | Ops / Sim | 消防運転（Phase I/II）・独立運転・MG 自動停止 | `elevatorSim.js`, `controller69UA.js`, `wardLeonard.js`, `telemetryHud.js` | ASME A17.1 2.27.3 準拠の Phase I（1F 呼び戻し）＆ Phase II（かご内手動運転）、独立運転（乗場呼び無視）、無負荷待機後の MG 自動停止＆次呼び時 Y-Δ 再始動を実装。 | 
| `[x]` | **F-27** | PR-E1 | High | Ops / Sim | 実機準拠の故障注入（Fault Injection）サンドボックス | `elevatorSim.js`, `safetySystem.js`, `wardLeonard.js`, `telemetryHud.js` | スーサイド断線暴走、1LS/2LS 不作動、任意階の Drop/Lunar Key 非常解錠（DL 開放）、6850BJ テープ破断（TS 開放）、OL サーマル遮断を UI から注入・検証可能にする。 | 
| `[x]` | **F-28** | PR-E1 | Medium | Ops / Sim | 実機準拠の FGC・調速機復旧手順モード | `elevatorSim.js`, `safetySystem.js`, `telemetryHud.js` | ワンクリック即リセットとは別に「点検モードで微速上昇してウェッジを解放→機械室ガバナー手動リセット」という実機復旧シーケンスを実装。 | 
| `[x]` | **F-29** | PR-E1 | Medium | UX / 3D | 新規 3D 機器の直接レイキャスト操作連携 | `interactionDispatcher.js`, `telemetryHud.js`, `scene/*` | COP 開/閉・E-Stop・キースイッチ、1F Fire Recall、主幹断路器、手動ブレーキ解放レバー、ガバナー手動リセット、下部ピットストップを 3D クリック操作へ統合。 | 

## 4. 各 PR のテスト計画と受け入れ基準（DoD）

### PR-A1（SSOT 統一 & 安全回路厳密化）

* **追加自動テスト**: `specs` と `sim` / `scene` の L7S・2:1 オフセット一致検証、非着床階 DL 開放時の走行阻止、GS 単独開放時の走行阻止、空車上昇過速（> 563 fpm）時の OS トリップ、`TS` / `OL` ラッチ開放時の安全回路遮断。

* **実機確認**: 通常 1F–10F 往復と既存 4 モードが従来通り動作し、Snapshot Contract テストが全件パスすること。

### PR-A2（1LS/2LS・CWT 緩衝器・Type B FGC）

* **追加自動テスト**: 1LS/2LS 進入時の強制速度クランプ検証、最上階オーバートラベル時の CWT 緩衝器圧縮＆ 3 in スイッチ作動、緩衝器復帰時間（指数減衰）とスイッチラッチ保持、FGC レリーシングキャリア遅延＆独立 SOS 遮断＆ ASME 20–68 in 停止距離検証。

* **実機確認**: ピット視点で CWT 緩衝器プランジャーの沈み込みとスイッチ点灯が確認でき、過速試験時に FGC 連鎖が滑らかに動くこと。

### PR-B1（Spatial Audio & 実機サウンド）

* **追加自動テスト**: ゾーン別ゲイン／カットオフ計算の純粋関数テスト（機械室 vs かご内 vs 1F ロビー）、`ElevatorAudioEngine` の `src/sim/` 非依存ガードレール維持、ナッジングブザー・継ぎ目音トリガーのモック検証。

* **実機確認**: カメラプリセット切替で機械室 MG 音と 1F チャイムの聴こえ方が明確に変わり、高速走行時に風切音と 5 m 周期のレール継ぎ目音が自然に鳴ること。

### PR-C1（Ward-Leonard & 69UA 電気ダイナミクス）

* **追加自動テスト**: 1F 停止・ドア開中の荷重 0→1,588 kg 変化でロープ弾性沈下→LU 再レベリング完了検証、界磁熱ドリフトによる抵抗増加検証、BS 解放前の励磁インターロック検証、MG セット Y-Δ トルク曲線・突入電流検証、離散ステップ減速での全階着床精度検証。

* **実機確認**: テレメトリ HUD で界磁温度・再レベリング・発進時のスピードハンプが観測でき、既存 1F→10F→1F サイクルが安定着床すること。

### PR-C2（トラクションスリップ & 6970A/6940A ドア力学）

* **追加自動テスト**: Euler-Eytelwein $T_1/T_2 > e^{\mu\theta}$ でのスリップ発生検証、6970A 通常閉扉 KE ≤ 7.37 ft-lbf 検証、連続遮蔽でのナッジング移行（KE ≤ 2.5 ft-lbf）検証、`UNLOCKING` 中 `requestClose()` の正常遷移検証、Spirator 自閉復元テスト。

* **実機確認**: セーフティエッジを押し続けるとナッジングブザーが鳴り低速閉扉へ移行し、HUD にドア運動エネルギー（ft-lbf / J）が表示されること。

### PR-D1 & PR-D2（3D L3 高精細化 & PBR・照明）

* **追加自動テスト**: `scene.test.js` の SSOT 参照・Snapshot Contract・`src/sim/` 非依存チェック拡張、新規 3D グループの存在・InstancedMesh 適用チェック、起動ガードレール（`index.html` DOM 整合）通過。

* **実機確認**: 全カメラプリセット＋ガイドツアー 6 地点で部品干渉・貫通がなく、画質 Medium/High で 60 fps 圏内を維持し、かご内・機械室・1F ロビーの照明差と銘板可読性が確認できること。

### PR-E1（実機運転モード・故障注入・3D 操作拡充）

* **追加自動テスト**: 消防 Phase I 強制 1F 帰着＆呼びキャンセル、Phase II 手動運転、独立運転の乗場呼び無視、MG アイドル自動停止→次呼び Y-Δ 再始動、スーサイド断線暴走・Drop Key 非常解錠・実機 FGC 復旧手順の結合テスト、`stage4.test.js` の新規 `interactiveType` 網羅チェック。

* **実機確認**: 左パネル `試験・資料` タブと 3D 直接クリックの双方から全モード・故障注入・復旧手順が一気通貫で操作できること。

## 5. 想定リスクと回避策

| リスク | 発生フェーズ | 具体的な回避策 | 
| ----- | ----- | ----- | 
| 離散減速やロープ伸び導入による既存サイクルテスト破綻 | PR-C1 | 6850BJ カム位置・減速段と Micro-Drive ゲインをヘッドレス `sim.test.js` で先に収束チューニングしてから故障系を載せる。 | 
| 3D 部品増によるドローコール増大・FPS 低下 | PR-D1 / D2 | フィッシュプレート・ボルト・ブスバー等の繰り返し部材は徹底して `InstancedMesh` 化し、シャドウは `QUALITY_MODES` の High のみ有効化する。 | 
| 故障注入・運転モード追加による UI の肥大化 | PR-E1 | 左パネル `試験・資料` タブ内に `<details>` で折りたたみ収納し、通常の `運転` タブの視認性を維持する。 | 
| 公開一次資料にない個別寸法・内部定数の扱い | 全 Phase | 未確認値（6850BJ パイプレートの厳密な歯数・69UA 全リレー記号表など）は `src/specs/` に `status: 'estimated'` と根拠メモを明記して隔離し、後日一次資料入手時に 1 箇所で差し替え可能にする。 | 

## 6. 主な一次資料・規定リファレンス

* **Ward-Leonard / 69UA / ブレーキ / スーサイド回路**: [Elevator World Apr 2007 (EW0407)](https://www.elevatorbooks.com/wp-content/uploads/2019/02/EW0407.pdf)

* **ダブルラップ U 溝・ロープ仕様**: [Kinetek Elevator Component Solutions](https://www.scribd.com/document/873005961/Kinetek-Component-Solution) / [Wirerope Works EL_TB_05](https://www.wireropeworks.com/pdf/EL_TB_05.pdf) / [Elevator World Feb 2018](https://beta.elevatorbooks.com/wp-content/uploads/2019/02/EW0218.pdf)

* **Otis 6850 セレクター**: [6850 Selector Manual](https://www.scribd.com/document/598529598/6850-Selector)

* **ASME A17.1 安全規定（緩衝器・FGC・消防運転・ドア運動エネルギー）**: [ASME A17.1 Handbook](https://www.asme.org/getmedia/2a9f8948-649e-4cb6-918e-a839893f574d/35951.pdf) / [Elevator World: Type B Safety Stopping](https://elevatorworld.com/article/a17-b44-type-b-safety-stopping-part-one/) / [Elevator World: Elevator Door Force](https://elevatorworld.com/article/elevator-door-force/) / [ASME A17.1 2.27.3 Firefighters' Service](https://allstarce.com/wp-content/uploads/2015/08/2007-ASME-SAFETY-CODE-2.27.3-2.29.1.pdf)

* **Otis 6970A / 6940A / 6261C / 2040・TD74**: [SEES Otis Quick Locator Guide](https://www.seesinc.com/ecommerce/site/content/pdf/OTIS%20Section.pdf) / [ADAMS Elevator Otis Catalog](https://www.adamselevator.com/wp-content/uploads/ADAMS_Elevator_Otis.pdf) / [Lampes & Tubes: OTIS 2040 TD74](https://lampes-et-tubes.info/rs/rs041.php?l=e)