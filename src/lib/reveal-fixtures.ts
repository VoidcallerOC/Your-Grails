/**
 * Fixture packs and pulls for testing the reveal: the local rip preview (preview/rip) and the preview-only test page
 * (/preview/reveal). Pack identity (name, tier, category, price) mirrors production's packs as read from GET /api/packs on
 * 2026-12-05; each pull is one of that pack's real chase slabs, with its market value and value tier. Nothing here is
 * bought, drawn or recorded: these only replay the animation.
 */
export type FixturePull = { title: string; tier: string; valueUsd: number; image: string };
export type FixturePack = { slug: string; id: string; name: string; tier: string; category: string; priceUsd: number; pulls: FixturePull[] };

const S3 = "https://tcg-gacha-images.s3.amazonaws.com/uploads/";

export const FIXTURE_PACKS: FixturePack[] = [
  {
    slug: "onepiece-master",
    id: "6ac6c7c57ff7c6c62965a769",
    name: "One Piece Master Pack",
    tier: "master",
    category: "onepiece",
    priceUsd: 100,
    pulls: [
      { title: "Jewelry Bonney Manga Art OP12-118", tier: "Grail", valueUsd: 1100, image: `${S3}fd969825-8638-4201-944a-b1f2d561e13f.png` },
      { title: "Roronoa Zoro", tier: "Chase", valueUsd: 491.87, image: `${S3}29f5a02c-acba-41bc-8018-9a09c39f05bc.jpg` },
    ],
  },
  {
    slug: "pokemon-master",
    id: "6988fbbe8c8b9a609c4bf5eb",
    name: "Pokemon Master Pack",
    tier: "master",
    category: "pokemon",
    priceUsd: 100,
    pulls: [
      { title: "Espeon ex", tier: "Grail", valueUsd: 1071.1, image: `${S3}f75e3928-14eb-41b9-ad8f-ebabb3873cef.jpg` },
      { title: "Lugia", tier: "Chase", valueUsd: 875.8, image: `${S3}bb931d35-4b03-4f8e-940a-ea3a33999910.jpg` },
    ],
  },
  {
    slug: "pokemon-pro",
    id: "698e4bafc03946126c163331",
    name: "Pokemon Pro Pack",
    tier: "pro",
    category: "pokemon",
    priceUsd: 50,
    pulls: [
      { title: "Blastoise", tier: "Grail", valueUsd: 440.7, image: `${S3}8770559b-e943-44cc-bdc5-f8463b34c7f4.jpg` },
      { title: "Zekrom", tier: "Chase", valueUsd: 270.12, image: `${S3}d8d20265-eda4-40b3-afc6-9df69bd827fa.jpg` },
    ],
  },
];
