/**
 * Phase 6 Interactive 6-Stop Engineering Guided Tour for the Otis #72 Machine Elevator Simulator.
 * Pure metadata + state controller — strictly decoupled from src/sim/.
 */
export const GUIDED_TOUR_STOPS = [
  {
    id: 'machine72',
    cam: 'machine',
    title: '1/6 • Otis #72 直流ギアレス巻上機 (SPL 06-6912E)',
    detail:
      'φ30" 12溝の駆動綱車と半ピッチ軸ズレ配置のφ28" そらせ車による 2:1 ダブルラップ方式。240 V / 135 A / 127 RPM 直結直流電動機と鋳鉄製2段階電磁ブレーキを備えます。',
  },
  {
    id: 'controller69ua',
    cam: 'controller',
    title: '2/6 • Otis 69UA リレー制御盤・6850BJ フロアセレクター・MGセット',
    detail:
      'ワードレオナード UMV 4段加速＋HS＋残留電圧消去（スイサイド回路 <1.5 V）、1,800 RPM Y-Δ始動 MGセット、6850BJ 同期フロアセレクター（パイプレート）、Type F 遠心調速機を搭載。',
  },
  {
    id: 'hoistwayCutaway',
    cam: 'cutaway',
    title: '3/6 • 10階建昇降路・ISO T形ガイドレール・2:1 ローピング',
    detail:
      '行程 32.4 m、φ1/2" 主ロープ 6本（ピッチ 5/8"）、かご側 ISO T140-1/B・おもり側 T127-2/B ガイドレール、オーバーバランス率 42.5% の22枚組つり合おもりを再現しています。',
  },
  {
    id: 'cartop6970a',
    cam: 'cartop',
    title: '4/6 • かご上設備: Otis 6970A ドア開閉機・6261C ローラーガイド',
    detail:
      '1/2 HP 直流モーター＋ハーモニッククランク（0〜170° 正弦波開閉）、6178A φ3-1/4" ハンガーローラー、3輪式 6261C ローラーガイド、かご上点検運転スイッチボックスを装備。',
  },
  {
    id: 'pit2220',
    cam: 'pit',
    title: '5/6 • ピット設備: Otis 2220 油圧緩衝器・張り車・ピット停止スイッチ',
    detail:
      '17インチ行程の Otis 2220 スプリングリターン油圧緩衝器（油面棒ゲージ・3インチ作動スイッチ付き）、コンペンロープ張り車、調速機張り車、操作可能なピットストップスイッチを配置。',
  },
  {
    id: 'lobby1f',
    cam: 'landing',
    title: '6/6 • 1F 乗場: Otis 2040/TD74 電子タッチボタン＆真鍮ロートダイヤル',
    detail:
      '指が触れるとネオン橙色に発光する冷陰極放電管（1Fは59×28 mmカットモデル）、φ6" スパイレーター連動の 6940A 2段階インターロック、半円形真鍮ロートダイヤル階床表示器を再現。',
  },
];

export class GuidedTourController {
  constructor({ onStopChange, intervalSec = 7.5 }) {
    this.onStopChange = onStopChange;
    this.intervalSec = intervalSec;
    this.active = false;
    this.index = 0;
    this.elapsed = 0;
  }

  start() {
    this.active = true;
    this.index = 0;
    this.elapsed = 0;
    this._emit();
  }

  stop() {
    this.active = false;
    this.elapsed = 0;
    this._emit();
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
    return this.active;
  }

  next() {
    this.index = (this.index + 1) % GUIDED_TOUR_STOPS.length;
    this.elapsed = 0;
    this._emit();
  }

  prev() {
    this.index = (this.index - 1 + GUIDED_TOUR_STOPS.length) % GUIDED_TOUR_STOPS.length;
    this.elapsed = 0;
    this._emit();
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;
    if (this.elapsed >= this.intervalSec) {
      this.next();
    }
  }

  getCurrentStop() {
    return GUIDED_TOUR_STOPS[this.index];
  }

  _emit() {
    if (this.onStopChange) {
      this.onStopChange(this.active ? this.getCurrentStop() : null, this.active, this.index);
    }
  }
}
