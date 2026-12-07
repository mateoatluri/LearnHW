# Protein Folding Explorer — implementation plan

## 1. Purpose and intended experience

Build an interactive teaching widget within LearnHW that connects **primary structure (amino acid sequence)** to **a simplified two-dimensional folding demonstration** and the surrounding solvent. Students begin with a paused, extended chain of real amino acid residues, edit their experiment, and press Play to watch physics drive rearrangement. They can pause midway, move residues, inspect molecular structures, and change solvent while the chain is moving.

The main takeaway is that **a small change in primary sequence can substantially change the folded outcome**, while a supported unchanged sequence under the same conditions tends to reach a similar native-like configuration through potentially different pathways. Small changes do not always cause large effects; include both disruptive and tolerated changes. In water, nonpolar burial and polar exposure provide the foundational explanation. Sequence order and interactions matter, not just composition.

Target audience: high school students concurrently studying molecular and cellular biology, with background knowledge of the implemented molecular features. Prioritize a clear classroom demonstration while retaining accurate chemistry and explicitly identifying the limits of the 2D model.

### Required capabilities

- Real identities for all 20 standard amino acids, with persistent polar/nonpolar coloring.
- Polar:nonpolar slider, individual replacement, drag-to-reorder, and addition/removal of residues before a run; no typed sequence entry.
- Teaching mode with a real, sourced 30–100-residue polypeptide as the default, plus a freely editable Sandbox mode. Enforce a maximum of 100 residues.
- A connected, initially extended chain, paused on first load and after an explicit reset.
- Play, Pause, Resume, Rewind, Restart, speed control, and recorded replay; no single-step control.
- Manual residue movement before and during an experiment, preserving chain connectivity.
- Water and a nonpolar solvent environment, switchable while running or paused.
- A live energy bar, numeric readout, and time history with intervention markers.
- An independent toggle for three-letter labels such as Ala, Ser, and Lys.
- Click or keyboard selection of a residue to inspect its real 2D chemical structure.
- Guided experiments, predictions, explanations, and comparisons that teach rather than merely animate.
- HW styling and existing application navigation, components, and responsive layout.

## 2. Scientific scope and explicit modeling contract

### Separate three different claims

1. **Real chemistry:** residue identities, codes, structures, and chemical properties must be accurate and sourced.
2. **Physics-based teaching model:** compute forces from a documented coarse-grained potential and solvent model. Movement must emerge from those forces; do not script residues toward a visual center or a hidden destination.
3. **Native structure:** a collapsed shape is not automatically a protein's native structure. Arbitrary student-designed sequences may have several metastable states or no unique folded state.

