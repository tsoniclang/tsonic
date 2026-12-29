# 26. Public contracts

[Design index](README.md) · [Language names](../../../../../docs/language/LANGUAGE.md#names-of-the-language) · [Binding](13-modules.md) · [Native contracts](14-descriptions.md)

A package may supply these operations without registration. The checker sees a
primitive declaration, a method selected by a computed key, a lexical binding
or a marker. It never sees a list of trusted packages. The examples omit
imports unrelated to the rule. Each negative example changes only the stated
condition. Check declarations at binding, open uses under their bounds and
deferred obligations at every closed application. An unused bad declaration
is still an error.

## Names shared with Rust

Compare the guarantee of each public operation. Keep ets casing, explicit
input modes, `uint32` lengths, ordinary error delivery and checked cleanup
throughout. The names below specify the intended surface. No compatibility
alias is installed by the compiler.

| ets | Correspondence or difference |
| --- | --- |
| `Send` | Transfer to another thread. Check reachable work and cleanup as well as stored values. |
| `Sync` | Share read access across threads. Exclusive access still requires its own proof. |
| `Copy` | Implicit duplication without user work, implying Clone. Classes opt in. |
| `Clone`, `x.clone()` | Explicit duplication may share backing and may fail through the ordinary failure route. |
| `Rc` | Single-thread shared ownership with a non-atomic count. |
| `Arc` | Atomic shared ownership. Contents need separate thread proofs. |
| `Weak` | Upgrade may fail after the last strong end. Import it from the matching family. |
| `downgrade`, `upgrade`, `ptrEq` | Create a weak observer, obtain a strong owner if live, or compare the allocation identities. |
| Set `insert`, `contains`, `remove` | Insertion and removal say whether membership changed. |
| Map `containsKey`, `set`, `replace` | Membership by key. The latter two end or return a displaced value respectively. A nullable stored value is valid for set. |
| `Mutex` | Mutual exclusion. Reentry by its owner throws before blocking. No Rust poisoning result. |
| `MutexGuard` | Unlock on end, thread bound and forbidden at any suspension. |
| `Cell` | Safe replacement through shared access without lending the payload. |
| `UnsafeCell` | Raw interior access. The caller proves exclusion. |
| `Condvar` | A predicate wait releases and reacquires one bound mutex by exclusive guard reborrow. |
| `Atomic<T>` | One cell with a restricted element domain and explicit typed order tags. |
| `Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst` | Same ordering guarantees. The type fixes the instruction. |
| `replace` | Transfer the old value out while installing the new one. Preserve distinct loan origins. |
| `spawn` | Start a job under checked capture and transfer rules. |
| `join` | Consume the handle and deliver its result or failure. |
| `scope` | Join all registered jobs before either exit. |
| `fence` | Order accesses without touching a cell. Relaxed is invalid. |
| `Sender`, `Receiver` | Channel endpoints. The channel contract determines multiplicity and close behavior. |
| `@drop` | Automatic end hook. A failure takes part in ordered cleanup. |
| `inline` | Inlining request with no semantic effect. |
| `deprecated` | Diagnostic at use. |
| `packed`, `align` | Layout constraints, with the checked restrictions of part 27. |
| `push`, `pop` | Append or take the last element. Nullable elements cannot use null for emptiness. |
| `len()`, `swap` | Element count and in-place exchange. Neither clones an element. |
| `reserve(n)` | Ask for room for n additional elements. Length and value remain unchanged. |
| `insert`, `remove` | Positional operations on lists. Map operations use a key and preserve insertion order. |
| `get` | Optional lookup. A failing lookup has a different name. |
| `contains`, `startsWith` | Membership and prefix test. No implicit coercion. |
| `toUppercase`, `toLowercase` | Unicode case conversion under the library's specified data version. |
| `byteCount`, `characterCount` | UTF-8 bytes and scalar values. Neither counts native indexing units in general. |
| `Task` | Starts immediately, unlike a Rust Future that needs polling. |
| `Sequence`, `AsyncSequence` | Enforce close on early exit, beyond Iterator. |
| `Map`, `Set` | Preserve insertion order. HashMap and HashSet do not require that. |
| `Plain` | Validity of all bit patterns independent of Copy, unlike bytemuck Pod. |
| `@finish` | An explicit completion obligation survives until a permitted consuming exit. |
| `typefn` | Describes a constructor of types. |
| `MustNotSuspend` | Hard exclusion in place of Rust's suspension lint. |
| `Error` | Uniform thrown value with delivery state, distinct from the Rust error trait. |
| `Slice` | Contiguous borrowed view. Rust `[T]` itself is unsized. |
| `@reference` | Object identity and stable placement, independent of a Box allocation API. |
| `once` | A single invocation right, independent of the FnOnce trait hierarchy. |
| `slot` | Process, thread or executor scope with retirement. Neither OnceLock nor thread_local covers all three. |
| `int32` and other widths | Keep the established explicit scalar names and conversion functions. |

## Binding a primitive

Import an ordinary declaration from the [catalog](../../../../../docs/language/LANGUAGE.md#names-of-the-language).
Every carrier and operation has one identity. Follow aliases and re-exports
to that identity. An independent package uses the same declaration, with
the same rights and costs. There is no declaration matching, native
marker string or facility for installing a new compiler operation.
Each carrier is opaque and constructed only by its named operations.
The signatures below describe those exports.

Each declaration fixes its own effects, supported domains and preconditions.
Require `unsafe(() => …)` for the raw operations below, also in wrappers.
It acknowledges exactly the stated run-time obligations. Static typing,
loan checks, duty checks and target availability remain in force. Instrument
raw preconditions where observable in a test build. No implementation may
bypass a condition because the caller is a shipped library.

## 1. Typed storage

Import `Block<T>` and its operations from `lang:storage`.

```ts
import { Block, allocate, put, read, edit, take, end, capacity, transfer, slide, free, replace } from "lang:storage";
```

```ts
declare function allocate<T>(n: uint32): Block<T>;
declare function capacity<T>(b: Block<T>): uint32;
declare function put<T>(b: mut<Block<T>>, i: uint32, x: owned<T>): void;
declare function read<T>(b: Block<T>, i: uint32): borrow<T, b>;
declare function edit<T>(b: mut<Block<T>>, i: uint32): mut<T, b>;
declare function take<T>(b: mut<Block<T>>, i: uint32): T;
declare function end<T>(b: mut<Block<T>>, i: uint32): void;
declare function transfer<T>(to: mut<Block<T>>, j: uint32,
    from: mut<Block<T>>, i: uint32, n: uint32): void;
declare function slide<T>(b: mut<Block<T>>, j: uint32, i: uint32, n: uint32): void;
declare function free<T>(b: owned<Block<T>>): void;
declare function replace<T>(place: mut<T>, value: owned<T>): T;
```

The allocation owns its allocator, layout and capacity. Zero capacity is
valid. Check stride, alignment and product before allocation. Failure leaves
every existing allocation untouched. Use the target allocation failure policy
for an unrepresentable request or exhausted store. Capacity reads no element.
The block operations from `put` through `free` are raw. The safe `replace` operation uses the separate [whole-place exchange](program/writers.md#types-and-instructions) on any writable T. The library proves in-range slots,
stable addresses throughout loans and correct live state on every edge.

* Start empty. `put` commits the input into an empty slot. `read` and `edit`
  require a live slot. They lend the actual value under the input grant.
  `take` transfers that value once and leaves a hole. `end` marks the slot
  empty before starting its ordinary cleanup, including on failure.
* Transfer a live range to empty slots of a distinct allocation. Within
  one allocation use `slide` with the semantics of a simultaneous move.
  Require only the destination outside the source to be empty. The source
  outside the destination becomes empty. Equal positions and zero count
  do no work. No call, copy hook, drop or failure between first and last
  transfer. Use subtraction to prove ranges without overflow.
* A block is a unique owner. Its implicit end releases empty storage by
  the original allocator, as does consuming `free`. Leaving a live slot
  to either is a violation by the raw author. Before any possible exit the
  wrapper must register cleanup covering each committed slot, including
  partial initialization. Retire slots in the wrapper's specified order
  even when one end fails. Raw storage cannot discharge `@finish`. Reject
  elements with outstanding completion duties at insertion, using part 3's
  conditional proof for open types. Track T for held loans, destruction,
  thread, suspension and representation checks even behind indirection.
  No address arithmetic on the carrier. Part 30 still governs raw addresses.

A growable image owns a block and its live prefix. Its reserve path first
allocates the replacement, then runs
`unsafe(() => transfer(next, 0, old, 0, used))` and installs the replacement
without intervening failure. Free the now empty old block. Refuse
`const p = unsafe(() => read(old, 0)); grow(old); show(p);` when `grow`
requires exclusive access. A raw call never shortens the loan to the
duration of its arrow.

## 2. Interior state

```ts
import { UnsafeCell, enclose, open, exclusive, access, inspect } from "lang:cell";
```

```ts
declare function enclose<T>(v: owned<T>): UnsafeCell<T>;
declare function open<T>(c: owned<UnsafeCell<T>>): T;
declare function exclusive<T>(c: mut<UnsafeCell<T>>): mut<T, c>;
declare function access<T>(c: UnsafeCell<T>): mut<T, c>;
declare function inspect<T>(c: UnsafeCell<T>): borrow<T, c>;
```

The cell owns one initialized T, ends it once unless opened and propagates
its duties. Exclude implicit copy, Plain and structural sharing. `inspect`
and `access` are raw. The former permits concurrent readers and requires
the caller to exclude writers for the full loan. The latter can change
the contents under a read grant on the cell.
The caller must exclude every other access to that content for the full
loan, including callbacks, reentry, other threads and unwinding. The
enclosing shared reference does not promise immutable bytes for this
field. It still protects the cell's lifetime and location. No other field
acquires this property. `exclusive` needs no raw proof. None of these paths is
atomic. A checked `Unsafe` thread claim must justify synchronization
separately under part 9.

A single-thread cache replaces an integer under its read receiver by
`replace(unsafe(() => access(this.hits)), n)` with no user call inside
the access. Release the old value outside the access. Refuse
`function bad(c: UnsafeCell<int32>): mut<int32, c> { return access(c); }`
at the unacknowledged operation. Ordinary read receivers cannot be cast to
mutable receivers.

## 3. Explicit copy

```ts
class Ticket implements Clone {
    n: uint32;
    constructor(n: uint32) { this.n = n; }
    [operators.clone](this: Ticket): Ticket { return new Ticket(this.n); }
}
const second = first.clone();
```

The `clone` receiver binding from `lang:ownership` selects explicit
duplication. Write it in receiver form only, including under an alias.
The hook key is the corresponding `operators.clone`. It is a computed
declaration key and cannot be invoked independently. A normal method
of that name has its own meaning under section 7. Import the binding
under a fresh name when necessary.
On a value class claiming `Clone` allow one public synchronous nongeneric instance
method of exactly this shape, returning owned Self from a read receiver.
Reject extra inputs, alternate overloads, `@reference`, and a hook with
`Copy`. Without a hook require the structural proof of part 3.
An explicit copy of a structural aggregate copies live components in
construction order, recursively using their selected copies. Unwind only
the completed prefix on failure. Never bit-copy a field with a hook.
A hook receives one loan, may fail and must independently construct a
valid owner. Include its calls, retained origins, thread requirements and
failure in the caller's proofs, including through a bound or erased call.
Copy does not discharge any duty on the original.

A retained image ticket can increment a count and return a new handle.
Only checked shared backing permits common identity. Naming a method
`clone` supplies no such fact. Refuse `let other: Ticket = first;` for a
live named `first` without an explicit transfer. Implicit copy requires a
separate proof of representation copying without calls or observable cleanup.

**One answer for each closed type.** `x.clone()`, a component of an
aggregate and `resize` ask the same question about a closed type, also
where the type comes from `T extends Clone`. The first request decides it,
before the relocation of the body that asks is complete:

| The closed type | Answer |
| --- | --- |
| has `Copy` | a copy of the representation, no call |
| is a class with the hook | the instance of the hook |
| any other type with `Clone` | one checked body that the compiler makes for this type |

The made body reads its input by loan and copies the live components in
construction order. Each component asks for its own answer. The body has
ordinary rows, so grants, failure, cleanup of the completed prefix, thread
effects and demand follow the usual rules. No target makes one itself.
A type cannot contain itself without an owner that is not `Clone` or has a
hook, so the requests end.

**Loans in a copy.** The copy of a component that is a loan is the same
loan: it has the origins and the access of the component and never the
receiver of `clone` as its origin. So the result carries exactly the
origins that the value had at the copy, in a representation copy and in a
made body alike. A later assignment to the original changes nothing in
the copy. Whatever a use demands of a loan in the copy, such as a place
that keeps it, goes to the caller as for the original. A component with an
exclusive loan has no copy.

    class V implements Clone { x: borrow<int32, n>; constructor(n: int32) { this.x = n; } }
    function again(v: V): V { return v.clone(); }    // the loan of v.x, not a loan of v

**Identity of a made body.** It is an ordinary instance, so `Call.target`,
selection and the writers need no second kind of body. Its key has the
closed type as owner, no type arguments, no quotes and no declaration.
Intern it by the owner alone. Every other key has a declaration. Read the
declaration through one accessor that stops for a made body, and ask
`made()` first where one can arrive. Its module is that of the class, or
of the first request for a record or union. Its place in messages is the
first request in program order. A writer names it from the type.

In a template a transfer and a `resize` hold only the open type of the
copy. Closing the template asks for the answer and writes the closed row,
before the closed body is checked. No open request leaves the template,
and null in `Resize` means a copy of the representation.

    class D implements Clone { v: C; constructor(v: owned<C>) { this.v = move(v); } }   // C has a hook
    function twice<T extends Clone>(x: T): T { return x.clone(); }
    twice<D>(d);                          // the made body of D, which calls the hook of C
    list.resize(3, d);                    // the same body

## 4. Projected places

```ts
class Row {
    data: int32[4];
    constructor() { this.data = new int32[4](); }
    [operators.index](this: Row, i: uint32): borrow<int32, this> {
        return this.data[i];
    }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> {
        return this.data[i];
    }
}
let r = new Row();
r[column()] += amount();
```

Use a public synchronous instance method with one read key. The result
is a nonoptional loan rooted solely in the receiver. For a write require
the exclusive form with the same key, element and bounds as the read form.
Resolve one applicable family by part 5. Reject inconsistent pairs, a
temporary as backing, or ambiguous keys at the respective declaration or
use. A projection is a place. It never grants a move out. For direct
receiver projection use `[operators.deref](this: C): borrow<T, this>` and
the paired `[operators.derefMut](this: mut<C>): mut<T, this>`. Write the
projection explicitly as `x.value`. Refuse a declared `value` together
with either key. Require the read key when declaring the mutable key and
require equal referent types. Never search a referent for a missing member,
apply a conversion or infer a chain. Each written `.value` selects once.
`rc.value.name` reads the payload field. `guard.value += 1` and
`change(guard.value)` with a mutable input use only the exclusive method,
including for a scalar payload. Reject `rc.name` when only the payload has
that field. Assignment changes the whole referent under the same rules as
an indexed write.

Evaluate base then key once. A write, compound assignment or exclusive
argument calls only the exclusive method. The receiver of a method that
changes it and the initializer of a local of type `mut<T>` are exclusive
arguments too. A method call first selects its method. The read form gives
the type for this, and both forms have the same one. The mode of the
selected receiver then decides which form is called, so one projection
runs. This reaches through fields and further projections to the base.

    guard.value.put(move(bytes));            // put changes its receiver: derefMut
    row[0].items.push(3);                    // push changes its receiver: indexMut
    let v: mut<Codec> = guard.value;         // derefMut

Resolve and check the place before
evaluating the right side. Read its old value once where required. Hold
the grant through replacement, including any old-value cleanup. A failing
projection skips the right side. An overlapping use of the base must pass
ordinary place conflict checks. Refuse `const fixed = new Row(); fixed[0] = 2;`
because there is no exclusive receiver. Built-in array and slice places
retain part 17's extent checks.

A projection of a class is not a stable place for a test, because each
written projection calls the method again and it can return another place.
Name the loan and test the name.

    if (guard.value !== null) guard.value.wake();                              // FIELD04: tests nothing
    let v: mut<WaitSet | null> = guard.value; if (v !== null) v.wake();        // right

## 5. Borrowed iteration

| File | Responsibility |
| --- | --- |
| typing/collections/cursor | Select the unique iterate and next pair and check the item type and its origins. |

A public synchronous `[operators.iterate](this: C): origins<I, this>`
makes one owned cursor which may hold read loans of C. Its public
`[operators.next](this: mut<I>): R | null` advances it. Require one
pair under the visible bounds. R is a non-null owned value, possibly a
record of loans, or a read loan. In either case any loans yielded must
come from the stored source loans, never the mutable cursor or its current
scratch space. Express that provenance by naming the stored source field
in the result origin, as below. This is a projection of the field's
incoming origins. It grants no loan of the field's slot. Verify that
every return is supported by those incoming loans. An erased cursor
publishes the same origin substitution by source input position.

For `type Entry<K,V> = { key: borrow<K>, value: borrow<V> }` the record
owns its two loan cells. Each field binds its own referent. Keep the
access of each field with its name in the canonical record shape. It
participates in type identity and survives substitution. Check a literal
in source order against the corresponding field access. Project the
loan of each field through its own named path. Moving or unpacking a
record transfers those cells, including at a `for...of` binding. Ending
a loan cell releases its loan and never runs the referent's cleanup.
Both the direct and destructured item must keep the same backing alive.
The same rules apply outside a cursor and to a record with owned fields
alongside the loans.

```ts
class Walk {
    nodes: borrow<Slice<Node>, nodes>;
    i: uint32;
    constructor(nodes: Slice<Node>) { this.nodes = nodes; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<Node | null, nodes> {
        if (this.i === this.nodes.len()) return null;
        const i = this.i;
        this.i += 1;
        return this.nodes[i];
    }
}
// On Tree
[operators.iterate](this: Tree): origins<Walk, this> { return new Walk(this.nodes); }
```

Here the nullable read result is written `borrow<Node | null, nodes>`.
In the signature of an instance method a source name means an input of
that method, else the loan field of the receiver with that name. If both
exist, refuse the name at its place and suggest another name for the input.
The form `this.nodes` is no type in TypeScript, so it is not a source.
Evaluate the source once, keep its backing, construct the cursor, then
advance once per round including the final empty result. End the exclusive
call loan before entering the body. A tree traversal may keep two successive
node views while their source lives. Rebinding the cursor field cannot
extend a loan. Each iteration has a fresh binding. End the current item,
then cursor, then any temporary backing on exit. Preserve the normal
failure routes for cursor construction, advance, body and cleanup. A
failed construction owes no cursor cleanup. Refuse a cursor returning
`this.scratch` under `nodes` or a write to the tree while a node
is live. Owned sequences keep their separate close protocol. There is
no synthesized interface implementation for built-in containers.

## 6. Atomic operations

```ts
import { Word, init, load, store, exchange, compareExchange, fetchAdd } from "lang:atomic";
function observe(w: Word<uint32>): uint32 { return load<uint32, 1>(w); }
function publish(w: Word<uint32>, n: uint32): void { store<uint32, 2>(w, n); }
```

`init<T>(v: T): Word<T>` has no order. Each other operation has type
parameters `T, O extends comptime<uint8>`, plus `F extends comptime<uint8>`
last for compareExchange. These are static arguments of the instruction.
Use 0 relaxed, 1 acquire, 2 release, 3 acqRel and 4 seqCst. The library
maps its five nominal tags to these codes. No runtime order input.
The first input is `w: Word<T>`. Support boolean, signed and unsigned 8, 16, 32 and 64 bit integers and a native
raw pointer where available. A cell has one aligned stable identity. Construction precedes publication. Never
mix ordinary and atomic access to the same storage. Operations use a read
receiver, no escapes, no callback, no suspension and no recoverable failure.
They are indivisible at that width. No pointer lifetime is extended.

| Export | Inputs after word | Result | Allowed `order` |
| --- | --- | --- | --- |
| `load` | none | T | relaxed, acquire, seqCst |
| `store` | T | void | relaxed, release, seqCst |
| `exchange` | T | old T | relaxed, acquire, release, acqRel, seqCst |
| `fetchAdd` | integer T | old T, add modulo width | as exchange |
| `compareExchange` | expected T, desired T | old T, store only on equality, no spurious failure | success as exchange, failure as load |

Failure reads the word without writing it. Each of the five success
orders therefore admits all three load orders on failure, independently.
Check each known argument at its use even in an uncalled body. Check
open arguments on substitution. The checked instruction retains both
orders as supplied. Only a target may strengthen an instruction. Relaxed gives per-location modification order.
Release publishes preceding actions to an acquire that reads its release
sequence. AcqRel combines them on a successful read-modify-write. All
seqCst actions participate in one consistent total order. Failure is a read.
Refuse an unsupported width or
order before delivery and never silently split an access.

A producer publishes the initialized tail of a ring with `publish(tail, n)`.
Its consumer reads `observe(tail)` before reading those slots. Refuse
`compareExchange<uint32, 2, 2>(tail, 0, 1)` at the second 2 even in an
unused function. A failed comparison cannot release. Supplying 1 there
is valid and acquires on failure.

## 7. Imported receivers

```ts
// tools.ts
export function shout(this: string): string { return this + "!"; }
// client.ts
import { shout as callOut } from "./tools.ts";
const greeting = "Hello".callOut();
```

Only the first parameter of a module function can declare this receiver.
Use the method receiver modes and ordinary overloads, generic inference,
effects and origin rules. Bind the local value name at the call under part
16 M3–M6, including a named automatic import. An explicit alias replaces
the former spelling. A namespace or type-only import supplies no implicit
candidate. No global search. A declared member, including the explicit `value` place,
has priority even when inaccessible or its arguments fail. A visible
receiver function then participates under its local name. Reject an
ambiguous binding before overload selection. A local non-receiver shadows
an import. No new property, static member or interface witness is created.
Use an ordinary free function for a constructor-like operation such as
`parseInt32(text)`.

Evaluate the receiver first exactly once and pass it as the first input.
Preserve loan duration, argument order, defaults, cleanup and failure as
in an ordinary call. For user functions a named call may supply that first argument explicitly.
No dynamic `this`. Bound method values follow part 6. Refuse
`"Hello".shout()` in the client above without another binding. A method
`shout(x: int32)` already on a class also prevents falling back to an
imported zero-argument `shout`.

## 8. MustNotSuspend

```ts
class Cursor implements MustNotSuspend, ThreadBound {
    @drop close(this: mut<Cursor>): void { releaseCursor(); }
}
async function visit(): Task<void> {
    { let c = new Cursor(); inspect(c); }
    await tick();
}
```

The marker in `lang:capabilities` is a negative claim available to any
class. It cannot be overridden by a positive thread claim. At each possible
suspension reject a live marked owner or backing, also inside a tuple of
fields, active union arm, allocation, captured environment, pending
argument, yielded state or cleanup. Include `await`, `yield`, async advance
and close, even when this execution could be ready immediately. Trace
moves into new owners. Exclude a proven absent arm or completed release.
The last ordinary read never cancels a pending drop. For open applications
publish the conditional exclusion and discharge at closure. Preserve it
through interfaces, described storage and callbacks. If erasure would
lose the evidence, require proof of absence at erasure. No runtime test.

Move `await tick()` into the inner block above. Refuse it with SUSPEND03
at the wait and relate the cursor and its outstanding end. This also holds
for a local task. A synchronous wait which never suspends the task uses
the normal exclusive loan rules.

## Package profile and slash literals

Keep `autoImport` and the lexical precedence of [part 16](16-our-libraries.md#3-ambient-modules).
The language-only default is `lang:defaults`. A project template may write
the following explicit package settings. A dependency never inherits them.

```json
{
  "autoImport": ["lang:defaults", "common:prelude"],
  "slash": { "module": "common:pattern", "export": "literal" }
}
```

`slash` is optional and independent of the import list. Accept exactly
one module specifier and one exported value name. Resolve once by ordinary
package identity, including re-exports and aliases, even with `autoImport: []`.
Reject duplicates, conflicts, missing exports, type-only edges and a
wrong signature at the setting. An omitted binding is valid until a
literal occurs, then report LINK07 at the slash.
The `init` command writes both settings above and installs the dependency.
Supply the project template's repair examples with its settings. For a
missing slash binding show the complete `"slash"` line above. For a missing
automatically imported name such as `Map` or the receiver in `text.trim()`, report LINK07
with the exact `"autoImport"` line or a valid named import from the
configured automatic import. Resolve suggestions against exported symbols without
adding an implicit binding. Preserve user entries in a suggested edit.
The diagnostic path grants no compiler meaning to these example names.
No lookup of a local `RegExp`, platform default or installed package by convention.

The binding selects one synchronous nongeneric compile-time function with
two read `string` inputs and a closed constant result. Write the result
as `{ value: P, error: null } | { value: null, error: E }` with non-null
constant data P and `type E = { flags: boolean, offset: uint32, reason: string }`.
The parser owns delimiters, escapes and the token range as in part 19.
Pass raw pattern and flag text without delimiters. Evaluate the checked
function under part 7's normal limits for every literal, including unused
bodies. Project the successful value as the literal's type P. Map a
zero-based offset in the corresponding source spelling to the original
source span, including escapes and multibyte text. Use the source offset
unit of part 1. Reject an invalid error record at the factory. No host
regular expression or native call during evaluation. A package can use a
different constant type and grammar. Dynamic construction remains a
library call. Pool equal constant data by closed type, factory identity,
pattern and flags per module. Engines belong to the library and must
support independent concurrent and nested use.

## 9. Checking the library contracts in shared

Check `NonNull` as a binder requirement (part 5). Prove it on every
alternative, with a finite scalar bound or an explicit bound for an
open variable. It gives no copy, thread or representation permission.
`ThreadBound` denies both thread proofs. `MustNotSuspend` is an
independent negative class marker. Apply §8 to the survivor set of a
suspension, following backings and stored components after substitution.
Report SUSPEND03 at the suspension with the origin of the surviving slot.

The `lang:ast` binding for `typeid` takes exactly one type argument and
zero values. Carry the type through substitution and form the uint32
constant from the canonical type index in this program (part 22 §10).
It does not request the graph declarations.

A receiver clone uses §3 with the same structural proof as explicit
copy. An elected clone hook is the proof for the new owner. It may
construct a class with a drop method or a field without Clone. Neither
exception applies to implicit copy. Keep the ordinary call and failure
edge for a hook. In a template or text addition a char contributes its
one scalar, including supplementary characters. A finite scalar bound
permits equality and inequality between two operands of the same type
parameter. Select the scalar operation for its closed instantiation.
