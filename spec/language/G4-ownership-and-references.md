# G4 — Ownership and references

**Tsonic · Frontend specification**

[Language foundations and group index](G0-language-foundations.md)

The source must distinguish **giving away a resource**, **lending access**, and **letting a callee replace the caller's value**. These express different permissions even when all three uses involve the same object. A compiler can specialize code for the type of a resource without ever possessing the resource.

| Question | Answer the checker needs |
| --- | --- |
| What is being accessed? | The resource or storage location, including any relevant field or element. |
| Who is responsible for it? | Its current owner and any pending release obligation. |
| What access is permitted? | Shared observation, exclusive mutation, replacement of a location, or initialization. |
| What can a result still refer to? | Its possible origins, meaning the resources or locations it depends on. |
| How long is access valid? | Only while every possible origin remains valid and the permissions are respected. |

These are related facts about one program. An origin is not a timer, and knowing the owner alone does not establish when the last conflicting use ends.

## 1. Ownership and transfer

```ts
declare function openBuffer<N extends uint32>(): Owned<FixedArray<uint8, N>>;
declare function submit<N extends uint32>(buffer: Owned<FixedArray<uint8, N>>): void;

const buffer = openBuffer<4096>();
submit(move(buffer));
```

`openBuffer<4096>` fixes the capacity; invoking it obtains a particular buffer at runtime. `submit` infers the same capacity from the type. That inference neither reads nor moves the buffer. Evaluating `move(buffer)` consumes the source binding. The call then hands the value to `submit`.

The recipient now owns this resource. A second use of the binding is invalid. G1’s `forward` can pass ownership on because it moves its own argument. A function name or last use cannot turn an ordinary value read into a move. Two calls to `openBuffer<4096>()` share a specialization, not a buffer or a release obligation. A known size never authorizes reading, cloning or moving a live resource during compilation.

- Ownership is independent of where a value is stored. Receiving ownership need not allocate or copy.
- A move does not leave a default value behind. No implicit clone may turn an invalid use into a valid one.
- A live owner cannot be copied, extracted as an unrestricted alias or manufactured from a shared reference by assertion. This applies through fields, destructuring, generic calls and closures. A value holding an owner is itself non-copyable. No second marker is needed.
- A separately tracked, directly stored field of an exclusively held value can be moved with `move(packet.payload)`. An independent `packet.header` remains usable; the whole packet does not until repaired. Release only remaining live fields. Reject the move through a shared alias, through an indexed element (G3.4), or if cleanup requires the complete packet.
- After `if (send) submit(move(buffer))`, an unconditional use is invalid: one path has lost the resource. A mutable slot may be used again after it has definitely been reinitialized on all paths that reach the use.

### Where the release obligation comes from

```ts
class File {
    private readonly handle: FileHandle;

    constructor(path: string) {
        this.handle = openHandle(path);
    }

    [Symbol.dispose](): void {
        closeHandle(this.handle);
    }
}

function close(file: Owned<File>): void {
    move(file)[Symbol.dispose]();
}

const file: Owned<File> = new File(path);
close(move(file));
```

Here `FileHandle` is a private platform token with no separate automatic release. The class owns the operation that closes it. The recognized `Symbol.dispose` declaration on the actual resource type supplies **one synchronous, parameterless release returning `void`**. A method named `dispose`, a lookalike symbol or an added property cannot opt a type in.

- `Owned<T>` means exclusive responsibility for a `T`. It is a source type, not a second allocation. It can also protect an ordinary buffer that needs no release. Do not convert an already aliased object into an owner by assertion.
- A type declaring release cannot be constructed as a freely shared object. Successful `new File(path)` produces `Owned<File>`. The payload type `File` can be borrowed; a bare by-value `File` cannot bypass ownership. A foreign producer must declare the same ownership and release contract. Containing an owner already prevents copying; wrapping the entire aggregate is unnecessary.
- Explicit disposal consumes the owner, as in `close`. It is not a method available on a borrow, a reusable callback or a way to close the same binding twice. The release body has exclusive access to the payload, not a fresh owner of itself. Automatic cleanup invokes the same selected operation. No implicit asynchronous work or second destructor protocol.

### One rule for every transfer

**Responsibility follows the value.** Each successfully acquired owner has one responsible party. If its checked type declares a release operation, that party must transfer the obligation or run the operation once, on normal and exceptional exits. Ordinary bindings receive this cleanup automatically on leaving their scope. A type with no release operation gains no finalizer.

