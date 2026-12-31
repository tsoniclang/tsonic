# Resource lifetime, failure and concurrency

Three events are different: last use of a loan, observable release of a
resource, and reclamation of physical storage. A target optimizer may
combine them only when the program cannot observe the difference.

## Ordinary release

An initialized owner that still exists at scope exit is released exactly
once there, including early return, break, continue and failure. Named
owners are released in reverse binding order. Unnamed expression temporaries
are released in reverse acquisition order at the end of the full expression
unless ownership passed on. An assignment evaluates the new value, releases
the old one, and then installs the new one. A target may install it first
where nobody can see that. Assignment does not reorder bindings. Moving
a value changes who owes release; it never schedules two releases.

A class can declare one `@drop` method. The method has signature
`release(this: mut<Resource>): void` with any legal method name, no arguments
besides the receiver, no generic parameters and no escaping result. Only
the compiler invokes it. It may observe a fully initialized receiver.
It must have no suspension and no transfer of the receiver, and none of its
operations may let an error out (`DROP03`). Do not call a possibly failing
external close here unless its failure is handled **and** there is a valid
default outcome. Only what the hook itself releases can still fail, see
[A release that fails](#a-release-that-fails).

No error that the source makes leaves the hook: a `throw`, or an operation
that fails, in the hook or in something that it calls. An error that comes
only from an implicit release is allowed, for example from closing a task that
the hook has started. The hook is complete then, and the error goes on.

This is a property of the definition of the hook. It is checked for every
class, generic or not, also if nobody makes an object of it. What depends on a
type parameter is checked for each closed type. Nothing else is different for
a generic class.

```ts
class Box<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
    @drop end(this: mut<Box<T>>): void { throw new Error("x"); }   // DROP03
}
```

The hook has exclusive access **inside** this receiver, not permission to
destroy or replace the receiver again. This restriction follows reborrows,
aliases, helpers and callbacks on every exit. Replacing the whole via
`reset(this)` would start another release of the owner currently being
released, even if the replacement would be fully initialized. Reject any
call that could do so, including a foreign operation without a sufficient
guarantee. Disjoint owners and ordinary legal field updates keep their
normal rules. A field with its own cleanup is subject to the same restriction
while *its* hook is active.

This protection follows the view present when a helper receives it.
Replacing an editor with one borrowing the active receiver brings that
receiver under the check. Replacing it with an independent editor ends
the old connection. A helper forwarding the editor by ownership preserves
its writable field origins.

Non-failure is not a proof of termination. Loops and recursive calls need
the same effect and safety checks as other code, not a decreasing measure.
If a hook diverges, execution does not reach the following cleanup. There
is no timeout, retry, bypass or runtime reentry flag. This does not relax
the finite limits on required compile-time execution.

```ts
class Lease {
    slot: int32;
    constructor(slot: int32) { this.slot = slot; }

    @drop
    release(this: mut<Lease>): void {
        releaseSlot(this.slot);
    }
}
```

Here the bound `releaseSlot` must be non-failing. After the whole-value hook,
release still-owned fields in reverse **declaration** order; fixed arrays in
descending index order; a union releases its active arm. A captured environment
releases owned captures in reverse acquisition order. No hook is required
for structural cleanup. A hook cannot be called as an ordinary method,
taken as a callback or replaced by a finalizer. It cannot leave fields missing.
Any access by cleanup counts as a use for loan analysis. Merely discarding
a trivial loan slot does not read its referent.
When a closure owns a view whose hook may read its backing, releasing
the environment also needs that backing. Preserve this requirement through
later moves of the closure and replacement of the owning slot.

A chain of any length through fields, list elements, unions, interface values
and captures can be released: these releases use no native stack that grows
with the depth. A `@drop` method is ordinary code. When it ends an owner whose
own `@drop` does the same, each level is a nested call and the depth is limited
by the stack of the platform. This applies to a class of a library as to any
other class, for example to `Rc` and `Map` from `common:`. Order, exactly
once and errors are those of nested releases. Closing a task or a sequence is
a call: a chain of tasks in which each one waits for the next is as long as the
stack allows. What happens to the program beyond that belongs to the platform.

### Values with many elements

This section is the only definition of the order in which arrays, lists and
maps release what they own.

| What happens | What is released, and in which order |
| --- | --- |
| an array, a list or a map ends, or is replaced as a whole | every element, from the last to the first |
| `list.clear()`, `map.clear()` | the same |
| `list.resize(count, value)` with a smaller count | the elements from the last one down to position `count`. The others are not touched. |
| `list[i] = value`, `map.set(key, value)` for a key that is there | the old element or value, before the new one is installed. The place in the order stays. |
| `list.pop()`, `list.remove(i)`, `map.remove(key)` | nothing. The caller owns the value that comes out. The later elements of a list move down by one place and keep their order. |
| `list.push(value)`, `list.insert(i, value)`, `list.reserve(count)`, growing with `resize` | nothing. Existing elements can get another address. That is not an end of their life and runs no hook. |

The order of a map is the order of insertion. A key that is removed and
inserted again comes last. For an entry the value is released before the key.

Getting no more memory for a list, a text or a map ends the program, as
for every other object. It is not an error of the language. So growing has
no error exit, and no list is left half grown.

### A release that fails

The following examples of a task closing at release use immediate close as on Mojo, C# and Rust.
[Task lifetime](../handbook/concurrency/tasks.md) distinguishes the
end of ownership from physical cancellation on JavaScript.

Closing a task or a sequence can end with an error: its `finally` can
throw, and a task of a library can end with one. So the release of a value
can fail if the value owns a task or a sequence, a function or an interface
value, of which nobody knows what it owns, or a value whose hook releases
such a thing. No other release can fail.

The operation is complete nevertheless, and the rest of what it or its scope
releases is still released, in the same order. Only then the error goes on
like any other: the scopes around it end, and the nearest `catch` around the
release gets it. A release that fails while an error is on its way replaces that
error, so the last one arrives. While a task or a sequence is closed, an
error passes every `catch` around the place where its body waits, and the
last one arrives at whoever closes it.

A handler sees this:

| What releases | What is there |
| --- | --- |
| `place = value`, `list[i] = value`, `map.set(key, value)` | the new value |
| `list.clear()`, `map.clear()` | nothing |
| `list.resize(count, value)` with a smaller count | `count` elements |
| the end of a scope | none of its owners |

```ts
async function step(): Task<void> { }

async function work(): Task<void> {
    try {
        await step();
    } finally {
        throw new Error("not finished");
    }
}

function replace(tasks: mut<(Task<void> | null)[]>): boolean {
    try {
        tasks[0] = null;
    } catch {
        return tasks[0] === null;   // true
    }
    return false;
}
```

If `tasks[0]` holds a task of `work()` that still waits, `null` takes its
place, closing it fails, and the handler finds `null`.

The operation has the place for itself, so nothing that runs during the
release can reach it. That is why nobody can see whether a target has stored
the new value already. The order of the releases among each other can be
seen, and so can whether the new value was evaluated before them. A target
keeps both.

## Failure and control flow

Use ordinary `throw` with an owned library `Error`, `try`, optional `catch`
and optional `finally` (at least one). The catch binding owns the error.
Language faults such as bounds failure and lock reentry enter the same
error path with a defined category and originating operation. No arbitrary
foreign object or string throw. A provider must define its error translation.

`error.message` is the text of an error, a `string` of its own. Reading it
lends nothing and runs no code of a library. Nobody can change it, and an
error has no other field. `new Error(text)` has the text that it was given.
A language fault has a fixed text, the same on every target:

| Fault | Text |
| --- | --- |
| an index is outside | `The index is out of range` |
| a text range has reversed endpoints, an endpoint outside the text or one inside a scalar | `The index is out of range` |
| `platform:text` constructs text from a number outside the Unicode scalar values | `The value is not a Unicode scalar` |
| `m[k]` finds no entry | `The key is not in the map` |
| division by zero, or its remainder | `Division by zero` |
| a float that does not fit the destination integer type, including NaN | `The value does not fit the type` |
| a shift by the width of the type or more | `The shift count is out of range` |
| an explicit checked operation or conversion between integer types whose result does not fit | `The result does not fit the type` |
| a lock that its owner takes again | `The lock is already held` |

The text stays the same through `catch`, a new `throw`, `finally` and an
evaluation in the compiler. An `Error` itself cannot be a constant.

By default a generated program reports a language failure without adding
a source path, line, column or site number. This leaves the supplied message,
the check, the catchable error and the order of cleanup unchanged. A compiler
diagnostic still identifies the source of the problem, including a failure
during evaluation in the compiler.

Process termination, host resource exhaustion and corrupted foreign state
are outside the ordinary language exits. Growing a built-in collection beyond the
maximum `uint32` count exhausts storage and terminates the program on every target.
The count never wraps or truncates. No catchable error or additional cleanup path arises.
The library type `AllocatedList` reports an ordinary error when it detects a full list before attempting growth.

1. On exit, evaluate the result/error first. It is pending, not yet received
   by the caller. Preserve its obligations. Leave each exited scope inside
   out. A loop transfer cleans only scopes it leaves.
2. A handler catches only failures from its protected body. Before entering
   it, unwind that body's local owners. Run the corresponding finally after
   the body or handler leaves, irrespective of reason. A failure from a
   handler cannot be caught by the same handler.
3. A `return`, `break` or `continue` must not leave a `finally` block.
   Report FINALLY01 at the statement even in unreachable code. Check
   each function separately. A loop target must lie inside every
   enclosing `finally` in that function, including for a named jump.
   A nested function can return to its own caller. A transfer from
   `try` or `catch` still runs the corresponding `finally`.
   A `yield` or `yield*` in the block is also forbidden (FINALLY02), including
   in a sequence or async sequence whose protected body never suspends.
   Check every such statement even in unreachable code, stopping at
   nested function boundaries. Cleanup may still `await` subject to
   the close rules below.
   Normal completion resumes the pending transfer. An escaping error
   supersedes it, releasing an abandoned pending owner. Reject
   any path abandoning a must-complete value. A pending returned loan is
   live through finally, including when the finalizer exits abruptly.
   Protect the loan and its backing through each intermediate alias.
   No write, release or move may invalidate it.
4. A release fails only as [A release that fails](#a-release-that-fails)
   says. Explicit finally code is ordinary checked code, not a destructor
   exemption. Distinct pending continuations
   cannot be joined just because they enter the same finally body.

If a later argument fails, already acquired owners are held by the call
preparation, not by a callee that never started. Clean them in reverse
order; earlier source moves stay consumed. A pending explicit-completion
argument cannot be silently dropped here. At the actual handoff the callee
owns all `owned` arguments on **both** return and failure. Caller storage
modified via `mut` stays modified, valid and initialized. No implicit rollback.

## Construction and holes

Track initialized fields, not an ordinal or a null sentinel. A field becomes
initialized only after evaluation and installation succeed. Before the last
required field is installed, allow only direct initialization and operations
on already initialized parts. No use, capture, publication or cleanup hook
of incomplete `this`. On failure, release **only** installed fields in
reverse order of arrival, using the field rule for replacement. Construction with no fields starts
complete. From the instant the last field is installed the normal whole-value
release rule applies, even if a later validation fails. A successful exit
requires a complete receiver. Code relying on additional invariants in a
hook must establish them before that last installation or encode them as
initialized state. Moving `this` out of a constructor is invalid.

| Event in a constructor assigning `b` then `a` | Expected events |
| --- | --- |
| Failure evaluating `b` | No field release |
| Failure evaluating `a` after installing `b` | Release `b` once |
| Failure after both fields, declared `a` then `b` | Whole hook, then `b`, then `a` |
| Success followed by ownership transfer | None at transfer; the recipient owes whole release |

A partial move is different from construction. Permit moving a direct,
non-readonly field of a **mutable owned** aggregate. Its independent
siblings remain available. Restore every missing field before whole use,
whole transfer or destruction on every path, including error paths. Do not
extract through borrowed access, an arbitrary index, union arm alias or
getter. When a replacement can fail, prepare it before opening the hole,
or restore on every exceptional edge. No dummy values, synthetic absence
tags, or reordering of authored effects.

```ts
function replace(packet: owned<Packet>): Packet {
    const replacement = loadBody();
    const previous = move(packet.body);
    packet.body = move(replacement);
    archive(move(previous));
    return move(packet);
}
```

If `loadBody` were after extraction, an error could reach cleanup of an
incomplete `packet`. If `packet` were a mutable input instead of an owner,
taking its contents would violate the caller's continuous ownership.

## When no default outcome exists

```ts
class Transaction {
    id: int32;
    constructor(id: int32) { this.id = id; }

    @finish
    commit(this: owned<Transaction>): void { commitId(this.id); }

    @finish
    rollback(this: owned<Transaction>): void { rollbackId(this.id); }
}

function save(tx: owned<Transaction>, accept: boolean): void {
    if (accept) move(tx).commit();
    else move(tx).rollback();
}
```

One or more `@finish` methods declare mandatory completion. No simultaneous
`@drop` or derived copying. Each endpoint consumes the whole receiver,
has no additional parameters, returns `void` and cannot suspend. The
receiver is spent at entry, even if the endpoint later raises. The body
owns the terminal disposition of its fields; it cannot revive, return or
recursively complete that receiver. It must discharge every explicitly
owned sub-obligation before any possible failure. Remaining automatic
fields receive ordinary structural cleanup. No implicit retry.

A normal owning method is **not** a completion endpoint. It must transfer
responsibility or call a real endpoint. Required completion is checked on
every reachable outgoing path, including skipped operations, abandonment
of a prepared argument, overwrite, failed construction and suspension
abandonment. A constructor of a mandatory type may fail before ownership
forms only with every installed obligation accounted for; it cannot expose
a failure edge after it has formed a whole mandatory owner without a valid
terminal disposition.

The obligation propagates through generic storage and closed alternatives.
A containing owner must transfer it, or provide a complete terminal path.
Well-formed type application and permission to construct a particular value
are distinct. `Box<Transaction>` can be named; if its only ways out leave
the transaction trapped, it cannot be constructed. A callable returning
that box is not evidence of terminal disposal. The checked owner path is
consumed when the selected payload
is transferred out, including when another arm has no payload.
Inside a terminal method, consuming mandatory fields is terminal teardown,
not an ordinary partial move followed by whole destruction. A spent field
is unavailable and cannot be spent again. No automatic shared, heap,
closure or task retention without an actual end-of-life policy. Disallow
construction of a closed container that could never discharge a mandatory
payload (e.g. an opaque array without a consuming traversal). A generic
template may forward or release an unconstrained owned T. Check the duty
of the actual type at each application. For example,
`discard<T>(item: owned<T>)` with an empty body is valid by itself, and a
call with a T that must be finished is refused (`FINISH02`). Never assume
that an unknown T is automatically disposable. Formation of a container whose
shape is parametrically valid may impose this finite storage obligation
on its concrete construction; this is not permission to defer a missing
generic operation or undeclared method requirement.
The rule for a union is in [the next section](#a-union-with-a-mandatory-member).
An unrelated open parameter cannot defer rejection of a known trapped
obligation. A fixed array with a still-symbolic extent may be empty, so
its element duty depends on the eventual extent.

### A union with a mandatory member

This section is the only definition of the duty of a union. Let `Tx` have a
`@finish` method, and `K` a `@drop` method.

An owner has to be finished as long as a member that has to be finished can
be in it. A member that cleans itself up is released as always, and an absent
value needs nothing. **The duty follows what is known about the value at that
point, and that is the knowledge that its type has there.** Wherever narrowing
leaves only members without a duty, there is no duty.

```ts
function f(w: owned<Tx | K | null>, b: boolean): void {
    if (w === null && b) return;      // w is null here: nothing is owed
    if (is<K>(w)) return;             // w is a K here: it is released
    if (w !== null) move(w).end();    // w is a Tx here: it is finished
}                                     // nothing is owed on any path
```

- The knowledge is that of narrowing: tests, also combined with `&&`, `||`,
  `!`, `? :` and `??`, and what was stored last. After `if (w === null && b)
  return;` nothing is known about `w`, so it is still owed.
- A `boolean` with a name says nothing about another value, neither for the
  type nor for the duty: `const q = w === null; if (q) return;` is refused.
- Where paths join, a member is owed if it can be there on one of them.
  Finishing the value on the present path of an optional owner discharges it,
  and the absent path contributes no duty. The name can still be unreadable
  after the join, because one path moved it.
- A write asks the same question about the value that it replaces. After
  `if (this.tx === null)` the statement `this.tx = new Tx();` replaces
  nothing. This holds for a local, for a field, for an element and for what a
  `mut` input refers to, wherever the place can be narrowed.
- A call or a write that can store another value ends the knowledge, for the
  type and for the duty.
- A constructor can replace an empty member. It must account for the new
  payload if construction fails.

## Shared ownership and mutation

Use [Rc or Arc](../handbook/concurrency/shared.md).
A clone produces another owner of the same allocation. A move transfers
an existing claim. `downgrade` supplies a weak observer. Strong cycles
need deliberate weak links. `.value` grants read access rooted in a live
owner. Interior mutation requires its own access proof.

```ts
function withdraw(account: mut<Account>, amount: int64): boolean {
    if (amount <= 0 || account.balance < amount) return false;
    account.balance -= amount;
    return true;
}

function pay(account: Mutex<Account>, amount: int64): boolean {
    let guard = account.lock();
    return withdraw(guard.value, amount);
}
```

The library returns an ordinary `MutexGuard`. Its hook releases the
lock on every exit after successful entry. Moving the guard transfers
that obligation. The guard retains the lock, and a protected loan is
rooted in the guard. A wait needs its exclusive reborrow. The guard
implements `ThreadBound` and [`MustNotSuspend`](#transfer-sharing-and-suspension).
The library detects same-thread reentry even through another handle before
blocking. There is no static second-acquisition diagnostic and no general
guarantee against deadlock involving several locks.

## Transfer, sharing and suspension

`Send` means exclusive ownership can safely change thread, including
destruction on the recipient. `Sync` means concurrent shared access is
safe. Derive them separately. A [class claim](LANGUAGE.md#thread-capabilities-on-a-class)
requests the same check at the class. With `Unsafe` the author takes
responsibility for that capability of the whole class. For derivation
check fields, capture modes, cleanup, accessed native state and component
operations, not just scalar layout. If one callback owns another, each
known callback must meet the transfer requirements through its own captures
and operations. Unknown native guarantees do not establish a derived capability.

| Type | Transfer | Concurrent read access |
| --- | --- | --- |
| Pure immutable scalar | Yes | Yes |
| Ordinary owner | All stored components transferable; no thread-affine operation or cleanup | Shared operations safe, read-accessible state shareable |
| `Arc<T>` or its `Weak<T>` crossing threads | Both properties for T, thread-safe ownership operations | Same: another thread can become the last owner |
| `Mutex<T>` | T transferable and the primitive supports transfer | T transferable, exclusion and owner checks hold; T need not independently allow concurrent reads |
| Qualified interface or function | Only with the checked `Send` qualifier | Only with the checked `Sync` qualifier |
| Class marked `ThreadBound` | No | No |
| Scoped guard | No | No |
| `Task<T>`, `Sequence<T>`, `AsyncSequence<T>` | No: they stay on the thread that started them | No |
| Borrow/view | No detached escape. For a scoped transfer of read access require shareable referent, for exclusive access transferable referent, and a join within the loan. | Shared use requires a valid, shareable referent and a live grant. No duplicate exclusive access. |

A primitive whose placement cannot move (for example an initialized native
lock) cannot be relocated just because T is transferable. Keep stable native
storage or reject that representation. No implicit spawn syntax, scheduler,
thread service or device memory model follows from these capabilities.

A function, method or arrow with `async` returns library `Task<T>`. A function or
method with `*` produces `Sequence<T>`, and one with both `AsyncSequence<T>`. An arrow
cannot be a generator, and a constructor, a `@drop` and a `@finish` method cannot be
asynchronous. Only ordinary owned results/items; no yielded loans.

What an arrow has captured belongs to the arrow and not to the task. A capture and a
borrowed receiver or input can be used up to the first suspension (`SUSPEND03`). Each call
of the arrow leaves its captures whole, so several of its tasks can run at the same time.

An `AsyncSequence` is asked for one item at a time and prepares none early. While it
waits it holds a task, and after a `yield` it holds an item until somebody takes it.
Closing ends the waiting, or releases the item, and then runs the cleanup of the body. A result
that arrives later is ignored. Nobody could finish an item that is left behind, so an item
that has to be finished is refused (`FINISH02`).

When a task or an async sequence releases an `AsyncSequence`, it may wait
for the release, even if it never asked for an item. This is a possible
suspension at that end in the release order on a target whose protocol
can wait. A protocol that ends immediately adds no suspension. A synchronous
body and code running because the body is being closed never wait for a
release.

On JavaScript, call `return` once if present. Never open an unread iterator
to do so. If the method is absent there is no wait. Where waiting is
allowed, wait for the call to finish before the next release. A throw or
an awaited rejection is an ordinary release failure. The last failure wins,
also when the body of a `for await` loop failed and closing its iterator
fails too. Where waiting is forbidden, a synchronous throw still fails
the release. Leave a later rejection unhandled so the host can report it.
This rule does not change how a task observes a late result.

Await a task for its completion result or error; yield transfers an item
and resumes at the following continuation. Starting an async body executes
to its first suspension or terminal exit; a generator body begins at first
advance. Check deferred bodies even if not advanced. Distinguish entry
preparation failure from failure delivered through a task or a later advance.
A deferred invocation cannot borrow a caller stack frame up to first entry:
the inputs and the receiver of a generator must be owned and independently storable. A task may use
synchronous borrowed inputs only in its nonsuspending prefix. An input that is
[copied](OWNERSHIP.md#inputs-that-are-copied) belongs to the task.

```ts
async function addReading(pixel: Pixel, reading: owned<Task<int32>>): Task<int32> {
    const red = pixel.red;
    const measured = await move(reading);
    return red + measured;
}

function* only(value: owned<int32>): Sequence<int32> {
    yield move(value);
}
```

`Task` and `Sequence` are types of the language, not aliases for arbitrary
promise-shaped objects. Await consumes the selected task owner
once. The first function reads `pixel` synchronously and keeps only a
scalar copy. Moving that field read after the await is invalid. A generator
advance delivers either an owned item, completion or an error; completion
is distinct from an item whose value is absence. There is no implicit
input to a suspended yield. Only a live, exclusively held sequence can
advance. Reentrant advance is forbidden. Terminal close releases outstanding
state once, including an awaited operation's own close duty. A provider
must specify how it synchronizes close with completion and which side
owns any result that was prepared but not delivered.

At every possible suspension, including an await that may complete immediately:

1. Determine continuation and cleanup liveness. Reject live synchronous guards and unprotected loans, including those in captures and views. A dead trivial view needs no frame slot. A guard remains live until released. Apply the [four conditions for loans across suspension](OWNERSHIP.md#loans-across-suspension) to every incoming grant. Keep the backing and required rights through every resume and close, including cleanup-only uses.
   A completed left operand can still be needed by a binary operation
   whose right operand suspends. A scalar observation is a value. An
   identity comparison needs the observed object to remain live.
   A return value or error pending through a suspending finally must
   also survive the suspension, even after its original owner moved.
2. A task, a sequence and an async sequence stay on the thread that started
   them, so owned state that crosses need not be transferable. Completion and
   closing run on that thread. An owned input whose hidden loans are needed
   later is kept, and the caller must not pass a loan of its own in it. Never
   silently copy a borrowed input to save it in a frame.
3. When the target performs a close, it unwinds the live owned state through the actual
   finally and release paths once. No forgotten explicit obligation, including
   before first advance. Close bypasses handlers enclosing the suspension. A handler inside cleanup can handle its own error. An escaping error continues close. Local loop control cannot interrupt close. Nothing that runs because of a close may wait again. Reject a reachable wait on that path (CLOSE01). The lexical rule for `yield` applies even before reachability is known. Reject a suspension without a valid close path. Task and sequence protocols implement delivery, scheduling and platform integration.

This defines safety at suspension, not a mandate for the frontend to
synthesize machines. The provider must specify start, completion and the consequences of ending
ownership. [Asynchronous iteration](../handbook/concurrency/async-sequences.md) covers
the native iterator protocol and the limitations of close before first use.
