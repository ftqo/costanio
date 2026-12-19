import * as React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, UsersThree } from "@/lib/icons";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api, ApiErr } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAbandonGuard } from "@/components/AbandonGuard";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { supportsWebGL } from "@/lib/board3d/webgl";
import {
  HOME_COLUMNS_QUERY,
  HOME_SHORT_QUERY,
  homeChrome,
  homeTier,
  type HomeTier,
} from "@/components/home/layout";
import { Trans, useLingui } from "@lingui/react/macro";

const HomeScene = React.lazy(() => import("@/components/home/HomeScene"));

interface HeroProps {
  tier: HomeTier;
  /** Measured by the page, so the board can be framed clear of what was drawn. */
  ref: React.Ref<HTMLElement>;
  registered: boolean;
  code: string;
  setCode: (v: string) => void;
  joining: boolean;
  onJoin: (e: React.FormEvent) => void;
}

function Hero({ tier, ref, registered, code, setCode, joining, onJoin }: HeroProps) {
  const { t } = useLingui();
  const headline = t`Trade and settle the land of Costanio`;
  const name = "Costanio";
  const start = headline.indexOf(name);
  return (
    <section ref={ref} data-island-copy="">
      <h1>
        {start < 0 ? (
          headline
        ) : (
          <>
            {headline.slice(0, start)}
            <em>{name}</em>
            {headline.slice(start + name.length)}
          </>
        )}
      </h1>
      <div data-island-summary="">
        <UsersThree weight="duotone" size={21} aria-hidden />
        <strong>
          <Trans>2–10 players</Trans>
        </strong>
      </div>
      <div data-island-actions="">
        <Button asChild size={tier === "short" ? "md" : "lg"}>
          <Link to="/play">
            <Trans context="go to the table browser">Play</Trans>
            <ArrowRight weight="bold" aria-hidden />
          </Link>
        </Button>
        {registered && (
          <Button asChild variant="secondary">
            <Link to="/lobby">
              <Trans>New table</Trans>
            </Link>
          </Button>
        )}
      </div>
      <form onSubmit={onJoin} data-invite-code="">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t`Join a private table`}
          aria-label={t`Join a private table`}
          name="table-invite"
          type="text"
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
        />
        <Button type="submit" variant="secondary" disabled={joining || !code.trim()}>
          {joining ? "…" : <Trans context="take a seat at a table">Join</Trans>}
        </Button>
      </form>
    </section>
  );
}

/**
 * Which band of the frame a measured box occupies, named for the inset it
 * feeds. A copy column on the left occupies the left band and is measured by
 * its right edge; the footer occupies the bottom band and is measured by its
 * top.
 */
type Band = "left" | "top" | "bottom";

/**
 * How much of the viewport a box covers, as a fraction, along one axis.
 *
 * Measured, not assumed: the copy (whose headline wraps differently per
 * language) and the site footer (one row on desktop, stacked on a phone,
 * absent in the Discord Activity) have no fixed size, and the camera must
 * frame the island clear of what was actually drawn.
 *
 * The element arrives as state rather than a ref, so a remount re-measures.
 */
function useBandFrac(el: HTMLElement | null, band: Band, seed: number): number {
  // Seeded with a tuned value so the first frame is close; the effect corrects
  // it before paint, and environments with no layout keep the seed.
  const [frac, setFrac] = React.useState(seed);
  React.useLayoutEffect(() => {
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      // An unlaid-out element measures zero on every side; keep the seed until
      // there is a real box (jsdom never gets one). A box with width and no
      // height is measured: it is the footer wrapper in the Discord Activity,
      // where SiteFooter draws nothing and the board gets the whole frame.
      if (r.width === 0 && r.height === 0) return;
      // The scene fills the landing container, which can be taller than
      // the viewport on a short phone. Measure in that same coordinate space.
      const frame = el.closest("[data-island-home]")?.getBoundingClientRect();
      const h = frame?.height || window.innerHeight;
      const top = frame?.top ?? 0;
      setFrac(
        band === "left"
          ? r.right / window.innerWidth
          : band === "top"
            ? (r.bottom - top) / h
            : (h + top - r.top) / h,
      );
    };
    measure();
    // These resize without the window: a longer headline wraps, and the
    // footer's links wrap with the language.
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    const frame = el.closest("[data-island-home]");
    if (frame) ro?.observe(frame);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [el, band]);
  return frac;
}

