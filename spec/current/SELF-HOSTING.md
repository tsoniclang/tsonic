# Self-hosting is a constraint on the first file

See the [JavaScript verification record](../../docs/guide/verification.md) for measured results and limits on 22 December 2026.

**Objective:** the compiler sources themselves must be economical inputs
to both a CIL and a Mojo backend. This requirement applies to architecture,
language usage, memory ownership and tests **now**. Building those backends
remains separate work. Producing native user programs and running the
compiler natively are two different milestones.

## 1. One source, different execution environments

```text
         one portable compiler source + language library contracts
                  |                  |                    |
           Tsonic -> JS         Tsonic -> CIL        Tsonic -> Mojo
                  |                  |                    |
             Node process       managed process        native process
                  |                  |                    |
        Node platform I/O       .NET platform I/O     Mojo platform I/O
                  +------------------+--------------------+
                                     |
                         same input and answers
```

The seed is the ordinary TypeScript toolchain used to build the handwritten
implementation for the first Node run. It does not check user programs or
supply their AST. Eventually the compiler accepts the very same portable
source and emits a compiler. There is one scanner, parser, binder, solver,
evaluator, flow analysis and JS emitter, not one implementation per host.

During bootstrap use a deliberately small **implementation subset**:
source accepted by the strict seed build and by Tsonic with identical
intended operations.
This is a discipline for the compiler authors, not a requirement for users
to pass stock TypeScript checking. A Tsonic program can use extended type
rules that the seed does not know. Its compiler implements those rules
**as algorithms**, without having to use them to build itself.

For instance the checker can implement higher-kinded application with
a typed constructor ID and indexed argument list. Its own source does
not have to apply a TypeScript type parameter as `F<T>`. The parser can
recognize `@reference` without using any TS decorator in its implementation.
The ownership engine can analyze `using` without relying on JS finalization.

## 2. Portability boundary

| Portable, built from the same source | Platform bindings, never consulted for meaning |
| --- | --- |
| Project validation, all specifier and alias resolution over supplied inputs, decoding rules, syntax and source locations | Directory enumeration, physical paths and bytes, config source and package acquisition |
| Types, checked operations, work lists, scalar arithmetic, static evaluation, diagnostics and deterministic ordering | Typed primitives for buffers, exact magnitude storage, text access, allocation and synchronous IO |
| JS representation decisions, dependency planning and source printing, including escaping rules | Writing artifacts, launching Node, reading results, process exit, clocks used only for measurement |
| Stable source outcomes and structured error categories | Human renderer, terminal encoding, filesystem errors, external tooling and build/test harnesses |

The same portable compiler running on .NET or Mojo must still be able
to **emit JS**. The host platform is not a default target. No algorithm
may branch on Node, CLR, Mojo, JIT behavior, path separators or process state.

Use the library boundary for **operations**, not a generic platform object
passed through every function. A vector provides reserve, append, length
and indexed access. A typed associative collection provides actual key
lookup and insertion. Neither needs filesystem access. A resolver receives
explicit module and package data, not pre-resolved edges or a callback
to an installed checker or platform loader.

## 3. Source rules for the portable implementation

> These rules described what the first compiler could read. They are replaced by section 10 of the [high-level design](HLD.md). The compiler source uses the whole language.

| Use | Do not rely on |
| --- | --- |
| Named classes with typed fields and constructors, nominal keys, closed alternatives, direct helper functions | Anonymous structural records as the semantic identity of values; intersections of object types, mapped/conditional types, open dictionaries of metadata |
| Fixed-width integers for counters and IDs, exact values for source numbers, explicit overflow handling | JS Number as a native integer domain, implicit truncation, machine word arithmetic in source semantics |
| Direct fields, simple typed loops, explicit work stacks, qualified library methods | Prototype or descriptor operations, `any`, type assertions, inferred reflection, object enumeration order, `instanceof` hacks |
| Explicit ownership, short reads, mutation of real stored fields or owned buffers, small copied values | Copies of large records in a loop, mutating a caller's scalar through a JS value parameter, references into reallocated storage |
| Typed results for ordinary input errors, immutable input facts, bounded diagnostics | Exceptions for routine branch control, JS error object identity, nondeterministic catch-and-retry |
| Ordered ranges and typed collections with known native counterparts | Direct Node collections as the portable API, array holes, iterator objects, promises or closures allocated per node |
| Synchronous demand processing and explicit state | Per-request async scheduling, implicit task-local context, stack depth proportional to arbitrary input, global current checker |
| Static TypeScript-compatible signatures, explicit value classes and simple ordinary type parameters | Runtime TS decorators, overload bodies with signatures rejected by the seed, erased runtime type tests on type parameters |