Between evaluation and delivery the expression itself is responsible. Call this a **pending value**. If delivery fails, clean it up. Do not resurrect a consumed binding. A failed acquisition creates no result to release; its implementation must clean up any acquisitions it already made. A release attempt consumes its obligation even if it throws. Never retry it implicitly.

```ts
const file = openFile();
mayThrow();
send(move(file));
```

If `mayThrow` fails and execution leaves this scope, release `file`. If the failure is caught inside the same scope before a move, the original owner is still live. If `send` takes it, there is nothing left here to release. Ownership does not change just because execution entered a `try`.

### Who owns a value while a call is being prepared?

```ts
send(move(file), readOptions());
```

Assume `file` is a live owner with a release obligation and `send` consumes it. The second argument can fail. There must never be a gap with no responsible party.

| Point reached | Who is responsible? | On failure |
| --- | --- | --- |
| Before evaluating `move(file)` | The original owner | If the callee expression fails first, the move never happens. |
| After the move, while evaluating `readOptions()` | The pending argument | If options fail, release the pending file. Do not call `send` or restore the old binding. |
| The recipient takes the arguments | The recipient | Even if its body throws, it must release or transfer the file. The caller must not release it again. |

Evaluate the callee and arguments once in source order. Until the handoff, unwind acquired arguments with release obligations in reverse acquisition order. Once the recipient takes responsibility, its contract applies on every exit. A foreign operation that only takes ownership on success is **not** an unconditional consuming call.

For `send(move(first), move(second), fail())`, attempt release of `second` and then `first`. Even if releasing `second` throws, attempt `first`. The failure from `fail()` stays primary (G0.5). A plain call with disposal only inside `send` would leak both values. Native scope cleanup or generated cleanup covering precisely the pending interval can satisfy the rule.

### Entry and defaults

