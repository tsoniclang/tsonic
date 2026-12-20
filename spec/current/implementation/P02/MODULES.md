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

## One syntax owner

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
  within that instance only. A destination enters the queue once. After
  discovery translate edges into reached positions, preserving occurrence
  order. No shared map keyed only by specifier.
- Index intact declarations before linking. Partition the graph iteratively
  into maximal mutually reachable groups; process dependencies first. Collect
  all named imports and exports in a group before following a single forward.
  Resolve forwards by explicit stack. A back edge to an unresolved named
  forward has no defining declaration; that is not a module cycle with real
  definitions at both ends. Propagate failed prerequisites without reporting
  new missing names or entry errors caused only by the first failure.
- For each file and name distinguish local and public namespaces. Each can
  contain both a type and a value family. A named direct export exposes only
  exported overloads, in source order. A local export list explicitly
  exposes the named local binding. A type-only link never forwards values.
  Clashing contributions to the same namespace are BIND01, not overloads
  merged across modules. Discard pending edges at settlement.
- `program.link(node)` is applicable only to `Link` and `TypeLink`. Its
  `source()` denotes the immediate supplying module (the same module for a
  local export); `typeDeclaration()` and `valueAt(i)` refer to the original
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
