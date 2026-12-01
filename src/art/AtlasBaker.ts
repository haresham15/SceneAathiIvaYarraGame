import type {
  BootProgress,
  CharacterId,
  TierBAssetManifest,
} from "../types/game";
import {
  bakeCharacterSprites,
  bakeCollectiblesAndHazards,
  bakeEaswaranSprites,
  bakeHudIcons,
  type CharacterSpriteSet,
  type CollectibleAndHazardSprites,
  type HudSpriteIcons,
  type VillainSpriteSet,
} from "./PixelMatrices";
import { bakeAllStorefronts } from "./StorefrontPainter";
import type { ShopfrontKind } from "./StorefrontPainter";
import { bakeComicAtlas, type ComicAtlas } from "./ComicPortraitPainter";
import { PersistenceService } from "../storage/Persistence";

export interface GameAssetAtlas {
  sprites: Record<CharacterId, CharacterSpriteSet>;
  easwaran: VillainSpriteSet;
  collectibles: CollectibleAndHazardSprites;
  hudIcons: HudSpriteIcons;
  storefronts: Record<ShopfrontKind, HTMLCanvasElement>;
  comics: ComicAtlas;
  tierBManifest: TierBAssetManifest | null;
  tierBImages: Record<string, HTMLImageElement>;
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "undefined") {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

async function waitForFontsWithTimeout(timeoutMs = 1500): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  await Promise.race([
    document.fonts.ready.then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

async function loadOptionalTierBManifest(): Promise<{
  manifest: TierBAssetManifest | null;
  images: Record<string, HTMLImageElement>;
}> {
  const images: Record<string, HTMLImageElement> = {};
  if (typeof fetch === "undefined") return { manifest: null, images };
  try {
    const res = await fetch("/assets/manifest.json", { cache: "no-cache" });
    if (!res.ok) return { manifest: null, images };
    const manifest = (await res.json()) as TierBAssetManifest;
    const entries = [
      ...Object.entries(manifest.sprites ?? {}),
      ...Object.entries(manifest.comics ?? {}),
    ].filter(
      (pair): pair is [string, string] =>
        typeof pair[1] === "string" && pair[1].length > 0,
    );

    await Promise.all(
      entries.map(
        ([key, src]) =>
          new Promise<void>((resolve) => {
            if (typeof Image === "undefined") {
              resolve();
              return;
            }
            const img = new Image();
            img.onload = () => {
              images[key] = img;
              resolve();
            };
            img.onerror = () => resolve(); // Clean Tier-A fallback, zero console errors
            img.src = src;
          }),
      ),
    );

    return { manifest, images };
  } catch {
    return { manifest: null, images };
  }
}

export async function compileGameAtlas(
  persistence: PersistenceService,
  onProgress: (progress: BootProgress) => void,
  onAudioInit?: () => Promise<void> | void,
): Promise<GameAssetAtlas> {
  const state: BootProgress = {
    percent: 4,
    stageLabel: "LOADING ARCADE FONTS...",
    fontsReady: false,
    spritesReady: false,
    comicsReady: false,
    audioStorageReady: false,
    complete: false,
  };
  onProgress({ ...state });

  // Stage 1: 0% -> 25% Font Compilation Gate
  await waitForFontsWithTimeout(1200);
  state.fontsReady = true;
  state.percent = 25;
  state.stageLabel = "BAKING 16-BIT SPRITE ATLAS...";
  onProgress({ ...state });
  await yieldFrame();

  // Stage 2: 25% -> 60% Tier-A Sprite Sheets & Storefront Tiles + Tier-B Check
  const inbaraj = bakeCharacterSprites("INBARAJ");
  state.percent = 36;
  onProgress({ ...state });
  await yieldFrame();

  const maya = bakeCharacterSprites("MAYA");
  const easwaran = bakeEaswaranSprites();
  state.percent = 48;
  onProgress({ ...state });
  await yieldFrame();

  const collectibles = bakeCollectiblesAndHazards();
  const hudIcons = bakeHudIcons();
  const storefronts = bakeAllStorefronts();
  const tierB = await loadOptionalTierBManifest();
  state.spritesReady = true;
  state.percent = 60;
  state.stageLabel = "BAKING HALFTONES & COMIC PANELS...";
  onProgress({ ...state });
  await yieldFrame();

  // Stage 3: 60% -> 85% Comic Portraits, Halftone Patterns & CRT Scanlines
  const comics = bakeComicAtlas();
  state.comicsReady = true;
  state.percent = 85;
  state.stageLabel = "HYDRATING SYNTH & PROFILE...";
  onProgress({ ...state });
  await yieldFrame();

  // Stage 4: 85% -> 100% Audio Buffers & Persistence Hydration
  if (onAudioInit) {
    await onAudioInit();
  }
  persistence.loadProfile();
  persistence.loadRunSnapshot();

  state.audioStorageReady = true;
  state.percent = 100;
  state.stageLabel = "READY TO PLAY";
  state.complete = true;
  onProgress({ ...state });

  return {
    sprites: {
      INBARAJ: inbaraj,
      MAYA: maya,
    },
    easwaran,
    collectibles,
    hudIcons,
    storefronts,
    comics,
    tierBManifest: tierB.manifest,
    tierBImages: tierB.images,
  };
}