Core and collection imports resolve to genuine implementations of the same
specified operations on each host. The Node seed must execute real semantics
within this subset. No identity stub for an unsupported operation, second
checker, compiler-specific rewriting pass, preprocessing or handwritten
alternate compiler. Exclude a construct from compiler implementation code
if its actual execution would differ. In particular:

- Declare each instance field with its storage type and install it
  explicitly in the constructor. Keep dependencies in initialization
  order, including members built from an earlier field. Do not depend on
  seed-only field initializers or automatic default values. Give
  internal operations fixed arity. Pass optional data as a typed
  alternative and pass access, lifetime and result conventions from
  the decision that chose them. The documented seed project input
  defaults remain part of its public admission interface.
- Use ordinary conditional branches for closed alternatives. Evaluate a
  computed selector once, keep grouped cases together and make updates
  exclusive. A total decision may pass only the remaining `never` case
  to an unreachable arm. Partial decisions specify their own outcome
  for the other cases.
- Use `while` or `for` in portable loops. For a mandatory first pass,
  place the termination check after the work in a `while (true)` body.
  Keep an ordinal update separate from the use of its new value. A
  diagnostic helper that reports and returns false to its caller has
  result type `boolean`.
- For the internal control cursor, use a closed set of module constants
  of one nominal, implicitly copyable type. Compare their values inside
  that type. Each represents a single small ordinal, with no allocation
  on traversal or dependence on object identity. Keep payloads in
  their own typed stacks. Reject an unhandled operation at a consumer.
- Represent a missing observation with `null`. Check the receiver before
  accessing a field or evaluating arguments. Keep a computed lookup in
  its original execution path and inspect its result once. A present zero
  or false still supplies a value. If a projected result can itself be
  absent, apply coalescing to the result as well. Install optional
  working storage with an explicit null check inside the selecting
  branch. Preserve its first-use cost and the first recorded observation
  across later visits.
- Use published scalar operations or prove the range of the actual update.
  If an ordinal is below an admitted length, increment only when the next
  value is representable. Do not assume that every JS `+` wraps. Numeric
  *user* semantics are implemented using exact operations, not accidental
  arithmetic of the host.
- JS assigns an object reference where Tsonic might copy a value. Small
  implicitly copied compiler keys must be immutable. Never rely on aliasing
  between two value bindings. Transfer large owned state once or mutate its
  actual storage under exclusive access. Keep mutation local enough to
  audit in both executions.
- Bind a fresh owner with `let` when it needs exclusive access, even
  when its binding is never replaced. Use writable private fields for
  the owned tables a constructor or mutable method fills. A read-only
  binding or field cannot supply a mutable receiver. When a consuming
  pop hands back a value that must be edited, bind that value before
  obtaining the exclusive grant.
- Select decisions by their closed operation role and typed fields. No
  runtime generic reflection. Public alternatives may use named result
  classes and typed accessors. Do not assume the seed can observe an
  erased type argument or recognize a Tsonic pattern expression.
- Use no implementation annotation whose required behavior consists of
  passing a JS primitive by reference. Mutate a cursor's own field or
  return the new value. No universal box to pretend a local is a pointer.
  Keep read inputs unchanged. Advance a local scalar or an identifier
  into the owning table for traversal. State each function result and
  distinguish a projection borrowed from an owner from an independent
  value.
- Give each borrowed result an unambiguous storage origin. For a row
  borrowed from the receiver, take a simple numeric index by value with
  `owned<uint32>`. An ordinary read index would also qualify as an origin.
  Return a key when lookup and storage belong to different owners. Obtain
  the loan from the storage owner at the use site.
- Core definitions, element storage, exact arithmetic, tables, Unicode and
  text output are part of the bootstrap dependency inventory, not free
  services. Give each the same semantic tests on all hosts. A missing
  binding is a concrete dependency, never permission to grow a JS emulation
  library or import an old compiler.

### A small operation both compilers must accept

```ts
import type { uint32 } from "tsonic/core";

export function fits(start: uint32, width: uint32, length: uint32): boolean {
    return start <= length && width <= length - start;
}
```

For `start = 4294967294`, `width = 4` and `length = 4294967295` the
answer must be false. Testing `start + width <= length` accepts the range
under wrapping uint32 and rejects it under seed Number arithmetic. That
is exactly the kind of plausible TypeScript that must **not** enter the
compiler. The subtraction above runs only after the order check; it is
in range and exact for these domains. An empty end range, an exact fit,
a start past the end and the overflow case gave true, true, false, false
in Node (transpiled snippet), Rust u32 and .NET UInt32. The addition
version disagreed exactly as predicted on the last case. No Mojo run or
Tsonic self-build is implied. Repeat at the actual range owner.

### Minimum host library contract

