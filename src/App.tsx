import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { CatalogSidebar } from './components/CatalogSidebar';
import { InspectorPanel } from './components/InspectorPanel';
import { FloorPlan2D, FloorPlan2DHandle } from './components/FloorPlan2D';
import { Scene3D, Scene3DHandle } from './components/Scene3D';
import { PhotoScanModal } from './components/PhotoScanModal';
import { CollabModal } from './components/CollabModal';
import { ExportModal } from './components/ExportModal';
import { RearrangeTray } from './components/RearrangeTray';
import { LeftoverConfirmModal } from './components/LeftoverConfirmModal';
import { EnvironmentPanel } from './components/EnvironmentPanel';
import { usePlannerStore } from './store/usePlannerStore';
import { Collaborator } from './types/space';
import { CollabManager, detectDeviceType } from './utils/collab';
import { extractSharedStateFromUrl } from './utils/shareLink';
import { Camera, FileJson } from 'lucide-react';

export const App: React.FC = () => {
  const viewMode = usePlannerStore((s) => s.viewMode);
  const revision = usePlannerStore((s) => s.revision);
  const lastChangeSource = usePlannerStore((s) => s.lastChangeSource);
  const selection = usePlannerStore((s) => s.selection);

  const exportStateData = usePlannerStore((s) => s.exportStateData);
  const applyRemoteState = usePlannerStore((s) => s.applyRemoteState);
  const importProjectJSON = usePlannerStore((s) => s.importProjectJSON);
  const setSessionCode = usePlannerStore((s) => s.setSessionCode);
  const flushToStorage = usePlannerStore((s) => s.flushToStorage);
  const undo = usePlannerStore((s) => s.undo);
  const redo = usePlannerStore((s) => s.redo);
  const select = usePlannerStore((s) => s.select);
  const removeItem = usePlannerStore((s) => s.removeItem);
  const removeOpening = usePlannerStore((s) => s.removeOpening);
  const updateItem = usePlannerStore((s) => s.updateItem);
  const setViewMode = usePlannerStore((s) => s.setViewMode);

  const isMobile = detectDeviceType() === 'mobile';

  const [showLeft, setShowLeft] = useState(!isMobile);
  const [showRight, setShowRight] = useState(!isMobile);
  const [scanOpen, setScanOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [leftoverModalOpen, setLeftoverModalOpen] = useState(false);
  const [envOpen, setEnvOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Collab state
  const [collabStatus, setCollabStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [collabMsg, setCollabMsg] = useState('');
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [peers, setPeers] = useState<Collaborator[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 4200);
  };

  const floor2DRef = useRef<FloorPlan2DHandle>(null);
  const scene3DRef = useRef<Scene3DHandle>(null);
  const collabRef = useRef<CollabManager | null>(null);

  // Default to 2D on small mobile screens
  useEffect(() => {
    if (isMobile) {
      setViewMode('2d');
    }
  }, [isMobile, setViewMode]);

  // Load self-contained Snapshot Share Link (#share=...) on initial load or hash paste!
  useEffect(() => {
    const loadFromHash = async () => {
      const shared = await extractSharedStateFromUrl();
      if (shared) {
        applyRemoteState(shared.state);
        // Clean URL hash so subsequent local edits aren't overwritten on refresh
        const cleanUrl = window.location.pathname + window.location.search;
        window.history.replaceState(null, '', cleanUrl);
        showToast('✨ 공유 링크의 작업물을 불러왔어요! 여기서 바로 이어서 꾸며보세요.');
      }
    };
    void loadFromHash();
    window.addEventListener('hashchange', loadFromHash);
    return () => window.removeEventListener('hashchange', loadFromHash);
  }, [applyRemoteState]);

  // Initialize P2P CollabManager & auto-join if ?room= is in URL
  useEffect(() => {
    const manager = new CollabManager(
      {
        onStatusChange: (status, message) => {
          setCollabStatus(status);
          setCollabMsg(message || '');
          if (message && (message.includes('승계') || message.includes('재연결'))) {
            showToast(message);
          }
        },
        onPeersChange: (list) => setPeers(list),
        onRoleChange: (hostFlag) => setIsHost(hostFlag),
        onRemoteState: (state, _from, notice) => {
          applyRemoteState(state);
          if (notice) showToast(notice);
        },
      },
      () => usePlannerStore.getState().exportStateData()
    );
    collabRef.current = manager;

    const params = new URLSearchParams(window.location.search);
    const roomCode = params.get('room');
    if (roomCode) {
      const normalized = roomCode.toUpperCase();
      manager.joinSession(normalized);
      setInviteCode(normalized);
      setIsHost(false);
    }

    const handleBeforeUnload = () => {
      flushToStorage();
      manager.prepareExit();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      manager.disconnect();
    };
  }, [applyRemoteState, flushToStorage]);

  // Broadcast local changes to connected peers (debounced 60ms)
  useEffect(() => {
    if (collabStatus !== 'connected' || lastChangeSource !== 'local') return;
    const timer = setTimeout(() => {
      collabRef.current?.broadcastState(exportStateData());
    }, 60);
    return () => clearTimeout(timer);
  }, [revision, lastChangeSource, collabStatus, exportStateData]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'Escape') {
        select(null);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection?.kind === 'item') removeItem(selection.id);
        else if (selection?.kind === 'opening') removeOpening(selection.id);
        return;
      }
      if (e.key.toLowerCase() === 'r' && selection?.kind === 'item') {
        const item = usePlannerStore.getState().items.find((i) => i.id === selection.id);
        if (item) updateItem(item.id, { rotation: item.rotation + 90 }, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, select, selection, removeItem, removeOpening, updateItem]);

  const handleStartHost = () => {
    const code = collabRef.current?.startHostSession();
    if (code) {
      setInviteCode(code);
      setSessionCode(code);
      setIsHost(true);
    }
  };

  const handleJoinSession = (code: string) => {
    const normalized = code.trim().toUpperCase();
    collabRef.current?.joinSession(normalized);
    setInviteCode(normalized);
    setIsHost(false);
  };

  const handleDisconnect = () => {
    collabRef.current?.disconnect();
    setInviteCode(null);
    setIsHost(false);
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.name.toLowerCase().endsWith('.json')) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        const res = importProjectJSON(parsed);
        if (res) {
          showToast(`✨ ${res.summary}! 바로 이어서 수정할 수 있어요.`);
        } else {
          showToast('올바른 SpacePlanner JSON 프로젝트 파일이 아닙니다.');
        }
      } catch {
        showToast('JSON 파일을 읽는 중 오류가 발생했어요.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={handleFileDrop}
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#f7f2ea] text-[#3d352e]"
    >
      <TopBar
        onOpenScan={() => setScanOpen(true)}
        onOpenCollab={() => setCollabOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onRequestConfirmRearrange={() => setLeftoverModalOpen(true)}
        envOpen={envOpen}
        onToggleEnv={() => setEnvOpen((v) => !v)}
        collabConnected={collabStatus === 'connected'}
        peerCount={peers.length}
        showLeft={showLeft}
        showRight={showRight}
        onToggleLeft={() => setShowLeft((v) => !v)}
        onToggleRight={() => setShowRight((v) => !v)}
      />

      {/* Mobile quick banner when joined via QR/link */}
      {isMobile && collabStatus === 'connected' && (
        <div className="flex items-center justify-between border-b border-[#52b788]/40 bg-[#eefbf2] px-3 py-2 text-xs font-semibold text-[#1b6b46]">
          <span>📱 실시간 세션 {inviteCode} 연결됨 · 스캔 결과가 PC에 바로 반영돼요</span>
          <button
            onClick={() => setScanOpen(true)}
            className="flex items-center gap-1 rounded-xl bg-[#52b788] px-2.5 py-1 font-bold text-white"
          >
            <Camera className="h-3.5 w-3.5" /> 바로 스캔
          </button>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {showLeft && <CatalogSidebar />}

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <main className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
            {viewMode === '2d' && (
              <div className="h-full w-full">
                <FloorPlan2D ref={floor2DRef} />
              </div>
            )}

            {viewMode === '3d' && (
              <div className="h-full w-full">
                <Scene3D ref={scene3DRef} />
              </div>
            )}

            {viewMode === 'split' && (
              <div className="grid h-full w-full grid-cols-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
                <div className="h-full w-full border-b border-[#e6dccf] lg:border-b-0 lg:border-r">
                  <FloorPlan2D ref={floor2DRef} />
                </div>
                <div className="h-full w-full">
                  <Scene3D ref={scene3DRef} />
                </div>
              </div>
            )}

            <EnvironmentPanel open={envOpen} onClose={() => setEnvOpen(false)} />
          </main>

          <RearrangeTray onRequestConfirm={() => setLeftoverModalOpen(true)} />
        </div>

        {showRight && <InspectorPanel />}
      </div>

      {/* Modals */}
      <PhotoScanModal open={scanOpen} onClose={() => setScanOpen(false)} />

      <CollabModal
        open={collabOpen}
        onClose={() => setCollabOpen(false)}
        status={collabStatus}
        statusMessage={collabMsg}
        inviteCode={inviteCode}
        isHost={isHost}
        peers={peers}
        onStartHost={handleStartHost}
        onJoinSession={handleJoinSession}
        onDisconnect={handleDisconnect}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onCapture2D={() => floor2DRef.current?.capturePNG() ?? null}
        onCapture3D={() => scene3DRef.current?.capturePNG() ?? null}
      />

      <LeftoverConfirmModal
        open={leftoverModalOpen}
        onClose={() => setLeftoverModalOpen(false)}
      />

      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#3d352e]/35 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-[#ff7597] bg-[#fffdf9] px-8 py-6 text-center shadow-2xl">
            <FileJson className="h-10 w-10 text-[#ff7597]" />
            <div className="text-sm font-extrabold text-[#3d352e]">
              여기에 JSON 프로젝트 파일을 놓아주세요!
            </div>
            <div className="text-xs text-[#7a6d60]">
              이전 버전에서 저장한 JSON 파일도 자동으로 호환 변환되어 바로 이어서 꾸밀 수 있어요
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-[#ffc8dd] bg-[#fffdf9] px-4 py-2.5 text-xs font-extrabold text-[#d64572] shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
};

export default App;
