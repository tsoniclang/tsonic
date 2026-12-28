# Text, patterns, failure and evaluation data

This implements sections 2 and 7 of the package surface in part 16,
the results in library-results and the public contracts of part 26.
The common package imports its dependencies explicitly. The prelude
for clients exports the text receivers, pattern vocabulary, collections,
index and error message. Import exchange separately from common:ownership.

## Representation and work

* A position owns the immutable string and its boundary. Equality of
  the backing values permits a position to cross equal allocations.
  Validate ownership before comparing offsets, taking a slice or
  beginning a search. Advance by the width of one scalar. Reject an
  interior unit. Convert foreign widths by counting the prefix once.
  Each selected unit module declares the encoding as a constant.
  Evaluation, C# and JavaScript use UTF-16. Rust and Mojo use UTF-8.
  The platform provides unit access and construction only. Count bytes,
  validate UTF-8, compare scalars and handle case in the package.
  Retain the existing Unicode 17 tables and the context for final sigma.
* Search keeps prefix links for the needle and two advancing positions.
  A hit is a half-open span. Split reuses the needle, accepts adjacent
  hits and keeps the empty ends. Join consumes the parts in order.
  Pattern and text overloads share the same declaration module.
* Read an integer as a magnitude with a sign-specific limit and check
  before each multiply and add. Reuse the decimal ratio, rounding and
  shortest output routines for all four floating widths. Round once
  against the requested precision including subnormal carry. Preserve
  negative zero. An exact projection must recover the original numeric
  value, including its zero sign. Exclude lossy conversions before
  performing an integer conversion.

## Pattern lifetime

Read the entire pattern before the flags. Use the shared grammar and
property names for both entry points. Map errors to UTF-16 source offsets
in the flagged spelling. Translate the accepted grammar once.
Keep the ordered names and group numbers with the alternatives and terms
as ordinary constant data. A literal stores this data directly. No map
allocation, platform handle or running cursor belongs to a constant.

A dynamic owner shares the prepared program through Arc. Use Clone for
explicit duplication. Borrow the program for test and find. A detached
sequence must own a program until it closes. Retain the dynamic owner or
take an explicit structural copy of the literal data for that sequence.
Never reparse or translate in a search. Preserve the input and the
boundary for earlier context. Keep alternatives and backtracking state
private to the running search.

The JavaScript supplier associates the prepared description with its
engine. Retain neither the caller nor its input through the cache. Use
a plain engine for tests and the indices variant for capture queries.
Reset the cursor even after a failed call. A suspended sequence holds
its own next boundary. The engine can service a nested call between
matches. A match owns its captures, names and source after the search advances.
Replacement snapshots the match before invoking a callback. After an
empty match advance only the search. Split omits capture groups, skips
an empty match at the piece start and never seeks a start at the end.

## Failure and graph boundaries

Error delivery owns the report. A read of the message or host detail
preserves that report and its delivery state. Stack and terminal failure
belong to the platform. Unknown owns the selected scalar or a retained
host identity. Keep absence as a separate case. Never infer an object's
contents by reflection. The wrapper is bound to its thread.

Part 22 defines the graph vocabulary. Only an evaluation request
supplies a graph. Private constructors take ownership of child nodes
and arrays. Type references copy and compare by closed type identity.
Public lists remain read-only through their node. No graph path calls
a writer or native supplier.

## Contract programs

Use a positive and a rejected client per public module. A separate
package binds slash to its own constant grammar. Pair each measured
operation with the same workload and observable result in each target
language. Build and run these programs only when the new source
contracts are available in the compiler.