The seed toolchain type-checks genuine typed declarations of the following
services and executes their Node implementations. The source checker binds
the same operations by canonical declaration. An intrinsic understood by
the source checker is usable by portable compiler code only if its specific
use is also meaningful under the seed. Keep primitive behavior and bindings
separate from the algorithms being compiled.

| Need | Minimal operation | Invariant |
| --- | --- | --- |
| Source text | Read scalar and advance byte and diagnostic coordinates, compare slices, append to an output buffer | No assumption that UTF-8 bytes, Unicode scalars and UTF-16 units coincide; no repeated conversion of entire files |
| Numbers | Fixed-width primitives, exact multiword magnitude operations for literal rounding and bounded byte storage | Common rounding policy in the portable scalar owner, not delegated to whichever parser the host ships |
| Rows | Owned growable vector with count, reserve, append and scoped access | No borrowed element retained through resize; range arithmetic checked before allocation |
| Interner | Lookup or insert by exact typed key with explicit equality | Equal keys reuse one ID; hash collisions and iteration order cannot change answers |
| Outcomes | Typed success/error value with branch-specific payload access | A present zero and a failure differ; no implicit error throw, structural downcast, object inspection or general tagged JS value |
| Work sets | Typed index ranges, stack and membership bits over admitted ordinals | Bound cardinality first; no closure/vector per entry |

Keep ordinary implementations of text, arithmetic and storage operations
in their portable library owners whenever expressible. A host binding
supplies a native facility, not a second implementation of a language
decision. At P00 classify actual operations and implement only the ones
needed by the current slice. At G04 and G05 all required bindings must
be inventoried, available and tested. A library dependency not checked
as portable code must be an actual external boundary with a tested contract,
not a way to hide the checker outside its own compilation.

### P00 source inventory

Use the single strict NodeNext build in `tsconfig.json`. Its emitted declarations
are the input to the strict clients under `test/`. P00 has no published
package entry. Neither the portable source nor its unit clients depend on
a compiler SDK. Tests and the seed toolchain are build tooling, not portable
compiler operations.

| Source under `src/` | Responsibility | Native storage or operation |
| --- | --- | --- |
| `model/range.ts` | Portable bounds check over admitted unsigned operands | Compare, then subtract in the same width. |
| `model/source.ts` | Portable forward cursor, bytes consumed, UTF-16 line starts and diagnostic lookup | One mutable cursor, one growable row vector. A lookup carries a branch and a single unsigned payload, never a pointer into the vector. |
| `platform/core.ts` | Seed spellings for signed and unsigned 32-bit scalars, binary64, read loans and exclusive receiver access; check external widths | Fixed-width scalar equivalents and direct exclusive receiver access. Only actual object fields are mutated in the seed. |
| `platform/wide.ts` | Exact integer arithmetic, signed and unsigned bit extraction | Bounded multiword operations. Only the scalar owner decides source width, checked overflow and rounding. |
| `platform/bits.ts` | Portable immutable numeric encoding | Two unsigned words, high first. Place narrower payloads in the low word. |
| `platform/ieee.ts` | Bit-preserving float reads and writes with an explicit precision | Reinterpret the selected format and pack at its own precision. No decimal parsing or shared mutable state. |
| `platform/utf8.ts` | Host byte admission and strict decoding | Decode the supplied view once, preserving an initial BOM. |
| `platform/text.ts` | Immutable portable SourceText, scalar and slice boundaries | Share the admitted text by value along with its byte and UTF-16 lengths. |
| `platform/strings.ts` | Indexed scalar and UTF-16 string operations | Direct UTF-16 access or a contiguous decoded unit buffer or indexed view. Never rescan the prefix on each access. |
| `platform/unicode.ts` | Unicode identifier property membership and ordered scalar or text append | Unicode property tables and a growable text buffer with a single immutable result. |
| `platform/uint32-vector.ts` | Portable bounded packed vector, reservation policy, append, replacement and indexed access | Count and limit plus one owned buffer. |
| `platform/words.ts` | Packed unsigned buffer allocation, growth, capacity, load and store | Contiguous UInt32 storage. Growth copies just the live prefix. |
| `platform/text-index.ts` | Portable bounded text interning and lookup | The admitted count limits new keys only. Existing keys still resolve at capacity. |
| `platform/list.ts` | Typed growable rows and scoped read or exclusive access | One privately constructed buffer, dense order, no projection allocation. |
| `platform/names.ts` | Exact forward and reverse lookup, first-insertion ordinal | A dictionary and ordered key storage with one owner. Never derive IDs from map iteration. |

