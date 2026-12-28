# 16. Package surface and files

[Public abilities](../26-public-contracts.md) · [Results](library-results.md) · [Writer boundary](../program/writers.md)

Paths below are relative to `libs`. A `common:name` public module lives
at `common/src/name.ts`. A slash in a specifier is a directory separator.
Each code block gives the public ets signatures of the affected operations.
Omit bodies, imports, and the surrounding `export` in signature listings.
A declaration shown with overloads has one checked implementation for
each listed domain. Private helpers stay private. Use real ets bodies for
everything except a stated machine or platform operation.

`common:prelude` re-exports the ordinary value and receiver bindings
of `common:text`, `common:pattern`, `common:collections` and `common:index`. Resolve text and pattern overloads
in the same declaring module before re-export. Keep the order tags,
raw functions, checked arithmetic, graph vocabulary, concurrency and
explicit ownership families as named imports. Automatic imports use
explicit imports with a language-only profile to avoid a self edge.
`lang:defaults` contains none of these package names.

## 1. Explicit arithmetic and values

`common:checked` owns explicit arithmetic. `numbers/integer.ts` supplies
width and range checks. Generate the following signatures for each of
the ten integer widths I, and `toInt8` through `toUint128` for each source
width. Use the actual scalar names in exports. I below abbreviates the
concrete overload's type.

```ts
function add(a: I, b: I): I;
function subtract(a: I, b: I): I;
function multiply(a: I, b: I): I;
function divide(a: I, b: I): I;
function remainder(a: I, b: I): I;
function negate(a: I): I;
function power(a: I, n: uint32): I;
function shiftLeft(a: I, n: uint32): I;
function toInt32(a: I): int32;
```

No enclosing expression mode. Nest calls in expression order. Compare
against representable limits before a wrapping step could hide the
fault, including the signed minimum divided by minus one, unsigned
subtraction, widening the shift factor and the final multiplication
required by a power. Avoid an unused final square. Check zero divisors
and invalid shift counts first. Minimum remainder minus one is zero.
Use `The result does not fit the type` for overflow, also for conversion.
Exercise the same bodies in constant evaluation. No platform file.

`common:ownership` re-exports `replace` from `lang:storage`. The
nonfailing operation carries old origins to its result and incoming
origins to the changed place. There is no second implementation.

```ts
function replace<T>(place: mut<T>, value: owned<T>): T;
```

`common:index` is a value class. Only its private constructor can store
the immutable position. `from` tests `at < N` once before construction.
The two projections use the one-access acknowledgement of part 28,
including the instrumented test build. A wrong extent fails ordinary
argument checking. Use an ordinary index for dynamic-length storage.

```ts
class Index<N extends comptime<uint32>> implements Copy {
    static from<M extends comptime<uint32>>(at: uint32): Index<M>;
    of<T>(items: T[N]): borrow<T, items>;
    ofMut<T>(items: mut<T[N]>): mut<T, items>;
}
```

## 2. Text, positions and patterns

`common:text` exports these declarations. Use `text/scalars.ts`,
`text/utf8.ts`, `text/utf16.ts`, `text/indexes.ts`, `text/search.ts`,
`text/join.ts`, `text/letters.ts` and `text/tables.ts`. The matching
`numbers/parse.ts`, `numbers/exact.ts` and `numbers/format.ts` supply
the scalar conversions. Export one parse function per numeric type,
including both half widths. Use the same spelling rule as `parseInt32`.