An implicit-solvent coarse-grained model is a practical starting point for interactive exploration, but it simplifies solvent behavior and folding kinetics. A simple polar/nonpolar collapse model also omits the detail needed for realistic secondary structure. These limitations motivate the staged physics work below. [Scientific basis: Sharma et al., 2013](https://www.nature.com/articles/srep01841).

### Two complementary modes

| Mode | Purpose | Permitted claims |
| --- | --- | --- |
| Sandbox | Free sequence editing, dragging, composition changes, solvent experiments | “Model conformation,” “compact state,” or “low-energy state”; no guaranteed native fold |
| Teaching | Curated real peptide/protein with a sourced experimental reference and validated conditions | Compare the simulation with a known native reference; only report a match if measured criteria are met |

For the native reference lesson, evaluate an explicitly labeled structure-based potential that favors reference contacts. Explain that known structural information helps this model fold. Such a model demonstrates folding toward a supplied reference; it does not predict that reference from sequence alone. Disable or invalidate that reference bias after sequence mutations or a switch away from its validated solvent conditions.

**Student-facing repeatability requirement:** repeated independent trials may follow different physics-driven pathways but supported teaching examples should converge to approximately the same reference-like configuration under the validated aqueous conditions. This is convergence across trials, not an identical-motion promise. Preserve a seed and complete event history internally for debugging and exact recorded replay within numerical tolerance. Sandbox sequences do not acquire a guaranteed native state.

**2D interpretation:** primary structure is the sequence; folding concerns its spatial conformation. Per the requested scope, use an actual 2D simulation, not 3D physics rendered flat. Do not teach helices, sheets, or tertiary geometry as modeled outputs. A real native structure is three-dimensional: label the teaching target a simplified 2D native-reference representation, and never claim that its 2D match proves a correct physical native structure.

### Concepts the lesson must explain

- Primary structure is the ordered covalent sequence, not the folded shape. Folding changes conformation without reordering the chain.
- Polar/nonpolar classification describes side chains. The peptide backbone is polar even in a chain with many nonpolar side chains.
- The hydrophobic effect reflects solvent and entropy contributions, not simply a force pulling amino acids toward the center.
- Hydrogen bonding, electrostatics, packing, and backbone preferences contribute to folding. Charged residues are distinguished within the broad polar category.
- Polar residues can be buried and nonpolar residues can be exposed. The core/surface rule is a tendency with exceptions.
- A nonpolar environment changes interactions; a real protein need not become a clean “inside-out” version of its water structure. It may rearrange, denature, or become insoluble. A single-chain model does not simulate precipitation or aggregation.
- Native stability depends on environment and free energy. Instantaneous potential energy alone does not establish folding success.

## 3. Repository integration and HW design

### Evidence reviewed

- Requested live guide: `https://learn.hw.com/admin`. Direct retrieval was unsuccessful, and the in-app browser execution tool was unavailable in this session. Live visual inspection remains an implementation verification task.
- The local router maps `/admin` to `app/src/admin/StyleGuide.tsx`. This source was inspected alongside the user's supplied guide.
- Existing building blocks: `app/src/components/widget.tsx`, `app/src/components/icons.tsx`, `app/src/index.css`, and `app/src/secondary.css`.
- Existing stack: React 19, TypeScript, Vite, React Router, Three.js, and Vitest. Reuse React/TypeScript and the testing tools; use SVG or Canvas 2D for this widget rather than requiring Three.js/WebGL.

### Proposed placement

- Title: **Protein Folding Explorer**.
- Route: `/chem/protein-folding`, registered as a lazy-loaded React widget in `app/src/App.tsx`.
- Add a card to `app/src/pages/Chem.tsx`; preserve the existing site header and navigation.
- Breadcrumb: Home → Chemistry → Protein Folding Explorer.
- Intro: “Build a chain, predict its fold, and test how the surrounding liquid changes its shape.”
- Provisional implementation recommendation: keep the simulation client-side without accounts or a server. Backend/dependency constraints have not yet been answered.

### Layout

Provisional layout pending the remaining design answers: use `WidgetShell` with a 300 px control column, fluid visualization, and 280 px information column. Follow the shared three-column breakpoints: at 1100 px move information below the visualization; at 720 px stack the columns. Keep playback and energy visible near the visualization on small screens.

| Region | Content |
| --- | --- |
| Header | Title, short introduction, breadcrumb, concise model explanation |
| Left controls | Presets, sequence/composition editor, solvent selection, speed, display toggles |
| Center | Chain view, playback toolbar, sequence strip, energy bar and history |
| Right information | Selected residue, metrics, legend, contextual explanation |
| Below widget | Guided investigations, comparison results, model details, sources |

Reuse `OperationField` for labeled input/action rows, `MetricsDisplay` for measurements, and established panels, buttons, tabs, segmented controls, callouts, and popup classes. Avoid a separate visual system.

### Brand and visual rules

- Source Sans Black headings; Semibold subheads; Light/Regular body with Arial fallback.
- Primary brand colors stay solid: black `#000000`, red `#DA0016`, gold `#EDA300`.
- Secondary palette: blue `#539ADC`, black `#4D4D4D`, khaki `#BFC299`, orange `#FA7300`, green `#9CCA00`; use existing 100%, 50%, and 20% tokens.
- Use shared white surfaces, border, radius, shadow, and typography tokens; scope additions under `.pf-*` classes.
- **Polar residues:** secondary blue. **Nonpolar residues:** secondary orange. These colors remain fixed when labels or solvent change.
- Add distinct outline patterns or small category marks so category is readable without color. Use charge badges `+` and `−` where appropriate.
- Gold selection ring, visible dark bead outlines, and black text on residue fills; check actual contrast.
- Water uses a restrained blue-20 environment accent; nonpolar solvent uses khaki-20 with an explicit text label. Do not recolor residue identities with the environment.
- Primary action uses the shared red button. Use existing SVG icons from `components/icons.tsx`; add any missing control icons consistently instead of using emoji.
- Controls have at least 44 px touch targets, visible focus, and no container overflow.

## 4. Student interactions and exact behavior

### Starting an experiment

Open Teaching mode with a real, sourced polypeptide of 30–100 amino acid residues, a known primary sequence, and a known structure under documented aqueous conditions. Select the exact example during scientific validation; do not substitute a synthetic default. Show its name and provenance. The user specified amino acid residues, not 30–100 separate polypeptide molecules.

Use an extended, straight 2D chain in water with Play prominently available. Typical experiments should be 30–100 residues; enforce a hard maximum of 100. The minimum allowed after deletions remains to be decided. The extended chain is a teaching starting arrangement, not an atomic all-trans structure.

Show N and C termini and numbered positions. Three-letter labels default on and can be toggled independently of colors and selection. Prompt: “Which side chains do you predict will be most exposed to water?”

### Sequence and ratio editing

- The composition slider sets a target percentage of polar residues, including charged residues. Display actual integer counts and the achieved ratio after rounding.
- Generate real identities from the relevant amino acid groups with a seeded generator. Never replace molecular identities with generic P/H placeholders in the interface.
- A ratio-slider adjustment regenerates a new linear sequence immediately (coalesce rapid input events as needed), clears the previous run, and leaves the new experiment paused until Play. There is no separate Apply requirement.
- Permit individual replacement, drag-to-reorder in the sequence editor, and adding/removing residues. No typed sequence input. Distinguish sequence reordering from dragging a bead spatially in the simulation.
- Lock all identity, order, length, and composition controls once playback has begun, including during a mid-run pause or rewind. Restart returns to an editable, paused linear chain. Solvent switching and spatial movement do not change primary sequence.
- Editing the real teaching sequence creates an explicitly labeled Sandbox variant and invalidates its original native-reference claim. Teaching comparisons may use separately validated mutation examples; never force an edited chain into the original reference.
- Offer **Shuffle order, keep composition** to teach why sequence order matters.
- Offer undo for pre-run sequence edits. Clearly explain that moving the ratio slider replaces the current sequence. Disable adding above 100 residues.
- Explain that synthetic sequences made from real amino acids are not necessarily naturally occurring proteins.

### Playback and state handling

| Action | Required behavior |
| --- | --- |
| Initial load / sequence edit | Extended chain, time zero, paused |
| Play / Resume | Continue from the current complete simulation state |
| Pause | Freeze integration and simulated time; preserve coordinates, velocities, seed state, and history |
| Rewind | Move backward through recorded history to earlier geometry and energy, paused; do not integrate the equations backward |
| Speed | Change simulated steps per wall-clock interval, never the numerical integration timestep |
| Restart | Keep the current sequence and solvent selection, restore its straight initial geometry, clear run history, reset time, and pause with sequence editing enabled |
| Replay | Restore the recorded initial state and replay the original tick-indexed interventions |
| New trial | Keep sequence/settings and use a new recorded seed so paths may differ; validated teaching examples should reach similar reference-like outcomes |

After rewind, Play follows stored history until its end unless the student intervenes. A solvent change or spatial manipulation at an earlier point creates a new branch and discards the former future after preserving the comparison baseline. Restore coordinates, velocities, PRNG state, solvent, and events together. Use bounded history/checkpoints with documented rewind coverage and avoid silently losing the beginning. No single-step button.

Separate experiment state (`ready`, `running`, `paused`, `rewound`, `settled`, `error`) from view state and selection. “Settled” means a measured stability condition over a time window; it does not mean “native.” Permit further observation and perturbation after settling.

### Moving residues manually

- Drag a residue in the initial or paused state to change geometry while keeping sequence order and covalent connectivity.
- During playback, dragging temporarily pauses integration and exposes the previous run state. Releasing resolves constraints and resumes only if the run had been playing.
- Use a bounded manipulation constraint rather than teleportation. Resolve collisions and neighboring bond geometry; prevent chain passage through itself as far as the coarse-grained representation permits.
- Drag within the simulation plane. No camera rotation or depth control. Spatial movement preserves identity/order, unlike drag-to-reorder in the separate sequence editor.
- Release the temporary handle after dragging; permanent residue pinning is an optional later feature.
- Mark the intervention on energy history: external manipulation can add energy.
- Provide a keyboard alternative: select a residue from the sequence strip and use directional controls.

### Changing solvent at any time

- Provide a labeled segmented control: **Water** / **Nonpolar model solvent**. Avoid claiming a specific liquid such as hexane until parameters are justified for it.
- A switch while running takes effect at the next physics-step boundary without resetting coordinates, sequence, time, or velocity. A switch while paused updates settings and energy immediately but does not advance motion.
- Change solvation preferences and, where parameterized, dielectric screening and drag. Do not implement the switch as a background-color change or a reversal of an arbitrary center force.
- For spontaneous switching, update the model parameters immediately. If smoothing is needed for stability, show and record an explicit short solvent transition instead of silently interpolating.
- Recompute the score before/after switching at the same geometry. Mark the environmental change and start a labeled energy comparison segment.
- Permit repeated switches, including water → nonpolar → water during one run. Explain that return to water need not instantly restore the earlier conformation.

### Amino acid inspection

- While paused at the beginning, midway, or end, a normal bead click opens inspection directly unless the explicit **Edit sequence** replacement tool is active. Clicking in replacement mode selects a replacement target instead. A pointer movement threshold distinguishes dragging from clicking. Do not require double-click as the primary inspection path.
- Show name, one-/three-letter codes, category, charge assumptions, side-chain explanation, and an accurate 2D chemical drawing.
- Show the specific amino acid's accurate 2D structure alongside the paused chain, with the amino group, carboxyl group, central (alpha) carbon, and actual R group clearly labeled. The diagram and explanatory labels should sit side by side where space permits.
- Label the complete amino-acid drawing as a free-amino-acid reference: internal peptide residues have linked amino/carboxyl groups rather than free terminal groups. Include a small peptide-linkage explanation or optional residue view without obscuring the requested complete amino acid.
- Use locally bundled, reviewed SVG chemical diagrams and a textual description. Retain stereochemistry, glycine's lack of a chiral center, and proline's ring correctly.
- Inspection opens only while paused and closing keeps the experiment paused. Provide a conspicuous Close button, Escape, and outside-click dismissal; no accidental sequence change. The exact panel/popup presentation remains provisional.
- If a popup is used, it uses `.popup-overlay` and `.panel.popup`, accessible dialog labeling, focus trapping/restoration, scroll locking, Escape, and outside-click dismissal.

## 5. Energy display and teaching metrics

The requested internal potential energy bar should be present, but label precisely what is calculated:

- **Internal potential energy:** bonded geometry plus intrachain nonbonded interactions, excluding solvent free-energy contributions.
- **Solvent contribution:** effective implicit-solvent term.
- **Effective model energy:** internal potential plus solvent contribution; explain that this is a model score containing solvent free-energy effects, not a complete measured Gibbs free energy.

Default to the internal potential energy bar with adjacent effective-energy readout; allow switching the displayed quantity. Use **model energy units** until physically calibrated. Do not label values as kJ/mol without defensible calibration.

- Show numeric current energy and change from the start of the current comparison segment, with negative values supported.
- Use a fixed documented display range for a given experiment/quantity, with overflow indicators. Do not continually rescale to make progress look smoother; bar fill is not “percent folded.”
- Show a lightweight line chart beneath the bar, using simulated steps or clearly labeled model time rather than implying real folding seconds.
- Energy can rise due to thermal fluctuations, dragging, or solvent changes. Do not force a monotonic downward graph.
- Show implemented bond/steric, contact, solvent, optional planar interaction, and Teaching reference contributions on demand. Ensure force computation and displayed energy use the same potential.
- Other metrics: achieved composition, solvent exposure by category, nonpolar burial, radius of gyration, and selected residue exposure.
- Define exposure using a planar solvent-accessible perimeter/occlusion approximation, not distance from the canvas center. Mark these as coarse-grained estimates.
- A known-native-reference lesson may additionally show planar reference contact recovery and aligned 2D RMSD, with model-specific tolerances. Compactness alone cannot trigger “native reached.”

## 6. Physics architecture and realism milestones

### Two-dimensional classroom model

Use a **true 2D simulation with colored circular residues and connected bonds**, rendered using SVG or Canvas 2D. No 3D camera, rotation, depth dragging, or WebGL requirement. Keep the chain readable at 100 residues through fit-to-view, zoom, and responsive sizing.

Prototype a planar coarse-grained chain with identity-specific interactions, bonded geometry, excluded volume, and solvent exposure. Add side-chain orientation/detail only where it improves the lesson and is scientifically defensible. Do not port 3D torsion or hydrogen-bond terms into 2D without deriving and labeling the approximation.

The known 3D reference must be reduced to a documented, pedagogically chosen 2D contact/shape target. Naive coordinate projection can create overlaps and inconsistent contacts; validate the target as a planar representation. Reliable approach to this target belongs to the explicitly reference-informed Teaching mode. Sandbox dynamics remain force-driven without a hidden destination.

Research precedent for richer coarse-grained models helps identify interactions that a planar classroom model simplifies; it does not validate this 2D implementation or make a multi-site 3D engine a requirement. [Bereau and Deserno, 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC3910140/).

### Effective potential

Document the selected equations, exclusions, parameter sources, and validity range before implementation:

```text
U_internal = U_bond + U_angle + U_steric + U_contact
           + U_optional_validated_planar_interactions
U_effective = U_internal + G_solvation
U_teaching = U_effective + U_reference   # Teaching only; expose bias in energy details
F_i = -gradient_i(U_active_mode)         # planar x/y coordinates
```

- Bond/angle terms or constraints preserve planar chain geometry. No 3D torsion term. Any planar orientation preferences must be explicitly defined.
- Excluded volume prevents interpenetration; handle adjacent bonded exclusions explicitly.
- Contacts depend on residue identity and separation. Avoid double-counting hydrophobicity across contacts and solvation.
- Approximate solvent exposure with a smooth differentiable planar occlusion/perimeter estimator and residue-specific transfer terms. Include the backbone's solvent preference.
- Hydrogen bonding and electrostatics are optional validated planar approximations, not required secondary/tertiary structure lessons. Charge interactions need documented protonation/screening assumptions.
- In Teaching mode, include the reference term in the energy and forces and show its contribution separately; never display an apparently unbiased energy while reference forces drive motion.
- Fix pH/protonation assumptions for the initial model and explain them. Do not infer nonaqueous protonation behavior from a water pH number.
- Do not add disulfide bonds merely because two Cys residues approach; make any later disulfide feature explicit and separately parameterized.
- Never use a force toward the visual centroid as a substitute for hydrophobic collapse.
- Use consistent parameter sets rather than combining incompatible force-field coefficients without validation.

### Dynamics and reproducibility

- Evaluate a fixed-step Langevin integrator suitable for the chosen potential/constraints, with seeded thermal noise, damping, and a controlled thermostat.
- Keep timestep, thermostat settings, and physical parameters independent of rendering frame rate and the speed slider.
- An exactly collinear chain needs seeded microscopic perturbations/noise to break symmetry; these must replay identically.
- Run numerical integration in a Web Worker; send position/metric snapshots for interpolation and drawing with SVG or Canvas 2D.
- Use stable pair iteration and a seeded PRNG. Save PRNG state, positions, velocities, model version, integrator settings, step index, and queued interventions for continuation/replay.
- Queue user actions at known step boundaries, with worker acknowledgments and sequence numbers so stale snapshots cannot overwrite a paused or edited state.
- No hidden frame-time-dependent randomness, automatic seed changes, or teleports to a reference.
- Establish a stable timestep experimentally. Detect nonfinite values, pathological stretching, or severe overlaps; stop with a recoverable message and retain the last valid checkpoint.
- Keep viewport boundaries visual. Avoid container walls or confinement forces that artificially create a folded core.

### Native-state reliability gate

Select a real 30–100-residue polypeptide with a documented aqueous reference, full primary sequence, experimental source, and a defensible planar mapping. The exact default is not selected yet. Do not choose a shorter peptide or an isolated motif solely to simplify convergence.

Validate convergence from the baseline start, then test a documented seed/start-geometry matrix for similar planar reference outcomes and time to settle. Different pathways across independent trials are expected and acceptable. Publish supported examples and criteria. If the unbiased model fails, keep it as an exploration model and use the clearly labeled reference-based lesson; do not silently add attraction to the answer. Sequence mutations and unsupported solvents remove any native-match guarantee.

## 7. Amino acid data

Bundle a typed registry for all 20 standard amino acids. Verify diagrams and chemistry against authoritative references during implementation, retain provenance and attribution, and avoid runtime API dependencies for core lessons.

| Display group | Amino acids and three-letter codes |
| --- | --- |
| Nonpolar, default teaching classification | Gly, Ala, Val, Leu, Ile, Met, Pro, Phe, Trp |
| Polar, uncharged at the default teaching conditions | Ser, Thr, Asn, Gln, Cys, Tyr |
| Polar, typically positively charged near neutral aqueous pH | Lys, Arg; His depends on protonation |
| Polar, typically negatively charged near neutral aqueous pH | Asp, Glu |

Treat this binary grouping as a stated classroom convention. Cys, Tyr, Trp, Gly, and His especially need context; quantitative interaction parameters must not be inferred solely from the display category. Charge state, hydropathy, and side-chain geometry remain separate fields.

Registry fields: identity, codes, display category, protonation/charge assumptions, hydropathy with named scale/source, size, interaction parameters, backbone exceptions, SVG structure, accessible description, and source metadata. Review terminal charges separately from side-chain charges.

## 8. Learning design

Use an optional **Predict → Test → Explain** flow while keeping free exploration available.

1. **Water and side chains:** predict which residues become exposed; compare exposure before and after folding.
2. **Composition versus order:** compare equal-composition sequences with different arrangements. Ask why they differ.
3. **Solvent switch:** pause halfway, predict the effect, switch solvent, then resume. Repeat with an immediate switch during playback.
4. **Perturb and recover:** move a residue outward, observe the energy change, release, and watch relaxation.
5. **Small changes, large effects (main investigation):** save a baseline, restart, replace one residue or reorder a small segment, then compare new runs. Include a validated disruptive example and a tolerated change. Explain that a mutation may change structure or stability, but a large effect is not inevitable; arbitrary edits move to Sandbox.
6. **Similar endpoint, different paths:** rerun the unchanged teaching example with different noise seeds, compare convergence, and explain the reference-informed model and 2D limitations.

Use short contextual gold-bordered callouts, expandable “Why?” explanations, and optional force/exposure overlays. Explain nonpolar clustering through reduced unfavorable solvent exposure. Do not assign an unfolding score merely from the polar fraction.

Save a baseline snapshot and metrics for comparison. Show shared scales and event markers; avoid misleading direct energy comparisons between different sequences or solvent Hamiltonians. Offer reflection prompts and qualitative feedback without requiring student accounts.

## 9. Proposed file organization

```text
app/src/widgets/chem/protein-folding/
  index.tsx                   # page, shared shell, experiment orchestration
  types.ts                    # experiment, residue, event, worker types
  data/amino-acids.ts          # reviewed identity/chemistry registry
  data/presets.ts              # sequences, seeds, lessons, reference provenance
  assets/amino-acids/*.svg     # locally bundled 2D chemistry diagrams
  components/                 # controls, playback, inspector, energy, sequence UI
  rendering/                  # 2D SVG/Canvas, picking, labels, planar dragging
  physics/                    # geometry, potentials, forces, integrator, exposure
  simulation/                 # worker, state machine, commands, replay/checkpoints
  lessons/                    # prompts, contextual explanations, comparison logic
  *.test.ts                   # meaningful numerical and state/replay tests
```

Register the route in `app/src/App.tsx`, add the Chemistry card in `app/src/pages/Chem.tsx`, and add scoped styles using the repository's current stylesheet conventions. Keep physics independent of React and rendering so it can be tested and reused.

## 10. Implementation phases

Each phase should leave a concrete reviewable result. Complete its exit criteria before depending on it in the next phase. Phase 2 is a scientific feasibility gate, not a cosmetic animation milestone.

### Phase 1 — specification, chemistry, and HW shell

**Build:** route/card, responsive `WidgetShell`, static 2D extended-chain view, initial paused state, Teaching/Sandbox controls, real default sequence candidate, color legend, typed amino acid registry draft, interaction/state specification, and documented planar physics candidates. Verify the live `/admin` appearance when browser access is available.

**Exit:** the page matches shared HW components at desktop/mobile sizes; all 20 identities and classifications have a review checklist; the learner can identify sequence, solvent, Play, and energy regions. No unsupported native-fold claims appear.

### Phase 2 — physics prototype and feasibility decision

**Build:** standalone fixed-step worker simulation, seeded perturbations, bonded geometry, excluded volume, solvent exposure terms, force/energy consistency checks, and a diagnostic view. Evaluate planar representations at 30–100 residues; investigate symmetry, self-crossing, metastability, planar reference mapping, and nonpolar-solvent behavior.

**Exit:** mixed chains across the 30–100-residue target range exhibit qualitative water-driven nonpolar burial without center attraction; dynamics remain finite, connected, and reproducible; a solvent switch changes forces without resetting geometry. Record selected model, sources, timestep, validity limits, and browser performance. If these criteria fail, revise the model before building more UI around it.

### Phase 3 — experiment editing and reliable playback

**Build:** immediate ratio regeneration, individual replacement, sequence drag-to-reorder, add/remove with a 100-residue cap, no typed entry, pre-run editing lock, real-sequence presets, Play/Pause/Resume, speed, Rewind/Restart/New trial/Replay, checkpoint/history restoration, label toggle, N/C termini, and synchronized selection.

**Exit:** load/sequence edits/restart are paused; sequence editing is unavailable after Play until Restart; rewind restores geometry, energy, and continuation state; branching is correct; recorded replay matches; Pause/Resume preserves state; speed/frame rate do not change a recorded trajectory; labels never alter physics or category colors. No typed entry or single-step control exists.

### Phase 4 — direct manipulation and live environment changes

**Build:** residue dragging with constraints, keyboard movement, separation of planar movement from sequence reordering, water/nonpolar switching in every relevant state, event logging, undoable pre-run geometry edits, and stale-worker-message protection.

**Exit:** drag works initially and halfway through playback without broken connectivity; paused solvent changes leave time frozen; running switches preserve the current chain; repeated solvent switches adapt without restart; replay reproduces recorded interventions.

### Phase 5 — teaching convergence and mutation demonstrations

**Build:** complete the validated planar interaction model, justified residue-specific parameters, a sourced real 30–100-residue default, an explicitly reference-informed Teaching mode, and Sandbox mode. Prepare validated disruptive/tolerated mutation comparisons. Evaluate similar endpoints across different thermal pathways without claiming 3D structure prediction.

**Exit:** core/surface metrics, geometry, and energetic behavior pass documented validation; the curated reference lesson meets declared planar contact/shape criteria across the tested starts. Unsupported mutations/solvents invalidate native claims. If reliable reference folding is not achieved, this phase remains incomplete; do not relabel a generic collapsed state as native.

### Phase 6 — energy, structures, and guided teaching

**Build:** internal/solvent/effective energy readouts, signed bar and history, exposure metrics, intervention markers, all 20 reviewed chemical diagrams, paused click-to-inspect alongside-chain viewer with labeled chemical groups and easy dismissal, baseline comparisons, and Predict/Test/Explain investigations.

**Exit:** plots match worker calculations; different energy quantities and units are explained; solvent changes have explicit comparison boundaries; every residue can be inspected; guided activities connect observed changes to sequence and environment.

### Phase 7 — accessibility, performance, and release validation

**Build:** keyboard/screen-reader alternatives, reduced-motion support, small-screen refinements, offline core assets, 2D renderer/worker failure handling, numerical recovery, and final science/UI review.

**Exit:** meaningful physics/state tests pass, application build passes, feature lint issues are resolved, and manual acceptance checks below pass. Target responsive interaction and 30+ rendered fps on a representative school device at the validated default chain length; lower rendering detail before compromising numerical stability. Record tested device/browser/chain limits.

**Delivery boundary:** phases 1–4 provide an exploratory prototype. The full requested teaching experience includes phases 5–7. Publishing or deployment is a separate action after the implementation is reviewed.

## 11. Verification and acceptance checklist

### Numerical and state tests

- Finite-difference gradients agree with implemented forces away from singularities; forces and energy share equations and parameter versions.
- Bond lengths, steric separation, and numerical stability stay within documented tolerances across supported lengths and solvent switches.
- A finite-temperature Langevin run is not tested for strict energy conservation or monotonically decreasing energy. Use an isolated deterministic case for appropriate integrator diagnostics.
- Identical starting state and seed reproduce trajectories; pause/resume and speed changes match an uninterrupted run at equal step counts.
- Checkpoint restoration includes PRNG/integrator state; recorded interventions replay in order; stale worker snapshots are ignored.
- Exposure/energy functions behave sensibly for isolated and buried residues, all-polar/all-nonpolar chains, charged groups, Gly/Pro geometry, and out-of-range input.
- For selected test sequences, validate exposure trends over a trial set rather than asserting every polar residue must be outside.

### Manual acceptance scenarios

- [ ] Open the widget: an extended connected chain is visible and remains paused.
- [ ] Open Teaching mode with a named real 30–100-residue aqueous reference; Sandbox is separately available.
- [ ] Change composition before Play: a new straight sequence appears paused without an Apply button.
- [ ] Replace, drag-to-reorder, add, and remove residues before a run; enforce the 100-residue cap.
- [ ] After Play, sequence edits remain disabled even when paused/rewound; solvent switching remains enabled. Restart restores editing.
- [ ] Typed sequence input and single-step playback are absent.
- [ ] Toggle three-letter labels repeatedly: polar/nonpolar colors and residue selection persist.
- [ ] Play, pause halfway, inspect a residue, and resume from the same geometry.
- [ ] Drag before Play and midway through a run; no residue detaches and no sequence order changes.
- [ ] Switch water → nonpolar while running: time continues, geometry stays continuous, and subsequent motion adapts.
- [ ] Switch solvent while paused: the energy and environment update, while positions/time stay fixed until resumed.
- [ ] Switch back to water and observe relaxation without a forced return to the original shape.
- [ ] While paused, click a bead outside replacement mode: its 2D structure shows amino/carboxyl groups, alpha carbon, and actual R group alongside the chain. Close easily without resuming or editing.
- [ ] Inspect all 20 amino acids; peptide/free-molecule distinctions are accurate.
- [ ] Rewind restores earlier geometry/energy; resume follows history or branches correctly after an intervention. Restart creates a straight, paused chain.
- [ ] Replay the same experiment and event log twice: trajectories agree within the declared tolerance.
- [ ] Compare equal-composition sequences in a guided exercise and explain why sequence order matters.
- [ ] Independent teaching trials may take different paths but reach similar validated planar reference outcomes.
- [ ] A disruptive small sequence change and a tolerated change are compared without teaching that all mutations drastically alter shape.
- [ ] Native-reference success appears only for a validated planar match, explicitly distinguished from a real 3D native structure.
- [ ] The simulation is actually 2D, with no 3D camera or depth controls.
- [ ] Complete core controls, residue selection, movement, and inspection using keyboard only.
- [ ] Check touch, narrow screens, contrast, reduced motion, and long labels without clipping controls.
- [ ] Recover from an unsupported renderer or invalid numerical state with an understandable message and reset path.

Use existing `app` scripts: `npm test`, `npm run build`, and `npm run lint`, documenting unrelated baseline failures if encountered. Test the new numerical and state behavior meaningfully; avoid tests that merely repeat markup or implementation details.

## 12. Remaining decisions and optional extensions

### Confirmed interview decisions

Audience: high school molecular/cellular biology students. Main lesson: small sequence changes can have large consequences, and supported unchanged sequences converge to similar reference-like outcomes despite differing pathways. Classroom clarity takes priority while preserving accurate explanations. Teaching and Sandbox modes are required. Use a real 30–100-residue aqueous default; hard cap 100. Include ratio regeneration, replacement, sequence drag-to-reorder, addition/removal, no typed input, no mid-run sequence edits, and live solvent switching. Use an actual 2D simulation, paused click inspection with labeled functional groups and easy dismissal, Rewind and Restart, and no single-step control. The answer numbered 6 is interpreted as the repeatability preference because it explicitly addresses varying pathways and similar endpoints.

### Still unanswered or requiring evidence

Keep these as provisional recommendations rather than confirmed user preferences:

- Spatial dragging during playback: temporary pause versus continuous physics; whether permanent pinning is desired. Mid-run sequence editing is prohibited either way.
- Generic versus named nonpolar liquid; any continuous polarity slider.
- Extra temperature, pH, salt, or interaction controls.
- Energy display complexity and the primary student-facing energy quantity.
- Final panel layout, polar/nonpolar colors, labels-on default, and optional overlays.
- Guided challenge depth and feedback; the two required modes are already confirmed.
- Comparison UI, persistence, exports, and sharing.
- Priority devices, full accessibility targets, backend/dependency permissions, deadline, and first-release priorities.
- Placement in Chemistry versus a broader biology collection, and availability of scientific review.
- Exact real reference, planar mapping, parameter sources, allowed minimum after deletions, and convergence validation. Select using evidence in phases 1–2; the 100-residue maximum and 30–100 typical range are confirmed.

Review residue structures and solvent parameter validity before claiming realism.

Optional after the required release: advanced temperature/ionic-strength controls with validated parameter ranges, permanent pinning, side-by-side replay, exported experiment JSON, contact maps, richer atomic views, teacher-authored presets, and an explicitly separate aggregation lesson. These must not delay the core solvent, manipulation, structure-inspection, and playback features.

## References and implementation evidence

- [Requested HW style guide](https://learn.hw.com/admin): live retrieval unavailable in this planning session; use local guide source and user-supplied specification, then visually verify during implementation.
- Local style evidence: `app/src/admin/StyleGuide.tsx`, `app/src/components/widget.tsx`, `app/src/components/icons.tsx`, `app/src/index.css`, and `app/src/secondary.css`.
- [Sharma et al., A Coarse-Grained Protein Model in a Water-like Solvent (2013)](https://www.nature.com/articles/srep01841): model tradeoffs and the distinction between hydrophobic collapse and full protein structure.
- [Bereau and Deserno, Generic coarse-grained model for protein folding and aggregation (2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3910140/): precedent for richer coarse-grained folding models; research reference, not an adopted/validated engine.
- Planned chemistry/reference-data sources to verify during implementation: [PubChem](https://pubchem.ncbi.nlm.nih.gov/) and [RCSB Protein Data Bank](https://www.rcsb.org/). Specific compound records, structure accessions, licenses, and parameter provenance must be recorded when selected.
