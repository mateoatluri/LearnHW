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
- Click or keyboard selection opens a right inspection panel; closing expands the simulation smoothly into the freed space.
- Dedicated full-workspace sequence editor with 20-residue pages, identity dropdown, selection-aware Add/Delete/Replace, and editor-only composition controls.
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

### Confirmed placement and platform

- Title: **Protein Folding Explorer**.
- Route: `/chem/protein-folding`, registered as a lazy-loaded React widget in `app/src/App.tsx`.
- Add a card to `app/src/pages/Chem.tsx`; preserve the existing site header and navigation.
- Breadcrumb: Home → Chemistry → Protein Folding Explorer.
- Intro: “Build a chain, predict its fold, and test how the surrounding liquid changes its shape.”
- Keep the widget client-side and account-free. Use the existing stack. Consider new dependencies only if the prototype exposes a specific gap.
- Desktop Chrome is the primary browser target. Use SVG first. Benchmark the default and 100-residue chains and switch to Canvas 2D if SVG misses the performance target.

### Layout — approved Classic HW skeleton

Use the **Classic HW** mockup as the approved visual skeleton: fixed left controls and a fluid workspace to their right. The workspace has two mutually exclusive views, **Simulation** and **Sequence editor**. Reuse `WidgetShell` for the outer controls/workspace layout, with a scoped inner grid for the simulation and its optional right inspection panel; do not leave a permanently reserved information column.

| Region | Simulation view | Sequence editor view |
| --- | --- | --- |
| Header | Title, breadcrumb, short introduction, Teaching/Sandbox mode | Same header and modes |
| Left controls | Preset, solvent, Edit sequence, label toggle, legend; no composition slider | Remains in place; Edit sequence indicates the active view |
| Main workspace | Chain canvas, playback/rewind/restart, energy bar/history | Editor spans the complete workspace and replaces all simulation content, including the bottom playback and energy area |
| Right workspace edge | Optional closable inspection panel | No inspection or other side panel; its area belongs to the editor |
| Below widget | Brief prototype prompts; guided investigations and comparisons in Phase 6 | May remain below; all sequence mutations are performed inside the editor |

#### Inspection expansion and contraction

- Clicking a residue while paused opens a right-hand inspection panel styled like the Classic HW popup/card, **in the layout flow** rather than floating over the chain.
- Opening shrinks the main simulation panel from its right edge to make room. Closing expands it rightward to fill all recovered workspace width, with no empty reserved gutter.
- Animate the inner grid width and panel appearance together; a provisional 250 ms eased transition is appropriate. Keep the left sidebar fixed and preserve simulation positions, energy, time, and paused status. Resize only the viewport/fit transform, never physical coordinates.
- Keep the same inspector open when selecting another residue; update its content without closing/reopening the width transition. Handle interrupted/repeated open/close actions without jumps.
- When another optional side panel is used, it shares this right-side region. The editor always replaces the entire workspace, regardless of which side panel was open.
- Respect reduced-motion preferences by changing layout immediately. At narrower widths, put inspection below the chain instead of squeezing it; at 720 px stack controls/workspace, retaining accessible playback near the chain.

Reuse `OperationField` for labeled input/action rows, `MetricsDisplay` where useful, and established panels, buttons, segmented controls, and callouts. Use a scoped workspace layout rather than changing shared widget behavior globally.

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

Use an extended, straight 2D chain in water with Play prominently available. Typical experiments should be 30–100 residues; enforce 10–100 residues in Sandbox, including after deletions. The extended chain is a teaching starting arrangement, not an atomic all-trans structure.

Show N and C termini and numbered positions. Three-letter labels default on. Toggling them leaves playback, colors, and selection unchanged. Prompt: “Which side chains do you predict will be most exposed to water?”

### Sequence editor — complete workspace replacement

