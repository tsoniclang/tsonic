# P02 | Project closure and identity

[Language](../../LANGUAGE.md#project-and-names) and
[LLD](../../LLD.md#2-input-and-outcomes) govern membership. The driver
consumes one inventory, not an ambient project or an execution graph.

## Roots and orders

Use `ProjectRoot.application(key)` or `ProjectRoot.library(keys)`. No bare
key or implicit default. Require one application key or a nonempty ordered
library selection. A singleton key is an envelope field, even for an empty
inventory. A multi-root range is bounded by the admitted descriptor count;
reject a structurally impossible count before indexed reads (IN01). Retain
each key in owned storage. After decoding the entire inventory, resolve
each key, rejecting a missing (IN06) or repeated (IN07) selection. Never
sort caller data or keep a borrow of the input range.

There are three distinct orders:

- Canonical inventory order identifies the available sources, including
  those that will never be parsed. Use the [admission](../P01/PROJECT.md)
  comparator. The root index maps this order to requested position plus
  one (zero denotes a non-root).
- Canonical **reached** order governs public module positions and the
  consecutive source ranges for nodes, declarations and concrete entries.
  A non-root can be reached through source edges. Filter before assigning
  the positions; never use an inventory ordinal to index this range.
- The root answer preserves request order. For example, a library requesting
  `[z, a]` from `[a, unused, z]` without imports has public modules `[a, z]`
  and library module positions `[1, 0]`. A function called `main` in either
  module is an ordinary function. For an application, only the root module
  supplies the public name `main`. It can explicitly forward a function
  defined elsewhere. Never search dependencies for a matching name.

`CheckedRoot.kind()` selects `Application` or `Library`. Read `module()`
and `entry()` in the former or `libraryCount()` and `libraryModule(i)` in
the latter. A library can have zero executable entries. No module root has
an implicit execution context. Entry enumeration does not authorize a call.

For binding, compute strongly connected components over reached source
edges. Keep the discovery and traversal stacks local. Append each finished
component directly to its owner's file order and record its exclusive
end there. This dependency order does not renumber public modules.

## One syntax owner

Finish the local edge row before transferring it and its parsed file
to the discovery lists. Canonicalize those two lists together in place.
The discovery queue names the module at each remaining position and
the inverse names its current slot plus one. For each reached module
in inventory order, swap it into the next public position and repair
the displaced module's inverse. Translate edge positions only after
every inverse is final. Transfer each parsed file once into the syntax
owner. Use a reverse stack order internally to take files in forward
order without shifting a suffix.

Each reached file closes one set of local syntax rows and its original
line index. The program assigns disjoint contiguous node and name ranges
without copying or reparsing those rows. A dense node-to-file index
permits constant-time ownership checks. A child position is checked
locally before adding the file base. Every declaration extent ends at the
next sibling or that file's end, never at a sibling in a different file.
Reserve module scopes before local scopes. The same spelling in two files
does not imply a binding; linking needs the actual named export.

The program issues node references from one authority. A valid node of
another file fails a source-unit read with REF04. A valid node from an
independently checked identical project fails with REF02. Canonical built-in
types can be shared; declaration and type-parameter identities cannot.
Check all selected declarations, even when there is no startup function.
A syntax error in one unit cannot suppress independent errors in another.

Use one session account. Every syntax and diagnostic charge uses the actual
module key and half-open UTF-16 range. Debit each whole-tree pass by reached
file in canonical order before the pass. Each diagnostic span, including a
related declaration, resolves through its own key and retained line index.
Sort by the [diagnostic policy](../../LLD.md#7-diagnostics-and-failure-isolation).
Never use the display path as identity, even when every file has the same path.

## Authored edges

- An import names one or more bindings and requires `from` and a string.
  An export list without `from` uses local bindings. Each item retains its
  requested name and optional alias. Retain a whole-list or item-level
  type-only modifier, never both. In `{ type as }`, `as` is the requested
  type. In `{ type as X }`, the name `type` is aliased to `X`. In
  `{ type as as X }`, the requested type `as` is aliased to `X`.
  Reject empty, default, wildcard and side-effect-only forms.
- Reserve one work unit per supplied mapping as one range at input admission.
  A row relates a package instance and an exact nonrelative specifier to
  one module key. Validate owner and destination against the entire input.
  Reject an identical mapping twice (IN08). Distinct destinations are
  ambiguous only if requested. Never match the consumer's package against
  the destination's display path.
- Start with canonical roots. Each reached file acquires one ordered edge
  per written module path, including duplicates and type-only imports.
  Charge one work unit per path before resolution. Resolve its decoded text
  in the importing module, not at the process working directory. A relative
  path requires a final `.js`; match its normalized logical `.ts` source
  within that instance only. The relative-path owner appends each retained
  directory and its slash in one part, first from the importing path and
  then from the requested path. Skip a dot. A parent removes one part and
  fails at the root. Reject empty directory components and a missing
  basename. All offsets are UTF-16 positions in the original strings.
  Ask the standard catalog first. For a source path the directory
  returns an admitted module identity on success. It reports a missing
  or ambiguous destination at the original path span and spelling,
  including on normalization failure. Retain an absent edge for a failed
  occurrence unless reporting was limited.
  A destination enters the queue once. After
  discovery translate edges into reached positions, preserving occurrence
  order. No shared map keyed only by specifier.
- Index intact declarations before linking. Partition the graph iteratively
  into maximal mutually reachable groups; process dependencies first. Collect
  all named imports and exports in a group before following a single forward.
  Resolve forwards by explicit stack of group positions. Keep each
  group and its pending edges in the owner table. Enter once, leave
  the current edge pending while resolving a dependency, advance once
  when the dependency is known and retire the edge list at completion.
  A failed prerequisite takes precedence over cycle detection. A back edge to an unresolved named
  forward has no defining declaration; that is not a module cycle with real
  definitions at both ends. Propagate failed prerequisites without reporting
  new missing names or entry errors caused only by the first failure.
- For each file and name distinguish local and public namespaces. Each can
  contain both a type and a value family. A named direct export exposes only
  exported overloads, in source order. Reuse the descriptor when all
  declarations are exported. A proper nonempty subset gets its own
  descriptor and stores only its additional declarations. A local export list explicitly
  exposes the named local binding. A type-only link never forwards values.
  Clashing contributions to the same namespace are BIND01, not overloads
  merged across modules. Discard pending edges at settlement.
- `program.link(node)` is applicable only to `Link` and `TypeLink`. Its
  `source()` denotes the immediate supplying source module (the same module
  for a local export) unless `standardModule()` identifies a standard module; `typeDeclaration()` and `valueAt(i)` refer to the original
  definitions, with `valueCount()` bounding the family. No synthetic
  forwarding declaration or execution context. Reject other roles with
  REF04 and foreign programs with REF02.

| Source cause | Site and evidence |
| --- | --- |
| LINK01 | Missing or invalid destination, including relative escape, at the written path |
| LINK02 | Multiple declared destinations at the written path |
| LINK03 | Unknown or hidden export at the requested name, with hidden definition if present |
| LINK04 | Forward back edge at the requested name with its active binding |
| LINK05 | Type-only import or export of a value alone, with its original declaration |
| LINK06 | Value use of a type-only binding, with that binding |

Compare the reachable and cyclic groups against independent small graphs
and exercise deep forwarding, both successful and circular. Cross the
package owner, reorder descriptors, and put a tempting physical neighbor
next to the importer. Neither file reading nor publication may resolve
names again.

## Compiler declarations

The application selects a standard compiler catalog and a Boolean
`prelude` choice, enabled by default. Project admission constructs its
closed set of declarations, not a public list of assignable roles.
Source and package data cannot supply, replace or remove a compiler row.
Reject attempts to remap a reserved standard module at the input boundary
(IN08). No global checker state. Resolve an explicit import from
`"tsonic/core"`, `"tsonic/collections"` or `"tsonic/resources"` through that catalog, with the usual occurrence, work and
alias handling but no fabricated source file, dependency component, body
or startup entry. Unknown members are LINK03. Only an unbound name in an
enabled namespace can consult the core declarations implicitly. Collections are explicit imports only. A failed
explicit binding or a type-only edge is not permission to try again.

Scalar names have one canonical definition with a type and a conversion
role. The type has no generic arguments. Calling a conversion requires
one numeric input; naming it alone does not produce a function value.
Expose the actual source and destination types on the selected signature.
The [conversion decision](../../VALUES.md#explicit-numeric-conversions)
selects preservation, integer reduction, direct rounding from integer,
truncation with range fault, or floating rounding. No runtime numeric
conversion or JS representation is chosen by the binder.

The value-only core operations `checked`, `copy` and `is` have no entry in the type
namespace. Each can pass through an ordinary named link; requesting it in
a type-only link reports LINK05 with no fictitious defining source.
`mut`, `Movable`, `Copyable` and `ImplicitlyCopyable` have type roles only.
Distinguish core roles by kind() before requesting a scalar domain.

Use `link.typeCore()` and `link.valueCore()` for original compiler
declarations, including after a source re-export. The latter is absent
for type-only imports. A bound use exposes `core()`, distinct from
a source declaration reference. Resolve it with the same program's
`core(reference)`; equal numeric positions in another program or domain
do not authorize a read. Alias expansion can yield the same type without
giving an ordinary alias the conversion role. Check all scalar pairs,
both prelude settings, a local value shadowing just the conversion, a
source package named like the core, a failed import, crossed references,
and the actual resolution and selection limits.

## Constant identity and demand

A module constant is one value binding, not an overload family and
not its own type. Retain the declaration behind re-exports. A type-only
request cannot see a value alone. A coincident type name does not
authorize construction. In an initializer resolve each name in its own
module. In a body, locals and parameters still take precedence.

Reserve declaration contexts in source order. Resolve annotated types
before initializer checking. An inferred type needs the types of names in
its expression, even in an unchosen arm. Walk these dependencies using
explicit frames, one work unit per inspected syntax site. A declaration
already typed breaks that dependency. On completion use the established
expression type for both the declaration and its name. Check each
initializer with the ordinary expression owner; in particular a constant
reference is not a flexible literal. Never manufacture an executable
entry, block or writable location for a constant.

Only the root invocation of a module constant checks an initializer.
A nested arrow has its own result and a contextual inquiry cannot
enqueue requests. Append mandatory initializer sites in the same order
as their checked decisions. Save and rewind their prefix with the body
mark, then service settled sites through the module evaluator.

Keep value requests distinct from type requests. Use the
[mandatory evaluation rules](../../GENERICS.md#mandatory-evaluation).
For example, `const left:boolean = true || right; const right = left;`
does not need right to compute left. Use a demand stack and memoize
by initializer identity, not spelling. Debit before opening each
operation or following an input, including a reference to another
initializer. Do not evaluate an unchosen arm. Still check its static
shift obligations once all constant values are available. Preserve
runtime faults outside mandatory evaluation. For an ordinary operation
requiring a statically known scalar, require the entire expression to
qualify; a module constant is known by its already computed result.

A static argument in an initializer can require another constant's value
before that declaration has been checked. Suspend at the use, abandon
provisional body selections, diagnostics, requests and inferred obligations,
but keep the work spent. Prepare the dependency on the same explicit stack:
type its initializer if necessary, then evaluate its value. Resume the
caller only after the dependency settles. Do not revisit its already
scanned type dependencies. Only source dependencies belong in the cycle
trail: preparing an initializer to answer its own value request is not a
second read. A cycle through a required value is not pure type inference.

| Cause | Primary and ordered related locations |
| --- | --- |
| CONST01 | Inference request; unresolved type dependency reads through the closing edge |
| CONST02 | Required value request; executed reads through the closing edge |
| CONST03 | Required value request; executed reads and a non-evaluable operation or non-materializable result |
| CONST04 | Required value request; executed reads, failing operation and exact numeric cause |

Charge the request trail before building its related sites. Keep NUM04
for a statically invalid shift count. Do not repeat a failed dependency
diagnostic in every reader. Unrelated requests must still be checked.
Do not use resource refusal as an unknown result.

Publish the definition's `ModuleConstant` use and each `ConstantRead`
with the exact declaration and static type. Keep the selected scalar
alternative in `constant().kind()` even for a wider declared union. Numeric
payloads are high and low words, not a host float. A constant declaration
consumes no instance budget. Check its binding, annotations, initializer
uses and coverage in the same publication pass as callable declarations.

## Dependencies between calls and initializers

Check each initializer against the headers it uses before evaluating
it. A header waiting for a value does not prevent checking an unrelated
initializer. Follow prerequisites with the same declaration stack as
body and value requests. Give each waiting domain or declaration one
task in the header table. Each prerequisite records a source site and
either a task key or a constant declaration. Keep the key on the demand
stack and the cursor, active depth and completion in the owning row.
Advance past an input only after the needed answer is available.
Release this table after the header work settles.

Preserve actual request sites across suspended
headers and include executing calls between the last such suspension
and the closing read in a cycle diagnostic. A concrete required invocation evaluates actuals in source order
and uses the selected declaration, never an overload search from actual
values. Only execute an available checked body. The checker, not the
evaluator, opens a missing declaration. The session keeps one ordered
stack of demands. Each step holds its source and the exact body,
initializer, signature task, witness requirement or instance key.
Keep this path readable while checking the active item. The driver
owns the mutable initializer and specialization cursors separately.
Create each cursor on entry, use the top cursor for that role, and
remove it only on completion of its matching request. A pending
application preserves the caller until the application is opened.

Nested initializer reads identify their enclosing active
request until answered. A shared dependency with an answer is not a cycle.

If a module evaluation waits for a function, retain its execution stack
including evaluated arguments and local state. Resume that operation when
the producer settles. If checking a function itself needs another producer,
discard just that unpublished check's decisions, grants, demands, pending
requirements and provisional findings, including unfinished loop rounds.
Charge for reopening its range before clearing it. Check it afresh after
the producer. Never reset consumed work, steps, storage, or a refused
limit. A diagnostic ceiling already hit before a demand still wins.
Failed producers do not acquire a body, turn into constants or cause
consumers to open an unchecked initializer.

A flow truth query cannot assume the result it helps compute. For
`const result = test(false)`, a read of result behind a runtime
parameter may be unexecuted. Keep both possibilities while checking
such a test with no independent answer. An actual execution that reads
that pending result instead reports CONST02. Keep the provisional flow
answer out of the ordinary operand cache. A later demand must still
observe the producer or diagnose the dependency. An explicit static input or
a mandatory operand check cannot substitute an unknown value. Ordinary
recursive calls need only a header for selection; recursion during
evaluation executes distinct activations and spends the ordinary
evaluation budget. Keep every inducing call in the diagnostic trail.
