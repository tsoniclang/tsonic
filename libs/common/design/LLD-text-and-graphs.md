# Text, patterns, failure and evaluation data

This implements sections 2 and 7 of the package surface in the library contract,
the results in library-results and the public contracts of the public contract.
The common package imports its dependencies explicitly. The prelude
for clients exports the text receivers, pattern vocabulary, collections,
and index. Read error.message directly. Import exchange separately from common:ownership.

## Representation and work

* In text/positions a Copy Position has one private uint32 index. Compare
  indices without reading either text. Use text.code(p), text.next(p),
  text.previous(p) and text.after(p, part). Code and next return null at
  the end, previous at zero, and after on a mismatch. An empty part
  matches at every valid boundary. Move one whole scalar per step.
  Reject an input past the end or inside a scalar with a report, including
  on empty searches, empty parts, offset conversions and both slice ends.
  A valid offset in another receiver succeeds. Constructors at8 and at16
  still return null for an invalid numeric offset. Convert non-native
  coordinates by walking the prefix once. Native conversion validates
  the offset directly.
  Each selected unit module declares the encoding as a constant.
  C# and JavaScript use UTF-16. Rust and Mojo use UTF-8.
  Mandatory evaluation follows the selected provider's unit. Only the
  target-independent source form defaults to UTF-16.
  The platform provides unit access, unit scans and construction. Count bytes,
  validate UTF-8 and handle case in the package. For compare, text/scan
  walks the two scalar streams until they differ or one ends. C# and Rust select
  the equivalent platform:text comparison on two borrowed inputs. All
  forms return −1, 0 or 1 and preserve scalar order across the boundary
  between the basic and supplementary planes.
  Retain the existing Unicode 17 tables and the context for final sigma.
* Common trim selects its half-open range with the common whitespace
  predicate. Lend the unchanged receiver directly. Otherwise use the
  private provider operation
  `borrowUnits(text: string, first: uint32, last: uint32): borrow<string, text>`.
  Check ordered scalar boundaries as for sliceUnits. Rust lends a str,
  Mojo lends a StringSpan, JavaScript slices and C# takes a substring.
  Evaluation computes the same value. Public slice still returns an owner.
* Forward find without a position constructs the start once. The overload
  with a position checks its boundary even for an empty needle or a start at
  the end. Both pass a valid position to the same private search. It returns
  that position for an empty needle and passes a nonempty search to
  text/scan. The ordinary implementation uses Needle, including in
  target-independent evaluation. Rust and C# select the same native
  search entry in the library. Call platform:text.findUnits once with
  both borrowed values and the absolute starting unit. Search only
  the suffix, return null on a miss and use Position.fromUnit on the
  original text for a hit. No prefix reconstruction or Needle storage
  is needed on either native path. Each supplier has a paired body
  that counts its own native units during evaluation.
* text/needle owns Hit, the prefix links and the two advancing offsets in one input text
  shared by ordinary forward search, last, split and replace.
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

Share a dynamic program through Arc. Its owner also holds the engine
on JavaScript. Use Clone for explicit duplication. A dynamic clone
retains its owner. An explicit clone of a literal takes the prepared
data into a new owner. No search duplicates a program or its tables.

A generator cannot retain borrowed inputs under the concurrency contract. Return an
iterable holding the loan of RegExp and the immutable input string.
Its iterate hook creates an independent cursor with a next hook.
Use the same query for find and each advance. Copy the group names
into the existing capture slots on success. A Match can therefore
outlive both the input expression and the cursor.

The JavaScript supplier keeps up to 256 entries by literal spelling
and flags. Evict the earliest inserted entry on a miss at capacity.
An evicted expression can be prepared again. Keep the bound even
if a caller invokes the pure factory with runtime strings. A dynamic constructor makes its own engines without that
cache. Use a plain engine for tests and the indices variant for
capture queries.
Reset the cursor even after a failed call. A suspended sequence holds
its own next boundary. The engine can service a nested call between
matches. A match owns its captures, names and source after the search advances.
Replacement snapshots the match before invoking a callback. After an
empty match advance only the search. Split omits capture groups, skips
an empty match at the piece start and never seeks a start at the end.

## Failure and graph boundaries

