import { ElevatorSimulation } from './sim/elevatorSim.js';
import { VerticalSliceScene } from './scene/verticalSliceScene.js';
import { TelemetryHud } from './ui/telemetryHud.js';
import { ElevatorAudioEngine } from './audio/elevatorAudio.js';
import { GuidedTourController } from './scene/guidedTour.js';
import { SpecLedgerModal } from './ui/specLedgerModal.js';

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
