/**
 * Stage 4: 3D Direct Interaction Dispatcher & Label Formatter.
 * Pure JS (zero Three.js imports) so all 14 interactive 3D controls can be
 * verified headlessly in Node.js regression tests.
 */

export const INTERACTIVE_TYPES = [
  'carCall',
  'hallCall',
  'eStop',
  'insToggle',
  'insUp',
  'insDown',
  'pitStop',
  'safetyEdge',
  'doorOpen',
  'doorClose',
  'fireRecall',
  'mainDisconnect',
  'manualBrakeRelease',
  'govReset',
];

/**
 * Format a concise human-readable hover tooltip label for a 3D interactive target.
 * @param {object|null} payload
 * @returns {string}
 */
export function formatInteractiveLabel(payload) {
  if (!payload || !payload.interactiveType) return '';
  switch (payload.interactiveType) {
    case 'carCall':
      return `2040/TD74 COP ${payload.floor}F`;
    case 'hallCall':
      return `${payload.floor}F 乗場タッチボタン ${payload.dir > 0 ? '▲ UP' : '▼ DOWN'}`;
    case 'eStop':
      return payload.location === 'COP'
        ? 'COP かご内 非常停止ボタン (E-STOP)'
        : 'かご上 非常停止スイッチ (E-STOP)';
    case 'insToggle':
      return 'かご上 点検切替スイッチ (NORMAL / INS)';
    case 'insUp':
      return 'かご上 点検上昇ボタン (長押し / Hold)';
    case 'insDown':
      return 'かご上 点検下降ボタン (長押し / Hold)';
    case 'pitStop':
      return 'ピット ストップスイッチ (ASME A17.1)';
    case 'safetyEdge':
      return '6970A ドアセーフティシュー (閉扉反転)';
    case 'doorOpen':
      return 'COP 開扉ボタン (DOOR OPEN)';
    case 'doorClose':
      return 'COP 閉扉ボタン (DOOR CLOSE)';
    case 'fireRecall':
      return '1F 消防運転 Phase I 呼び戻しスイッチ';
    case 'mainDisconnect':
      return '機械室 主幹断路器 (MAIN DISCONNECT)';
    case 'manualBrakeRelease':
      return '#72 巻上機 手動ブレーキ解放レバー';
    case 'govReset':
      return 'Type F 調速機 手動リセットレバー';
    default:
      return '';
  }
}

/**
 * Dispatch a 3D raycast interaction onto the headless ElevatorSimulation kernel.
 *
 * @param {import('../sim/elevatorSim.js').ElevatorSimulation} sim
 * @param {object|null} payload - mesh.userData with interactiveType
 * @param {'click'|'down'|'up'|'cancel'} [phase='click']
 * @returns {{ handled: boolean, message: string|null, tone: 'ok'|'warn'|'alert' }}
 */