The platform returns a nullable owned Fault over the original host
exception, including a retained cause. Read it on any thread without
claiming the payload. Only common:host-failure constructs the nominal
kind and immutable detail. Common:failure re-exports them.
Error delivery owns the report. A read of the message or host detail
preserves that report and its delivery state. Stack and terminal failure
belong to the platform. Unknown owns the selected scalar or a retained
host identity. Keep absence as a separate case. Never infer an object's
contents by reflection. The wrapper is bound to its thread.

The syntax tree interface defines the graph vocabulary. Only an evaluation request
supplies a graph. Private constructors take ownership of child nodes
and arrays. Type references copy and compare by closed type identity.
Public lists remain read-only through their node. No graph path calls
a writer or native supplier.

## Native fault numbers

`platform:diagnostics.fault(error)` returns null for a local error.
For a host error, map the native error number or symbolic code
directly to a kind below. Preserve an unclassified error as Other.
These are explicit interface values shared by all four targets.
Never parse a message, depend on enum layout or register tag classes.

`Fault.kind()` returns the uint32 below. `code()` returns the original
int32 if numeric. `name()` returns the original string if symbolic.
An unavailable field is null. A numeric zero is present. If an origin
supplies both facts, the public nativeCode retains the numeric code.
The host detail can outlive the raw snapshot. Reading it never
changes the single delivery flag.

| Number | HostKind | POSIX names |
| ---: | --- | --- |
| 0 | `Other` | ELOOP and every unlisted code |
| 1 | `NotFound` | ENOENT |
| 2 | `NotDirectory` | ENOTDIR |
| 3 | `PermissionDenied` | EACCES, EPERM |
| 4 | `AlreadyExists` | EEXIST |
| 5 | `IsDirectory` | EISDIR |
| 6 | `DirectoryNotEmpty` | ENOTEMPTY |
| 7 | `InvalidInput` | EINVAL |
| 8 | `ReadOnlyFilesystem` | EROFS |
| 9 | `CrossesDevices` | EXDEV |
| 10 | `TooManyLinks` | EMLINK |
| 11 | `Busy` | EBUSY, ETXTBSY |
| 12 | `NameTooLong` | ENAMETOOLONG |
| 13 | `NoSpace` | ENOSPC |
| 14 | `TooManyOpenFiles` | EMFILE |
| 15 | `SystemFileLimit` | ENFILE |
| 16 | `NoBuffers` | ENOBUFS |
| 17 | `OutOfMemory` | ENOMEM |
| 18 | `FamilyUnsupported` | EAFNOSUPPORT |
| 19 | `AddressUnavailable` | EADDRNOTAVAIL |
| 20 | `ConnectionRefused` | ECONNREFUSED |
| 21 | `WouldBlock` | EAGAIN, EWOULDBLOCK |
| 22 | `BrokenPipe` | EPIPE |

On every target, a second close of the same `platform:io` Endpoint fails.

## Contract programs

Use a positive and a rejected client per public module. A separate
package binds slash to its own constant grammar. Pair each measured
operation with the same workload and observable result in each target
language. Build and run these programs only when the new source
contracts are available in the compiler.

## Static orders, graph declarations and slash requests

The overloads in sync/orders.ts are the concrete signatures of library
surface §5. Each success tag fixes one of 0, 1, 2, 3 and 4. For each,
offer three independent failure tags fixing 0, 1 and 4. The five
success-only calls pair 0 with 0, 1 with 1, 2 with 0, 3 with 1 and 4
with 4. With neither tag use 4 and 4. Each of these 21 overloads calls
the checked primitive directly. A union cannot stand in for a tag.
The previous value originates in the receiver.

The public graph is exactly the type, function and expression vocabulary
of the syntax tree interface. Keep LaterType and LaterExpression private. TypeReference
compares the closed type. ClassType compares the declaration and exposes
its ordered, possibly absent argument references. Only evaluation
supplies those two private identities. A quoted function contains an
expression result. There is no statement node.

The pattern reader and literal share the edition 15 grammar, including
the 15.1 name ranges used by the scanner for capture names and references.
Use the pinned property aliases for the grammar and the Unicode 17.0
sets and folds for matching. A reader error retains its half-open range
in UTF-16 units of the original spelling. The factory returns the start
and the flag selector in Problem. Translation keeps the spelling and
scalar values without positions into a particular target's storage.
A target search obtains positions from the text unit module. Only
dynamic construction needs a shared owner.

Keep the six reader checks, the Test262 corpus and the factory probes
with the common package. Run the checked reader through the evaluator
with the actual package modules, including on randomized inputs.
