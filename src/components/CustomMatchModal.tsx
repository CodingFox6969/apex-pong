import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Link2,
  Loader2,
  Radio,
  RefreshCw,
  Sliders,
  Swords,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  Athlete,
  BestOfFormat,
  DifficultyId,
  Language,
  MatchConfig,
  PointsPerGame,
} from '../types/game';
import {
  DIFFICULTY_TIERS,
  PLAYSTYLE_ARCHETYPES,
  VENUE_PRESETS,
} from '../data/presets';
import {
  LobbySettingsPayload,
  PeerMessage,
  PeerSessionState,
  normalizeRoomCode,
  peerSession,
} from '../network/peerSession';
import { soundEngine } from '../audio/soundEngine';

interface CustomMatchModalProps {
  language: Language;
  athletes: Athlete[];
  playerAthlete: Athlete;
  initialJoinCode?: string | null;
  onStartMatch: (config: MatchConfig) => void;
  onClose: () => void;
}

export const CustomMatchModal: React.FC<CustomMatchModalProps> = ({
  language,
  athletes,
  playerAthlete,
  initialJoinCode = null,
  onStartMatch,
  onClose,
}) => {
  const zh = language === 'zh';
  const [modeTab, setModeTab] = useState<'host' | 'join'>(
    initialJoinCode ? 'join' : 'host'
  );
  const [joinInput, setJoinInput] = useState(() =>
    initialJoinCode ? normalizeRoomCode(initialJoinCode) : ''
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Match settings (editable by Host; synced read-only for Guest)
  const [cpuId, setCpuId] = useState(
    athletes.find((a) => a.id !== playerAthlete.id)?.id ?? athletes[0].id
  );
  const [venueId, setVenueId] = useState(VENUE_PRESETS[2].id);
  const [pointsToWin, setPointsToWin] = useState<PointsPerGame>(11);
  const [bestOf, setBestOf] = useState<BestOfFormat>(1);
  const [difficulty, setDifficulty] = useState<DifficultyId>('regional');
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [spinMultiplier, setSpinMultiplier] = useState(1.0);
  const [unlimitedStamina, setUnlimitedStamina] = useState(false);

  const [peerState, setPeerState] = useState<PeerSessionState>(() =>
    peerSession.getState()
  );

  const startedOnlineRef = useRef(false);

  const currentSettings: LobbySettingsPayload = {
    venueId,
    pointsToWin,
    bestOf,
    speedMultiplier,
    spinMultiplier,
    unlimitedStamina,
  };

  // Subscribe to PeerJS session state & incoming match_start packets
  useEffect(() => {
    const unsubState = peerSession.subscribeState((next) => {
      setPeerState(next);
      if (next.role === 'guest' && next.syncedLobbySettings) {
        setVenueId(next.syncedLobbySettings.venueId);
        setPointsToWin(next.syncedLobbySettings.pointsToWin);
        setBestOf(next.syncedLobbySettings.bestOf);
        setSpeedMultiplier(next.syncedLobbySettings.speedMultiplier);
        setSpinMultiplier(next.syncedLobbySettings.spinMultiplier);
        setUnlimitedStamina(next.syncedLobbySettings.unlimitedStamina);
      }
    });

    const unsubMsg = peerSession.subscribeMessage((msg: PeerMessage) => {
      if (msg.type === 'match_start') {
        startedOnlineRef.current = true;
        onStartMatch({
          mode: 'custom',
          playerAthlete: msg.guestAthlete,
          cpuAthlete: msg.hostAthlete,
          venueId: msg.venueId,
          pointsToWin: msg.pointsToWin,
          bestOf: msg.bestOf,
          difficulty: 'regional',
          tutorialSlowMo: false,
          speedMultiplier: msg.speedMultiplier,
          spinMultiplier: msg.spinMultiplier,
          unlimitedStamina: msg.unlimitedStamina,
          online: {
            role: 'guest',
            roomCode: peerSession.getState().roomCode,
          },
        });
      }
    });

    return () => {
      unsubState();
      unsubMsg();
    };
  }, [onStartMatch]);

  // Generate a brand-new collision-free room code (or join invite) on every lobby mount
  useEffect(() => {
    startedOnlineRef.current = false;

    if (initialJoinCode) {
      const normalized = normalizeRoomCode(initialJoinCode);
      setJoinInput(normalized);
      setModeTab('join');
      peerSession.joinRoom(normalized, playerAthlete);
    } else {
      peerSession.hostNewRoom(playerAthlete, currentSettings);
    }

    return () => {
      // Destroy PeerJS instance on unmount so closed lobbies release their room code immediately
      if (!startedOnlineRef.current) {
        peerSession.disconnect(true);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync lobby settings from Host to Guest whenever Host edits any rule
  useEffect(() => {
    if (peerState.role === 'host') {
      peerSession.updateHostLobbySettings({
        venueId,
        pointsToWin,
        bestOf,
        speedMultiplier,
        spinMultiplier,
        unlimitedStamina,
      });
    }
  }, [
    peerState.role,
    venueId,
    pointsToWin,
    bestOf,
    speedMultiplier,
    spinMultiplier,
    unlimitedStamina,
  ]);

  const isConnected = peerState.status === 'connected';
  const isRegistering = peerState.status === 'registering';
  const isGuest = peerState.role === 'guest';
  const isHost = peerState.role === 'host';
  const activeRoomCode = peerState.roomCode;
  const remoteAthlete = peerState.remoteAthlete;
  const cpu = athletes.find((a) => a.id === cpuId) ?? athletes[0];

  const handleGenerateNewCode = () => {
    soundEngine.playUiClick();
    setModeTab('host');
    setCopiedCode(false);
    setCopiedLink(false);
    peerSession.hostNewRoom(playerAthlete, currentSettings);
  };

  const handleJoinClick = () => {
    const code = normalizeRoomCode(joinInput);
    if (!code) return;
    soundEngine.playUiClick();
    setJoinInput(code);
    setModeTab('join');
    peerSession.joinRoom(code, playerAthlete);
  };

  const handleCopyCode = () => {
    if (!activeRoomCode) return;
    navigator.clipboard?.writeText(activeRoomCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleCopyInviteLink = () => {
    if (!activeRoomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${activeRoomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleLaunch = () => {
    soundEngine.playUiClick();

    // Online 1v1 Launch (Host connected to Guest)
    if (isHost && isConnected && remoteAthlete) {
      startedOnlineRef.current = true;
      peerSession.send({
        type: 'match_start',
        venueId,
        pointsToWin,
        bestOf,
        speedMultiplier,
        spinMultiplier,
        unlimitedStamina,
        hostAthlete: playerAthlete,
        guestAthlete: remoteAthlete,
      });

      onStartMatch({
        mode: 'custom',
        playerAthlete,
        cpuAthlete: remoteAthlete,
        venueId,
        pointsToWin,
        bestOf,
        difficulty,
        tutorialSlowMo: false,
        speedMultiplier,
        spinMultiplier,
        unlimitedStamina,
        online: {
          role: 'host',
          roomCode: activeRoomCode,
        },
      });
      return;
    }

    // Fallback: AI Bot Custom Match if no friend joined yet
    peerSession.disconnect(false);
    onStartMatch({
      mode: 'custom',
      playerAthlete,
      cpuAthlete: cpu,
      venueId,
      pointsToWin,
      bestOf,
      difficulty,
      tutorialSlowMo: false,
      speedMultiplier,
      spinMultiplier,
      unlimitedStamina,
    });
  };

  const handleClose = () => {
    peerSession.disconnect(true);
    onClose();
  };

  const readOnlyForGuest = isGuest;

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 880 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={20} color="#A78BFA" />
            <div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>
                {zh ? '约战大厅 · ONLINE 1v1 CUSTOM LOBBY' : 'CUSTOM LOBBY · ONLINE 1v1 (WEBRTC)'}
              </div>
              <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 2 }}>
                {zh
                  ? 'PeerJS 实时点对点 1v1 联机 · 分享房间号或邀请链接，未连入时可由 AI 补位'
                  : 'Real-time P2P 1v1 via PeerJS · Share room code or invite link, or launch with AI Bot fill'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="tab-strip">
              <button
                className={`tab-btn ${modeTab === 'host' ? 'active' : ''}`}
                onClick={handleGenerateNewCode}
              >
                {zh ? '创建房间 (Host)' : 'Host Room'}
              </button>
              <button
                className={`tab-btn ${modeTab === 'join' ? 'active' : ''}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  setModeTab('join');
                }}
              >
                {zh ? '加入房间 (Join)' : 'Join Room'}
              </button>
            </div>
            <button className="btn-icon" onClick={handleClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* LIVE CONNECTION STATUS BANNER */}
          <div
            className="glass-card"
            style={{
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              borderColor: isConnected
                ? 'rgba(52,211,153,0.55)'
                : peerState.status === 'error'
                ? 'rgba(251,113,133,0.55)'
                : 'rgba(167,139,250,0.4)',
              background: isConnected
                ? 'rgba(52,211,153,0.1)'
                : peerState.status === 'error'
                ? 'rgba(251,113,133,0.1)'
                : 'rgba(167,139,250,0.08)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {isConnected ? (
                <UserCheck size={18} color="#34D399" />
              ) : peerState.status === 'connecting' || isRegistering ? (
                <Loader2 size={18} color="#A78BFA" style={{ animation: 'spin 1s linear infinite' }} />
              ) : peerState.status === 'error' ? (
                <WifiOff size={18} color="#FB7185" />
              ) : (
                <Radio size={18} color="#A78BFA" />
              )}

              <div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: isConnected
                      ? '#34D399'
                      : peerState.status === 'error'
                      ? '#FDA4AF'
                      : '#F5F5F4',
                  }}
                >
                  {isConnected && remoteAthlete
                    ? zh
                      ? `对手已连接：${remoteAthlete.name}`
                      : `Opponent Connected: ${remoteAthlete.name}`
                    : isConnected
                    ? zh
                      ? '对手已连接，正在同步选手信息...'
                      : 'Opponent Connected — Syncing athlete profile...'
                    : isRegistering
                    ? zh
                      ? '正在分配无冲突专属房间号...'
                      : 'Reserving fresh collision-free room code...'
                    : peerState.status === 'connecting'
                    ? zh
                      ? `正在连接房间 ${peerState.roomCode}...`
                      : `Connecting to room ${peerState.roomCode}...`
                    : peerState.status === 'error'
                    ? peerState.errorMessage || (zh ? '连接失败，请重试' : 'Connection error')
                    : zh
                    ? '等待对手加入（现在开赛将由 AI 补位）'
                    : 'Waiting for opponent (AI Bot will fill if you launch now)'}
                </div>
                <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 2 }}>
                  {isConnected && remoteAthlete
                    ? `${remoteAthlete.region} · ${
                        zh
                          ? PLAYSTYLE_ARCHETYPES[remoteAthlete.playstyle].nameZh
                          : PLAYSTYLE_ARCHETYPES[remoteAthlete.playstyle].nameEn
                      } · ${isHost ? (zh ? '你是房主 (Host)' : 'You are Host') : zh ? '已加入房间，等待房主开赛' : 'Waiting for Host to start match'}`
                    : activeRoomCode
                    ? `WebRTC Peer ID: apex-pong-${activeRoomCode}`
                    : zh
                    ? '正在向 PeerJS 信令服务器校验可用房号...'
                    : 'Verifying unique Peer ID with PeerJS signaling...'}
                </div>
              </div>
            </div>

            {isConnected && (
              <span className="badge-pill" style={{ color: '#34D399', borderColor: 'rgba(52,211,153,0.45)' }}>
                <Wifi size={12} />
                <span>P2P LIVE</span>
              </span>
            )}
          </div>

          {/* ROOM CODE + COPY + DIRECT JOIN BAR */}
          <div
            className="glass-card"
            style={{
              padding: 14,
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)',
              gap: 14,
              alignItems: 'center',
            }}
          >
            {/* Left: Host Room Code + Copy Code + New Code + Invite Link */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div style={{ fontSize: 11, color: '#A78BFA', fontWeight: 700 }}>
                {zh ? '当前房间号 (YOUR ROOM CODE)' : 'YOUR ROOM CODE'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <span
                  className="font-mono"
                  style={{
                    fontSize: 19,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    color: activeRoomCode ? '#F5F5F4' : '#78716C',
                  }}
                >
                  {activeRoomCode || 'APX-······'}
                </span>
                <button
                  className="btn-secondary"
                  style={{ padding: '6px 9px', fontSize: 11.5 }}
                  disabled={!activeRoomCode}
                  onClick={handleCopyCode}
                >
                  {copiedCode ? <Check size={13} color="#34D399" /> : <Copy size={13} />}
                  <span>{copiedCode ? (zh ? '已复制' : 'Copied') : zh ? '复制房号' : 'Copy Code'}</span>
                </button>
                {!isGuest && (
                  <button
                    className="btn-secondary"
                    style={{ padding: '6px 9px', fontSize: 11.5 }}
                    disabled={isRegistering}
                    onClick={handleGenerateNewCode}
                    title={zh ? '生成全新房间号' : 'Generate a fresh room code'}
                  >
                    <RefreshCw
                      size={13}
                      color="#A78BFA"
                      style={isRegistering ? { animation: 'spin 1s linear infinite' } : undefined}
                    />
                    <span>{zh ? '换房号' : 'New Code'}</span>
                  </button>
                )}
                <button
                  className="btn-secondary"
                  style={{ padding: '6px 9px', fontSize: 11.5 }}
                  disabled={!activeRoomCode}
                  onClick={handleCopyInviteLink}
                >
                  {copiedLink ? <Check size={13} color="#34D399" /> : <Link2 size={13} color="#FF7A3D" />}
                  <span>{copiedLink ? (zh ? '链接已复制' : 'Link Copied') : zh ? '邀请链接' : 'Invite Link'}</span>
                </button>
              </div>
            </div>

            {/* Right: Direct Join Room Code Input + Join Button */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                minWidth: 0,
                paddingLeft: 14,
                borderLeft: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div style={{ fontSize: 11, color: '#FF7A3D', fontWeight: 700 }}>
                {zh ? '加入好友房间 (JOIN ROOM CODE)' : 'JOIN ROOM CODE'}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input-field font-mono"
                  placeholder="APX-K7M4P2"
                  value={joinInput}
                  maxLength={14}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleJoinClick();
                  }}
                />
                <button
                  className="btn-primary"
                  style={{ padding: '8px 16px', flexShrink: 0 }}
                  disabled={!joinInput.trim() || peerState.status === 'connecting'}
                  onClick={handleJoinClick}
                >
                  <span>{zh ? '加入' : 'Join'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* OPPONENT & DIFFICULTY (DISABLED WHEN HUMAN OPPONENT CONNECTED) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                {isConnected
                  ? zh ? '在线对手 (已锁定)' : 'Online Opponent (Connected)'
                  : zh ? 'AI 补位对手' : 'AI Opponent (Fallback)'}
              </label>
              <select
                className="select-field"
                value={cpuId}
                disabled={isConnected || readOnlyForGuest}
                style={{ opacity: isConnected || readOnlyForGuest ? 0.5 : 1 }}
                onChange={(e) => setCpuId(e.target.value)}
              >
                {isConnected && remoteAthlete ? (
                  <option value={cpuId}>
                    {remoteAthlete.name} ({remoteAthlete.region}) — P2P Human
                  </option>
                ) : (
                  athletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.region})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                {zh ? 'AI 难度 (仅补位时生效)' : 'AI Difficulty (AI Fill Only)'}
              </label>
              <select
                className="select-field"
                value={difficulty}
                disabled={isConnected || readOnlyForGuest}
                style={{ opacity: isConnected || readOnlyForGuest ? 0.5 : 1 }}
                onChange={(e) => setDifficulty(e.target.value as DifficultyId)}
              >
                {DIFFICULTY_TIERS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {zh ? d.nameZh : d.nameEn} (ELO {d.rating})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* VENUE + POINTS / FORMAT */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                {zh ? '场馆选择' : 'Arena Venue'}
              </label>
              <select
                className="select-field"
                value={venueId}
                disabled={readOnlyForGuest}
                style={{ opacity: readOnlyForGuest ? 0.65 : 1 }}
                onChange={(e) => setVenueId(e.target.value)}
              >
                {VENUE_PRESETS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {zh ? v.nameZh : v.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                {zh ? '比赛分制 & 赛制' : 'Points & Match Format'}
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <div className="tab-strip" style={{ flex: 1 }}>
                  {([6, 11] as const).map((pts) => (
                    <button
                      key={pts}
                      className={`tab-btn ${pointsToWin === pts ? 'active' : ''}`}
                      style={{ flex: 1 }}
                      disabled={readOnlyForGuest}
                      onClick={() => setPointsToWin(pts)}
                    >
                      {pts} PTS
                    </button>
                  ))}
                </div>
                <div className="tab-strip" style={{ flex: 1.2 }}>
                  {([1, 3, 5] as const).map((bo) => (
                    <button
                      key={bo}
                      className={`tab-btn ${bestOf === bo ? 'active' : ''}`}
                      style={{ flex: 1, padding: '7px 6px' }}
                      disabled={readOnlyForGuest}
                      onClick={() => setBestOf(bo)}
                    >
                      BO{bo}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* CUSTOM PHYSICS MODIFIERS */}
          <div className="glass-card" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#FF7A3D' }}>
                <Sliders size={14} />
                <span>{zh ? '自定义物理与规则参数 (实时同步)' : 'Custom Physics & Ruleset (Synced to Guest)'}</span>
              </div>
              {readOnlyForGuest && (
                <span className="badge-pill" style={{ fontSize: 10 }}>
                  {zh ? '房主控制' : 'HOST CONTROLLED'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12 }}>{zh ? '球速倍率 (Ball Pace)' : 'Ball Speed Multiplier'}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 220 }}>
                <input
                  type="range"
                  min={80}
                  max={135}
                  disabled={readOnlyForGuest}
                  value={Math.round(speedMultiplier * 100)}
                  onChange={(e) => setSpeedMultiplier(Number(e.target.value) / 100)}
                  style={{ flex: 1, accentColor: '#FF7A3D' }}
                />
                <span className="font-mono" style={{ fontSize: 12, width: 44 }}>
                  {speedMultiplier.toFixed(2)}x
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12 }}>{zh ? '马格努斯旋转倍率 (Magnus Spin)' : 'Magnus Spin Curve Multiplier'}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 220 }}>
                <input
                  type="range"
                  min={70}
                  max={180}
                  disabled={readOnlyForGuest}
                  value={Math.round(spinMultiplier * 100)}
                  onChange={(e) => setSpinMultiplier(Number(e.target.value) / 100)}
                  style={{ flex: 1, accentColor: '#A78BFA' }}
                />
                <span className="font-mono" style={{ fontSize: 12, width: 44 }}>
                  {spinMultiplier.toFixed(2)}x
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12 }}>{zh ? '无限体力模式 (Unlimited Stamina)' : 'Unlimited Stamina Mode'}</span>
              <button
                className={`toggle-switch ${unlimitedStamina ? 'on' : ''}`}
                disabled={readOnlyForGuest}
                style={{ opacity: readOnlyForGuest ? 0.55 : 1 }}
                onClick={() => setUnlimitedStamina((s) => !s)}
              >
                <div className="toggle-thumb" />
              </button>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={handleClose}>
            {zh ? '断开并返回大厅' : 'Leave Room'}
          </button>

          {isGuest ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: isConnected ? '#34D399' : '#A8A29E', fontWeight: 600 }}>
              {isConnected ? (
                <>
                  <Wifi size={15} />
                  <span>{zh ? '已就绪 — 等待房主点击开始 1v1 比赛...' : 'Ready — Waiting for Host to start 1v1 Match...'}</span>
                </>
              ) : (
                <span>{zh ? '输入好友房号并点击加入即可联机' : 'Enter a friend’s room code and click Join'}</span>
              )}
            </div>
          ) : (
            <button
              className="btn-primary"
              onClick={handleLaunch}
              style={
                isConnected
                  ? {
                      background: 'linear-gradient(135deg, #34D399, #059669)',
                      boxShadow: '0 8px 24px rgba(52, 211, 153, 0.35)',
                    }
                  : undefined
              }
            >
              {isConnected ? <Swords size={16} /> : null}
              <span>
                {isConnected
                  ? zh ? '开始 1v1 在线对战' : 'Start 1v1 Match'
                  : zh ? '启动自定义约战 (AI补位)' : 'Launch Custom Match'}
              </span>
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