For a self-build resolve the relative core import and the selected core
catalog to the **same declarations**. Seed type names do not grant intrinsic
authority to a user's aliases. `SourceText` is an implicitly copyable immutable
library value. It owns no borrowed input bytes. Vectors and indexes are owned,
not implicitly copied. The host-specific byte decoder is outside the portable
closure. Check the supplied byte budget before decoding; malformed UTF-8 is
distinct from capacity refusal. Preserve even an initial U+FEFF in the text.

The input root for the portable modules is `src/`. The Node acquisition
operation `readFrontend(packageInstance, sourceDirectory, limits)` takes
this directory explicitly. Maintain the portable file list alongside the
binding providers in `project/node.ts`. Every production module belongs
to exactly one of the portable list, the host declaration providers or
the Node driver itself. Reconcile these sets against the strict build
inventory whenever the source tree changes.

Select the portable files in listed order followed by the supplied host
declarations as ordinary library roots. This keeps every implementation
in the self-check even if a source edge disappears. Use one caller-supplied
package instance, source-relative logical and diagnostic paths, no
mappings and no prelude. Keep the Node driver out of the input. The only
public package entry remains `index.ts`. The file client returns the
project or an IO failure. The checker receives the same public project
type as for any other library.

For `platform/core.ts`, pass `coreBinding(packageInstance)` as a library input
to `readProject` alongside ordinary file inputs from that same instance such as
`model/range.ts` and `model/ids.ts`. Its type exports forward the selected
`tsonic/core` declarations and its Error constructor comes from
`tsonic/resources`. Neither the file path nor the seed definitions grant
authority. Forward the canonical `move` value and `origins` type through the same
module. A read selected by a credential can borrow only from the program
that validated it. Use the explicit receiver origin on that result. The
seed erases the origin type while preserving the actual borrowed value.
For an independent working table with no observable cleanup, moving a
whole owner on its last use passes its existing JS storage directly to
the next owner. That transfer needs no runtime operation apart from the
handoff. The same rule applies in the seed and the generated JS. The
source checker alone proves last use and authority. Do not use a direct
handoff to take an element out of a live container or to skip a drop.
Use the list’s consuming operations for its elements.

Pin the two ordinary external operations to their complete
source and revision. Both take a single read input, retain nothing,
have no callback and can run on any thread. The width predicate validates
the host carrier at the seed boundary and succeeds for every admitted
uint32. The invalid-range operation never returns normally. It reports
a range failure with the supplied message, preserving the seed's
RangeError for an out-of-domain ordinal. Keep range arithmetic and the
decision to reject an ordinal in the portable owners. Import `Error`
from the same core binding for internal invariant violations. Neither
operation relies on an ambient seed constructor or an enabled prelude.

Supply `inputBinding(packageInstance)` and `utf8Binding(packageInstance)`
for the input and decoding modules. Input lists and byte views are opaque
host inputs. A singleton retains its owned item. An indexed read lends
the nullable slot from the list for a short observation. For two-pass
source admission, an input window carries a loan of that list. Observe
each row in ascending order before revisiting it in sorted order. The
seed keeps the observed references so a caller's indexed accessor runs
only once. Stable immutable host lists may use the original positions
directly. Shape checks and counts retain no input.

A validated byte handle owns a read reference to the exact managed
view until decoding. A host must keep its backing alive independently
of any loan of the input row. Do not copy or read the bytes to acquire
the handle. Neither the window nor the handle enters the result.
Preserve an external byte width as uint64
until the counter can admit a uint32. The seed reads the exact safe
integer length of the supplied view and preserves it on refusal.
Widen ordinary uint32 requests explicitly when publishing a limit.

The decoder reads one view synchronously and returns
`Choice<SourceText, boolean>`. The left arm owns the immutable decoded
text. The right arm reports whether capacity prevented decoding. A
false right arm means invalid UTF-8. Neither result retains the view.
Keep project selection and refusal reporting in the portable caller.

Pass `wideBinding(packageInstance)` for exact signed integer storage.
The provider constructs private owners. Arithmetic reads its operands
and returns a fresh result. Digit append updates the exclusive accumulator
in place with value × radix + digit, preserving the old value on failure.
No operation retains a loan. Quotient truncates toward zero, remainder
has the dividend's sign, right shift extends the sign, bit operations
use two's complement and extraction returns the low 64 bits. Bit length
is defined for nonnegative inputs, with zero length for zero. Finite
float truncation is exact and nonfinite inputs return absence. Literal
limits, exponent saturation, rounding, destination widths and arithmetic
faults belong to portable source. No binding executes at module startup.

Pass `floatBinding(packageInstance)` for IEEE reinterpretation. Compile
`platform/bits.ts` as ordinary source in the same instance. The binding
creates one privately constructed scratch owner for the evaluator. Both
operations have exclusive access for the call and retain nothing. Unpack
interprets the low word alone as binary32 or both words as binary64.
Pack rounds to the requested width and returns those words directly,
with high zero for binary32. Preserve signed zero and infinities. NaN
remains NaN. Scratch bytes are never observable. Only the portable scalar
owner selects an operation, precision, literal rounding or fault.

