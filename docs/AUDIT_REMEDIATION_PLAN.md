# Otis #72 Elevator Simulator — 6-Track Audit Remediation Plan (`A-01`..`A-45`)

**Baseline**: `main` @ `c2988b9` (62/62 tests PASS, 29/29 `FIDELITY_PLAN.md` items merged)  
**Goal**: Eliminate all 45 verified bugs, deadlocks, 3D geometry/raycast defects, dead code, HUD mismatches, and test-quality gaps identified in the 6-track audit without regressions.

---

## PR Roadmap

| PR | Scope | Items | Status |
| :--- | :--- | :--- | :--- |
| **PR-Fix-1** | `src/sim/`, `src/specs/` — Core physics, safety interlocks, door state machine, reset hygiene | `A-01`..`A-12` | `[x]` DONE |
| **PR-Fix-2** | `verticalSliceScene.js` (Raycast), `src/ui/`, `src/audio/`, `index.html` — 3D click recovery, HUD sync, Audio lifecycle | `A-13`..`A-19` | `[ ]` PENDING |
| **PR-Fix-3** | `src/scene/machineRoom/`, `src/scene/hoistway/` (roping/CWT) — PBR maps, 2:1 rope alignment, 6850BJ, shadows, fascia | `A-20`..`A-25` | `[ ]` PENDING |
| **PR-Fix-4** | `src/scene/carLanding/`, `hoistwayShaft.js` (sills), `guidedTour.js`, `gltfExporter.js` — Door gap/cam, Z-fighting, fixtures, camera | `A-26`..`A-33` | `[ ]` PENDING |
| **PR-Fix-5** | `src/` minor polish, `tests/auditContracts.test.js`, `docs/` — Behavioral/contract tests & remaining LOW items | `A-34`..`A-45` | `[ ]` PENDING |

---

## Itemized Remediation Ledger (`12 / 45` Completed)

### PR-Fix-1: Sim, Safety, Door & SSOT (`A-01`..`A-12`)
- [x] **A-01** `[CRITICAL]` Fix `door6970.js` `LOCKING`↔`CLOSING` infinite livelock when `allowOpen=false` (`UNLOCKING` → `LOCKING` directly).
- [x] **A-02** `[HIGH]` Derive CWT buffer `maxY` from SSOT 17 in stroke in `mechanics.js` to eliminate 11.9 cm over-compression / 3D penetration.
- [x] **A-03** `[HIGH]` Gate `INSPECTION` mode `insSafe` & `mgRunCmd` on buffer switches, governor trips, FGC/SOS, E-Stop, and OL (allow UP creep only during `WEDGE_RELEASE_NEEDED`).
- [x] **A-04** `[HIGH]` Allow `FIRE_PHASE_1` recall to interrupt active travel away from recall floor and suppress door opening at intermediate floors.
- [x] **A-05** `[HIGH]` Pass `mainDisconnectOpen` into `syncAuxiliaryRelays()` (drop `P`/`SF`/`PR`) and decouple `manualBrakeReleased` mechanical lift from electrical solenoid coil current.
- [x] **A-06** `[HIGH]` Unify reset/test initialization so `resetSafety()`, `startBufferTest()`, and `startCwtBufferTest()` clear fault switches, oil contamination, and residual drive currents.
- [x] **A-07** `[MEDIUM]` Guard `ElevatorSimulation.update(frameDt)` against `NaN`/`Infinity` poisoning `accumulator`.
- [x] **A-08** `[MEDIUM]` Preserve `fgcStage = 'WEDGE_CLAMPED'` during authentic INS upward creep until `+0.08 m` wedge release completes.
- [x] **A-09** `[MEDIUM]` Prevent `DoorOperator6970A.setLandingLock(floor, true)` from reporting `DL` locked while landing door `openRatio > 0.01`.
- [x] **A-10** `[MEDIUM]` Fix traction slip direction sign and expose consistent sheave angular velocity (`getDriveOmegaRadS()` / `driveSheaveOmegaRadS`) under slip.
- [x] **A-11** `[MEDIUM]` Integrate MG rotor speed from Kloss torque vs load torque in `WYE_START` and `DELTA_RUN` without artificial 600 rpm/s floor.
- [x] **A-12** `[MEDIUM]` Replace duplicated magic numbers in `src/sim/` (`idleShutdownSec`, `ratedLoad`, `bufferMinY/MaxY`, `cwtTopOffsetM`) with SSOT references.

### PR-Fix-2: 3D Raycast, HUD & Audio Lifecycle (`A-13`..`A-19`)
- [ ] **A-13** `[CRITICAL]` Fix `_collectInteractiveMeshes()` to inherit `THREE.Group` `userData.interactiveType` onto child meshes (`mainDisconnect`, `manualBrakeRelease`, `govReset`, lower `pitStop`).
- [ ] **A-14** `[HIGH]` Align `telemetryHud.js` snapshot keys & enum labels (`lowerFinalLimitTripped || upperFinalLimitTripped`, `LOCKING`, full `PHASE_LABELS` & `TEST_MODE_LABELS`).
- [ ] **A-15** `[MEDIUM]` Add `GS`, `P`, `B1`, `PR`, `TS` to HUD `#relay-strip` and update `index.html` heading to 24 circuits.
- [ ] **A-16** `[MEDIUM]` Sync `.active` state on service mode & fault injection buttons and surface traction slip / `fgcStage` in HUD.
- [ ] **A-17** `[MEDIUM]` Distinguish COP E-Stop vs Top-of-Car E-Stop hover/toast labels in `interactionDispatcher.js`.
- [ ] **A-18** `[MEDIUM]` Catch `AudioContext.resume()` promise rejections and suspend context after mute fade-out.
- [ ] **A-19** `[MEDIUM]` Fix manual brake release drop-clunk suppression when `relays.BK` is false.

