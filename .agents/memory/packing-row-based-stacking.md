---
name: Row-based packing stacking visibility
description: Why combining items into fewer footprint slots can look like "nothing changed" in a row-based 2D packer, and how to make the effect visible.
---

In a simple row-based 2D bin-packer (place items left-to-right, wrap to a new row when width is exceeded), reducing the *number of items* by combining several into one shared footprint slot does not necessarily reduce the *number of rows*. If `ceil(itemCount / itemsPerRow)` is the same before and after combining, `totalLength` (rows × row height) stays identical — the feature is working, but visually nothing appears to change.

**Why:** Users judge "did this optimization work?" by looking at overall load height/length in the preview, not by counting boxes or spotting a border style. When the total also happens to overflow the container, an `opacity/grayscale` overflow-warning style can further mask any subtle box-level visual difference (dashed border, split colors) between combined and non-combined states.

**How to apply:** When adding a "combine N sub-items into one slot" feature on top of row-based packing:
- Don't rely solely on a border/color distinction on the box itself to prove the feature works — it's easy to miss, especially under an overflow/dimmed style.
- Add an explicit text/summary readout (e.g. "X partial units combined into Y slots") near the preview so the effect is confirmed independent of visual box inspection.
- If reproducing a user's "nothing changed" bug report, first replicate their exact numbers through the real module (not a hand-reimplementation) to check the combine logic itself, then separately check whether the packer's row math produces the same row count before/after — that's often the actual explanation, not a logic bug.