Pass `wordBinding(packageInstance)` for the host storage used by
`platform/uint32-vector.ts`. The provider owns the representation of
`Words`, a single-owner reference with private construction. The seed
stores the actual Uint32Array. There is no ordinal-to-buffer table.
Allocation returns exactly the requested capacity, zero filled. This
includes capacity zero. Growth reads the old buffer and
returns a fresh one, with the requested capacity and the first used
words preserved. The original remains intact on failure. A store needs
exclusive access, changes only the addressed word, and leaves the
buffer unchanged on failure. Loads, capacity and stores never retain
the buffer or invoke a callback. The portable vector owns all decisions
about the live range and when to grow. Its public positions remain
checked against that range even with extra reserved storage.

The same word library supplies a fixed unsigned hash for a pair of
uint32 inputs. XOR the low 32-bit products by 0x9e3779b1 and 0x85ebca77
respectively. XOR the result with its logical right shift by 16.
`platform/pair-index.ts` chooses the bucket using a power-of-two capacity
no greater than 2^31. Equality always compares both original words.
Rebuild chains in insertion order so the last inserted row remains its
bucket head and can be rolled back. Only links use ordinal plus one.
Zero is an ordinary key and payload. A row's first key is readable by
its live insertion ordinal. Use it to recover a sparse array index for
copying or ordered release without storing a second copy of every key.

Keep stacks of angle offsets, flow cell positions and partially installed
field ordinals in packed unsigned vectors. The source length bounds the
angle stack. The field count bounds the partial installation log. Grow
only when a live entry needs storage. Reuse the existing flow cell
ordinal domain for the sparse suspension and backing lists.

Use `stringBinding(packageInstance)` for the string primitives. Offsets
and lengths count UTF-16 units. A scalar read at the end, beyond it or
at a trailing surrogate returns absence. The range owner validates both
boundaries before slicing or comparing. A reversed range is invalid even
under wrapping unsigned subtraction. The host decoder checks its byte
budget before decoding the exact view. On success it supplies the admitted
string and original byte length to the same implicitly copyable SourceText
used by the cursor. Do not manufacture or re-encode a second copy to
obtain either length. A decoded length of UINT32_MAX is too large because
the cursor must have space for an initial line start.

Use `listBinding(packageInstance)` for heterogeneous tables with one
statically selected element type per list. Construct `List<T>` with
`createList<T>()`. A count reads the live length. `rowAt` and `editRow`
lend the actual element from the list, with read and exclusive access
respectively. The list is the sole origin of either grant. End the grant
before growth, removal, replacement or any competing access. Hold
ordinals across structural changes and reacquire the element afterward.
The ordinary `platform/stack.ts` helper checks the count before asking
for exclusive access to the last element. It adds no storage or new
host service.
For a write of one arm to a list of alternatives, supply the full list
element type as the operation's type argument. For example, use
`appendRow<Step>(stack, frame)` when a frame is one kind of step.
This fixes the destination before checking inclusion. Inferring the
same parameter from the full list and a single arm would produce
different equations.

An append or replacement takes one independent owner. On success the
list retains it. Replacement releases the displaced item. An exchange
installs the incoming owner and transfers the displaced one to the
caller. Its generic result is `origins<Value, rows>`. Only the old row
can contribute carried dependencies. The index and incoming owner cannot.
It validates the index and new item before changing storage.
Swapping two rows checks both indices before exchanging the owners
under a single exclusive grant. Equal in-range indices leave the row in place. A pop removes
the last live element and transfers it to the caller. Reject an empty
pop, an out-of-range access or growth past uint32 capacity before
changing the live rows. Distinguish a stored absence from a missing
element. The seed uses null for absence in compiler tables.

This host operation family is for ordinary independent compiler data.
Do not place scoped loans, cleanup requiring an executing callback or
mandatory obligations in the private storage. A library declaration
does not grant independent storage to a borrowed actual. No untyped
array access, per-element wrapper, or provider-controlled traversal
enters the portable compiler. Admission and work budgets remain with
the source operation that requests growth.

Use `nameBinding(packageInstance)` for a fresh host-owned text table.
A new key takes the next zero-based ordinal. The reverse lookup must
agree with exact text lookup, including embedded NULs and non-BMP
scalars. A failed insertion adds neither mapping. Hitting an existing
entry adds no row and may return zero. The only mutation is the
exclusive insert operation. It stores the immutable text value without
retaining a borrow of the supplied location.

