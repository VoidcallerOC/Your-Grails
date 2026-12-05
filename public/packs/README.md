# Pack artwork — locked

Canonical files (do not redesign, regenerate, recolor, crop, or replace):

| File | Game · Tier |
| --- | --- |
| `pro-chase-front.png` (+ `.webp` encode) | Pokémon · Pro · The Chase — transparent bag, purple/indigo |
| `master-vault-front.png` (+ `.webp` encode) | Pokémon · Master · The Vault — transparent bag, obsidian/gold |
| `grand-line-front.png` (+ `.webp` encode) | One Piece · Master · The Grand Line — transparent bag, navy/antique gold, compass and nautical map |

Source: locked transparent PNGs. WebP is a high-quality encode of the same pixels for serving (alpha lossless). Aspect **2:3**.
Art is drawn `object-fit: contain` so the bag silhouette and crimps stay intact.

Artwork is chosen by game, then tier (`src/lib/packs.ts`). A game with its own artwork never falls back to another game's
wrapper. The 3D pouch (`src/lib/pack-gl.js`) builds its shape from each PNG's alpha, so a new wrapper needs no model.

`grand-line-front.png` was cut from the approved design `Nautical One Piece Master Pack Design.png` (1024×1536) onto a
clean alpha: every pack pixel fully opaque, backdrop fully clear, anti-aliased edge.

Optional foil/normal maps are unused until supplied.
