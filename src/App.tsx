import { useEffect, useMemo, useRef, useState } from 'react';
import { compileGameAtlas, type GameAssetAtlas } from './art/AtlasBaker';
import { BootTitleOverlay } from './components/BootTitleOverlay';
import { CharacterLocker } from './components/CharacterLocker';
import { PersistenceService } from './storage/Persistence';
import { useGameStore } from './state/useGameStore';
import type { CharacterId, GameMode } from './types/game';

export function App() {
  const persistence = useMemo(() => new PersistenceService(), []);
  const [atlas, setAtlas] = useState<GameAssetAtlas | null>(null);
  const compiledOnce = useRef(false);

  const hud = useGameStore((s) => s.hud);
  const profile = useGameStore((s) => s.profile);
  const setBoot = useGameStore((s) => s.setBoot);
  const setPhase = useGameStore((s) => s.setPhase);
  const setProfile = useGameStore((s) => s.setProfile);
  const setSavedSnapshot = useGameStore((s) => s.setSavedSnapshot);
  const setPasswordError = useGameStore((s) => s.setPasswordError);
  const setActiveMenuDrawer = useGameStore((s) => s.setActiveMenuDrawer);
  const selectCharacter = useGameStore((s) => s.selectCharacter);
  const selectMode = useGameStore((s) => s.selectMode);

  useEffect(() => {
    if (compiledOnce.current) return;
    compiledOnce.current = true;

    const loadedProfile = persistence.loadProfile();
    const snapshot = persistence.loadRunSnapshot();
    setProfile(loadedProfile);
    setSavedSnapshot(snapshot);

    void compileGameAtlas(persistence, (progress) => setBoot(progress)).then((builtAtlas) => {
      setAtlas(builtAtlas);
      setPhase('BOOT_TITLE');
    });
  }, [persistence, setBoot, setPhase, setProfile, setSavedSnapshot]);

  const handleToggleSilent = () => {
    const nextProfile = { ...profile, silentMode: !profile.silentMode };
    persistence.saveProfile(nextProfile);
    setProfile(nextProfile);
  };

  const handleSelectCharacter = (char: CharacterId) => {
    if (char === 'MAYA' && !profile.unlocks.mayaUnlocked) return;
    const nextProfile = { ...profile, selectedCharacter: char };
    persistence.saveProfile(nextProfile);
    setProfile(nextProfile);
    selectCharacter(char);
  };

  const handleAttemptPassword = (password: string, playerTag: string): boolean => {
    const cleanTag = playerTag.trim().slice(0, 14) || profile.playerTag;
    const normalized = password.trim().replace(/\s+/g, ' ').toUpperCase();
    if (normalized === 'NAZRIYA NAZIM') {
      const nextProfile = {
        ...profile,
        playerTag: cleanTag,
        selectedCharacter: 'MAYA' as CharacterId,
        unlocks: {
          ...profile.unlocks,
          mayaUnlocked: true,
        },
      };
      persistence.saveProfile(nextProfile);
      setProfile(nextProfile);
      setPasswordError(null);
      setPhase('SPLASH_MAYA_UNLOCKED');
      return true;
    }
    if (!password.trim()) {
      const nextProfile = { ...profile, playerTag: cleanTag };
      persistence.saveProfile(nextProfile);
      setProfile(nextProfile);
      setPhase('CHAR_LOCKER');
      return true;
    }
    setPasswordError('INVALID CODE — HINT: MAYA ACTRESS FULL NAME');
    return false;
  };

  const handleStartMode = (mode: GameMode) => {
    selectMode(mode);
    setPhase('CHASE_3D');
  };

  return (
    <main style={{ width: '100%', height: '100dvh', overflow: 'hidden', position: 'relative' }}>
      <BootTitleOverlay
        atlas={atlas}
        onStartPlay={() => setPhase('SPLASH_PLAYER01')}
        onResumeRun={() => setPhase('RESUME_COUNTDOWN')}
        onToggleSilent={handleToggleSilent}
        onBossKey={() => setPhase('BOSS_STEALTH')}
        onAdvanceSplash={() =>
          setPhase(hud.phase === 'SPLASH_MAYA_UNLOCKED' ? 'CHAR_LOCKER' : 'CHAR_LOCKER')
        }
        onOpenDrawer={(drawer) => setActiveMenuDrawer(drawer)}
        onUserGesture={() => undefined}
      />
      <CharacterLocker
        atlas={atlas}
        onSelectCharacter={handleSelectCharacter}
        onAttemptPassword={handleAttemptPassword}
        onStartMode={handleStartMode}
        onBackToTitle={() => setPhase('BOOT_TITLE')}
        onOpenDrawer={(drawer) => setActiveMenuDrawer(drawer)}
        onUserGesture={() => undefined}
      />
    </main>
  );
}