Pass `unicodeBinding(packageInstance)` for identifier property checks and
text assembly. The predicates test ID_Start and ID_Continue on one scalar.
Invalid scalars have neither property. The private TextPieces owner starts
empty. Each exclusive append adds an immutable string or a validated
scalar without retaining a loan. Failure leaves earlier parts intact.
Each nonempty append contributes one part. Removing the last part
returns false on an empty buffer. Reading the joined text preserves
the exact order, including embedded NULs, and does not consume the buffer. No operation interprets escapes,
reserved words, local paths or module identities.

For logical module paths, `findUnits` and `lastUnits` in the string
binding locate an exact nonempty sequence. Return a UTF-16 offset or
absence, including absence when the starting offset is beyond the text.
Use a forward start for successive directory searches. Keep separators,
relative paths, traversal rules and suffix selection in `binding/relative`.

The decoder admits at most UInt32 bytes and leaves room for the initial
line in the unit count. Each scalar advances by its original UTF-8 width
and one or two diagnostic units. Each line break consumes at least one
unit. Thus `length + 1` bounds the number of rows including the first and
any final empty line; appending beyond that bound is an invariant defect.
CRLF has one start after LF; lone CR, LF, U+2028 and U+2029 each start a
line. Diagnostic offsets can name any covered code unit, while scalar
reads and slices may not split a surrogate pair. Binary search halves
the nonnegative distance after subtracting its remainder, so seed division
cannot introduce a fraction. Line zero is distinct from failure at a
scanned limit of zero.

Add exact literal magnitudes, work stacks and output storage at their first
real consumers. They are not dependencies of the cursor or name index.

Use the input defaults binding at the public entry. Common source uses the
complete constructors in `project/input-data`. The JS constructor binding
supplies null for an omitted external module and true for an omitted
prelude flag before delegating to those constructors. It introduces no
fields, alternate validation or additional representation. An explicit
false remains false.

The vocabulary binding contains only the public text types. The seed
uses literal unions to restrict each field in emitted TS declarations.
Each is physically immutable text in common source. Counts remain a
separate integer alternative. The binding has no functions, tables,
values or conversions. Select output names from the portable typed facts.
Validate text inputs at admission before using them for semantic decisions.
A consumer must never infer that an arbitrary input string is a validated
contract simply because a seed declaration lists its legal spellings.

Use the private storage binding for typed records that cross the seed
boundary. For a copyable record the sole slot holds one private value
of that same type. Protect the value at construction and attach the
slot once the receiver is initialized. Registration returns true for a
fresh pair. It returns false for a repeated receiver or slot and leaves
the original association intact. A constructor owns both fresh inputs,
so registration has no exceptional exit after a payload transfer.
Reject an unknown receiver, a substituted slot or a different record
domain on projection.
Before reading an untrusted input, check membership before inspecting
its slot. The seed keeps that association in a weak table and stores the
actual payload in a private field. Only module functions can inspect it.
No reader, constructor or property reveals an accessor for private data.
No table entry is needed for an internal source row or copied ordinal.
On a host with private value storage, the slot is the value itself and
a valid typed copy preserves its domain. The record carries the origins
of its payload alone. Branding never changes an origin.

Use a private record for a reader or descriptor with an owned payload.
Its constructor consumes the contents. Only their existing dependencies
can be carried into the record. Projecting a record borrows the stored
value from the slot. Neither the receiver check nor the domain supplies
a second origin. A record operation has no mutable or consuming read.
Validate external write, callback, failure and affinity names once on
input. Keep typed write modes and admitted effects through checking.
Only a public contract observation needs the names again.

Supply `identityBinding(packageInstance)` with the choice library for
the private issuer operations in [Publication](implementation/P01/PUBLICATION.md).
A credential is an independent identity value with a private owner stamp,
domain and position. The provider compares these values via `sameCredential`.
Only a validated read supplies a view borrowing the completed program.
The program owns the authorities independently of movable row storage.
The provider validates identity and domain. Bounds, table relationships
and reference diagnostics remain portable reader decisions.

Use `choiceBinding(packageInstance)` for the closed two-arm result.
The library exposes one generic value with a private cell. Two nominal
cell types keep the cases disjoint even when instantiated with the same
payload type. The declarations describe the actual owned payloads, so
storage, release and origin analysis can follow them. Each constructor
takes one owner. Observing the arm never accesses a payload. Each
read projection lends the matching value for the lifetime of the result
and rejects the wrong arm. A consuming projection takes the whole choice
and transfers its active payload. It also checks the arm. The seed clears
the consumed cell and rejects further observations through a stale alias.
The seed stores the same sum using a private
discriminated cell. Only the result owner interprets the arm as a
specific kind of success or failure.

