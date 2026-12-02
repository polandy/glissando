# In-house domain libraries

The rule is ADR-0064: each own implementation of a domain with an outside reference names why
it is in-house, what it is checked against, and its exit. One half page each.

## ONNX runner (`src/focus/onnx/`, ADR-0036)

- **Why in-house:** onnxruntime-web is a 14 MB WASM build for one 3.7 MB network that uses ten
  operators; ~600 lines of TypeScript run it.
- **Checked against:** onnxruntime's output on the whole YOLOX-nano network, compared while
  writing it (ADR-0036); the model file is pinned by sha256 (`yolox-nano-pin.test.ts`).
  Gap: the onnxruntime comparison is not re-run in CI.
- **Exit:** onnxruntime-web behind the `ObjectNetwork` seam; only the focus worker changes.

## Rust/WASM kernels (`src/focus/onnx/object-kernels.wasm`, ADR-0060)

- **Why in-house:** the JS interpreter needs 1.40 s per picture; own SIMD kernels are 7.7×
  faster at a fraction of onnxruntime-web's size.
- **Checked against:** the JS interpreter, which stays as the reference (`wasm-runner.test.ts`,
  `wasm-simd.test.ts`); the binary is pinned to its source hash (`object-kernels-pin.test.ts`).
- **Exit:** onnxruntime-web behind the same seam (55 ms measured).

## libav wrapper (`src/import/libav/`, ADR-0020)

- **Why in-house:** no prebuilt libav.js variant decodes ALAC, WMA, AC-3 and AMR; ffmpeg.wasm
  is GPL and 31 MB. An own LGPL build holds only the codecs needed.
- **Checked against:** libav's own decoders; the build is pinned by sha256
  (`libav-pin.test.ts`) and a browser test converts a real file to FLAC
  (`libav-flac.browser.test.ts`). The wrapper is thin, so the reference is the library itself.
- **Exit:** a prebuilt `@libav.js/variant-*` if one gains the codecs; the build script goes.

## Beat detection (`src/beats/`, ADR-0021)

- **Why in-house:** essentia.js is AGPL and 10 MB; the algorithm (spectral flux, tempo by
  autocorrelation, Ellis 2007 dynamic programming) is ~200 lines.
- **Checked against:** a labelled set generated in the test (`reference-set.test.ts`): tracks
  of known tempo and beat times, scored by the MIREX convention (±70 ms, F-measure, tempo
  within 4%). Gap: no real recordings, as none may be committed.
- **Exit:** essentia.js or aubio's WASM build behind `detectBeats`; the result type stays.

## BS.1770 loudness (`src/loudness/`, ADR-0040)

- **Why in-house:** the filter and the gate are ~100 lines; a decode-time dependency would
  not give the 100 ms block energies the trim needs.
- **Checked against:** the ITU-R BS.1770-4 reference tones and gating cases after EBU
  Tech 3341, ±0.1 LU (`measure-loudness.test.ts`, `ebu-reference.test.ts`). Gap: the 48 kHz
  filter coefficients are not checked at other rates against a second implementation.
- **Exit:** `ebur128` (libebur128 compiled to WASM) behind `measureLoudness`.

## Culling (`src/culling/`, ADR-0024)

- **Why in-house:** Laplacian variance and a 64-bit difference hash are a few dozen lines;
  no library offers "set aside a blurry or near-duplicate picture" with our thresholds.
- **Checked against:** no outside reference exists; the thresholds are a product choice.
  Pictures generated in the tests (blur by known kernels, small edits) fix the behaviour
  (`sharpness.test.ts`, `difference-hash.test.ts`, `cull.test.ts`).
- **Exit:** a perceptual-hash library (pHash) and OpenCV.js's variance of Laplacian; the
  `PictureChecker` seam stays.

## Stored ZIP (`src/glissando-file/stored-zip.ts`, `zip-reader.ts`, ADR-0004, ADR-0038)

- **Why in-house:** fflate and zip.js hold the file in memory or are large; the writer takes
  `Blob` parts, the reader slices.
- **Checked against:** the ZIP format (APPNOTE) through files other tools packed: Info-ZIP,
  Python `zipfile`, macOS and Windows repacks (`testing/repacked/`,
  `check-repacked-glissando-file.test.ts`), and a bitwise CRC-32 reference (`crc32.test.ts`).
- **Exit:** zip.js behind the reader and writer, at a size and memory cost (ADR-0004).
