# Host clean-room delivery plan

**Approval boundary: specification only.** No implementation, build setup,
generated dependency, fixtures or test runner is approved by this document.
Start implementation only after the maintainer approves the design. The
scope ends with Host. No target changes, TSTS rewrite or runtime project.

## Review in this order

1. [HLD](HLD.md): one checked source program; no lowering or second tree.
2. [Language](LANGUAGE.md): what must be preserved, including Tsonic
   extensions, and what Host must not decide.
3. [LLD](LLD.md): public dependency, project and result contracts, identity,
   diagnostic policy and exact typed subjects.
4. [Testing](TESTING.md): the observable positive and negative cases for
   acceptance. These are requirements, not recorded passes.

## Approvals requested

| Decision | Proposed choice | Consequence |
| --- | --- | --- |
| Product | In-process library checking an explicit project | No filesystem discovery service, CLI, serialized IR, emitter or build coordinator |
| Compiler | One pinned build of the public TSTS package from tsts-legacy, used as supplied | No vendored compiler or alternate parser; a published distribution is separate work |
| Output | Successful check returns the actual CheckedSourceProgram; rejection returns diagnostics without a consumable program | Consumers use the compiler's real AST, file queries and typed facts within one invocation |
| Extension boundary | Source declarations and existing TSTS facts first, additional typed relationships only with a demonstrated gap | No speculative second metadata model, target-specific policies or language reimplementation |
| Verification | Host-only source projects through the public API, including a direct compiler comparison for preservation | Downstream success or failure cannot stand in for a source test |

## Execution order after approval

Each checkpoint is one usable advance, not a long-lived parallel path.
Implement and verify in dependency order. Record the precise inputs,
outcomes and unresolved gaps privately. Commit and push a reviewed,
coherent checkpoint to the active working branch, never directly to main.
A failing case is not closed by documentation.

### H1. Establish a real check

- Confirm the pinned package's root exports and actual build identity.
  Resolve the single controlled dependency without copying it into Host.
  Establish only the minimal strict library build and guarded Host test
  entry. Keep generated artifacts and private notes untracked.
- Implement the request, one session, final check and typed outcome
  together. No intermediate public parse API. Cover both project variants,
  explicit roots, configuration diagnostics, original file identity and
  disabled-checking rejection.
- Exit: P01-P06, D01-D02, Q02. A caller can inspect the real tree and
  use its queries; an invalid program cannot be consumed as accepted.
  No product dependency on another compiler component beyond TSTS.

### H2. Confirm the ordinary language boundary

- Exercise module identity, aliases, augmentation, signatures, types,
  narrowing, real execution constructs and source-only constructs on
  the accepted result. Use the exact file's checker. Cover cross-program
  reuse, unavailable answers and stopped acquisitions.
- Compare direct TSTS results to Host. Repair a Host loss at the request
  or outcome boundary. If the compiler itself lacks an answer, retain
  the smallest direct reproducer. Do not port or fork checker logic.
- Exit: S01-S09, Q01, Q03. This checkpoint may legitimately be tests
  only. No syntax family earns a mirrored Host representation.

### H3. Bind declared source extensions

- Validate the typed module declarations and bind the one built-in source
  extension at session creation. No spelling-based decisions. Test
  actual declaration identity, type and value roles, package versions,
  aliases, same-shaped conflicts and absent facts.
- Exercise primitive precision first. Then check value declarations,
  fields, defaults, references and ownership markers. Distinguish a
  declaration parameter from an argument use and an explicit annotation
  from inferred checker information.
- Exit: D03, X01-X05, X09, with the ordinary cases still passing.
  Demonstrate one ordinary and one extended use in the same project.
  Expose no new public fact when the compiler already owns it.

### H4. Verify compound source relationships

- Check quoted constructor selection and typed member selectors against
  ordinary closures. Exercise typed, raw and function pointers, fixed
  arrays, memory requests and explicit string operations.
- For every apparent omission identify the required distinction, the
  actual declaration, the checked node and the deciding public answer.
  Follow the decision table below. Fix mandatory Host-owned relationships
  as part of the checkpoint that needs them, not as an unrelated pass.
- Exit: X06-X08 and all preceding rows. Document precisely which
  compiler facts are optional or unavailable. No missing mandatory
  relationship may be declared supported.

### H5. Accept the Host boundary

- Rebuild from the pinned library with no target projects, local Host
  artifacts or hidden dependencies. Run all cases without filters.
  Measure Q04, including actual source, diagnostic and query identity
  checks, cold checks and repeated reads.
- Review the exported surface and dependencies against HLD and LLD.
  For every nontrivial Host operation name its source requirement, exact
  deciding input, observable result and counterexample. Remove duplicate
  work. Verify no source-only construct gained an execution and no real
  operation was erased. Confirm every accepted extension has a real
  positive and an independent opposite.
- Exit: all acceptance rows accounted for, no unresolved required
  behavior, strict build and complete suite pass, measurements reported,
  design and implementation agree. Present the checkpoint for review.
  Host acceptance authorizes no downstream work.

## Gap decisions

| Observation at a checkpoint | Action |
| --- | --- |
| Direct compiler supplies the answer; Host loses it | Fix the request, subject selection or outcome. Do not copy the answer into another store. |
| Original nodes and public answers together decide it | Use those exact relationships. Add a typed function only if Host has a concrete source responsibility. |
| An explicit source rule is not enforced | Reproduce with a valid opposite. Implement the minimum rule at its real owner. If that owner is outside Host, stop that capability for approval. |
| Required public compiler evidence is missing or contradictory | Keep the case open with a source-only reproducer. Do not guess, parse an error string or import private compiler internals. |
| The distinction concerns representation, performance of emitted code, deployment or a platform restriction | Exclude it from Host without dropping the source construct. |
| Additional IR, new public fact schema or major infrastructure appears necessary | Present the actual failing program and why the current design cannot express it before changing architecture. |

## Boundaries beyond this plan

A consumer may later read this source result directly. The choice of how
to implement a construct belongs to that consumer, including a precise
unsupported outcome. A future compiler implementation must meet the same
source observations before replacement. Neither direction creates a
second shipping path or an obligation to design for hypothetical targets.

The shared [workspace policy](workspace-agent-policy.md) and [license](LICENSE.md)
are retained documents, not Host implementation. References from other
repositories to the policy's location need a coordinated documentation
update before the layout is merged. That change is not authorization to
edit other repositories.