The same binding supplies an immutable two-arm `Variant` when both payload
types are implicitly copyable. Each constructor selects one arm. Keep
one tag and only the active payload. The seed shares an immutable cell.
The storage contract includes both nominal alternatives and their copy
bounds. `onLeft` reads the arm, including when the payload is itself
nullable. `projectLeft` and `projectRight` return a copy of the matching
payload or null for the other arm. There is no consuming projection.
Selection and projection never allocate. Verify repeated observations
after copying, including zero, false and both arms with the same type.

**First result consumer.** Prove a concrete closed result with one active
payload. The caller must distinguish success containing ordinal zero from
failure and read the matching typed payload through the real library
operation. Exercise construction, branch selection, use and release in the
same portable code. At the public boundary repeat for each of the four
[Outcome variants](LLD.md), including a rejected source with no program.
Do not rely on `is<Accepted>(outcome)` versus `is<Rejected>(outcome)` in
seed-built algorithms: both erase to `is(outcome)`. This is a restriction
on the compiler's own bootstrap code, not on user type patterns.

## 4. Real storage and access model

The program owns compact storage by lifetime. A syntax node's stable
identity is not a reference to a movable table element. A loan into an
element never outlives the operation accessing it. Repeated lookups of one
range should borrow its table once. Keep IDs type-distinct in source and
direct in native code. Do not introduce a universal integer ID that can
silently cross domains.

Store node-only, declaration-only and type-only sequences as dense
unsigned words. Use a separate nominal list API for each domain and
reconstruct a small immutable ID on read or consuming pop. A rollback
can shorten the live prefix with one validated count. No removed word
is readable until overwritten. Field paths built from the leaf use one
owned sequence and reverse it in place for root-first consumption.
Index the finite primitive domains directly. A slot is zero before
first use, then holds the row count just after successful insertion.
This preserves lazy allocation, even for the first row at index zero.
Cache slots have no connection to the prelude or external type identity.

```ts
import type { ImplicitlyCopyable, uint32 } from "tsonic/core";

class NodeId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        this.ordinal = ordinal;
    }

    index(): uint32 { return this.ordinal; }
}

class ChildRange implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly count: uint32;

    constructor(start: uint32, count: uint32) {
        this.start = start;
        this.count = count;
    }
}
```

These are internal value examples, not user-constructible authority to
read an arbitrary program. Construct IDs inside the owning module. Validate
bounds and origin at admission; program-scoped exterior references belong
to the checked reader. Keep identity qualification at the owner, not a
heap-allocated session pointer on every internal ID. Use an index width
appropriate to the admitted table on that implementation; detect capacity
before increment, multiplication or conversion. A local storage bound is
a compiler resource limit, not a new language restriction on integer values.

| Lifetime | Representation | Release and access |
| --- | --- | --- |
| Input/program | Owned source buffers, per-source line starts, interned names, ordered module and symbol rows | Retain once while checked source is live. No substring allocation per occurrence. |
| Syntax | Compact node heads plus kind-specific payloads and child ranges | Source ordinals survive storage growth. Do not store a full union of every node's fields per row. |
| Semantic session | Interned types, substitutions, signatures and actual use ranges | One immutable answer per key. Store additional contextual answers only where needed. |
| Current body/group | Work stack, successor ranges, change queues, bit sets for dense facts and explicit sparse paths | Drop once dependent decisions are retained. No full set copy at every source token. |
| Trial/evaluation | Local substitutions, frames, temporary value storage, diagnostics | Discard losing trials and temporary allocations. No alias into them from an accepted result. |
| Published program | Own the already built source and selected tables, expose read operations | Transfer ownership without a whole-tree clone or second program inventory. |

Use typed dense rows for ordered, frequently visited data. Use a map only
for genuinely keyed lookup such as names or sparse specialization keys.
An indexed row is not a map entry with a serialized string key. Keep
variable-length operands in adjacent typed storage, not a separately
allocated list per node. Choose between inline small payloads and a separate
range by access pattern and measurement. No general arena framework,
reference-counted link per edge, unsafe pointer cache or compulsory packed
bit format. The model is independent of an allocator.

**Concrete shape.** For a binary use, the compact hot payload can hold an
operator code and two typed child IDs. Source span and context are indexed
by the originating use. Decoding the children means two direct reads,
not hash lookup, pointer chasing through two wrappers or deserializing an
operation. If an operator has a selected method, the separate invocation
row contains the formal mapping and effects. Do not duplicate that row
for every built-in arithmetic node.

## 5. Native cost questions and evidence