```ts
function join(this: Slice<string>, separator: string): string;
function isEmpty(this: string): boolean;
function byteCount(this: string): uint32;
function characterCount(this: string): uint32;
function compare(this: string, other: string): int32;
function contains(this: string, part: string): boolean;
function startsWith(this: string, part: string): boolean;
function endsWith(this: string, part: string): boolean;
function split(this: string, separator: string): string[];
function replaceAll(this: string, part: string, by: string): string;
function trim(this: string): string;
function toUppercase(this: string): string;
function toLowercase(this: string): string;
function toBytes(this: string): uint8[];
function start(this: string): Position;
function end(this: string): Position;
function find(this: string, part: string): Position | null;
function find(this: string, part: string, from: Position): Position | null;
function findLast(this: string, part: string): Position | null;
function slice(this: string, from: Position): string;
function slice(this: string, from: Position, to: Position): string;
function offset8(this: string, p: Position): uint32;
function offset16(this: string, p: Position): uint32;
function at8(this: string, offset: uint32): Position | null;
function at16(this: string, offset: uint32): Position | null;
function parseInt32(text: string): int32 | null;
function fromCode(code: uint32): string | null;
function fromBytes(data: Slice<uint8>): string | null;
class Position implements Copy {
    after(part: string): Position | null;
    next(): Position | null;
    previous(): Position | null;
    code(): uint32 | null;
    compare(other: Position): int32;
}
```

Keep positions immutable and backed by the text. Compare the text value
before accepting a foreign position. Support equal texts with distinct
storage. Each step must advance directly at a scalar boundary. No prefix
rescan per step. A platform supplies only unit access, conversion to a
scalar and construction from checked units where ordinary iteration
and concatenation cannot express the required cost. A library call
requiring compile-time evaluation uses its portable scalar body.
Keep early `char` unit diagnostics in shared.

`platform:text` supplies `unitLength(text)`, `scalarAt(text, offset)`,
`sliceUnits(text, first, last)` and `scalarText(code)`. Counts and offsets
are uint32 in native units. The scalar query returns a uint32 or null
inside a character, at the end or beyond. The slice uses checked
boundaries with an exclusive end. Scalar construction requires a valid
code. The common body uses iteration during evaluation. `fromCode`
checks the range before calling `char(code)` and gives null on failure.

`common:pattern` exports `RegExp`, `Match` and the pure `literal`.
`patterns/reader.ts` and `patterns/flags.ts` share the exact parser for
the literal and constructor. Use `patterns/characters.ts`, `patterns/data.ts`,
`patterns/unicode.ts`, `patterns/sets.ts`, `patterns/program.ts`,
`patterns/machine.ts`, `patterns/search.ts`, `patterns/translate.ts` and
`patterns/work.ts` for the tables, compiled data and engine. No process
state in a constant. A dynamic parse failure throws the same reason.
Use the location contract of part 26. `common:text` owns the three
replacement overload groups and split, including the pattern forms below.

```ts
type Problem = { flags: boolean, offset: uint32, reason: string };
type Parsed = { value: RegExp, error: null } | { value: null, error: Problem };
function literal(pattern: string, flags: string): Parsed;
class RegExp implements Copy {
    static compile(pattern: string, flags: string): Parsed;
    constructor(pattern: string);
    constructor(pattern: string, flags: string);
    test(text: string): boolean;
    find(text: string): Match | null;
    find(text: string, from: Position): Match | null;
    findAll(text: string): Sequence<Match>;
}
class Match {
    text(): string;
    start(): Position;
    end(): Position;
    group(n: uint32): string | null;
    group(name: string): string | null;
    groupStart(n: uint32): Position | null;
    groupStart(name: string): Position | null;
    groupEnd(n: uint32): Position | null;
    groupEnd(name: string): Position | null;
}
function replace(this: string, pattern: RegExp, by: string): string;
function replace(this: string, pattern: RegExp, by: (m: Match) => string): string;
function replaceAll(this: string, pattern: RegExp, by: string): string;
function replaceAll(this: string, pattern: RegExp, by: (m: Match) => string): string;
function split(this: string, pattern: RegExp): string[];
```

One import name cannot denote unrelated free and receiver declarations.
`literal` delegates to `RegExp.compile`. Only that class can construct a
pattern from an already checked parse through its private constructor.
The dynamic constructors reuse the same parse and throw on failure.

`common:prelude` re-exports the text replacement group as `replace`. Import
the whole-value exchange explicitly from `common:ownership` in files
that need it. A client can alias either group. Keep the engine
cursor per active search. Snapshot a match before invoking a callback.
`findAll` owns its text and pattern until exhaustion or close. The
portable grammar, positions and empty-match rules of part 19 apply even
when using the native JavaScript engine.

