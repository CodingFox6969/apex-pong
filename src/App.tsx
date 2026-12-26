import React, { useCallback, useEffect, useState } from 'react';
import {
  Athlete,
  CareerStats,
  GameSettings,
  LiveHudState,
  MatchConfig,
  MatchSummary,
  TournamentBracket,
} from './types/game';
import { ACHIEVEMENTS } from './data/presets';
import {
  loadAthletes,
  loadCareerStats,
  loadCoins,
  loadSelectedAthleteId,
  loadSettings,
  loadTournament,
  loadUnlockedAchievements,
  loadUnlockedGear,
  recordMatchIntoCareer,
  resetAllLocalData,
  saveAthletes,
  saveCareerStats,
  saveCoins,
  saveSelectedAthleteId,
  saveSettings,
  saveTournament,
  saveUnlockedAchievements,
  saveUnlockedGear,
} from './state/storage';
import { soundEngine } from './audio/soundEngine';
import { Lobby } from './components/Lobby';
import { SinglePlayerSetup } from './components/SinglePlayerSetup';
import { AthleteCreator } from './components/AthleteCreator';
import { SettingsModal } from './components/SettingsModal';
import { GuideModal } from './components/GuideModal';
import {
  TournamentView,
  advanceTournamentBracket,
  createTournamentBracket,
} from './components/TournamentView';
import { ShopModal } from './components/ShopModal';
import {
  AchievementsModal,
  RankingsModal,
} from './components/RankingsAchievementsModals';
import { CustomMatchModal } from './components/CustomMatchModal';
import { normalizeRoomCode, peerSession } from './network/peerSession';
import { MatchViewport } from './components/MatchViewport';
import { MatchHUD } from './components/MatchHUD';
import { PostMatchModal } from './components/PostMatchModal';

type ModalId =
  | null
  | 'single_setup'
  | 'creator'
  | 'settings'
  | 'guide'
  | 'tournament'
  | 'custom'
  | 'shop'
  | 'rankings'
  | 'achievements';

const INITIAL_HUD: LiveHudState = {
  phase: 'serve_ready',
  playerScore: 0,
  cpuScore: 0,
  playerGamesWon: 0,
  cpuGamesWon: 0,
  currentGameNumber: 1,
  bestOf: 1,
  gameScores: [],
  pointsToWin: 11,
  server: 'player',
  isDeuce: false,
  rallyCount: 0,
  stamina: 100,
  chargeRatio: 0,
  isCharging: false,
  isSteppingAround: false,
  promptEn: 'Serving — Aim & press K/L/J',
  promptZh: '发球准备 — 瞄准并按 K/L/J',
  pointBannerEn: null,
  pointBannerZh: null,
  lastTelemetry: null,
  radarPopup: null,
  aimNormX: 0,
  aimNormY: 0.2,
  fps: 60,
  isPaused: false,
  tutorialPauseActive: false,
  tutorialTipEn: null,
  tutorialTipZh: null,
  tutorialSlowMo: false,
  canHitNow: false,
  recommendedShot: 'serve',
};

