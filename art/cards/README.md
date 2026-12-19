# Card art

The game draws translated titles at runtime. Keep the bottom quarter of each
face clear and leave all lettering out of the artwork.

[Preview the illustrated set with English titles](../illumination/preview.webp)

## Editing the illustrated set

Use Krita for all artwork changes. Keep the original layers editable.
In wheat.kra the three ears, stems and tie are separate vector layers above
the hidden original painting. In gold.kra the Continuous ink layer repairs
the outline over the original facets.

Edit the contours on Rough ink and the fine
lines on Pencil. Flat colour holds the fills, and Paper holds the background.
The goods and deck stack have transparent backgrounds.
The preview uses the frontend title plate and is separate from the bake.

Open the layered Krita documents in [cards](../illumination/cards) or
[goods](../illumination/goods). Faces are 1000×1400. Goods are transparent squares, usually
512×512. If a drawing moves, check its export window in the bake script.
Save with Krita's merged image enabled. From the repository root
run `make bake-art` with Node and unzip available. Set `WEBP_RUN=` on the
make command line to use a local cwebp installation instead of Nix.
This rebuilds all masters, the transparent deck stack, the game faces and
both sizes of each good. The 128 px icon and 192 px card use the same saved
illustration. The alternate drawings under goods/small are retained for
reference and excluded from the bake.
Use `make bake-icons` for goods alone or `make card-faces` to encode existing
masters. For a new face, add its master and slot to `tools/cards/encode_faces.sh`
and set `untitled` to true on the slot in `frontend/public/assets/manifest.json`.

## Layout

| Path | What it is |
|---|---|
| `cards.json` | Card IDs, display names, decks, rules and scene descriptions. |
| `masters/<id>.webp` | The finished 1000x1400 untitled illustration. Tracked through Git LFS. |
| `tools/title.py` | Draws a title onto a render, as a proof that the bottom band can hold type. Its output is never an asset. Its constants are the spec the frontend title layer reproduces. |
| `tools/probe.py` | Luminance probe for a rendered PNG (whole frame, bottom band, or a rectangle). |
| `tools/fonts/` | Gelasio Bold (SIL OFL), the Latin title face `title.py` uses. |

`<id>` is always the card's `id` in `cards.json`. The paper tint identifies
the deck. Development uses warm parchment, Science sage, Trade wheat gold,
Politics muted slate, and Raiders terracotta. Keep the drawing layers of
`road_building` and `road_building_sci` identical. Only the Paper layer
differs between the two Krita files. Each has its own master and game slot.
