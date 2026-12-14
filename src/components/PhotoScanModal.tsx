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
      ctx.strokeStyle = det.selected ? '#ff7597' : '#a89a8b';
      ctx.lineWidth = Math.max(3, w / 220);
      ctx.strokeRect(bx, by, bw, bh);

      const label = `${det.label} ${Math.round(det.score * 100)}%`;
      const fontSize = Math.max(14, Math.round(w / 42));
      ctx.font = `700 ${fontSize}px sans-serif`;
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = det.selected ? '#ff7597' : '#8c7d6e';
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
      setErrorMsg('카메라에 접근할 수 없어요. 권한을 허용하거나 사진 업로드를 이용해 주세요.');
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
        setStatusMsg('인식된 가구가 없어요. 방 전체가 밝게 나온 사진으로 다시 시도해 보세요.');
      } else {
        setStatusMsg(`${results.length}개의 가구·소품을 찾았어요! 확인 후 방에 놓아보세요.`);
      }
    } catch (err) {
      setErrorMsg(
        `AI 분석 중 오류가 발생했어요: ${err instanceof Error ? err.message : '알 수 없는 오류'}`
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3d352e]/45 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#e6dccf] bg-[#fffdf9] text-[#3d352e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#efe7dc] bg-[#faf6f0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eef7ff] text-[#2b6cb0]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">AI 사진 스캔 & 내 방 자동 꾸미기</h2>
              <p className="text-[11px] text-[#8c7d6e]">
                사진 한 장으로 방 안의 책상·의자·소파·침대·TV·냉장고·화분을 인식해 자동 배치합니다
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#8c7d6e] hover:bg-[#efe7dc] hover:text-[#3d352e]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-[#e3d9cc] bg-[#faf6f0] px-3.5 py-2 text-xs font-bold text-[#5c5046] hover:border-[#ff8fab] hover:bg-white">
              <Upload className="h-4 w-4 text-[#ff7597]" />
              <span>사진 업로드 / 앨범</span>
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
              className="flex items-center gap-2 rounded-2xl border border-[#e3d9cc] bg-[#faf6f0] px-3.5 py-2 text-xs font-bold text-[#5c5046] hover:border-[#52b788] hover:bg-white"
            >
              <Camera className="h-4 w-4 text-[#52b788]" />
              <span>카메라로 직접 찍기</span>
            </button>

            {imageUrl && (
              <button
                onClick={runAnalysis}
                disabled={loading}
                className="ml-auto flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff7597] to-[#ff9770] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{loading ? 'AI 분석 중...' : 'AI 가구 찾기'}</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-2xl border border-[#f8a5b8] bg-[#fff0f3] px-3.5 py-2.5 text-xs font-semibold text-[#b8325b]">
              {errorMsg}
            </div>
          )}

          {statusMsg && !errorMsg && (
            <div className="rounded-2xl border border-[#bde0fe] bg-[#f0f8ff] px-3.5 py-2 text-xs font-semibold text-[#2b6cb0]">
              {statusMsg}
            </div>
          )}

          {mode === 'camera' && (
            <div className="relative overflow-hidden rounded-2xl border border-[#e3d9cc] bg-black">
              <video ref={videoRef} playsInline muted className="max-h-80 w-full object-contain" />
              <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-2">
                <button
                  onClick={captureFromCamera}
                  className="flex items-center gap-2 rounded-full bg-[#52b788] px-5 py-2 text-xs font-extrabold text-white shadow-lg hover:bg-[#40916c]"
                >
                  <Camera className="h-4 w-4" /> 이 장면 촬영하기
                </button>
                <button
                  onClick={() => {
                    stopCamera();
                    setMode('upload');
                  }}
                  className="rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-[#3d352e]"
                >
                  취소
                </button>
              </div>
            </div>
          )}

          {mode === 'upload' && imageUrl && (
            <div className="relative flex justify-center overflow-hidden rounded-2xl border border-[#efe7dc] bg-[#faf6f0]">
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
            <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfd5c7] bg-[#faf6f0] text-center">
              <Camera className="mb-2 h-8 w-8 text-[#b0a191]" />
              <p className="text-xs font-bold text-[#5c5046]">
                꾸미고 싶은 방 사진을 업로드하거나 카메라로 촬영해 보세요!
              </p>
              <p className="mt-1 text-[11px] text-[#8c7d6e]">
                의자, 소파, 책상, 침대, TV, 냉장고, 싱크대, 화분 등을 자동으로 찾아 방에 놓아줍니다.
              </p>
            </div>
          )}

          {detections.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold text-[#3d352e]">
                  찾은 가구 ({selectedCount}/{detections.length} 선택됨)
                </span>
                <button
                  onClick={runAnalysis}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#8c7d6e] hover:text-[#3d352e]"
                >
                  <RefreshCw className="h-3 w-3" /> 다시 찾기
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {detections.map((det) => (
                  <button
                    key={det.id}
                    onClick={() => toggleDetection(det.id)}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-left text-xs transition ${
                      det.selected
                        ? 'border-[#ff8fab] bg-[#fff5f8] text-[#3d352e]'
                        : 'border-[#efe7dc] bg-[#faf6f0] text-[#9c8c7c]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          det.selected
                            ? 'border-[#ff7597] bg-[#ff7597] text-white'
                            : 'border-[#cfc3b4] bg-white'
                        }`}
                      >
                        {det.selected && <Check className="h-3 w-3" />}
                      </div>
                      <div>
                        <div className="font-bold">{det.label}</div>
                        <div className="text-[10px] text-[#8c7d6e]">
                          위치 X {det.estimatedX}cm, Z {det.estimatedZ}cm · {Math.round(det.score * 100)}%
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#efe7dc] bg-[#faf6f0]/70 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-xl border border-[#e3d9cc] bg-white px-4 py-2 text-xs font-bold text-[#6e6053] hover:bg-[#faf6f0]"
          >
            닫기
          </button>
          <button
            onClick={handleApplyToRoom}
            disabled={selectedCount === 0}
            className="rounded-xl bg-[#52b788] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#40916c] disabled:opacity-40"
          >
            선택한 {selectedCount}개 방에 배치하기
          </button>
        </div>
      </div>
    </div>
  );
};
