# Protein Folding Explorer — design critique

Method: dual-agent (A: `/root/design_review` · B: `/root/browser_evidence`).

Reviewed the live `/chem/protein-folding` widget at 1366×768 and 390×844, together with its source in `app/src/widgets/chem/protein-folding/`. Mode: **Operate**, with an educational purpose. Severity: P1 blocks an important task; P2 substantially weakens usability or comprehension; P3 is a smaller improvement. No P0 issue was established.

## Overall assessment

This feels purpose-built for exploring a protein model. The chain, solvent controls, exposure measurement, intervention markers, and shape comparisons form a coherent scientific workbench. The institutional typography, restrained panels, and red primary action support that identity; a visual redesign is unnecessary.

The biggest opportunity is to make **Teaching** teach. A student can identify Play immediately, but must invent the experimental question, decide when to stop, discover how to save a baseline, and interpret two energy quantities. The interface supplies activity before it supplies a learning path.

Fix the clipped mobile Settings panel first. Then build a short guided solvent comparison around the tools that already exist.

## What works

- **The scientific object leads.** The chain dominates the desktop layout, and its solvent, residue key, and exposure values sit nearby. Keep this hierarchy.
- **Comparisons are thoughtfully scaled.** Baseline and Current shapes share a scale, helping students compare shapes without independent resizing disguising their differences.
- **Important interaction alternatives exist.** Inspection and movement have a residue selector and named directional buttons; sequence reordering has explicit movement actions. The ordinary phone layout fits 390px, and primary phone playback controls have 44px minimum heights.

## Priority feedback

### F1 · P1 — Mobile Settings opens mostly outside the viewport

**Where:** `styles.css`, `.pf-run-settings` (around lines 97–109).

**Observed:** At 390×844, opening Settings after scrolling its trigger into view produces a 320px panel whose left edge is approximately **−208px**. Only about 112px remains visible. Labels and controls disappear beyond the left edge, obstructing sequence editing and other settings. The desktop panel fits correctly.

**Cause:** `right: anchor(right, 1rem)` aligns the panel to the right edge of a trigger near the phone’s left margin. `position-try-fallbacks: flip-block` only addresses vertical placement.

**Fix:** Give the narrow layout a viewport-clamped or centered panel position, and provide an inline fallback. Verify opening it both before and after scrolling, with every control and Done fully reachable.

Suggested command: `$impeccable adapt`.

### F2 · P2 — Teaching mode has no specific experiment to follow

**Where:** `index.tsx`, mode selection and title; `styles.css`, the desktop rule hiding `.pf-intro`.

**Observed:** Desktop starts with a title and a full toolbar. Even the introductory sentence is hidden. Teaching and Sandbox look like distinct experiences, but the mode logic mainly changes or resets the preset rather than revealing a learning sequence.

**Impact:** Students can operate the simulation without knowing what observation would answer a question. Motion and precise numbers do not by themselves explain the lesson.

**Fix:** Put a concise investigation beside the viewer: “Run in water → save a baseline → change the solvent → compare nonpolar exposure.” Highlight the next action and finish with a reflection prompt asking students to describe the observed difference. Explain whether the investigation changes solvent within one run or compares fresh trials. Keep free exploration available in Sandbox.

Suggested commands: `$impeccable onboard`, `$impeccable clarify`.

### F3 · P2 — Residue codes are present but too small to read at the overview scale

**Where:** `ChainViewer.tsx`, bead radius and `showBeadText`; `index.tsx`, labels default.

**Observed:** The initial 36-residue chain appears as a thin horizontal row on both desktop and phone. Three-letter codes are enabled, but the letters inside the beads are tiny. The drawing occupies only a small fraction of the large desktop viewer.

**Impact:** “Show three-letter codes” promises readable information that the initial framing does not deliver. Students must discover zoom or inspect residues individually.

**Fix:** Base label visibility on rendered screen size, rather than SVG radius alone. Show “Zoom in to read residue codes” whenever the letters are too small. Choose an intentional overview that emphasizes polar/nonpolar categories, and offer a readable sequence strip or a clear identity-inspection path.

Suggested commands: `$impeccable typeset`, `$impeccable clarify`.

### F4 · P2 — Energy trends lack an accessible text equivalent

**Where:** `Simulation.tsx`, `Energy` chart and metrics.

**Source-confirmed:** The SVG has a general image label and marker titles, while the metrics expose current values. There is no concise equivalent describing the trend and intervention history. Screen-reader behavior was not tested.

**Impact:** A student who cannot interpret the visual chart cannot obtain the same evidence about changes over the run from the current-value cards alone.

**Fix:** Add a text summary of the selected quantity, current step, change over the relevant interval, and interventions. Offer a sampled data table. Update summaries at meaningful moments such as pause or solvent changes; avoid announcing every animation frame.

Suggested command: `$impeccable audit`.

### F5 · P2 — Restart hides its consequences from sighted users

**Where:** `Simulation.tsx`, Restart and `pf-reset-note`; `index.tsx`, `preserveEndpoint` and `reset`.

**Source-confirmed and visible in the toolbar:** Restart clears the run and can automatically preserve its endpoint as a baseline. Its explanation is in screen-reader-only text. The visible label does not explain either consequence.

