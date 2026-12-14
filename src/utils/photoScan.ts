import { FURNITURE_CATALOG } from '../data/catalog';
import { PlacedItem, RoomConfig, ScanDetection } from '../types/space';

const COCO_TO_CATALOG: Record<string, { catalogId: string; label: string }> = {
  chair: { catalogId: 'chair-office', label: '의자' },
  couch: { catalogId: 'sofa-3', label: '소파' },
  bed: { catalogId: 'bed-queen', label: '침대' },
  'dining table': { catalogId: 'desk-office-120', label: '책상/테이블' },
  tv: { catalogId: 'tv-65', label: 'TV / 모니터' },
  laptop: { catalogId: 'desk-office-120', label: '책상 (노트북 감지)' },
  refrigerator: { catalogId: 'fridge-double', label: '냉장고' },
  sink: { catalogId: 'kitchen-sink', label: '싱크대/세면대' },
  toilet: { catalogId: 'toilet', label: '양변기' },
  'potted plant': { catalogId: 'plant', label: '실내 화분' },
  bench: { catalogId: 'chair-bench', label: '벤치' },
  book: { catalogId: 'bookshelf-mid', label: '책장 (도서 감지)' },
  oven: { catalogId: 'kitchen-stove', label: '오븐/조리대' },
  microwave: { catalogId: 'kitchen-cabinet', label: '주방 가전/수납장' },
};

let cachedModel: import('@tensorflow-models/coco-ssd').ObjectDetection | null = null;

export async function loadObjectDetector(
  onProgress?: (msg: string) => void
): Promise<import('@tensorflow-models/coco-ssd').ObjectDetection> {
  if (cachedModel) return cachedModel;
  onProgress?.('브라우저 AI 엔진(TensorFlow.js) 초기화 중...');
  const tf = await import('@tensorflow/tfjs');
  await tf.ready();
  onProgress?.('가구 인식 AI 모델(COCO-SSD) 로드 중... (최초 1회)');
  const cocoSsd = await import('@tensorflow-models/coco-ssd');
  cachedModel = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
  return cachedModel;
}

/**
 * Analyzes an image or video element using browser-local AI object detection
 * and projects bounding boxes onto the 2D room floor plane.
 */
export async function analyzeSpacePhoto(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  room: RoomConfig,
  onProgress?: (msg: string) => void
): Promise<ScanDetection[]> {
  const model = await loadObjectDetector(onProgress);
  onProgress?.('사진에서 공간 내 가구·가전 분석 중...');

  const predictions = await model.detect(source, 20, 0.28);
  const imgW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
      ? source.naturalWidth || source.width
      : source.width;
  const imgH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
      ? source.naturalHeight || source.height
      : source.height;

  const detections: ScanDetection[] = [];

  for (let i = 0; i < predictions.length; i++) {
    const p = predictions[i];
    const mapped = COCO_TO_CATALOG[p.class];
    if (!mapped) continue;

    const [bx, by, bw, bh] = p.bbox;
    // Perspective projection heuristic:
    // - Horizontal center maps linearly across room width (with 12% wall margin)
    // - Bottom edge of bounding box (by + bh) correlates with depth from camera:
    //   higher in frame => farther (near north wall, z ~ 0.15*depth),
    //   lower in frame => closer (near south wall, z ~ 0.85*depth)
    const normX = Math.max(0.1, Math.min(0.9, (bx + bw / 2) / Math.max(1, imgW)));
    const bottomRatio = Math.max(0.2, Math.min(0.95, (by + bh) / Math.max(1, imgH)));
    const normZ = Math.max(0.12, Math.min(0.88, (bottomRatio - 0.18) / 0.78));

    detections.push({
      id: `scan-${Date.now()}-${i}`,
      cocoClass: p.class,
      score: p.score,
      bbox: [bx, by, bw, bh],
      catalogId: mapped.catalogId,
      label: mapped.label,
      estimatedX: Math.round(normX * room.width),
      estimatedZ: Math.round(normZ * room.depth),
      rotation: 0,
      selected: true,
    });
  }

  return detections;
}

/** Converts confirmed scan detections into PlacedItem[] ready for the planner store. */
export function buildItemsFromDetections(
  detections: ScanDetection[],
  room: RoomConfig
): PlacedItem[] {
  const result: PlacedItem[] = [];
  for (const det of detections) {
    if (!det.selected) continue;
    const cat = FURNITURE_CATALOG.find((c) => c.id === det.catalogId);
    if (!cat) continue;

    const x = Math.max(cat.width / 2, Math.min(room.width - cat.width / 2, det.estimatedX));
    const z = Math.max(cat.depth / 2, Math.min(room.depth - cat.depth / 2, det.estimatedZ));

    result.push({
      id: `scanned-${Math.random().toString(36).slice(2, 9)}`,
      catalogId: cat.id,
      name: `${cat.name} (스캔)`,
      category: cat.category,
      archetype: cat.archetype,
      x: Math.round(x),
      z: Math.round(z),
      elevation: cat.elevation ?? 0,
      width: cat.width,
      depth: cat.depth,
      height: cat.height,
      rotation: det.rotation,
      color: cat.color,
      accentColor: cat.accentColor,
    });
  }
  return result;
}
