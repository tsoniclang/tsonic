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
  supplies the entry. Never search dependencies for a matching name.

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
