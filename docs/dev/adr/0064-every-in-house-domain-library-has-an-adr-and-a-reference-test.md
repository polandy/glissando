# ADR-0064: Every in-house domain library needs an ADR and a reference test

**Status:** accepted

## Context

Glissando carries its own code where a dependency would be too big, too restrictively licensed
or too ill-fitting: the ONNX runner, the Rust/WASM kernels, the libav build, beat detection,
BS.1770 loudness, culling and the stored ZIP. Own code in a domain with a published reference
can be wrong in ways its own tests cannot see: a test written by the author checks the
author's reading. The review (A5) asked how that risk is held; the owner decided (E8) that it
gets a rule.

## Decision

An in-house implementation of a domain that has an outside reference (a standard, a reference
implementation, a labelled data set) needs, before it ships:

1. **An ADR** that weighs the existing libraries and says why the own code wins.
2. **A reference test** that checks it against something the author did not write: a
   standard's test signals, a reference implementation's output, a labelled set. Inputs are
   generated or committed in the repo; no download at test time. The test states the
   tolerance and where it comes from.
3. **A stated exit**: the dependency that would replace the code, and what swapping it touches.

The short form of 2 and 3 for each existing library is in
`docs/dev/in-house-domains.md`; a new in-house domain adds its half page there in the same PR.
Where no outside reference exists (culling thresholds are our own taste), the half page says so
and names the nearest proxy instead.

## Consequences

- Two gaps are closed now: loudness against gating cases after EBU Tech 3341
  (`src/loudness/ebu-reference.test.ts`) and beats against a labelled set
  (`src/beats/reference-set.test.ts`).
- The other four keep their existing checks; `in-house-domains.md` names them and the gaps
  that remain.
- A reference test that fails is fixed in the code, never by widening its tolerance.