## 3. Ordered tables

`common:collections` exports the two classes and the borrowed entry.
`collections/order.ts` owns insertion order. `collections/buckets.ts`
owns hashing, collision resolution and growth. `collections/cursor.ts`
owns iteration. Key is a closed union of boolean, string and the ten
integer types as a bound. Use exact equality with hash consistency.
The library rejects a key outside this bound by ordinary generics.

```ts
type Integers = int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64 | int128 | uint128;
type Key = string | boolean | Integers;
function hash(text: string): uint32;
function hash(bit: boolean): uint32;
function hash<I extends Integers>(value: I): uint32;
type Entry<K, V> = { key: borrow<K>, value: borrow<V> };
class Map<K extends Key, V> {
    constructor();
    len(): uint32;
    reserve(this: mut<Map<K,V>>, additional: uint32): void;
    clear(this: mut<Map<K,V>>): void;
    containsKey(key: K): boolean;
    get<U extends NonNull>(this: Map<K,U>, key: K): borrow<U | null, this>;
    [operators.index](this: Map<K,V>, key: K): borrow<V, this>;
    [operators.indexMut](this: mut<Map<K,V>>, key: K): mut<V, this>;
    set(this: mut<Map<K,V>>, key: K, value: owned<V>): void;
    replace<U extends NonNull>(this: mut<Map<K,U>>, key: K, value: owned<U>): U | null;
    remove<U extends NonNull>(this: mut<Map<K,U>>, key: K): U | null;
    [operators.iterate](this: Map<K,V>): origins<Entries<K,V>, this>;
}
class Set<K extends Key> {
    constructor();
    len(): uint32;
    reserve(this: mut<Set<K>>, additional: uint32): void;
    clear(this: mut<Set<K>>): void;
    contains(key: K): boolean;
    insert(this: mut<Set<K>>, key: K): boolean;
    remove(this: mut<Set<K>>, key: K): boolean;
    [operators.iterate](this: Set<K>): origins<Keys<K>, this>;
}
```