- **Edit sequence** switches the main workspace to a dedicated editor styled after the **Sequence lab primary structure editor**. It is not a modal, left sidebar editor, or drawer underneath the simulation.
- The editor replaces the chain canvas, all playback controls (Play/Rewind/Restart/speed/timeline), internal energy bar/history, and any inspection/other side panel. It spans the combined main-plus-side-panel width while the left controls remain visible.
- Respect the existing pre-run editing rule: once playback has begun, disable Edit sequence with “Restart to edit sequence,” including while paused/rewound. Restart returns to a straight, paused, editable experiment. Do not silently erase a run just to open the editor.
- Use an explicit **Back to simulation** action. Without edits, preserve the experiment. Sequence changes take effect immediately, reset the experiment to time zero/straight geometry, and remain paused on return; no separate Apply button or automatic Play. Keep inspection closed on return.
- Keep view state (`simulation` or `editor`), edit selection, inspector selection, and simulation state separate. The simulation remains paused throughout editing; hidden simulation controls cannot receive focus or commands.

#### Sequence pages and selection

- Show **20 residues per page**, with real three-letter codes, polar/nonpolar colors, and global position numbers. Use the compact tile/bead style from Sequence lab, preferably two rows of ten at desktop widths; reflow on small screens without reducing the page size.
- Provide **Previous 20 / Next 20**, current page, total count, and range such as “Positions 21–40 of 76 · Page 2 of 4.” The last page may contain fewer than 20; disable unavailable page directions. At 100 residues there are five pages.
- Clicking a tile highlights one residue as the editing target; clicking it again or **Clear selection** removes the selection. Editor clicks do not open chemical inspection.
- Drag-to-reorder changes primary sequence only in this editor. Provide a keyboard-accessible reorder alternative and previous/next-page transfer controls so pagination does not prevent movement across a page boundary.
- Paging clears edit selection to prevent unintended changes to offscreen residues. Selection and action helper text must always agree.

#### Amino acid dropdown and actions

- A labeled native dropdown lists all 20 real amino acids as full name plus three-letter code (for example, “Serine (Ser) — polar”). The chosen identity is used for Add and Replace; merely changing the dropdown does not mutate the chain.
- Keep **Add amino acid** and **Delete amino acid** available. Show an additional **Replace selected** button only while one residue is highlighted.

| Action | Nothing highlighted | One residue highlighted |
| --- | --- | --- |
| Add amino acid | Append the dropdown identity to the end | Insert the dropdown identity immediately after the selected residue |
| Delete amino acid | Pop/remove the final residue | Delete the selected residue |
| Replace selected | Hidden/unavailable | Replace only the selected identity with the dropdown identity |

- Show the actual target in helper text: “Append to end,” “Delete last residue (76),” “Insert after residue 12,” or “Replace residue 12.”
- Following a selected insertion, select the new residue and show its page. For an unselected append, keep selection empty and navigate to the appended residue's page. Clear selection after deletion and clamp the page to a valid remaining page. Replacement retains selection. Renumber global positions after all structural edits.
- Enforce the 100-residue cap for Add; disable deletion at 10 residues. Offer undo for sequence changes; never type/import raw sequence text.

#### Polar:nonpolar composition — editor only

- Move the composition slider entirely into the editor, in the lower action/control area that replaces the simulation playback and energy region. There is no editable composition slider in the main simulation view or persistent left controls.
- The slider sets a target percentage of polar residues, including charged residues. Display actual integer counts and the achieved ratio after rounding.
- A slider adjustment regenerates the **whole sequence at its current length**, not only the visible 20 residues. Coalesce rapid input events as needed, preserve real amino acid identities, reset selection and paging to the first page, and leave a new straight-chain experiment paused for return to simulation.
- Explain clearly that the slider replaces the current sequence. Preserve undo, avoid a separate Apply step, and never autoplay. Individual edits also update the displayed achieved composition.
- Offer **Shuffle order, keep composition** inside the editor to teach why order matters.
- Changes to a real teaching sequence create a labeled Sandbox variant and invalidate the original native-reference claim. Synthetic sequences contain real amino acids but need not be naturally occurring proteins. Validated teaching mutation comparisons must also use the editor, not a separate mutation form under the simulation.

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

