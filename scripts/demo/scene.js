// The scene behind docs/assets/demo.webp. render.py calls drawFrame(seconds)
// for every frame and takes a screenshot; nothing here runs on a clock.
//
// The nozzle's travel, the crash and "paper just grips" are drawn, not simulated.

import * as THREE from "three";

const WIDTH = 760;
const HEIGHT = 456;
const DURATION = 15.6;

const GREEN = "#35d96a";
const YELLOW = "#ffd02e";
const RED = "#ff4040";
const BACKGROUND = "#1b2127";
// In the order the step key goes through them.
const STEPS = [
  { label: "0.01", color: GREEN },
  { label: "0.1", color: YELLOW },
  { label: "1 mm", color: RED },
];

// Times in seconds on the story's own clock, see toStoryTime().
const INTRO_SECONDS = 2.6;
const TOUCHSCREEN_START = 1.5;
const PAD_START = 6.0;
const SCREEN_TAPS = [2.9, 3.9];
const CRASH_START = 3.95;
const CRASH_SECONDS = 0.32;
const STEP_KEY_PRESSES = [7.0, 7.8, 10.3];
const COARSE_DETENTS = [8.7, 9.15, 9.6];
const FINE_DETENTS = [11.1, 11.45, 11.8, 12.15, 12.5];
const ZOOM_START = 10.45;
const GRIP_START = 12.75;

const START_GAP_MM = 3.15;
const DEGREES_PER_DETENT = 18;

const byId = (id) => document.getElementById(id);
const clamp = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (time, start, seconds) => {
  const x = clamp((time - start) / seconds);
  return x * x * (3 - 2 * x);
};
const toStoryTime = (seconds) =>
  seconds < INTRO_SECONDS
    ? (seconds * TOUCHSCREEN_START) / INTRO_SECONDS
    : seconds - (INTRO_SECONDS - TOUCHSCREEN_START);

const scene = new THREE.Scene();
const renderer = createRenderer();
const perspective = new THREE.PerspectiveCamera(24, 1, 1, 4000);
const orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
perspective.up.set(0, 0, 1);
orthographic.up.set(0, 0, 1);

addLights();
// Cuts bed and paper just behind the nozzle, so the close-up shows them from the side.
const sectionPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -199.2);
const sectionMaterials = [];
const sectionCaps = [];
const bodies = await loadBodies();
bodies.light.material = new THREE.MeshBasicMaterial({ color: GREEN });
addFloor();

const BUTTONS = {
  0.1: [60, 190],
  1: [390, 190],
  10: [60, 450],
  50: [390, 450],
  up: [760, 190],
  down: [760, 450],
};
const BUTTON_WIDTH = 300;
const BUTTON_HEIGHT = 230;
const touchscreen = createTouchscreen();

const { ring, ripple } = createRing();
const turnArrow = createTurnArrow();
scene.add(ring, turnArrow);

for (const id of ["nozzle-eyes", "control-eyes"]) {
  byId(id).innerHTML =
    '<svg width="18" height="12" viewBox="0 0 18 12">' +
    '<path d="M1 6Q9-3 17 6Q9 15 1 6Z" fill="none" stroke="#14181d" stroke-width="1.8"/>' +
    '<circle cx="9" cy="6" r="2.7" fill="#14181d"/></svg>eyes here';
}

window.DURATION = DURATION;
window.drawFrame = drawFrame;
drawFrame(0);
window.ready = true;

function drawFrame(seconds) {
  const time = toStoryTime(seconds);
  const state = getState(time);
  moveMachine(state, time);
  drawMarkers(state, time);
  drawViews(state, time);
  drawTexts(state, time);
}

