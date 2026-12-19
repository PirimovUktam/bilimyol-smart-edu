import {
  RUNNER_JUMP_MS,
  RUNNER_PLAYER_HIT_AT,
  type RunnerItem,
  type RunnerState,
} from "./gameEngine";

export type RunnerPalette = {
  skyTop: string;
  skyBottom: string;
  horizon: string;
  planet: string;
  accent: string;
  road: string;
  roadLight: string;
};

const PALETTES: RunnerPalette[] = [
  {
    skyTop: "#090f2a",
    skyBottom: "#27316b",
    horizon: "#6674c7",
    planet: "#ffc78c",
    accent: "#8af5ed",
    road: "#10182f",
    roadLight: "#8af5ed",
  },
  {
    skyTop: "#10122e",
    skyBottom: "#452e71",
    horizon: "#bd72d6",
    planet: "#ffb2a0",
    accent: "#c7a3ff",
    road: "#17132f",
    roadLight: "#d3acff",
  },
  {
    skyTop: "#090f22",
    skyBottom: "#3c253f",
    horizon: "#f18b77",
    planet: "#ffd18e",
    accent: "#ffb58d",
    road: "#171725",
    roadLight: "#ffad8c",
  },
];

let backdropCache: {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  sector: number;
} | null = null;
const orderedItems: RunnerItem[] = [];

function sectorIndex(state: RunnerState): number {
  return Math.min(2, Math.floor(state.elapsedMs / 18_000));
}

function lanePosition(width: number, y: number, top: number, bottom: number, lane: number) {
  const depth = Math.max(0, Math.min(1.12, (y - top) / (bottom - top)));
  const halfWidth = width * (0.08 + depth * 0.4);
  return width / 2 + (lane - 1) * halfWidth * 0.66;
}

