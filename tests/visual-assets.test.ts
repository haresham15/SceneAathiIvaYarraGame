import { describe, expect, it } from "vitest";
import manifest from "../public/assets/manifest.json";
import { PALETTE } from "../src/art/Palette";
import {
  CharacterNameplateLogo,
  LevelUpBadge,
  SceneHeroLogo,
  SceneWatermarkBackdrop,
} from "../src/art/SceneLogos";
import {
  STOREFRONT_HEIGHT,
  STOREFRONT_WIDTH,
} from "../src/art/StorefrontPainter";

describe("Visual replica assets and tokens", () => {
  it("never uses pure #000000 in PALETTE", () => {
    for (const [key, hex] of Object.entries(PALETTE)) {
      expect(hex.toUpperCase(), `PALETTE.${key} must avoid #000000`).not.toBe(
        "#000000",
      );
    }
  });

  it("exports SceneLogos SVG components and expected storefront logical bounds", () => {
    expect(typeof SceneHeroLogo).toBe("function");
    expect(typeof SceneWatermarkBackdrop).toBe("function");
    expect(typeof LevelUpBadge).toBe("function");
    expect(typeof CharacterNameplateLogo).toBe("function");
    expect(STOREFRONT_WIDTH).toBe(120);
    expect(STOREFRONT_HEIGHT).toBe(110);
  });

  it("declares valid Tier-B comic key art paths in public/assets/manifest.json", () => {
    expect(manifest.version).toBe(1);
    expect(manifest.comics.suriyaSplash).toBe(
      "/assets/comics/suriya_splash.jpg",
    );
    expect(manifest.comics.mayaUnlockedSplash).toBe(
      "/assets/comics/maya_unlocked.jpg",
    );
  });
});
