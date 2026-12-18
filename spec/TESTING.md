# Host acceptance

**Acceptance requirements, not a pass report.** End to end means real source inputs through
the public Host operation to its accepted checked program or rejection.
No emitter, generated project, runtime, foreign build, network lookup or
sibling test suite is an oracle. The one parser and checker under test is
the pinned TSTS package. [LLD](LLD.md) defines the observables.

## Skeleton verification

Use the [public compiler SDK](LLD.md#1-compiler-boundary) from sibling
`../tsts`. Run its guarded product check including replay before Host
verification. Verify the compiler source pin, SDK entry and toolchain
identity; version 0.0.0 alone is insufficient.
Run `npm ci --ignore-scripts` and `npm test` from the Host root in a bounded
process group. Build Host first. Type-check tests against emitted declarations
with strict null, indexed access, exact optional and unused checks, including
dependency declarations. Run the unfiltered Node test suite. No target
repository, network service, fixture compiler or prebuilt Host is required.

- Project units import their own emitted modules. Exercise input forwarding,
  contradictory modes, disabled checking, original compiler objects and
  the error categories. Do not print entire compiler objects on failure.
- Compile independent clients against each family's emitted types. Require
  both admissible and impossible combinations, including marker family,
  width, provider arity and module capability. Compile-time shape is not
  proof of origin. Test the actual declaration admission boundary with
  conflicting names, distinct namespaces, overlapping identities and
  disjoint versions. No fake checker success or extension activation.
- Inspect production imports, including type-only references, against the
  [module contracts](LLD.md#module-contracts). An otherwise valid sibling
  type import must fail this check. Check public tests for internal Host
  imports. This is a development test, not an additional product compiler.

- Public clients use only the package root for Host. End-to-end tests run
  real source text through checkSource and inspect the resulting compiler
  syntax, queries or refusal. Test helpers must not provide semantic answers.
  Include a real checker selection and its refusal, not just parse success.
- The skeleton suite covers the entire active public path, not every case
  in the release matrix. No skipped test or stub for an unimplemented family.

## Method

- Use real projects represented by small file maps, real declaration files
  and the compiler's source extension. Include one ordinary control for
  each extension case. No fabricated checker results, fake symbol IDs,
  snapshots of compiler internals or stand-in fact resolvers.
- Compare a project with the same inputs through the public compiler alone
  where the question is preservation. Across sessions compare authored
  facts, source spans, declaration locations and selected roles, not object
  addresses. Within one result require exact object identity where promised.
- Also assert an independently specified answer: the declaration actually
  selected, original argument or diagnostic, expected narrowing, correct
  absence or specific rejection. Agreement with the compiler alone does
  not establish that an extension rule exists.
- Exercise each negative at the boundary under test. If an earlier parse
  error prevents a later condition, retain that error as its own case and
  construct a valid input reaching the intended boundary. A negative that
  accepts arbitrary failure does not count.
- Report small scalar differences: file, range, kind, role, owner and
  diagnostic identity. Do not serialize, deep-compare or dump the compiler
  object graph. Do not traverse all possible types to count coverage.

## Acceptance matrix

Every row has both an observation and an opposite. A row is complete only
when both work through the indicated public contract. Several related
rows may share one project.

| ID | Real input and required observation | Opposite or edge |
| --- | --- | --- |
| P01 | Explicit roots with an unrelated invalid file and an unused configuration file: only compiler-selected files participate | Empty roots stay empty; conflicting project modes reject before session creation |
| P02 | Configuration entry extending a second file, relative imports and actual declaration files resolve through the supplied environment | Missing entry is an input failure; malformed contents or missing base report the compiler diagnostic |
| P03 | Case policy, selected library identity, relative references from its directory and a package resolved through its declaration entry match a direct session | Change the selected sibling's type, empty the selection, change only the case policy or remove the declaration. No implicit library or ambient file fills a gap. |
| P04 | Check with normal options, explicit noCheck false and inherited false | Effective noCheck true cannot yield an accepted check; invalid option diagnostics without a file survive |
| P05 | Valid project exposes actual roots, source text, nested child order, names, ranges and file queries | Same-path file from an independent session fails membership and cannot be used as this result's file |
| P06 | Two runs with changed source at the same path, including Unicode, comments and line endings | First result remains valid and distinct; spans round-trip via compiler range operations, not string indexing by byte |
| D01 | Syntax, binding, configuration, resolution and semantic errors in separate validly constructed projects | No accepted program; original category, code, file, site, related sites and diagnostic groups remain intact |
| D02 | Two independent real errors, including one in a checked but uncalled declaration | Neither reachability nor matching text suppresses an error; reading the result again does not emit more |
| D03 | Compiler extension warning and error where supplied, including a source-level configuration conflict | Warning alone does not reject; a real error does; a Host request conflict is not relabelled as a compiler error |
| S01 | Named and namespace imports, renamed re-export, type-only and side-effect import, cycle and merged declarations | Same spelling in another file, local shadow and wrong package are not selected by name |
| S02 | Closed and open generic uses, mapped and conditional types, Pick, ReturnType, indexed access, template types, readonly tuple with optional/rest elements | Preserve written type nodes when two reduced types compare equal; an open type is not a concrete choice |
| S03 | Overloaded generic method with a real receiver, inferred and explicit type arguments, construction and tagged template | Different overload, spread, omitted default and supplied undefined keep distinct original uses and compiler answers |
| S04 | Element and property access, separate getter and setter, compound assignment, update and destructuring | Same result type cannot substitute a different property, direct field, wrong receiver or opposite direction |
| S05 | Discriminated union, mixed union and intersection; guard narrows one use | Observations before the guard, after reassignment and in the alternate arm do not inherit the first narrowing |
| S06 | Type assertion, non-null assertion on a call, type query and satisfies clause | Runtime typeof, optional call, nullish coalescing, user-written guard and throw remain actual distinct nodes |
| S07 | Class with private names, computed key, field initializer, nested closure, default and decorator in a valid configuration | Declaration-only member and omitted initializer do not gain bodies; illegal private access remains a source error |
| S08 | Labelled loop with continue, try/finally, two exits, generator delegation, async iteration and await | Original operands, lexical nesting, return and suspension sites remain distinguishable, no extra source nodes |
| S09 | Valid compiler-supported JSX and a declaration-only input without extension modules | No Host syntax whitelist or fabricated execution; wrong JSX configuration follows direct compiler diagnostics |
| X01 | Renamed and re-exported configured primitive; two different declared widths with the same base | Local and foreign names and a different package version do not inherit it; conflicting declarations cannot use last-writer wins |
| X02 | Signed and unsigned extremes, token 9007199254740993, hexadecimal, bigint, separators and unary negative zero | Original token and unary operator remain available despite checker normalization; native-sized width is not guessed |
| X03 | Actual struct marker with two fields in source order, default request and readonly member | Incomplete field list, duplicate or computed property: preserve originals, reject only a demonstrated source violation, never certify missing fields from a partial summary |
| X04 | Actual reference call around an indexed storage expression with a side-effecting index; verify exact storage operand and marker mode | Arithmetic result in place of writable storage, wrong formal, shadowed function, invalid arity and plain by-value call |
| X05 | Explicit borrow and move occurrences of the same declaration | No later operation is substituted for the earlier one; no inferred lifetime outcome |
| X06 | Quoted attribute constructor with selected overload and member selector on the selected subject | Same-name peer, wrong selector, string lookalike, actual ordinary callback and real runtime decorator remain distinct |
| X07 | Pointer, raw identity, function pointer and fixed-array types with real type operands; actual load, store and identity operations | Wrong marker family, unvisited selection and same-name local call never create a successful intrinsic |
| X08 | Actual memory descriptor, binding and size request; explicit string type and conversion | Nonapplicable call and ordinary string have no invented operation; no layout number or implicit conversion |
| X09 | Project mixing ordinary and augmented uses of structurally equal types, including a dependency re-export | Adding an unrelated extension does not change the ordinary answers; same program checked without the declaration does not acquire its facts |
| X10 | Renamed and forwarded real export paired with fake of typeof real, same applicable signature | Only the actual symbol or alias opts in. Same-type unrelated builder receiver is not a selected chain |
| X11 | Bare and parenthesized shapes and fields, empty shape, computed constant key and duplicate effective key | Incomplete summary cannot certify emptiness; annotated and reordered destination does not replace initializer evidence |
| X12 | Compile-time condition on if and conditional expression; unroll on for-of iterable | A conjunct, branch, for-in or nested argument does not occupy that slot |
| X13 | First direct context directive, value wrapper, safety type and builder uses | Later, nested or unrelated equal-typed calls do not have the same role |
| X14 | Quoted call and construction; selector refers to its parameter | Block/async quotation, wrong receiver, same type on another member and mismatched overload |
| X15 | Both pointer view and projection forms; native vs raw pointer operations; exact extent, index and length | Different call's callbacks, element vs byte displacement, absent vs unvisited pointee and different typed/raw hash promises |
| X16 | All nine descriptor operations, cross-file named descriptor, conversions and keep-alive | Wrong declaration and replaced operand fail; no calculated addresses, offsets or lifetime proof |
| Q01 | Real public acquisition of a selected operation, with the admission callback recording the requested reads | First reached denial returns that exact stop; unavailable and completed-negative remain distinct, without a retry |
| Q02 | Strict compilation against the root package with correct key, subject and discriminant narrowing | Wrong payload fields, use of the success value on failure and mixing the two project modes fail type checking |
| Q03 | Repeated reads and two different query orders on equivalent immutable projects | No answer, diagnostic, syntax or identity changes; no cross-session cache dependence |
| Q04 | Ordinary minimal, multi-file and extension-heavy projects measured against direct sessions with identical inputs and reads | No second tree, extra compiler run or second full syntax pass to transport facts; any difference requires an identified source rule |

## Interpretation

A valid absent fact is not a passing positive. In particular, TSTS can
publish an argument fact without proving writable storage; an attribute
entry need not identify the eventual constructor; and a compiler key for
a formal does not prove ordinary source declarations produce it. For each
case require an actual producer through this Host input. If the pinned
compiler cannot supply a required answer, mark the affected case blocked
with a minimal input and a precise question. Do not fake a provider,
promote a consumer observation into source authority or count an
unreachable test as passing. For facts outside the agreed input surface,
verify absence, not an invented producer.

## Release of a Host checkpoint

Run strict compilation and the complete unfiltered Host suite from a clean
build under the workspace resource rules. Verify no test needs a target,
workspace artifacts, ambient package search or a precompiled Host. Report
the dependency revision, exercised rows, actual failures, skipped checks
and measurements. Keep wall time and peak memory separate; report cold
and repeated reads separately. Do not claim a speedup from structural
counts. Review each new dependency, traversal and retained structure
against one concrete failed case. A regression is fixed in its deciding
owner, never by widening a fixture, weakening a gate or introducing an
alternate path.