- While paused at the beginning, midway, or end, a normal Simulation bead click opens inspection directly. In the separate editor, tile clicks select edit targets instead; the chain view and inspector are absent. A pointer movement threshold distinguishes spatial dragging from clicking. Do not require double-click as the primary inspection path.
- Show name, one-/three-letter codes, category, charge assumptions, side-chain explanation, and an accurate 2D chemical drawing.
- Show the specific amino acid's accurate 2D structure alongside the paused chain, with the amino group, carboxyl group, central (alpha) carbon, and actual R group clearly labeled. The diagram and explanatory labels should sit side by side where space permits.
- Label the complete amino-acid drawing as a free-amino-acid reference: internal peptide residues have linked amino/carboxyl groups rather than free terminal groups. Include a small peptide-linkage explanation or optional residue view without obscuring the requested complete amino acid.
- Use locally bundled, reviewed SVG chemical diagrams and a textual description. Retain stereochemistry, glycine's lack of a chiral center, and proline's ring correctly.
- Inspection opens only in the paused Simulation view, in the confirmed right-hand in-flow popup-style panel. Closing keeps the experiment paused and animates the simulation rightward; opening reverses that animation. Do not use a dimmed page overlay or a modal that obscures the chain.
- Provide a conspicuous Close button and Escape dismissal, a named complementary region, and an accessible focus path. Return focus to the triggering residue when dismissed. Do not trap focus, set `aria-modal`, or lock page scrolling for this nonmodal panel.
- Editor selection is independent of inspection; opening the editor closes/hides every side panel and removes its controls from tab order. Clicking another bead in Simulation changes the existing inspector content. Avoid global outside-click dismissal that conflicts with picking residues or playback.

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