function getState(time) {
  const act = time < TOUCHSCREEN_START ? "intro" : time < PAD_START ? "touchscreen" : "pad";
  const state = { act, gap: START_GAP_MM, step: 0, knobDegrees: 0, lines: [], hasCrashed: false };
  if (act === "touchscreen") {
    state.gap = mix(START_GAP_MM, 0, clamp((time - CRASH_START) / CRASH_SECONDS));
    state.hasCrashed = time > CRASH_START + CRASH_SECONDS;
  }
  if (act === "pad") {
    state.step = STEP_KEY_PRESSES.filter((press) => time >= press).length % STEPS.length;
    for (const [detents, mm] of [[COARSE_DETENTS, 1], [FINE_DETENTS, 0.01]]) {
      for (const detent of detents) {
        const turned = ease(time, detent, 0.12);
        state.gap -= mm * turned;
        state.knobDegrees += DEGREES_PER_DETENT * turned;
        if (time >= detent + 0.08) state.lines.push(`jogpad Z -${mm} mm`);
      }
    }
  }
  return state;
}

function moveMachine(state, time) {
  const sinceCrash = time - CRASH_START;
  const shake = state.hasCrashed
    ? Math.sin(sinceCrash * 70) * 0.12 * Math.exp(-(sinceCrash - CRASH_SECONDS) * 7)
    : 0;
  const travel = new THREE.Matrix4().makeTranslation(shake, 0, state.gap);
  for (const name of ["gantry", "head"]) {
    bodies[name].matrix.copy(travel).multiply(bodies[name].userData.home);
  }
  // The knob turns counterclockwise for Z-.
  const turn = new THREE.Matrix4().makeRotationZ((state.knobDegrees * Math.PI) / 180);
  bodies.knob_c.matrix.copy(bodies.knob_c.userData.home).multiply(turn);
  const down = new THREE.Matrix4().makeTranslation(0, 0, -getStepKeyTravel(state, time));
  bodies.step_key.matrix.copy(bodies.step_key.userData.home).multiply(down);
  bodies.light.material.color.set(STEPS[state.step].color);
}

function getStepKeyTravel(state, time) {
  if (state.act !== "pad") return 0;
  const presses = STEP_KEY_PRESSES.map(
    (press) => ease(time, press - 0.12, 0.12) * (1 - ease(time, press + 0.12, 0.15)),
  );
  return 2 * Math.max(...presses);
}

function drawMarkers(state, time) {
  ring.visible = false;
  turnArrow.visible = false;
  if (state.act === "touchscreen") {
    const position = getButtonPosition("1", 150, 250)
      .lerp(getButtonPosition("0.1"), ease(time, TOUCHSCREEN_START + 0.1, 0.6))
      .lerp(getButtonPosition("10"), ease(time, 2.45, 0.35))
      .lerp(getButtonPosition("down"), ease(time, 3.25, 0.45));
    placeMarker(ring, bodies.display, position, 1.25 * getTapScale(time, SCREEN_TAPS));
    const isTapped = (tap, seconds) => time > tap - 0.02 && time < tap + seconds;
    drawTouchscreen(
      time > SCREEN_TAPS[0] ? "10" : "0.1",
      isTapped(SCREEN_TAPS[0], 0.2) ? "10" : isTapped(SCREEN_TAPS[1], 0.25) ? "down" : "",
    );
    return;
  }
  drawTouchscreen("0.1", "");
  if (state.act !== "pad") return;
  const isTurning = (time > 8.3 && time < 10) || (time > 10.7 && time < GRIP_START);
  const isOnStepKey = time < 8.3 || (time >= 10 && time < 10.7);
  if (isTurning) {
    const angle = ((state.knobDegrees % DEGREES_PER_DETENT) * Math.PI) / 180 + 0.3;
    placeMarker(turnArrow, bodies.pad, new THREE.Vector3(40.5, -102.3, 30.2), 1, angle);
  } else if (isOnStepKey) {
    const position = new THREE.Vector3(-20, -36.5, 21.6 - getStepKeyTravel(state, time));
    placeMarker(ring, bodies.pad, position, 1.28 * getTapScale(time, STEP_KEY_PRESSES));
  }
}

function placeMarker(marker, body, position, scale, angle = 0) {
  marker.visible = true;
  marker.matrix
    .copy(body.userData.home)
    .multiply(new THREE.Matrix4().makeTranslation(position.x, position.y, position.z))
    .multiply(new THREE.Matrix4().makeRotationZ(angle))
    .multiply(new THREE.Matrix4().makeScale(scale, scale, 1));
}

