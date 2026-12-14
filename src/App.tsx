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
import { Camera } from 'lucide-react';

export const App: React.FC = () => {
  const viewMode = usePlannerStore((s) => s.viewMode);
  const revision = usePlannerStore((s) => s.revision);
  const lastChangeSource = usePlannerStore((s) => s.lastChangeSource);
  const selection = usePlannerStore((s) => s.selection);

  const exportStateData = usePlannerStore((s) => s.exportStateData);
  const applyRemoteState = usePlannerStore((s) => s.applyRemoteState);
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

  // Collab state
  const [collabStatus, setCollabStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [collabMsg, setCollabMsg] = useState('');
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [peers, setPeers] = useState<Collaborator[]>([]);

  const floor2DRef = useRef<FloorPlan2DHandle>(null);
  const scene3DRef = useRef<Scene3DHandle>(null);
  const collabRef = useRef<CollabManager | null>(null);

  // Default to 2D on small mobile screens
  useEffect(() => {
    if (isMobile) {
      setViewMode('2d');
    }
  }, [isMobile, setViewMode]);

  // Initialize P2P CollabManager & auto-join if ?room= is in URL
  useEffect(() => {
    const manager = new CollabManager(
      {
        onStatusChange: (status, message) => {
          setCollabStatus(status);
          setCollabMsg(message || '');
        },
        onPeersChange: (list) => setPeers(list),
        onRemoteState: (state) => {
          applyRemoteState(state);
        },
      },
      () => usePlannerStore.getState().exportStateData()
    );
    collabRef.current = manager;

    const params = new URLSearchParams(window.location.search);
    const roomCode = params.get('room');
    if (roomCode) {
      manager.joinSession(roomCode);
      setInviteCode(roomCode.toUpperCase());
      setIsHost(false);
    }

    return () => {
      manager.disconnect();
    };
  }, [applyRemoteState]);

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
      setIsHost(true);
    }
  };

  const handleJoinSession = (code: string) => {
    collabRef.current?.joinSession(code);
    setInviteCode(code.toUpperCase());
    setIsHost(false);
  };

  const handleDisconnect = () => {
    collabRef.current?.disconnect();
    setInviteCode(null);
    setIsHost(false);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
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
        <div className="flex items-center justify-between border-b border-emerald-500/30 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-100">
          <span>📱 세션 {inviteCode} 연결됨 · 스캔 결과가 PC에 즉시 반영됩니다</span>
          <button
            onClick={() => setScanOpen(true)}
            className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 font-bold text-slate-950"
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
                <div className="h-full w-full border-b border-slate-800 lg:border-b-0 lg:border-r">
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
    </div>
  );
};

export default App;
