const WORLD_SIZE = 12000;
const ORIGIN = WORLD_SIZE / 2;
const HOME_RADIUS = 164;
const STONE_RADIUS = 38;
const MIN_SCALE = 0.35;
const MAX_SCALE = 1.5;
const MAX_STONES = 5;
const STONE_SCALE = 0.78;
const STONE_SPACING = 62;
const ASSET_VERSION = "stone-photo-2";

const viewport = document.querySelector("#viewport");
const world = document.querySelector("#world");
const stonesLayer = document.querySelector("#stonesLayer");
const notesLayer = document.querySelector("#notesLayer");
const claimLayer = document.querySelector("#claimLayer");
const previewLayer = document.querySelector("#previewLayer");
const trailLayer = document.querySelector("#trailLayer");
const stoneCount = document.querySelector("#stoneCount");
const zoomLevel = document.querySelector("#zoomLevel");
const addStoneButton = document.querySelector("#addStone");
const centerViewButton = document.querySelector("#centerView");
const clearMapButton = document.querySelector("#clearMap");

const stoneSprites = [
  { id: "stone-1", src: "assets/stone-1.svg", w: 86, h: 96 },
  { id: "stone-2", src: "assets/stone-2.svg", w: 108, h: 112 },
  { id: "stone-3", src: "assets/stone-3.svg", w: 95, h: 89 },
  { id: "stone-4", src: "assets/stone-4.svg", w: 79, h: 68 },
  { id: "stone-5", src: "assets/stone-5.svg", w: 102, h: 102 }
];

let scale = 1;
let pan = { x: 0, y: 0 };
let stones = [];
let draggingStone = null;
let nextStoneId = 1;
let noteIndex = 1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distanceFromHome(point) {
  return Math.hypot(point.x, point.y);
}

function screenToWorld(clientX, clientY) {
  const rect = viewport.getBoundingClientRect();
  return {
    x: (clientX - rect.left - pan.x) / scale - ORIGIN,
    y: (clientY - rect.top - pan.y) / scale - ORIGIN
  };
}