export function dispatchInteractiveAction(sim, payload, phase = 'click') {
  if (!sim || !payload || !payload.interactiveType) {
    return { handled: false, message: null, tone: 'ok' };
  }

  const snap = sim.getSnapshot();
  const type = payload.interactiveType;

  // Momentary hold-to-run TOC inspection buttons
  if (type === 'insUp' || type === 'insDown') {
    const dir = type === 'insUp' ? 1 : -1;
    if (phase === 'down') {
      if (snap.safety.testMode !== 'INSPECTION') {
        return {
          handled: true,
          message: '点検運転 (INS) スイッチを先にONにしてください',
          tone: 'warn',
        };
      }
      sim.setInspectionCommand(dir);
      return {
        handled: true,
        message: `かご上点検運転: ${dir > 0 ? '▲ 低速上昇中' : '▼ 低速下降中'}`,
        tone: 'ok',
      };
    }
    if (phase === 'up' || phase === 'cancel') {
      sim.setInspectionCommand(0);
      return {
        handled: true,
        message: snap.safety.testMode === 'INSPECTION' ? 'かご上点検運転: 停止' : null,
        tone: 'ok',
      };
    }
    return { handled: false, message: null, tone: 'ok' };
  }

  // All remaining controls act on click/tap
  if (phase !== 'click') {
    return { handled: false, message: null, tone: 'ok' };
  }

  switch (type) {
    case 'carCall': {
      const floor = Number(payload.floor);
      if (!Number.isFinite(floor)) return { handled: false, message: null, tone: 'ok' };
      if (snap.safety.testMode !== 'NORMAL') {
        return {
          handled: true,
          message: `現在 ${snap.safety.testMode} モードのため COP 呼びは無効です`,
          tone: 'warn',
        };
      }
      sim.pressCarCall(floor);
      return {
        handled: true,
        message: `COP 2040/TD74: ${floor}F 登録`,
        tone: 'ok',
      };
    }

    case 'hallCall': {
      const floor = Number(payload.floor);
      const dir = payload.dir > 0 ? 1 : -1;
      if (!Number.isFinite(floor)) return { handled: false, message: null, tone: 'ok' };
      if (snap.safety.testMode !== 'NORMAL') {
        return {
          handled: true,
          message: `現在 ${snap.safety.testMode} モードのため乗場呼びは無効です`,
          tone: 'warn',
        };
      }
      sim.pressHallCall(floor, dir);
      return {
        handled: true,
        message: `${floor}F 乗場呼び登録 (${dir > 0 ? '▲ UP' : '▼ DOWN'})`,
        tone: 'ok',
      };
    }

    case 'eStop': {
      const next = !snap.controller.eStop;
      sim.setEmergencyStop(next);
      return {
        handled: true,
        message: next
          ? 'かご上非常停止スイッチ: 作動 (安全回路開放)'
          : 'かご上非常停止スイッチ: 解除 (安全回路復帰)',
        tone: next ? 'alert' : 'ok',
      };
    }

    case 'insToggle': {
      const nextIns = snap.safety.testMode !== 'INSPECTION';
      sim.setInspectionMode(nextIns);
      return {
        handled: true,
        message: nextIns
          ? 'かご上点検運転 (INS): ON — ▲/▼長押しで低速移動'
          : 'かご上点検運転 (INS): OFF (通常運転へ復帰)',
        tone: nextIns ? 'warn' : 'ok',
      };
    }

    case 'pitStop': {
      const nextOpen = !snap.safety.pitStopOpen;
      sim.setPitStopSwitch(nextOpen);
      return {
        handled: true,
        message: nextOpen
          ? 'ピットストップスイッチ: 開放 (SAFETY TRIP)'
          : 'ピットストップスイッチ: 復帰 (CLOSED)',
        tone: nextOpen ? 'alert' : 'ok',
      };
    }

    case 'safetyEdge': {
      const reversed = sim.triggerDoorSafetyEdge();
      return {
        handled: true,
        message: reversed
          ? '6970A セーフティシュー作動 → 反転開扉'
          : '6970A セーフティシュー接触（閉扉中のみ反転）',
        tone: reversed ? 'warn' : 'ok',
      };
    }

    case 'doorOpen': {
      sim.requestDoorOpen();
      return { handled: true, message: 'COP: ドア開扉指令', tone: 'ok' };
    }

    case 'doorClose': {
      sim.requestDoorClose();
      return { handled: true, message: 'COP: ドア閉扉指令', tone: 'ok' };
    }

    case 'fireRecall': {
      const nextMode = snap.controller.serviceMode === 'FIRE_PHASE_1' ? 'NORMAL' : 'FIRE_PHASE_1';
      sim.setServiceMode(nextMode);
      return {
        handled: true,
        message: nextMode === 'FIRE_PHASE_1'
          ? '消防運転 Phase I 作動: 全呼び取消・1F 強制帰着'
          : '消防運転 Phase I 解除: 通常運転へ復帰',
        tone: nextMode === 'FIRE_PHASE_1' ? 'alert' : 'ok',
      };
    }

    case 'mainDisconnect': {
      const nextOpen = !Boolean(snap.ops && snap.ops.mainDisconnectOpen);
      sim.setMainDisconnectOpen(nextOpen);
      return {
        handled: true,
        message: nextOpen
          ? '主幹断路器: 開放 (全電源遮断)'
          : '主幹断路器: 投入 (電源復帰)',
        tone: nextOpen ? 'alert' : 'ok',
      };
    }

    case 'manualBrakeRelease': {
      const nextRel = !Boolean(snap.ops && snap.ops.manualBrakeReleased);
      sim.setManualBrakeReleased(nextRel);
      return {
        handled: true,
        message: nextRel
          ? '#72 手動ブレーキ解放レバー: 解放 (注意)'
          : '#72 手動ブレーキ解放レバー: 制動復帰',
        tone: nextRel ? 'warn' : 'ok',
      };
    }

    case 'govReset': {
      const ok = sim.resetGovernorManual();
      return {
        handled: true,
        message: ok
          ? 'Type F 調速機: 手動リセット完了'
          : '非常止めウェッジ把持中のため先に点検上昇で解放してください',
        tone: ok ? 'ok' : 'warn',
      };
    }

    default:
      return { handled: false, message: null, tone: 'ok' };
  }
}
