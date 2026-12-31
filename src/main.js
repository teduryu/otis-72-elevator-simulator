import { ElevatorSimulation } from './sim/elevatorSim.js';
import { VerticalSliceScene } from './scene/verticalSliceScene.js';
import { TelemetryHud } from './ui/telemetryHud.js';
import { ElevatorAudioEngine } from './audio/elevatorAudio.js';
import { GuidedTourController } from './scene/guidedTour.js';
import { SpecLedgerModal } from './ui/specLedgerModal.js';
import { dispatchInteractiveAction, formatInteractiveLabel } from './ui/interactionDispatcher.js';

const viewport = document.getElementById('viewport');
const sim = new ElevatorSimulation();
const audio = new ElevatorAudioEngine();
const specModal = new SpecLedgerModal();

function reportViewportError(title, err) {
  const detail = err instanceof Error ? err.message : String(err || '');
  if (typeof window !== 'undefined' && typeof window.__showViewportError === 'function') {
    window.__showViewportError(title, detail);
  }
  console.error(`[Otis #72] ${title}:`, err);
}

let sceneView = null;
try {
  sceneView = new VerticalSliceScene(viewport);
} catch (err) {
  reportViewportError('3Dビューポート (WebGL) を初期化できませんでした（運転シミュレーションとUIは利用可能です）', err);
}

let hud = null;
const tour = new GuidedTourController({
  intervalSec: 7.5,
  onStopChange: (stop, active) => {
    if (hud) hud.updateTourBanner(stop, active);
    if (active && stop) {
      if (sceneView) {
        sceneView.setCameraPreset(stop.cam, sim.getSnapshot().mechanics.carY, true);
      }
      if (hud) hud.highlightCameraButton(stop.cam);
    }
  },
});

hud = new TelemetryHud(sim, sceneView, audio, tour, specModal);
if (typeof window !== 'undefined') {
  window.__otis72Booted = true;
}

// Stage 4: Direct 3D Raycast Interaction Toast & Desktop Hover Tooltip
const toastEl = document.getElementById('interaction-toast');
const hoverEl = document.getElementById('hover-tooltip');
let toastTimer = null;

function showInteractionToast(message, tone = 'ok') {
  if (!toastEl || !message) return;
  toastEl.textContent = message;
  toastEl.classList.remove('hidden', 'tone-ok', 'tone-warn', 'tone-alert');
  toastEl.classList.add(`tone-${tone}`);
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2200);
}

if (sceneView && typeof sceneView.setInteractionCallbacks === 'function') {
  sceneView.setInteractionCallbacks({
    onInteract: (payload, phase) => {
      const result = dispatchInteractiveAction(sim, payload, phase);
      if (result.handled && result.message) {
        showInteractionToast(result.message, result.tone);
      }
    },
    onHover: (payload, clientX, clientY) => {
      if (!hoverEl) return;
      if (!payload) {
        hoverEl.classList.add('hidden');
        return;
      }
      const label = formatInteractiveLabel(payload);
      if (!label) {
        hoverEl.classList.add('hidden');
        return;
      }
      hoverEl.textContent = label;
      hoverEl.classList.remove('hidden');
      const tipW = hoverEl.offsetWidth || 260;
      hoverEl.style.left = `${Math.min(window.innerWidth - tipW - 20, Math.max(12, clientX))}px`;
      hoverEl.style.top = `${Math.max(40, clientY)}px`;
    },
  });
}

let lastTs = performance.now();
let sceneSyncFailed = false;

function animate(now) {
  requestAnimationFrame(animate);
  if (document.hidden) {
    lastTs = now;
    return;
  }
  const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
  lastTs = now;

  sim.update(dt);
  tour.update(dt);
  const snap = sim.getSnapshot();
  if (sceneView && !sceneSyncFailed) {
    try {
      sceneView.syncFromSnapshot(snap);
    } catch (err) {
      sceneSyncFailed = true;
      reportViewportError('3D描画の更新中にエラーが発生しました', err);
    }
  }
  const listener = sceneView && typeof sceneView.getAudioListener === 'function'
    ? sceneView.getAudioListener()
    : null;
  audio.update(snap, listener);
  hud.update(snap);
}

requestAnimationFrame(animate);
