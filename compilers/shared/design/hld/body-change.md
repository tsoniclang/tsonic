# Moving the four writers to typed bodies

[Interface](bodies.md#2-interface) · [One page for all four writers](body-page.md) · [Examples and limits](body-examples.md)

## 1. Size of the change

Planning inventory at `4037e32cee`. Physical lines in each compiler's `src/**/*.ts`, excluding tests, runtime and design. Each line counts once. **Stay** means outside the identified work. **Change** counts the remaining lines of files needing adaptation, including unchanged lines in those files. **Go** counts specific obsolete implementations. Percentages use the current size of that row. They are rounded independently. This measures exposure. It cannot predict the eventual diff.

| Compiler | Current | Stay | Change | Go | Estimated new lines |
| --- | ---: | ---: | ---: | ---: | ---: |
| Shared | 171,163 | 145,842 (85.2%) | 22,748 (13.3%) | 2,573 (1.5%) | 3,500–5,500 (2.0–3.2%) |
| Rust | 23,934 | 9,782 (40.9%) | 13,587 (56.8%) | 565 (2.4%) | 2,000–3,500 (8.4–14.6%) |
| C# | 23,694 | 9,314 (39.3%) | 13,933 (58.8%) | 447 (1.9%) | 1,800–3,200 (7.6–13.5%) |
| JavaScript | 20,593 | 5,779 (28.1%) | 14,418 (70.0%) | 396 (1.9%) | 1,600–3,000 (7.8–14.6%) |
| Mojo | 31,639 | 6,322 (20.0%) | 25,033 (79.1%) | 284 (0.9%) | 2,800–4,800 (8.8–15.2%) |

New lines estimate new logic, excluding mechanical edits. Allow roughly 1–1.5 thousand shared lines for structure and links, 1–2 thousand for closure and coverage and 1.5–2 thousand for selected uses, exits and delivery. For writers allow about a quarter to a half of the present body, frame, control, slot and release code for new traversal and cleanup, with extra work for independent lifetime and call handling. Re-estimate from the measured shared implementation before planning the writers. No net size saving is assumed.

| Part | Stays | Changes | Goes |
| --- | --- | --- | --- |
| Shared | Binding, type rules, proof and evaluation semantics | Capture typed children before expansion, carry links through closure and attach selected facts | Read reconstruction, operation-shaped writer API and route grouping by instruction |
| Rust | Native types, arithmetic, ABI, safe runtime | Tree visitor, borrow scopes, explicit fallible ends and held results | Search for choices, stable arms, scalar suffixes, stores and saved indices |
| C# | CLR layout, native calls and exception support | Locals, protected transfers, iterator and async emission | Scalar-exit reconstruction and placement searches |
| JavaScript | Representation, numeric helpers, native bindings | Expression order, lexical scope, finalizers and producer close | Literal, induction and immediate-successor searches and suffix comparison |
| Mojo | Value layout, providers, typed runtime and device primitives | Ownership intervals, frames, device expressions and errors | Literal recovery, late placement and operation-based mention and level tables |

Count affected target files by imports of core bodies, operations or storage and program reads, outline, body list or control, plus the body, routine, module, operations, slots, frame, control and release emitters. Shared changes concentrate in typing and lowering (11,755 lines exposed), closure and proof storage (4,379), program delivery (5,980) and other callers (634). Keep selection and native implementation work independent of the body reader. Replace affected readers at their owner, including indirect readers in layout and selection.

## 2. Tests

Keep the original sources, expected answers, refusals, locations, execution order and performance obligations. In particular retain the shared syntax, type, verification, evaluation, failure and ownership cases, comparison programs, target clients, provider tests, native runtime tests and self-builds. Keep the independent trace oracles, including those currently invoked by a test of a step query.

Replace only assertions tied to removed representations. In shared this includes `test/program/nesting.test.mjs`, placement helpers under `test/verify/random`, the operation clients for construction, pattern and selection, and the import list in `test/architecture/target-reads.mjs`. Port the same inputs to assertions on observation, handoff, backing, branch order and exit coverage. Keep negative tests by corrupting each new link separately. Preserve internal proof-row tests where the verifier still uses those rows.

In target output tests replace temporary numbers, operation positions, label counts, repeated failure blocks and old storage spellings. Keep assertions about call count, checked arithmetic, aliases, native loops, single execution of ends, original sites and absence of unsafe storage. Require the [size checks](body-examples.md#4-size-tests) and trace checks together. An expected failure or an entire suite cannot disappear with a printer assertion.

## 3. Private operations and retained memory

Keep the proof form private. `lowering` builds it. `instances`, `program/templates` and `program/applications` substitute and renumber it. `verify` checks moves, loans, occupancy, effect and departure paths. `evaluate/control` and `evaluate/operations` execute verified compile-time bodies and charge each operation. `program/search`, `program/assembly`, `program/loans` and `program/targets/selection` still need reached calls, support, device checks, suppliers, live sets and ends. Keep the shared walker, frame containment, immediate delivery, guard changes, remaining parts, reaching writes and failed-end continuations. No entire operation family is writer-only.

| Old implementation | Gross retirement | Where its necessary information goes |
| --- | ---: | --- |
| `program/reads` | 2,061 of 2,061 (100%) | Keep the typed selection, loop test, field order and pattern intervals. Record observations, original places and supporting conversions forward. Migrate `program/loans/sources.ts` before removing its use of nesting. |
| `program/targets` | 360 of 5,686 (6.3%) | Replace control cases and regions (213), storage range recognition (122) and the forwarded-loop pattern (25). Keep scope entries, stable arm intervals, simultaneous activation, direct backing and relay proofs on their actual owners. |
| `core/bodies` | 146 of 3,184 (4.6%) | Remove `ElementUses.following` and its helpers (130) and `Verified.request` (16). Attach the bound to the correct access and the request to its traversal. |
| `core/operations` | 6 of 1,368 (0.4%) | Move `Bound.acknowledged` and the emission-only `check(test)` decision to the typed access. Keep index, length, comparison and possible failure in the proof. Test mode never weakens verification. |

This retires the old fields and queries, including `At.here`, `At.original`, `via`, `Region.first/after` and instruction-indexed starts **at the writer boundary**. Internal proof starts remain. Shared supplies the actual observation, support and crossed scopes. Replacing accesses to a fact cannot remove its guarantee.

**Memory.** Keeping the full typing arenas is expensive. A Node 26.13.1 probe kept each distinct `TypedRows` reaching lowering alive through checking, retained the result, then released just those extra references. With 1,000 separately declared copies of `sum` and the reader schema, three differences in heap plus array buffers after forced collection were 15.3, 24.6 and 15.4 MiB. This is a retention experiment, with GC noise. It measures neither peak resident memory nor a production build.

Keep compact executable rows only. For scale, the same sample had 16,182 typed statements and expressions, 1,019 bodies, 3,039 locals and 28,173 proof operations. A sizing model with five 32-bit words per node, one per child edge, three per binding and two per operation link gives about 631 KiB for those columns, assuming one tree per body. It excludes variable payloads, additional occurrences, allocation overhead, instance substitutions and native output. Reuse existing types, proofs and literals. Share immutable child structure across instances. Release the typing scratch data after projection. Keep closed rows for the lifetime of the program and selections using them. Do not pin source or inspection arenas. Before cutover compare peak RSS, retained bytes and elapsed time on identical check, single-target build, repeated generic applications and self-build inputs. Report both the absolute increase and percentage.

## 4. Shared first

Start from the same revision of `claude/typed-bodies`. The [five reads](bodies.md#2-interface) and the row types below are the handoff. Paths are relative to `compilers/shared/src` with the same paths under `design/lld`. Each part describes its own decisions and signatures in the LLD first. Review each part and then review all three together for missing owners, incompatible handoffs and unused answers. Start implementation together only after the joint review. Cite that section in every implementation commit. Keep the design, source and owner tests together for review. A change to the interface goes through its owner once.

### Boundaries and integration order

1. **Ada — interface and review.** Publish the [entry](../lld/program/targets/selection/selection.ts), [body](../lld/program/targets/control/bodies.ts), shared rows and import rules before the three implementations. Own `design/HLD.md`, `design/hld`, the crossing tests in `test/program/bodies` and the boundary checks in `test/architecture`. The following three parts can now proceed in parallel on separate branches. Each owns the implementation of the files listed for it, including their corresponding LLD. Review changes to the handoff before any consumer follows them.
2. **Theo — formation.** Own `typing/`, `lowering/` and `core/bodies/{body,builder,structure,statements,expressions,links}.ts`, with the typing and lowering tests. Put [Structure](../lld/core/bodies/links.ts) on BodyRows and carry it into Body. Its [references](../lld/core/bodies/structure.ts) identify evaluations, bindings, scopes and points. Instantiate [StatementKind](../lld/core/bodies/statements.ts) with Child and Pause and [ExpressionKind](../lld/core/bodies/expressions.ts) with Child, private Target and Pause. Preserve open operator operands until substitution. Record each Link by operation at creation, including generated bodies, implicit calls and empty children. Hand Tara the complete body with its links. Test effectful case labels, repeated projections, arrows and generated field order.
3. **Tara — closure.** Own `instances/`, `program/{templates,applications}/` and `core/bodies/function.ts`, with their instance and application tests. Take the same Structure through relocation in the existing passes. Hand Iris a closed Body with fresh owner and fully remapped Structure. Identity instantiation must obey the same contract. Translate types, targets, bindings, pauses and phase positions together. Discard erased alternatives, bind inserted operations at their actual uses and remap all cloned sites. Test one-to-zero, one-to-many and repeated expansions. No template proof can certify a closed instance.
4. **Iris — selected facts.** Own `verify/`, `core/bodies/{verified,release,uses}.ts`, `program/{assembly,search,rows,loans,reads,targets}/` and corresponding verification, loan and selection tests. Join closed Link points to verified uses, exits and storage. Supply [Use, Event, Departure and Suspension](../lld/program/targets/control/events.ts), substitute Use, Invocation and Suspension into the same child shapes, and project [Cleanup](../lld/program/targets/control/cleanup.ts). Reject unmatched facts before returning a selection. Move the last internal loan consumer before retiring obsolete read machinery in the final shared integration. Keep evaluate on the existing steps. Only necessary import edits belong there. Preserve the remaining proof operations. No target-side reconstruction.

Integrate formation, closure and selected facts in that order after review of each diff against its LLD. Ada checks every integration and the combined shared gates. No parallel edits to another part's rows. The implementation of the old targets stays at its previous revision throughout this stage. No compatibility path or shadow reader.

### Proving shared alone

* Compare the **complete** selected structures of `sum`, `longest`, [`retire`](body-examples.md#3-retiring-the-broker), [`save(load(a), parse(b))` and the indexed wait](body-examples.md#1-two-calls-that-need-bindings) with reviewed readable text. Use deterministic local names in first-use order and expand each reachable row once. Show the signature, all children, binding rights, observations, events by context, skipped and impossible paths, supports, wait states, projected entries, guard changes, failed successors and arrivals. Print shared references consistently. Compare the whole text, without truncation, pattern matching or updating expectations from the run.
* Run [§3, step 5](bodies.md#3-build-the-correspondence-forwards) before publication across the whole shared corpus and libraries. Record selected body and domain counts per input, including generated bodies and library entry roots. Exercise every admitted domain and the existing refusal expectations. Missing roots, an unexpectedly empty selection, stale stamps, a missing or duplicate link, a reversed handoff or a missing failure context fail the gate. Mutate each class of evidence independently and require rejection.
* In the tests only, walk the five reads with a small executor. Drive it and the private verified-step walk independently with identical explicit input values, branch results, faults and scheduling choices. Compare ordered semantic events and final results, including selected sites, observations, consumption, handoff, entry snapshots, changes, end order, resumed positions and surviving payloads. The tree side has no access to Link or operation numbers. The step side follows the existing verification controls without consulting typed children. Independently assert expected outcomes for the two calls and broker failures so agreement alone cannot bless an error. Include repeated iterations, short circuit, failed prefixes, failed replacement, two failing ends, caught cleanup failure, ready and suspended waits and close before and after first delivery.
* Preserve shared design correspondence, dependency checks, positive and refusal tests, and the memory comparison above. Keep the [function length checks](body-examples.md#4-size-tests) for actual writer output later. They cannot be proved with sketches.

**Pause after shared.** Report the revision, cases, counts, discrepancies, resource measurements and uncovered obligations. No writer implementation, Rust trial or writer build belongs to this stage. Resume only on a new instruction.
