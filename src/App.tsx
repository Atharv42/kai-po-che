import { useEffect, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { CareerModal } from './components/CareerModal';
import { FriendsLobbyModal } from './components/FriendsLobbyModal';
import { HUD } from './components/HUD';
import { KiteStudioModal } from './components/KiteStudioModal';
import { PauseModal } from './components/PauseModal';
import { ResultModal } from './components/ResultModal';
import { ShopModal } from './components/ShopModal';
import { TitleScreen } from './components/TitleScreen';
import {
  createDefaultProgress,
  getOrCreateClientId,
  loadCustomDesign,
  loadNickname,
  saveNickname,
} from './data/storage';
import { GameEngine } from './engine/GameEngine';
import { MultiplayerClient } from './net/socketClient';
import type { CustomKiteDesign, HUDSnapshot, PlayerProgress } from './types/game';
import type {
  PlayerLoadout,
  PlayerSlot,
  RoomStatePayload,
  ServerStatsPayload,
} from './types/multiplayer';

const INITIAL_HUD: HUDSnapshot = {
  screen: 'title',
  mode: 'quick_duel',
  themeId: 'ahmedabad',
  windAngleDeg: -10,
  windSpeedKnots: 14,
  gustIntensity: 0,
  aliveCount: 6,
  totalKites: 6,
  score: 0,
  coins: 150,
  matchCoins: 0,
  cuts: 0,
  loots: 0,
  lineLengthRatio: 0.5,
  lineIntegrity: 100,
  tension: 0.45,
  tensionHeat: 0,
  playerTactic: 'neutral',
  outOfZone: false,
  zoneRadiusRatio: 1,
  activePech: null,
  objectives: [],
  banner: null,
  cutCamActive: false,
  muted: false,
  result: null,
  showHints: true,
};

function readInitialRoomCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('room') ?? '').trim();
    return /^\d{4}$/.test(code) ? code : '';
  } catch {
    return '';
  }
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const roomRef = useRef<RoomStatePayload | null>(null);
  const mySlotRef = useRef<PlayerSlot | null>(null);
  const clientIdRef = useRef<string>(getOrCreateClientId());

  const [hud, setHud] = useState<HUDSnapshot>(INITIAL_HUD);
  const [progress, setProgress] = useState<PlayerProgress>(() => createDefaultProgress());
  const [customDesign, setCustomDesign] = useState<CustomKiteDesign>(() => loadCustomDesign());

  // Multiplayer & matchmaking UI state
  const [mpConnected, setMpConnected] = useState(false);
  const [mpPingMs, setMpPingMs] = useState(0);
  const [serverStats, setServerStats] = useState<ServerStatsPayload>({
    onlineCount: 1,
    queueingCount: 0,
    activeRooms: 0,
  });
  const [queueing, setQueueing] = useState(false);
  const [queueElapsedSec, setQueueElapsedSec] = useState(0);
  const [connectingElapsedSec, setConnectingElapsedSec] = useState(0);
  const [mpRoom, setMpRoom] = useState<RoomStatePayload | null>(null);
  const [mpSlot, setMpSlot] = useState<PlayerSlot | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState(false);
  const [nickname, setNickname] = useState<string>(() => loadNickname());
  const [initialJoinCode] = useState<string>(() => readInitialRoomCode());

  const getCurrentLoadout = (): PlayerLoadout => {
    const p = engineRef.current?.getProgress() ?? progress;
    const design = engineRef.current?.getCustomDesign() ?? customDesign;
    return {
      kiteId: p.equippedKite,
      manjhaId: p.equippedManjha,
      firkiId: p.equippedFirki,
      customDesign: design,
    };
  };

  // Track elapsed cold-start connecting time while Chhat Duel lobby is open
  useEffect(() => {
    if (hud.screen !== 'friends_lobby' || mpConnected) {
      setConnectingElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setConnectingElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hud.screen, mpConnected]);

  // Track elapsed matchmaking search time (reveals 20s AI Ustad fallback)
  useEffect(() => {
    if (!queueing) {
      setQueueElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setQueueElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [queueing]);

  const ensureSocketConnected = (): MultiplayerClient => {
    if (!mpClientRef.current) {
      mpClientRef.current = new MultiplayerClient();
    }
    const client = mpClientRef.current;
    client.connect({
      onConnectionChange: (connected) => {
        setMpConnected(connected);
        if (connected && roomRef.current && mySlotRef.current !== null) {
          void client.joinRoom(
            roomRef.current.code,
            clientIdRef.current,
            loadNickname(),
            getCurrentLoadout()
          );
        }
      },
      onServerStats: (stats) => {
        setServerStats(stats);
      },
      onQueueMatched: (payload) => {
        setQueueing(false);
        setMpError(null);
        mySlotRef.current = payload.slot;
        roomRef.current = payload.room;
        setMpSlot(payload.slot);
        setMpRoom(payload.room);
        engineRef.current?.syncRoomMetadata(payload.room, payload.slot);
      },
      onPing: (rttMs) => {
        setMpPingMs(rttMs);
        engineRef.current?.setMultiplayerPing(rttMs);
      },
      onRoomState: (room) => {
        roomRef.current = room;
        setMpRoom(room);
        engineRef.current?.syncRoomMetadata(room, mySlotRef.current);
      },
      onRoundStart: (payload) => {
        if (roomRef.current && mySlotRef.current !== null) {
          engineRef.current?.startChhatDuelRound(roomRef.current, mySlotRef.current, payload);
        }
      },
      onWindSync: (wind) => {
        engineRef.current?.applyRemoteWind(wind);
      },
      onOpponentState: (snap) => {
        engineRef.current?.pushRemoteSnapshot(snap);
      },
      onPechState: (pech) => {
        engineRef.current?.applyServerPechState(pech);
      },
      onPechResolved: (payload) => {
        if (roomRef.current && mySlotRef.current !== null) {
          engineRef.current?.applyServerPechResolved(
            payload,
            roomRef.current,
            mySlotRef.current
          );
        }
      },
      onCallout: (payload) => {
        engineRef.current?.spawnFloatingCallout(
          payload.slot,
          payload.nickname,
          payload.text,
          payload.slot === mySlotRef.current
        );
      },
    });
    return client;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(
      canvas,
      (snapshot) => setHud(snapshot),
      (nextProgress) => setProgress(nextProgress)
    );
    engine.setMultiplayerCallbacks({
      onSendState: (snap) => mpClientRef.current?.sendPlayerState(snap),
      onPechContact: (report) => mpClientRef.current?.reportPechContact(report),
    });
    engineRef.current = engine;
    engine.start();

    if (initialJoinCode) {
      ensureSocketConnected();
      engine.openScreen('friends_lobby');
    }

    return () => {
      mpClientRef.current?.disconnect();
      mpClientRef.current = null;
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenFriends = () => {
    setMpError(null);
    ensureSocketConnected();
    engineRef.current?.openScreen('friends_lobby');
  };

  const handleNicknameChange = (value: string) => {
    const clipped = value.slice(0, 16);
    setNickname(clipped);
    saveNickname(clipped);
  };

  const handleSaveCustomDesign = (design: CustomKiteDesign) => {
    const saved = engineRef.current?.setCustomDesign(design) ?? design;
    setCustomDesign(saved);
    if (mpRoom && mpClientRef.current?.isConnected()) {
      mpClientRef.current.updateProfile(nickname, {
        ...getCurrentLoadout(),
        customDesign: saved,
      });
    }
  };

  const handleFindPublicMatch = async () => {
    setMpError(null);
    const client = ensureSocketConnected();
    const ok = await client.joinQueue(clientIdRef.current, nickname, getCurrentLoadout());
    if (!ok) {
      setMpError('Still connecting to server. Please try again in a second.');
      return;
    }
    setQueueing(true);
  };

  const handleCancelQueue = () => {
    mpClientRef.current?.leaveQueue();
    setQueueing(false);
  };

  const handleFallbackAiDuel = () => {
    mpClientRef.current?.leaveQueue();
    setQueueing(false);
    engineRef.current?.startQuickDuel();
  };

  const handleCreateRoom = async () => {
    setMpError(null);
    setQueueing(false);
    setMpBusy(true);
    const client = ensureSocketConnected();
    const res = await client.createRoom(
      clientIdRef.current,
      nickname,
      getCurrentLoadout()
    );
    setMpBusy(false);
    if (!res.ok || !res.room || res.slot === undefined) {
      setMpError(res.error ?? 'Could not create room.');
      return;
    }
    mySlotRef.current = res.slot;
    roomRef.current = res.room;
    setMpSlot(res.slot);
    setMpRoom(res.room);
    engineRef.current?.syncRoomMetadata(res.room, res.slot);
  };

  const handleJoinRoom = async (code: string) => {
    setMpError(null);
    setQueueing(false);
    setMpBusy(true);
    const client = ensureSocketConnected();
    const res = await client.joinRoom(
      code,
      clientIdRef.current,
      nickname,
      getCurrentLoadout()
    );
    setMpBusy(false);
    if (!res.ok || !res.room || res.slot === undefined) {
      setMpError(res.error ?? 'Could not join room.');
      return;
    }
    mySlotRef.current = res.slot;
    roomRef.current = res.room;
    setMpSlot(res.slot);
    setMpRoom(res.room);
    engineRef.current?.syncRoomMetadata(res.room, res.slot);
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const handleLeaveRoom = () => {
    mpClientRef.current?.leaveQueue();
    mpClientRef.current?.leaveRoom();
    setQueueing(false);
    roomRef.current = null;
    mySlotRef.current = null;
    setMpRoom(null);
    setMpSlot(null);
    setMpError(null);
    engineRef.current?.exitChhatDuelToTitle();
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-slate-950 select-none">
      {/* Live DPR-Scaled Game Canvas */}
      <canvas ref={canvasRef} className="block h-full w-full cursor-crosshair" />

      {/* Thin React Screen Overlays */}
      {hud.screen === 'title' && (
        <TitleScreen
          progress={progress}
          themeId={hud.themeId}
          onSelectTheme={(t) => engineRef.current?.setPreviewTheme(t)}
          onQuickDuel={() => engineRef.current?.startQuickDuel()}
          onOpenFriends={handleOpenFriends}
          onOpenCareer={() => engineRef.current?.openScreen('career')}
          onBattleRoyale={() => engineRef.current?.startBattleRoyale()}
          onOpenShop={() => engineRef.current?.openScreen('shop')}
          onOpenStudio={() => engineRef.current?.openScreen('studio')}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {hud.screen === 'friends_lobby' && (
        <FriendsLobbyModal
          connected={mpConnected}
          pingMs={mpPingMs}
          serverStats={serverStats}
          queueing={queueing}
          queueElapsedSec={queueElapsedSec}
          connectingElapsedSec={connectingElapsedSec}
          room={mpRoom}
          mySlot={mpSlot}
          nickname={nickname}
          initialJoinCode={initialJoinCode}
          progress={progress}
          error={mpError}
          busy={mpBusy}
          onNicknameChange={handleNicknameChange}
          onFindPublicMatch={() => void handleFindPublicMatch()}
          onCancelQueue={handleCancelQueue}
          onFallbackAiDuel={handleFallbackAiDuel}
          onCreateRoom={() => void handleCreateRoom()}
          onJoinRoom={(code) => void handleJoinRoom(code)}
          onUpdateSettings={(s) => mpClientRef.current?.updateSettings(s)}
          onToggleReady={(ready) => mpClientRef.current?.setReady(ready)}
          onLeaveRoom={handleLeaveRoom}
          onClose={() => engineRef.current?.openScreen('title')}
        />
      )}

      {hud.screen === 'studio' && (
        <KiteStudioModal
          equippedKite={progress.equippedKite}
          initialDesign={customDesign}
          onSave={handleSaveCustomDesign}
          onClose={() => engineRef.current?.openScreen('title')}
        />
      )}

      {hud.screen === 'career' && (
        <CareerModal
          progress={progress}
          onSelectStage={(id) => engineRef.current?.startCareerStage(id)}
          onClose={() => engineRef.current?.openScreen('title')}
        />
      )}

      {hud.screen === 'shop' && (
        <ShopModal
          progress={progress}
          onBuyOrEquipKite={(id) => engineRef.current?.buyOrEquipKite(id) ?? false}
          onBuyOrEquipManjha={(id) => engineRef.current?.buyOrEquipManjha(id) ?? false}
          onBuyOrEquipFirki={(id) => engineRef.current?.buyOrEquipFirki(id) ?? false}
          onOpenStudio={() => engineRef.current?.openScreen('studio')}
          onClose={() => engineRef.current?.openScreen('title')}
        />
      )}

      {(hud.screen === 'playing' || hud.screen === 'paused') && (
        <HUD
          hud={hud}
          onPause={() => engineRef.current?.pauseGame()}
          onLeaveMultiplayer={handleLeaveRoom}
          onSendCallout={(text) => mpClientRef.current?.sendCallout(text)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleHints={() => engineRef.current?.toggleHints()}
          onTouchSteer={(v) => engineRef.current?.setTouchSteer(v)}
          onTouchKheech={(a) => engineRef.current?.setTouchKheech(a)}
          onTouchDheel={(a) => engineRef.current?.setTouchDheel(a)}
        />
      )}

      {hud.screen === 'paused' && (
        <PauseModal
          muted={hud.muted}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.restartCurrentMatch()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onHome={() => engineRef.current?.openScreen('title')}
        />
      )}

      {hud.screen === 'result' && hud.result && (
        <ResultModal
          result={hud.result}
          playerNickname={nickname}
          rematchCountdownSec={mpRoom?.status === 'countdown' ? mpRoom.countdownSec : 0}
          onReplay={() => engineRef.current?.restartCurrentMatch()}
          onRematch={() => mpClientRef.current?.voteRematch()}
          onLeaveRoom={handleLeaveRoom}
          onNextStage={(id) => engineRef.current?.startCareerStage(id)}
          onHome={() => engineRef.current?.openScreen('title')}
        />
      )}
      <Analytics />
    </div>
  );
}

export default App;
