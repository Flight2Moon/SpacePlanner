import React, { useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { exportSpaceToDXF, exportSpaceToSVG } from '../utils/exportCAD';
import { exportSpaceToSTL, triggerDataUrlDownload, triggerDownload } from '../utils/exportSTL';
import { SpaceStateData } from '../types/space';
import { Download, Box, Image, FileCode2, Upload, X, Check } from 'lucide-react';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  onCapture2D: () => string | null;
  onCapture3D: () => string | null;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  onCapture2D,
  onCapture3D,
}) => {
  const room = usePlannerStore((s) => s.room);
  const items = usePlannerStore((s) => s.items);
  const openings = usePlannerStore((s) => s.openings);
  const inventory = usePlannerStore((s) => s.inventory);
  const unit = usePlannerStore((s) => s.unit);
  const exportStateData = usePlannerStore((s) => s.exportStateData);
  const applyRemoteState = usePlannerStore((s) => s.applyRemoteState);

  const [stlCutaway, setStlCutaway] = useState(false);
  const [includeLeftovers, setIncludeLeftovers] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const safeName = (room.name || 'SpacePlanner').replace(/[^\w가-힣-]+/g, '_');

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2400);
  };

  const handleExportSTL = () => {
    exportSpaceToSTL(room, items, openings, { wallCutaway: stlCutaway, scaleToMillimeters: true });
    notify('3D STL 파일이 다운로드되었습니다!');
  };

  const handleExport3DImage = () => {
    const url = onCapture3D();
    if (!url) {
      notify('3D 뷰가 활성화되어 있어야 3D 이미지를 저장할 수 있습니다 (분할 또는 3D 뷰).');
      return;
    }
    triggerDataUrlDownload(url, `${safeName}_3D_Render.png`);
    notify('3D 렌더링 PNG 이미지가 저장되었습니다!');
  };

  const handleExport2DImage = () => {
    const url = onCapture2D();
    if (!url) {
      notify('2D 뷰가 활성화되어 있어야 2D 이미지를 저장할 수 있습니다 (분할 또는 2D 뷰).');
      return;
    }
    triggerDataUrlDownload(url, `${safeName}_2D_FloorPlan.png`);
    notify('2D 평면도 PNG 이미지가 저장되었습니다!');
  };

  const handleExportDXF = () => {
    exportSpaceToDXF(room, items, openings, {
      includeLeftovers,
      leftovers: inventory,
    });
    notify('AutoCAD 호환 2D DXF CAD 도면이 저장되었습니다!');
  };

  const handleExportSVG = () => {
    exportSpaceToSVG(room, items, openings, unit, {
      includeLeftovers,
      leftovers: inventory,
    });
    notify('2D 벡터 건축 도면(SVG)이 저장되었습니다!');
  };

  const handleExportJSON = () => {
    const data = exportStateData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${safeName}_Project.json`);
    notify('프로젝트 JSON 파일이 저장되었습니다!');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SpaceStateData;
        if (parsed?.room && Array.isArray(parsed.items) && Array.isArray(parsed.openings)) {
          applyRemoteState(parsed);
          notify('프로젝트 파일을 불러왔습니다!');
        } else {
          notify('올바른 SpacePlanner JSON 파일이 아닙니다.');
        }
      } catch {
        notify('JSON 파싱에 실패했습니다.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold">3D STL · 이미지 · 2D CAD 도면 내보내기</h2>
              <p className="text-[11px] text-slate-400">
                모든 변환과 파일 생성이 브라우저에서 즉시 처리됩니다
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {feedback && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2 text-emerald-200">
              <Check className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{feedback}</span>
            </div>
          )}

          {/* 3D Exports */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              3D 모델 & 렌더링 이미지
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-blue-400">
                    <Box className="h-4 w-4" /> 3D 모델 (.STL)
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    3D 뷰어·3D 프린터·Blender 호환 mm 단위 바이너리 STL
                  </p>
                  <label className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={stlCutaway}
                      onChange={(e) => setStlCutaway(e.target.checked)}
                      className="rounded accent-blue-500"
                    />
                    앞쪽 벽 낮춘 투시형으로 내보내기
                  </label>
                </div>
                <button
                  onClick={handleExportSTL}
                  className="mt-3 w-full rounded-lg bg-blue-600 py-1.5 font-semibold text-white hover:bg-blue-500"
                >
                  STL 다운로드
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                    <Image className="h-4 w-4" /> 고해상도 이미지 (.PNG)
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    현재 3D 시점 또는 2D 평면도를 PNG 이미지로 즉시 캡처
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <button
                    onClick={handleExport3DImage}
                    className="rounded-lg bg-emerald-600 py-1.5 font-semibold text-white hover:bg-emerald-500"
                  >
                    3D PNG
                  </button>
                  <button
                    onClick={handleExport2DImage}
                    className="rounded-lg border border-slate-700 bg-slate-800 py-1.5 font-semibold text-slate-100 hover:bg-slate-700"
                  >
                    2D PNG
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2D CAD Exports */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                2D CAD 도면 (치수·레이어·문 열림선 포함)
              </h3>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-950/30 px-2.5 py-1 text-[11px] text-amber-200">
                <input
                  type="checkbox"
                  checked={includeLeftovers}
                  onChange={(e) => setIncludeLeftovers(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <span>
                  남은 물품·처리계획 도면 하단 표시 ({inventory.length}개)
                </span>
              </label>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-amber-400">
                    <FileCode2 className="h-4 w-4" /> AutoCAD 도면 (.DXF)
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    WALLS / DOORS / DOOR_SWING / FURNITURE / DIMENSIONS 레이어 분리 (mm 실측)
                  </p>
                </div>
                <button
                  onClick={handleExportDXF}
                  className="mt-3 w-full rounded-lg bg-amber-600 py-1.5 font-semibold text-white hover:bg-amber-500"
                >
                  DXF CAD 다운로드
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-sky-400">
                    <FileCode2 className="h-4 w-4" /> 2D 벡터 도면 (.SVG)
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    인쇄·PDF 변환·문서 삽입에 최적화된 고선명 건축 벡터 도면
                  </p>
                </div>
                <button
                  onClick={handleExportSVG}
                  className="mt-3 w-full rounded-lg bg-sky-600 py-1.5 font-semibold text-white hover:bg-sky-500"
                >
                  SVG 도면 다운로드
                </button>
              </div>
            </div>
          </div>

          {/* Project JSON Backup / Import */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/50 px-3.5 py-2.5">
            <span className="text-[11px] text-slate-400">프로젝트 원본 백업 / 불러오기 (.JSON)</span>
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportJSON}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-[11px] hover:bg-slate-700"
              >
                JSON 저장
              </button>
              <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-[11px] hover:bg-slate-700">
                <Upload className="h-3 w-3" /> JSON 불러오기
                <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
