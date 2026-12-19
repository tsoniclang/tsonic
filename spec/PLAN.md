# Host clean-room delivery plan

**Compiler migration.** Establish H1, the vertical family contracts, internal
declaration admission and the ordinary H2 checks on the generated TSTS SDK.
Transfer compiler capabilities in TSTS, not Host. A compiler plugin must
observe that same check. Do not expose arbitrary plugin registration in
Host or activate a language vocabulary by installing the compiler.

## Review in this order

1. [HLD](HLD.md): one checked source program; no lowering or second tree.
2. [Language](LANGUAGE.md): what must be preserved, including Tsonic
   extensions, and what Host must not decide.
3. [LLD](LLD.md): public dependency, project and result contracts, identity,
   diagnostic policy and exact typed subjects.
4. [Testing](TESTING.md): the observable positive and negative cases for
   acceptance. These are requirements, not recorded passes.

## Architecture for review

| Decision | Proposed choice | Consequence |
| --- | --- | --- |
| Product | In-process library checking an explicit project | No filesystem discovery service, CLI, serialized IR, emitter or build coordinator |
| Compiler | One public SDK built from the generated TSTS compiler, pinned by TSTS to its Microsoft source and toolchain | No vendored compiler or alternate parser; a published distribution is separate work |
| Output | Successful check returns the actual checked object as CheckedSource; failures have no consumable program | Consumers use the compiler's real AST and file queries. Each required extension relationship must have a typed owner. |
| Extension boundary | Source declarations and existing TSTS facts first, additional typed relationships only with a demonstrated gap | No speculative second metadata model, target-specific policies or language reimplementation |
| Verification | Host-only source projects through the public API, including a direct compiler comparison for preservation | Downstream success or failure cannot stand in for a source test |

## Execution order

Each checkpoint is one usable advance, not a long-lived parallel path.
Implement and verify in dependency order. Record the precise inputs,
outcomes and unresolved gaps privately. Commit and push a reviewed,
coherent checkpoint to the active working branch, never directly to main.
A failing case is not closed by documentation. The skeleton review is
not acceptance of all H1 or H2 cases by default.

The compiler transition has two independent acceptance boundaries. First run
the ordinary Host checks against the generated in-process SDK. Then prove
the source-extension and provider runtime, SDK queries, printer protocol
and clean compiler bootstrap independently before retiring the previous
repository. A working CLI, matching declarations or a cached executable is
not evidence for any of those steps. No second compiler path in Host.

### H0. Freeze boundaries and identify the decisions

Use the [module contracts](LLD.md#module-contracts) and the source inventory
below. Do not make one candidate implementation the baseline. For each
group, first account for the declaration, then its selected use and actual
negative, then integrate it into the same ordinary check. Keep the group
closed until its source contract is decided.

| Decision before enabling the affected group | Required discriminating case |
| --- | --- |
| L01 Fixed-array index: number or int32 | Non-integer-number index against the actual declaration; no clamping |
| L02 Length: exact extent or int32 | Assign fixed.length on extent 3 to a variable of type 3 |
| L03 and L04 Typed and raw pointer hash: number or uint32 | Check both results against one declared range promise, with the same policy |
| L05 Stored struct shape | Compare a genuine stored field description with an equal-typed variable without recoverable field origins |
| L06 Reference to an accessor | Contrast writable setter with direct data storage and a readonly property |
| L07 Selector body | Expression, direct single return, extra statement and nested return; use one rule for equivalent selectors |

The alternatives are review questions, never selectable compatibility
modes. Resolve them explicitly before implementing their consumers.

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

**Skeleton review.** Review public types, independent family contracts,
dependency directions and the two counterexamples: conflicting declarations
must not overwrite each other, and a lookalike sharing a signature must
not acquire another callee's declaration. Review uncovered cases before
authorizing any port. No extension input on the public path.

## Source inventory after skeleton approval

The comparison inventory covers 27 core type exports, 44 functions with
49 top-level overloads and seven supporting shapes. Counts are reconciliation
checks, not a demand to preserve every name. Account for each declaration,
generic constraint, overload, optional/rest position and import. Exclude a
capability explicitly or provide a positive and an independent opposite.

H3.1 belongs to `source/`: match the types and language modules, their
type-only imports, virtual export and overload identities to the actual
selected declaration. Declaration-only operations are real obligations
even without compiler markers. The following inventory assigns source
responsibility, not registration or acceptance. An asterisk denotes two
top-level signatures; other functions have one. Builder members do not
count as top-level functions.

| Step | Family | Types and supporting shapes | Functions and decisions | Checks |
| --- | --- | --- | --- | --- |
| H3.2 | primitives | bool, char; int and uint at 8/16/32/64/128; nativeInt, nativeUint; float16, float32, float64, decimal | No fabricated native width | X01, X02, X09 |
| H3.3 | values | Authored vs contextual properties | struct, field, defaultvalue; L05 | X03, X10, X11 |
| H3.4 | references | Formal vs argument, storage | writeonlyref, readwriteref, readonlyref; L06 | X04 |
| H3.4 | ownership | Operation at the exact use | sharedborrow, mutableborrow, move | X05 |
| H4.1 | attributes | Root and member builders; add, property, method, constructor, parameter and target | attribute; L07 | X06, X10, X14 |
| H4.2 | compile-time | Type/value, condition and iterable positions | comptime*, comptimeif, unroll | X12 |
| H4.2 | safety | Root and member builders; method, property, indexer, constructor, getter, setter, requiresunsafe and safe | unsafecontext*, safety*; L07 | X13, X14 |
| H4.3 | pointers | Pointer, RawPointer, FunctionPointer, NativePointer | addressof, allocateptr, loadptr, storeptr, bindptr, equalptr, hashptr, equalrawptr, hashrawptr, viewptr*, projectptr*, loadnativeptr, storenativeptr, offsetnativeptr; L03, L04 | X07, X15 |
| H4.4 | fixed-arrays | FixedArray; element, extent, index, length and iterator | L01, L02 | X07, X15 |
| H4.5 | memory | DataLayout, MemoryLayout, MemoryFieldLayout, MemoryFieldBinding; value, array and field descriptor shapes | memorylayout, memoryarraylayout, memoryfield, bindmemoryfield, bindmemoryrecord, sizeof, alignof, strideof, fieldoffsetof; L07 | X08, X16 |
| H4.6 | memory | Raw pointer conversion, byte displacement and lifetime requests | torawptr, reinterpretrawptr, offsetrawptr, rawptrtoaddressinteger, addressintegertorawptr, keepalive | X16 |
| H4.7 | strings | JsString, separate optional vocabulary | jsstr; no ordinary string rewrite | X08 |

At each step test the approved declarations against actual compiler inputs
and the selected uses against independent source opposites. No review count
or compile-time skeleton type can substitute for these checks.

### H3. Bind declared source extensions

- Supply actual library declarations and pass the one internally checked
  list to the built-in source extension at session creation. No second
  conflict policy or spelling-based decisions. Test
  actual declaration identity, type and value roles, package versions,
  aliases, same-shaped conflicts and absent facts.
- Exercise primitive precision first. Then check value declarations,
  fields, defaults, references and ownership markers. Distinguish a
  declaration parameter from an argument use and an explicit annotation
  from inferred checker information.
- Exit: D03, X01-X05, X09-X11, with the ordinary cases still passing.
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
- Exit: X06-X08, X12-X16 and all preceding rows. Document precisely which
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
