import { InventoryItem, LeftoverDisposition, PlacedItem, RoomConfig, UnitType, WallOpening } from '../types/space';
import { formatArea, formatLength, getDoorLeaves, getItemCorners, getRoomPolygon, isCustomPolygonRoom } from './geometry';
import { triggerDownload } from './exportSTL';
import { formatFileTimestamp } from './shareLink';

const DISPOSITION_LABEL: Record<LeftoverDisposition, string> = {
  dispose: '폐기',
  store: '별도 보관',
  relocate: '타 공간 이동',
  other: '기타',
};

export interface CADExportOptions {
  includeLeftovers?: boolean;
  leftovers?: InventoryItem[];
}

/**
 * Generates a real AutoCAD R12 ASCII DXF 2D CAD drawing (in millimeters).
 * Compatible with AutoCAD, LibreCAD, QCAD, DraftSight, SketchUp, Rhino, Fusion 360.
 * Layers: WALLS, DOORS, DOOR_SWING, WINDOWS, FURNITURE, DIMENSIONS, TEXT
 */
export function generateDXF(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[],
  options?: CADExportOptions
): string {
  const lines: string[] = [];
  const push = (...vals: (string | number)[]) => {
    for (const v of vals) lines.push(String(v));
  };

  // Convert room cm (Y-down in 2D canvas) -> CAD mm (Y-up!)
  const toX = (cm: number) => +(cm * 10).toFixed(2);
  const toY = (cm: number) => +((room.depth - cm) * 10).toFixed(2);

  const addLine = (layer: string, x1: number, y1: number, x2: number, y2: number, color?: number) => {
    push(0, 'LINE', 8, layer);
    if (color !== undefined) push(62, color);
    push(10, x1, 20, y1, 30, 0, 11, x2, 21, y2, 31, 0);
  };

  const addArc = (
    layer: string,
    cx: number,
    cy: number,
    radius: number,
    startDeg: number,
    endDeg: number,
    color?: number
  ) => {
    const norm = (d: number) => ((d % 360) + 360) % 360;
    push(0, 'ARC', 8, layer);
    if (color !== undefined) push(62, color);
    push(10, cx, 20, cy, 30, 0, 40, +radius.toFixed(2), 50, +norm(startDeg).toFixed(2), 51, +norm(endDeg).toFixed(2));
  };

  const addText = (layer: string, x: number, y: number, heightMm: number, text: string, color?: number) => {
    // Strip non-ASCII if needed? Modern CAD supports UTF-8; keep clean text
    push(0, 'TEXT', 8, layer);
    if (color !== undefined) push(62, color);
    push(10, x, 20, y, 30, 0, 40, heightMm, 1, text);
  };

  // HEADER
  push(0, 'SECTION', 2, 'HEADER');
  push(9, '$ACADVER', 1, 'AC1009'); // AutoCAD R12
  push(9, '$INSUNITS', 70, 4); // Millimeters
  push(0, 'ENDSEC');

  // TABLES (Layers)
  push(0, 'SECTION', 2, 'TABLES');
  push(0, 'TABLE', 2, 'LAYER', 70, 8);
  const layers: [string, number][] = [
    ['WALLS', 7],
    ['DOORS', 30],
    ['DOOR_SWING', 4],
    ['WINDOWS', 5],
    ['FURNITURE', 3],
    ['DIMENSIONS', 8],
    ['TEXT', 7],
    ['LEFTOVER_LIST', 1],
  ];
  for (const [name, color] of layers) {
    push(0, 'LAYER', 2, name, 70, 0, 62, color, 6, 'CONTINUOUS');
  }
  push(0, 'ENDTAB');
  push(0, 'ENDSEC');

  // ENTITIES
  push(0, 'SECTION', 2, 'ENTITIES');

  // Inner & Outer Walls (supports both rectangular and custom apartment polygon rooms)
  const w = room.width;
  const d = room.depth;
  const t = room.wallThickness;
  const roomPoly = getRoomPolygon(room);

  if (isCustomPolygonRoom(room)) {
    for (let i = 0; i < roomPoly.length; i++) {
      const a = roomPoly[i];
      const b = roomPoly[(i + 1) % roomPoly.length];
      addLine('WALLS', toX(a.x), toY(a.z), toX(b.x), toY(b.z));
      // Offset outer wall line
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (dz / len) * t;
      const nz = (-dx / len) * t;
      addLine('WALLS', toX(a.x + nx), toY(a.z + nz), toX(b.x + nx), toY(b.z + nz));
    }
  } else {
    addLine('WALLS', toX(0), toY(0), toX(w), toY(0));
    addLine('WALLS', toX(w), toY(0), toX(w), toY(d));
    addLine('WALLS', toX(w), toY(d), toX(0), toY(d));
    addLine('WALLS', toX(0), toY(d), toX(0), toY(0));

    addLine('WALLS', toX(-t), toY(-t), toX(w + t), toY(-t));
    addLine('WALLS', toX(w + t), toY(-t), toX(w + t), toY(d + t));
    addLine('WALLS', toX(w + t), toY(d + t), toX(-t), toY(d + t));
    addLine('WALLS', toX(-t), toY(d + t), toX(-t), toY(-t));
  }

  // Doors & Windows
  for (const op of openings) {
    const hw = op.width / 2;
    if (op.type === 'window') {
      if (op.wall === 'north') addLine('WINDOWS', toX(op.offset - hw), toY(0), toX(op.offset + hw), toY(0), 5);
      if (op.wall === 'south') addLine('WINDOWS', toX(op.offset - hw), toY(d), toX(op.offset + hw), toY(d), 5);
      if (op.wall === 'west') addLine('WINDOWS', toX(0), toY(op.offset - hw), toX(0), toY(op.offset + hw), 5);
      if (op.wall === 'east') addLine('WINDOWS', toX(w), toY(op.offset - hw), toX(w), toY(op.offset + hw), 5);
      continue;
    }

    const leaves = getDoorLeaves(op, room);
    for (const leaf of leaves) {
      const hx = toX(leaf.hinge.x);
      const hy = toY(leaf.hinge.z);
      const rMm = leaf.radius * 10;

      // Current door leaf panel line
      const tipX = toX(leaf.hinge.x + Math.cos(leaf.currentAngle) * leaf.radius);
      const tipY = toY(leaf.hinge.z + Math.sin(leaf.currentAngle) * leaf.radius);
      addLine('DOORS', hx, hy, tipX, tipY, 30);

      // Door swing arc in CAD Y-up coordinates (flip Y => negate angle)
      const a1 = (-leaf.closedAngle * 180) / Math.PI;
      const a2 = (-(leaf.closedAngle + leaf.maxSweepAngle) * 180) / Math.PI;
      if (leaf.maxSweepAngle < 0) {
        addArc('DOOR_SWING', hx, hy, rMm, a1, a2, 4);
      } else {
        addArc('DOOR_SWING', hx, hy, rMm, a2, a1, 4);
      }
    }
  }

  // Furniture items as closed 4-line rectangles + labels
  for (const item of items) {
    const corners = getItemCorners(item);
    for (let i = 0; i < corners.length; i++) {
      const c1 = corners[i];
      const c2 = corners[(i + 1) % corners.length];
      addLine('FURNITURE', toX(c1.x), toY(c1.z), toX(c2.x), toY(c2.z), 3);
    }
    addText(
      'TEXT',
      toX(item.x - item.width * 0.3),
      toY(item.z),
      Math.max(40, Math.min(90, item.depth * 1.8)),
      `${item.name} (${Math.round(item.width * 10)}x${Math.round(item.depth * 10)})`
    );
  }

  // Overall dimension annotations
  const dimOffset = (t + 35) * 10;
  addLine('DIMENSIONS', toX(0), toY(0) + dimOffset, toX(w), toY(0) + dimOffset, 8);
  addText('DIMENSIONS', toX(w / 2 - 40), toY(0) + dimOffset + 60, 110, `${Math.round(w * 10)} mm`);

  addLine('DIMENSIONS', toX(0) - dimOffset, toY(0), toX(0) - dimOffset, toY(d), 8);
  addText('DIMENSIONS', toX(0) - dimOffset - 450, toY(d / 2), 110, `${Math.round(d * 10)} mm`);

  // Title block text
  const area = formatArea(w, d, room.polygon);
  addText('TEXT', 0, -dimOffset - 220, 130, `${room.name} | ${Math.round(w * 10)} x ${Math.round(d * 10)} x H${Math.round(room.height * 10)} mm (${area.sqm} m2)`);

  // Optional Leftover Inventory Table below title block
  const leftovers = options?.includeLeftovers ? options.leftovers ?? [] : [];
  if (leftovers.length > 0) {
    let rowY = -dimOffset - 500;
    const tableW = Math.max(w * 10, 4200);
    addText('LEFTOVER_LIST', 0, rowY, 120, `[미배치 보유 물품 및 처리 계획 — 총 ${leftovers.length}개]`, 1);
    rowY -= 120;
    addLine('LEFTOVER_LIST', 0, rowY, tableW, rowY, 1);

    for (let i = 0; i < leftovers.length; i++) {
      const item = leftovers[i];
      const dispLabel = DISPOSITION_LABEL[item.disposition || 'store'];
      const dimText = `${Math.round(item.width * 10)}x${Math.round(item.depth * 10)}xH${Math.round(item.height * 10)}mm`;
      const noteText = item.dispositionNote ? ` | 비고: ${item.dispositionNote}` : '';
      rowY -= 170;
      addText(
        'LEFTOVER_LIST',
        40,
        rowY,
        95,
        `${i + 1}. ${item.name} (${dimText}) — [${dispLabel}]${noteText}`,
        1
      );
    }
    rowY -= 90;
    addLine('LEFTOVER_LIST', 0, rowY, tableW, rowY, 1);
  }

  push(0, 'ENDSEC', 0, 'EOF');
  return lines.join('\n');
}

