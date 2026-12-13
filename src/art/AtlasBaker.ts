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

export interface ParallaxImageLayerSet {
  scene: HTMLImageElement | null;
  mid: HTMLImageElement | null;
  near: HTMLImageElement | null;
  wipe: HTMLImageElement | null;
}

export interface CommsExpressionImages {
  neutral: HTMLImageElement | null;
  alert: HTMLImageElement | null;
  hype: HTMLImageElement | null;
}

export interface SpriteStripAsset {
  image: HTMLImageElement;
  whiteRimImage: HTMLImageElement | null;
  frames: number;
  frameWidth: number;
  frameHeight: number;
}

export interface GameAssetAtlas {
  sprites: Record<CharacterId, CharacterSpriteSet>;
  easwaran: VillainSpriteSet;
  collectibles: CollectibleAndHazardSprites;
  hudIcons: HudSpriteIcons;
  storefronts: Record<ShopfrontKind, HTMLCanvasElement>;
  comics: ComicAtlas;
  tierBManifest: TierBAssetManifest | null;
  tierBImages: Record<string, HTMLImageElement>;
  parallaxLayers: Record<string, ParallaxImageLayerSet>;
  expressionImages: Record<string, CommsExpressionImages>;
  spriteStrips: Record<string, SpriteStripAsset>;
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

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined" || !src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // Clean Tier-A fallback, zero console errors
    img.src = src;
  });
}

function warmDecodeOffscreenImages(images: HTMLImageElement[]): void {
  const kick = () => {
    for (const img of images) {
      if (typeof img.decode === "function") {
        img.decode().catch(() => undefined);
      }
    }
  };
  if (typeof requestAnimationFrame !== "undefined") {
    requestAnimationFrame(() => setTimeout(kick, 60));
  } else {
    setTimeout(kick, 60);
  }
}

async function loadOptionalTierBManifest(): Promise<{
  manifest: TierBAssetManifest | null;
  images: Record<string, HTMLImageElement>;
  parallaxLayers: Record<string, ParallaxImageLayerSet>;
  expressionImages: Record<string, CommsExpressionImages>;
  spriteStrips: Record<string, SpriteStripAsset>;
}> {
  const images: Record<string, HTMLImageElement> = {};
  const parallaxLayers: Record<string, ParallaxImageLayerSet> = {};
  const expressionImages: Record<string, CommsExpressionImages> = {};
  const spriteStrips: Record<string, SpriteStripAsset> = {};
  if (typeof fetch === "undefined") {
    return {
      manifest: null,
      images,
      parallaxLayers,
      expressionImages,
      spriteStrips,
    };
  }
  try {
    const res = await fetch("/assets/manifest.json", { cache: "no-cache" });
    if (!res.ok) {
      return {
        manifest: null,
        images,
        parallaxLayers,
        expressionImages,
        spriteStrips,
      };
    }
    const manifest = (await res.json()) as TierBAssetManifest;
    const entries = [
      ...Object.entries(manifest.sprites ?? {}),
      ...Object.entries(manifest.comics ?? {}),
      ...Object.entries(manifest.tierBImages ?? {}),
    ].filter(
      (pair): pair is [string, string] =>
        typeof pair[1] === "string" && pair[1].length > 0,
    );

    const offscreenWarmList: HTMLImageElement[] = [];

    const coreLoads = entries.map(async ([key, src]) => {
      const img = await loadImageSafe(src);
      if (img) images[key] = img;
    });

    const parallaxLoads = Object.entries(manifest.parallax ?? {}).map(
      async ([key, layerSpec]) => {
        if (!layerSpec) return;
        const [scene, mid, near, wipe] = await Promise.all([
          layerSpec.scene ? loadImageSafe(layerSpec.scene) : null,
          layerSpec.mid ? loadImageSafe(layerSpec.mid) : null,
          layerSpec.near ? loadImageSafe(layerSpec.near) : null,
          layerSpec.wipe ? loadImageSafe(layerSpec.wipe) : null,
        ]);
        parallaxLayers[key] = { scene, mid, near, wipe };
        for (const el of [scene, mid, near, wipe]) {
          if (el && key !== "bootTitle") offscreenWarmList.push(el);
        }
      },
    );

    const expressionLoads = Object.entries(manifest.expressions ?? {}).map(
      async ([key, exprSpec]) => {
        if (!exprSpec) return;
        const [neutral, alert, hype] = await Promise.all([
          exprSpec.neutral ? loadImageSafe(exprSpec.neutral) : null,
          exprSpec.alert ? loadImageSafe(exprSpec.alert) : null,
          exprSpec.hype ? loadImageSafe(exprSpec.hype) : null,
        ]);
        expressionImages[key] = { neutral, alert, hype };
      },
    );

    const stripLoads = Object.entries(manifest.spriteStrips ?? {}).map(
      async ([key, stripSpec]) => {
        if (!stripSpec || !stripSpec.src) return;
        const [image, whiteRimImage] = await Promise.all([
          loadImageSafe(stripSpec.src),
          stripSpec.whiteRimSrc ? loadImageSafe(stripSpec.whiteRimSrc) : null,
        ]);
        if (image) {
          spriteStrips[key] = {
            image,
            whiteRimImage,
            frames: Math.max(1, stripSpec.frames),
            frameWidth: stripSpec.frameWidth,
            frameHeight: stripSpec.frameHeight,
          };
        }
      },
    );

    await Promise.all([
      ...coreLoads,
      ...parallaxLoads,
      ...expressionLoads,
      ...stripLoads,
    ]);

    if (offscreenWarmList.length > 0) {
      warmDecodeOffscreenImages(offscreenWarmList);
    }

    return {
      manifest,
      images,
      parallaxLayers,
      expressionImages,
      spriteStrips,
    };
  } catch {
    return {
      manifest: null,
      images,
      parallaxLayers,
      expressionImages,
      spriteStrips,
    };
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
    parallaxLayers: tierB.parallaxLayers,
    expressionImages: tierB.expressionImages,
    spriteStrips: tierB.spriteStrips,
  };
}