function getTapScale(time, taps) {
  let pressed = 0;
  ripple.material.opacity = 0;
  for (const tap of taps) {
    pressed = Math.max(pressed, ease(time, tap - 0.15, 0.13) * (1 - ease(time, tap + 0.08, 0.15)));
    const spread = (time - tap) / 0.45;
    if (spread > 0 && spread < 1) {
      ripple.material.opacity = 1 - spread;
      ripple.scale.setScalar(1 + spread * 0.9);
    }
  }
  return 1 - 0.28 * pressed;
}

// Height of the close-up in mm, and how far its centre is above the paper's underside.
function getCloseUp(state, time) {
  const zoom = state.act === "pad" ? ease(time, ZOOM_START, 0.55) : 0;
  return { span: mix(13, 1.7, zoom), center: mix(3.6, 0.42, zoom) };
}

function drawViews(state, time) {
  renderer.setScissor(0, 0, WIDTH, HEIGHT);
  renderer.setClearColor("#12161b");
  renderer.clear();
  if (state.act === "intro") {
    setSection(false);
    const k = ease(time, 0, TOUCHSCREEN_START);
    const target = new THREE.Vector3(88, 20, mix(112, 106, k));
    drawPerspective([12, 56, 736, 310], target, [-0.22, -1, 0.5], mix(385, 350, k));
    return;
  }
  const { span, center } = getCloseUp(state, time);
  const paperZ = bodies.paper.userData.home.elements[14];
  setSection(true);
  drawFromFront([12, 56, 362, 310], new THREE.Vector3(0, 199.2, paperZ + center), span);
  setSection(false);
  const right = [386, 56, 362, 310];
  if (state.act === "touchscreen") {
    drawPerspective(right, new THREE.Vector3(-88, -30, 111), [-0.05, -0.95, 0.62], 112);
  } else {
    drawPerspective(right, new THREE.Vector3(88, -103, 42), [-0.12, -0.62, 1], 158);
  }
}

function setSection(isCut) {
  for (const material of sectionMaterials) material.clippingPlanes = isCut ? [sectionPlane] : [];
  for (const cap of sectionCaps) cap.visible = isCut;
}

function drawFromFront(area, target, span) {
  const [, , width, height] = area;
  orthographic.top = span / 2;
  orthographic.bottom = -span / 2;
  orthographic.right = ((span / 2) * width) / height;
  orthographic.left = -orthographic.right;
  orthographic.position.set(target.x, target.y - 60, target.z);
  drawArea(area, orthographic, target);
}

function drawPerspective(area, target, direction, span) {
  const [, , width, height] = area;
  const distance = span / 2 / Math.tan((perspective.fov * Math.PI) / 360);
  perspective.aspect = width / height;
  perspective.near = Math.max(0.05, distance * 0.08);
  perspective.far = distance * 4 + 1500;
  perspective.position
    .set(...direction)
    .normalize()
    .multiplyScalar(distance)
    .add(target);
  drawArea(area, perspective, target);
}

function drawArea([x, y, width, height], camera, target) {
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  renderer.setViewport(x, HEIGHT - y - height, width, height);
  renderer.setScissor(x, HEIGHT - y - height, width, height);
  renderer.render(scene, camera);
}

