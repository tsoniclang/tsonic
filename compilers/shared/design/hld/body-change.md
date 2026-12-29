# Moving the four writers to typed bodies

[Interface](bodies.md#2-interface) · [Examples and limits](body-examples.md)

## 1. Size of the change

Planning inventory at `4037e32cee`. Physical lines in each compiler's `src/**/*.ts`, excluding tests, runtime and design. Each line counts once. **Stay** means outside the identified work. **Change** counts the remaining lines of files needing adaptation, including unchanged lines in those files. **Go** counts specific obsolete implementations. Percentages use the current size of that row. They are rounded independently. This measures exposure. It cannot predict the eventual diff.

| Compiler | Current | Stay | Change | Go | Estimated new lines |
| --- | ---: | ---: | ---: | ---: | ---: |
| Shared | 171,163 | 145,842 (85.2%) | 22,748 (13.3%) | 2,573 (1.5%) | 3,500–5,500 (2.0–3.2%) |
| Rust | 23,934 | 9,782 (40.9%) | 13,587 (56.8%) | 565 (2.4%) | 2,000–3,500 (8.4–14.6%) |
| C# | 23,694 | 9,314 (39.3%) | 13,933 (58.8%) | 447 (1.9%) | 1,800–3,200 (7.6–13.5%) |
| JavaScript | 20,593 | 5,779 (28.1%) | 14,418 (70.0%) | 396 (1.9%) | 1,600–3,000 (7.8–14.6%) |
| Mojo | 31,639 | 6,322 (20.0%) | 25,033 (79.1%) | 284 (0.9%) | 2,800–4,800 (8.8–15.2%) |

New lines estimate new logic, excluding mechanical edits. Allow roughly 1–1.5 thousand shared lines for structure and links, 1–2 thousand for closure and coverage and 1.5–2 thousand for selected uses, exits and delivery. For writers allow about a quarter to a half of the present body, frame, control, slot and release code for new traversal and cleanup, with extra work for independent lifetime and call handling. Re-estimate from the Rust proof. No net size saving is assumed.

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

## 4. Order of work

1. Review the [interface](bodies.md#2-interface) and [examples](body-examples.md) before code. Specify closed signatures and the import boundary first. Preserve switches at typing, record ownership of events during lowering, remap in substitution, then check coverage and project uses and cleanup. Include generated clone bodies and closure captures from the start.
2. Prove Rust on the smallest complete selected programs. First run Account, sum and longest through the installed library path. Then select the real broker shutdown and run the actual retire body with controlled callbacks, exercising success, failed registration, callbacks and both end failures. Include every reached dependency, including generated and waiting bodies. No handwritten replacement for a dependency, partial emission or old step fallback. Compare traces, counts and memory. The [Rust sketch](body-examples.md#3-retiring-the-broker) occupies 85 lines against 626 current lines (86.4% shorter on paper). It abbreviates names and has not been emitted or compiled. Report the rendered result when available.
3. Check the two difficult input cases, failed construction, a generic conversion, close while suspended and a producer with a pending transfer. Finish Rust coverage before accepting this interface for the other targets. If a proof fact is missing, repair its shared owner.
4. Move C#, JavaScript and Mojo to the same interface. Keep unconverted writers on the pre-change revision during development. Integrate the shared change and four converted writers together. Retire superseded readers and imports, run the dependency checks, then compare the existing suites and size cases on all four targets. Never ship two body interfaces.