Select a real 30–100-residue polypeptide with a documented aqueous reference, full primary sequence, experimental source, and a defensible planar mapping. Evaluate chicken villin HP36 (PDB 1VII) first. The deposited 36-residue construct includes an N-terminal methionine beyond the natural 35-residue subdomain. The solution NMR experiment reports pH 3.7 and 303 K. Document the experimental conditions, verify the construct and chemistry, and test the planar mapping before selecting it as the default. [Structure](https://www.rcsb.org/structure/1VII) · [Experimental conditions](https://www.rcsb.org/experimental/1VII) · [Construct comparison](https://pmc.ncbi.nlm.nih.gov/articles/PMC2373478/). Do not choose a shorter peptide or an isolated motif solely to simplify convergence.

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

Use brief contextual prompts in the phases 1–4 prototype. In Phase 6, add one in-session baseline comparison and an optional **Predict → Test → Explain** flow while keeping free exploration available.

1. **Water and side chains:** predict which residues become exposed; compare exposure before and after folding.
2. **Composition versus order:** compare equal-composition sequences with different arrangements. Ask why they differ.
3. **Solvent switch:** pause halfway, predict the effect, switch solvent, then resume. Repeat with an immediate switch during playback.
4. **Perturb and recover:** move a residue outward, observe the energy change, release, and watch relaxation.
5. **Small changes, large effects (main investigation):** save a baseline, restart, replace one residue or reorder a small segment, then compare new runs. Include a validated disruptive example and a tolerated change. Explain that a mutation may change structure or stability, but a large effect is not inevitable; arbitrary edits move to Sandbox.
6. **Similar endpoint, different paths:** rerun the unchanged teaching example with different noise seeds, compare convergence, and explain the reference-informed model and 2D limitations.

Use short contextual gold-bordered callouts, expandable “Why?” explanations, and optional force/exposure overlays, off by default. Explain nonpolar clustering through reduced unfavorable solvent exposure. Do not assign an unfolding score merely from the polar fraction.

Save a baseline snapshot and metrics for comparison. Show shared scales and event markers; avoid misleading direct energy comparisons between different sequences or solvent Hamiltonians. Offer reflection prompts and qualitative feedback without requiring student accounts.

## 9. Proposed file organization

```text
app/src/widgets/chem/protein-folding/
  index.tsx                   # page, shared shell, experiment orchestration
  types.ts                    # experiment, residue, event, worker types
  data/amino-acids.ts          # reviewed identity/chemistry registry
  data/presets.ts              # sequences, seeds, lessons, reference provenance
  assets/amino-acids/*.svg     # locally bundled 2D chemistry diagrams
  components/                 # sidebar, workspace switch, animated inspector, editor/pager, playback, energy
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

**Build:** route/card, approved Classic HW controls/workspace shell, animated optional right inspection region, full-workspace editor routing, responsive static 2D chain, initial paused state, Teaching/Sandbox controls, real default sequence candidate, color legend, typed amino acid registry draft, interaction/state specification, and documented planar physics candidates. Verify the live `/admin` appearance when browser access is available.

**Exit:** the page matches shared HW components in desktop Chrome and at narrow widths; all 20 identities and classifications have a review checklist; the learner can identify sequence, solvent, Play, and energy regions. No unsupported native-fold claims appear.

### Phase 2 — physics prototype and feasibility decision

**Build:** standalone fixed-step worker simulation, seeded perturbations, bonded geometry, excluded volume, solvent exposure terms, force/energy consistency checks, and a diagnostic view. Evaluate planar representations at 10, 30, the reference candidate length, and 100 residues; investigate symmetry, self-crossing, metastability, planar reference mapping, and nonpolar-solvent behavior.

**Exit:** mixed chains across the 30–100-residue target range exhibit qualitative water-driven nonpolar burial without center attraction; dynamics remain finite, connected, and reproducible across the 10–100-residue editing range; a solvent switch changes forces without resetting geometry. Record selected model, sources, timestep, validity limits, and browser performance. If these criteria fail, revise the model before building more UI around it.

### Phase 3 — experiment editing and reliable playback

**Build:** editor takeover of the main-plus-side-panel workspace, 20-residue pagination and global numbering, explicit selection/clear-selection, all-20-amino-acid dropdown, target-aware append/insert/pop/delete and conditional Replace selected, cross-page reorder, editor-only whole-sequence ratio regeneration, undo, Back to simulation, 10–100-residue limits, pre-run editing lock, real-sequence presets, Play/Pause/Resume, speed, Rewind/Restart/New trial/Replay, checkpoint/history restoration, labels, and N/C termini.

**Exit:** editor and Simulation are mutually exclusive; 20-residue paging, target-aware actions, and last-page clamping work; ratio controls appear only in the editor; Back to simulation shows a straight paused chain after edits; sequence editing is unavailable after Play until Restart; rewind restores geometry, energy, and continuation state; branching is correct; recorded replay matches within a documented tolerance in desktop Chrome; Pause/Resume preserves state; speed/frame rate do not change a recorded trajectory; labels never alter physics or category colors. No typed entry or single-step control exists.

### Phase 4 — direct manipulation and live environment changes

**Build:** residue dragging with constraints, keyboard movement, separation of planar movement from sequence reordering, water/nonpolar switching in every relevant state, event logging, undoable pre-run geometry edits, and stale-worker-message protection.

**Exit:** drag works initially and halfway through playback without broken connectivity; paused solvent changes leave time frozen; running switches preserve the current chain; repeated solvent switches adapt without restart; replay reproduces recorded interventions.

### Phase 5 — teaching convergence and mutation demonstrations

**Build:** complete the validated planar interaction model, justified residue-specific parameters, a sourced real 30–100-residue default, an explicitly reference-informed Teaching mode, and Sandbox mode. Prepare validated disruptive/tolerated mutation comparisons. Evaluate similar endpoints across different thermal pathways without claiming 3D structure prediction.

**Exit:** core/surface metrics, geometry, and energetic behavior pass documented validation; the curated reference lesson meets declared planar contact/shape criteria across the tested starts. Unsupported mutations/solvents invalidate native claims. If reliable reference folding is not achieved, this phase remains incomplete; do not relabel a generic collapsed state as native.

### Phase 6 — energy, structures, and guided teaching

**Build:** internal/solvent/effective energy readouts, signed bar and history, exposure metrics, intervention markers, all 20 reviewed chemical diagrams, paused click-to-inspect right panel with labeled chemical groups, easy dismissal, smooth expand/contract behavior, and preserved simulation coordinates, baseline comparisons, and Predict/Test/Explain investigations.

**Exit:** plots match worker calculations; different energy quantities and units are explained; solvent changes have explicit comparison boundaries; every residue can be inspected; guided activities connect observed changes to sequence and environment.

### Phase 7 — accessibility, performance, and release validation

**Build:** keyboard/screen-reader alternatives, reduced-motion support, small-screen refinements, offline core assets, 2D renderer/worker failure handling, numerical recovery, and final science/UI review.

**Exit:** meaningful physics/state tests pass, application build passes, feature lint issues are resolved, and manual acceptance checks below pass. Target responsive interaction and 30+ rendered fps in desktop Chrome on representative school hardware at the validated default chain length; lower rendering detail before compromising numerical stability. Record tested device/browser/chain limits.

**First milestone:** phases 1–4 provide an exploratory prototype. Review the Phase 2 feasibility results before committing to a classroom release date. The full classroom experience includes phases 5–7. Publishing or deployment is a separate action after implementation review.

## 11. Verification and acceptance checklist

### Numerical and state tests

- Finite-difference gradients agree with implemented forces away from singularities; forces and energy share equations and parameter versions.
- Bond lengths, steric separation, and numerical stability stay within documented tolerances across supported lengths and solvent switches.
- A finite-temperature Langevin run is not tested for strict energy conservation or monotonically decreasing energy. Use an isolated deterministic case for appropriate integrator diagnostics.
- Identical starting state and seed reproduce trajectories; pause/resume and speed changes match an uninterrupted run at equal step counts.
- Checkpoint restoration includes PRNG/integrator state; recorded interventions replay in order; stale worker snapshots are ignored.
- Editor state tests cover selected versus unselected actions, deletion/insertion at page boundaries, 100-residue limits, dropdown changes without mutation, whole-chain ratio regeneration, and the post-Play editing lock. Check that Delete is disabled at 10 residues.
- Workspace layout changes preserve simulation state and coordinates; hidden editor/inspection controls cannot dispatch operations.
- Exposure/energy functions behave sensibly for isolated and buried residues, all-polar/all-nonpolar chains, charged groups, Gly/Pro geometry, and out-of-range input.
- For selected test sequences, validate exposure trends over a trial set rather than asserting every polar residue must be outside.

### Manual acceptance scenarios

- [ ] Open the widget: an extended connected chain is visible and remains paused.
- [ ] Open Teaching mode with a named real 30–100-residue aqueous reference; Sandbox is separately available.
- [ ] The main simulation sidebar has no polar:nonpolar slider; composition is editable only inside the sequence editor.
- [ ] Clicking Edit sequence before Play replaces the canvas, every side panel, playback toolbar, and energy/history area; left controls remain.
- [ ] Show 20 numbered residues per editor page; Previous/Next reaches the last partial page and all five pages at 100 residues.
- [ ] With no selection, Add appends and Delete pops the final residue using the dropdown identity for Add.
- [ ] With selection, Add inserts immediately after it, Delete removes it, and conditional Replace selected uses the dropdown identity.
- [ ] Paging clears edit selection; insertion/deletion correctly updates numbers, visible page, selection, and counts, including page boundaries.
- [ ] Drag/keyboard reorder works across page boundaries.
- [ ] Ratio regeneration replaces the complete sequence at current length and clears selection, not just the current 20-residue page; undo is available.
- [ ] Back to simulation after an edit returns to a straight paused chain without Apply or autoplay, with inspection closed.
- [ ] Replace, drag-to-reorder, add, and remove residues before a run; enforce the 10–100-residue limits.
- [ ] After Play, sequence edits remain disabled even when paused/rewound; solvent switching remains enabled. Restart restores editing.
- [ ] Typed sequence input and single-step playback are absent.
- [ ] Toggle three-letter labels repeatedly: polar/nonpolar colors and residue selection persist.
- [ ] Play, pause halfway, inspect a residue, and resume from the same geometry.
- [ ] Drag before Play and midway through a run; no residue detaches and no sequence order changes.
- [ ] Switch water → nonpolar while running: time continues, geometry stays continuous, and subsequent motion adapts.
- [ ] Switch solvent while paused: the energy and environment update, while positions/time stay fixed until resumed.
- [ ] Switch back to water and observe relaxation without a forced return to the original shape.
- [ ] While paused, clicking a bead opens the right inspector with labeled amino/carboxyl groups, alpha carbon, and actual R group.
- [ ] Opening inspection smoothly shrinks the simulation from the right; closing expands it to fill the freed area. No reserved gutter, reset, coordinate changes, or unintended playback.
- [ ] Rapid open/close and switching inspected residues avoid layout jumps; reduced-motion settings remove the transition; narrow layouts stack cleanly.
- [ ] The editor takes the whole workspace even when inspection or another side panel was open; hidden side panels are inaccessible until Simulation returns.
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

### Confirmed layout refinement

Use the Classic HW skeleton. Closing the right inspection panel smoothly expands the simulation to the right; opening inspection reverses that layout transition. Edit sequence replaces the complete simulation/side-panel/playback/energy workspace with a Sequence lab-style editor. Show 20 residues per page with Previous/Next navigation. Add/Delete append/pop when unselected and insert-after/delete-target when selected; selection reveals Replace selected. A dropdown chooses the specific identity for Add/Replace. The composition slider exists only in the editor, in its lower action area. Keep pre-run sequence editing and explicit return to a paused simulation.

### Confirmed prototype defaults and remaining evidence

- Temporarily pause physics during a running drag and resume only if it was running. Label toggles leave playback uninterrupted. Start with labels on and optional overlays off. Lead with internal potential energy and show the effective model energy alongside it.
- Use Water and Nonpolar model solvent. Defer named solvents, continuous polarity, extra environmental controls, and permanent pinning. Comparison stays within the current session in Phase 6. Persistence, export, and sharing are later work.
- Identify a scientific reviewer early. Use OpenStax to check classroom explanations and source the individual amino-acid structures. Review the reference and model assumptions before Phase 5 and the student-facing claims before release. Phase 2 still needs to establish viable parameters, a valid planar mapping, and a representative hardware benchmark. Set contact, shape, and convergence criteria before making native-reference claims.
- Verify the live HW style guide when access is available. Use the local style guide and repository styles for the desktop mockup review.

Optional after the required release: advanced temperature/ionic-strength controls with validated parameter ranges, permanent pinning, side-by-side replay, exported experiment JSON, contact maps, richer atomic views, teacher-authored presets, and an explicitly separate aggregation lesson. These must not delay the core solvent, manipulation, structure-inspection, and playback features.

## Approved visual direction and revised mockups

Review these two desktop Chrome previews before starting widget implementation. Both use the local LearnHW styles and shared components. The sample chain, geometry, and energy values are illustrative.

- [Paused simulation with residue inspection](work/mockups/learnhw-simulation-v3.png)
- [Full-workspace sequence editor](work/mockups/learnhw-editor-v3.png)

Prior references record the approved layout and the earlier visual exploration.

- `work/mockups/classic-hw-simulation-v2.png`: approved Classic HW shell with optional right inspection and no main-menu composition slider.
- `work/mockups/classic-hw-editor-v2.png`: full-workspace editor, paged sequence, selected insertion/deletion/replacement, and editor-only composition controls.
- `work/mockups/classic-refinement-prompts.txt`: exact prompts and reference roles used with the built-in image-generation tool.

These are static design references, not functioning physics or animation. The explicit behavior and accessibility requirements in this plan govern implementation; a screenshot cannot demonstrate the expand/contract transition. Earlier four-way mockups are exploratory alternatives superseded by this selected direction.

## References and implementation evidence

- [Requested HW style guide](https://learn.hw.com/admin): live retrieval unavailable in this planning session; use local guide source and user-supplied specification, then visually verify during implementation.
- Local style evidence: `app/src/admin/StyleGuide.tsx`, `app/src/components/widget.tsx`, `app/src/components/icons.tsx`, `app/src/index.css`, and `app/src/secondary.css`.
- [Sharma et al., A Coarse-Grained Protein Model in a Water-like Solvent (2013)](https://www.nature.com/articles/srep01841): model tradeoffs and the distinction between hydrophobic collapse and full protein structure.
- [Bereau and Deserno, Generic coarse-grained model for protein folding and aggregation (2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3910140/): precedent for richer coarse-grained folding models; research reference, not an adopted/validated engine.
- [OpenStax Biology 2e: Proteins](https://openstax.org/books/biology-2e/pages/3-4-proteins): classroom review of amino acids, peptide bonds, and protein structure.
- Planned chemistry/reference-data sources to verify during implementation: [PubChem](https://pubchem.ncbi.nlm.nih.gov/) and [RCSB Protein Data Bank](https://www.rcsb.org/). Specific compound records, structure accessions, licenses, and parameter provenance must be recorded when selected.
