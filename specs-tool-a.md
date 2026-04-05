# Tool A Upgrade Spec

## Goals

- Make the tool practical for larger animation sets.
- Reduce unnecessary user steps.
- Add animated GIF as a first-class input source.
- Keep output predictable for game-engine sprite sheet workflows.

## Input

### Video

- User uploads a video file.
- Tool extracts a requested number of frames.
- Extraction should use more tolerant seeking and rendering waits than the current implementation.

### GIF

- User uploads an animated GIF.
- Tool extracts all animation frames when browser APIs support it.
- Output from GIF import should enter the same frame-processing pipeline as video extraction.

## Media Info

Display uploaded media info near the top:

- file name
- media type
- dimensions
- duration for video/GIF if available
- extracted frame count after extraction

## Processing

- User picks a background color from preview.
- Tool removes matching pixels based on tolerance.
- Optional trim removes transparent bounds.
- Optional bottom alignment affects final placement in each cell.
- Optional mirror flips each final frame horizontally before drawing into the sprite sheet.

## Output Layout

- Sprite sheet may use at most 6 columns.
- Row count is `ceil(frameCount / 6)`.
- Frames are placed left to right, then top to bottom.

## Output Cell Size

User may provide:

- target long-edge size

Rules:

- Scale each frame proportionally based on its longer side.
- If no long-edge size is given, use source dimensions.
- Cell size should be large enough to contain all scaled frames in the export set.
- Alignment occurs inside each cell after scaling.

## Real Integration Note

- Replace the current width/height pair with a single long-edge input during real-page integration.
- Keep layout generation automatic by default, with optional manual column override if needed later.
- This long-edge change is intentionally deferred until real-page integration and should not change the current static mock editor first.

## UI Density

- Shrink preview cards and detail canvases.
- Keep the page readable on laptop screens.
- Preserve responsive behavior for narrower screens.

## Extraction Reliability Suggestions

Potential current failure causes:

- some videos do not fire `seeked` predictably for rapid sequential seeks
- frame paint may not be ready immediately after seek
- codecs or variable frame rate can produce empty captures
- browser decode readiness can lag behind metadata readiness

Implementation direction:

- add timeout-guarded seek helpers
- wait for either `requestVideoFrameCallback`, `seeked`, or a small fallback delay
- retry a failed capture once or twice before aborting
- surface a more specific failure message