The handoff occurs **once, after successful evaluation of the receiver and all actual arguments, before the first parameter initializer**. At that instant the recipient takes all delivered values in their formal slots, including supplied later arguments. Defaulting and destructuring are callee work, even before the first body statement. Initialize bindings in formal order. Follow [the parameter scope rule](../LANGUAGE.md#parameter-names-and-storage): an uninitialized binding is not yet readable. An omitted argument and an evaluated absence both trigger its default, but only the latter has a supplied expression. The absence itself owes no release.

```ts
function start(first: Owned<File>, options = readOptions(), last: Owned<File>) {
    use(sharedborrow(first), options, sharedborrow(last));
}

start(move(left), undefined, move(right));
```

If `readOptions()` fails, the body never starts. The callee releases `right` and then `left`; the caller owns neither. If the **supplied** second expression fails, `move(right)` was never reached: only the pending first argument unwinds, and `right` remains with the caller. If a default transfers an earlier value, its obligation follows that transfer. A default's own partially evaluated operands unwind first. An installed default participates in ordinary reverse formal order. For example, a later supplied slot releases before an earlier installed default even though acquired first.

For a pattern, the formal owns its delivered value until the corresponding components are bound. Account for the already bound components and the remainder exactly once within that formal: unwind bindings in reverse binding order, then clean the remaining value under its ordinary rules. A partial transfer must itself be legal. Rest collection preserves written order and pending acquisition rules until handoff. Defaults do not postpone an argument's exclusive access. A required slot reference has no default.

### Returns, partial construction and replacement

```ts
function acquire(): Owned<File> {
    const file = openFile();
    try {
        return move(file);
    } finally {
        audit();
    }
}

const files: FixedArray<Owned<File>, 2> = [openFirst(), openSecond()];
```

| Case | Delivery point | If interrupted |
| --- | --- | --- |
| Return | The caller receives the result only after the callee completes all required exit work. | If `audit()` throws, release the pending file. The caller never receives it. |
| Aggregate construction | Each successful component belongs to the partial construction until the aggregate is complete. | If `openSecond()` throws, release the first file. Do not invoke whole-value cleanup on a partial object. |
| Replacement of an initialized location | Establish the destination, prepare the new value, then install it and take responsibility for the displaced value as one step. | If preparation fails, the destination still holds the old value. After installation, release the displaced owner unless explicitly returned by an exchange. If release fails, the new value remains installed. |

An ordinary replacement cannot consume or invalidate its own destination during preparation. Read access needed to compute a replacement is permitted if it ends before installation. A completed value owns its components. G3.4 forbids leaving a hole in a completed array.

### Cleanup depends on the current owner, not its history

| What still owns the value? | Order on leaving that region |
| --- | --- |
| Pending arguments or incomplete construction | Reverse successful evaluation order, only for values actually acquired |
| Successful result explicitly or implicitly discarded | Discharge immediately at the point that discards it, before the next operation |
| Completed value with fields | Reverse field **declaration** order |
| Completed owning sequence, including fixed array, tuple, dynamic array and collected rest arguments | Last occupied index to first |
| Local bindings in one scope | Reverse lexical declaration order; parameters precede locals |
| A slot being replaced | Release the displaced value at replacement. The slot keeps its place in the enclosing order. |

In `openFile(); audit();` the file is released before `audit`. If release throws, `audit` is not reached. The same is true at a discarded operand, e.g. before the right side of a comma expression. A value still needed as a receiver or by a dependent access has not been discarded. Reject a dependent use beyond its owner's valid scope. This rule discharges an existing cleanup; it never invents a close or wait to make abandonment of a suspended computation safe.

```ts
declare function openFile(): Owned<File>;
const losesResult: () => void = openFile;
const opensAndCloses: () => void = () => { openFile(); };
```

Reject `losesResult`. Widening a callable to `void` must not hide a return carrying a duty, nor synthesize a wrapper to perform it. The second function is valid: its body receives and discards the file before returning. Its contract includes possible release failure. If the result did not carry any duty, ignoring it would not require this distinction.

In `receive(openA(), openB())` with `...files: Owned<File>[]`, the successful handoff installs one owning sequence. If both are still present at exit, release B then A. If the second acquisition fails before handoff, only A was pending. A complete sequence containing a noncopyable element is not freely aliasable; the whole sequence follows the owning value rule. This includes rest collections. An ordinary copyable-element dynamic array still has object identity; a read-only view never acquires the owner's cleanup. No hidden element copies or holes.

First leave the innermost region. Skip uninitialized and already transferred slots. If a completed resource has its own release body, run it before releasing the remaining live fields, including on failure. Only the release body may take apart a value whose cleanup requires it intact. A field it transferred or discharged is no longer live. A failed constructor does not run the whole-value release body. Any resource already acquired must belong to a pending operation, an initialized owning slot or an explicit cleanup in the constructor. A raw handle alone supplies no automatic protection.

```ts
type Pair = Struct<{ left: Owned<File>; right: Owned<File> }>;

function create(reverse: boolean): Pair {
    if (reverse) return { right: openRight(), left: openLeft() };
    return { left: openLeft(), right: openRight() };
}
```

On the first path, if `openLeft()` fails, release only the pending right file. On either successful path, cleanup of the completed `Pair` releases right, then left. Keep the written evaluation order; do not reorder the calls to make cleanup easier. No live pair needs to store its construction history. A plain reassignment to an earlier local likewise cannot move it to the end of the cleanup order.

### Release is distinct from transfer

```ts
function inspectfile(path: string): uint32 {
    using file = openFile(path);
    return size(sharedborrow(file));
}
```

`using` deliberately promises **not to transfer** this disposable owner. Reject `move(file)`, even at the end of the block. Its scoped disposal fulfills the same release obligation; it does not add a second cleanup. Use an ordinary owner instead when some paths transfer it. A compiler must account for conditional transfers on each exit. Neither form gives every value a runtime “moved” flag or requires a collector.

## 2. Shared and exclusive access

```ts
declare function inspect(buffer: Borrow<Buffer>): uint32;
declare function clear(buffer: BorrowMut<Buffer>): void;
declare function submit(buffer: Owned<Buffer>): void;

function prepare(buffer: Owned<Buffer>): uint32 {
    const used = inspect(sharedborrow(buffer));
    clear(mutableborrow(buffer));
    submit(move(buffer));
    return used;
}
```

In this example the buffer has no separate release obligation. The first call observes the resource. The second changes that same resource. Neither transfers it. The final call transfers it after both borrows have ended.

### Using a borrow inside a function

```ts
function clearFirst(bytes: BorrowMut<FixedArray<uint8, 4>>): void {
    bytes[0] = 0;
}

function inspectFirst(bytes: Borrow<FixedArray<uint8, 4>>): uint8 {
    return bytes[0];
}
```

Access the borrowed payload directly. A shared borrow permits observation, not writes through the view. An exclusive borrow also permits mutation within its access. Neither allows replacing the caller’s binding or moving the payload out. Passing a borrowed parameter onward as a borrow lends the same access for that use, never an independent exclusive copy. A returned view must preserve its permitted origins (section 3). Use `Ref` to replace a caller’s value, not `BorrowMut`.

### What conflicts, and when?

Shared access can overlap shared access. Exclusive access excludes competing reads, writes, moves and releases of the same storage. It begins **when the borrow is evaluated**, not when the recipient starts. Access derived through the exclusive borrow is subject to that same permission, never a second independent permission.

```ts
update(mutableborrow(buffer), inspect(sharedborrow(buffer))); // Reject.
const used = inspect(sharedborrow(buffer));
update(mutableborrow(buffer), used);                          // Valid.
```

In the first call, the pending argument already holds exclusive access. In the second, the read has ended before mutation begins. Access lasts through the last dependent use on each path, including pending arguments, returned views, callbacks and retained jobs. A non-retained argument with no outgoing dependent view ends when the call completes or is abandoned. A temporary reborrow suspends incompatible use through its parent until the child access ends.

### Follow references, not field names

```ts
const cell = { value: int32(1) };
const pair = { left: cell, right: cell };

swap(readwriteref(pair.left.value), readwriteref(pair.right.value));
```

Reject: the slots `pair.left` and `pair.right` are different, but both lead to the **same** `cell.value`. Different variable names, storage for two references, or a `readonly` view do not establish independence. Separate stored fields of a value can be disjoint. Distinct known indices of one array can identify disjoint slots, but objects reached through those slots can still coincide.

Check the storage and reachable objects actually covered by the access. Include other live aliases and possible actions of calls during that interval. If independence cannot be established, reject competing access; do not guess, clone or add a runtime alias test. A view that only forbids writes through itself does not freeze the underlying object or extend its life.

## 3. Derive validity from the possible origins

```ts
function first<T>(left: Borrow<T>, right: Borrow<T>): Borrow<T> {
    return left;
}

function choose<T>(
    left: Borrow<T>,
    right: Borrow<T>,
    takeLeft: boolean,
): Borrow<T> {
    return takeLeft ? left : right;
}
```

| Result | Possible origins | Can the caller release the right owner before using the result? |
| --- | --- | --- |
| `first(left, right)` | Left only | Yes, if independent and no other access needs it. |
| `choose(left, right, liveFlag)` | Left or right | No. Either could supply the result. |

The second result may come from **either** input, so its uses must be valid for **both**. A direct alias of `first` retains its left-only result; storing it as G0’s general `Select<T>` instead permits callers to rely only on the two-input guarantee. This does not require equal lifetimes or keeping the two owners together forever. Once the dependent access ends, the restriction ends. A reference to a local cannot escape past the local’s validity. A result cannot acquire stronger permissions than its possible sources.

Infer these relationships from checked returns, derived fields and calls. For example, returning a view of `packet.payload` depends on the payload storage, not the local variable that briefly held the view. Preserve the relationship through forwarding, generic substitution and exported contracts. If a call can select multiple implementations, account for every permitted source. For example, a call that can return either input cannot satisfy a contract promising a result derived only from the first. A borrowed result with no established origin is invalid.

This one relationship can become a native lifetime constraint, a native origin set or a restriction enforced by the source checker. Do not expose a second lifetime notation or specialize by elapsed time. The check may require no runtime instructions, but the generated program must still preserve the storage and access guarantees.

### The last use need not be a local read

```ts
const view = bytes(sharedborrow(file));
close(move(file));
read(view);
```

Reject the move: the later read needs the file. Keeping an object reachable does not keep a closed file usable. A callback, retained view or unfinished job can similarly keep a borrow live. Discarding a job handle does not prove the job has stopped.

### A stored view has an origin too

```ts
function redirect(destination: Ref<Borrow<File>>, source: Borrow<File>): void {
    destination = source;
    throw "changed";
}

let view = sharedborrow(first);
try {
    redirect(readwriteref(view), sharedborrow(second));
} catch {
    close(move(second));                  // Reject: view still needs second.
    inspect(view);
}
```

The slot reference itself never escapes. The **value written through it** does. Apply the same origin rule to caller-visible writes as to returns. At each exit, including failure, record which input storage the installed view can depend on. Here the write survives the throw. Reading `view` before closing `second`, with no later use, is valid. If a path can leave the old view in place, keep its old origin as an alternative too. A definitely replaced view no longer depends on its former origin.

| What the callee does | May the caller release `second` before using `view` in the handler? |
| --- | --- |
| Throws before writing, old view of `first` intact | Yes, if nothing else depends on `second`. |
| Stores a view of `second` and then throws | No. Only the new view survives. |
| Can do either on that same exit | No. Either original resource can still be needed. |
| Stores a view of `second`, then definitely restores the old view in `finally` | Yes. Use the installed value **after** exit work. |

The last case is not automatic rollback. It requires an actual restoration on every path to that handler. A separate copy of a view made before a write retains its own origin. The table assumes that the call was entered. If evaluating an argument could instead fail before handoff, the handler must also account for the slot's value on that path. For example, replacing `sharedborrow(second)` with a call that can throw before supplying that view makes the original view of `first` possible again.

For a successful `Out<Borrow<File>>` the installed borrow carries the supplied origin. On boundary failure there is **no installed value**; do not extend the borrow through an empty slot. A promise permitting a temporary access for the call alone cannot authorize installing a dependent view for later use. Reject an escaping local, an origin the caller cannot establish or a use outliving any possible source. These are the same rules for direct, exported, indirect and foreign calls, not a new annotation.

### Suspension is not release

```ts
async function later(file: Owned<File>): Promise<void> {
    const view = bytes(sharedborrow(file));
    await wait();
    read(view);
}
```

Assume `bytes` supplies a view of this file and `wait` does not invalidate it. The function keeps the owner through suspension. The view is still needed on normal resumption, so inserting `close(move(file))` before the wait is invalid. On an escaping failure of the wait, ordinary exit rules release the file. The await itself neither closes the file nor makes the view independent. At a call that lends storage to a suspended computation, the lender must keep that storage valid until the last permitted use, not merely until a promise is returned.

Apply this rule to a yielded view too: do not allow its origin to be invalidated by advancing or closing the iterator while the consumer may still use the view. Require a checked relationship establishing that lifetime or reject the escape. Keep normal resumption, thrown resumption and early iterator close distinct. This is a source obligation, not a requirement for the frontend to build a state machine.

### Who owns an unfinished operation?

An operation that can suspend is responsible for delivered values from handoff, **even before its first body instruction**. Its contract says which obligations and accesses can remain outstanding, which event discharges them on each exit and what that event delivers. Apply G4's ordinary transfer rule to this responsibility. Transferring the handle must transfer any outstanding obligation with it; copying a reference cannot duplicate responsibility. A computation with no such obligations needs no new handle restriction.

```ts
function* records(file: Owned<File>) {
    yield 1;
    inspect(sharedborrow(file));
}

function abandon() {
    const iterator = records(openFile());
    iterator.next();
}
```

Reject `abandon`. The iterator might still own the file. Removing `next()` does not make abandonment safe. Exhaust it, complete a checked close or transfer responsibility. The call binds parameters, including defaults, at entry. On successful creation a generator owns those bindings before any body code runs. A failed initializer follows G4.1 instead; no iterator is delivered. Closing before first resumption releases the parameters without entering a body or running its unentered `finally`. After suspension, unwind the actual active scopes.

```ts
function stopEarly() {
    for (const record of records(openFile())) {
        if (record > 0) break;
    }
}
```

Ordinary `for…of` and its asynchronous form consume one iterator. Normal exhaustion uses the terminal result. An exit from the loop body by break, return or failure closes the active iterator before leaving the loop; continuing that loop does not. A failed advance is governed by the advance's own exit contract, not presumed closed. A delegated iterator must account for the inner operation before the enclosing one can discharge its duty. An asynchronous close must complete, not merely start.

In `stopEarly` the break closes `records` at its yield. The pending inspection never runs, and the file is released once. A failed release still consumes its duty and the failure propagates under G0. A loop-body failure already in flight stays primary. If a close can yield again or leave work running, a request to close is **not** a terminal event on those paths. Reject an exit that loses the outstanding obligation. Advancing, closing and delegation must also respect any view still in use. No assumption of eventual collection, cancellation or implicit waiting.

A repeatable completion read such as ordinary `Promise<T>` may deliver a freely copyable result multiple times under its access contract. It cannot promise repeated delivery of an owner. Reject `Promise<Owned<File>>` **as a repeatable result contract**, not merely the second visible `await`: another consumer could hold an alias. A checked single-consumption operation can deliver a noncopyable result once. On success responsibility passes to that consumer; a discarded delivered value follows the ordinary discard rule. On failure or verified termination without delivery, the operation must discharge what it still owns. The same applies to pending generator yields and final results. Reject an unresolved obligation on any exit. No new scheduler, library handle type or task code generator is part of this rule.

Distinguish **completion** from **delivery**. A submitted operation can still be responsible for cleanup even when its final answer is a copyable scalar. Observing that answer twice after terminal completion does not run cleanup twice. Conversely, a transfer-only result cannot be made repeatable by changing its visible result type to `unknown`, by a callback or by an alias. Follow the checked contract of the actual operation; a name such as `Promise`, `return` or `close` proves none of these facts by itself.

## 4. The caller's storage location

```ts
function observe(value: ReadonlyRef<int32>): int32 {
    return value;
}

function increment(value: Ref<int32>): void {
    value += 1;
}

function initialize(value: Out<int32>): void {
    value = 42;
}

function advance(value: Ref<int32>): void {
    increment(readwriteref(value));
}

let count: int32;
initialize(writeonlyref(count));
const previous = observe(readonlyref(count));
advance(readwriteref(count));             // previous = 42, count = 43
```

| Mode | At entry | On normal return | On an escaping failure |
| --- | --- | --- | --- |
| `ReadonlyRef<T>` | Initialized; read only | Initialized | Initialized |
| `Ref<T>` | Initialized; read and replace | Initialized, possibly changed | Initialized, possibly changed |
| `Out<T>` | Uninitialized; initialize only | Initialized exactly once | Uninitialized |

### A reference parameter names the actual slot

Inside the function, an ordinary read reads the caller’s value under G1’s copy rule. An assignment writes the caller’s slot. `value += 1` reads and writes it once; `const saved = value` copies a copyable value, not the address. The parameter cannot be rebound. There is no wrapper, `.value` property or hidden copy-back.

Forward the slot with the same explicit location request used at a direct call. In `advance`, `readwriteref(value)` lends the original location to `increment`. A writable reference may be lent for reading with `readonlyref`. Never strengthen permissions. A reference to a slot is call-scoped: do not return, store or capture that reference for later use. For a view that must survive the call, use a borrow with established origins (section 3).

`Out` requires writable, uninitialized storage, not an existing value even if it holds absence. Install once per successful path, directly or by forwarding `writeonlyref(value)` to an initializer. Do not read through `Out` or publish access before completion. Reject a second write: it would be replacement, not initialization.

```ts
let file: Owned<File>;
try {
    initializeFile(writeonlyref(file));
} catch {
    file = openReplacement();
}
```

If `initializeFile` installs a file and then throws, **the callee** is responsible for releasing it and leaving the slot uninitialized before the caller’s handler runs. This includes failure in exit work. No old value needs saving, no temporary copy-back is implied, and the caller never guesses whether to release something.

### Returning an operation is not finishing it

The **call** ends when the caller receives a result or a failure. The result may itself be an unfinished operation. Apply the slot table at that first boundary. Neither an immediate `await` nor an immediate `next()` extends the call. A later failure of the operation cannot roll back an output already delivered.

```ts
async function readLater(input: ReadonlyRef<int32>): Promise<int32> {
    const saved = input;
    await wait();
    return saved;
}

function* deferred(input: ReadonlyRef<int32>) {
    const saved = input;                  // Reject: even this read is deferred.
    yield saved;
}

async function tooLate(output: Out<int32>): Promise<void> {
    await wait();                         // Reject: caller would get an empty slot.
    output = 1;
}
```

An ordinary `async` function starts synchronously through its first suspension or completion. In `readLater` the copy happens before the caller regains control. Moving that read **after** the wait is invalid. A generator, including an asynchronous generator, binds parameters at the call but starts its body on advancement. The first line of `deferred` is already too late. A synchronous function can instead pass a copied integer into a generator. In all cases check the actual dependencies of the saved value: copying a dependent view does not detach it.

Distinguish the failure paths too:

- A failing argument expression interrupts the caller before handoff. There is no operation to await.
- A failed generator default fails the call. There is no iterator. An ordinary `async` function instead delivers an operation whose failure includes a failed default, even if its body never started. Clean up delivered arguments in both cases.
- Returning a completion, even one already failed, is a normal call return for slot purposes. Every `Out` must be installed on every such path. If an earlier default can fail before installation and still return a failed completion, the function cannot satisfy that output contract. A synchronous throw from a plain function that would have returned a promise is different: the slot must be empty.

Only the reference to the caller's **location** expires at return. An independently established borrow may last longer under section 3. Never retain the slot, defer its initialization, generate copy-back or wait on behalf of the caller.

### Several outputs and forwarding

Treat installed outputs as one group. The callee is responsible until **all exit work of that call** succeeds, not until later work of a returned operation finishes. On success responsibility passes to the caller for all of them; the values are already in the real slots. On failure after unwinding inner scopes, pending results and ordinary parameter cleanup, discharge the installed outputs in **reverse formal-parameter order of the failing call**. Skip uninitialized outputs. End the obligation and leave its slot uninitialized even if its release fails. Continue the remaining releases, preserving G0's primary failure. Never rely on a log of installation history.

```ts
function initialize(first: Out<Owned<File>>, second: Out<Owned<File>>,
                    reverse: boolean, failInside: boolean) {
    if (reverse) { second = openB(); first = openA(); }
    else { first = openA(); second = openB(); }
    if (failInside) throw "inside";
}

function outer(left: Out<Owned<File>>, right: Out<Owned<File>>,
               reverse: boolean, failInside: boolean) {
    initialize(writeonlyref(right), writeonlyref(left), reverse, failInside);
    throw "later";
}
```

If `initialize` fails, it discharges only its own installed outputs, second before first when both exist. The caller observes neither installed. If it succeeds, `outer` now holds both obligations. Its throw releases **right then left** on either path, even though forwarding reversed the formal positions. Failure releasing right does not skip left. A caller catching a failed forwarded call may initialize the empty slots anew. A caught failure inside the callee that does not escape its boundary does not itself undo successful installations. At joins use the actual path: definitely initialized on all successful exits, and cleanup only where installed. No unconditional read of a possibly uninitialized slot.

A `Ref` call need not roll back mutations, but cannot move the contents away and leave a hole. Use `Ref` replacement or exchange (section 1). A foreign operation that may leave an output initialized on failure does not meet `Out`. A getter/setter pair does not meet a storage contract.

### A writable location must keep its type

```ts
declare function overwrite(value: Ref<uint32>): void;
declare let index: Fin<4>;
overwrite(readwriteref(index));            // Reject: could install 100.
```

G1.2’s rule for all writable paths applies to `Ref` and `Out` too: preserve the exact storage type, including refinements, ownership and absence. A `Fin<4>` can be read as a `uint32` but cannot accept an arbitrary `uint32`. A temporarily narrowed `uint32` variable still has `uint32` storage; a possible overwrite invalidates the earlier bound. Forwarding never strengthens permission.

A reference to a slot obeys the same overlap rules as access to that slot. `ReadonlyRef` is shared; `Ref` and `Out` require exclusive access. A writable slot holding an object and the object’s own fields are distinct locations.

```ts
increment(readwriteref(items[nextIndex()]));
```

The operand must designate one actual element. Even if the array length is known while compiling, evaluate `nextIndex()` exactly once at runtime. A binding, stored field or stored element may qualify. A computed sum, a temporary or a getter/setter pair does not. Even a structural type `{ count: int32 }` can be implemented by accessors: accepting `cell.count = 1` does **not** establish that `readwriteref(cell.count)` is legal. Require actual storage, not hidden copy-in and write-back. A read-only location need not be writable.

The same location rule applies if a platform API requests the address of an element. A location alone does not guarantee a stable address. A typed field selector in G2 identifies a declaration; it does not itself identify storage in a particular instance.

## 5. Acknowledge an unsafe operation locally

```ts
declare const slot: AlignedWordSlot;

{
    unsafecontext();
    const word = loadword(slot.address);
    consume(word);
}
```

Suppose `slot` guarantees one live, aligned word for this block. The selected `loadword` accepts a raw address and declares that the caller must ensure exactly those conditions. Removing `unsafecontext()` must cause a diagnostic. A parameter type describes the address, not the scope of permission. A token passed as an ordinary value could escape into a callback; preventing that escape would itself need a rule.

Use the directive as the first statement of the smallest relevant block. A late directive is invalid. Permission ends at the block boundary and does not flow into called functions or nested callbacks. An ordinary same-named call grants nothing. Select the exact declaration: one unsafe overload does not taint an unrelated operation.

**Permission is an acknowledgement, not evidence.** Separate three responsibilities:

1. The checker still enforces typing, ownership, access, bounds and all statically decidable preconditions. Reject a known contradiction. The directive is not a switch that disables checking.
2. A safe wrapper must establish each external precondition from checked inputs, a sufficient validation that actually ran, or an authoritative platform guarantee. Here the live slot supplies extent, alignment and duration. An alignment test alone would not prove that memory is live.
3. Any remaining explicitly trusted condition is a caller obligation in the checked contract. An unsafe caller may accept responsibility locally; it may not silently advertise a safe interface. Violating a trusted condition puts the operation outside the language’s safety guarantees. No implicit trap, recovery or cleanup guarantee can be inferred for that violation.

```ts
function read(address: Address) {
    unsafecontext();
    return loadword(address);
}
```

A bare address proves neither alignment nor validity. The wrapper inherits those obligations, so an ordinary safe call is invalid. Assigning it to an unrestricted callback type is also invalid. A chain of directives alone cannot discharge the obligation. Ultimately the operation needs established facts or an expressly trusted external boundary that assumes responsibility for them.

## 6. What belongs to libraries and platforms

These are examples of how to use the source rules, **not additional frontend features**. They remain requirements of the platforms that offer them, not universal source constructs. Libraries expose typed contracts; platforms must provide the actual operations and reject unsupported requests. A declaration alone cannot implement a hardware instruction.

| Request | What must remain | Why not a new language construct |
| --- | --- | --- |
| Pointers, allocation, spans and address arithmetic | Preserve the pointee, mutability, address space, owner and units. `offsetbytes(p, 1)` and `advance(p, 1)` can differ. | A typed API can distinguish bytes from elements and choose an allocator. Placement, pinning, keeping storage alive and pointer legality need the platform. An ordinary cast does not create a valid address. |
| Layout and foreign calls | A field selector identifies a declaration. Size, alignment, stride, offset and calling convention must come from the actual layout or imported contract. | Two functions with identical TypeScript signatures can have different calling conventions. Library types must retain the distinction; the source checker cannot guess an ABI from shape. |
| Jobs, threads, atomics and synchronization | `submit(move(buffer))` relinquishes ownership, not necessarily to a valid thread. Preserve access modes, order and borrow duration. | Permitted transfer, shared access across threads, memory orders and barriers depend on the selected execution model. A move is not a thread-safety certificate. |
| SIMD and GPU operations | Use exact dimensions, typed views and the selected operations, including device IDs, synchronization and transfers where needed. | Vector instructions, supported widths, device storage, scheduling and launch geometry are platform capabilities. They do not change the meaning of ordinary functions. |

### Why no kernel declaration?

```ts
function scale(value: float32): float32 {
    return value * 2;
}

const job = device.map(sharedborrow(input), mutableborrow(output), scale);
await job;
```

A platform API can select `scale` as the operation on each element. The same function remains callable normally. Even if a device API uses a generic argument to choose a fixed workgroup size, submitting the job and waiting for completion remain runtime operations. The API must identify a concrete entry when required; an externally invoked entry can be named in the build configuration. A function type alone does not establish that a dynamic choice, a captured host resource or a conditional barrier is legal on a device. Reject unsupported uses there. Here the job retains both borrows until completion. Releasing `input` or mutating `output` through another alias before completion is a source error, even if submission has returned.

### What is not being promised

- **No GC switch** on a function or compilation task. Collection strategy follows the environment. Ownership and deterministic release must mean the same thing with or without a collector.
- **No universal purity, no-allocation or no-throw annotations.** These would require guarantees about every reachable call, including external code. None follows from ownership, a lack of GC or a known compile-time input. No proposed example needs such a blanket guarantee.
- **No implicit cloning, new destructor syntax or portable thread traits.** Explicit cloning, `using` with `Symbol.dispose` and the platform’s transfer rules serve different purposes. None substitutes for checking source ownership.

### Declaring a foreign operation’s obligations

For checked source, export the contract derived from the body (G0.5). For foreign code the authorized binding author supplies those **same facts** on the selected overload. There is no checked body from which to infer them. The following is an example binding in tabular form, not runtime metadata. Column names identify parts of the callable contract, not a new annotation language.

```ts
declare function launch(
    input: Borrow<Buffer>,
    output: BorrowMut<Buffer>,
): Job;
```

| Binding entry for this `launch` overload | Declared fact |
| --- | --- |
| Input access | Parameter 0 shared; parameter 1 exclusive. Neither owner transfers. The covered buffers must be disjoint. |
| Successful submission | The returned job retains both accesses. The result depends on those exact argument origins. |
| Failed submission | No access survives a thrown exit. A platform that can already have started work cannot claim this without ensuring it has stopped. |
| End of retention | Terminal completion of **that returned job**. The selected await operation guarantees no further access on either normal or thrown completion. |
| Unsafe obligations | None for callers supplying those valid accesses. Platform-specific device permissions still belong to the selected platform. |

Resolve entries against actual parameter positions, modes, result and completion operation of the same checked declarations. Reject a supplied entry with a missing or crossed association, an impossible promise or a conflicting mode. An omitted fact blocks only a use needing that fact. Do not match by method name or structural resemblance. A non-retaining `inspect` binding instead declares no retained access on either exit. A view-returning binding names the permitted input origins. State only applicable facts; no separate language-wide effect system is needed.

The checker can enforce the caller’s side, not certify external behavior from the declaration. If retention is unknown, a safe caller cannot lend a temporary buffer on a guess. After successful submission, reject a conflicting use **or an exit that would release the owner** before completion. Losing the handle, requesting cancellation or completing a different job is insufficient. If a wait may fail while work continues, the binding must say so; a caught wait failure then cannot justify release. Do not insert hidden blocking, cloning or lifetime extension.

**Next:** [G5 · Higher-kinded types](G5-higher-kinded-types.md)

[Return to the foundations](G0-language-foundations.md)
