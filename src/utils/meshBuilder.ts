import * as THREE from 'three';
import { PlacedItem, RoomConfig, WallOpening, WallSide } from '../types/space';
import { degToRad, getDoorLeaves, getRoomPolygon, isCustomPolygonRoom } from './geometry';

const CM_TO_M = 0.01;

function makeMat(color: string, roughness = 0.65, metalness = 0.08, opacity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    transparent: opacity < 1,
    opacity,
  });
}

function addBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(Math.max(0.005, w), Math.max(0.005, h), Math.max(0.005, d));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCyl(
  group: THREE.Group,
  rt: number,
  rb: number,
  h: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  segs = 18
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(Math.max(0.005, rt), Math.max(0.005, rb), Math.max(0.005, h), segs);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** Builds a detailed procedural 3D furniture/appliance mesh scaled accurately to item's W×H×D. */
export function buildFurnitureMesh(item: PlacedItem, isSelected = false, hasCollision = false): THREE.Group {
  const group = new THREE.Group();
  group.userData = { kind: 'item', id: item.id };

  const w = item.width * CM_TO_M;
  const h = item.height * CM_TO_M;
  const d = item.depth * CM_TO_M;

  const mainMat = makeMat(item.color || '#cbd5e1', 0.6, 0.08);
  const accentMat = makeMat(item.accentColor || '#334155', 0.45, 0.25);
  const darkMat = makeMat('#1e293b', 0.4, 0.35);
  const glassMat = makeMat('#bae6fd', 0.15, 0.1, 0.45);
  const whiteMat = makeMat('#f8fafc', 0.35, 0.05);

  const arch = item.archetype;

  switch (arch) {
    case 'desk-standard':
    case 'desk-meeting':
    case 'desk-folding':
    case 'desk-bar': {
      const topT = Math.min(0.05, h * 0.08);
      const legW = Math.min(0.05, w * 0.05, d * 0.08);
      const legH = h - topT;
      addBox(group, w, topT, d, 0, h - topT / 2, 0, mainMat);
      const ox = w / 2 - legW * 1.2;
      const oz = d / 2 - legW * 1.2;
      addBox(group, legW, legH, legW, -ox, legH / 2, -oz, accentMat);
      addBox(group, legW, legH, legW, ox, legH / 2, -oz, accentMat);
      addBox(group, legW, legH, legW, -ox, legH / 2, oz, accentMat);
      addBox(group, legW, legH, legW, ox, legH / 2, oz, accentMat);
      break;
    }

    case 'desk-standing':
    case 'desk-gaming': {
      const topT = 0.04;
      const legH = h - topT;
      addBox(group, w, topT, d, 0, h - topT / 2, 0, mainMat);
      // T-frame legs
      const ox = w * 0.42;
      addBox(group, 0.06, legH, 0.08, -ox, legH / 2, 0, accentMat);
      addBox(group, 0.06, legH, 0.08, ox, legH / 2, 0, accentMat);
      addBox(group, 0.08, 0.03, d * 0.85, -ox, 0.015, 0, accentMat);
      addBox(group, 0.08, 0.03, d * 0.85, ox, 0.015, 0, accentMat);
      addBox(group, w * 0.84, 0.05, 0.05, 0, h - topT - 0.04, 0, accentMat);
      break;
    }

    case 'desk-lshape': {
      const topT = 0.045;
      const legH = h - topT;
      const armW = w * 0.42;
      const armD = d * 0.45;
      // Main back slab
      addBox(group, w, topT, armD, 0, h - topT / 2, -d / 2 + armD / 2, mainMat);
      // Side return slab
      addBox(group, armW, topT, d - armD, w / 2 - armW / 2, h - topT / 2, armD / 2, mainMat);
      // Support legs
      const lw = 0.05;
      addBox(group, lw, legH, armD * 0.9, -w / 2 + lw, legH / 2, -d / 2 + armD / 2, accentMat);
      addBox(group, lw, legH, lw, w / 2 - lw, legH / 2, -d / 2 + lw, accentMat);
      addBox(group, armW * 0.9, legH, lw, w / 2 - armW / 2, legH / 2, d / 2 - lw, accentMat);
      break;
    }

    case 'desk-round': {
      const topT = 0.04;
      const r = Math.min(w, d) / 2;
      addCyl(group, r, r, topT, 0, h - topT / 2, 0, mainMat, 28);
      addCyl(group, 0.04, 0.04, h - topT, 0, (h - topT) / 2, 0, accentMat, 16);
      addCyl(group, r * 0.55, r * 0.6, 0.03, 0, 0.015, 0, accentMat, 24);
      break;
    }

    case 'desk-reception': {
      addBox(group, w, h, d * 0.35, 0, h / 2, -d * 0.325, mainMat);
      addBox(group, w * 0.94, h * 0.68, d * 0.65, 0, h * 0.34, d * 0.175, mainMat);
      addBox(group, w * 0.98, 0.06, d * 0.4, 0, h - 0.03, -d * 0.3, accentMat);
      break;
    }

    case 'chair-office':
    case 'chair-gaming': {
      const seatH = h * 0.42;
      const seatT = 0.07;
      // Base star + stem
      addCyl(group, w * 0.42, w * 0.44, 0.04, 0, 0.04, 0, darkMat, 12);
      addCyl(group, 0.03, 0.035, seatH - 0.06, 0, seatH / 2, 0, darkMat, 12);
      // Seat cushion
      addBox(group, w * 0.84, seatT, d * 0.82, 0, seatH, 0.02, mainMat);
      // Backrest
      const backH = h - seatH;
      addBox(group, w * 0.78, backH, 0.07, 0, seatH + backH / 2, -d * 0.36, mainMat);
      // Accent strip for gaming
      if (arch === 'chair-gaming') {
        addBox(group, w * 0.25, backH * 0.85, 0.08, 0, seatH + backH / 2, -d * 0.355, accentMat);
      }
      // Armrests
      addBox(group, 0.05, 0.22, d * 0.55, -w * 0.43, seatH + 0.11, 0, accentMat);
      addBox(group, 0.05, 0.22, d * 0.55, w * 0.43, seatH + 0.11, 0, accentMat);
      break;
    }

    case 'chair-dining': {
      const seatH = h * 0.54;
      const lw = 0.035;
      addBox(group, w * 0.9, 0.045, d * 0.88, 0, seatH, 0, mainMat);
      addBox(group, w * 0.88, h - seatH, 0.04, 0, seatH + (h - seatH) / 2, -d * 0.42, mainMat);
      const ox = w * 0.4;
      const oz = d * 0.38;
      addBox(group, lw, seatH, lw, -ox, seatH / 2, -oz, accentMat);
      addBox(group, lw, seatH, lw, ox, seatH / 2, -oz, accentMat);
      addBox(group, lw, seatH, lw, -ox, seatH / 2, oz, accentMat);
      addBox(group, lw, seatH, lw, ox, seatH / 2, oz, accentMat);
      break;
    }

    case 'chair-stool': {
      const r = Math.min(w, d) / 2;
      addCyl(group, r, r, 0.06, 0, h - 0.03, 0, mainMat, 20);
      addCyl(group, 0.025, 0.025, h - 0.08, 0, (h - 0.08) / 2 + 0.02, 0, accentMat, 12);
      addCyl(group, r * 0.78, r * 0.82, 0.025, 0, 0.0125, 0, accentMat, 18);
      break;
    }

    case 'chair-bench': {
      const topT = 0.055;
      addBox(group, w, topT, d, 0, h - topT / 2, 0, mainMat);
      addBox(group, 0.06, h - topT, d * 0.85, -w * 0.42, (h - topT) / 2, 0, accentMat);
      addBox(group, 0.06, h - topT, d * 0.85, w * 0.42, (h - topT) / 2, 0, accentMat);
      break;
    }

    case 'chair-armchair':
    case 'sofa-2':
    case 'sofa-3': {
      const seatH = h * 0.45;
      const armW = Math.min(0.18, w * 0.14);
      const backD = d * 0.24;
      // Base + seat
      addBox(group, w - armW * 2, seatH, d * 0.92, 0, seatH / 2, 0.02, mainMat);
      // Backrest
      addBox(group, w, h, backD, 0, h / 2, -d / 2 + backD / 2, mainMat);
      // Left & Right arms
      addBox(group, armW, h * 0.7, d, -w / 2 + armW / 2, h * 0.35, 0, mainMat);
      addBox(group, armW, h * 0.7, d, w / 2 - armW / 2, h * 0.35, 0, mainMat);
      // Cushion detail
      addBox(group, w - armW * 2 - 0.04, 0.1, d * 0.68, 0, seatH + 0.04, backD * 0.45, accentMat);
      break;
    }

    case 'sofa-lshape': {
      const seatH = h * 0.45;
      const armD = d * 0.48;
      const armW = w * 0.4;
      // Main sofa section
      addBox(group, w, seatH, armD, 0, seatH / 2, -d / 2 + armD / 2, mainMat);
      addBox(group, w, h, armD * 0.28, 0, h / 2, -d / 2 + armD * 0.14, mainMat);
      // Chaise extension on right
      addBox(group, armW, seatH, d - armD, w / 2 - armW / 2, seatH / 2, armD / 2, mainMat);
      addBox(group, 0.16, h * 0.7, armD, -w / 2 + 0.08, h * 0.35, -d / 2 + armD / 2, mainMat);
      break;
    }

    case 'bed': {
      const frameH = h * 0.28;
      const mattH = h * 0.26;
      // Frame
      addBox(group, w, frameH, d, 0, frameH / 2, 0, accentMat);
      // Headboard
      addBox(group, w, h, 0.09, 0, h / 2, -d / 2 + 0.045, accentMat);
      // Mattress
      addBox(group, w * 0.94, mattH, d * 0.92, 0, frameH + mattH / 2, 0.03, mainMat);
      // Pillows
      const pCount = w > 1.3 ? 2 : 1;
      const pw = (w * 0.78) / pCount - 0.05;
      for (let i = 0; i < pCount; i++) {
        const px = pCount === 1 ? 0 : (i === 0 ? -w * 0.22 : w * 0.22);
        addBox(group, pw, 0.14, 0.36, px, frameH + mattH + 0.06, -d / 2 + 0.32, whiteMat);
      }
      break;
    }

    case 'bookshelf': {
      const t = 0.025;
      addBox(group, t, h, d, -w / 2 + t / 2, h / 2, 0, mainMat);
      addBox(group, t, h, d, w / 2 - t / 2, h / 2, 0, mainMat);
      addBox(group, w, h, t, 0, h / 2, -d / 2 + t / 2, accentMat);
      const shelves = 5;
      for (let i = 0; i <= shelves; i++) {
        const sy = (i / shelves) * (h - t) + t / 2;
        addBox(group, w - t * 2, t, d, 0, sy, 0, mainMat);
      }
      break;
    }

    case 'wardrobe':
    case 'drawer':
    case 'tv-stand':
    case 'kitchen-cabinet':
    case 'kitchen-island': {
      addBox(group, w, h, d, 0, h / 2, 0, mainMat);
      // Subtle front seam / handle bar
      addBox(group, w * 0.92, 0.02, 0.02, 0, h * 0.82, d / 2 + 0.01, accentMat);
      if (arch === 'wardrobe') {
        addBox(group, 0.02, h * 0.94, 0.02, 0, h / 2, d / 2 + 0.005, accentMat);
      }
      break;
    }

    case 'tv':
    case 'monitor-pc': {
      const standH = h * 0.16;
      const screenH = h - standH;
      addBox(group, w, screenH, Math.min(0.06, d * 0.4), 0, standH + screenH / 2, 0, darkMat);
      addBox(group, w * 0.94, screenH * 0.9, 0.01, 0, standH + screenH / 2, Math.min(0.032, d * 0.22), accentMat);
      if (d > 0.14) {
        addBox(group, w * 0.35, 0.025, d * 0.85, 0, 0.0125, 0, darkMat);
        addBox(group, 0.06, standH, 0.05, 0, standH / 2, 0, darkMat);
      }
      break;
    }

    case 'fridge':
    case 'fridge-double': {
      addBox(group, w, h, d * 0.95, 0, h / 2, -d * 0.025, mainMat);
      if (arch === 'fridge-double') {
        addBox(group, 0.015, h * 0.96, 0.02, 0, h / 2, d * 0.46, accentMat);
        addBox(group, w * 0.96, 0.015, 0.02, 0, h * 0.42, d * 0.46, accentMat);
      } else {
        addBox(group, w * 0.96, 0.015, 0.02, 0, h * 0.65, d * 0.46, accentMat);
      }
      break;
    }

    case 'washer': {
      addBox(group, w, h, d, 0, h / 2, 0, mainMat);
      const drum = addCyl(group, w * 0.32, w * 0.32, 0.04, 0, h * 0.46, d / 2, accentMat, 22);
      drum.rotation.x = Math.PI / 2;
      break;
    }

    case 'kitchen-sink': {
      addBox(group, w, h, d, 0, h / 2, 0, mainMat);
      // Basin depression illusion
      addBox(group, w * 0.56, 0.03, d * 0.62, 0, h + 0.005, 0, accentMat);
      // Faucet
      addCyl(group, 0.018, 0.02, 0.22, 0, h + 0.11, -d * 0.36, darkMat, 10);
      addBox(group, 0.03, 0.03, 0.16, 0, h + 0.21, -d * 0.28, darkMat);
      break;
    }

    case 'kitchen-stove': {
      addBox(group, w, h, d, 0, h / 2, 0, mainMat);
      addBox(group, w * 0.82, 0.025, d * 0.78, 0, h + 0.012, 0, darkMat);
      // Burners
      addCyl(group, 0.09, 0.09, 0.01, -w * 0.2, h + 0.028, -d * 0.12, accentMat, 16);
      addCyl(group, 0.09, 0.09, 0.01, w * 0.2, h + 0.028, -d * 0.12, accentMat, 16);
      addCyl(group, 0.11, 0.11, 0.01, 0, h + 0.028, d * 0.16, accentMat, 16);
      break;
    }

    case 'toilet': {
      // Tank
      addBox(group, w * 0.92, h, d * 0.32, 0, h / 2, -d / 2 + d * 0.16, whiteMat);
      // Bowl
      addCyl(group, w * 0.45, w * 0.36, h * 0.52, 0, h * 0.26, d * 0.12, whiteMat, 20);
      addCyl(group, w * 0.46, w * 0.46, 0.04, 0, h * 0.53, d * 0.12, accentMat, 20);
      break;
    }

    case 'bathroom-sink': {
      addBox(group, w, h * 0.22, d, 0, h * 0.89, 0, whiteMat);
      addCyl(group, w * 0.22, w * 0.18, h * 0.78, 0, h * 0.39, -d * 0.1, whiteMat, 16);
      addCyl(group, 0.018, 0.02, 0.14, 0, h + 0.07, -d * 0.35, accentMat, 10);
      break;
    }

    case 'bathtub': {
      const wallT = 0.08;
      addBox(group, w, 0.08, d, 0, 0.04, 0, whiteMat);
      addBox(group, w, h, wallT, 0, h / 2, -d / 2 + wallT / 2, whiteMat);
      addBox(group, w, h, wallT, 0, h / 2, d / 2 - wallT / 2, whiteMat);
      addBox(group, wallT, h, d, -w / 2 + wallT / 2, h / 2, 0, whiteMat);
      addBox(group, wallT, h, d, w / 2 - wallT / 2, h / 2, 0, whiteMat);
      break;
    }

    case 'shower-booth': {
      addBox(group, w, 0.08, d, 0, 0.04, 0, whiteMat);
      addBox(group, w, h, 0.03, 0, h / 2, d / 2 - 0.015, glassMat);
      addBox(group, 0.03, h, d, w / 2 - 0.015, h / 2, 0, glassMat);
      break;
    }

    case 'exhibition-booth': {
      // Back wall + 2 side wing walls + header fascia
      addBox(group, w, h, 0.08, 0, h / 2, -d / 2 + 0.04, mainMat);
      addBox(group, 0.08, h, d, -w / 2 + 0.04, h / 2, 0, mainMat);
      addBox(group, 0.08, h, d, w / 2 - 0.04, h / 2, 0, mainMat);
      addBox(group, w, 0.25, 0.14, 0, h - 0.125, d / 2 - 0.07, accentMat);
      break;
    }

    case 'showcase': {
      const baseH = h * 0.38;
      addBox(group, w, baseH, d, 0, baseH / 2, 0, accentMat);
      addBox(group, w * 0.96, h - baseH, d * 0.96, 0, baseH + (h - baseH) / 2, 0, glassMat);
      break;
    }

    case 'whiteboard':
    case 'easel': {
      addBox(group, w, h * 0.56, 0.04, 0, h * 0.68, 0, mainMat);
      addBox(group, 0.04, h * 0.92, 0.04, -w * 0.44, h * 0.46, 0, accentMat);
      addBox(group, 0.04, h * 0.92, 0.04, w * 0.44, h * 0.46, 0, accentMat);
      addBox(group, 0.05, 0.04, d, -w * 0.44, 0.02, 0, accentMat);
      addBox(group, 0.05, 0.04, d, w * 0.44, 0.02, 0, accentMat);
      break;
    }

    case 'plant': {
      const r = Math.min(w, d) / 2;
      addCyl(group, r * 0.65, r * 0.48, h * 0.32, 0, h * 0.16, 0, accentMat, 16);
      addCyl(group, 0.03, 0.04, h * 0.45, 0, h * 0.45, 0, makeMat('#78350f'), 10);
      const canopyGeo = new THREE.DodecahedronGeometry(r * 0.95, 1);
      const canopy = new THREE.Mesh(canopyGeo, mainMat);
      canopy.position.set(0, h * 0.72, 0);
      canopy.castShadow = true;
      group.add(canopy);
      break;
    }

    case 'floor-lamp': {
      const r = Math.min(w, d) / 2;
      addCyl(group, r * 0.75, r * 0.85, 0.03, 0, 0.015, 0, accentMat, 18);
      addCyl(group, 0.018, 0.018, h * 0.82, 0, h * 0.42, 0, accentMat, 10);
      addCyl(group, r * 0.6, r * 0.95, h * 0.22, 0, h * 0.88, 0, mainMat, 18);
      break;
    }

    case 'ceiling-light': {
      const r = Math.min(w, d) / 2;
      addCyl(group, r, r, h * 0.55, 0, h * 0.7, 0, accentMat, 24);
      addCyl(group, r * 0.88, r * 0.88, h * 0.45, 0, h * 0.25, 0, mainMat, 24);
      break;
    }

    case 'pendant-light': {
      const r = Math.min(w, d) / 2;
      addCyl(group, 0.012, 0.012, h * 0.62, 0, h * 0.69, 0, accentMat, 10);
      addCyl(group, r * 0.35, r, h * 0.38, 0, h * 0.19, 0, mainMat, 20);
      break;
    }

    case 'spotlight': {
      const r = Math.min(w, d) / 2;
      addCyl(group, r * 0.6, r * 0.6, h * 0.25, 0, h * 0.88, 0, accentMat, 16);
      addCyl(group, r * 0.45, r * 0.75, h * 0.75, 0, h * 0.38, 0, mainMat, 16);
      break;
    }

    case 'air-purifier': {
      const r = Math.min(w, d) / 2;
      addCyl(group, r, r, h, 0, h / 2, 0, mainMat, 22);
      addCyl(group, r * 0.88, r * 0.88, 0.03, 0, h + 0.01, 0, accentMat, 22);
      break;
    }

    case 'kiosk': {
      addBox(group, w, 0.06, d, 0, 0.03, 0, accentMat);
      addBox(group, w * 0.78, h * 0.94, d * 0.3, 0, h * 0.5, 0, mainMat);
      addBox(group, w * 0.66, h * 0.45, 0.02, 0, h * 0.68, d * 0.16, accentMat);
      break;
    }

    default: {
      // aircon, printer, water-purifier, partition, pillar, projector-screen, custom-box
      addBox(group, w, h, d, 0, h / 2, 0, mainMat);
      break;
    }
  }

  // Selection or collision highlight wireframe box
  if (isSelected || hasCollision) {
    const boxGeo = new THREE.BoxGeometry(w + 0.03, h + 0.03, d + 0.03);
    const edges = new THREE.EdgesGeometry(boxGeo);
    const lineMat = new THREE.LineBasicMaterial({
      color: hasCollision ? 0xf43f5e : 0x3b82f6,
    });
    const wire = new THREE.LineSegments(edges, lineMat);
    wire.position.set(0, h / 2, 0);
    group.add(wire);
  }

  group.position.set(item.x * CM_TO_M, item.elevation * CM_TO_M, item.z * CM_TO_M);
  // 2D rotation is clockwise around +Y when viewed from top (+X right, +Z down),
  // which corresponds to negative rotation.y in Three.js!
  group.rotation.y = -degToRad(item.rotation);

  return group;
}

/** Builds a wall with accurate rectangular cutouts for doors and windows. */
function buildWallWithOpenings(
  wallSide: WallSide,
  room: RoomConfig,
  openings: WallOpening[],
  wallMat: THREE.Material,
  cutawayHeightRatio = 1
): THREE.Group {
  const group = new THREE.Group();
  const isHoriz = wallSide === 'north' || wallSide === 'south';
  const lengthM = (isHoriz ? room.width : room.depth) * CM_TO_M;
  const fullHeightM = room.height * CM_TO_M;
  const heightM = fullHeightM * cutawayHeightRatio;
  const thickM = room.wallThickness * CM_TO_M;

  // Sort openings along wall
  const wallOps = openings
    .filter((o) => o.wall === wallSide)
    .sort((a, b) => a.offset - b.offset);

  const addWallSeg = (startM: number, endM: number, yBottomM: number, yTopM: number) => {
    const segLen = endM - startM;
    const segH = Math.min(yTopM, heightM) - yBottomM;
    if (segLen <= 0.005 || segH <= 0.005) return;
    const mid = (startM + endM) / 2;
    const yMid = yBottomM + segH / 2;

    if (wallSide === 'north') {
      addBox(group, segLen, segH, thickM, mid, yMid, -thickM / 2, wallMat);
    } else if (wallSide === 'south') {
      addBox(group, segLen, segH, thickM, mid, yMid, room.depth * CM_TO_M + thickM / 2, wallMat);
    } else if (wallSide === 'west') {
      addBox(group, thickM, segH, segLen, -thickM / 2, yMid, mid, wallMat);
    } else {
      addBox(group, thickM, segH, segLen, room.width * CM_TO_M + thickM / 2, yMid, mid, wallMat);
    }
  };

  let cursor = 0;
  for (const op of wallOps) {
    const opStart = Math.max(cursor, (op.offset - op.width / 2) * CM_TO_M);
    const opEnd = Math.min(lengthM, (op.offset + op.width / 2) * CM_TO_M);
    if (opStart > cursor) {
      addWallSeg(cursor, opStart, 0, heightM);
    }
    const sillM = op.sillHeight * CM_TO_M;
    const topM = (op.sillHeight + op.height) * CM_TO_M;
    // Below window sill
    if (sillM > 0.01) {
      addWallSeg(opStart, opEnd, 0, sillM);
    }
    // Header lintel above door/window
    if (topM < heightM - 0.01) {
      addWallSeg(opStart, opEnd, topM, heightM);
    }
    cursor = Math.max(cursor, opEnd);
  }
  if (cursor < lengthM) {
    addWallSeg(cursor, lengthM, 0, heightM);
  }

  return group;
}

/** Builds 3D door panels (at their live openRatio) and window glass panes. */
function buildOpenings3D(room: RoomConfig, openings: WallOpening[]): THREE.Group {
  const group = new THREE.Group();

  for (const op of openings) {
    const opGroup = new THREE.Group();
    opGroup.userData = { kind: 'opening', id: op.id };

    const hM = op.height * CM_TO_M;
    const sillM = op.sillHeight * CM_TO_M;
    const wM = op.width * CM_TO_M;

    if (op.type === 'window') {
      const glassMat = makeMat(op.color || '#7dd3fc', 0.1, 0.1, 0.38);
      const frameMat = makeMat('#475569', 0.4, 0.3);
      const isHoriz = op.wall === 'north' || op.wall === 'south';
      const cx = isHoriz ? op.offset * CM_TO_M : op.wall === 'west' ? 0 : room.width * CM_TO_M;
      const cz = isHoriz ? (op.wall === 'north' ? 0 : room.depth * CM_TO_M) : op.offset * CM_TO_M;
      const cy = sillM + hM / 2;

      if (isHoriz) {
        addBox(opGroup, wM, hM, 0.03, cx, cy, cz, glassMat);
        addBox(opGroup, wM, 0.05, 0.08, cx, sillM + 0.025, cz, frameMat);
        addBox(opGroup, wM, 0.05, 0.08, cx, sillM + hM - 0.025, cz, frameMat);
      } else {
        addBox(opGroup, 0.03, hM, wM, cx, cy, cz, glassMat);
        addBox(opGroup, 0.08, 0.05, wM, cx, sillM + 0.025, cz, frameMat);
        addBox(opGroup, 0.08, 0.05, wM, cx, sillM + hM - 0.025, cz, frameMat);
      }
      group.add(opGroup);
      continue;
    }

    const doorMat = makeMat(op.color || '#b08968', 0.55, 0.1);
    const handleMat = makeMat('#e2e8f0', 0.2, 0.8);

    if (op.type === 'sliding') {
      const slideShift = op.openRatio * wM * 0.75;
      const isHoriz = op.wall === 'north' || op.wall === 'south';
      if (isHoriz) {
        const z = op.wall === 'north' ? -0.02 : room.depth * CM_TO_M + 0.02;
        addBox(opGroup, wM * 0.95, hM, 0.045, op.offset * CM_TO_M + slideShift, hM / 2, z, doorMat);
      } else {
        const x = op.wall === 'west' ? -0.02 : room.width * CM_TO_M + 0.02;
        addBox(opGroup, 0.045, hM, wM * 0.95, x, hM / 2, op.offset * CM_TO_M + slideShift, doorMat);
      }
      group.add(opGroup);
      continue;
    }

    // Hinged / double / folding door leaves
    const leaves = getDoorLeaves(op, room);
    for (const leaf of leaves) {
      const pivot = new THREE.Group();
      pivot.position.set(leaf.hinge.x * CM_TO_M, 0, leaf.hinge.z * CM_TO_M);
      // Align local +X along leaf.currentAngle in XZ plane:
      // In Three.js, rotating around +Y by theta maps (+1, 0, 0) to (cos(theta), 0, -sin(theta)).
      // Our 2D angle uses (+cos(a), +sin(a)), so rotation.y = -leaf.currentAngle!
      pivot.rotation.y = -leaf.currentAngle;

      const rM = leaf.radius * CM_TO_M;
      addBox(pivot, rM, hM, 0.045, rM / 2, hM / 2, 0, doorMat);
      // Door handle
      addBox(pivot, 0.1, 0.03, 0.09, rM - 0.12, hM * 0.46, 0, handleMat);
      opGroup.add(pivot);
    }
    group.add(opGroup);
  }

  return group;
}

/** Builds the complete 3D scene root group (usable both for live rendering AND STL export). */
export function buildSpace3DGroup(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[],
  options?: {
    selectedId?: string | null;
    collisionIds?: Set<string>;
    wallCutaway?: boolean;
    includeGuides?: boolean;
  }
): THREE.Group {
  const root = new THREE.Group();
  const wM = room.width * CM_TO_M;
  const dM = room.depth * CM_TO_M;
  const tM = room.wallThickness * CM_TO_M;

  // Floor slab & Walls
  const floorMat = makeMat(room.floorColor || '#d6c3a5', 0.8, 0.04);
  const wallMat = makeMat(room.wallColor || '#f1f5f9', 0.85, 0.02);
  const cutaway = options?.wallCutaway ?? false;
  const hFull = room.height * CM_TO_M;
  const hLow = cutaway ? hFull * 0.25 : hFull;

  if (isCustomPolygonRoom(room)) {
    const poly = getRoomPolygon(room);
    // Exact extruded polygon floor slab
    const shape = new THREE.Shape();
    poly.forEach((pt, idx) => {
      const sx = pt.x * CM_TO_M;
      const sy = -pt.z * CM_TO_M;
      if (idx === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    });
    shape.closePath();
    const floorGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.08;
    floorMesh.receiveShadow = true;
    root.add(floorMesh);

    // Build perimeter walls along every polygon edge
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = (b.x - a.x) * CM_TO_M;
      const dz = (b.z - a.z) * CM_TO_M;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.01) continue;

      const midX = ((a.x + b.x) / 2) * CM_TO_M;
      const midZ = ((a.z + b.z) / 2) * CM_TO_M;
      // Outward normal for clockwise polygon in XZ: (dz, -dx)
      const nx = dz / segLen;
      const nz = -dx / segLen;
      // Cutaway front-facing walls (south/east) when wallCutaway is active
      const isFront = cutaway && (nz > 0.45 || nx > 0.45);
      const wallH = isFront ? hLow : hFull;

      const wallGeo = new THREE.BoxGeometry(segLen + tM, wallH, tM);
      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.position.set(midX + nx * (tM / 2), wallH / 2, midZ + nz * (tM / 2));
      wallMesh.rotation.y = -Math.atan2(dz, dx);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      root.add(wallMesh);
    }
  } else {
    // Standard rectangular room with exact door/window cutouts
    addBox(root, wM + tM * 2, 0.08, dM + tM * 2, wM / 2, -0.04, dM / 2, floorMat);

    root.add(buildWallWithOpenings('north', room, openings, wallMat, 1));
    root.add(buildWallWithOpenings('west', room, openings, wallMat, 1));
    root.add(buildWallWithOpenings('south', room, openings, wallMat, cutaway ? 0.25 : 1));
    root.add(buildWallWithOpenings('east', room, openings, wallMat, cutaway ? 0.25 : 1));

    // Corner pillars to seal outer wall corners
    addBox(root, tM, hFull, tM, -tM / 2, hFull / 2, -tM / 2, wallMat);
    addBox(root, tM, hFull, tM, wM + tM / 2, hFull / 2, -tM / 2, wallMat);
    addBox(root, tM, hFull, tM, -tM / 2, hFull / 2, dM + tM / 2, wallMat);
    addBox(root, tM, hLow, tM, wM + tM / 2, hLow / 2, dM + tM / 2, wallMat);
  }

  // Openings (doors & windows)
  root.add(buildOpenings3D(room, openings));

  // Furniture items
  for (const item of items) {
    const isSel = options?.includeGuides ? options.selectedId === item.id : false;
    const hasCol = options?.includeGuides ? Boolean(options.collisionIds?.has(item.id)) : false;
    root.add(buildFurnitureMesh(item, isSel, hasCol));
  }

  return root;
}
