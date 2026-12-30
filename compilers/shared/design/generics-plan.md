# Implementing generic conditions

Use [the six decisions](hld/generics.md), the [language forms](../../../docs/language/GENERICS.md)
and [overload order](../../../docs/language/OVERLOADS.md). The [library changes](../../../libs/common/design/LLD-language-inputs.md#generic-inputs-and-public-names)
define the ordinary interface exports and `WithoutNull`. The descriptions and signatures
live in [lld](lld) under the same paths as `src`. This map gives their dependency order.

## Measurements

Compare the same paths on `08d9f70d0c` and in the proposed design. Count physical
lines including descriptions, with zero for new files. Source counts for syntax, names and types are measured. The other budgets estimate
the finished implementation. Replace estimates with measurements at completion.
The table excludes tests, writer changes, the handbook, and common.

| Area | Files | Source before | Source budget | LLD before | LLD after |
| --- | ---: | ---: | ---: | ---: | ---: |
| syntax | 9 | 3075 | 3212 | 680 | 747 |
| names | 8 | 3027 | 3275 | 748 | 791 |
| types | 15 | 4217 | 5058 | 1969 | 2173 |
| signatures | 28 | 11880 | 13000 | 2641 | 2786 |
| typing | 28 | 8442 | 9400 | 2552 | 2618 |
| core | 2 | 403 | 430 | 255 | 261 |
| lowering | 3 | 1761 | 1780 | 294 | 303 |
| instances | 8 | 2797 | 2850 | 721 | 730 |
| program | 16 | 6903 | 7350 | 1950 | 1998 |
| public | 1 | 644 | 680 | 9 | 12 |
| Total | 118 | 43149 | 47035 | 11819 | 12419 |

| Responsibility | Source before | LLD before | LLD after | Disposition |
| --- | ---: | ---: | ---: | --- |
| `types/formation/bounds` | 364 | 227 | 240 | Replace shapes, sets, nonNull, sends, shares, copyRights and plain with the scoped condition index. Replace kinds, entries and staticDomains by the binder domain. Keep class grants and native storage facts. |
| `signatures/inputs/numeric-bounds` | 340 | 25 | 15 | Retire declareNumbers and its alias interpreter. Check the packed element contract only. Project finite alternatives in types/formation/scalar-choices (16 design lines). |
| `signatures/contracts/contracts` | 953 | 200 | 182 | Keep declared claims and raw candidates. Retire parameter groups and operatorIndex with its parallel operations. |
| `signatures/relations/operator-bounds` | 337 | 66 | 24 | One ordered operation selection. Delete the five privileged roles Add, Subtract, Multiply, Divide and Remainder from the core catalog. The library definitions select by canonical computed key. |
| `types/rows/environments` | 256 | 141 | 112 | Retire RequiredSize, bySite, projected and conversion identities. Signature sizes and body sizes share one calculation and one queue. |
| `types/formation/formation` | 881 | 392 | 383 | Replace the three scalar accessors. Intern the result of an immutable term independently of requester identity. |
| `signatures/contracts/completed` | 718 | 497 | 477 | Remove per-operator bound queries. Keep declaration lookup, distinct from proof. |
| `instances/part` and `relocate` | 900 | 347 | 332 | Remove the separate operator list and relocation index. |
| `program/evaluation/prerequisites` | 962 | 90 | 94 | Replace sizes with drain and keep fragment construction in fragments. |

Keep each file at most 1,050 lines, each function at most 120 and each callable at
most five inputs besides its receiver. Keep dispatch and caching in conditions.
Matching, claim checking, operator selection, fields, outputs and capability laws
stay at their named owners. Form (926 lines) delegates implication to the proof
work list. Headers (909) schedules tasks and delegates reduction. Keep the
expression traversal (837) separate from typed operand construction.

## Tests before implementation

1. In `compilers/shared/test/cases/corpus/generics` add source files and paired
   manifests for A conditions and outputs, B constructor inputs and inference,
   C conditional and static calculations, and D static and computed members.
   Include each changed example from GENERICS, OVERLOADS and LANGUAGE with
   its accepted form and companion finding. Exercise the combined program
   (returns 5), wrong width and instance-only zero. Check diagnostics and
   sites including BOUND01 and CALL06. Update superseded negative cases only
   where the approved rule changed and retain a genuine rejection beside each.
2. Check the real source settings written by `cli/command/src/output/create.ts`
   on one program per part. Load the installed common graph and the two
   auto-imports `lang:defaults` and `common:prelude`. Keep the ordinary slash
   setting and avoid manual imports of ambient names. Test the two catalogs,
   shadowing, aliases and re-exports in `test/architecture/language.test.mjs`.
   Check `WithoutNull` with no null, only null, a residual union and a deferred
   input. Existing optional API values remain nullable.
3. Exercise parsing, kind and scope isolation, trial rollback, capture, overlap,
   stable apartness, depth, failed demands, effect checks and cycle accounting in
   `test/syntax`, `test/types`, `test/signatures` and `test/evaluate`. Check the
   resulting selected operations, sites and branches under `test/instances` and
   `test/program`. Add generated cases alongside number-bounds, known-arms and
   conditions. Compare actual outputs on all targets including failure and cleanup.

## Order of implementation

1. Syntax records labelled entries, holes, output parameters, conditional tests,
   captures and receiver markers. Names assigns lexical identities and makes the
   five ordinary declarations visible. Classify resolved symbols only.
2. Types owns four input kinds, scoped subjects, normal forms, matching,
   substitution, disjoint capture and typed calculations. A subject with no
   evidence is its TypeId, with no row or walk. Interning a closed term and
   requesting work are separate.
3. Signatures builds declaration environments and equations before demands.
   Complete the leaf checks, then conditions, projection coherence, universal
   constructor proof and ordered reduction. Seal only validated headers.
   Use the ordinary `lang:arithmetic` exports for the five definitions.
4. Typing checks written arguments before defaults. Complete ordinary inference
   before the second choice can propose a whole class head. Keep facts on
   individual places. Branches, updates and calls share the same obligation.
5. Core and lowering preserve the evaluated subject and selected signature.
   Instances substitutes each reachable use. Projection returns the selected
   method, slot, arithmetic operation including its policy, or string join.
   Close all applications and requests before publishing layouts.
6. The program driver owns evaluation. From `program/assembly/compile.ts:65`
   follow `Order.headers` to header, question, Needs.question and Early.value
   (`program/evaluation/prerequisites.ts:792,630,556,591,604` on the base).
   In `fragments.ts:113,123` PrivateGroup.verify precedes Execution.ask. Replace
   the sizes pass (`prerequisites.ts:716,810`) with a drain of the same queue
   for body, type and member uses. Reuse a completed answer only for equal
   closed terms, including operation, policy, self, ordered actuals, captures,
   operands, domain and conversions. Preserve every source, failure and demand.
   Close all waiting consumers before layout. Do not evaluate an unchosen result.

Each basename below denotes the corresponding pair of `.ts` files in `src`
and `design/lld`. New modules are equations in formation, scalar-choices,
matching, conditions in relations, outputs and reduction. Change callers in
the layer of their owner, including callers whose own signatures stay fixed.

- `syntax/declarations/`  `computed`, `members`
- `syntax/events/`  `builder`, `type-data`
- `syntax/grammar/`  `lookahead`, `types`
- `syntax/nodes/`  `type-syntax`
- `syntax/tokens/`  `declaration-roles`, `scan`

- `names/bindings/`  `arguments`, `heads`, `inputs`
- `names/declarations/`  `core`, `language`
- `names/modules/`  `discovery`
- `names/resolution/`  `resolve-names`, `type-order`

- `types/builtins/`  `open-numbers`
- `types/domains/`  `domains`, `operators`, `operators`
- `types/formation/`  `bounds`, `equations`, `formation`, `scalar-choices`, `static`
- `types/relations/`  `matching`, `relations`, `requirements`, `substitution`, `type-text`
- `types/rows/`  `environments`, `type-rows`

- `signatures/contracts/`  `applications`, `completed`, `contracts`, `defaults`, `interfaces`
- `signatures/descriptions/`  `callbacks`, `described-order`
- `signatures/headers/`  `headers`, `specialize`
- `signatures/inputs/`  `categories`, `inputs`, `kinds`, `numeric-bounds`, `runtime`, `type-syntax`
- `signatures/relations/`  `conditions`, `constructor-bounds`, `form`, `operator-bounds`, `outputs`, `reduction`, `releases`, `shape-bounds`, `shapes`
- `signatures/types/`  `annotations`, `capabilities`, `named-types`, `threads`

- `typing/bodies/`  `fragment`
- `typing/branches/`  `errors`
- `typing/choices/`  `operands`
- `typing/context/`  `attempt`, `context`, `narrowing`, `trials`
- `typing/expressions/`  `spine`
- `typing/inference/`  `claims`, `equations`, `inference`, `interfaces`, `unions`
- `typing/inputs/`  `callee`, `static`
- `typing/places/`  `shared-fields`
- `typing/resources/`  `orders`
- `typing/rows/`  `bounds`, `expressions`, `known`, `targets`
- `typing/statements/`  `projected`, `switches`, `updates`
- `typing/values/`  `conversions`, `literals`, `operators`, `patterns`

- `core/operations/`  `call`, `compute`

- `lowering/expressions/`  `expressions`, `results`
- `lowering/statements/`  `assignment`

- `instances/`  `active`, `members`, `numbers`, `part`, `question`, `relocate`, `substitute`, `witnesses`

- `program/applications/`  `clones`, `instantiate`, `requirements`, `sites`, `targets`, `translation`
- `program/assembly/`  `packed-layouts`, `rounds`
- `program/evaluation/`  `execution`, `fragments`, `prerequisites`
- `program/projection/`  `applications`, `decisions`
- `program/rows/`  `program`
- `program/search/`  `waiting`
- `program/types/`  `layouts`

- `public/`  `messages`

## What reaches each writer

- A and B disappear into closed actuals and selected operations. No type
  constructor, condition, claim search, dictionary or open type passes into
  a body or a storage request. An existing interface value still uses its slot.
- C contributes a concrete type, constant or extent. A type-only string produces
  no allocation. An actual read of a static string produces TextConstant and
  a character uses ScalarConstant. Equal decoded arguments share an instance.
  Test `"a"` and `"\u0061"`, distinct `"é"` and `"e\u0301"`, a zero code unit,
  supplementary characters, and two long strings with the same prefix. Use
  both instances in the same program. The printer must never use raw content
  or a truncated diagnostic to distinguish the two.
- D yields ordinary calls, joined strings, arithmetic or existing access
  operations. A static requirement supplies no receiver. Resolve the uniform
  supplier of an unapplied head before emission.
- For `has<Clone>(x)`, evaluate x once. Close the predicate in Decisions.test
  and partition only the live members. Each side keeps its own loans, moves,
  cleanup and failure paths. One inhabited side needs no branch. Two sides
  keep the existing tag test. On the true side use the existing union clone
  switch if suppliers differ. On the false side require no Clone. A second
  place y of the same open type has no new permission.

| Target | Change to the writer | Identity to check |
| --- | --- | --- |
| JavaScript | No new operation or reader. | `src/printer/names.ts` assigns distinct names to existing binding ids. |
| Rust | In `src/emit/types/typing.ts:72–77` narrow the staticValue union before reading kind and bits. | `src/selection/names.ts` uses instance position. |
| C# | Apply that check at `src/selection/generic.ts:60–66` and `src/layout/class.ts:81–86`. | `src/printer/types.ts` assigns distinct method names by method id. |
| Mojo | Apply it at `src/layout/shape.ts:73–77`. | `src/selection/names.ts` reserves public names and assigns each retained instance a name. |

For Otis, reject a string first in all four native integer readers, then
require the existing uint32 kind before reading word3. A char, boolean or
other integer is not a native width. Keep the existing unsupported-form result.
Use `is<string>` on the existing `staticValue` result. No extra interface to
the type checker and no change to the target-read allow list are necessary.
Preserve native strings as values where supported. Run closed source, output
and execution checks, including collisions, through all four writers.

## Execution checks after specialization and emission

- [ ] Verify that all four import routes in `members/arithmetic/one-add` resolve
  to one declaration and one implementation of `Add`.
- [ ] Run `twice` at the integer overflow boundary on each target. Compare its
  result or failure with the same ordinary addition on that target.
- [ ] Compile a project that uses none of the five arithmetic interfaces on
  each target. Verify that its output contains no declaration, dispatch table
  or implementation for those interfaces.

## Gates

Compile after a layer and run the focused groups together. At the first
self-hosting head compare time and peak memory with `08d9f70d0c` on the
same machine, toolchain, resource limits and build command. Record both
measurements. The 185-second baseline permits 194.25 seconds and peak
memory must be at most 1.05 times its baseline. Investigate regressions
before proceeding. Run all shared tests, the accepted and refused corpus,
generated cases, actual workspace creation and writer tests. Compare the
finished code and design in both directions, including dependency policy,
the retired paths and file, function and arity limits.
