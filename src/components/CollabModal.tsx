import React, { useEffect, useState } from 'react';
import { Collaborator } from '../types/space';
import { buildShareUrl, generateQRCodeDataUrl } from '../utils/collab';
import { Users, Copy, Check, Smartphone, Monitor, Link2, LogOut, X } from 'lucide-react';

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
  const [joinInput, setJoinInput] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const shareUrl = inviteCode ? buildShareUrl(inviteCode) : '';

  useEffect(() => {
    if (inviteCode && shareUrl) {
      generateQRCodeDataUrl(shareUrl)
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(null));
    } else {
      setQrDataUrl(null);
    }
  }, [inviteCode, shareUrl]);

  if (!open) return null;

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-400" />
            <div>
              <h2 className="text-sm font-bold">실시간 공동 작업 & 모바일 스캔 연동</h2>
              <p className="text-[11px] text-slate-400">
                서버 없이 브라우저 P2P(WebRTC)로 링크·초대코드·QR을 통해 실시간 동기화됩니다
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Status bar */}
          {status !== 'idle' && (
            <div
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                status === 'connected'
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                  : status === 'error'
                  ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                  : 'border-amber-500/40 bg-amber-950/40 text-amber-200'
              }`}
            >
              <span>{statusMessage || '연결 중...'}</span>
              <button
                onClick={onDisconnect}
                className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                <LogOut className="h-3 w-3" /> 세션 종료
              </button>
            </div>
          )}

          {/* Active session info with QR & Share Link */}
          {inviteCode ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:flex-row">
                {qrDataUrl && (
                  <div className="shrink-0 rounded-xl bg-white p-2 shadow-md">
                    <img src={qrDataUrl} alt="Session QR Code" className="h-36 w-36" />
                  </div>
                )}
                <div className="flex-1 space-y-2.5 text-center sm:text-left">
                  <div>
                    <div className="text-[11px] text-slate-400">초대 코드</div>
                    <div className="mt-0.5 flex items-center justify-center gap-2 sm:justify-start">
                      <span className="font-mono text-2xl font-extrabold tracking-wider text-blue-400">
                        {inviteCode}
                      </span>
                      <button
                        onClick={() => copyText(inviteCode, 'code')}
                        className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 hover:bg-slate-700"
                        title="초대 코드 복사"
                      >
                        {copied === 'code' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-400">
                    📱 휴대폰으로 왼쪽 <strong className="text-slate-200">QR 코드</strong>를 스캔하여 접속한 뒤{' '}
                    <strong className="text-sky-400">AI 사진 스캔</strong>을 실행하면, 이 PC 화면에 가구가 실시간으로 배치됩니다!
                  </p>

                  <button
                    onClick={() => copyText(shareUrl, 'link')}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    {copied === 'link' ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> 공유 링크 복사됨!
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5" /> 공동 작업 링크 복사
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Connected peers */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                  현재 참여 중인 작업자 ({peers.length}명) {isHost ? '· 호스트' : '· 게스트'}
                </div>
                <div className="space-y-1.5">
                  {peers.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        {p.device === 'mobile' ? (
                          <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Monitor className="h-3.5 w-3.5 text-blue-400" />
                        )}
                        <span className="font-medium text-slate-200">{p.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {p.isHost ? '호스트' : '공동 작업자'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Start Host Session */}
              <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-4">
                <h3 className="text-xs font-bold text-blue-300">새 공동 작업 세션 시작</h3>
                <p className="mt-1 text-[11px] text-slate-400">
                  초대 코드와 QR 코드를 발급하여 팀원 또는 내 휴대폰을 바로 연결합니다.
                </p>
                <button
                  onClick={onStartHost}
                  className="mt-3 w-full rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  세션 시작하고 QR · 링크 생성하기
                </button>
              </div>

              {/* Join existing session */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-bold text-slate-200">초대 코드로 기존 세션 참여</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinInput.trim()) onJoinSession(joinInput.trim());
                  }}
                  className="mt-2.5 flex gap-2"
                >
                  <input
                    type="text"
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                    placeholder="예: SP-A7K2"
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs uppercase text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-slate-700 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-600"
                  >
                    참여
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
