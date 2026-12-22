import { afterEach, expect, test, vi } from "vitest";
import { copyTextFrom } from "./clipboard";

class Item {
  constructor(public parts: Record<string, Promise<Blob>>) {}
}

afterEach(() => vi.unstubAllGlobals());

test("the write starts before the text exists, inside the tap", async () => {
  const write = vi.fn(async (items: Item[]) => void (await items[0].parts["text/plain"]));
  vi.stubGlobal("ClipboardItem", Item);
  vi.stubGlobal("navigator", { clipboard: { write } });
  let give!: (s: string) => void;
  const done = copyTextFrom(() => new Promise((r) => (give = r)));
  expect(write).toHaveBeenCalledTimes(1); // synchronously, with the code still pending
  give("MAP");
  await done;
  const blob = await write.mock.calls[0][0][0].parts["text/plain"];
  expect(blob.size).toBe(3);
});

test("a failure to produce the text is the error reported", async () => {
  vi.stubGlobal("ClipboardItem", Item);
  vi.stubGlobal("navigator", {
    clipboard: {
      write: (items: Item[]) =>
        items[0].parts["text/plain"].then(
          () => undefined,
          () => Promise.reject(new Error("NotAllowedError")),
        ),
    },
  });
  await expect(copyTextFrom(() => Promise.reject(new Error("encode failed")))).rejects.toThrow(
    "encode failed",
  );
});

test("without ClipboardItem it falls back to writeText", async () => {
  const writeText = vi.fn(async () => undefined);
  vi.stubGlobal("ClipboardItem", undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  await copyTextFrom(async () => "MAP");
  expect(writeText).toHaveBeenCalledWith("MAP");
});
