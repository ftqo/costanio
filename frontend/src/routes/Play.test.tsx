import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { RankedQueueProvider } from "@/components/RankedQueueProvider";
import { Play } from "./Play";

const h = vi.hoisted(() => ({
  leave: vi.fn(),
  create: vi.fn(),
  error: vi.fn(),
  open: false,
  me: { id: 1, guest: false },
  queued: true,
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ me: h.me }) }));
vi.mock("@/components/AbandonGuard", () => ({ useAbandonGuard: () => async () => true }));
vi.mock("@/components/SiteHeader", () => ({ SiteHeader: () => null, avatarColor: () => "red" }));
vi.mock("@/components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ error: h.error }) }));
vi.mock("@/lib/ws", () => ({
  gameSocket: { consumeMatch: () => null },
  useGameSocket: () => null,
}));
vi.mock("@/lib/api", () => ({
  api: {
    rankedStatus: async () => ({ queued: h.queued, queue: "base", pool: 2 }),
    rankedLeave: h.leave,
    createGame: h.create,
  },
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({ open: h.open }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({}),
  useQuery: () => ({
    data: {
      games: [
        null,
        [
          { user_id: 5, avatar: "/other.png" },
          { user_id: 2, avatar: "/host.png" },
        ],
      ].map((seats, id) => ({
        game: { id, created_by: 2, config: { players: 4 } },
        seats,
        host_name: "Alice",
      })),
    },
  }),
}));

let host: HTMLDivElement;
let root: Root;
async function render() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <RankedQueueProvider>
        <Play />
      </RankedQueueProvider>,
    ),
  );
}
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  h.me = { id: 1, guest: false };
  h.queued = true;
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
test.each([true, false])(
  "spectating and non-first hosts render with open filter %s",
  async (open) => {
    h.open = open;
    await render();
    expect(host.textContent).toContain("0 / 4");
    expect(host.textContent).toContain("2 / 4");
    expect(host.querySelector('img[alt="Alice"]')?.getAttribute("src")).toBe("/host.png");
    expect(host.querySelector('img[src="/other.png"]')).toBeNull();
  },
);
test("a failed ranked leave keeps cancellation available for retry", async () => {
  h.leave.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(undefined);
  await render();
  const cancel = () =>
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent === "Cancel");
  await act(async () => cancel()!.click());
  expect(host.querySelector("[role=alert]")?.textContent).toContain("Try again");
  await act(async () => cancel()!.click());
  expect(cancel()).toBeUndefined();
  expect(h.leave).toHaveBeenCalledTimes(2);
});
test("a failed cancel does not carry over to the next search", async () => {
  vi.useFakeTimers();
  h.leave.mockRejectedValueOnce(new Error());
  await render();
  const cancel = () =>
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent === "Cancel");
  await act(async () => cancel()!.click());
  expect(host.querySelector("[role=alert]")).not.toBeNull();
  // The server drops the search, then another sign-in restores a live one.
  h.queued = false;
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(cancel()).toBeUndefined();
  h.queued = true;
  h.me = { id: 2, guest: false };
  await act(async () =>
    root.render(
      <RankedQueueProvider>
        <Play />
      </RankedQueueProvider>,
    ),
  );
  expect(cancel()).toBeDefined();
  expect(host.querySelector("[role=alert]")).toBeNull();
});
test("table creation failure is surfaced and releases the button", async () => {
  h.create.mockRejectedValueOnce(new Error());
  await render();
  const button = host.querySelector<HTMLButtonElement>('[aria-label="New table"]')!;
  await act(async () => button.click());
  expect(h.error).toHaveBeenCalledWith("Could not start a game");
  expect(button.disabled).toBe(false);
});
