# 10. Order of work in the shared compiler

[Self build](../10-self-build.md) · [Source contracts](../26-public-contracts.md) · [Published interface](../program/writers.md) · [Package files](library-surface.md)

Ada owns shared. Rhea owns S0, including its migration script and
four baselines. Ada reviews both. Tara owns package sections 1, 3, 4,
5 and 6. Theo owns 2 and 7. They may write independent sources in
libs immediately. Compile those packages after S1–S3. The four writers
can begin against SA while shared checking proceeds. One reviewable change
includes its affected rows, producers, consumers, tests, documentation
and module inventory. No intermediate commit needs a writer from an
uncommitted branch. Where two representations would otherwise coexist,
make their replacement one build step.

## Build boundary

Use the reviewed seed to build shared through `bootstrap/compiler.mjs`
and `bootstrap/emit.mjs`. Its own installed reader and writer stay
paired by the lock and integrity checks. A new compiler constructing
a MachineTarget is just a program building a typed record to this seed.
The seed never has to emit an application containing that instruction.
Keep implementation sources within the seed's accepted forms until the
new JavaScript writer is ready. Use only the host declarations already
allowed by [part 10](../10-self-build.md).

At each cut build from a fresh staging directory, run `npm run build`,
`node test/owners/build.mjs`, `tsc --noEmit` and the affected suites.
Compare bootstrapped and source executions for the checked fixtures.
In the compiler's current self-check input use `bootstrap/declarations.mjs`
to resolve local source aliases to the new language declarations. The
pinned seed input retains its pinned contract bytes. Do not modify
`pin.frontendContracts` to accept different bytes. Renaming a symbol in
the language being compiled need not rename a local binding in the host.
No permanent source alias appears in the new language catalog.

Before each change identify the programs that will newly work or fail
and freeze both traces. After completing that change run its checks at
the end, record the seed, inputs, results and what became possible.
A build failure blocks the next dependent cut. An unrelated writer can
prepare fixtures, expected traces, native measurements and a mapping from
published rows to instructions. It cannot add a private shared query. Use the SA handoff below to begin implementation.

## Shared cuts

