import { useEffect, useRef, useState } from 'react';
import { CareerModal } from './components/CareerModal';
import { FriendsLobbyModal } from './components/FriendsLobbyModal';
import { HUD } from './components/HUD';
import { PauseModal } from './components/PauseModal';
import { ResultModal } from './components/ResultModal';
import { ShopModal } from './components/ShopModal';
import { TitleScreen } from './components/TitleScreen';
import {
  createDefaultProgress,
  getOrCreateClientId,
  loadNickname,
  saveNickname,
} from './data/storage';
import { GameEngine } from './engine/GameEngine';
import { MultiplayerClient } from './net/socketClient';
import type { HUDSnapshot, PlayerProgress } from './types/game';
import type {
  PlayerLoadout,
  PlayerSlot,
  RoomStatePayload,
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

  // Multiplayer UI state
  const [mpConnected, setMpConnected] = useState(false);
  const [mpPingMs, setMpPingMs] = useState(0);
  const [mpRoom, setMpRoom] = useState<RoomStatePayload | null>(null);
  const [mpSlot, setMpSlot] = useState<PlayerSlot | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState(false);
  const [nickname, setNickname] = useState<string>(() => loadNickname());
  const [initialJoinCode] = useState<string>(() => readInitialRoomCode());

  const getCurrentLoadout = (): PlayerLoadout => {
    const p = engineRef.current?.getProgress() ?? progress;
    return {
      kiteId: p.equippedKite,
      manjhaId: p.equippedManjha,
      firkiId: p.equippedFirki,
    };
  };

  const ensureSocketConnected = (): MultiplayerClient => {
    if (!mpClientRef.current) {
      mpClientRef.current = new MultiplayerClient();
    }
    const client = mpClientRef.current;
    client.connect({
      onConnectionChange: (connected) => {
        setMpConnected(connected);
        if (connected && roomRef.current && mySlotRef.current !== null) {
          // Seamless reconnect into active room using persistent clientId
          void client.joinRoom(
            roomRef.current.code,
            clientIdRef.current,
            loadNickname(),
            getCurrentLoadout()
          );
        }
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

    // Auto-route directly to Chhat Duel join flow if opened via ?room=XXXX invite link!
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

  const handleCreateRoom = async () => {
    setMpError(null);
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
    // Clear ?room= query param gently so reload doesn't unexpectedly lock navigation
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const handleLeaveRoom = () => {
    mpClientRef.current?.leaveRoom();
    roomRef.current = null;
    mySlotRef.current = null;
    setMpRoom(null);
    setMpSlot(null);
    setMpError(null);
    engineRef.current?.exitChhatDuelToTitle();
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 select-none">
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
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {hud.screen === 'friends_lobby' && (
        <FriendsLobbyModal
          connected={mpConnected}
          pingMs={mpPingMs}
          room={mpRoom}
          mySlot={mpSlot}
          nickname={nickname}
          initialJoinCode={initialJoinCode}
          progress={progress}
          error={mpError}
          busy={mpBusy}
          onNicknameChange={handleNicknameChange}
          onCreateRoom={() => void handleCreateRoom()}
          onJoinRoom={(code) => void handleJoinRoom(code)}
          onUpdateSettings={(s) => mpClientRef.current?.updateSettings(s)}
          onToggleReady={(ready) => mpClientRef.current?.setReady(ready)}
          onLeaveRoom={handleLeaveRoom}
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
          rematchCountdownSec={mpRoom?.status === 'countdown' ? mpRoom.countdownSec : 0}
          onReplay={() => engineRef.current?.restartCurrentMatch()}
          onRematch={() => mpClientRef.current?.voteRematch()}
          onLeaveRoom={handleLeaveRoom}
          onNextStage={(id) => engineRef.current?.startCareerStage(id)}
          onHome={() => engineRef.current?.openScreen('title')}
        />
      )}
    </div>
  );
}

export default App;
