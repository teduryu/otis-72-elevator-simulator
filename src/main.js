import { ElevatorSimulation } from './sim/elevatorSim.js';
import { VerticalSliceScene } from './scene/verticalSliceScene.js';
import { TelemetryHud } from './ui/telemetryHud.js';

const viewport = document.getElementById('viewport');
const sim = new ElevatorSimulation();
const sceneView = new VerticalSliceScene(viewport);
const hud = new TelemetryHud(sim, sceneView);

let lastTs = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - lastTs) / 1000;
  lastTs = now;

  sim.update(dt);
  const snap = sim.getSnapshot();
  sceneView.syncFromSnapshot(snap);
  hud.update(snap);
}

requestAnimationFrame(animate);