**Impact:** Students can lose the history they were examining and unexpectedly acquire a baseline without understanding where it came from.

**Fix:** Add a short visible explanation, reflecting the actual state: whether history will be cleared and whether the endpoint will become the baseline or an existing baseline will remain. Make the preserved endpoint obvious afterward. Prefer an Undo restart action over a routine confirmation dialog.

Suggested commands: `$impeccable clarify`, `$impeccable harden`.

## Smaller findings

| ID | Priority | Where | Problem | Recommended change |
|---|---|---|---|---|
| F6 | P3 | `Simulation.tsx`, Energy | Two energy metrics and a selector repeating one metric’s label appear before students know which quantity serves the investigation. Definitions are collapsed. | In Teaching, lead with the relevant measure and a one-line explanation. Put the alternative under additional measures; preserve both in Sandbox. |
| F7 | P3 | `index.tsx`, mobile mode placement | The current Teaching/Sandbox mode disappears from the phone workbench into Settings. | Show a compact mode indicator near the title, or remove the distinction until modes deliver meaningfully different experiences. |
| F8 | P3 | `Simulation.tsx`, Undo move | Undo move is inside Settings and rendered only before the run has started, although paused movement remains available. This is source-confirmed; post-start undo was not tested interactively. | Put Undo move beside movement controls whenever supported. If paused moves cannot be undone, provide recovery or explain the limitation there. |

## Design health score

These are review judgments, not accessibility certification. The design assessment scored 26/40; the independently reproduced phone Settings defect lowers consistency to 2, producing **25/40** overall. Fixing the named findings is the next improvement target, not a guarantee of a higher score without rechecking.

| Heuristic | Score / 4 | Next-point target |
|---|---:|---|
| Visibility of system status | 3 | F7: expose the phone’s current mode |
| Match with the real world | 2 | F2, F6: connect terminology and controls to an investigation |
| User control and freedom | 2 | F5, F8: clarify resets and improve recovery |
| Consistency and standards | 2 | F1: make settings usable across viewports |
| Error prevention | 3 | F5: make reset consequences visible |
| Recognition rather than recall | 2 | F3, F4: make identities and chart evidence available |
| Flexibility and efficiency | 3 | F1, F8: restore mobile settings access and nearby undo |
| Aesthetic and minimalist design | 3 | F6: focus the default energy presentation |
| Error recovery | 3 | F5, F8: make experiment recovery explicit |
| Help and documentation | 2 | F2: provide contextual experiment guidance |
| **Total** | **25/40** | **Strong foundation with material usability gaps** |

## Cognitive load and student experience

The chain provides a clear focus; grouping, hierarchy, visible comparison context, and progressive disclosure work well. Two of eight cognitive-load checks fail: **one decision at a time** and **minimal initial choices**. Playback, history, speed, solvent, and settings present more than four action families immediately. That is manageable for an experienced explorer, but Teaching should sequence the decisions. Overall load is moderate.

The emotional journey starts confidently: the page looks credible and Play is obvious. The likely valley comes after watching the chain move, when the student must decide what the result means. Comparison can become the satisfying peak if the interface guides students toward saving evidence and explaining it. Finish with an observation prompt rather than claiming a scientifically correct fold has been achieved.

- **First-time student:** Can start playback, but lacks a question and an interpretation path (F2, F6).
- **Student using assistive technology:** Benefits from native controls and explicit movement alternatives; needs equivalent trend information (F4).
- **Distracted phone user:** Can reach Play in the initial viewport, but graph/comparison require scrolling and Settings is clipped (F1, F7).

## Review scope and limitations

- Two independent assessments were completed before synthesis. The report contains eight distinct findings; the phone Settings defect was established by the browser assessment.
- Playback was verified on desktop and phone: steps advanced, and shape, energy, and exposure updated. An earlier background-tab result at step zero was excluded as an automation artifact.
- No `PRODUCT.md`, `DESIGN.md`, or critique ignore list was found in the project scan. Target identity is the source directory above; no generated target slug or history snapshot was created because the requested deliverable is only this file.
- The actual detector attempt failed because impeccable engine 0.1.42 is not installed and its cache directory is not writable. Automated findings, counts, contrast results, and false-positive counts are unavailable. This is not a clean scanner result.
- Browser inspection used headless Chrome. Mutable page injection was verified, but no detector overlay or auxiliary live server was started because the engine was unavailable. No human-visible overlay is claimed.
- Screen-reader behavior, numeric contrast, runtime failure recovery, and exhaustive keyboard/browser compatibility were not validated. Native popover Escape behavior was exercised; complete focus conformance was not established. Console-error collection was not completed.
- The review browser was stopped. The existing Vite server remains running. Temporary screenshots and review scripts remain under `/private/tmp`; no application files were changed. This report is the only repository file written for the critique.

## Questions to guide the next iteration

1. Should Teaching lead every student through one solvent comparison, or support a teacher-selected investigation?
2. Is the first learning objective residue identity or the behavior of polar and nonpolar groups? Let that choice determine the default labels, framing, and primary measure.

Questions skipped: no additional user input was needed to complete this feedback-only review.
