import React, { useEffect, useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { Collaborator } from '../types/space';
import { buildShareUrl, generateQRCodeDataUrl } from '../utils/collab';
import { createSnapshotShareUrl } from '../utils/shareLink';
import {
  Share2,
  Users,
  Copy,
  Check,
  Smartphone,
  Monitor,
  Link2,
  LogOut,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';

interface CollabModalProps {
  open: boolean;
  onClose: () => void;
  status: 'idle' | 'connecting' | 'connected' | 'error';
  statusMessage: string;
  inviteCode: string | null;
  isHost: boolean;
  peers: Collaborator[];
  onStartHost: () => void;
  onJoinSession: (code: string) => void;
  onDisconnect: () => void;
}

export const CollabModal: React.FC<CollabModalProps> = ({
  open,
  onClose,
  status,
  statusMessage,
  inviteCode,
  isHost,
  peers,
  onStartHost,
  onJoinSession,
  onDisconnect,
}) => {
  const revision = usePlannerStore((s) => s.revision);
  const exportStateData = usePlannerStore((s) => s.exportStateData);

  const [tab, setTab] = useState<'snapshot' | 'live'>('snapshot');
  const [snapshotUrl, setSnapshotUrl] = useState('');
  const [snapshotQr, setSnapshotQr] = useState<string | null>(null);
  const [issuedTime, setIssuedTime] = useState('');
  const [generating, setGenerating] = useState(false);

  const [joinInput, setJoinInput] = useState('');
  const [liveQrDataUrl, setLiveQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<'snapshot' | 'code' | 'liveLink' | null>(null);

  const liveShareUrl = inviteCode ? buildShareUrl(inviteCode) : '';

  const issueNewSnapshotLink = async (autoCopy = false) => {
    setGenerating(true);
    try {
      const url = await createSnapshotShareUrl(exportStateData());
      setSnapshotUrl(url);
      const now = new Date();
      setIssuedTime(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
          2,
          '0'
        )}:${String(now.getSeconds()).padStart(2, '0')}`
      );
      if (url.length <= 1800) {
        generateQRCodeDataUrl(url)
          .then(setSnapshotQr)
          .catch(() => setSnapshotQr(null));
      } else {
        setSnapshotQr(null);
      }
      if (autoCopy) {
        await navigator.clipboard.writeText(url);
        setCopied('snapshot');
        setTimeout(() => setCopied(null), 2200);
      }
    } finally {
      setGenerating(false);
    }
  };

  // Automatically issue a fresh snapshot link whenever modal opens
  useEffect(() => {
    if (open) {
      void issueNewSnapshotLink(false);
    }
  }, [open, revision]);

  useEffect(() => {
    if (inviteCode && liveShareUrl) {
      generateQRCodeDataUrl(liveShareUrl)
        .then(setLiveQrDataUrl)
        .catch(() => setLiveQrDataUrl(null));
    } else {
      setLiveQrDataUrl(null);
    }
  }, [inviteCode, liveShareUrl]);

  if (!open) return null;

  const copyText = async (text: string, type: 'snapshot' | 'code' | 'liveLink') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // fallback select
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3d352e]/45 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#e6dccf] bg-[#fffdf9] text-[#3d352e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#efe7dc] bg-[#faf6f0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ffe5ec] text-[#e05780]">
              <Share2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">간편 공유 링크 & 이어서 작업하기</h2>
              <p className="text-[11px] text-[#8c7d6e]">
                링크 하나로 내가 방금 꾸민 방을 그대로 전달하고 바통을 이어받아 작업해요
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

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-[#efe7dc] bg-[#faf6f0]/50 px-5 py-2.5 text-xs">
          <button
            onClick={() => setTab('snapshot')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-bold transition ${
              tab === 'snapshot'
                ? 'bg-gradient-to-r from-[#ff7597] to-[#ff9770] text-white shadow-xs'
                : 'border border-[#e6dccf] bg-white text-[#6e6053] hover:bg-[#fff5f8]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            이어하기 링크 발급 (권장)
          </button>
          <button
            onClick={() => setTab('live')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-bold transition ${
              tab === 'live'
                ? 'bg-[#4ea8de] text-white shadow-xs'
                : 'border border-[#e6dccf] bg-white text-[#6e6053] hover:bg-[#f0f8ff]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            실시간 P2P · 모바일 스캔
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {tab === 'snapshot' ? (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-[#ffc8dd] bg-[#fff7fa] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#d64572]">
                    ✨ 현재 작업 스냅샷 공유 링크
                  </span>
                  {issuedTime && (
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#8c7d6e] border border-[#f2dce4]">
                      {issuedTime} 기준 발급됨
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#6e6053]">
                  호스팅이나 동시 접속 없이도 <strong>이 링크에 접속하면 직전 사용자가 꾸민 최신 작업물이 그대로 열리고</strong>, 거기서 바로 이어서 수정할 수 있어요! 작업을 마친 뒤 다시 링크를 발급해 공유하면 계속 이어집니다.
                </p>

                {/* URL Box */}
                <div className="mt-3 flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={snapshotUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 truncate rounded-xl border border-[#e6dccf] bg-white px-3 py-2 font-mono text-[11px] text-[#5c5046] focus:border-[#ff8fab] focus:outline-none"
                  />
                  <button
                    onClick={() => void issueNewSnapshotLink(true)}
                    disabled={generating}
                    title="현재 상태로 링크 새로고침"
                    className="rounded-xl border border-[#e6dccf] bg-white p-2 text-[#6e6053] hover:bg-[#faf6f0]"
                  >
                    <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {/* Big 1-click Issue & Copy button */}
                <button
                  onClick={() => void copyText(snapshotUrl, 'snapshot')}
                  disabled={!snapshotUrl}
                  className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff7597] to-[#ff9770] py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95"
                >
                  {copied === 'snapshot' ? (
                    <>
                      <Check className="h-4 w-4" /> 공유 링크가 클립보드에 복사되었어요!
                    </>
                  ) : (
                    <>
                      <Link2 className="h-4 w-4" /> 이 작업 상태 그대로 공유 링크 복사하기
                    </>
                  )}
                </button>
              </div>

              {snapshotQr && (
                <div className="flex items-center gap-3.5 rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3.5">
                  <div className="shrink-0 rounded-xl border border-[#e6dccf] bg-white p-1.5 shadow-2xs">
                    <img src={snapshotQr} alt="Snapshot QR" className="h-24 w-24" />
                  </div>
                  <div className="text-[11px] leading-relaxed text-[#6e6053]">
                    <div className="font-bold text-[#3d352e]">📱 휴대폰·태블릿으로 바로 열기</div>
                    QR 코드를 찍으면 지금 화면의 방 배치가 모바일에서도 똑같이 열려 확인하거나 이어서 꾸밀 수 있어요.
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {status !== 'idle' && (
                <div
                  className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 font-semibold ${
                    status === 'connected'
                      ? 'border-[#52b788] bg-[#eefbf2] text-[#1b6b46]'
                      : status === 'error'
                      ? 'border-[#f8a5b8] bg-[#fff0f3] text-[#b8325b]'
                      : 'border-[#f4a261] bg-[#fff6eb] text-[#b45309]'
                  }`}
                >
                  <span>{statusMessage || '연결 중...'}</span>
                  <button
                    onClick={onDisconnect}
                    className="flex items-center gap-1 rounded-xl border border-[#e6dccf] bg-white px-2.5 py-1 text-[11px] text-[#5c5046] hover:bg-[#faf6f0]"
                  >
                    <LogOut className="h-3 w-3" /> 종료
                  </button>
                </div>
              )}

              {inviteCode ? (
                <div className="space-y-3.5">
                  <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-4 sm:flex-row">
                    {liveQrDataUrl && (
                      <div className="shrink-0 rounded-2xl border border-[#e6dccf] bg-white p-2 shadow-xs">
                        <img src={liveQrDataUrl} alt="Session QR Code" className="h-32 w-32" />
                      </div>
                    )}
                    <div className="flex-1 space-y-2 text-center sm:text-left">
                      <div>
                        <div className="text-[11px] font-semibold text-[#8c7d6e]">실시간 초대 코드</div>
                        <div className="mt-0.5 flex items-center justify-center gap-2 sm:justify-start">
                          <span className="font-mono text-2xl font-black tracking-wider text-[#2b6cb0]">
                            {inviteCode}
                          </span>
                          <button
                            onClick={() => void copyText(inviteCode, 'code')}
                            className="rounded-xl border border-[#e3d9cc] bg-white p-1.5 hover:bg-[#faf6f0]"
                          >
                            {copied === 'code' ? (
                              <Check className="h-3.5 w-3.5 text-[#38a169]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#6e6053]">
                        휴대폰으로 QR을 찍어 접속한 뒤 <strong>AI 사진 스캔</strong>을 실행하면 PC 화면에 실시간 배치됩니다.
                      </p>
                      <button
                        onClick={() => void copyText(liveShareUrl, 'liveLink')}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#4ea8de] py-2 text-xs font-bold text-white hover:bg-[#3b93c9]"
                      >
                        {copied === 'liveLink' ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> 실시간 링크 복사됨!
                          </>
                        ) : (
                          <>
                            <Link2 className="h-3.5 w-3.5" /> 실시간 세션 링크 복사
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-[11px] font-bold text-[#5c5046]">
                      접속 중인 참여자 ({peers.length}명) {isHost ? '· 호스트' : '· 게스트'}
                    </div>
                    <div className="space-y-1.5">
                      {peers.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl border border-[#ece3d8] bg-white px-3 py-2"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            {p.device === 'mobile' ? (
                              <Smartphone className="h-3.5 w-3.5 text-[#38a169]" />
                            ) : (
                              <Monitor className="h-3.5 w-3.5 text-[#4ea8de]" />
                            )}
                            <span className="font-semibold text-[#3d352e]">{p.name}</span>
                          </div>
                          <span className="text-[10px] text-[#8c7d6e]">
                            {p.isHost ? '호스트' : '참여자'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[#bde0fe] bg-[#f0f8ff] p-4">
                    <h3 className="text-xs font-extrabold text-[#2b6cb0]">
                      실시간 동시 세션 (모바일 스캔 연동용)
                    </h3>
                    <p className="mt-1 text-[11px] text-[#5a7d9a]">
                      같은 시간대에 PC와 휴대폰을 실시간으로 연결할 때 사용합니다.
                    </p>
                    <button
                      onClick={onStartHost}
                      className="mt-3 w-full rounded-xl bg-[#4ea8de] py-2.5 text-xs font-bold text-white hover:bg-[#3b93c9]"
                    >
                      실시간 세션 열기
                    </button>
                  </div>

                  <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-4">
                    <h3 className="text-xs font-bold text-[#5c5046]">초대 코드로 실시간 참여</h3>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (joinInput.trim()) onJoinSession(joinInput.trim());
                      }}
                      className="mt-2 flex gap-2"
                    >
                      <input
                        type="text"
                        value={joinInput}
                        onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                        placeholder="예: SP-A7K2"
                        className="flex-1 rounded-xl border border-[#e3d9cc] bg-white px-3 py-2 font-mono text-xs uppercase text-[#3d352e] placeholder:text-[#a89a8b] focus:border-[#4ea8de] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-[#6e6053] px-4 py-2 text-xs font-bold text-white hover:bg-[#5c5046]"
                      >
                        참여
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
