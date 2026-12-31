import { ElevatorSimulation } from './sim/elevatorSim.js';
import { VerticalSliceScene } from './scene/verticalSliceScene.js';
import { TelemetryHud } from './ui/telemetryHud.js';
import { ElevatorAudioEngine } from './audio/elevatorAudio.js';

const viewport = document.getElementById('viewport');
const sim = new ElevatorSimulation();
const sceneView = new VerticalSliceScene(viewport);
const audio = new ElevatorAudioEngine();
const hud = new TelemetryHud(sim, sceneView, audio);

let lastTs = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - lastTs) / 1000;
  lastTs = now;

  sim.update(dt);
  const snap = sim.getSnapshot();
  sceneView.syncFromSnapshot(snap);
  audio.update(snap);
  hud.update(snap);
}

requestAnimationFrame(animate);
