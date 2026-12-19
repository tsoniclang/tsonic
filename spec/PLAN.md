# Tsonic frontend delivery plan

**Phase 1 defines the contract. Implementation starts at 2.1.** Each subsequent checkpoint requires its own evidence. The specification is not an implementation result. [Architecture](HLD.md) · [Language and G0–G5](LANGUAGE.md) · [Evidence](AUDIT.md) · [Contracts](LLD.md) · [Checker](CHECKER.md) · [Acceptance cases](TESTING.md).

## 1. Architecture and specification

| Item | Decision and review evidence |
| --- | --- |
| 1.1 Language | G0–G5 are a source language, not postcheck annotations. G3 includes value-indexed types, computed shapes **and** bounded-index refinement, not arbitrary proofs. G5 is limited to named constructors over ordinary type slots. |
| 1.2 JavaScript coupling | Audit the entire route, not just `Emit`. Project selection, binding, grammar, class initialization, diagnostics, directives, type identity and actual output transforms have distinct owners. Executed controls in [Audit](AUDIT.md). |
| 1.3 Upstream evolution | [LLD section 2](LLD.md#2-compiler-integration): one pinned input, narrow compiler-source integration, TS language algorithms, explicit regeneration and independent parity checks. Feasibility is tested first, not assumed. |
| 1.4 Typed output | [LLD section 3](LLD.md#3-one-program-many-checked-uses): actual tree, bound declarations, program-owned contexts, typed decisions and open requirements. No executable IR. |
| 1.5 Backend boundary | [HLD](HLD.md#backend-boundary): separate checked input from destination options. JavaScript is the first target, not a default path. No emitter implementation in the frontend. |
| 1.6 Host | Keep request and outcome ownership. Replace the private marker inventory with real definitions and checked uses, explicitly disposition every family below. |
| 1.7 Delivery | Ordered checkpoints, independent evidence, acceptance pairs and stop conditions below. Review current and new source decisions together before implementing. |

### What a review must establish

- Trace a decision from its owner to the caller that relies on it. Check the smallest pair of programs that should get different answers. A reviewer’s assertion, TypeScript acceptance or successful emission is not evidence of the Tsonic answer.
- Compare the rule, implementation boundary and [acceptance cases](TESTING.md). For example, a failed call can leave a changed reference but not an installed output. A compiler that reports only “may write” has not supplied the required result.
- Check the cost and scope of every change. Maintain one checker in TSTS, leave the Microsoft checkout pristine and keep GoToTS generic. No hidden runtime check, alternative source path or backend dependency may compensate for a missing decision.
- Record observed behavior separately from required behavior and unresolved feasibility. If a counterexample survives, correct its owner, update the affected cases and repeat the check. A failed engineering gate still blocks its dependent work.

## 2. Foundations — first frontend checks

Work in dependency order. These are coherent source changes with tests, not parallel products or long-lived compatibility bridges. Do not expose a second Host entry while converting its existing callers. Stages are development checkpoints, not partial language releases. An unavailable required distinction must be reported as such, never silently checked under the wrong rules.

| Order | Owner and required change | Exit evidence |
| --- | --- | --- |
| 2.1 | TSTS assembly: capture pristine controls; bind both pristine and effective source at the existing snapshot owner. Check actual Go and TS closure, generated ABI, bootstrap and reviewed replacement selection. Move the maintained bootstrap clients to the existing classification query before withdrawing the field from their build input. | B01 and stock B02. Exercise the pinned seed and rebuilt SDK on the same maintained clients. No dirty gitlink, generated edit, unselected file or changed differential oracle. |
| 2.2 | TSTS project and checker: connect the internal entry before resolution. Carry actual native identity and fit through inference, overload selection and multiple contexts. Issue program references instead of exposing internals; remove the direct field and update declaration and client controls together. | B03–B04 at the SDK, P05 reference tests and B02 alternating scalar sessions. Compare the registered TS alias with the native declaration and exercise both program and file readers. Stop for review if structural integration, identity, client closure or clean replay fails. Do not switch Host yet. |
| 2.3 | TSTS source language: separate project, declaration, scope, grammar, initialization, module and diagnostic decisions in the audit. Establish the common rules for truthful callable contracts, stable narrowing, ordinary array accesses and inherited stops. | P01–P16 and D05 on ordinary inputs at the SDK. Include suppression, shadowing, crossed session and wider-method negatives. Only run cases whose producers exist; enforce the rule below. |
| 2.4 | TSTS interaction test: exercise actual effect-sensitive static selection and caller-visible borrow substitution through failure. Build the relevant operations in their final owners; no prototype or second checker. | E06 and O08 direct pairs below. Require real source and reader evidence before committing to the Host transition. |
| 2.5 | Host: replace delegation and private family contracts in one change, including public declarations, callers, tests and import policy. No new runtime service. | Repeat 2.2–2.4 through Host with the same observations and X02 for the implemented operations. No alternate route to ordinary TS. |

**Scope at cutover.** Every admitted program must be fully checked. An unfinished producer blocks a request that needs it; never assume an empty effect, harmless call, copyable type, checked access or erased extension. Test that stop at first exposure, then replace it with the real positive and negative controls as each capability lands. The early checkpoints do not close an ID containing later cases. For example, P15 includes inherited bounds at 2.3 and different expansion causes at 3.5. Record the exact unrun cases. Section 4 has no such deferrals.

### First executable experiment

Use one file importing `int32`, a renamed re-export and the two-overload example in [HLD](HLD.md#why-the-boundary-must-be-here). Verify the checker assigns distinct types before overload ranking, correct type for `identity(a)`, correct declaration despite reversing overloads, and an `int32` addition with a fitted literal. Test an independently exported homonym, forged binding, wrong import role, returning a float and a crossed read. Verify an ordinary TS program before and after with no Tsonic semantics. Rebuild from a clean pin, recheck closure and compare independently.

In that same experiment run `relay` with one original inner call. Check the three answers in both orders and an unrelated context. Verify B04/P02/P05 on real modules: resolving an import must not depend on exposing the underlying file object. Break the binding to a required generated operation and the inclusion of a required TypeScript source separately. Both builds must fail. Resolve the installed declarations using an independent client, not a repository-relative import. The minimum is a **real** representative of the final scalar mechanism, not a production rule for the string `"int32"`. Widen that same machinery in 3.1.

### Interaction before Host transition

1. **Type to choice to effect.** Run the G2 `visit` pair under the real checker. Start with the necessary static operations: singleton type query, conditional type, Boolean static choice and read/write through an alias. Require a cyclic-demand diagnostic only for the circular dependency. In the other case inspect the original stable read and selected arm. Also verify the live template control. No general evaluator or expansion engine is required for these cases.
2. **Write to handler to last use.** Exercise G4 `redirect` with actual distinct owners and a real thrown value. Inspect the destination's changed origin in the valid handler; reversing release and last use must fail for that reason. This requires the actual call, storage, loan and transfer rules for these inputs. It does not require every suspension protocol or location form.
3. **Decision.** If either pair needs a guessed summary, public second pass, extra runtime test or copied tree, stop and revise the design before Host changes. Passing is evidence for those interactions, not the whole language. Keep the cases throughout section 3.

### Host transition inventory

The current entry is `src/index.ts` → `src/check.ts` → `src/project/{request,outcome}.ts`. The declaration-only families do not participate in the actual call. Keep the public concept of checking, not a second authority in private types. Delete superseded declarations and admission code at the Host switch; never keep both contracts. Each source capability below has a destination or explicit exclusion. Future unimplemented operations remain outside executable acceptance.

| Host owner | Destination and tests |
| --- | --- |
| `project`, `check.ts` and `index.ts` | LLD request, single TSTS entry and exact result. P01–P08. No passthrough of arbitrary compiler settings. |
| `source/declarations.ts`, `source/modules.ts` | One TSTS recognition of the actual language declarations and namespaces. Replace the private family registry; retain conflict, shape and peer controls P04, B03. |
| `primitives` | G1 domains, signs, char, native width and decimal inputs. N01–N04. `boolean` is not a second custom bool. |
| `values` | `Struct`, actual stored fields, copy, default, operator and absence rules. N05–N07, E03. No shape-marker reconstruction. |
| `references` | Caller storage modes and formal/actual checks, not marker strings. O04. Accessor is not a slot. |
| `ownership` | G4 permissions, transfer, loan and origin obligations. O01–O03, O06. |
| `attributes` | G2 typed selectors and constructor/call quotation. E04. Concrete attribute targets and builders belong to libraries, not the compiler. |
| `compile-time` | G2 evaluation, static branch, rejection, finite expansion, explicit exact values. E01–E05, D01–D03, K01–K02. |
| `safety` | G4 lexical directive and callable preconditions, not a configurable safety builder. O05–O06. |
| `pointers` | Pointer, raw, native and callable representations, allocation, address/load/store, view/projection, identity/hash and displacement are library/foreign operations with exact typed contracts. O04–O06. Do not assign a universal hash type or infer storage from a view. |
| `fixed-arrays` | G3 element type, exact length, index, initialization and iteration. D01–D04. Ordinary arrays remain distinct. |
| `memory` | Layout, alignment, size, stride, field binding, offset, address conversion, lifetime and retention requests belong to the selected environment/library. Keep the selected field and units. E04, O05–O06. No layout engine or keepalive heuristic. |
| `strings` | G1 text and a single code unit. Explicit JS string APIs are a library concern; no global rewrite or second ordinary string kind. N02. |

Migrate `test/contracts` and `test/units/modules.test.ts` to the actual public types and owning TSTS declaration checks. Update `test/architecture/modules.test.ts` to enforce the new dependency direction and prohibit the removed path. Replace the JS settings in `test/e2e/project.ts` with explicit source inputs; keep a separate negative for passing a writer option. Retain request, outcome and ordinary syntax checks under the new source rules. Intentional changes, e.g. a suppressed error now rejecting the request, need the positive control too. No substitution of counts or compiler-only unit tests for existing end-to-end observations.

## 3. Complete the source language

Every checkpoint extends the same checker. Wire new judgements through declarations, actual checks, typed views, imports, failure paths and direct tests **together**. Include the relevant basic flow and contract behavior when a feature first needs it; do not accept unsound cases until a later pass. A reference to a subsequent row means a cross-feature test runs when both producers exist, not that it can be skipped.

| Order | Owned deliverable | Acceptance cases and dependencies |
| --- | --- | --- |
| 3.1 | G1 exact domains, literal spelling, implicit fit, arithmetic, comparisons, shifts, formats, conversions and exceptional operations | N01–N04, N08–N09 scalar cases; build on 2.2. Required arithmetic evaluation follows at 3.4. |
| 3.2 | Types and applications: native-aware relations, inference, constraints, generic substitution, member/indexed/mapped access, unions, overloads and action at the selected use | N03, N10, P09–P10. Include exact and partial runtime type patterns, inherited substitution and stable captures. Vary real receiver, parameter and return positions. |
| 3.3 | G1 value categories, objects, stored fields, installation order, invariance, type capabilities, single absence state, default requests and direct places | N05–N06, N08, P11, P13–P14 with domain, alias and default interactions. Constrain open generics. |
| 3.4 | G2 explicit required evaluation of checked expressions, recursion and private state, specialization identity, static inputs, limits and cycles | E01, E05–E06, N02, N04, N08–N09 including the two signed-zero specializations. No host evaluator or automatic promotion. |
| 3.5 | G2 guarded conditions and static errors, typed iteration, field enumeration and quotation | E02–E04, B04 and P15–P16. Exercise multiple answers and distinct diagnostics at one node, and live imports in open vs inactive arms. |
| 3.6 | G3 exact parameters, fixed arrays, equality, size inference, zero extent, runtime vs exact indexing and bounds failure | D01–D02, D04 ordinary indexing. Matrix operator portion follows 3.9. |
| 3.7 | G3 computed result dependencies and imported static definitions | D03, E02 and E05. Same symbolic inputs vs equal results once evaluated. |
| 3.8 | G5 explicit named constructors and applications, kinds, aliases, forwarding, applications in open and completed types | B02 higher-kinded control, K01, type portion of K02. Verify `Twice<Row,float32>` before ownership interactions. |
| 3.9 | G1 declared operators, constrained generic selection, storage distinctions, matrix and shape interactions | N07, D02. Use a library matrix and a different non-matrix operation. No compiler-known container. |
| 3.10 | G4 tracked components, copy/transfer, obligations, partial formation, replacement and cleanup across every exit | O01–O02, O07 entry and throw, O09 discard and rest, N05, N08 release order, K02. Include selected static and runtime paths. |
| 3.11 | G4 shared/exclusive access, alias effects, origins, calls, escapes, returns, suspension and exceptional completion | O03, O06, O07 recursive paths, O09, P13–P14, P16 and D05. Compare direct, recursive, indirect and imported bodies. |
| 3.12 | G4 caller slot modes, output failure, exact external declarations and unsafe obligations | O04–O09 including reversed forwarding, installed origins, secondary failures and call return vs later completion. Reject crossed associations and unproved safety. |
| 3.13 | G3 bounded index relation through stable value, aliases, calls, reassignment, repeated getters and joins | D04 in full using 3.11–3.12. No theorem solver. |

## 4. Frontend acceptance

1. **Integration.** Run X01, X02 with all groups and opposed cases. Compare every relevant open definition and specialized occurrence. Include reordered imports, recursive dependencies, callbacks and live failures.
2. **Independence.** Repeat B01–B04 and the complete stock differential from clean source inputs. Verify protections against accidental selector reuse, stale dependencies and changed generated representations. Verify no target or compiler running with reduced checking is involved in user-program acceptance.
3. **Completeness.** Execute the full matrix and all group examples as actual positive/negative cases. Record scope, input versions and failures. Confirm no unchecked accepted path, known missing required answer, unassigned implementation hole, duplicate source of truth or unexplained scope expansion. A skipped or unreachable case remains open.
4. **Cost and review.** Run X03–X04, review memory and cold/warm timings; audit actual dependencies and the HLD/LLD against implemented behavior. Only then call the **frontend** complete. No claim of program execution follows.

## 5. First end-to-end proof — JavaScript

After section 4, build the output driver and the JavaScript target together in `tsonic-javascript`. Do not build a second backend to test the interface. Prove it by running a real program through the public checker, the checked reader, explicit JS output and a JS engine. Checking alone must still work without the target.

### JavaScript target extraction

Keep the ordinary TS bootstrap operational throughout.

1. Trace the [existing emit route](AUDIT.md#producer-to-consumer-audit). Separate output selection, transformation, helper insertion, printing and source maps from source checking. Keep source-semantic queries with the frontend. Do not move the whole TS emit resolver into a target or copy it into Host.
2. Give the JS target the same accepted-program input as other destinations. Use the checked decisions to lower target-dependent operations. Reuse only transformations that preserve them. If an operation cannot be represented, issue a target diagnostic without changing the source verdict. No second TS check or implicit emit path.
3. Run the [target checks](TESTING.md#javascript-extraction-checks). Compare live evaluation order, native arithmetic, absence, specialization and cleanup against the source rules. Independently rerun the ordinary TypeScript compiler differential and bootstrap. A working compiler executable is not a user-program emission test.

**Exit:** the checked decisions alone suffice for the JS program and its observed results. A missing source decision is a frontend defect: correct its owner and repeat both sets of checks. A missing JS implementation is a target defect. Neither a handwritten substitute nor successful ordinary TS emit closes this checkpoint. The proof establishes the interface and the exercised cases, not support for every operation on JS.

## 6. After the JavaScript proof

Only then begin other targets, each with its own design and tests.

- **6.1 · Design direct CIL emission.** In `tsonic-CIL`, specify .NET metadata and instructions for generic constructor applications, public constraints, by-value and by-reference access, static expansion, cleanup on failure, closure and suspension, and diagnostics. Measure representability, generated complexity and native cost.
- **6.2 · One .NET backend.** Emit CIL directly from the checked program, with no dependency on JavaScript or `tsonic-csharp`. Preserve G0's behavior and cost rules. Reject unsupported capabilities without changing source validity or emitting an alternative representation silently.
- **6.3 · Libraries and interoperability.** Complete actual native bindings, imports, external guarantees and supported API behavior. Compare against native execution and performance on real projects.
- **6.4 · Self-hosting.** Establish that compiler sources, dependencies and generated code fit the supported language. Replace nonportable dependencies at their owners. Require independent bootstrap and reproducibility; running on Node today is not this proof.
- **6.5 · Other destinations as selected.** Rust and GPU/native possibilities are not promised deliverables. Reuse an existing source toolchain when that meets the contract. Choose any direct-instruction route only with separate policy approval.
