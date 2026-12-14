import React, { useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { exportSpaceToDXF, exportSpaceToSVG } from '../utils/exportCAD';
import { exportSpaceToSTL, triggerDataUrlDownload, triggerDownload } from '../utils/exportSTL';
import { formatFileTimestamp } from '../utils/shareLink';
import { Download, Box, Image, FileCode2, Upload, X, Check, FileJson } from 'lucide-react';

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
  const importProjectJSON = usePlannerStore((s) => s.importProjectJSON);

  const [stlCutaway, setStlCutaway] = useState(false);
  const [includeLeftovers, setIncludeLeftovers] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const safeName = (room.name || 'SpacePlanner').replace(/[^\w가-힣-]+/g, '_');

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const handleExportSTL = () => {
    exportSpaceToSTL(room, items, openings, { wallCutaway: stlCutaway, scaleToMillimeters: true });
    notify('3D STL 파일이 시각 포함 파일명으로 저장되었어요!');
  };

  const handleExport3DImage = () => {
    const url = onCapture3D();
    if (!url) {
      notify('3D 룸 뷰가 켜져 있어야 3D 이미지를 캡처할 수 있어요.');
      return;
    }
    triggerDataUrlDownload(url, `${safeName}_3D_${formatFileTimestamp()}.png`);
    notify('3D 마이 룸 PNG 이미지가 저장되었어요!');
  };

  const handleExport2DImage = () => {
    const url = onCapture2D();
    if (!url) {
      notify('2D 도면 뷰가 켜져 있어야 2D 이미지를 캡처할 수 있어요.');
      return;
    }
    triggerDataUrlDownload(url, `${safeName}_2D_${formatFileTimestamp()}.png`);
    notify('2D 플랜 PNG 이미지가 저장되었어요!');
  };

  const handleExportDXF = () => {
    exportSpaceToDXF(room, items, openings, {
      includeLeftovers,
      leftovers: inventory,
    });
    notify('AutoCAD 호환 2D DXF 도면이 저장되었어요!');
  };

  const handleExportSVG = () => {
    exportSpaceToSVG(room, items, openings, unit, {
      includeLeftovers,
      leftovers: inventory,
    });
    notify('2D 벡터 건축 도면(SVG)이 저장되었어요!');
  };

  const handleExportJSON = () => {
    const data = exportStateData();
    const ts = formatFileTimestamp();
    const filename = `${safeName}_${ts}.json`;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    triggerDownload(blob, filename);
    notify(`프로젝트 파일(${filename})이 저장되었어요!`);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        const result = importProjectJSON(parsed);
        if (result) {
          notify(`✨ ${result.summary}! 바로 이어서 꾸밀 수 있어요.`);
        } else {
          notify('올바른 SpacePlanner JSON 파일이 아닙니다.');
        }
      } catch {
        notify('JSON 파일을 읽는 중 오류가 발생했어요.');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const sampleTimestamp = formatFileTimestamp();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3d352e]/45 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#e6dccf] bg-[#fffdf9] text-[#3d352e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#efe7dc] bg-[#faf6f0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ffe5ec] text-[#e05780]">
              <Download className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">저장하기 · 3D STL · 이미지 · 2D CAD</h2>
              <p className="text-[11px] text-[#8c7d6e]">
                모든 파일명 끝에 현재 시각이 자동으로 붙어 별도 수정 없이 바로 보관·공유할 수 있어요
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

        <div className="space-y-4 p-5 text-xs">
          {feedback && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#52b788] bg-[#eefbf2] px-3.5 py-2.5 font-semibold text-[#1b6b46]">
              <Check className="h-4 w-4 shrink-0 text-[#38a169]" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Project JSON Quick Save / Load with Timestamp */}
          <div className="rounded-2xl border border-[#ffc8dd] bg-[#fff7fa] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 font-extrabold text-[#d64572]">
                  <FileJson className="h-4 w-4" /> 프로젝트 파일 저장 · 이어하기 (.JSON)
                  <span className="rounded-full bg-white px-2 py-0.5 text-[9.5px] font-bold text-[#2b6cb0] border border-[#bde0fe]">
                    이전 버전 JSON 호환
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[#8c7d6e]">
                  자동 파일명: {safeName}_{sampleTimestamp}.json
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleExportJSON}
                  className="rounded-xl bg-gradient-to-r from-[#ff7597] to-[#ff9770] px-3.5 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
                >
                  JSON 저장
                </button>
                <label className="flex cursor-pointer items-center gap-1 rounded-xl border border-[#e3d9cc] bg-white px-3 py-2 text-xs font-bold text-[#5c5046] hover:bg-[#faf6f0]">
                  <Upload className="h-3.5 w-3.5" /> 불러오기
                  <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          {/* 3D Exports */}
          <div>
            <h3 className="mb-2 text-[11px] font-extrabold text-[#7a6d60]">
              3D 모델 & 스크린샷 이미지
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3.5">
                <div>
                  <div className="flex items-center gap-1.5 font-extrabold text-[#2b6cb0]">
                    <Box className="h-4 w-4" /> 3D 모델 (.STL)
                  </div>
                  <p className="mt-1 text-[11px] text-[#7a6d60]">
                    3D 뷰어 · Blender · 3D 프린터 호환 실측 mm 파일
                  </p>
                  <label className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#5c5046]">
                    <input
                      type="checkbox"
                      checked={stlCutaway}
                      onChange={(e) => setStlCutaway(e.target.checked)}
                      className="rounded accent-[#ff7597]"
                    />
                    앞쪽 벽 낮춘 디오라마형으로 저장
                  </label>
                </div>
                <button
                  onClick={handleExportSTL}
                  className="mt-3 w-full rounded-xl bg-[#4ea8de] py-2 font-bold text-white hover:bg-[#3b93c9]"
                >
                  STL 다운로드
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3.5">
                <div>
                  <div className="flex items-center gap-1.5 font-extrabold text-[#2f855a]">
                    <Image className="h-4 w-4" /> 꾸민 방 이미지 (.PNG)
                  </div>
                  <p className="mt-1 text-[11px] text-[#7a6d60]">
                    현재 3D 룸 시점 또는 2D 플랜을 고해상도 PNG로 캡처
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <button
                    onClick={handleExport3DImage}
                    className="rounded-xl bg-[#52b788] py-2 font-bold text-white hover:bg-[#40916c]"
                  >
                    3D 스냅샷
                  </button>
                  <button
                    onClick={handleExport2DImage}
                    className="rounded-xl border border-[#e3d9cc] bg-white py-2 font-bold text-[#5c5046] hover:bg-[#f5efe6]"
                  >
                    2D 도면샷
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2D CAD Exports */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-extrabold text-[#7a6d60]">
                2D CAD 설계 도면 (.DXF · .SVG)
              </h3>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#f4a261]/50 bg-[#fff6eb] px-2.5 py-1 text-[11px] font-semibold text-[#b45309]">
                <input
                  type="checkbox"
                  checked={includeLeftovers}
                  onChange={(e) => setIncludeLeftovers(e.target.checked)}
                  className="rounded accent-[#f4a261]"
                />
                <span>남은 물품·처리계획 표 포함 ({inventory.length}개)</span>
              </label>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3.5">
                <div>
                  <div className="flex items-center gap-1.5 font-extrabold text-[#c86d25]">
                    <FileCode2 className="h-4 w-4" /> AutoCAD 도면 (.DXF)
                  </div>
                  <p className="mt-1 text-[11px] text-[#7a6d60]">
                    벽·문·회전반경·가구·치수 레이어 분리 (mm 실측)
                  </p>
                </div>
                <button
                  onClick={handleExportDXF}
                  className="mt-3 w-full rounded-xl bg-[#f4a261] py-2 font-bold text-white hover:bg-[#e78f4e]"
                >
                  DXF CAD 다운로드
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3.5">
                <div>
                  <div className="flex items-center gap-1.5 font-extrabold text-[#6d28d9]">
                    <FileCode2 className="h-4 w-4" /> 건축 벡터 도면 (.SVG)
                  </div>
                  <p className="mt-1 text-[11px] text-[#7a6d60]">
                    인쇄 · PDF 저장 · 문서 삽입용 선명한 2D 벡터 도면
                  </p>
                </div>
                <button
                  onClick={handleExportSVG}
                  className="mt-3 w-full rounded-xl bg-[#8b5cf6] py-2 font-bold text-white hover:bg-[#7c3aed]"
                >
                  SVG 도면 다운로드
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