| Item | CIL path | Mojo path | Disqualifying outcome |
| --- | --- | --- | --- |
| Node, type and use IDs | Small nonboxed value fields in typed arrays | Small register/value fields in contiguous storage | Object/handle allocation per ID, scalar via interface dispatch |
| Indexed rows | Value array or equivalent typed contiguous range, short byref reads | Concrete movable element list, short scoped access | Whole vector copied on call, address retained across growth |
| Borrowing a read phase | Pass owner or bounded view, no byref in a heap field | Borrow owner and carry actual origin for a local span | Heap lifting, escaping view or pinning the entire program |
| Name and type indexes | Typed hash/equality with concrete key, equality checked on collision | Concrete dictionary and key operations | Stringifying compound keys, semantics tied to iteration order |
| Traversal | Direct indexed loops and explicit value work stacks | Specialized direct loops and explicit stacks | Delegate, generator or task per node, unbounded native recursion |
| Text | Decode consistently, track input coordinates independently of physical encoding | Same contract over encoded bytes or native slices | Repeated full conversion, slicing by the wrong coordinate system |
| Diagnostics | Compact category, span and related identity until rendering | Same values; text output at adapter | Formatting every speculative error or growing strings in hot loops |

**Measured layout control.** Linux x64, .NET SDK 11.0.100, runtime 11.0.0.
An optimized C# producer created CIL for two layouts of one million
three-UInt32 entries. Populate row i with (i mod 7, i, i+1), then sum all
three fields in order. Warm each path with 64 rows. Measure current-thread
allocated bytes around allocation, fill and scan, not printing. Keep the
table live through the scan. Three repetitions:

| Layout | Allocated bytes | Checksum each |
| --- | --- | ---: |
| Array of separately allocated sealed instances | 40,000,032; 40,000,024; 40,000,024 | 1,000,002,999,997 |
| Array of readonly value rows, read by readonly reference | 12,000,024 each | 1,000,002,999,997 |

Roughly 70% fewer allocated bytes **in this layout test**, not an estimate
of compiler time, total memory or Mojo performance. It justifies rejecting
an automatic object-per-row design. It does not prescribe three integers
for every syntax node.

Mojo revision `2b47eeef01`, `Mojo/stdlib/std/collections/list.mojo:160`,
`:927`, `:1177` and `:1498` show typed elements, append, reserve and a slice
tied to an interior origin. `span.mojo:330` and `dict.mojo:471` in that
directory show borrowed element access and keyed storage. These are concrete
representation candidates, not evidence of generated code quality. Require
an executable comparison before approving a Mojo implementation.

## 6. Self-build sequence and acceptance

1. **From P00:** inventory all code and dependencies as portable source,
   platform binding or build/test tooling. Compile portable source under
   strict seed TS. Review each new type, operator and library use against
   this subset. Resolve incompatible code at its owner immediately.
2. **As each frontend capability lands:** feed the corresponding actual
   compiler modules, not equivalent toys, back through the public checker.
   Include both accepted use and a real changed input that must fail. Do not
   create a second seed dialect or suppress errors in compiler-owned files.
3. **P09:** the complete portable frontend and portable library declarations
   must check as an ordinary Tsonic project. No special package privilege,
   pretyped AST or compiler-only exemptions. Retain an exact inventory of
   the external platform operations it requires.
4. **P12:** include the portable JS emitter in the same check. Build the
   compiler with the seed, use it to emit the portable compiler to JS, then
   run the emitted compiler on the same source and adversarial examples.
   Compare canonical typed results, diagnostics, emitted projects and execution
   traces. A second self-build must stabilize. Compare semantic artifacts
   rather than volatile temporary paths. Do not use the seed to fill gaps
   in the emitted compiler. The Node IO adapter stays outside the portable
   closure and uses the selected platform contracts.
5. **Seed retirement:** only after G05, demonstrate a clean rebuild using
   the identified self-built compiler as the bootstrap input without the
   stock TS toolchain. Require identical semantic artifacts and successful
   execution of the rebuilt compiler. Replace the seed build requirement
   in one cutover; keep a reproducible starting compiler, not a second
   implementation or fallback. Only then may the compiler use Tsonic features
   outside the seed subset. TypeScript syntax, platform isolation, native
   cost requirements and the same-source self-build tests remain mandatory.
6. **Future CIL and Mojo admission, separately:** compile that same portable
   closure, implement only each host's platform bindings, and run the same
   self-build and source/JS output comparison. Require separately measured
   performance against idiomatic native controls for scanning, interning,
   indexed reads, overload trials, generic reuse, flow joins, cleanup
   construction and output. Include deep, wide, error-heavy and typical
   projects. Record allocation, throughput, peak memory, code size,
   visited rows and checksum. Inspect generated code for accidental boxing,
   large copies, per-row allocation and repeated text conversion.

These are compiler acceptance gates. A native implementation is not
certified by syntax compatibility, isolated microbenchmarks or a promise
to optimize after a port. Native backend construction itself remains
outside the current work.