export function App() {
  const [athletes, setAthletes] = useState<Athlete[]>(() => loadAthletes());
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>(() =>
    loadSelectedAthleteId(loadAthletes())
  );
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [career, setCareer] = useState<CareerStats>(() => loadCareerStats());
  const [coins, setCoins] = useState<number>(() => loadCoins());
  const [unlockedGear, setUnlockedGear] = useState<string[]>(() => loadUnlockedGear());
  const [unlockedAch, setUnlockedAch] = useState<string[]>(() => loadUnlockedAchievements());
  const [tournament, setTournament] = useState<TournamentBracket | null>(() => loadTournament());

  const [activeModal, setActiveModal] = useState<ModalId>(null);
  const [inviteJoinCode, setInviteJoinCode] = useState<string | null>(null);
  const [activeMatch, setActiveMatch] = useState<MatchConfig | null>(null);
  const [matchKey, setMatchKey] = useState(0);
  const [hud, setHud] = useState<LiveHudState>(INITIAL_HUD);
  const [isPaused, setIsPaused] = useState(false);
  const [tutorialSlowMo, setTutorialSlowMo] = useState(true);
  const [postMatch, setPostMatch] = useState<MatchSummary | null>(null);

  const selectedAthlete =
    athletes.find((a) => a.id === selectedAthleteId) ?? athletes[0];

  // Sync audio settings to procedural Web Audio synthesizer
  useEffect(() => {
    soundEngine.configure(
      settings.masterVolume,
      settings.sfxEnabled,
      settings.crowdEnabled
    );
  }, [settings.masterVolume, settings.sfxEnabled, settings.crowdEnabled]);

  // Auto-open Custom Lobby & join when arriving via invite link (?room=APX-XXXX)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      const normalized = normalizeRoomCode(roomParam);
      if (normalized) {
        setInviteJoinCode(normalized);
        setActiveModal('custom');
        // Clean URL query param cleanly without reload
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, []);

  // Listen for online 1v1 rematch trigger from peer
  useEffect(() => {
    if (!activeMatch?.online) return;
    return peerSession.subscribeMessage((msg) => {
      if (msg.type === 'rematch') {
        setPostMatch(null);
        setIsPaused(false);
        setHud({
          ...INITIAL_HUD,
          pointsToWin: activeMatch.pointsToWin,
          bestOf: activeMatch.bestOf,
          tutorialSlowMo: false,
        });
        setMatchKey((k) => k + 1);
      }
    });
  }, [activeMatch]);

  // Global in-match shortcuts (H for Guide, Escape for Pause)
  useEffect(() => {
    if (!activeMatch || postMatch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === settings.keybinds.help) {
        e.preventDefault();
        setIsPaused(true);
        setActiveModal('guide');
      } else if (e.code === 'Escape') {
        if (activeModal) {
          setActiveModal(null);
        } else {
          setIsPaused((p) => !p);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMatch, postMatch, activeModal, settings.keybinds.help]);

  const handleSelectAthlete = (id: string) => {
    setSelectedAthleteId(id);
    saveSelectedAthleteId(id);
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleToggleLanguage = () => {
    handleUpdateSettings({
      ...settings,
      language: settings.language === 'en' ? 'zh' : 'en',
    });
  };

  const handleStartMatch = (config: MatchConfig) => {
    setActiveModal(null);
    setPostMatch(null);
    setIsPaused(false);
    setTutorialSlowMo(config.tutorialSlowMo);
    setHud({
      ...INITIAL_HUD,
      pointsToWin: config.pointsToWin,
      bestOf: config.bestOf,
      tutorialSlowMo: config.tutorialSlowMo,
    });
    setMatchKey((k) => k + 1);
    setActiveMatch(config);
  };

  const handleStartTutorial = () => {
    const coach =
      athletes.find((a) => a.id !== selectedAthlete.id) ?? athletes[0];
    handleStartMatch({
      mode: 'tutorial',
      playerAthlete: selectedAthlete,
      cpuAthlete: coach,
      venueId: 'olympic_blue',
      pointsToWin: 6,
      bestOf: 1,
      difficulty: 'beginner',
      tutorialSlowMo: true,
      speedMultiplier: 0.92,
      spinMultiplier: 1.0,
      unlimitedStamina: false,
    });
  };

  const handleOpenTournament = () => {
    let br = tournament;
    if (!br || br.playerAthleteId !== selectedAthlete.id) {
      br = createTournamentBracket(selectedAthlete, athletes);
      setTournament(br);
      saveTournament(br);
    }
    setActiveModal('tournament');
  };

  const handleResetTournament = () => {
    const br = createTournamentBracket(selectedAthlete, athletes);
    setTournament(br);
    saveTournament(br);
  };

  const handleSaveCreatedAthlete = (created: Athlete) => {
    const nextList = [created, ...athletes];
    setAthletes(nextList);
    saveAthletes(nextList);
    handleSelectAthlete(created.id);
    setActiveModal('single_setup');
  };

  const handleUnlockGear = (itemId: string, price: number) => {
    if (coins < price || unlockedGear.includes(itemId)) return;
    const nextCoins = coins - price;
    const nextGear = [...unlockedGear, itemId];
    setCoins(nextCoins);
    saveCoins(nextCoins);
    setUnlockedGear(nextGear);
    saveUnlockedGear(nextGear);
  };

  const handleEquipGear = (kind: 'blade' | 'rubber', itemId: string) => {
    const nextAthletes = athletes.map((a) => {
      if (a.id !== selectedAthlete.id) return a;
      return {
        ...a,
        equipment: {
          ...a.equipment,
          [kind === 'blade' ? 'bladeId' : 'rubberId']: itemId,
        },
      };
    });
    setAthletes(nextAthletes);
    saveAthletes(nextAthletes);
  };

  const handleMatchEnd = useCallback(
    (summary: MatchSummary) => {
      setPostMatch(summary);

      // Update career stats
      let updatedCareer = recordMatchIntoCareer(career, summary);

      // Advance tournament bracket if applicable
      let tournamentBonusCoins = 0;
      if (summary.mode === 'tournament' && tournament) {
        const bracketScore =
          summary.bestOf > 1
            ? `${summary.playerGamesWon} - ${summary.cpuGamesWon}`
            : `${summary.playerScore} - ${summary.cpuScore}`;
        const nextBracket = advanceTournamentBracket(
          tournament,
          summary.won,
          bracketScore
        );
        setTournament(nextBracket);
        saveTournament(nextBracket);

        if (nextBracket.championId === nextBracket.playerAthleteId && summary.won) {
          updatedCareer = {
            ...updatedCareer,
            tournamentsWon: updatedCareer.tournamentsWon + 1,
          };
          saveCareerStats(updatedCareer);
          tournamentBonusCoins = 350;
        }
      }

      // Check achievement unlocks & coin rewards
      let achRewardCoins = 0;
      const nextUnlocked = [...unlockedAch];
      for (const ach of ACHIEVEMENTS) {
        if (nextUnlocked.includes(ach.id)) continue;
        const val = updatedCareer[ach.metric];
        const numeric = typeof val === 'boolean' ? (val ? 1 : 0) : Number(val);
        if (numeric >= ach.target) {
          nextUnlocked.push(ach.id);
          achRewardCoins += ach.rewardCoins;
        }
      }

      if (nextUnlocked.length !== unlockedAch.length) {
        setUnlockedAch(nextUnlocked);
        saveUnlockedAchievements(nextUnlocked);
      }

      setCareer(updatedCareer);
      const nextCoins = coins + summary.coinsEarned + tournamentBonusCoins + achRewardCoins;
      setCoins(nextCoins);
      saveCoins(nextCoins);
    },
    [career, coins, tournament, unlockedAch]
  );

  const handleResetAllData = () => {
    resetAllLocalData();
    const freshAthletes = loadAthletes();
    setAthletes(freshAthletes);
    setSelectedAthleteId(freshAthletes[0].id);
    setSettings(loadSettings());
    setCareer(loadCareerStats());
    setCoins(loadCoins());
    setUnlockedGear(loadUnlockedGear());
    setUnlockedAch([]);
    setTournament(null);
  };

  return (
    <>
      {activeMatch ? (
        <div className="match-container">
          <MatchViewport
            key={matchKey}
            config={activeMatch}
            settings={settings}
            isPaused={isPaused || activeModal !== null || postMatch !== null}
            tutorialSlowMo={tutorialSlowMo}
            onHudUpdate={setHud}
            onMatchEnd={handleMatchEnd}
          />

          <MatchHUD
            config={activeMatch}
            settings={settings}
            hud={{ ...hud, isPaused, tutorialSlowMo }}
            onToggleAudio={() =>
              handleUpdateSettings({ ...settings, sfxEnabled: !settings.sfxEnabled })
            }
            onTogglePause={() => setIsPaused((p) => !p)}
            onToggleTutorialSlowMo={() => setTutorialSlowMo((s) => !s)}
            onOpenHelp={() => {
              setIsPaused(true);
              setActiveModal('guide');
            }}
            onExitMatch={() => {
              if (activeMatch.online) {
                peerSession.disconnect(true);
              }
              setActiveMatch(null);
              setPostMatch(null);
              setIsPaused(false);
            }}
          />

          {postMatch && (
            <PostMatchModal
              language={settings.language}
              summary={postMatch}
              playerName={activeMatch.playerAthlete.name}
              onRematch={() => {
                if (activeMatch.online && peerSession.isConnected()) {
                  peerSession.send({ type: 'rematch' });
                }
                handleStartMatch(activeMatch);
              }}
              onReturnLobby={() => {
                if (activeMatch.online) {
                  peerSession.disconnect(true);
                }
                setActiveMatch(null);
                setPostMatch(null);
              }}
              onContinueTournament={
                activeMatch.mode === 'tournament'
                  ? () => {
                      setActiveMatch(null);
                      setPostMatch(null);
                      setActiveModal('tournament');
                    }
                  : undefined
              }
            />
          )}
        </div>
      ) : (
        <Lobby
          athletes={athletes}
          selectedAthlete={selectedAthlete}
          settings={settings}
          coins={coins}
          career={career}
          onSelectAthlete={handleSelectAthlete}
          onToggleLanguage={handleToggleLanguage}
          onOpenSinglePlayer={() => setActiveModal('single_setup')}
          onStartTutorial={handleStartTutorial}
          onOpenTournament={handleOpenTournament}
          onOpenCustomMatch={() => setActiveModal('custom')}
          onOpenCreator={() => setActiveModal('creator')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenGuide={() => setActiveModal('guide')}
          onOpenShop={() => setActiveModal('shop')}
          onOpenRankings={() => setActiveModal('rankings')}
          onOpenAchievements={() => setActiveModal('achievements')}
        />
      )}

      {/* MODALS */}
      {activeModal === 'single_setup' && (
        <SinglePlayerSetup
          language={settings.language}
          athletes={athletes}
          defaultPlayerId={selectedAthlete.id}
          onClose={() => setActiveModal(null)}
          onStartMatch={handleStartMatch}
        />
      )}

      {activeModal === 'creator' && (
        <AthleteCreator
          language={settings.language}
          unlockedGear={unlockedGear}
          onClose={() => setActiveModal(null)}
          onSaveAndPlay={handleSaveCreatedAthlete}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onUpdate={handleUpdateSettings}
          onClose={() => setActiveModal(null)}
          onOpenGuide={() => setActiveModal('guide')}
          onResetAllData={handleResetAllData}
        />
      )}

      {activeModal === 'guide' && (
        <GuideModal
          language={settings.language}
          onClose={() => {
            setActiveModal(null);
            if (activeMatch) setIsPaused(false);
          }}
          onOpenSettings={() => setActiveModal('settings')}
          onStartTutorial={handleStartTutorial}
        />
      )}

      {activeModal === 'tournament' && tournament && (
        <TournamentView
          language={settings.language}
          bracket={tournament}
          playerAthlete={selectedAthlete}
          onResetBracket={handleResetTournament}
          onPlayMatch={handleStartMatch}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'shop' && (
        <ShopModal
          language={settings.language}
          coins={coins}
          unlockedGear={unlockedGear}
          selectedAthlete={selectedAthlete}
          onUnlockGear={handleUnlockGear}
          onEquipGear={handleEquipGear}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'rankings' && (
        <RankingsModal
          language={settings.language}
          selectedAthlete={selectedAthlete}
          career={career}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'achievements' && (
        <AchievementsModal
          language={settings.language}
          career={career}
          unlockedIds={unlockedAch}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'custom' && (
        <CustomMatchModal
          language={settings.language}
          athletes={athletes}
          playerAthlete={selectedAthlete}
          initialJoinCode={inviteJoinCode}
          onStartMatch={(cfg) => {
            setInviteJoinCode(null);
            handleStartMatch(cfg);
          }}
          onClose={() => {
            setInviteJoinCode(null);
            setActiveModal(null);
          }}
        />
      )}
    </>
  );
}

export default App;