### PR-Fix-3: Machine Room & Hoistway 3D + PBR (`A-20`..`A-25`)
- [ ] **A-20** `[HIGH]` Wire `attachIndustrialPbrMaps(mats)` into machine room material initialization (`F-25`).
- [ ] **A-21** `[HIGH]` Align 2:1 hoist rope X coordinates (`-0.44 m` sheave axis) and `2 * pitch` groove spacing across hitches, wraps, and dynamic legs.
- [ ] **A-22** `[MEDIUM]` Align 6850BJ selector tape world `(X, Z)` across slab, unify upper/lower sprocket ratios, and animate drive chain.
- [ ] **A-23** `[MEDIUM]` Animate `discHandle` on main disconnect switch box from `snap.ops.mainDisconnectOpen`.
- [ ] **A-24** `[MEDIUM]` Expose `setFasciaVisible(visible)` on `VerticalSliceScene` and wire UI toggle.
- [ ] **A-25** `[MEDIUM]` Configure real `castShadow`/`receiveShadow` and full-shaft shadow camera frustum when `setQualityMode('high')` is active.

### PR-Fix-4: Car, Landing, Tour & glTF Export (`A-26`..`A-33`)
- [ ] **A-26** `[HIGH]` Reduce car-to-landing door Z gap to realistic ~35–45 mm clearance and align 6970A retiring cam vane with 6940A pick-up rollers.
- [ ] **A-27** `[HIGH]` Remove duplicate landing sills, jambs, and headers between `landingFixtures.js` and `hoistwayShaft.js` to eliminate Z-fighting.
- [ ] **A-28** `[MEDIUM]` Parent landing-door astragal to `leftLeaf` and add 6178A hanger brackets & rollers.
- [ ] **A-29** `[MEDIUM]` Lower `CrossheadDataPlate` flush onto crosshead beam and move 1F 2040 trigger tube clear of `rightPier`.
- [ ] **A-30** `[MEDIUM]` Fix 6970A V-belt tangent geometry and translate `DoorSyncLink_Left` with door motion.
- [ ] **A-31** `[MEDIUM]` Drive 1F Fire Recall jewel emissive, add 2F–10F HPI floor CanvasTexture displays, and enclose `COP_PhoneBox` within `copPanel`.
- [ ] **A-32** `[LOW]` Offset `cartop` camera preset outside landing slab footprint so it never clips slabs during travel.
- [ ] **A-33** `[LOW]` Wrap `gltfExporter.js` dynamic import and download in `try/catch` with localized error reporting.

### PR-Fix-5: Contract Tests, Remaining LOW Polish & Docs (`A-34`..`A-45`)
- [ ] **A-34** `[HIGH]` Add `tests/auditContracts.test.js` enforcing HUD enum parity, raycast mesh collection, PBR map usage, and headless 3D builder smoke tests.
- [ ] **A-35** `[LOW]` Update static rope tensions and zero `driveSheaveOmegaRadS` before early returns in `mechanics.js`.
- [ ] **A-36** `[LOW]` Clamp `dt / tau` in `wardLeonard.js` thermal updates.
- [ ] **A-37** `[LOW]` Clear `govOverspeedDir`/`fgcTripY`/`fgcStopDistanceM` in `SafetySystem.resetGovernorManual()` and `relays.OL` in `Controller69UA.resetFaults()`.
- [ ] **A-38** `[LOW]` Refine 1LS/2LS `HS` drop condition and make 6850BJ `slowdownCamStep` step `4` reachable relative to `targetFloor`.
- [ ] **A-39** `[LOW]` Improve `pickNextTarget()` hall-call direction preference, suppress auto-close dwell in `FIRE_PHASE_2`/`INDEPENDENT`, and expose `nudgingBuzzer` state.
- [ ] **A-40** `[LOW]` Initialize CWT at `topFloorY + 1.2`, sync isolation pad compression to toe guard/door leaves, hoist shared oil material, and unify 60 Hz neon RGB constant.
- [ ] **A-41** `[LOW]` Add `onended` disconnect cleanup to transient audio nodes and `Number.isFinite` guards in `spatialMixer.js`.
- [ ] **A-42** `[LOW]` Deduplicate `.mini-btn.active` in `styles.css`, add `100dvh` fallback, and add CWT buffer test trigger button in `index.html`.
- [ ] **A-43** `[LOW]` Add `FIRE_PHASE_2` and `setSuicideCircuitOpen(true)` assertions to `tests/prE1.test.js` and update stale "8 interactive" comments to 14.
- [ ] **A-44** `[LOW]` Clean up unused internal exports in `spatialMixer.js` / `building.js` / `units.js`.
- [ ] **A-45** `[LOW]` Sync `docs/FIDELITY_PLAN.md` (`StereoPannerNode`) and mark all `A-01`..`A-45` items complete.
