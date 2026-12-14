import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { PlacedItem, RoomConfig, WallOpening } from '../types/space';
import { buildSpace3DGroup } from './meshBuilder';
import { formatFileTimestamp } from './shareLink';

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Exports the entire room + walls + doors + furniture as a binary 3D .STL file.
 * Scaled to millimeters (standard STL/CAD unit) with Z-up orientation.
 */
export function exportSpaceToSTL(
  room: RoomConfig,
  items: PlacedItem[],
  openings: WallOpening[],
  options?: { wallCutaway?: boolean; scaleToMillimeters?: boolean }
): void {
  const exporter = new STLExporter();
  const root = new THREE.Group();
  const space = buildSpace3DGroup(room, items, openings, {
    wallCutaway: options?.wallCutaway ?? false,
    includeGuides: false,
  });

  // Standard STL convention: Z-up, units in mm (1m -> 1000mm)
  const scale = options?.scaleToMillimeters === false ? 100 : 1000;
  space.scale.set(scale, scale, scale);
  space.rotation.x = Math.PI / 2;
  root.add(space);
  root.updateMatrixWorld(true);

  const binary = exporter.parse(root, { binary: true });
  const blob = new Blob([binary], { type: 'application/octet-stream' });
  const safeName = (room.name || 'SpacePlanner').replace(/[^\w가-힣-]+/g, '_');
  triggerDownload(blob, `${safeName}_3D_${formatFileTimestamp()}.stl`);

  // Clean up temporary geometries/materials
  space.traverse((obj) => {
    if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
    const mat = (obj as THREE.Mesh).material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}
