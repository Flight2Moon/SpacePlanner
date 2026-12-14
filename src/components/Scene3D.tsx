import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { usePlannerStore } from '../store/usePlannerStore';
import { detectCollisions } from '../utils/geometry';
import { buildSpace3DGroup } from '../utils/meshBuilder';
import {
  computeSunSimulation,
  computeWindSimulation,
  isLightFixture,
} from '../utils/environmentSim';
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
  const envGroupRef = useRef<THREE.Group | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const windParticlesRef = useRef<{
    meshes: THREE.Mesh[];
    paths: THREE.Vector3[][];
    speed: number;
  } | null>(null);

  const room = usePlannerStore((s) => s.room);
  const items = usePlannerStore((s) => s.items);
  const openings = usePlannerStore((s) => s.openings);
  const selection = usePlannerStore((s) => s.selection);
  const wallCutaway = usePlannerStore((s) => s.wallCutaway);
  const environment = usePlannerStore((s) => s.environment);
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
    scene.background = new THREE.Color('#f2ebe1');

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

    // Warm Cozy My Dream Setup Lighting
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0xd8c8b8, 0.95);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const dirLight = new THREE.DirectionalLight(0xfff5e4, 1.12);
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
    sunLightRef.current = dirLight;

    const fillLight = new THREE.DirectionalLight(0xffd6e0, 0.32);
    fillLight.position.set(-5, 4, -5);
    scene.add(fillLight);

    // Subtle warm pastel ground grid outside room
    const grid = new THREE.GridHelper(30, 30, 0xdcd2c4, 0xe5ddd0);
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
    let windClock = 0;
    let lastTime = performance.now();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // Animate 3D wind particles smoothly along computed streamlines
      const wp = windParticlesRef.current;
      if (wp && wp.meshes.length > 0 && wp.paths.length > 0) {
        windClock = (windClock + dt * (0.28 + wp.speed * 0.1)) % 1;
        for (let i = 0; i < wp.meshes.length; i++) {
          const path = wp.paths[i % wp.paths.length];
          if (path.length < 2) continue;
          const phaseOffset = Math.floor(i / wp.paths.length) / Math.max(1, Math.ceil(wp.meshes.length / wp.paths.length));
          const t = (windClock + phaseOffset) % 1;
          const segF = t * (path.length - 1);
          const idx = Math.min(path.length - 2, Math.floor(segF));
          const frac = segF - idx;
          const pA = path[idx];
          const pB = path[idx + 1];
          wp.meshes[i].position.lerpVectors(pA, pB, frac);
          wp.meshes[i].lookAt(pB);
        }
      }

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

  // Update 3D Environment Simulation (Sun, Interior Lights, 3D Wind Streamlines & Particles)
  useEffect(() => {
    const scene = sceneRef.current;
    const hemi = hemiLightRef.current;
    const sunLight = sunLightRef.current;
    if (!scene || !hemi || !sunLight) return;

    if (envGroupRef.current) {
      scene.remove(envGroupRef.current);
      envGroupRef.current.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    }
    windParticlesRef.current = null;

    const envGroup = new THREE.Group();
    const cx = room.width / 200;
    const cz = room.depth / 200;

    // 1. Dynamic Sun & Daylight/Night Lighting
    if (environment.sunEnabled) {
      const sunSim = computeSunSimulation(room, openings, environment);
      const dist = 12;
      sunLight.position.set(
        cx + sunSim.sunDir3D.x * dist,
        Math.max(1.2, sunSim.sunDir3D.y * dist),
        cz + sunSim.sunDir3D.z * dist
      );
      sunLight.color.set(sunSim.colorHex);
      sunLight.intensity = 0.65 + sunSim.intensity * 1.35;
      hemi.intensity = environment.nightMode ? 0.25 : 0.65;

      // Translucent warm sunlight patches on the 3D floor
      for (const patch of sunSim.sunPatches) {
        if (patch.polygon.length < 3) continue;
        const shape = new THREE.Shape();
        patch.polygon.forEach((pt, idx) => {
          const sx = pt.x * 0.01;
          const sy = -pt.z * 0.01;
          if (idx === 0) shape.moveTo(sx, sy);
          else shape.lineTo(sx, sy);
        });
        shape.closePath();
        const geo = new THREE.ShapeGeometry(shape);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(sunSim.colorHex),
          transparent: true,
          opacity: 0.22 + sunSim.intensity * 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.008;
        envGroup.add(mesh);
      }
    } else if (environment.lightingEnabled && environment.nightMode) {
      // Cozy twilight night mode for dramatic interior & neon lighting
      sunLight.intensity = 0.14;
      hemi.intensity = 0.22;
      scene.background = new THREE.Color('#211d30');
    } else {
      sunLight.position.set(cx + 5, 9, cz + 4);
      sunLight.color.set('#fff5e4');
      sunLight.intensity = 1.12;
      hemi.intensity = 0.95;
      scene.background = new THREE.Color('#f2ebe1');
    }

    // 2. Interior Light Fixtures (real Three.js PointLights + translucent light cones)
    if (environment.lightingEnabled) {
      const lightItems = items.filter(isLightFixture);
      for (const item of lightItems) {
        const lx = item.x * 0.01;
        const lz = item.z * 0.01;
        const ly = Math.max(0.4, (item.elevation + item.height * 0.4) * 0.01);

        const intensity =
          item.archetype === 'ceiling-light'
            ? 3.2
            : item.archetype === 'pendant-light'
            ? 2.2
            : 1.8;
        const distance = item.archetype === 'ceiling-light' ? 7.5 : 4.8;

        const ptLight = new THREE.PointLight(0xfff1c9, intensity, distance, 1.5);
        ptLight.position.set(lx, ly, lz);
        envGroup.add(ptLight);

        // Translucent volumetric light cone illusion
        const coneH = Math.max(0.5, ly - 0.05);
        const coneR = item.archetype === 'ceiling-light' ? 1.5 : 0.9;
        const coneGeo = new THREE.ConeGeometry(coneR, coneH, 24, 1, true);
        const coneMat = new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: environment.nightMode ? 0.16 : 0.09,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(lx, ly - coneH / 2, lz);
        envGroup.add(cone);
      }
    }

    // 3. 3D Wind Airflow Streamlines & Moving Air Particles
    if (environment.windEnabled) {
      const windSim = computeWindSimulation(room, items, openings, environment);
      const paths3D: THREE.Vector3[][] = [];

      for (const line of windSim.streamlines) {
        if (line.points.length < 2) continue;
        const pts3D = line.points.map(
          (p, idx) =>
            new THREE.Vector3(
              p.x * 0.01,
              1.05 + Math.sin(idx * 0.45) * 0.12,
              p.z * 0.01
            )
        );
        paths3D.push(pts3D);

        const curve = new THREE.CatmullRomCurve3(pts3D);
        const tubeGeo = new THREE.TubeGeometry(curve, Math.max(12, pts3D.length * 3), 0.014, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: line.isCrossFlow ? 0x38bdf8 : 0x7dd3fc,
          transparent: true,
          opacity: 0.45,
        });
        envGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
      }

      if (paths3D.length > 0) {
        const meshes: THREE.Mesh[] = [];
        const coneGeo = new THREE.ConeGeometry(0.055, 0.16, 8);
        coneGeo.rotateX(Math.PI / 2); // align tip to +Z for lookAt
        const coneMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

        const particlesPerPath = 3;
        for (let k = 0; k < paths3D.length * particlesPerPath; k++) {
          const m = new THREE.Mesh(coneGeo, coneMat);
          envGroup.add(m);
          meshes.push(m);
        }
        windParticlesRef.current = {
          meshes,
          paths: paths3D,
          speed: environment.windSpeed,
        };
      }
    }

    scene.add(envGroup);
    envGroupRef.current = envGroup;
  }, [room, items, openings, environment]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#f2ebe1]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left cozy badge */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-2xl border border-[#e6dccf] bg-[#fffdf9]/92 px-3 py-1.5 text-xs text-[#3d352e] shadow-xs backdrop-blur">
        <span className="font-extrabold text-[#38a169]">3D 마이 룸</span>
        <span className="mx-1.5 text-[#d8cbbd]">|</span>
        <span className="font-medium text-[#7a6d60]">좌클릭: 회전 · 우클릭: 이동 · 휠: 줌</span>
      </div>

      {/* Bottom-right camera presets & wall cutaway */}
      <div className="absolute bottom-3 right-3 flex flex-wrap items-center gap-1 rounded-2xl border border-[#e6dccf] bg-[#fffdf9]/95 p-1.5 text-xs font-semibold shadow-md backdrop-blur">
        <button
          onClick={() => setCameraPreset('iso')}
          className="rounded-xl px-2.5 py-1 text-[#5c5046] hover:bg-[#faf6f0] hover:text-[#e05780]"
          title="아늑한 디오라마 뷰"
        >
          <span className="flex items-center gap-1"><Box className="h-3.5 w-3.5" />디오라마</span>
        </button>
        <button
          onClick={() => setCameraPreset('top')}
          className="rounded-xl px-2.5 py-1 text-[#5c5046] hover:bg-[#faf6f0] hover:text-[#e05780]"
          title="탑뷰"
        >
          탑뷰
        </button>
        <button
          onClick={() => setCameraPreset('inside')}
          className="rounded-xl px-2.5 py-1 text-[#5c5046] hover:bg-[#faf6f0] hover:text-[#e05780]"
          title="방 안 시점"
        >
          <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" />방 안</span>
        </button>
        <div className="mx-0.5 h-4 w-px bg-[#e6dccf]" />
        <button
          onClick={toggleWallCutaway}
          className={`rounded-xl px-2.5 py-1 transition ${
            wallCutaway
              ? 'bg-[#ffe5ec] text-[#e05780]'
              : 'text-[#5c5046] hover:bg-[#faf6f0]'
          }`}
          title="앞쪽 벽 낮추기 (디오라마 모드)"
        >
          <span className="flex items-center gap-1"><Layers className="h-3.5 w-3.5" />벽 낮추기</span>
        </button>
        <button
          onClick={() => toggleAllDoors(true)}
          title="모든 문 열기"
          className="rounded-xl p-1.5 text-[#5c5046] hover:bg-[#faf6f0] hover:text-[#e05780]"
        >
          <DoorOpen className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => toggleAllDoors(false)}
          title="모든 문 닫기"
          className="rounded-xl p-1.5 text-[#5c5046] hover:bg-[#faf6f0] hover:text-[#e05780]"
        >
          <DoorClosed className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
});

Scene3D.displayName = 'Scene3D';