function drawTexts(state, time) {
  const isIntro = state.act === "intro";
  const isTouchscreen = state.act === "touchscreen";
  const isPad = state.act === "pad";
  const isWatchingScreen = isTouchscreen && !state.hasCrashed;
  const show = (id, isVisible) => (byId(id).style.display = isVisible ? "" : "none");
  show("intro", isIntro);
  show("nozzle-panel", !isIntro);
  show("control-panel", !isIntro);
  show("crash", state.hasCrashed);
  show("grip", isPad && time > GRIP_START);
  show("nozzle-eyes", isPad);
  show("control-eyes", isWatchingScreen);
  show("nozzle-dim", isWatchingScreen);

  byId("tag").textContent = isTouchscreen ? "Touchscreen" : "jogpad";
  byId("tag").style.background = isTouchscreen ? "#8e2f2f" : "#1c7a41";
  byId("text").textContent = getCaption(state, time);
  byId("nozzle-panel").style.borderColor = state.hasCrashed
    ? "#d92d2d"
    : isPad
      ? "#f2f5f7"
      : "#2a323a";
  byId("control-panel").style.borderColor = isWatchingScreen ? "#f2f5f7" : "#2a323a";

  const { span, center } = getCloseUp(state, time);
  byId("layers").style.top = `${153 + (center / span) * 310 + 3}px`;
  byId("gap").innerHTML =
    `<small>nozzle to bed</small>${Math.max(0, state.gap).toFixed(2)} mm`;
  byId("steps").innerHTML = isPad ? `Step ${STEPS.map(toStepChip(state.step)).join("")}` : "";
  byId("lines").innerHTML = state.lines
    .slice(-2)
    .map((line) => `<div>${line}</div>`)
    .join("");
}

function toStepChip(activeStep) {
  return ({ label, color }, index) => {
    const style = index === activeStep ? `background:${color};color:#14181d` : "";
    return `<span style="${style}">${label}</span>`;
  };
}

function getCaption(state, time) {
  if (state.act === "intro") return "Keys and knobs you can feel, not a touchscreen";
  if (state.act === "touchscreen") {
    if (time < 2.45) return "Nothing to feel, so your eyes are on the glass";
    return state.hasCrashed ? "The nozzle digs into the bed" : "The finger slips to the next button";
  }
  if (time < 8.55) return "One key switches the step, the light shows which";
  if (time < 10.1) return "One detent is one step";
  if (time < 11) return "Smallest step for the last bit";
  return "One detent is one step, eyes stay on the nozzle";
}

function createRenderer() {
  const created = new THREE.WebGLRenderer({
    canvas: byId("gl"),
    antialias: true,
    preserveDrawingBuffer: true,
  });
  created.setPixelRatio(window.devicePixelRatio);
  created.setSize(WIDTH, HEIGHT);
  created.localClippingEnabled = true;
  created.setScissorTest(true);
  created.toneMapping = THREE.NoToneMapping;
  return created;
}

function addLights() {
  scene.background = new THREE.Color(BACKGROUND);
  scene.add(new THREE.HemisphereLight("#ffffff", "#59636d", 2.0));
  for (const [x, y, z, intensity] of [[-300, -500, 700, 1.9], [500, -300, 200, 0.7]]) {
    const light = new THREE.DirectionalLight("#fff", intensity);
    light.position.set(x, y, z);
    scene.add(light);
  }
}

function addFloor() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshBasicMaterial({ color: BACKGROUND }),
  );
  floor.position.z = -1;
  scene.add(floor);
}

async function loadBodies() {
  const model = await (await fetch("model.json")).json();
  const loaded = {};
  for (const body of model.bodies) {
    const { geometry, materials } = createBody(body, model.shapes[body.shape]);
    const mesh = addMesh(geometry, materials, body.matrix);
    mesh.userData.home = mesh.matrix.clone();
    loaded[body.name] = mesh;
    if (body.name === "bed" || body.name === "paper") {
      const color = body.name === "bed" ? "#4a6076" : "#ffffff";
      const capMaterial = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
      sectionCaps.push(addMesh(geometry, capMaterial, body.matrix));
      sectionMaterials.push(...materials, capMaterial);
    }
  }
  return loaded;
}

function addMesh(geometry, material, matrix) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  mesh.matrix.fromArray(matrix);
  scene.add(mesh);
  return mesh;
}

function createBody(body, shape) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(decode(shape.positions, Float32Array), 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(decode(shape.normals, Float32Array), 3));
  geometry.setIndex(new THREE.BufferAttribute(decode(shape.indices, Uint32Array), 1));
  const metalness = /6061|steel/.test(body.material ?? "") ? 0.15 : 0;
  const materials = [];
  const indexByColor = {};
  shape.faces.forEach((face, i) => {
    const color = body.faceColors?.[i] ?? face.color ?? body.color;
    if (!(color in indexByColor)) {
      indexByColor[color] = materials.length;
      materials.push(new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness }));
    }
    geometry.addGroup(face.first * 3, face.count * 3, indexByColor[color]);
  });
  return { geometry, materials };
}