export function exportSpaceToDXF(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[],
  options?: CADExportOptions
): void {
  const dxf = generateDXF(room, items, openings, options);
  const blob = new Blob([dxf], { type: 'application/dxf' });
  const safeName = (room.name || 'SpacePlanner').replace(/[^\w가-힣-]+/g, '_');
  triggerDownload(blob, `${safeName}_2D_CAD_${formatFileTimestamp()}.dxf`);
}

/**
 * Generates a clean architectural 2D vector SVG floor plan with dimensions, door arcs, and title block.
 */
export function generateArchitecturalSVG(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[],
  unit: UnitType = 'cm',
  options?: CADExportOptions
): string {
  const leftovers = options?.includeLeftovers ? options.leftovers ?? [] : [];
  const leftoverHeight = leftovers.length > 0 ? 58 + leftovers.length * 28 : 0;

  const margin = 95;
  const scale = 2; // 1cm = 2px
  const wPx = room.width * scale;
  const dPx = room.depth * scale;
  const tPx = room.wallThickness * scale;
  const totalW = Math.max(wPx + margin * 2, 720);
  const totalH = dPx + margin * 2 + 75 + leftoverHeight;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const ox = margin;
  const oy = margin;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" style="background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;">`
  );

  // Subtle 50cm grid
  parts.push('<g stroke="#e2e8f0" stroke-width="1">');
  for (let x = 50; x < room.width; x += 50) {
    parts.push(`<line x1="${ox + x * scale}" y1="${oy}" x2="${ox + x * scale}" y2="${oy + dPx}" />`);
  }
  for (let z = 50; z < room.depth; z += 50) {
    parts.push(`<line x1="${ox}" y1="${oy + z * scale}" x2="${ox + wPx}" y2="${oy + z * scale}" />`);
  }
  parts.push('</g>');

  // Walls & Floor (supports custom polygon shapes)
  const svgPoly = getRoomPolygon(room);
  const polyPointsAttr = svgPoly
    .map((p) => `${(ox + p.x * scale).toFixed(1)},${(oy + p.z * scale).toFixed(1)}`)
    .join(' ');
  parts.push(
    `<polygon points="${polyPointsAttr}" fill="none" stroke="#1e293b" stroke-width="${tPx * 2}" stroke-linejoin="miter" />`
  );
  parts.push(
    `<polygon points="${polyPointsAttr}" fill="#f8fafc" stroke="#0f172a" stroke-width="2" />`
  );

  // Openings (doors & windows)
  for (const op of openings) {
    const hw = op.width / 2;
    let x1 = ox, y1 = oy, x2 = ox, y2 = oy;
    if (op.wall === 'north') {
      x1 = ox + (op.offset - hw) * scale; y1 = oy;
      x2 = ox + (op.offset + hw) * scale; y2 = oy;
    } else if (op.wall === 'south') {
      x1 = ox + (op.offset - hw) * scale; y1 = oy + dPx;
      x2 = ox + (op.offset + hw) * scale; y2 = oy + dPx;
    } else if (op.wall === 'west') {
      x1 = ox; y1 = oy + (op.offset - hw) * scale;
      x2 = ox; y2 = oy + (op.offset + hw) * scale;
    } else {
      x1 = ox + wPx; y1 = oy + (op.offset - hw) * scale;
      x2 = ox + wPx; y2 = oy + (op.offset + hw) * scale;
    }

    parts.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${op.type === 'window' ? '#0284c7' : '#ffffff'}" stroke-width="${tPx + 2}" />`
    );

    const leaves = getDoorLeaves(op, room);
    for (const leaf of leaves) {
      const hx = ox + leaf.hinge.x * scale;
      const hy = oy + leaf.hinge.z * scale;
      const r = leaf.radius * scale;
      const sx = hx + Math.cos(leaf.closedAngle) * r;
      const sy = hy + Math.sin(leaf.closedAngle) * r;
      const endA = leaf.closedAngle + leaf.maxSweepAngle;
      const ex = hx + Math.cos(endA) * r;
      const ey = hy + Math.sin(endA) * r;
      const sweepFlag = leaf.maxSweepAngle >= 0 ? 1 : 0;
      const largeArc = Math.abs(leaf.maxSweepAngle) > Math.PI ? 1 : 0;

      parts.push(
        `<path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 ${largeArc} ${sweepFlag} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="#0284c7" stroke-width="1.5" stroke-dasharray="6,4" />`
      );

      const tx = hx + Math.cos(leaf.currentAngle) * r;
      const ty = hy + Math.sin(leaf.currentAngle) * r;
      parts.push(
        `<line x1="${hx.toFixed(1)}" y1="${hy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#78350f" stroke-width="5" stroke-linecap="round" />`
      );
    }
  }

  // Furniture items
  for (const item of items) {
    const cx = ox + item.x * scale;
    const cy = oy + item.z * scale;
    const iw = item.width * scale;
    const id = item.depth * scale;
    parts.push(`<g transform="translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${item.rotation})">`);
    parts.push(
      `<rect x="${(-iw / 2).toFixed(1)}" y="${(-id / 2).toFixed(1)}" width="${iw.toFixed(1)}" height="${id.toFixed(1)}" fill="${item.color || '#cbd5e1'}" fill-opacity="0.7" stroke="#0f172a" stroke-width="1.5" rx="3" />`
    );
    parts.push(
      `<text x="0" y="-4" text-anchor="middle" font-size="11" font-weight="600" fill="#0f172a">${esc(item.name)}</text>`
    );
    parts.push(
      `<text x="0" y="10" text-anchor="middle" font-size="9.5" fill="#334155">${formatLength(item.width, unit)}×${formatLength(item.depth, unit)}</text>`
    );
    parts.push('</g>');
  }

  // Overall dimensions
  const topDimY = oy - tPx - 28;
  parts.push(
    `<line x1="${ox}" y1="${topDimY}" x2="${ox + wPx}" y2="${topDimY}" stroke="#334155" stroke-width="1.5" />`
  );
  parts.push(
    `<text x="${ox + wPx / 2}" y="${topDimY - 8}" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">${formatLength(room.width, unit)}</text>`
  );

  const leftDimX = ox - tPx - 28;
  parts.push(
    `<line x1="${leftDimX}" y1="${oy}" x2="${leftDimX}" y2="${oy + dPx}" stroke="#334155" stroke-width="1.5" />`
  );
  parts.push(
    `<text x="${leftDimX - 10}" y="${oy + dPx / 2}" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a" transform="rotate(-90, ${leftDimX - 10}, ${oy + dPx / 2})">${formatLength(room.depth, unit)}</text>`
  );

  // Title block
  const area = formatArea(room.width, room.depth, room.polygon);
  const footY = oy + dPx + tPx + 45;
  parts.push(
    `<text x="${ox}" y="${footY}" font-size="15" font-weight="700" fill="#0f172a">SpacePlanner 2D CAD 도면 — ${esc(room.name)}</text>`
  );
  parts.push(
    `<text x="${ox}" y="${footY + 20}" font-size="12" fill="#475569">크기: ${formatLength(room.width, unit)} × ${formatLength(room.depth, unit)} × 높이 ${formatLength(room.height, unit)} | 면적: ${area.sqm}㎡ (${area.pyeong}평) | 가구 ${items.length}개</text>`
  );

  // Optional Leftover Inventory Table in SVG
  if (leftovers.length > 0) {
    const tableY = footY + 42;
    const tableW = Math.max(wPx, totalW - margin * 2);
    parts.push(
      `<text x="${ox}" y="${tableY}" font-size="13" font-weight="700" fill="#b45309">미배치 보유 물품 및 처리 계획 (${leftovers.length}개)</text>`
    );
    const headY = tableY + 12;
    parts.push(
      `<rect x="${ox}" y="${headY}" width="${tableW}" height="24" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1" />`
    );
    parts.push(`<text x="${ox + 10}" y="${headY + 16}" font-size="11" font-weight="700" fill="#334155">물품명</text>`);
    parts.push(`<text x="${ox + tableW * 0.28}" y="${headY + 16}" font-size="11" font-weight="700" fill="#334155">규격 (W×D×H)</text>`);
    parts.push(`<text x="${ox + tableW * 0.56}" y="${headY + 16}" font-size="11" font-weight="700" fill="#334155">처리 구분</text>`);
    parts.push(`<text x="${ox + tableW * 0.72}" y="${headY + 16}" font-size="11" font-weight="700" fill="#334155">비고 / 처리 계획</text>`);

    leftovers.forEach((item, idx) => {
      const ry = headY + 24 + idx * 26;
      const disp = item.disposition || 'store';
      const dispLabel = DISPOSITION_LABEL[disp];
      const dispColor =
        disp === 'dispose' ? '#e11d48' : disp === 'store' ? '#d97706' : disp === 'relocate' ? '#0284c7' : '#475569';
      const dim = `${formatLength(item.width, unit)}×${formatLength(item.depth, unit)}×H${formatLength(item.height, unit)}`;
      parts.push(
        `<rect x="${ox}" y="${ry}" width="${tableW}" height="26" fill="${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}" stroke="#e2e8f0" stroke-width="1" />`
      );
      parts.push(`<text x="${ox + 10}" y="${ry + 17}" font-size="11" font-weight="600" fill="#0f172a">${esc(item.name)}</text>`);
      parts.push(`<text x="${ox + tableW * 0.28}" y="${ry + 17}" font-size="10.5" fill="#334155">${esc(dim)}</text>`);
      parts.push(`<text x="${ox + tableW * 0.56}" y="${ry + 17}" font-size="11" font-weight="700" fill="${dispColor}">${esc(dispLabel)}</text>`);
      parts.push(`<text x="${ox + tableW * 0.72}" y="${ry + 17}" font-size="10.5" fill="#475569">${esc(item.dispositionNote || '-')}</text>`);
    });
  }

  parts.push('</svg>');
  return parts.join('\n');
}

export function exportSpaceToSVG(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[],
  unit: UnitType = 'cm',
  options?: CADExportOptions
): void {
  const svg = generateArchitecturalSVG(room, items, openings, unit, options);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const safeName = (room.name || 'SpacePlanner').replace(/[^\w가-힣-]+/g, '_');
  triggerDownload(blob, `${safeName}_2D_Plan_${formatFileTimestamp()}.svg`);
}
