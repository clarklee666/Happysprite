# Sprite Tool Working Notes

## Scope

This workspace only modifies `sprite Tool/`.
Ignore `GBG_SpriteSheet_Lab` and any `__MACOSX` files.

## Current Product Direction

The tool is a browser-local sprite sheet builder focused on:

- video to extracted frames
- GIF to extracted frames
- background color picking and transparency removal
- final sprite sheet PNG export

The tool should no longer require exporting per-frame PNG files before generating the final sprite sheet.

## Active Requirements

1. Keep the page fullscreen with safe horizontal margins.
2. Reduce preview footprint so the interface is denser on desktop screens.
3. Show uploaded media info near the top of the page.
4. Support both video and animated GIF input.
5. Improve frame extraction robustness and report optimization recommendations.
6. Generate sprite sheets with a maximum of 6 columns; overflow should wrap into new rows.
7. Add per-frame output target size controls:
   - user may fill target width or target height
   - filling one dimension scales each frame proportionally
   - the final sprite sheet cell size follows the resolved scaled frame size
8. Preserve existing options:
   - tolerance
   - shrink
   - trim
   - bottom alignment
   - mirror before export

## Implementation Notes

- Prefer native browser APIs first.
- For animated GIF decoding, prefer `ImageDecoder` when available.
- If a browser lacks required GIF decoding capability, fail with a clear status message instead of silently importing only the first frame.
- Keep the tool static-file friendly; avoid adding build steps.

