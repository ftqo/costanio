import * as React from "react";
import { Board3D } from "@/components/board/Board3D";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useReplay } from "@/lib/replay/useReplay";
import { ATTRACT, ATTRACT_SPEED } from "@/lib/replay/attract";
import type { HomeChrome } from "@/components/home/layout";

const noop = () => {};

/**
 * How long the board takes to fade in once it can be drawn, and how long the
 * page waits for that before showing whatever there is. The timeout covers
 * failure (no WebGL, a model 404): the cover must not sit there forever.
 */
const FADE_TIMEOUT_MS = 8000;

export default function HomeScene({ chrome }: { chrome: HomeChrome }) {
  // Ambient: autoplay, loop, no controls, at half replay speed (see
  // ATTRACT_SPEED), using the replay page's transport. Only `view` is read, and
  // frames are whole boards rather than deltas, so a trimmed recording is safe.
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const { frame, dispatch } = useReplay(ATTRACT, {
    autoplay: !reduced,
    loop: true,
    speed: ATTRACT_SPEED,
  });
  // Autoplay only initializes the transport. React to live OS changes too.
  React.useEffect(() => {
    dispatch({ t: reduced ? "pause" : "play" });
  }, [reduced, dispatch]);

  /**
   * One colour until the board has drawn, then a cross-fade to it.
   *
   * An opaque cover over the canvas rather than anything inside the scene:
   * animating the scene's fog flickered (the renderer's own frame scheduling,
   * colour pipeline, and a first frame landing before the reveal was armed).
   *
   * The cover matches the ocean gradient while the scene bundle is loading.
   */
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    const t = window.setTimeout(() => setShown(true), FADE_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="relative w-full h-full">
      <Board3D
        view={frame.view}
        mode="none"
        onVertex={noop}
        onEdge={noop}
        onHex={noop}
        onInspect={noop}
        className="w-full h-full"
        // Fired after a frame has actually rendered, not when models load:
        // three compiles shaders and uploads geometry on the first draw, so
        // that is the stall worth waiting out.
        onReady={() => setShown(true)}
        hudChrome={chrome}
      />
      <div
        aria-hidden
        // `visibility` follows on a delay so the faded cover is gone and can't
        // take pointer events meant for the board.
        className="absolute inset-0 pointer-events-none motion-reduce:transition-none"
        data-preview-cover={shown ? "ready" : "pending"}
      />
    </div>
  );
}
