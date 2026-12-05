import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Pull } from "@/lib/types";
import { RevealReplay } from "./experience";

const pull: Pull = {
  id: "p1",
  title: "Roronoa Zoro",
  valueUsd: 491.87,
  image: "https://example.invalid/slab.jpg",
  packTier: "master",
  pullTier: "rare",
  revealedAt: "2026-12-05T10:00:00.000Z",
};
const now = Date.parse("2026-12-05T11:00:00.000Z");
const render = (category: string) => renderToStaticMarkup(createElement(RevealReplay, { pull, tier: "master", category, now }));

describe("RevealReplay wrapper", () => {
  it("seals a One Piece reveal in the Grand Line wrapper, never the Pokémon Vault", () => {
    const html = render("onepiece");
    expect(html).toContain('src="/packs/grand-line-front.webp"');
    expect(html).not.toContain("master-vault-front");
    expect(html).not.toContain("pro-chase-front");
  });

  it("keeps the Pokémon Master reveal on the Vault wrapper", () => {
    const html = render("pokemon");
    expect(html).toContain('src="/packs/master-vault-front.webp"');
    expect(html).not.toContain("grand-line-front");
  });
});