function applyTransform() {
  const rect = viewport.getBoundingClientRect();
  pan = {
    x: rect.width / 2 - ORIGIN * scale,
    y: rect.height / 2 - ORIGIN * scale
  };
  world.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${scale})`;
  zoomLevel.textContent = `${Math.round(scale * 100)}%`;
}

function centerView() {
  applyTransform();
}

function setElementWorldPosition(element, point) {
  element.style.left = `${ORIGIN + point.x}px`;
  element.style.top = `${ORIGIN + point.y}px`;
}

function randomHomePoint() {
  const maxRadius = HOME_RADIUS - STONE_RADIUS;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * maxRadius;
    const point = {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius
    };
    const hasRoom = stones.every((stone) => {
      return Math.hypot(stone.x - point.x, stone.y - point.y) >= STONE_SPACING;
    });

    if (hasRoom) {
      return point;
    }
  }

  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random()) * maxRadius;
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius
  };
}

function randomSprite() {
  const used = new Set(stones.map((stone) => stone.sprite.id));
  const available = stoneSprites.filter((sprite) => !used.has(sprite.id));
  const choices = available.length ? available : stoneSprites;
  return choices[Math.floor(Math.random() * choices.length)];
}

function createStone(point = randomHomePoint()) {
  if (stones.length >= MAX_STONES) {
    updateStats();
    return;
  }

  const sprite = randomSprite();
  const stone = {
    id: nextStoneId++,
    x: point.x,
    y: point.y,
    rotation: Math.round(Math.random() * 50 - 25),
    sprite,
    journey: null
  };

  const element = document.createElement("button");
  element.className = "stone";
  element.type = "button";
  element.dataset.stoneId = String(stone.id);
  element.setAttribute("aria-label", "roadmap stone");
  const width = Math.round(sprite.w * STONE_SCALE);
  const height = Math.round(sprite.h * STONE_SCALE);
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
  element.style.marginLeft = `${-width / 2}px`;
  element.style.marginTop = `${-height / 2}px`;
  element.style.transform = `rotate(${stone.rotation}deg)`;
  element.innerHTML = `<img src="${sprite.src}?v=${ASSET_VERSION}" alt="">`;
  setElementWorldPosition(element, stone);
  stonesLayer.appendChild(element);

  stone.element = element;
  stones.push(stone);
  updateStats();
}

function updateStats() {
  stoneCount.textContent = `${stones.length}/${MAX_STONES} stones`;
  addStoneButton.disabled = stones.length >= MAX_STONES;
}

function curveControls(start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const bend = clamp(length * 0.34, 40, 180);
  const nx = -dy / length;
  const ny = dx / length;
  const c1 = {
    x: start.x + dx * 0.26 + nx * bend,
    y: start.y + dy * 0.26 + ny * bend
  };
  const c2 = {
    x: start.x + dx * 0.72 + nx * bend * 0.42,
    y: start.y + dy * 0.72 + ny * bend * 0.42
  };

  return { c1, c2 };
}

function curvePath(start, end) {
  const { c1, c2 } = curveControls(start, end);
  return `M ${ORIGIN + start.x} ${ORIGIN + start.y} C ${ORIGIN + c1.x} ${ORIGIN + c1.y}, ${ORIGIN + c2.x} ${ORIGIN + c2.y}, ${ORIGIN + end.x} ${ORIGIN + end.y}`;
}

function areaPath(points) {
  if (points.length < 3) {
    return "";
  }

  const [first, ...rest] = points;
  const segments = [`M ${ORIGIN + first.x} ${ORIGIN + first.y}`];
  let start = first;

  rest.forEach((end) => {
    const { c1, c2 } = curveControls(start, end);
    segments.push(`C ${ORIGIN + c1.x} ${ORIGIN + c1.y}, ${ORIGIN + c2.x} ${ORIGIN + c2.y}, ${ORIGIN + end.x} ${ORIGIN + end.y}`);
    start = end;
  });

  segments.push("Z");
  return segments.join(" ");
}

function renderPreview(start, end) {
  previewLayer.innerHTML = "";
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", curvePath(start, end));
  path.setAttribute("marker-end", "url(#arrowHead)");
  previewLayer.appendChild(path);
}

function clearPreview() {
  previewLayer.innerHTML = "";
}

function addTrail(start, end) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", curvePath(start, end));
  path.setAttribute("marker-end", "url(#arrowHead)");
  trailLayer.appendChild(path);
  return path;
}

function updateStoneJourney(stone, start, end, trailPath) {
  const startsInside = distanceFromHome(start) <= HOME_RADIUS;
  const endsInside = distanceFromHome(end) <= HOME_RADIUS;

  if (startsInside && endsInside) {
    return;
  }

  if (startsInside && !endsInside) {
    stone.journey = {
      points: [start, end],
      paths: [trailPath]
    };
    return;
  }

  if (!stone.journey) {
    stone.journey = {
      points: [start],
      paths: []
    };
  }

  stone.journey.points.push(end);
  stone.journey.paths.push(trailPath);
}

function completeStoneJourney(stone) {
  if (!stone.journey || stone.journey.points.length < 3) {
    stone.journey = null;
    return;
  }

  const pathData = areaPath(stone.journey.points);
  if (pathData) {
    const claim = document.createElementNS("http://www.w3.org/2000/svg", "path");
    claim.setAttribute("d", pathData);
    claimLayer.appendChild(claim);
  }

  stone.journey.paths.forEach((path) => path.remove());
  stone.journey = null;
}

function createNote(point) {
  const note = document.createElement("textarea");
  note.className = "goal-note";
  note.placeholder = `Goal ${noteIndex++}`;
  note.style.left = `${ORIGIN + point.x + 34}px`;
  note.style.top = `${ORIGIN + point.y - 18}px`;
  notesLayer.appendChild(note);
  requestAnimationFrame(() => note.focus());
}

function animateStone(stone, from, to) {
  const startTime = performance.now();
  const duration = clamp(Math.hypot(to.x - from.x, to.y - from.y) * 1.3, 360, 1000);
  const returnsHome = distanceFromHome(from) > HOME_RADIUS && distanceFromHome(to) <= HOME_RADIUS;

  function step(now) {
    const progress = clamp((now - startTime) / duration, 0, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    stone.x = from.x + (to.x - from.x) * eased;
    stone.y = from.y + (to.y - from.y) * eased;
    stone.rotation += 2.4;
    setElementWorldPosition(stone.element, stone);
    stone.element.style.transform = `rotate(${stone.rotation}deg)`;

    if (progress < 1) {
      requestAnimationFrame(step);
      return;
    }

    stone.x = to.x;
    stone.y = to.y;
    setElementWorldPosition(stone.element, stone);

    if (returnsHome) {
      completeStoneJourney(stone);
    }

    if (distanceFromHome(to) > HOME_RADIUS) {
      createNote(to);
    }
  }

  requestAnimationFrame(step);
}

function findStone(id) {
  return stones.find((stone) => stone.id === id);
}

function beginStoneDrag(event, stone) {
  event.preventDefault();
  event.stopPropagation();
  stone.element.setPointerCapture(event.pointerId);
  stone.element.classList.add("is-dragging");
  draggingStone = {
    pointerId: event.pointerId,
    stone,
    start: { x: stone.x, y: stone.y },
    current: { x: stone.x, y: stone.y }
  };
}

function updateStoneDrag(event) {
  if (!draggingStone || draggingStone.pointerId !== event.pointerId) {
    return;
  }

  const pointer = screenToWorld(event.clientX, event.clientY);
  const dx = pointer.x - draggingStone.start.x;
  const dy = pointer.y - draggingStone.start.y;
  const length = Math.hypot(dx, dy);
  const power = clamp(length * 2.8, 0, 760);
  const angle = Math.atan2(dy, dx);
  const end = {
    x: draggingStone.start.x + Math.cos(angle) * power,
    y: draggingStone.start.y + Math.sin(angle) * power
  };

  draggingStone.current = end;
  renderPreview(draggingStone.start, end);
}

function finishStoneDrag(event) {
  if (!draggingStone || draggingStone.pointerId !== event.pointerId) {
    return;
  }

  const { stone, start, current } = draggingStone;
  stone.element.classList.remove("is-dragging");
  stone.element.releasePointerCapture(event.pointerId);
  clearPreview();

  if (Math.hypot(current.x - start.x, current.y - start.y) > 12) {
    const trailPath = addTrail(start, current);
    updateStoneJourney(stone, start, current, trailPath);
    animateStone(stone, start, current);
  }

  draggingStone = null;
}

function zoomAt(event) {
  event.preventDefault();
  const factor = event.deltaY > 0 ? 0.92 : 1.08;
  scale = clamp(scale * factor, MIN_SCALE, MAX_SCALE);
  applyTransform();
}

function clearMap() {
  stones = [];
  nextStoneId = 1;
  noteIndex = 1;
  stonesLayer.innerHTML = "";
  notesLayer.innerHTML = "";
  claimLayer.innerHTML = "";
  clearPreview();
  [...trailLayer.querySelectorAll(":scope > path")].forEach((path) => path.remove());
  createStone();
  createStone();
  createStone();
  updateStats();
}

stonesLayer.addEventListener("pointerdown", (event) => {
  const target = event.target.closest(".stone");
  if (!target) {
    return;
  }
  const stone = findStone(Number(target.dataset.stoneId));
  if (stone) {
    beginStoneDrag(event, stone);
  }
});

window.addEventListener("pointermove", (event) => {
  updateStoneDrag(event);
});

window.addEventListener("pointerup", (event) => {
  finishStoneDrag(event);
});

window.addEventListener("pointercancel", (event) => {
  finishStoneDrag(event);
});

viewport.addEventListener("wheel", zoomAt, { passive: false });

addStoneButton.addEventListener("click", () => createStone());
centerViewButton.addEventListener("click", centerView);
clearMapButton.addEventListener("click", clearMap);

window.addEventListener("resize", centerView);

centerView();
clearMap();
