import { describe, expect, it } from "vitest";
import { glow, packArtSrc } from "./packs";

const POKEMON_WRAPPERS = ["/packs/pro-chase-front.webp", "/packs/master-vault-front.webp"];

describe("packArtSrc", () => {
  it("gives the One Piece Master Pack the Grand Line wrapper", () => {
    // Production's spelling (GET /api/packs/6ac6c7c57ff7c6c62965a769, 2026-12-05) and looser ones.
    for (const cat of ["onepiece", "One Piece", "ONE-PIECE", "one_piece"]) {
      expect(packArtSrc("master", cat)).toBe("/packs/grand-line-front.webp");
      expect(packArtSrc("Master", cat)).toBe("/packs/grand-line-front.webp");
    }
  });

  it("never gives a One Piece pack a Pokémon wrapper, even for a tier without its own art", () => {
    for (const tier of ["master", "pro", "elite", ""]) {
      const src = packArtSrc(tier, "onepiece");
      expect(POKEMON_WRAPPERS).not.toContain(src);
    }
    expect(packArtSrc("pro", "onepiece")).toBeUndefined();
  });

  it("keeps the Pokémon packs on their original wrappers", () => {
    expect(packArtSrc("pro", "pokemon")).toBe("/packs/pro-chase-front.webp");
    expect(packArtSrc("master", "pokemon")).toBe("/packs/master-vault-front.webp");
    expect(packArtSrc("master", "Pokemon")).toBe("/packs/master-vault-front.webp");
  });

  it("keeps the original by-tier behaviour when no game is given", () => {
    expect(packArtSrc("pro")).toBe("/packs/pro-chase-front.webp");
    expect(packArtSrc("master")).toBe("/packs/master-vault-front.webp");
    expect(packArtSrc("unknown")).toBeUndefined();
  });
});

describe("glow", () => {
  it("lights each pack in its own artwork's colour", () => {
    expect(glow("master", "onepiece")).toBe("201, 157, 93");
    expect(glow("master", "pokemon")).toBe("212, 168, 75");
    expect(glow("pro", "pokemon")).toBe("143, 124, 248");
    expect(glow("master")).toBe("212, 168, 75");
  });
});
