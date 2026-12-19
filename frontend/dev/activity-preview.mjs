// Generate a Discord Activity Shelf clip from one real four-bot game.
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const frontend = fileURLToPath(new URL("../", import.meta.url));
const repo = path.dirname(path.resolve(frontend));
const out = path.resolve(process.argv[2] ?? path.join(repo, "art/brand/preview.mp4"));
const work = await mkdtemp(path.join(tmpdir(), "costan-video-"));
const fps = 20;
const count = 10 * fps;
const budget = 500_000;

function encode() {
  // Keep a margin for the MP4 container. Retry at a lower rate if x264 overshoots.
  for (const rate of [370, 330, 280]) {
    const args = [
      "-v",
      "error",
      "-y",
      "-framerate",
      String(fps),
      "-i",
      "%d.png",
      "-vf",
      "scale=640:360:flags=lanczos",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-pix_fmt",
      "yuv420p",
      "-b:v",
      rate + "k",
    ];
    const run = (...extra) =>
      execFileSync("ffmpeg", [...args, ...extra], { cwd: work, stdio: "inherit" });
    run("-pass", "1", "-f", "null", "-");
    run("-pass", "2", "-movflags", "+faststart", "clip.mp4");
    const info = JSON.parse(
      execFileSync(
        "ffprobe",
        ["-v", "error", "-show_streams", "-show_format", "-of", "json", "clip.mp4"],
        { cwd: work, encoding: "utf8" },
      ),
    );
    const video = info.streams[0];
    if (
      info.streams.length !== 1 ||
      video.codec_name !== "h264" ||
      video.width !== 640 ||
      video.height !== 360 ||
      Number(video.nb_frames) !== count ||
      Number(info.format.duration) !== 10
    )
      throw Error("Unexpected preview format or duration");
    if (Number(info.format.size) <= budget) return Number(info.format.size);
  }
  throw Error("Video exceeds 500,000 bytes");
}

async function capture(frames) {
  process.chdir(frontend);
  const server = await createServer({
    root: frontend,
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, open: false },
    logLevel: "error",
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({
      channel:
        process.env.PREVIEW_BROWSER || (process.platform === "darwin" ? "chrome" : undefined),
      args: ["--enable-unsafe-swiftshader"],
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on("pageerror", (e) => console.error(e));
    await page.route("**/preview-frames.json", (route) => route.fulfill({ json: frames }));
    const start = Date.now();
    await page.clock.install({ time: new Date(start) });
    await page.goto(server.resolvedUrls.local[0] + "dev/activity-preview.html");
    await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 60000 });
    await page.clock.pauseAt(new Date(start + 90000));
    for (let i = 0; i < count; i++) {
      const index = Math.floor((i * frames.length) / count);
      if (i === 0 || index !== Math.floor(((i - 1) * frames.length) / count))
        await page.evaluate((index) => window.show(index), index);
      await page.clock.runFor(1000 / fps);
      await page.screenshot({ path: path.join(work, i + ".png") });
      if (i % 40 === 0) console.log("Captured", i, "of", count);
    }
  } finally {
    await browser?.close();
    await server.close();
  }
}

try {
  const replay = path.join(work, "game.json");
  execFileSync(
    "go",
    [
      "run",
      "./cmd/costan-replay",
      "-players",
      "4",
      "-seed",
      "7",
      "-lookahead",
      "1",
      "-width",
      "10",
      "-bot-delay",
      "8ms",
      "-out",
      replay,
    ],
    { cwd: repo, stdio: "inherit" },
  );
  const { frames } = JSON.parse(await readFile(replay, "utf8"));
  const moves = frames.filter((f) =>
    [
      "settlement_placed",
      "road_placed",
      "settlement_built",
      "city_built",
      "road_built",
      "robber_moved",
    ].includes(f.type),
  );
  if (moves.length < 2) throw Error("Game has too few board moves");
  // Up to four visible actions per second, ending on the last placement.
  await capture(moves.slice(-40));
  const size = encode();
  await mkdir(path.dirname(out), { recursive: true });
  await copyFile(path.join(work, "clip.mp4"), out);
  console.log(out, size, "bytes, 640x360, 10s");
} finally {
  await rm(work, { recursive: true, force: true });
}