Use [finite overload coverage](05-numeric-bounds.md#coverage-of-an-open-call)
in `collections/buckets.ts` for `hash(key)`. Check equality with `===`
on two operands of the same K. At runtime read text through
`platform:hash.unitWord(text, offset): uint32`. The offset counts native
units. Pack up to four UTF-8 bytes or two UTF-16 units with the first
unit low and the tail zero filled. Mix in ets without allocating an
encoded copy. During compile-time evaluation use scalar values and the
fixed seed. Hash false and true as separate
integer inputs. For integers select a width-specific body and mix each
32-bit limb in order from low to high, including all four limbs of a
128-bit input. Use unsigned conversions at the original width before
shifting. No shift by the width, narrowing before extraction, dynamic
type switch or wrapper allocation. At run time use a process seed from the target's system randomness
and a keyed hash for text. Keep the seed private and stable for the
life of a table. Each table stores its own seed. The common
`collections/seed.ts` body supplies a fixed uint64 for evaluation.
The selected platform body supplies the process seed. Use ordinary
module selection, without a test for evaluation in the language. Rebuild the bucket index
when materializing constant data in a different process. Order and
observable results are independent of the seed. The chosen hash must be constant for
equal keys in the same table. Compare keys after any hash match.

For `Map<Point,V>`, a float, an unconstrained parameter or an actual
union, give BOUND01 with the exact allowed alternatives at the argument.
Use the bound declaration's explanatory text to suggest extracting a
text or integer key from a record. This hint is package documentation,
never a test for a type called Map. A second package implements the
same three overloads and the same key bound without registration.

Each cursor stores a read loan `source`. Its `[operators.next]` takes
an exclusive receiver and gives `origins<Entry<K,V> | null, source>`
or `borrow<K | null, source>`. A successful map lookup lends the
stored value. An owned Copy use takes its ordinary copy. Neither lookup
nor iteration requires an extra allocation. For the optional result
forms exclude nullable element arguments at the method bound so absence
cannot collide with a stored value. Required lookup stays available.
An unchecked raw slot is never exposed. The absence path of an index
throws before evaluating a right side. Resolve a key once.

Reserve and allocate before changing the live order. On replacement
save the incoming value, detach the old one, end it and install the
new one even on failure before propagating that failure. Removal transfers
the value and retires its key. Reinsertion follows the last surviving
entry. Preserve [release order](library-results.md#observable-results)
through holes, growth and compaction. Require amortized constant-time
lookup and update for ordinary distributions. JavaScript uses `common/src/collections/buckets.js.ts` and a
`platform-js/src/buckets.ts` binding to `platform-js/src/buckets.js`.
Use the engine Map for key to slot lookup only. The shared entry array
owns order, payload, loans and ends. The index stores the exact scalar
or text key and a slot number. Remove its key before reuse. Compare
fill, hits, misses, walk and churn against the previous engine path.
Store bucket heads in a flat uint32 array with power-of-two capacity.
Use the same native-unit text hash for lookup and insertion.
Select the bucket by masking. Store the hash, chain link and sole key
in the entry itself. `find(key, rows)` compares against those rows.
The JavaScript index uses engine lookup. With no holes, reserve moves
the block with one transfer.
C#, Rust and Mojo use the ets table after a direct timing pair with
each previous implementation. A broader native table requires measured
evidence and review.

## 4. Shared ownership and interior change

`common:rc` and `common:arc` have distinct nominal strong and weak
types. In each listing substitute the matching family for R. Re-export
neither Weak from `common:prelude`. `ownership/counts.ts` owns the shared
state transitions. `common:allocation` publicly re-exports `platform:allocation`.
Its Copy handle identifies one stable allocation. A copy aliases the
same allocation and never copies the stored T or its Block.

```ts
class Allocation<H,T> implements Copy {
    constructor(header: owned<H>, value: owned<T>);
    header(): borrow<H, this>;
    value(): borrow<T, this>;
    take(): T;
    release(): H;
    ptrEq(other: Allocation<H,T>): boolean;
}
```

`ptrEq` compares allocation identity. All other operations are raw.
Header and value occupy one allocation. Keep each live and unchanged
for its loans. Take T exactly once after its last access. Storage stays
live with its header. Release after take and after the final header loan.
Free storage and return H. Ordinary ets code ends both returned values.
No handle may access the allocation after release.
Strong owners lend shared contents through `inspect` and keep the
allocation alive until every such loan ends.

```ts
class R<T> implements Clone {
    constructor(value: owned<T>);
    [operators.clone](this: R<T>): R<T>;
    [operators.deref](this: R<T>): borrow<T, this>;
    downgrade(): Weak<T>;
    ptrEq(other: R<T>): boolean;
}
class Weak<T> implements Clone {
    [operators.clone](this: Weak<T>): Weak<T>;
    upgrade(): R<T> | null;
}
```

One `Allocation<Counts,T>` holds the counters and the payload with
one implicit weak claim while strong owners exist. A live strong owner
proves occupancy without a second flag or runtime check. Check Rc overflow
before increment. For Arc clone use relaxed fetchAdd. If the old count
is at least 2147483648, roll back one increment immediately and fail
without publishing an owner. Each thread can have only one unretired
increment, with no suspension, callback or failure before rollback.
Wrapping uint32 would require more than 2147483647 simultaneous threads.
Require this thread bound on each target. Use compare-exchange for upgrade.
The last strong release
atomically closes upgrades for Arc, then takes the payload, ends it once
and releases the implicit weak claim even if the end failed. The final
weak claim releases the allocation through its original allocator. Empty
weak observations never touch the retired slot. Construction refuses a
payload that cannot be independently held or automatically released.
Rc and its Weak are ThreadBound. Arc and its Weak require Send and Sync
of T for cross-thread use. Use relaxed increments from a live owner and
release decrements with acquire synchronization before the final end.
Upgrade must conditionally increment a nonzero count without a race with
the last release. No weak observation through a host garbage collector.

`common:cell` wraps the public UnsafeCell. `common:mutex` uses
`sync/lock.ts` and `sync/wait.ts`. A mutex owns its UnsafeCell directly.
A guard borrows the mutex. Locking and unlocking do not change counts.
A condition variable retains the number of its first lock, never a handle
to it. A user shares the whole mutex with `Arc<Mutex<T>>`. Both claims on a protected T use
the guard as root. A synchronous wait holds its exclusive grant through
unlock, sleep and reacquisition, including on failure. Check the original
lock identity before unlock. Same-thread reentry, including an aliased
handle or a callback, fails before waiting. Check this at runtime.
There is no static alias-based second-lock rejection. Keep each wait
set separate, allow spurious wakeups and store no signal for later use.

```ts
class Cell<T> implements ThreadBound {
    constructor(value: owned<T>);
    get<U extends Copy>(this: Cell<U>): U;
    replace(value: owned<T>): T;
    set(value: owned<T>): void;
}
class Mutex<T> {
    constructor(value: owned<T>);
    lock(): origins<MutexGuard<T>, this>;
}
class MutexGuard<T> implements ThreadBound, MustNotSuspend {
    [operators.deref](this: MutexGuard<T>): borrow<T, this>;
    [operators.derefMut](this: mut<MutexGuard<T>>): mut<T, this>;
    @drop unlock(this: mut<MutexGuard<T>>): void;
}
class Condvar {
    constructor();
    wait<T>(g: mut<MutexGuard<T>>): void;
    notifyOne(): void;
    notifyAll(): void;
}
```

`platform:threads` provides Lock and WaitSet for these bodies. Lock
has `enter(): boolean` for the grant and `leave(): void` to release
that grant. A WaitSet has `wait(lock: Lock): boolean`, `notifyOne(): void`
and `notifyAll(): void`. Waiting enrolls and relinquishes the grant
atomically and reacquires it before either return. A lock takes its number
from a 64-bit process counter at its first wait. A wait set keeps the number
of its first lock. For another lock `wait` returns false without a release,
and `Condvar.wait` throws "The condition belongs to another mutex".

`Cell.get()` requires Copy on the closed payload. It returns a copy under one short interior access. Cell replacement cannot call out while the raw content is exposed.
End any displaced value after exclusive access ends. Mutex transfer
and shared use require Send of the contents. Ordinary loan conflicts
exclude using the content across wait. Guard release is nonthrowing.

## 5. Atomic library

`common:atomic` declares the five empty Copy tag classes and their
canonical values. Distinguish value constants and types by ordinary
namespace binding. `sync/orders.ts` owns the concrete overloads.
Each admitted pair calls the corresponding fixed `lang:atomic`
instruction with static arguments. The following is signature notation
for those concrete overloads, one for each exact tag, with one overload
for omission wherever stated. The union is no runtime parameter.

```ts
type AtomicInteger = int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64;
class AcquireOrder implements Copy { private constructor(); }
export type Acquire = AcquireOrder;
export const Acquire: AcquireOrder;

class Atomic<T> {
    constructor(v: T);
    load(): T;
    load(order: Acquire): T;
    store(v: T): void;
    store(v: T, order: Release): void;
    exchange(v: T): T;
    exchange(v: T, order: SeqCst): T;
    fetchAdd<U extends AtomicInteger>(this: Atomic<U>, v: U): U;
    fetchAdd<U extends AtomicInteger>(this: Atomic<U>, v: U, order: Relaxed): U;
    compareExchange(expected: T, desired: T): T;
    compareExchange(expected: T, desired: T, success: AcqRel): T;
    compareExchange(expected: T, desired: T, success: AcqRel, failure: Acquire): T;
}
function fence(order: Acquire): void;
```

Repeat the type alias and canonical value form for all five orders.
Only the defining class constructs its one value. Use the
[receiver rule](../05-generics.md#3-select-a-call) for fetchAdd,
Cell.get and the three Map methods that distinguish a missing value.

Expand load, store, exchange and integer fetchAdd over exactly the
[domains of part 26](../26-public-contracts.md#6-atomic-operations).
Expand fence over all except Relaxed. Expand compareExchange over all
five success orders and the three load orders for failure, chosen
independently: fifteen explicit pairs, five
success-only and one zero-order overload. Omit both orders for SeqCst.
Omit failure to take the read component of success. Release gives Relaxed,
AcqRel gives Acquire, all others keep their order. A tag alias fixes the
same choice. A union of possible tags cannot select an overload. Keep
argument evaluation even when an empty tag has no representation.

## 6. Tasks, threads and services

`common:threads` re-exports `threads/channel.ts`, `platform:threads`
and `platform:loop`. Slot scopes have distinct nominal types.

```ts
function spawn(job: owned<once<() => void> & Send>): Thread<void>;
function spawn<T extends Send>(job: owned<once<() => T> & Send>): Thread<T>;
class Thread<T extends Send> { join(this: owned<Thread<T>>): T; }
class Group { spawn(job: owned<() => void>): void; }
function scope(body: (s: Group) => void): void;
function pooled(job: owned<once<() => void> & Send>): Task<void>;
function pooled<T extends Send>(job: owned<once<() => T> & Send>): Task<T>;
function slot<T extends Send & Sync>(scope: ProcessScope, make: owned<() => T>): Arc<T>;
function slot<T>(scope: ThreadScope, make: owned<() => T>): Rc<T>;
function slot<T>(scope: ExecutorScope, make: owned<() => T>): Rc<T>;
type Channel<T> = { sender: Sender<T>, receiver: Receiver<T> };
type Received<T> = { value: T };
function channel<T>(capacity: uint32): Channel<T>;
class Sender<T> { send(value: owned<T>): void; close(): void; }
class Receiver<T> { receive(): Received<T> | null; close(): void; }
function sendAsync<T>(sender: Sender<T>, value: owned<T>): Task<void>;
function receiveAsync<T>(receiver: Receiver<T>): Task<Received<T> | null>;
```

An ets slot owns a T with Clone and publishes it only after successful
initialization. The safe wrapper obtains `typeid<T>()` for the closed
slot type and passes the resulting `uint32` key to raw
`reserve<H, T>(scope, key)`. A caller of the raw operation must establish
that the key denotes the requested type, including when target layouts
coincide. The platform keeps the allocation identity. Return an explicit
clone in ets to each caller, including the first. Public wrappers use
Arc or Rc as T. Process slots require Send and Sync. They publish no
cleanup job and remain available after `start` returns to detached
threads until process termination. Thread and executor slots publish
one owned cleanup job per slot. Run those jobs in reverse publication
order, even on a failing end. Executor slots belong to the actual caller
executor.

The ets driver creates one opaque `platform:loop` Executor with only its
slot table. The ets wait set owns the descriptor pair and signals posts.
Keep idle accounting in an ets slot in `common/executor`. Supply these
raw operations and the two ordinary overloads in `executor/driver.ts`.

```ts
class Executor {
    constructor();
    enter(this: Executor, body: owned<once<() => void>>): void;
    close(this: mut<Executor>): void;
}
function endthread(): void;
function submit(job: owned<once<() => void> & Send>): void;
function launch(main: owned<once<() => void>>): void;
function launch(main: owned<once<() => Task<void>>>): void;
```

`enter` invokes its callback once, synchronously on the owning thread
with that executor. `launch` enters, runs main, drains referenced work
and closes the executor in a finalizer. Retire thread slots only at real
thread exit, including on failure. A native exit hook does so for a
foreign thread. Pool jobs and library entries on the same live thread
preserve its slots. Reuse a supplied executor at a library boundary.
The last escaping cleanup error wins under [part 8](../08-failure.md).

`platform:threads.submit` fails before acceptance or runs the job once.
Make the task in `common/threads/jobs.ts` through suspend and post.
Mark the owned job input of both start and submit with the
[fresh executor rule](../14-descriptions.md). Neither operation takes
a caller executor for submission.

The platform starts an `owned<once<() => void> & Send>` job and returns
a handle whose `join(): void` waits. On a rejected start the ets caller
retains or retires the job exactly once. For both spawn and pooled,
keep the result in a synchronized, one-use ets handoff owned through Arc.
Neither side may project a shared T. This keeps `T extends Send` sufficient.
The last owner retires a detached result. The void overloads
use the same completion state with failure only. Only the typed form
allocates a value slot. The platform never ends a T.

The platform reports whether launch succeeded and owns accepted jobs.
The ets handoff owns result retirement. One accepted job has one completion. No retry on an ambiguous
handoff. Keep pending T through join or detached retirement and join
all region jobs before leaving scope. Slot creation keys on the nominal
closed type and the actual scope identity. Serialize initialization,
detect reentry and retry only after failed construction. Transfer a
channel item only on acceptance and settle pending endpoints on close.

`common:tasks`, `tasks/subscription.ts`, `tasks/completion.ts`,
`common:timers` and `executor/loop.ts` implement the following surface.
The executor uses `executor/driver.ts` to enter the application.

```ts
type Register = (resume: owned<(error: owned<Error | null>) => void>) => void;
function suspend(register: owned<Register>, detach: owned<() => void>): Task<void>;
function suspend(register: owned<Register>, detach: owned<() => void>,
                 referenced: owned<() => boolean>): Task<void>;
function background(task: owned<Task<void>>): () => void;
function microtask(callback: owned<() => void>): void;
function uncaught(error: owned<Error>): void;
function idle(): int64;
function timeoutWait(delay: uint32, referenced: boolean): Task<void>;
class TimerHandle implements Clone {
    constructor(callback: owned<() => void>, delay: uint32, repeat: boolean);
    close(): void;
    refresh(): void;
    ref(): void;
    unref(): void;
    hasRef(): boolean;
    isClosed(): boolean;
    cancelled(): boolean;
}
```

Use the [same-executor rules](../09-concurrency.md#a-completion-on-the-same-executor).
Implement background as a transfer with one revocable stop, microtasks
by enqueueing work for the next checkpoint and timers over monotonic
waits. Use `common/executor/timer.ts` over `platform:descriptor.waitReady`
on C#, Rust and Mojo. JavaScript uses host timers. Preserve referenced
status, failure on registration, delivery or
close and once-only detach even on synchronous completion. Idle reads
the calling executor's actual cumulative wait time.

`common:io` and its platform module use an opaque endpoint and a lease
on the registration. Quiesce callbacks before releasing the file and
invalidate old keys before a descriptor can be reused. A borrowed file
is supported by the lease. Never identify a registration by fd alone.

```ts
function adopt(file: owned<File>): Endpoint;
function acquire(port: Endpoint): Lease;
function file(lease: Lease): borrow<File, lease>;
function descriptor(lease: Lease): int32;
function standard(fd: int32): Endpoint;
function close(port: Endpoint): void;
function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null;
function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null;
```

`common:pointers` and `platform:pointers` own the four transferred raw
operations. Apply [part 30](../target-access/30-memory.md) for memory
and lifetime conditions. No JS supplier.

```ts
function view<T extends Plain>(first: Pointer<T>, count: uint32): borrow<Slice<T>, first>;
function edit<T extends Plain>(first: mut<Pointer<T>>, count: uint32): mut<Slice<T>, first>;
function heapAllocate<T extends Plain>(count: uint32): Pointer<T>;
function freeBlock<T extends Plain>(first: Pointer<T>, count: uint32): void;
```

## 7. Failure, unknown values and reflection

`common:failure`, `common:host-failure`, `platform:diagnostics` and
`common:interop` expose these operations. Preserve the original message
and optional host detail across rethrow. Terminal installation failure
cannot be caught. A stack belongs to the calling execution.

Read `error.message` as [part 8](../08-failure.md) specifies.
`platform:diagnostics` supplies hostFailure, damaged and stack
with the types below and `claim(error: mut<Error>): boolean` for the
single delivery of the payload. `platform:interop` supplies the opaque
ThreadBound class Handle with a private constructor. Its explicit
`clone(): Handle` retains the same host identity for a new owner. End
each handle independently, releasing the host claim with the last one.
Unknown delegates cloning to that operation. It grants no implicit copy
or thread transfer.

```ts
function hostFailure(e: Error): HostFailure | null;
function damaged(message: string): never;
function stack(): string;
class Unknown implements ThreadBound, Clone {
    static from<T>(x: T): Unknown;
    asString(): string | null;
    asBoolean(): boolean | null;
    asNumber<N>(): N | null;
    isAbsent(): boolean;
}
```

Constrain construction to text, truth, numeric values, absence and
shareable handles by concrete overloads. Constrain numeric projections
to numeric result types. Use the [exact projection](library-results.md#observable-results)
and no implicit boxing. Keep native object identity through an opaque
description and retain no loan. No ordering, structural traversal or
compile-time execution of foreign objects.

`common:ast` exports the signatures in [part 22](../22-ast.md#2-the-classes).
Place the data declarations in `ast/types.ts`, `ast/functions.ts` and
`ast/expressions.ts`. Evaluation supplies a private opaque
TypeReference token per closed type for equality within the graph.
Never serialize its number. A Map uses the ordinary ClassType view. The graph view and its constructors remain confined
to evaluation. The language supplies `ast` and the independent `typeid` request. A user data
class with a similar name cannot request reflection. No writer or
native file participates.

## 8. Platform files

Each row names an ets module in `platform-<target>/src` and the exact
companion file in that directory when needed. File names describe the
implementation plan, never lookup keys in a compiler. A dash means
no native file. Use a checked unsupported capability at the first
reached operation when a platform cannot honor a contract. Do not
emit a stub returning a plausible value.

| Module | JavaScript | C# | Rust | Mojo |
| --- | --- | --- | --- | --- |
| `buckets.ts` for key to slot lookup | `buckets.js` | — | — | — |
| `hash.ts` for the process seed and packed native text | engine | `Hash.cs` | `hash.rs` | `hash.mojo` |
| `allocation.ts` for stable control storage | `allocation.js` | `Allocation.cs` | `allocation.rs` | `allocation.mojo` |
| `threads.ts` for jobs, locks and wait sets | local synchronous lock only in `threads.js` | `Threads.cs` | `threads.rs` | `threads.mojo` |
| `words.ts` for fences | `words.js` | `WordAccess.cs` | `word_ops.rs` | `word_ops.mojo` |
| `loop.ts` for scope storage and executor entry | `loop.js` | `Loop.cs` | `loop.rs` | `loop.mojo` |
| `timer.ts` for host timers | `timer.js` | — | — | — |
| `io.ts` for registration and descriptor ownership | `io.js` | `Io.cs` | `io.rs` | `io.mojo` |
| `diagnostics.ts` for stack and fatal exit | `diagnostics.js` | `Diagnostics.cs` | `diagnostics.rs` | `diagnostics.mojo` |
| `interop.ts` for opaque host projections | `interop.js` | `Interop.cs` | `interop.rs` | `interop.mojo` |
| `pointers.ts` for allocation and slices | unsupported | `Pointers.cs` | `pointers.rs` | `pointers.mojo` |
| `text.ts` for native encoding units | `text.js` | `Text.cs` | `text.rs` | `text.mojo` |
| `pattern.ts` for an engine with the package contract | `pattern.js` | — | — | — |

A native service holds only an allocation identity or an owned job made
in ets. It neither owns nor ends a user payload. Timers and waits needing
the caller executor state `native({ executor: "caller" })`. Timer ref,
unref and revocation are ordinary ets operations without a platform timer
handle. A reserved slot rolls back on failure until publication. A raw
pointer projection roots the slice at its pointer and cannot outlive it.
C# requires native storage for this form. Use the managed array root
for a managed slice, with no raw interior pointer to a movable object.

Use existing ABI files when they already own the operation. Share them
across callers. Each native method needs a reached ets caller and a
part 14 binding. Pure algorithms, validation, count policy, table
ordering, cleanup order, distribution of work and overload selection
belong to the package. A package able to express the same contract in
pure ets needs no platform file.
