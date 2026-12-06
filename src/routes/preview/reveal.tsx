import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { RevealReplay } from "@/components/experience";
import { PackStage } from "@/components/pack-art";
import { glow } from "@/lib/packs";
import { FIXTURE_PACKS } from "@/lib/reveal-fixtures";
import type { Pull } from "@/lib/types";

/**
 * PREVIEW-ONLY test reveal. Each pack's floating 3D pack and the same RevealReplay the pack pages use, fed a fixed fixture
 * pull, so the rip can be judged for every pack, including packs with no pull history yet. Nothing is fetched, bought,
 * drawn or recorded. Built only where __PREVIEW_TOOLS__ is on (local and Vercel preview builds); production answers 404.
 */
type Search = { pack: string };

// Fixed clock and reveal time: the page renders identically on every load.
const NOW = Date.parse("2026-12-05T12:00:00.000Z");

export const Route = createFileRoute("/preview/reveal")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    pack: FIXTURE_PACKS.some((p) => p.slug === s.pack) ? String(s.pack) : FIXTURE_PACKS[0].slug,
  }),
  beforeLoad: () => {
    if (!__PREVIEW_TOOLS__) throw notFound();
  },
  head: () => ({ meta: [{ title: "Test reveal (preview only) · YourGrails" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: TestReveal,
});

function TestReveal() {
  const { pack: slug } = Route.useSearch();
  const p = FIXTURE_PACKS.find((x) => x.slug === slug) ?? FIXTURE_PACKS[0];
  const f = p.pulls[0];
  const pull: Pull = {
    id: `fixture-${p.slug}`,
    title: f.title,
    valueUsd: f.valueUsd,
    image: f.image,
    packId: p.id,
    packName: p.name,
    packTier: p.tier,
    pullTier: f.tier,
    revealedAt: new Date(NOW).toISOString(),
  };
  const rgb = glow(p.tier, p.category);
  return (
    <>
      <div className="wrap pt-6">
        <p className="panel border-warn/40 p-3 text-sm text-warn">
          Preview build only. A fixed test reveal with fixture data: nothing is bought, drawn or recorded, and this page does not
          exist in production.
        </p>
        <nav aria-label="Test packs" className="mt-4 flex flex-wrap gap-2">
          {FIXTURE_PACKS.map((x) => (
            <Link
              key={x.slug}
              to="/preview/reveal"
              search={{ pack: x.slug }}
              className={`btn-quiet ${x.slug === p.slug ? "text-gold" : ""}`}
              aria-current={x.slug === p.slug ? "page" : undefined}
            >
              {x.name}
            </Link>
          ))}
        </nav>
      </div>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(600px 460px at 50% 45%, rgba(${rgb},0.16), transparent 70%)` }} aria-hidden="true" />
        <div className="wrap relative pb-10 pt-8">
          <p className="eyebrow first-letter:uppercase" style={{ color: `rgb(${rgb})` }}>{p.tier} tier · {p.category}</p>
          <h1 className="shout mt-2 text-5xl sm:text-6xl">{p.name}</h1>
          <p className="mt-3 max-w-xl text-paper-dim">The floating pack, exactly as on the pack page.</p>
          <div className="mx-auto mt-6 w-full max-w-[300px] sm:max-w-[380px]">
            <PackStage key={p.slug} tier={p.tier} category={p.category} name={p.name} />
          </div>
        </div>
      </section>
      <section className="wrap mt-10">
        <RevealReplay
          key={p.slug}
          pull={pull}
          tier={p.tier}
          category={p.category}
          now={NOW}
          eyebrow="Test reveal · fixture pull"
          note="A fixed test pull for this preview. Not a real pull, not a new draw. Tap Replay as often as you like."
        />
      </section>
    </>
  );
}
