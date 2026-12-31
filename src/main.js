import { ElevatorSimulation } from './sim/elevatorSim.js';
import { VerticalSliceScene } from './scene/verticalSliceScene.js';
import { TelemetryHud } from './ui/telemetryHud.js';
import { ElevatorAudioEngine } from './audio/elevatorAudio.js';
import { GuidedTourController } from './scene/guidedTour.js';
import { SpecLedgerModal } from './ui/specLedgerModal.js';
import { dispatchInteractiveAction, formatInteractiveLabel } from './ui/interactionDispatcher.js';

const viewport = document.getElementById('viewport');
const sim = new ElevatorSimulation();
const sceneView = new VerticalSliceScene(viewport);
const audio = new ElevatorAudioEngine();
const specModal = new SpecLedgerModal();

let hud = null;
const tour = new GuidedTourController({
  intervalSec: 7.5,
  onStopChange: (stop, active) => {
    if (hud) hud.updateTourBanner(stop, active);
    if (active && stop) {
      sceneView.setCameraPreset(stop.cam, sim.getSnapshot().mechanics.carY, true);
      if (hud) hud.highlightCameraButton(stop.cam);
    }
  },
});

hud = new TelemetryHud(sim, sceneView, audio, tour, specModal);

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

let lastTs = performance.now();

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
  sceneView.syncFromSnapshot(snap);
  audio.update(snap);
  hud.update(snap);
}

requestAnimationFrame(animate);
