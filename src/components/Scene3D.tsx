import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { usePlannerStore } from '../store/usePlannerStore';
import { detectCollisions } from '../utils/geometry';
import { buildSpace3DGroup } from '../utils/meshBuilder';
import { Box, Eye, Layers, DoorOpen, DoorClosed } from 'lucide-react';

export interface Scene3DHandle {
  capturePNG: () => string | null;
}

export const Scene3D = forwardRef<Scene3DHandle>((_, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const spaceGroupRef = useRef<THREE.Group | null>(null);

  const room = usePlannerStore((s) => s.room);
  const items = usePlannerStore((s) => s.items);
  const openings = usePlannerStore((s) => s.openings);
  const selection = usePlannerStore((s) => s.selection);
  const wallCutaway = usePlannerStore((s) => s.wallCutaway);
  const toggleWallCutaway = usePlannerStore((s) => s.toggleWallCutaway);
  const toggleAllDoors = usePlannerStore((s) => s.toggleAllDoors);
  const select = usePlannerStore((s) => s.select);

  const collisions = useMemo(
    () => detectCollisions(room, items, openings),
    [room, items, openings]
  );

  const collisionIds = useMemo(() => {
    const s = new Set<string>();
    collisions.itemCollisions.forEach((id) => s.add(id));
    collisions.doorBlockedItems.forEach((id) => s.add(id));
    collisions.outOfBoundsItems.forEach((id) => s.add(id));
    return s;
  }, [collisions]);

  const setCameraPreset = (preset: 'iso' | 'top' | 'front' | 'inside') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const cx = room.width / 200;
    const cz = room.depth / 200;
    const span = Math.max(room.width, room.depth) / 100;

    if (preset === 'iso') {
      cam.position.set(cx + span * 0.95, span * 0.85, cz + span * 0.95);
      ctrl.target.set(cx, 0.7, cz);
    } else if (preset === 'top') {
      cam.position.set(cx, span * 1.45, cz + 0.01);
      ctrl.target.set(cx, 0, cz);
    } else if (preset === 'front') {
      cam.position.set(cx, 1.8, cz + span * 1.35);
      ctrl.target.set(cx, 0.9, cz);
    } else {
      // Eye-level inside view
      cam.position.set(cx, 1.55, Math.max(0.4, room.depth / 100 - 0.5));
      ctrl.target.set(cx, 1.15, cz * 0.35);
    }
    ctrl.update();
  };

  useImperativeHandle(ref, () => ({
    capturePNG: () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
  }));

  // Initialize Three.js once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1120');

    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 100);
    const cx = room.width / 200;
    const cz = room.depth / 200;
    const span = Math.max(room.width, room.depth) / 100;
    camera.position.set(cx + span * 0.95, span * 0.85, cz + span * 0.95);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(cx, 0.7, cz);
    controls.update();

    // Lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.85);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.05);
    dirLight.position.set(cx + 5, 9, cz + 4);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 30;
    dirLight.shadow.camera.left = -10;
    dirLight.shadow.camera.right = 10;
    dirLight.shadow.camera.top = 10;
    dirLight.shadow.camera.bottom = -10;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.35);
    fillLight.position.set(-5, 4, -5);
    scene.add(fillLight);

    // Subtle ground grid outside room
    const grid = new THREE.GridHelper(30, 30, 0x1e293b, 0x1e293b);
    grid.position.set(cx, -0.085, cz);
    scene.add(grid);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;

    // Click raycasting for selecting items in 3D
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      if (!spaceGroupRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(spaceGroupRef.current.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (obj.userData?.kind === 'item') {
            select({ kind: 'item', id: obj.userData.id });
            return;
          }
          if (obj.userData?.kind === 'opening') {
            select({ kind: 'opening', id: obj.userData.id });
            return;
          }
          obj = obj.parent;
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      const w = Math.max(100, rect.width);
      const h = Math.max(100, rect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild 3D geometry whenever space state changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (spaceGroupRef.current) {
      scene.remove(spaceGroupRef.current);
      spaceGroupRef.current.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    }

    const nextGroup = buildSpace3DGroup(room, items, openings, {
      selectedId: selection?.kind === 'item' ? selection.id : null,
      collisionIds,
      wallCutaway,
      includeGuides: true,
    });
    scene.add(nextGroup);
    spaceGroupRef.current = nextGroup;
  }, [room, items, openings, selection, collisionIds, wallCutaway]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left badge */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-slate-700/70 bg-slate-900/85 px-2.5 py-1.5 text-xs text-slate-200 backdrop-blur">
        <span className="font-semibold text-emerald-400">3D 프리뷰</span>
        <span className="mx-1.5 text-slate-600">|</span>
        <span className="text-slate-400">좌클릭: 회전 · 우클릭: 이동 · 휠: 줌</span>
      </div>

      {/* Bottom-right camera presets & wall cutaway */}
      <div className="absolute bottom-3 right-3 flex flex-wrap items-center gap-1 rounded-xl border border-slate-700/70 bg-slate-900/90 p-1.5 text-xs shadow-lg backdrop-blur">
        <button
          onClick={() => setCameraPreset('iso')}
          className="rounded-lg px-2 py-1 text-slate-300 hover:bg-slate-800 hover:text-white"
          title="등각 투시도"
        >
          <span className="flex items-center gap-1"><Box className="h-3.5 w-3.5" />투시</span>
        </button>
        <button
          onClick={() => setCameraPreset('top')}
          className="rounded-lg px-2 py-1 text-slate-300 hover:bg-slate-800 hover:text-white"
          title="탑뷰"
        >
          탑뷰
        </button>
        <button
          onClick={() => setCameraPreset('inside')}
          className="rounded-lg px-2 py-1 text-slate-300 hover:bg-slate-800 hover:text-white"
          title="실내 1인칭 시점"
        >
          <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" />실내</span>
        </button>
        <div className="mx-0.5 h-4 w-px bg-slate-700" />
        <button
          onClick={toggleWallCutaway}
          className={`rounded-lg px-2 py-1 ${
            wallCutaway ? 'bg-blue-600/30 text-blue-300' : 'text-slate-300 hover:bg-slate-800'
          }`}
          title="앞쪽 벽면 낮추기 (내부 보기)"
        >
          <span className="flex items-center gap-1"><Layers className="h-3.5 w-3.5" />벽 투시</span>
        </button>
        <button
          onClick={() => toggleAllDoors(true)}
          title="모든 문 열기"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <DoorOpen className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => toggleAllDoors(false)}
          title="모든 문 닫기"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <DoorClosed className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
});

Scene3D.displayName = 'Scene3D';
