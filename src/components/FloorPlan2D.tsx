import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { PlacedItem, RoomConfig, WallOpening } from '../types/space';
import {
  degToRad,
  detectCollisions,
  findNearestDeskForChair,
  formatArea,
  formatLength,
  getDoorLeaves,
  getRoomPolygon,
  isRugItem,
  isTuckableChair,
} from '../utils/geometry';
import {
  computeSunSimulation,
  computeWindSimulation,
  getCompassLabel,
  isLightFixture,
} from '../utils/environmentSim';
import {
  Maximize2,
  ZoomIn,
  ZoomOut,
  DoorOpen,
  DoorClosed,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
} from 'lucide-react';

export interface FloorPlan2DHandle {
  capturePNG: () => string | null;
}

interface Camera2D {
  panX: number; // px offset of room center from canvas center
  panY: number;
  zoom: number; // px per cm
}

type DragState =
  | { type: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
  | { type: 'move-item'; id: string; offsetX: number; offsetZ: number }
  | { type: 'rotate-item'; id: string }
  | { type: 'move-opening'; id: string }
  | { type: 'move-vertex'; index: number };

export const FloorPlan2D = forwardRef<FloorPlan2DHandle>((_, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const room = usePlannerStore((s) => s.room);
  const items = usePlannerStore((s) => s.items);
  const openings = usePlannerStore((s) => s.openings);
  const selection = usePlannerStore((s) => s.selection);
  const unit = usePlannerStore((s) => s.unit);
  const snapToGrid = usePlannerStore((s) => s.snapToGrid);
  const gridSize = usePlannerStore((s) => s.gridSize);
  const showDoorArcs = usePlannerStore((s) => s.showDoorArcs);
  const showDimensions = usePlannerStore((s) => s.showDimensions);
  const environment = usePlannerStore((s) => s.environment);
  const editingFloorShape = usePlannerStore((s) => s.editingFloorShape);
  const setRoomPolygon = usePlannerStore((s) => s.setRoomPolygon);

  const select = usePlannerStore((s) => s.select);
  const updateItem = usePlannerStore((s) => s.updateItem);
  const updateOpening = usePlannerStore((s) => s.updateOpening);
  const toggleDoorOpen = usePlannerStore((s) => s.toggleDoorOpen);
  const toggleAllDoors = usePlannerStore((s) => s.toggleAllDoors);
  const toggleChairTuck = usePlannerStore((s) => s.toggleChairTuck);
  const commitSnapshot = usePlannerStore((s) => s.commitSnapshot);

  const [size, setSize] = useState({ width: 800, height: 600 });
  const [camera, setCamera] = useState<Camera2D>({ panX: 0, panY: 0, zoom: 1.2 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [windPhase, setWindPhase] = useState(0);
  const dragRef = useRef<DragState | null>(null);

  const collisions = useMemo(
    () => detectCollisions(room, items, openings),
    [room, items, openings]
  );

  const sunSim = useMemo(
    () => (environment.sunEnabled ? computeSunSimulation(room, openings, environment) : null),
    [room, openings, environment]
  );

  const windSim = useMemo(
    () => (environment.windEnabled ? computeWindSimulation(room, items, openings, environment) : null),
    [room, items, openings, environment]
  );

  // Smooth wind animation loop only when wind simulation is ON
  useEffect(() => {
    if (!environment.windEnabled) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setWindPhase((p) => (p + dt * (0.35 + environment.windSpeed * 0.14)) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [environment.windEnabled, environment.windSpeed]);

  const fitToView = (w = size.width, h = size.height) => {
    const pad = 110;
    const availW = Math.max(200, w - pad * 2);
    const availH = Math.max(200, h - pad * 2);
    const zoom = Math.min(availW / room.width, availH / room.depth, 3.0);
    setCamera({ panX: 0, panY: 0, zoom: Math.max(0.25, zoom) });
  };

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      setSize({ width: Math.max(100, rect.width), height: Math.max(100, rect.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-fit when room size changes significantly on first mount
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!initializedRef.current && size.width > 120) {
      initializedRef.current = true;
      fitToView(size.width, size.height);
    }
  }, [size.width, size.height]);

  useImperativeHandle(ref, () => ({
    capturePNG: () => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      return canvas.toDataURL('image/png');
    },
  }));

  // Coordinate conversions
  const worldToScreen = (wx: number, wz: number) => {
    const cx = size.width / 2 + camera.panX;
    const cy = size.height / 2 + camera.panY;
    return {
      x: cx + (wx - room.width / 2) * camera.zoom,
      y: cy + (wz - room.depth / 2) * camera.zoom,
    };
  };

  const screenToWorld = (sx: number, sy: number) => {
    const cx = size.width / 2 + camera.panX;
    const cy = size.height / 2 + camera.panY;
    return {
      x: (sx - cx) / camera.zoom + room.width / 2,
      z: (sy - cy) / camera.zoom + room.depth / 2,
    };
  };

  // Hit-testing helpers
  const hitTestRotateHandle = (wx: number, wz: number): PlacedItem | null => {
    if (selection?.kind !== 'item') return null;
    const item = items.find((i) => i.id === selection.id);
    if (!item || item.locked) return null;
    const rad = degToRad(item.rotation);
    const handleDist = item.depth / 2 + 24 / camera.zoom;
    const hx = item.x + Math.sin(rad) * handleDist;
    const hz = item.z - Math.cos(rad) * handleDist;
    const distPx = Math.hypot(wx - hx, wz - hz) * camera.zoom;
    return distPx <= 14 ? item : null;
  };

  // Layer-sorted items: rugs at very bottom -> tucked chairs -> floor furniture -> elevated tabletop props on top!
  const sortedItems = useMemo(() => {
    const rank = (it: PlacedItem) => {
      if (isRugItem(it)) return -100;
      if (it.tuckedIn) return -10;
      return it.elevation;
    };
    return [...items].sort((a, b) => rank(a) - rank(b));
  }, [items]);

  const hitTestItem = (wx: number, wz: number): PlacedItem | null => {
    // Hit-test from top-most layer (elevated props on desks) down to rugs last!
    for (let i = sortedItems.length - 1; i >= 0; i--) {
      const item = sortedItems[i];
      const dx = wx - item.x;
      const dz = wz - item.z;
      const rad = -degToRad(item.rotation);
      const lx = dx * Math.cos(rad) - dz * Math.sin(rad);
      const lz = dx * Math.sin(rad) + dz * Math.cos(rad);
      if (Math.abs(lx) <= item.width / 2 && Math.abs(lz) <= item.depth / 2) {
        return item;
      }
    }
    return null;
  };

  const hitTestOpening = (wx: number, wz: number): WallOpening | null => {
    const tol = Math.max(14, 14 / camera.zoom);
    for (let i = openings.length - 1; i >= 0; i--) {
      const op = openings[i];
      const hw = op.width / 2;
      if (op.wall === 'north' && Math.abs(wz) <= tol && Math.abs(wx - op.offset) <= hw) return op;
      if (op.wall === 'south' && Math.abs(wz - room.depth) <= tol && Math.abs(wx - op.offset) <= hw) return op;
      if (op.wall === 'west' && Math.abs(wx) <= tol && Math.abs(wz - op.offset) <= hw) return op;
      if (op.wall === 'east' && Math.abs(wx - room.width) <= tol && Math.abs(wz - op.offset) <= hw) return op;
    }
    return null;
  };

  // Pointer handlers
  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sx, sy } = getPointerPos(e);
    const { x: wx, z: wz } = screenToWorld(sx, sy);

    // Interactive polygon vertex / edge-midpoint editing when floor shape edit mode is active
    if (editingFloorShape) {
      const poly = getRoomPolygon(room);
      // 1. Check existing vertices
      for (let i = 0; i < poly.length; i++) {
        const sp = worldToScreen(poly[i].x, poly[i].z);
        if (Math.hypot(sx - sp.x, sy - sp.y) <= 13) {
          // Right-click deletes vertex (minimum 3 vertices)
          if (e.button === 2) {
            if (poly.length > 3) {
              const next = poly.filter((_, idx) => idx !== i);
              setRoomPolygon(next, true);
            }
            return;
          }
          dragRef.current = { type: 'move-vertex', index: i };
          return;
        }
      }
      // 2. Check edge midpoint (+) handles to insert a new vertex
      if (e.button === 0) {
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % poly.length];
          const mx = (a.x + b.x) / 2;
          const mz = (a.z + b.z) / 2;
          const sp = worldToScreen(mx, mz);
          if (Math.hypot(sx - sp.x, sy - sp.y) <= 12) {
            const next = [...poly];
            next.splice(i + 1, 0, { x: Math.round(mx), z: Math.round(mz) });
            setRoomPolygon(next, true);
            dragRef.current = { type: 'move-vertex', index: i + 1 };
            return;
          }
        }
      }
    }

    if (e.button === 1 || e.shiftKey) {
      dragRef.current = {
        type: 'pan',
        startX: sx,
        startY: sy,
        origPanX: camera.panX,
        origPanY: camera.panY,
      };
      return;
    }

    const rotItem = hitTestRotateHandle(wx, wz);
    if (rotItem) {
      dragRef.current = { type: 'rotate-item', id: rotItem.id };
      return;
    }

    const item = hitTestItem(wx, wz);
    if (item) {
      select({ kind: 'item', id: item.id });
      if (!item.locked) {
        dragRef.current = {
          type: 'move-item',
          id: item.id,
          offsetX: wx - item.x,
          offsetZ: wz - item.z,
        };
      }
      return;
    }

    const opening = hitTestOpening(wx, wz);
    if (opening) {
      select({ kind: 'opening', id: opening.id });
      dragRef.current = { type: 'move-opening', id: opening.id };
      return;
    }

    select(null);
    dragRef.current = {
      type: 'pan',
      startX: sx,
      startY: sy,
      origPanX: camera.panX,
      origPanY: camera.panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy } = getPointerPos(e);
    const { x: wx, z: wz } = screenToWorld(sx, sy);
    const drag = dragRef.current;

    if (!drag) {
      const hitI = hitTestItem(wx, wz);
      const hitO = !hitI ? hitTestOpening(wx, wz) : null;
      setHoveredId(hitI?.id ?? hitO?.id ?? null);
      return;
    }

    if (drag.type === 'pan') {
      setCamera((c) => ({
        ...c,
        panX: drag.origPanX + (sx - drag.startX),
        panY: drag.origPanY + (sy - drag.startY),
      }));
      return;
    }

    if (drag.type === 'move-item') {
      let nx = wx - drag.offsetX;
      let nz = wz - drag.offsetZ;
      if (snapToGrid) {
        nx = Math.round(nx / gridSize) * gridSize;
        nz = Math.round(nz / gridSize) * gridSize;
      }
      updateItem(drag.id, { x: nx, z: nz }, false);
      return;
    }

    if (drag.type === 'rotate-item') {
      const item = items.find((i) => i.id === drag.id);
      if (!item) return;
      const angleRad = Math.atan2(wx - item.x, -(wz - item.z));
      let deg = (angleRad * 180) / Math.PI;
      if (snapToGrid) {
        deg = Math.round(deg / 15) * 15;
      }
      updateItem(drag.id, { rotation: deg }, false);
      return;
    }

    if (drag.type === 'move-opening') {
      const op = openings.find((o) => o.id === drag.id);
      if (!op) return;
      let nextOffset = op.wall === 'north' || op.wall === 'south' ? wx : wz;
      if (snapToGrid) {
        nextOffset = Math.round(nextOffset / gridSize) * gridSize;
      }
      updateOpening(drag.id, { offset: nextOffset }, false);
      return;
    }

    if (drag.type === 'move-vertex') {
      const poly = getRoomPolygon(room);
      let nx = Math.max(0, Math.min(3000, wx));
      let nz = Math.max(0, Math.min(3000, wz));
      if (snapToGrid) {
        nx = Math.round(nx / 10) * 10;
        nz = Math.round(nz / 10) * 10;
      }
      const next = poly.map((pt, idx) => (idx === drag.index ? { x: nx, z: nz } : pt));
      setRoomPolygon(next, false);
    }
  };

  const handlePointerUp = () => {
    if (dragRef.current && dragRef.current.type !== 'pan') {
      commitSnapshot();
    }
    dragRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const { x: wx, z: wz } = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const hitChair = hitTestItem(wx, wz);
    if (hitChair && isTuckableChair(hitChair)) {
      if (toggleChairTuck(hitChair.id)) return;
    }
    const opening = hitTestOpening(wx, wz);
    if (opening && opening.type !== 'window') {
      toggleDoorOpen(opening.id);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setCamera((c) => ({
      ...c,
      zoom: Math.max(0.2, Math.min(5, c.zoom * factor)),
    }));
  };

  // Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Cozy warm latte canvas background
    ctx.fillStyle = '#efe8dd';
    ctx.fillRect(0, 0, size.width, size.height);

    // Subtle workspace dot/grid
    const origin = worldToScreen(0, 0);
    const roomWpx = room.width * camera.zoom;
    const roomDpx = room.depth * camera.zoom;
    const wallTpx = Math.max(6, room.wallThickness * camera.zoom);
    const roomPoly = getRoomPolygon(room);
    const screenPoly = roomPoly.map((p) => worldToScreen(p.x, p.z));

    const traceRoomPath = () => {
      ctx.beginPath();
      screenPoly.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
    };

    // Soft outer drop shadow under the room diorama
    ctx.save();
    ctx.shadowColor = 'rgba(92, 74, 56, 0.16)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    traceRoomPath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#7c6a5a';
    ctx.lineWidth = wallTpx * 2;
    ctx.stroke();
    ctx.restore();

    // Floor fill
    traceRoomPath();
    ctx.fillStyle = room.floorColor || '#eadbc8';
    ctx.fill();

    // Night mode tint when testing interior lighting
    if (environment.lightingEnabled && environment.nightMode) {
      traceRoomPath();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.fill();
    }

    // Sunlight floor patches through windows
    if (sunSim && sunSim.sunPatches.length > 0) {
      ctx.save();
      traceRoomPath();
      ctx.clip();
      for (const patch of sunSim.sunPatches) {
        if (patch.polygon.length < 3) continue;
        ctx.beginPath();
        patch.polygon.forEach((pt, idx) => {
          const sp = worldToScreen(pt.x, pt.z);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.closePath();
        ctx.fillStyle = sunSim.colorHex;
        ctx.globalAlpha = 0.28 + sunSim.intensity * 0.24;
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Floor grid (every 50cm minor, 100cm major) clipped to actual floor polygon
    const stepCm = camera.zoom > 1.3 ? 25 : 50;
    ctx.save();
    traceRoomPath();
    ctx.clip();

    for (let x = stepCm; x < room.width; x += stepCm) {
      const sx = origin.x + x * camera.zoom;
      ctx.beginPath();
      ctx.moveTo(sx, origin.y);
      ctx.lineTo(sx, origin.y + roomDpx);
      ctx.strokeStyle = x % 100 === 0 ? 'rgba(15, 23, 42, 0.18)' : 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    for (let z = stepCm; z < room.depth; z += stepCm) {
      const sy = origin.y + z * camera.zoom;
      ctx.beginPath();
      ctx.moveTo(origin.x, sy);
      ctx.lineTo(origin.x + roomWpx, sy);
      ctx.strokeStyle = z % 100 === 0 ? 'rgba(15, 23, 42, 0.18)' : 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Inner wall crisp border
    traceRoomPath();
    ctx.strokeStyle = editingFloorShape ? '#8b5cf6' : '#5c4d40';
    ctx.lineWidth = editingFloorShape ? 2.5 : 2;
    ctx.stroke();

    // Draw wall openings (doors & windows)
    for (const op of openings) {
      const isSelected = selection?.kind === 'opening' && selection.id === op.id;
      const isBlocked = collisions.blockedDoors.has(op.id);
      drawOpening2D(
        ctx,
        op,
        room,
        camera,
        worldToScreen,
        wallTpx,
        showDoorArcs,
        isSelected,
        isBlocked,
        hoveredId === op.id
      );
    }

    // Draw furniture & decor items sorted from floor rugs -> furniture -> tabletop props!
    for (const item of sortedItems) {
      const isSelected = selection?.kind === 'item' && selection.id === item.id;
      const hasCollision =
        collisions.itemCollisions.has(item.id) ||
        collisions.doorBlockedItems.has(item.id) ||
        collisions.outOfBoundsItems.has(item.id);
      drawItem2D(
        ctx,
        item,
        camera,
        worldToScreen,
        unit,
        showDimensions,
        isSelected,
        hasCollision,
        hoveredId === item.id
      );
    }

    // Interior lighting glow overlay
    if (environment.lightingEnabled) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(origin.x, origin.y, roomWpx, roomDpx);
      ctx.clip();
      for (const item of items) {
        if (!isLightFixture(item)) continue;
        const c = worldToScreen(item.x, item.z);
        const radiusCm =
          item.archetype === 'ceiling-light'
            ? 240
            : item.archetype === 'pendant-light'
            ? 150
            : item.archetype === 'spotlight'
            ? 130
            : 140;
        const rPx = radiusCm * camera.zoom;
        const grad = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, rPx);
        grad.addColorStop(0, environment.nightMode ? 'rgba(254, 240, 138, 0.72)' : 'rgba(254, 240, 138, 0.48)');
        grad.addColorStop(0.55, 'rgba(253, 224, 71, 0.20)');
        grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rPx, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Animated wind airflow streamlines & inlet/outlet badges
    if (windSim) {
      drawWind2D(ctx, windSim, worldToScreen, windPhase);
    }

    // Room overall dimensions
    if (showDimensions) {
      drawRoomDimensions(ctx, origin, roomWpx, roomDpx, wallTpx, room, unit);
    }

    // Interactive polygon vertex handles & edge midpoint (+) handles
    if (editingFloorShape) {
      for (let i = 0; i < roomPoly.length; i++) {
        const a = roomPoly[i];
        const b = roomPoly[(i + 1) % roomPoly.length];
        const sa = screenPoly[i];
        const sb = screenPoly[(i + 1) % screenPoly.length];

        // Segment length label
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        const mx = (sa.x + sb.x) / 2;
        const my = (sa.y + sb.y) / 2;
        ctx.font = '700 10px -apple-system, sans-serif';
        const lenLabel = formatLength(segLen, unit);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(mx - 22, my - 22, 44, 15);
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lenLabel, mx, my - 14);

        // Midpoint (+) handle
        ctx.beginPath();
        ctx.arc(mx, my, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#10b981';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 11px sans-serif';
        ctx.fillText('+', mx, my + 0.5);
      }

      // Corner vertex handles
      for (let i = 0; i < screenPoly.length; i++) {
        const sp = screenPoly[i];
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#3b82f6';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Compass rose when any environment sim is active
    if (environment.sunEnabled || environment.windEnabled || environment.lightingEnabled) {
      drawCompass2D(ctx, size.width - 46, 50, environment.facingDeg, sunSim?.azimuthDeg);
    }

    ctx.restore();
  }, [
    size,
    camera,
    room,
    items,
    sortedItems,
    openings,
    selection,
    hoveredId,
    unit,
    showDoorArcs,
    showDimensions,
    collisions,
    environment,
    sunSim,
    windSim,
    windPhase,
    editingFloorShape,
  ]);

  const warningCount =
    collisions.itemCollisions.size +
    collisions.blockedDoors.size +
    collisions.outOfBoundsItems.size;
  const area = formatArea(room.width, room.depth, room.polygon);

  const selectedChair =
    selection?.kind === 'item'
      ? items.find((i) => i.id === selection.id && isTuckableChair(i))
      : undefined;
  const pairedDesk = selectedChair ? findNearestDeskForChair(selectedChair, items) : null;

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden bg-[#efe8dd]">
      <canvas
        ref={canvasRef}
        style={{ width: size.width, height: size.height }}
        className="block cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => {
          if (editingFloorShape) e.preventDefault();
        }}
        onWheel={handleWheel}
      />

      {/* Top-left cozy room badge + quick chair tuck pill */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <div className="rounded-2xl border border-[#e6dccf] bg-[#fffdf9]/92 px-3 py-1.5 text-xs text-[#3d352e] shadow-xs backdrop-blur">
          <span className="font-extrabold text-[#e05780]">2D 플랜</span>
          <span className="mx-1.5 text-[#d8cbbd]">|</span>
          <span className="font-semibold">
            {formatLength(room.width, unit)} × {formatLength(room.depth, unit)}
          </span>
          <span className="ml-1.5 text-[#8c7d6e]">
            ({area.sqm}㎡ · {area.pyeong}평)
          </span>
        </div>

        {selectedChair && pairedDesk && (
          <button
            onClick={() => toggleChairTuck(selectedChair.id)}
            className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-[#90cdf4] bg-[#f0f8ff]/95 px-3 py-1.5 text-xs font-bold text-[#2b6cb0] shadow-xs transition hover:bg-[#e1f0ff]"
          >
            {selectedChair.tuckedIn ? (
              <>
                <ArrowUpFromLine className="h-3.5 w-3.5" />
                <span>🪑 의자 밖으로 빼기</span>
              </>
            ) : (
              <>
                <ArrowDownToLine className="h-3.5 w-3.5" />
                <span>🪑 책상 속으로 넣기</span>
              </>
            )}
          </button>
        )}

        {warningCount > 0 && (
          <div className="flex items-center gap-1.5 rounded-2xl border border-[#f8a5b8] bg-[#fff0f3]/95 px-3 py-1.5 text-xs font-bold text-[#c93b63] shadow-xs backdrop-blur">
            <AlertTriangle className="h-3.5 w-3.5 text-[#e05780]" />
            {collisions.blockedDoors.size > 0
              ? '문 열림 반경에 가구가 걸려 있어요!'
              : '가구 겹침 또는 방 경계 확인'}
          </div>
        )}
      </div>

      {/* Bottom-right floating controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-2xl border border-[#e6dccf] bg-[#fffdf9]/95 p-1.5 shadow-md backdrop-blur">
        <button
          onClick={() => toggleAllDoors(true)}
          title="모든 문 열기"
          className="rounded-xl p-1.5 text-[#6e6053] hover:bg-[#faf6f0] hover:text-[#e05780]"
        >
          <DoorOpen className="h-4 w-4" />
        </button>
        <button
          onClick={() => toggleAllDoors(false)}
          title="모든 문 닫기"
          className="rounded-xl p-1.5 text-[#6e6053] hover:bg-[#faf6f0] hover:text-[#e05780]"
        >
          <DoorClosed className="h-4 w-4" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-[#e6dccf]" />
        <button
          onClick={() => setCamera((c) => ({ ...c, zoom: Math.min(5, c.zoom * 1.2) }))}
          title="확대"
          className="rounded-xl p-1.5 text-[#6e6053] hover:bg-[#faf6f0] hover:text-[#e05780]"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          onClick={() => setCamera((c) => ({ ...c, zoom: Math.max(0.2, c.zoom * 0.82) }))}
          title="축소"
          className="rounded-xl p-1.5 text-[#6e6053] hover:bg-[#faf6f0] hover:text-[#e05780]"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          onClick={() => fitToView()}
          title="화면 맞춤"
          className="rounded-xl p-1.5 text-[#6e6053] hover:bg-[#faf6f0] hover:text-[#e05780]"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>

      {/* Hint bar */}
      <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-2xl border border-[#e6dccf]/80 bg-[#fffdf9]/85 px-3 py-1 text-[11px] font-medium text-[#7a6d60] shadow-2xs md:block">
        드래그: 이동 · 소품은 책상 위에 자동 배치 · 의자 더블클릭: 책상 속 넣기/빼기 · 문 더블클릭: 열기/닫기
      </div>
    </div>
  );
});

FloorPlan2D.displayName = 'FloorPlan2D';

function drawOpening2D(
  ctx: CanvasRenderingContext2D,
  op: WallOpening,
  room: RoomConfig,
  camera: Camera2D,
  worldToScreen: (x: number, z: number) => { x: number; y: number },
  wallTpx: number,
  showDoorArcs: boolean,
  isSelected: boolean,
  isBlocked: boolean,
  isHovered: boolean
) {
  const hw = op.width / 2;
  let p1: { x: number; y: number };
  let p2: { x: number; y: number };

  if (op.wall === 'north') {
    p1 = worldToScreen(op.offset - hw, 0);
    p2 = worldToScreen(op.offset + hw, 0);
  } else if (op.wall === 'south') {
    p1 = worldToScreen(op.offset - hw, room.depth);
    p2 = worldToScreen(op.offset + hw, room.depth);
  } else if (op.wall === 'west') {
    p1 = worldToScreen(0, op.offset - hw);
    p2 = worldToScreen(0, op.offset + hw);
  } else {
    p1 = worldToScreen(room.width, op.offset - hw);
    p2 = worldToScreen(room.width, op.offset + hw);
  }

  // Clear wall gap
  ctx.save();
  ctx.strokeStyle = op.type === 'window' ? '#38bdf8' : '#e2e8f0';
  ctx.lineWidth = wallTpx + 1;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.stroke();

  if (op.type === 'window') {
    ctx.strokeStyle = isSelected ? '#2563eb' : '#0284c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (op.type === 'sliding') {
    const slideShift = op.openRatio * 0.85;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    ctx.strokeStyle = isSelected ? '#3b82f6' : op.color || '#64748b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p1.x + dx * slideShift * 0.5, p1.y + dy * slideShift * 0.5);
    ctx.lineTo(p1.x + dx * (0.55 + slideShift * 0.45), p1.y + dy * (0.55 + slideShift * 0.45));
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Hinged / double / folding door swing arcs and panels
  const leaves = getDoorLeaves(op, room);
  for (const leaf of leaves) {
    const hScreen = worldToScreen(leaf.hinge.x, leaf.hinge.z);
    const rPx = leaf.radius * camera.zoom;

    if (showDoorArcs) {
      const startA = leaf.closedAngle;
      const endA = leaf.closedAngle + leaf.maxSweepAngle;
      const ccw = leaf.maxSweepAngle < 0;

      // Translucent sweep fill
      ctx.beginPath();
      ctx.moveTo(hScreen.x, hScreen.y);
      ctx.arc(hScreen.x, hScreen.y, rPx, startA, endA, ccw);
      ctx.closePath();
      ctx.fillStyle = isBlocked
        ? 'rgba(244, 63, 94, 0.24)'
        : isSelected
        ? 'rgba(59, 130, 246, 0.20)'
        : 'rgba(14, 165, 233, 0.11)';
      ctx.fill();

      // Dashed swing arc
      ctx.beginPath();
      ctx.arc(hScreen.x, hScreen.y, rPx, startA, endA, ccw);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = isBlocked
        ? '#f43f5e'
        : isSelected
        ? '#2563eb'
        : 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = isBlocked || isSelected ? 2 : 1.25;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Current door leaf panel
    const tipX = hScreen.x + Math.cos(leaf.currentAngle) * rPx;
    const tipY = hScreen.y + Math.sin(leaf.currentAngle) * rPx;
    ctx.beginPath();
    ctx.moveTo(hScreen.x, hScreen.y);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = isBlocked
      ? '#e11d48'
      : isSelected || isHovered
      ? '#2563eb'
      : op.color || '#78350f';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.restore();
}

function drawItem2D(
  ctx: CanvasRenderingContext2D,
  item: PlacedItem,
  camera: Camera2D,
  worldToScreen: (x: number, z: number) => { x: number; y: number },
  unit: 'cm' | 'm' | 'mm',
  showDimensions: boolean,
  isSelected: boolean,
  hasCollision: boolean,
  isHovered: boolean
) {
  const center = worldToScreen(item.x, item.z);
  const wPx = item.width * camera.zoom;
  const dPx = item.depth * camera.zoom;

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(degToRad(item.rotation));

  const isRug = isRugItem(item);
  // Shadow (rugs have no drop shadow; elevated props have crisp tabletop shadow)
  ctx.shadowColor = isRug ? 'transparent' : 'rgba(61, 53, 46, 0.18)';
  ctx.shadowBlur = isSelected ? 10 : item.elevation > 10 ? 3 : 5;
  ctx.shadowOffsetY = isRug ? 0 : 2;

  if (item.tuckedIn) {
    ctx.globalAlpha = 0.82;
    ctx.setLineDash([4, 3]);
  }

  ctx.fillStyle = item.color || '#f3d5b5';
  ctx.strokeStyle = hasCollision
    ? '#f43f5e'
    : isSelected
    ? '#ff5c8a'
    : isHovered
    ? '#ff8fab'
    : isRug
    ? 'rgba(124, 106, 90, 0.35)'
    : '#5c4d40';
  ctx.lineWidth = hasCollision || isSelected ? 2.5 : 1.25;

  // Archetype-specific architectural & cozy 2D shapes
  if (
    item.archetype === 'desk-round' ||
    item.archetype === 'chair-stool' ||
    item.archetype === 'plant' ||
    item.archetype === 'mini-plant' ||
    item.archetype === 'mug-cup' ||
    item.archetype === 'rug-round' ||
    item.archetype === 'beanbag' ||
    item.archetype === 'cat-bed' ||
    item.archetype === 'desk-lamp' ||
    item.archetype === 'floor-lamp' ||
    item.archetype === 'ceiling-light' ||
    item.archetype === 'pendant-light' ||
    item.archetype === 'spotlight' ||
    item.archetype === 'air-purifier'
  ) {
    ctx.beginPath();
    ctx.ellipse(0, 0, wPx / 2, dPx / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (item.archetype === 'rug-round' && item.accentColor) {
      ctx.beginPath();
      ctx.ellipse(0, 0, wPx * 0.38, dPx * 0.38, 0, 0, Math.PI * 2);
      ctx.strokeStyle = item.accentColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else if (item.archetype === 'desk-lshape' || item.archetype === 'sofa-lshape') {
    const armW = wPx * 0.42;
    const armD = dPx * 0.45;
    ctx.beginPath();
    ctx.moveTo(-wPx / 2, -dPx / 2);
    ctx.lineTo(wPx / 2, -dPx / 2);
    ctx.lineTo(wPx / 2, dPx / 2);
    ctx.lineTo(wPx / 2 - armW, dPx / 2);
    ctx.lineTo(wPx / 2 - armW, -dPx / 2 + armD);
    ctx.lineTo(-wPx / 2, -dPx / 2 + armD);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-wPx / 2, -dPx / 2, wPx, dPx, Math.min(6, wPx * 0.12));
    ctx.fill();
    ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  // Cute 2D top-down prop details
  if (item.archetype === 'rug-rect' && item.accentColor) {
    ctx.strokeStyle = item.accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(-wPx * 0.41, -dPx * 0.38, wPx * 0.82, dPx * 0.76);
  } else if (item.archetype === 'keyboard-pad') {
    ctx.fillStyle = item.accentColor || '#fffdf9';
    ctx.fillRect(-wPx * 0.38, -dPx * 0.22, wPx * 0.52, dPx * 0.46);
    ctx.beginPath();
    ctx.arc(wPx * 0.28, 0, Math.min(wPx, dPx) * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.archetype === 'book-row') {
    const cols = ['#ffadad', '#ffd6a5', '#caffbf', '#9bf6ff', '#bdb2ff'];
    const bw = (wPx * 0.82) / cols.length;
    cols.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.fillRect(-wPx * 0.41 + idx * bw, -dPx * 0.36, bw * 0.86, dPx * 0.72);
    });
  } else if (item.archetype.startsWith('chair-') || item.archetype.startsWith('sofa-')) {
    ctx.fillStyle = 'rgba(61, 53, 46, 0.25)';
    ctx.fillRect(-wPx / 2 + 2, -dPx / 2 + 2, wPx - 4, Math.max(4, dPx * 0.2));
  } else if (item.archetype === 'bed') {
    // Pillows at head of bed
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    const pw = wPx * 0.36;
    const pd = dPx * 0.16;
    ctx.fillRect(-wPx * 0.42, -dPx * 0.42, pw, pd);
    ctx.fillRect(wPx * 0.06, -dPx * 0.42, pw, pd);
  } else if (item.archetype === 'toilet') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-wPx * 0.42, -dPx * 0.45, wPx * 0.84, dPx * 0.24);
  }

  // Collision tint overlay
  if (hasCollision) {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
    ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
  }

  // Rotation handle when selected
  if (isSelected && !item.locked) {
    const handleY = -dPx / 2 - 24;
    ctx.beginPath();
    ctx.moveTo(0, -dPx / 2);
    ctx.lineTo(0, handleY);
    ctx.strokeStyle = '#ff5c8a';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, handleY, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#ff5c8a';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Label inside item
  if (wPx > 30 && dPx > 20) {
    ctx.rotate(-degToRad(item.rotation)); // keep text upright
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Text halo for readability
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    const label = item.name.length > 10 ? item.name.slice(0, 9) + '…' : item.name;
    ctx.strokeText(label, 0, showDimensions && dPx > 38 ? -6 : 0);
    ctx.fillText(label, 0, showDimensions && dPx > 38 ? -6 : 0);

    if (showDimensions && dPx > 38 && wPx > 48) {
      const dim = `${formatLength(item.width, unit)}×${formatLength(item.depth, unit)}`;
      ctx.font = '500 9.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.strokeText(dim, 0, 8);
      ctx.fillStyle = '#334155';
      ctx.fillText(dim, 0, 8);
    }
  }

  ctx.restore();
}

function drawRoomDimensions(
  ctx: CanvasRenderingContext2D,
  origin: { x: number; y: number },
  roomWpx: number,
  roomDpx: number,
  wallTpx: number,
  room: RoomConfig,
  unit: 'cm' | 'm' | 'mm'
) {
  ctx.save();
  ctx.strokeStyle = '#9c8c7c';
  ctx.fillStyle = '#5c4d40';
  ctx.lineWidth = 1.25;
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Top horizontal dimension line
  const topY = origin.y - wallTpx - 22;
  ctx.beginPath();
  ctx.moveTo(origin.x, topY);
  ctx.lineTo(origin.x + roomWpx, topY);
  ctx.moveTo(origin.x, topY - 5);
  ctx.lineTo(origin.x, topY + 5);
  ctx.moveTo(origin.x + roomWpx, topY - 5);
  ctx.lineTo(origin.x + roomWpx, topY + 5);
  ctx.stroke();
  ctx.fillText(formatLength(room.width, unit), origin.x + roomWpx / 2, topY - 11);

  // Left vertical dimension line
  const leftX = origin.x - wallTpx - 22;
  ctx.beginPath();
  ctx.moveTo(leftX, origin.y);
  ctx.lineTo(leftX, origin.y + roomDpx);
  ctx.moveTo(leftX - 5, origin.y);
  ctx.lineTo(leftX + 5, origin.y);
  ctx.moveTo(leftX - 5, origin.y + roomDpx);
  ctx.lineTo(leftX + 5, origin.y + roomDpx);
  ctx.stroke();

  ctx.save();
  ctx.translate(leftX - 14, origin.y + roomDpx / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(formatLength(room.depth, unit), 0, 0);
  ctx.restore();

  ctx.restore();
}

function drawWind2D(
  ctx: CanvasRenderingContext2D,
  windSim: ReturnType<typeof computeWindSimulation>,
  worldToScreen: (x: number, z: number) => { x: number; y: number },
  phase: number
) {
  ctx.save();

  // Streamlines with moving dashes & directional arrowheads
  for (const line of windSim.streamlines) {
    if (line.points.length < 2) continue;
    const screenPts = line.points.map((p) => worldToScreen(p.x, p.z));

    ctx.beginPath();
    screenPts.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.strokeStyle = line.isCrossFlow ? 'rgba(56, 189, 248, 0.78)' : 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = line.isCrossFlow ? 2.5 : 2;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -phase * 44;
    ctx.stroke();
    ctx.setLineDash([]);

    // Moving arrowhead along the streamline
    const segCount = screenPts.length - 1;
    for (const offset of [0, 0.5]) {
      const f = ((phase + offset) % 1) * segCount;
      const idx = Math.min(segCount - 1, Math.floor(f));
      const frac = f - idx;
      const pA = screenPts[idx];
      const pB = screenPts[idx + 1];
      const ax = pA.x + (pB.x - pA.x) * frac;
      const ay = pA.y + (pB.y - pA.y) * frac;
      const ang = Math.atan2(pB.y - pA.y, pB.x - pA.x);

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fillStyle = line.isCrossFlow ? '#38bdf8' : '#7dd3fc';
      ctx.fill();
      ctx.restore();
    }
  }

  // Inlet / Outlet badges at windows & open doors
  for (const port of windSim.ports) {
    const sp = worldToScreen(port.center.x, port.center.z);
    const isInlet = port.role === 'inlet';
    const label = isInlet ? '바람 유입' : '배출';
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = isInlet ? '#0284c7' : '#0d9488';
    ctx.beginPath();
    ctx.roundRect(sp.x - tw / 2, sp.y - 10, tw, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sp.x, sp.y - 1);
  }

  ctx.restore();
}

function drawCompass2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  facingDeg: number,
  sunAzimuthDeg?: number
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer dial
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // True North arrow (compass 0° relative to room's facingDeg)
  const northRad = degToRad(0 - facingDeg);
  const nx = Math.sin(northRad) * 17;
  const ny = -Math.cos(northRad) * 17;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(nx, ny);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#f87171';
  ctx.font = '800 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', Math.sin(northRad) * 21, -Math.cos(northRad) * 21);

  // Sun marker on compass ring if sunEnabled
  if (sunAzimuthDeg !== undefined) {
    const sunRad = degToRad(sunAzimuthDeg - facingDeg);
    ctx.beginPath();
    ctx.arc(Math.sin(sunRad) * 20, -Math.cos(sunRad) * 20, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
  }

  // Label below dial
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 9px sans-serif';
  ctx.fillText(`상단: ${getCompassLabel(facingDeg)}`, 0, 36);

  ctx.restore();
}
