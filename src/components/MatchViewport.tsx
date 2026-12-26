import React, { useEffect, useRef } from 'react';
import { GameSettings, LiveHudState, MatchConfig, MatchSummary } from '../types/game';
import { MatchEngine } from '../scene/matchEngine';

interface MatchViewportProps {
  config: MatchConfig;
  settings: GameSettings;
  isPaused: boolean;
  tutorialSlowMo: boolean;
  onHudUpdate: (hud: LiveHudState) => void;
  onMatchEnd: (summary: MatchSummary) => void;
}

export const MatchViewport: React.FC<MatchViewportProps> = ({
  config,
  settings,
  isPaused,
  tutorialSlowMo,
  onHudUpdate,
  onMatchEnd,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MatchEngine | null>(null);
  const onHudRef = useRef(onHudUpdate);
  const onEndRef = useRef(onMatchEnd);
  onHudRef.current = onHudUpdate;
  onEndRef.current = onMatchEnd;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new MatchEngine(
      el,
      config,
      settings,
      (hud) => onHudRef.current(hud),
      (summary) => onEndRef.current(summary)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [config]);

  useEffect(() => {
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setPaused(isPaused);
  }, [isPaused]);

  useEffect(() => {
    engineRef.current?.setTutorialSlowMo(tutorialSlowMo);
  }, [tutorialSlowMo]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
};