export function Landing() {
  const { me, ensureSession } = useAuth();
  const navigate = useNavigate();
  const guard = useAbandonGuard();
  const toast = useToast();
  const { t } = useLingui();
  const [code, setCode] = React.useState("");
  const showBoard = supportsWebGL();
  // Start the base model requests together while the lazy hero mounts.
  React.useEffect(() => {
    if (!showBoard) return;
    void import("@/lib/board3d/loader")
      .then((loader) => loader.preloadBoardModels("base"))
      .catch(() => {});
  }, [showBoard]);
  const [joining, setJoining] = React.useState(false);

  const tier = homeTier(useMediaQuery(HOME_COLUMNS_QUERY), useMediaQuery(HOME_SHORT_QUERY));
  const [heroEl, setHeroEl] = React.useState<HTMLElement | null>(null);
  const [footEl, setFootEl] = React.useState<HTMLElement | null>(null);
  const [headEl, setHeadEl] = React.useState<HTMLElement | null>(null);
  // In columns the copy holds the left band and the board is framed to its
  // right; in stacked it holds the top band and the board sits under it. The
  // footer holds the bottom band in both.
  const copyFrac = useBandFrac(
    heroEl,
    tier === "stacked" ? "top" : "left",
    tier === "stacked" ? 0.4 : 0.34,
  );
  const footFrac = useBandFrac(footEl, "bottom", 0.12);
  // The header's controls sit over the top right of the frame, which is where
  // the columns arrangement puts the island. See `homeChrome`.
  const headFrac = useBandFrac(headEl, "top", 0.06);

  // Creating and joining public tables is registered-Discord-only. The private
  // code box stays open to everyone (guests join friends via a link).
  const registered = !!me && !me.guest;

  async function joinByCode(e: React.FormEvent) {
    e.preventDefault();
    const raw = code.trim();
    if (!raw) return;
    await ensureSession();
    setJoining(true);
    try {
      // Accept either a bare code or a pasted invite link (…/g/<code>).
      const c = raw.split("/").pop()!.trim();
      const sum = await api.invite(c);
      if (!(await guard(sum.game.id))) {
        setJoining(false);
        return;
      }
      try {
        await api.join(sum.game.id, c);
      } catch {
        /* already seated is fine */
      }
      void navigate({ to: "/lobby", search: { g: sum.game.id } });
    } catch (err) {
      toast.error(
        err instanceof ApiErr && err.status === 404
          ? t`No table with that code.`
          : t`Could not join that table.`,
      );
      setJoining(false);
    }
  }

  const hero = (
    <Hero
      tier={tier}
      ref={setHeroEl}
      registered={registered}
      code={code}
      setCode={setCode}
      joining={joining}
      onJoin={(e) => {
        void joinByCode(e);
      }}
    />
  );

  return (
    <div data-island-home="" data-show-board={showBoard || undefined} data-layout={tier}>
      {showBoard && (
        <div data-island-scene="">
          <React.Suspense fallback={null}>
            <HomeScene chrome={homeChrome(tier, copyFrac, footFrac, headFrac)} />
          </React.Suspense>
        </div>
      )}
      <div ref={setHeadEl} data-island-header="" className="w-full max-w-310 mx-auto">
        <SiteHeader compact />
      </div>
      <main>{hero}</main>
      <div ref={setFootEl} data-island-footer="">
        <SiteFooter rule={false} />
      </div>
    </div>
  );
}