function decode(base64, ArrayType) {
  return new ArrayType(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer);
}

function createTouchscreen() {
  const canvas = document.createElement("canvas");
  canvas.width = 1120;
  canvas.height = 760;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(108, 72),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  mesh.matrixAutoUpdate = false;
  mesh.matrix
    .copy(bodies.display.userData.home)
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, 1));
  scene.add(mesh);
  return { canvas, texture };
}

function drawTouchscreen(selected, tapped) {
  const { canvas, texture } = touchscreen;
  const context = canvas.getContext("2d");
  context.fillStyle = "#17212b";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textBaseline = "middle";
  context.textAlign = "center";
  context.fillStyle = "#dfe7ee";
  context.font = "600 72px Segoe UI";
  context.fillText("Move", 910, 95);
  context.textAlign = "left";
  context.fillStyle = "#a9b8c5";
  context.font = "600 52px Segoe UI";
  context.fillText("Step in mm", 60, 97);
  context.textAlign = "center";
  context.font = "700 110px Segoe UI";
  for (const [name, [x, y]] of Object.entries(BUTTONS)) {
    context.fillStyle = tapped === name ? "#ffffff" : selected === name ? "#2f8fe8" : "#33414e";
    context.beginPath();
    context.roundRect(x, y, BUTTON_WIDTH, BUTTON_HEIGHT, 24);
    context.fill();
    context.fillStyle = tapped === name ? "#14181d" : "#fff";
    const label = { up: "Z ▲", down: "Z ▼" }[name] ?? name;
    context.fillText(label, x + BUTTON_WIDTH / 2, y + BUTTON_HEIGHT / 2 + 6);
  }
  texture.needsUpdate = true;
}

function getButtonPosition(name, offsetX = 0, offsetY = 0) {
  const [x, y] = BUTTONS[name];
  return new THREE.Vector3(
    ((x + BUTTON_WIDTH / 2 + offsetX) / 1120 - 0.5) * 108,
    (0.5 - (y + BUTTON_HEIGHT / 2 + offsetY) / 760) * 72,
    1,
  );
}

// Markers lie on top of everything; their dark outline is drawn below the white shape.
function createMarkerMesh(geometry, color, opacity = 1) {
  const material = new THREE.MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = color === "#ffffff" ? 6 : 5;
  return mesh;
}

function createRing() {
  const group = new THREE.Group();
  const outline = createMarkerMesh(new THREE.RingGeometry(8.4, 10.8, 48), "#12161b", 0.75);
  const circle = createMarkerMesh(new THREE.RingGeometry(9, 10.2, 48), "#ffffff");
  const wave = createMarkerMesh(new THREE.RingGeometry(9.2, 10.2, 48), "#ffffff", 0);
  group.add(outline, circle, wave);
  group.matrixAutoUpdate = false;
  return { ring: group, ripple: wave };
}

function createTurnArrow() {
  const group = new THREE.Group();
  for (const [border, color, opacity] of [[1.6, "#12161b", 0.7], [0, "#ffffff", 1]]) {
    const arc = new THREE.RingGeometry(
      20.5 - border / 2, 23 + border / 2, 64, 1, -0.6 - border * 0.02, 2.6 + border * 0.04,
    );
    const head = new THREE.Shape();
    head.moveTo(-5 - border, -1 - border / 2);
    head.lineTo(5 + border, -1 - border / 2);
    head.lineTo(0, 8 + border);
    const tip = createMarkerMesh(new THREE.ShapeGeometry(head), color, opacity);
    tip.position.set(Math.cos(2) * 21.75, Math.sin(2) * 21.75, 0);
    tip.rotation.z = 2;
    group.add(createMarkerMesh(arc, color, opacity), tip);
  }
  group.matrixAutoUpdate = false;
  return group;
}
