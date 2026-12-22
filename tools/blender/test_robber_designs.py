"""Check robber colourways and stable store IDs."""

import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import chroma as ch  # noqa: E402
import robber_designs as rd  # noqa: E402


class ChromaTest(unittest.TestCase):
    """The rules a colourway has to obey to be sellable as one.

    A chroma is an upgrade bought against a design somebody already owns, so
    the failure this invites is selling a colour indistinguishable from the one
    they have. These are the three rules stated in `robber_designs.CHROMAS`.
    """

    def test_colored_designs_have_base(self):
        """The chroma a design is bought wearing.

        Without it there is no answer to "what does this look like before you
        upgrade it", and `colors()` would have nothing to fall back on for a
        chroma id that no longer exists -- which is what an entitlement written
        against a since-renamed chroma becomes.
        """
        for name, have in rd.CHROMAS.items():
            with self.subTest(design=name):
                self.assertIn(rd.BASE_CHROMA, have, f"{name} has no base chroma")
                self.assertEqual(rd.chromas(name)[0], rd.BASE_CHROMA)

    def test_chromas_fill_slots(self):
        """No partial chromas.

        A chroma missing a slot inherits the base's colour there, which reads
        as a bug rather than as a design -- a green crystal with one blue shard
        left on it looks broken, not deliberate.
        """
        for name, have in rd.CHROMAS.items():
            for cid, colors in have.items():
                with self.subTest(design=name, chroma=cid):
                    self.assertEqual(set(colors), set(rd.SLOTS), f"{name}/{cid} is partial")

    def test_chromas_distinct(self):
        """Far enough apart to be worth owning both.

        Measured on the identity slot with the same ΔE2000 and the same
        threshold the seat palette gates player colours on
        (`cosmetics.ColorThreshold`), because it is the same question: can a
        person tell these two apart at a glance, on a board, without a label.
        """
        for name in rd.CHROMAS:
            ids = rd.chromas(name)
            for i, a in enumerate(ids):
                for b in ids[i + 1:]:
                    with self.subTest(design=name, pair=f"{a}/{b}"):
                        d = ch.distance(
                            rd.colors(name, a)[rd.IDENTITY_SLOT],
                            rd.colors(name, b)[rd.IDENTITY_SLOT],
                        )
                        self.assertGreater(
                            d, ch.CHROMA_THRESHOLD,
                            f"{name}: {a} and {b} are {d:.1f} apart, under {ch.CHROMA_THRESHOLD}",
                        )

    def test_ids_parseable(self):
        """`robber.<design>` for the design, plus `.<chroma>` for an upgrade.

        The id is written into entitlements the first time anyone buys one, so
        its shape is a compatibility surface: a base chroma must NOT add a
        segment, or every design's id changes the day it gets its second
        colourway.
        """
        self.assertEqual(rd.item_id("shard"), "robber.shard")
        self.assertEqual(rd.item_id("shard", rd.BASE_CHROMA), "robber.shard")
        self.assertEqual(rd.item_id("shard", "verdant"), "robber.shard.verdant")
        for name in rd.CHROMAS:
            for cid in rd.chromas(name):
                with self.subTest(design=name, chroma=cid):
                    self.assertRegex(rd.item_id(name, cid), r"^robber\.[a-z]+(\.[a-z]+)?$")

    def test_client_table_agrees(self):
        """`robbers.ts` carries its own copy of every chroma that is not a base."""
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../frontend/src/lib/robbers.ts")
        with open(path, encoding="utf-8") as f:
            text = f.read()
        for name in rd.CHROMAS:
            for cid in rd.chromas(name)[1:]:
                with self.subTest(design=name, chroma=cid):
                    entry = text.split(f'"{rd.item_id(name, cid)}": {{', 1)[1].split("\n  },", 1)[0]
                    got = {
                        slot: tuple(float(v) for v in rgb.split(","))
                        for slot, rgb in re.findall(r"(\w+): \[([^\]]+)\]", entry)
                    }
                    self.assertEqual(got, rd.colors(name, cid))

    def test_no_palette_is_monochrome(self):
        """Designs with no palette build in the shipped near-black."""
        cut = [n for n in rd.ORDER if n not in rd.CHROMAS]
        self.assertTrue(cut)
        for name in cut:
            with self.subTest(design=name):
                self.assertEqual(rd.colors(name), rd.MONOCHROME)
                self.assertEqual(rd.chromas(name), [rd.BASE_CHROMA])