function laneDepth(width: number, y: number, top: number, bottom: number) {
  const depth = Math.max(0, Math.min(1.12, (y - top) / (bottom - top)));
  return width * (0.08 + depth * 0.4);
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RunnerState,
  time: number,
  reducedMotion: boolean,
  palette: RunnerPalette,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(0.7, palette.skyBottom);
  sky.addColorStop(1, palette.road);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  for (let index = 0; index < 54; index += 1) {
    const depth = 0.35 + (index % 5) * 0.16;
    const x = ((index * 137.5 + 31) % width);
    const drift = reducedMotion ? 0 : time * depth * 0.012;
    const y = (index * 83.1 + drift) % (height * 0.55);
    const twinkle = reducedMotion ? 0.72 : 0.48 + Math.sin(time * 0.002 + index * 1.9) * 0.2;
    const size = index % 11 === 0 ? 1.7 : 1;
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = index % 7 === 0 ? palette.accent : "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    if (index % 11 === 0) {
      ctx.globalAlpha = twinkle * 0.34;
      ctx.fillRect(x - 4, y - 0.5, 8, 1);
      ctx.fillRect(x - 0.5, y - 4, 1, 8);
    }
  }
  ctx.globalAlpha = 1;

  const planetX = width * 0.72;
  const planetY = height * 0.2;
  const planetRadius = Math.min(width, height) * 0.105;
  const planetGlow = ctx.createRadialGradient(
    planetX,
    planetY,
    planetRadius * 0.32,
    planetX,
    planetY,
    planetRadius * 2.3,
  );
  planetGlow.addColorStop(0, palette.planet + "62");
  planetGlow.addColorStop(1, palette.planet + "00");
  ctx.fillStyle = planetGlow;
  ctx.beginPath();
  ctx.arc(planetX, planetY, planetRadius * 2.3, 0, Math.PI * 2);
  ctx.fill();

  const sphere = ctx.createRadialGradient(
    planetX - planetRadius * 0.35,
    planetY - planetRadius * 0.4,
    planetRadius * 0.08,
    planetX,
    planetY,
    planetRadius,
  );
  sphere.addColorStop(0, "#fff0cd");
  sphere.addColorStop(0.38, palette.planet);
  sphere.addColorStop(1, "#a7659d");
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(planetX, planetY, planetRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(planetX, planetY);
  ctx.rotate(-0.23);
  ctx.strokeStyle = palette.accent + "88";
  ctx.lineWidth = Math.max(1, width * 0.002);
  ctx.beginPath();
  ctx.ellipse(0, 0, planetRadius * 1.55, planetRadius * 0.35, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const ridgeTop = height * 0.38;
  const ridge = ctx.createLinearGradient(0, ridgeTop, 0, height * 0.64);
  ridge.addColorStop(0, palette.horizon + "70");
  ridge.addColorStop(1, palette.skyBottom + "00");
  ctx.fillStyle = ridge;
  ctx.beginPath();
  ctx.moveTo(0, height * 0.45);
  for (let index = 0; index <= 12; index += 1) {
    const x = (width / 12) * index;
    const wave = Math.sin(index * 3.6 + sectorIndex(state) * 0.9) * height * 0.025;
    const y = height * (0.43 + (index % 3) * 0.024) + wave;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, height * 0.72);
  ctx.lineTo(0, height * 0.72);
  ctx.closePath();
  ctx.fill();
}

function drawRoad(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RunnerState,
  time: number,
  reducedMotion: boolean,
  palette: RunnerPalette,
) {
  const top = height * 0.35;
  const bottom = height * 1.08;
  const topHalf = width * 0.105;
  const bottomHalf = width * 0.49;
  const road = ctx.createLinearGradient(0, top, 0, height);
  road.addColorStop(0, palette.skyBottom + "22");
  road.addColorStop(0.38, palette.road);
  road.addColorStop(1, "#090d1b");
  ctx.fillStyle = road;
  ctx.beginPath();
  ctx.moveTo(width / 2 - topHalf, top);
  ctx.lineTo(width / 2 + topHalf, top);
  ctx.lineTo(width / 2 + bottomHalf, bottom);
  ctx.lineTo(width / 2 - bottomHalf, bottom);
  ctx.closePath();
  ctx.fill();

  const edgeGlow = ctx.createLinearGradient(0, top, 0, height);
  edgeGlow.addColorStop(0, palette.accent + "00");
  edgeGlow.addColorStop(0.32, palette.accent + "bb");
  edgeGlow.addColorStop(1, palette.accent + "00");
  ctx.strokeStyle = edgeGlow;
  ctx.lineWidth = Math.max(1, width * 0.003);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(width / 2 + side * topHalf, top);
    ctx.lineTo(width / 2 + side * bottomHalf, bottom);
    ctx.stroke();
  }

  ctx.save();
  ctx.setLineDash([height * 0.035, height * 0.03]);
  ctx.lineDashOffset = reducedMotion ? 0 : -(time % 520) * 0.055;
  ctx.strokeStyle = palette.roadLight + "90";
  ctx.lineWidth = Math.max(1, width * 0.0021);
  for (const divider of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(width / 2 + divider * topHalf / 3, top);
    ctx.lineTo(width / 2 + divider * bottomHalf / 3, bottom);
    ctx.stroke();
  }
  ctx.restore();

  const stride = reducedMotion ? 0 : (time % 900) / 900;
  for (let index = 0; index < 7; index += 1) {
    const depth = (index / 7 + stride) % 1;
    const y = top + depth * (bottom - top);
    const half = laneDepth(width, y, top, bottom) * 0.86;
    const alpha = 0.04 + depth * 0.1;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = palette.roadLight;
    ctx.fillRect(width / 2 - half, y, half * 2, Math.max(1, height * (0.001 + depth * 0.003)));
  }
  ctx.globalAlpha = 1;

  const horizonGlow = ctx.createRadialGradient(width / 2, top, 1, width / 2, top, width * 0.46);
  horizonGlow.addColorStop(0, palette.accent + "2a");
  horizonGlow.addColorStop(1, palette.accent + "00");
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, top - width * 0.16, width, width * 0.32);
  return { top, bottom };
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, time: number) {
  const glow = ctx.createRadialGradient(x, y, radius * 0.2, x, y, radius * 2.6);
  glow.addColorStop(0, "#fff5b5cc");
  glow.addColorStop(1, "#ffd96a00");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.0013);
  ctx.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const angle = -Math.PI / 2 + point * Math.PI / 5;
    const length = point % 2 === 0 ? radius : radius * 0.48;
    const px = Math.cos(angle) * length;
    const py = Math.sin(angle) * length;
    if (point === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = "#fff2a8";
  ctx.strokeStyle = "#fffdf1";
  ctx.lineWidth = Math.max(1, radius * 0.12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawAsteroid(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, id: number, time: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.00024 + id * 0.71);
  const rock = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, radius * 0.12, 0, 0, radius * 1.1);
  rock.addColorStop(0, "#c8b4d1");
  rock.addColorStop(0.45, "#766886");
  rock.addColorStop(1, "#332d48");
  ctx.beginPath();
  for (let point = 0; point < 9; point += 1) {
    const angle = point * Math.PI * 2 / 9;
    const wobble = 0.78 + ((point * 7 + id * 3) % 5) * 0.045;
    const px = Math.cos(angle) * radius * wobble;
    const py = Math.sin(angle) * radius * wobble;
    if (point === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = rock;
  ctx.fill();
  ctx.strokeStyle = "#f2d3ff80";
  ctx.lineWidth = Math.max(1, radius * 0.09);
  ctx.stroke();
  ctx.fillStyle = "#30283d80";
  ctx.beginPath();
  ctx.arc(-radius * 0.22, -radius * 0.08, radius * 0.17, 0, Math.PI * 2);
  ctx.arc(radius * 0.25, radius * 0.2, radius * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlanet(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, time: number) {
  const glow = ctx.createRadialGradient(x, y, radius * 0.55, x, y, radius * 2.8);
  glow.addColorStop(0, "#80d5ff55");
  glow.addColorStop(1, "#80d5ff00");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.23 + Math.sin(time * 0.0007) * 0.04);
  ctx.strokeStyle = "#c8a7ff";
  ctx.lineWidth = Math.max(1.5, radius * 0.19);
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.55, radius * 0.42, 0, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();

  const sphere = ctx.createRadialGradient(-radius * 0.38, -radius * 0.4, radius * 0.08, 0, 0, radius);
  sphere.addColorStop(0, "#effbff");
  sphere.addColorStop(0.35, "#78d8ec");
  sphere.addColorStop(0.72, "#5875cd");
  sphere.addColorStop(1, "#332e75");
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.97, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = "#d5fcff";
  ctx.lineWidth = Math.max(1, radius * 0.13);
  for (let band = -1; band <= 1; band += 1) {
    ctx.beginPath();
    ctx.ellipse(0, band * radius * 0.38, radius * 0.92, radius * 0.15, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = "#f3dbff";
  ctx.lineWidth = Math.max(1, radius * 0.07);
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.55, radius * 0.42, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.restore();
}

function drawBarrier(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = "#ff8bdd";
  ctx.shadowBlur = radius * 0.7;
  ctx.strokeStyle = "#ff9ce5";
  ctx.lineWidth = Math.max(2, radius * 0.17);
  ctx.beginPath();
  ctx.roundRect(-radius * 0.9, -radius * 1.15, radius * 1.8, radius * 2.3, radius * 0.42);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ffe6ff";
  ctx.lineWidth = Math.max(1, radius * 0.08);
  ctx.beginPath();
  ctx.moveTo(-radius * 0.82, -radius * 0.25);
  ctx.lineTo(radius * 0.82, -radius * 0.25);
  ctx.moveTo(-radius * 0.82, radius * 0.33);
  ctx.lineTo(radius * 0.82, radius * 0.33);
  ctx.stroke();
  ctx.restore();
}

function drawItem(
  ctx: CanvasRenderingContext2D,
  width: number,
  top: number,
  bottom: number,
  item: RunnerItem,
  time: number,
) {
  const y = top + item.progress * (bottom - top);
  const x = lanePosition(width, y, top, bottom, item.lane);
  const radius = Math.max(6, width * (0.012 + item.progress * 0.033));
  if (item.kind === "star") drawStar(ctx, x, y, radius, time);
  else if (item.kind === "planet") drawPlanet(ctx, x, y, radius * 1.12, time);
  else if (item.kind === "asteroid") drawAsteroid(ctx, x, y, radius * 1.2, item.id, time);
  else drawBarrier(ctx, x, y, radius * 1.35);
}

function drawRunner(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  top: number,
  bottom: number,
  state: RunnerState,
  visualLane: number,
  time: number,
  reducedMotion: boolean,
  palette: RunnerPalette,
) {
  const groundY = top + RUNNER_PLAYER_HIT_AT * (bottom - top);
  const y = groundY;
  const jumpPhase = 1 - state.jumpMs / RUNNER_JUMP_MS;
  const lift = state.jumpMs > 0 ? Math.sin(jumpPhase * Math.PI) * height * 0.14 : 0;
  const x = lanePosition(width, groundY, top, bottom, visualLane);
  const radius = Math.max(17, Math.min(34, width * 0.026));
  const flicker = reducedMotion ? 0.72 : 0.68 + Math.sin(time * 0.028) * 0.19;
  const visible = state.invulnerableMs <= 0 || Math.floor(time / 90) % 2 === 0;

  ctx.save();
  ctx.globalAlpha = visible ? 1 : 0.38;
  ctx.fillStyle = "#050913";
  ctx.globalAlpha *= 0.38;
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 1.34, radius * 1.05, radius * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = visible ? 1 : 0.38;

  const flame = ctx.createLinearGradient(x, y + radius * 0.65, x, y + radius * 2.1);
  flame.addColorStop(0, "#fff2b2");
  flame.addColorStop(0.32, "#ff9d70cc");
  flame.addColorStop(1, "#8af5ed00");
  ctx.globalAlpha *= flicker;
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(x - radius * 0.28, y + radius * 0.65);
  ctx.quadraticCurveTo(x - radius * 0.1, y + radius * 1.45, x, y + radius * (1.65 + flicker * 0.25));
  ctx.quadraticCurveTo(x + radius * 0.12, y + radius * 1.35, x + radius * 0.28, y + radius * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = visible ? 1 : 0.38;

  ctx.save();
  ctx.translate(x, y - lift);

  const halo = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 2.2);
  halo.addColorStop(0, palette.accent + "38");
  halo.addColorStop(1, palette.accent + "00");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 2.2, 0, Math.PI * 2);
  ctx.fill();

  const leftPage = ctx.createLinearGradient(-radius * 1.5, 0, 0, radius);
  leftPage.addColorStop(0, "#7786e9");
  leftPage.addColorStop(0.45, "#a9c8ff");
  leftPage.addColorStop(1, "#ecffff");
  ctx.beginPath();
  ctx.moveTo(-radius * 0.36, -radius * 0.25);
  ctx.lineTo(-radius * 1.42, radius * 0.55);
  ctx.quadraticCurveTo(-radius * 1.55, radius * 0.68, -radius * 1.34, radius * 0.84);
  ctx.lineTo(-radius * 0.39, radius * 0.61);
  ctx.closePath();
  ctx.fillStyle = leftPage;
  ctx.strokeStyle = "#e7ffff";
  ctx.lineWidth = Math.max(1, radius * 0.065);
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = radius * 0.42;
  ctx.fill();
  ctx.stroke();

  const rightPage = ctx.createLinearGradient(0, 0, radius * 1.5, radius);
  rightPage.addColorStop(0, "#eaffff");
  rightPage.addColorStop(0.5, "#9ac9ff");
  rightPage.addColorStop(1, "#7475dc");
  ctx.beginPath();
  ctx.moveTo(radius * 0.36, -radius * 0.25);
  ctx.lineTo(radius * 1.42, radius * 0.55);
  ctx.quadraticCurveTo(radius * 1.55, radius * 0.68, radius * 1.34, radius * 0.84);
  ctx.lineTo(radius * 0.39, radius * 0.61);
  ctx.closePath();
  ctx.fillStyle = rightPage;
  ctx.strokeStyle = "#e7ffff";
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Finlar kitob qanotlarining ustida chiqib, kemaga aniq raketa siluetini beradi.
  for (const side of [-1, 1]) {
    const fin = ctx.createLinearGradient(side * radius * 0.4, radius * 0.15, side * radius, radius * 0.9);
    fin.addColorStop(0, "#d9ffff");
    fin.addColorStop(0.48, palette.accent);
    fin.addColorStop(1, "#6575d0");
    ctx.beginPath();
    ctx.moveTo(side * radius * 0.39, radius * 0.2);
    ctx.lineTo(side * radius * 0.93, radius * 0.83);
    ctx.quadraticCurveTo(side * radius * 1.02, radius * 0.96, side * radius * 0.81, radius * 0.93);
    ctx.lineTo(side * radius * 0.38, radius * 0.72);
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.strokeStyle = "#eaffff";
    ctx.lineWidth = Math.max(1, radius * 0.055);
    ctx.fill();
    ctx.stroke();
  }

  ctx.strokeStyle = "#5266a5";
  ctx.globalAlpha *= 0.55;
  ctx.lineWidth = Math.max(1, radius * 0.05);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * radius * 0.56, radius * 0.27);
    ctx.quadraticCurveTo(side * radius * 0.96, radius * 0.36, side * radius * 1.18, radius * 0.59);
    ctx.stroke();
  }
  ctx.globalAlpha = visible ? 1 : 0.38;

  const hull = ctx.createLinearGradient(-radius * 0.52, -radius, radius * 0.5, radius);
  hull.addColorStop(0, "#ffffff");
  hull.addColorStop(0.42, "#d9f7ff");
  hull.addColorStop(1, "#8cb0ed");
  ctx.beginPath();
  ctx.moveTo(0, -radius * 1.48);
  ctx.quadraticCurveTo(radius * 0.2, -radius * 1.18, radius * 0.57, -radius * 0.08);
  ctx.lineTo(radius * 0.48, radius * 0.76);
  ctx.quadraticCurveTo(0, radius * 1.18, -radius * 0.48, radius * 0.76);
  ctx.lineTo(-radius * 0.57, -radius * 0.08);
  ctx.quadraticCurveTo(-radius * 0.2, -radius * 1.18, 0, -radius * 1.48);
  ctx.closePath();
  ctx.fillStyle = hull;
  ctx.strokeStyle = "#f4ffff";
  ctx.lineWidth = Math.max(1.5, radius * 0.1);
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = radius * 0.65;
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  const cockpit = ctx.createRadialGradient(-radius * 0.12, -radius * 0.55, 1, 0, -radius * 0.38, radius * 0.44);
  cockpit.addColorStop(0, "#f9ffff");
  cockpit.addColorStop(0.3, "#80f1f0");
  cockpit.addColorStop(1, "#5663a5");
  ctx.fillStyle = cockpit;
  ctx.beginPath();
  ctx.ellipse(0, -radius * 0.48, radius * 0.24, radius * 0.35, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1, radius * 0.055);
  ctx.stroke();

  const drawLearningPath = () => {
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.02);
    ctx.bezierCurveTo(radius * 0.04, radius * 0.16, -radius * 0.12, radius * 0.22, 0, radius * 0.4);
    ctx.bezierCurveTo(radius * 0.12, radius * 0.53, 0, radius * 0.57, 0, radius * 0.72);
  };
  ctx.lineCap = "round";
  drawLearningPath();
  ctx.strokeStyle = "#f3ffff";
  ctx.lineWidth = Math.max(2.5, radius * 0.2);
  ctx.stroke();
  drawLearningPath();
  ctx.strokeStyle = "#198d9a";
  ctx.lineWidth = Math.max(1.5, radius * 0.105);
  ctx.stroke();
  ctx.setLineDash([radius * 0.055, radius * 0.1]);
  ctx.strokeStyle = "#ff9d70";
  ctx.lineWidth = Math.max(1, radius * 0.035);
  ctx.beginPath();
  ctx.moveTo(0, radius * 0.08);
  ctx.lineTo(0, radius * 0.63);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = "butt";

  ctx.fillStyle = "#ffd48a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * radius * 0.4, radius * 0.56, radius * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

export function drawRunnerScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RunnerState,
  time: number,
  visualLane: number = state.lane,
  reducedMotion = false,
) {
  const sector = sectorIndex(state);
  const palette = PALETTES[sector];
  const cacheWidth = Math.max(1, Math.ceil(width));
  const cacheHeight = Math.max(1, Math.ceil(height));
  if (
    !backdropCache ||
    backdropCache.width !== cacheWidth ||
    backdropCache.height !== cacheHeight ||
    backdropCache.sector !== sector
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = cacheWidth;
    canvas.height = cacheHeight;
    const backdropContext = canvas.getContext("2d");
    if (backdropContext) {
      drawBackdrop(backdropContext, cacheWidth, cacheHeight, state, 0, true, palette);
      backdropCache = { canvas, width: cacheWidth, height: cacheHeight, sector };
    }
  }
  if (backdropCache) ctx.drawImage(backdropCache.canvas, 0, 0, width, height);
  else drawBackdrop(ctx, width, height, state, time, reducedMotion, palette);
  const { top, bottom } = drawRoad(ctx, width, height, state, time, reducedMotion, palette);
  orderedItems.length = 0;
  for (const item of state.items) orderedItems.push(item);
  orderedItems.sort((first, second) => first.progress - second.progress);
  for (const item of orderedItems) {
    drawItem(ctx, width, top, bottom, item, time);
  }
  drawRunner(ctx, width, height, top, bottom, state, visualLane, time, reducedMotion, palette);
}
