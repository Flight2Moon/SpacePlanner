import React, { useEffect, useRef, useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { ScanDetection } from '../types/space';
import { analyzeSpacePhoto, buildItemsFromDetections } from '../utils/photoScan';
import { Camera, Upload, Sparkles, Check, X, Loader2, RefreshCw } from 'lucide-react';

interface PhotoScanModalProps {
  open: boolean;
  onClose: () => void;
}

export const PhotoScanModal: React.FC<PhotoScanModalProps> = ({ open, onClose }) => {
  const room = usePlannerStore((s) => s.room);
  const addScannedItems = usePlannerStore((s) => s.addScannedItems);

  const [mode, setMode] = useState<'upload' | 'camera'>('upload');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [detections, setDetections] = useState<ScanDetection[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const imgRef = useRef<HTMLImageElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
    }
    return () => stopCamera();
  }, [open]);

  // Draw bounding boxes over scanned image
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !imageUrl) return;

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    for (const det of detections) {
      const [bx, by, bw, bh] = det.bbox;
      ctx.strokeStyle = det.selected ? '#38bdf8' : '#64748b';
      ctx.lineWidth = Math.max(3, w / 220);
      ctx.strokeRect(bx, by, bw, bh);

      const label = `${det.label} ${Math.round(det.score * 100)}%`;
      const fontSize = Math.max(14, Math.round(w / 42));
      ctx.font = `700 ${fontSize}px sans-serif`;
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = det.selected ? '#0284c7' : '#475569';
      ctx.fillRect(bx, Math.max(0, by - fontSize - 8), tw, fontSize + 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, bx + 6, Math.max(fontSize, by - 4));
    }
  }, [detections, imageUrl]);

  if (!open) return null;

  const startCamera = async () => {
    setErrorMsg('');
    setMode('camera');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setErrorMsg('카메라에 접근할 수 없습니다. 브라우저 권한을 확인하거나 사진 업로드를 이용하세요.');
      setMode('upload');
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth || 1280;
    c.height = video.videoHeight || 720;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setMode('upload');
    setImageUrl(dataUrl);
    setDetections([]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setDetections([]);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const runAnalysis = async () => {
    const img = imgRef.current;
    if (!img) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const results = await analyzeSpacePhoto(img, room, setStatusMsg);
      setDetections(results);
      if (results.length === 0) {
        setStatusMsg('인식된 가구가 없습니다. 공간 전체가 잘 보이는 밝은 사진으로 다시 시도해보세요.');
      } else {
        setStatusMsg(`${results.length}개의 가구·가전을 감지했습니다! 아래에서 확인 후 공간에 배치하세요.`);
      }
    } catch (err) {
      setErrorMsg(
        `AI 분석 중 오류가 발생했습니다: ${err instanceof Error ? err.message : '알 수 없는 오류'}`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleApplyToRoom = () => {
    const placed = buildItemsFromDetections(detections, room);
    if (placed.length > 0) {
      addScannedItems(placed);
    }
    onClose();
  };

  const toggleDetection = (id: string) => {
    setDetections((prev) =>
      prev.map((d) => (d.id === id ? { ...d, selected: !d.selected } : d))
    );
  };

  const selectedCount = detections.filter((d) => d.selected).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-sm font-bold">AI 사진 3D 공간 스캔 & 자동 사전 배치</h2>
              <p className="text-[11px] text-slate-400">
                100% 브라우저 로컬 AI로 사진 속 가구·가전을 인식하여 2D/3D 공간에 자동 배치합니다 (공동 작업 중이면 PC로 실시간 동기화)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Mode buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium hover:border-blue-500 hover:bg-slate-700">
              <Upload className="h-4 w-4 text-blue-400" />
              <span>사진 업로드 / 휴대폰 앨범</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <button
              onClick={startCamera}
              className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium hover:border-emerald-500 hover:bg-slate-700"
            >
              <Camera className="h-4 w-4 text-emerald-400" />
              <span>실시간 카메라 촬영</span>
            </button>

            {imageUrl && (
              <button
                onClick={runAnalysis}
                disabled={loading}
                className="ml-auto flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{loading ? 'AI 분석 중...' : 'AI 가구 인식 실행'}</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {statusMsg && !errorMsg && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/40 px-3.5 py-2 text-xs text-sky-200">
              {statusMsg}
            </div>
          )}

          {/* Camera Live View */}
          {mode === 'camera' && (
            <div className="relative overflow-hidden rounded-xl border border-slate-700 bg-black">
              <video ref={videoRef} playsInline muted className="max-h-80 w-full object-contain" />
              <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-2">
                <button
                  onClick={captureFromCamera}
                  className="flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 shadow-lg hover:bg-emerald-400"
                >
                  <Camera className="h-4 w-4" /> 이 장면 촬영하기
                </button>
                <button
                  onClick={() => {
                    stopCamera();
                    setMode('upload');
                  }}
                  className="rounded-full bg-slate-800/90 px-4 py-2 text-xs text-slate-200"
                >
                  취소
                </button>
              </div>
            </div>
          )}

          {/* Image Preview + Bounding Box Overlay */}
          {mode === 'upload' && imageUrl && (
            <div className="relative flex justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <div className="relative inline-block">
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt="Scanned space"
                  onLoad={() => setDetections([])}
                  className="max-h-72 w-auto object-contain"
                />
                <canvas
                  ref={overlayCanvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
              </div>
            </div>
          )}

          {mode === 'upload' && !imageUrl && (
            <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/50 text-center">
              <Camera className="mb-2 h-8 w-8 text-slate-500" />
              <p className="text-xs font-medium text-slate-300">
                방·사무실·거실 사진을 업로드하거나 휴대폰 카메라로 촬영하세요.
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                의자, 소파, 책상, 침대, TV, 냉장고, 싱크대, 변기, 화분 등을 자동 인식하여 사전 배치합니다.
              </p>
            </div>
          )}

          {/* Detected items checklist */}
          {detections.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  인식된 가구 목록 ({selectedCount}/{detections.length} 선택됨)
                </span>
                <button
                  onClick={runAnalysis}
                  className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" /> 다시 분석
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {detections.map((det) => (
                  <button
                    key={det.id}
                    onClick={() => toggleDetection(det.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      det.selected
                        ? 'border-sky-500/60 bg-sky-950/30 text-white'
                        : 'border-slate-800 bg-slate-950/40 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          det.selected ? 'border-sky-400 bg-sky-500 text-slate-950' : 'border-slate-600'
                        }`}
                      >
                        {det.selected && <Check className="h-3 w-3" />}
                      </div>
                      <div>
                        <div className="font-semibold">{det.label}</div>
                        <div className="text-[10px] text-slate-400">
                          추정 위치: X {det.estimatedX}cm, Z {det.estimatedZ}cm · 신뢰도 {Math.round(det.score * 100)}%
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
          >
            닫기
          </button>
          <button
            onClick={handleApplyToRoom}
            disabled={selectedCount === 0}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
          >
            선택한 {selectedCount}개 공간에 자동 배치
          </button>
        </div>
      </div>
    </div>
  );
};