Paths below start in `tsonic/src` unless specified. The file list fixes
the owner's boundary. A name without an extension in a file list denotes
a `.ts` file. Extend the owning module's file and import rows in the
[compiler inventory](../README.md#compiler-modules) and the explicit
`bootstrap/sources.mjs` list in the same cut. The module DAG and the
checks of files in both directions remain enforced.

### S0. Baseline and migrations

Freeze the old compiler, writer binaries, case inputs, expected outputs,
timings and generated code for each comparison. Record the active
versions of common and the four platforms. Build a one-use migration
under `scripts/migrate-library-members.mjs` against those frozen bindings.
It consumes file, exact source span, receiver type, selected declaration
id, use mode and alias resolution. Include generated source inputs at
their authoring site. Never rewrite by text. Abort on an unbound site,
overlapping edits, stale source bytes or a local name collision.

Prepare edits for list count, append-one, exchange and reserve, explicit
copy, renamed capabilities, tag orders, handle families, lock bindings,
keyed access and package imports. Read `reserve` argument intent at
every site. Preserve the evaluation of the receiver and the old absolute
request once, including side effects. When keeping an absolute target,
request the positive difference from the already read length, or zero.
An existing additional-count calculation can instead supply its original
increment after confirming overflow and evaluation order. Inspect each
ambiguous site by hand. Keep unrelated `count`, `add`, `value` and
`clone` declarations untouched. Do not install the migration in the
compiler or distribute it as a compatibility mode.

### SA. Interface types and fixtures

Build this cut first in shared while S0 runs separately. The only
deliverables are public row types, validation, inventory rows and
hand-built closed fixtures. No source producer or new source spelling
is enabled in this cut. Keep the seed building. Publish one commit.

| Path in src | Contract |
| --- | --- |
| `types/rows/carrier` | Carrier with Block, UnsafeCell or Word and a closed element |
| `types/builtins/orders` | Order and the single order matrix, reused by existing validation |
| `core/operations/machine` | MachineTarget with the actions in the writer contract, including Len, Push and Swap |
| `program/rows/driver` | Driver with the six typed optional ids |
| `source/conditions` | Four distinct reader evidence alternatives |

Under `test/program` build each action once with concrete closed operands,
its result and the corresponding carrier or driver, plus malformed
neighbors. Validate the rows before using a fixture. Start Rust, C#,
Mojo and JavaScript emission and layout work against this commit.
Communicate an interface change to every writer once. S3–S7 connect
the producers and remove the superseded rows as their consumers move.

### Files that leave

These files are still in the tree and have no place in the final design.
The named cut deletes the file together with its row here and in the
module map. A new file never gets a row in this table.

| File | What it holds | Cut |
| --- | --- | --- |
| typing/branches/guards | The old form of a lock | S5 |
| patterns/characters | The grammar of regular expressions, which moves into the package | S6 |
| patterns/flags | The same, its flags | S6 |
| patterns/name-rows | The same, its table of names | S6 |
| patterns/pattern | The same, its values | S6 |
| patterns/properties | The same, its properties | S6 |
| patterns/property-names | The same, their names | S6 |
| patterns/reader | The same, its reader | S6 |
| names/declarations/ast-source | Private declarations of the graph | S6 |
| typing/resources/unknowns | Special calls of Unknown | S6 |
| program/reads/presence | Special reads of a table | S7 |
| program/reads/text-walks | Special walks over a text | S7 |
| program/targets/shared-owners | The choice between two kinds of shared owner | S7 |
| program/targets/selection/executor | A service plan | S7 |
| program/targets/selection/failure | A service plan | S7 |
| program/targets/selection/providers | A service plan | S7 |
| program/targets/selection/wait | A service plan | S7 |

### S1. Source admission and native facts

* `source/facts`, `source/external`, `source/items`, `source/project`
  define the condition evidence, stored and pending edges and absent
  parameter proof. `project/input-data`, `project/descriptions` and
  `project/check` preserve the exact subject and spans.
* `project/collection`, `project/wanted` and `project/system` gather
  source edges and masks. `names/resolution/resolve-names` supplies
  resolved aliases. `signatures/inputs/external` and
  `program/assembly/native-evidence` share the one admission decision
  of parts 13 and 14. Cache a validated item by declaration id and
  selected system. Do not re-parse a body in a reader.
* `signatures/inputs/categories`, `signatures/relations/portable`,
  `signatures/relations/counterpart`, `signatures/relations/form` and
  `signatures/types/threads` check stored arguments, effective conditions
  and the public header. `program/types/type-contents` and
  `program/targets/reliances` follow the same edges through release.
* Test unknown versus present condition, hidden native state, a pending
  job, an absent argument and inactive symbols with an instrumented
  reader. Exercise both target systems. Retain only proved capabilities.

### S2. Public names, profile and receiver binding

* `names/declarations/core` and `names/declarations/language` own the
  catalog. `names/declarations/standard` and `names/resolution/resolve-names`
  bind automatic imports, aliases and receiver candidates. `project/input`,
  `project/project` and `index` publish the profile inputs under part 11.
  `program/assembly/compile` passes the resolved factory to typing.
* `syntax/declarations/computed`, `syntax/declarations/members`,
  `signatures/headers/headers` and `signatures/types/annotations` admit
  computed keys and module receivers. `typing/collections/members`,
  `typing/calls/candidates`, `typing/calls/application` and
  `typing/calls/solutions` choose the one callable and pass its modes
  to `lowering/calls/calls`. Keep protocol keys unusable as values.
* Update catalog tests in `test/architecture/language.test.mjs` and
  syntax inventory in `test/syntax/inventory.test.ts`. Apply the
  resolved capability edits to the host input of S0 when the binding
  changes. Introduce each newly admitted export with its checking and
  execution rules in the following cuts. Never publish a stub export.
  Test a receiver alias, declaration precedence and a missing automatic import.

#### Computed declarations and receiver calls

Resolve the base of a computed method against the canonical operator
table. Store its selector in the operator family of the owner. The five
arithmetic keys require static methods. The seven instance keys in
[part 26](../26-public-contracts.md) require public synchronous methods.
Neither kind enters a property table. Check the headers here. S4 and S5
own the use of the hooks.

A module function can name input zero `this`. Keep it in the ordinary
signature and origin numbering so that a direct call and a receiver call
have identical modes. Record the lexical value at the selector. Consult
it only after ruling out a declared member, including a private member.
Take only receiver declarations of that family. Place the evaluated base
in input zero before scheduling the remaining arguments. Use one overload
trial and one ordinary call path through lowering.

For a restricted class receiver, form the body with the written receiver
type. Match its method variables against the actual owner first, keeping
the class bounds and exact argument identities. Check explicit arguments
against those bindings and discharge the method bounds before accepting
the call. All other inputs use the ordinary inference rules.

### S3. Scalar domains and checked calls

* `types/builtins/open-numbers`, `types/formation/bounds`,
  `signatures/inputs/numeric-bounds` and `signatures/inputs/kinds`
  own the finite set when admitted. `typing/calls/candidates` and
  `typing/calls/solutions` apply [coverage](05-numeric-bounds.md#coverage-of-an-open-call).
  `instances/active`, `instances/answers`, `instances/numbers` and
  `instances/substitute` retain just the closed winner.
* `types/builtins/operations`, `types/builtins/orders`,
  `core/operations/call`, `core/operations/compute` and
  `core/storage/layout` define the closed actions and carriers.
  `typing/rows/targets`, `typing/rows/offers` and `instances/checks`
  validate the chosen action. `program/assembly/validation` rejects
  an unclosed argument, incomplete call or inconsistent failure edge.
* Migrate existing retained scalar, Error, slice and list operations to
  the published names. Update `evaluate/control/call`,
  `evaluate/operations/compute`, `evaluate/operations/lists` and
  `evaluate/operations/transfer` together. The proof runs a width
  boundary, one failing conversion and a two-result split from both
  compiler executions. A rejected proposal confers no new source form.

### S4. Storage, interior state and explicit cloning

* `types/rows/type-rows` stores the carrier application with its normal type id.
  `signatures/types/storage`, `signatures/types/capabilities` and
  `signatures/relations/releases` derive content, admission and
  conditional duties. `typing/places/transfers` and
  `typing/resources/resources` type the storage calls and the clone
  selection. `lowering/places/transfers` and `lowering/expressions/resources`
  put each transfer at its one checked evaluation point.
* `verify/state/evidence`, `verify/checks/occupancy`,
  `verify/checks/replacements`, `verify/checks/loans` and
  `verify/obligations/unfinished` verify live slots, transferred origins
  and duties. `verify/releases/release`, `verify/releases/routes` and
  `verify/obligations/fallible` close the exact prefix and displaced
  values on failure. `program/types/layouts` owns the closed end facts.
* Test holes, overlap, partial failure, simultaneous exchange, retained
  clone identity, hook failure during resize, forbidden implicit copy
  and raw use without acknowledgement. Run them before relying on the
  operations in library code.

### S5. Projection, cursor and suspension

* `typing/collections/brackets`, `typing/collections/members`,
  `typing/places/places` and `typing/rows/paths` select one projected
  method and result support. `signatures/inputs/origin-paths` and
  `signatures/inputs/origins` check the stored source path.
  `lowering/places/places` and `lowering/places/pins` preserve the
  evaluated base and keys. `core/storage/place` needs only the ordinary
  loan target after a user call.
* `typing/collections/cursor` checks the iteration pair. The loop owner
  in `lowering/statements/iteration` emits the enclosing scope, calls and branch.
  `flow/routes` preserves outward exits. `verify/checks/loans` and
  `verify/releases/retention` follow the stored source, including
  across two outstanding items. Keep built-in walks and owned sequences
  separate. Neither supplies a language interface or witnesses.

  For part 26 section 5, resolve exactly one applicable public `iterate` and
  `next` pair from the receiver and visible bounds. Store both selected
  calls and the non-null item type on the loop. A result origin naming
  the name of a loan field selects the incoming loan position of that field on
  receiver input zero. Binding, substitution and erasure preserve that
  position. Check every return against its original support, excluding
  the mutable slot and anything assigned there later.

  Evaluate the source in the enclosing scope. Keep any temporary backing
  there, then construct the owned cursor once. Each round calls `next`
  through a fresh exclusive receiver. End that loan on return. Branch
  out on null, otherwise bind the payload by its result mode in the
  fresh round scope. Use ordinary exits and suspension checks for the
  resulting places. End a live item before the cursor and the cursor
  before backing, including on failure. Only completed values owe ends.
* `signatures/types/threads`, `program/types/layouts` and
  `verify/releases/suspension` propagate the negative marker through
  aggregates, captures, erasure and outstanding ends. `typing/branches/guards`
  and special guard paths leave with the old lock form. Verify scalar
  `.value` replacement, conflicting projection keys, cursor escape,
  alias reentry at runtime and the negative and positive suspension pair.

### S6. Atomic instructions, pure data and packages

* `signatures/inputs/atomic`, `typing/resources/orders`,
  `instances/orders` and `types/builtins/orders` close width and static
  order. Only the shared matrix admits instructions. Check every pair
  before exposing it to a writer.
* `signatures/descriptions/graph`, `signatures/types/ast-types`,
  `evaluate/operations/describe` and `program/assembly/requests` bind
  the graph schema and pure slash request. `program/assembly/rounds`
  orders requests with other evaluation, including generated code.
  Keep delimiter recognition in `syntax/tokens/scan`. Transfer the
  grammar from `patterns` into the package and retire private graph
  declarations in `names/declarations/ast-source`. Run a deliberately
  different grammar against an aliased export.
* Supply the [package inputs](library-surface.md) in dependency order.
  Begin with numeric, exchange, index and text, then graph and patterns,
  then ownership, atomic tags, tables, synchronization and executor
  services. Type-check source headers and bodies for each selected
  implementation. Use interface fixtures for pending writers. Record
  those as shared checks only. No target execution is implied.
* Retire the former handlers in `typing/resources/unknowns`,
  `evaluate/operations/maps`, `evaluate/operations/texts`,
  `evaluate/operations/letters` and the corresponding special types,
  call selection, constant rows, diagnostics and lowering. Preserve
  primitive text and Join. Move behavior cases to their owning package
  with assertions for the same order, failure and release semantics.

#### S6. Ownership of the former library handlers

Resolve every package name through the importing module, including an
alias or re-export. Construct, infer, specialize, check, evaluate and
emit the resulting class, field, receiver or function by its declaration
identity. A missing package binding gets the ordinary name diagnostic.
No compiler table recognizes a library by its spelling.

| Former kinds and operations | Owner and surviving language work |
| --- | --- |
| Index and the privileged bounded subscript | common:index checks the extent, then projects with of or ofMut. Keep uint32 indexing and shared bounds proofs. |
| Map, Set, Entry, count, has, get, look, put, replace, take, include, exclude, found, reserve, clear and entry iteration | common:collections owns keys, hashing, order, cursors and displaced values. Keep list actions, Split, projected places, the ordinary cursor protocol and whole-place replace. |
| Shared, Weak, weaken, upgrade, Mutex, guard, lock, Atomic, load, store, exchange, compareExchange and fetchAdd | Package constructors, methods and cleanup bodies own state. Keep the closed Word operations and their order checks, Block, UnsafeCell, ordinary requirements, thread capabilities and suspension obligations. |
| Unknown, scalar construction, asText, asTruth, asNumber and isAbsent | The library owns the variants and tests. Keep opaque external handles. |
| Position, start, end, find, findLast, slice, offset8, offset16, at8, at16, after, next, previous and code | common:text owns the position, its storage and traversal. |
| isEmpty, byteCount, characterCount, compare, contains, startsWith, endsWith, split, replaceAll, trim, upper, lower, join, parse, toBytes, fromBytes and fromCode | common:text owns the receiver calls and conversion bodies. Keep string values, comparison operators, concatenation, character iteration, char construction and char codes. Join is the interpolation instruction, distinct from a collection receiver named join. |
| RegExp, Match, test, match, matches, swap, swapAll, rewrite, rewriteAll, divide, group and named access with their start, end and text projections | common:pattern owns grammar and matching. Keep delimiter recognition and the configured pure slash factory. |

Remove the corresponding entries from the core catalog, type domains,
offers, constructors, call inference, signatures, diagnostics and instance
substitution. Remove entry paths, special bounds, loan and release rules,
flow facts, constant rows, maps, text algorithms and letter tables from
lowering, verification, evaluation and program publication. Keep language
values and the facts of their ordinary bodies. Rust and C# use their
existing nominal layout, calls and ends. Remove the private representations,
adapter cases, printers and runtime selections for the retired operations.
Package tests own algorithm results, failure and release order. Language
tests use local declarations or arrays when only a carrier is needed.

### S7. Program, selection and handoff

Resolve [driver inputs](../11-interface.md) as ordinary exports once.
Publish their checked identities in [Driver](../program/writers.md#entry-and-executor).
The declaring class of the receiver callback supplies the closed executor
type. An application that needs this executor enters through the synchronous
wrapper of the matching `launch` overload. A selected library entry keeps
its own signature. At a fresh callback boundary, close the supplier set
before choosing the plain input or the once-only closure that moves the
input into `launch`. Keep rejection cleanup on the supplied value.
Neither a fresh callback nor a receiver callback passes demand for its
executor to the submitting body.

Close entry and driver demand together. Keep each source of a construction
request for the cycle check. A missing required identity or a construction
cycle fails selection. Ordinary recursion remains valid. Include the
executor type only when reached work uses it. Unselected library entries,
unused registrations and device-only operations contribute no host demand.

One query gives the element ended by a call for both built-in and machine
targets. Use it both to demand the end and to connect that release to
the caller in the invocation graph. Include `Storage.End`, `Clear` and
the shrinking path of `Resize`. Transfer, take, swap and removal that
returns the value preserve ownership without calling its end. Follow an
enclosed `UnsafeCell` element through ownership when the cell ends.
Keep an element clone edge independent of the release edge.

* `program/rows/program`, `program/rows/externals`, `program/rows/demand`
  and `program/assembly/validation` publish the final rows.
  `program/targets/selection/selection`, `demand`, `dispatch`, `ends`
  and `failures` in that folder close entry demand with the reached
  driver slots. `program/targets/callers` propagates the calling
  executor. `program/targets/supply` checks the executable identities.
* Remove service plans in `program/targets/selection/providers`,
  `failure`, `executor` and `wait`. Keep cycle detection for the driver
  construction edges. Retire `program/targets/shared-owners`,
  `program/reads/presence` and `program/reads/text-walks`. Remove the
  obsolete registrations from `index`, `project/input` and the host
  declarations. Exercise synchronous, async, library-only, worker and
  kernel selections with both selected and absent dependencies.
* Build the full shared tree with the seed. Run the shared suites,
  scan published data and compare the interface fixtures from all
  cuts. Provide the writers with a single commit and the corresponding
  fixtures for [the interface](../program/writers.md). No target
  implementation depends on a private intermediate representation.

## Closing the self build

With the new writers available, apply the remaining S0 edits to their
sources and library callers as part of their own changes. Select the
same compiler and matching library versions for all targets. Check
the source and the portable host projections separately. Rebuild the
combined JavaScript compiler through generations 0 to 3. Compare 1, 2
and 3 byte for byte and repeat the independent application checks.
Update a seed only through the existing reproducible seed procedure
after parity, never to bypass an input or output difference. The
migration utility has no consumer in the shipped compiler.
