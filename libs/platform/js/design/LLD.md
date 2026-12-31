# JavaScript platform operations

## Text units

In `src/text.ts`, pair each native text declaration with a private
ordinary function for mandatory evaluation. Count UTF-16 code units.
Walk scalars in the private functions. At runtime check the endpoints
without scanning the prefix. Follow the [text boundary contract](../../../../docs/language/BOUNDARIES.md#text-operations-during-evaluation)
for valid ranges, absence and both fault texts.

Check the endpoints for low surrogates before `slice`. Check the
scalar before `String.fromCodePoint`. Throw an Error with the specified text.

## Hash state

The common engine owns the streaming digest state. A Node Hash cannot
fulfil the common thread contract. This package exports no state,
constructor or copy operation. Ship the declarations in node-types
for the comparison and complete messages with the source.
Test the platform comparison in `test/hash.ts` and the state in
`test/contracts/common/hash.ts` of the libraries checkout.

## GPU discovery

Follow libs/common/design/LLD-language-inputs.md §Target dependencies of shared imports.
Report zero devices. Every other GPU operation throws before inspecting
a handle, writing storage or entering a callback. Keep scalar math available.

## Equal-length byte comparison

Common checks the public length condition. For equal lengths,
`platform:hash.equal(a, b)` passes the two selected ranges through
the ordinary reader to Node's timingSafeEqual. The copies contain
exactly the bytes of the two slices. Preserve the host comparison
and propagate errors. Do not examine a prefix or compare bytes
again in Tsonic. Verify empty and guarded ranges and changes at
both ends. Inspect the emitted call. No random source belongs here.

## Complete messages

Follow libs/common/design/LLD-crypto.md §9. The three js target files validate
the name or limits before calling platform:hash. Keep the public Mac
export bound to the common keyed class. In digest and mac use
createHash and createHmac respectively. Update with the selected slice
and finish within one call. No handle crosses an executor boundary.

Use hkdfSync and pbkdf2Sync for positive output lengths. Convert the
ArrayBuffer from hkdfSync to a Buffer view through Buffer.from.
Describe the buffer as an opaque result in node-types/crypto.d.ts
and name that same type in node-types/buffer.d.ts. PBKDF2 already
returns bytes. Node receives exact integer counts. Zero length returns
a fresh empty list without invoking either host function. Preserve
the comparison operation separately. Measure SHA-256 over the same
64,000,000 input bytes with common Engine and selected digest. Include
the slice conversion and compare the outputs outside the measured calls.

## Thread operations

The attributed declarations in `src/threads.ts` provide the dedicated handle, start and
join declared in the [shared contract](../../../common/design/LLD-tasks.md#writer-contract).
Applications use [`common:threads`](../../../common/README.md#running-work-on-another-thread). JavaScript accepts the declarations. The writer refuses a reachable spawn, join or pooled handoff at selection. No job runs, so no job can fail without a receiver. On the native targets such a failure ends the process.

## Scoped work, conditions and storage

Use the bounded inputs in the external contract. The writer refuses a
reachable start, submit, scope, spawn or join. The provider supplies
no parallel operations. On the single executing thread, Lock.enter
throws on reentry before changing the lock. The handwritten operation is

~~~js
if (held) throw new Error("The lock is already held");
held = true;
try { use(value); } finally { held = false; }
~~~

The private native lock stores this bit. Each successful entry lends
the lock to one noncopyable language Grant. Only its compiler-invoked
drop hook releases the loan. A rejected entry creates no Grant. The
condition sees the lock through the exclusive Grant loan. It remembers
only the lock's identity token so it cannot retain or release a lock.
A wait with
another lock returns false. No other execution could notify a
blocked waiter, so report this at wait with the grant still held.
Notifications have no current waiter and save no signal.

Follow [the common slot and channel contract](../../../common/design/LLD-channels.md).
Use one map of uint32 keys per scope. The selectors choose reserveProcess,
reserveThread and reserveExecutor. The last takes the caller executor
after the selector and key. Executor.enter passes that executor to the
owned body. The common driver drains work. Release each owned callback
in a finally block. No global current executor or second event loop is
needed. Process entries live until exit. Process storage requires one
isolate for the program. Never substitute isolate state for shared state
between workers.

A launch starts work synchronously on the selected executor. Its close
requests retirement. Keep the slots through the last turn. Each executor
owns a monotonically increasing ticket space, pending roots and waits.
Use Node microtasks for the initial poll, wake and subscribed delivery.
Coalesce wakes and defer stop during a poll. Track a foreign producer only
until the next poll. A wake port gives access to notification alone.
Retire a ticket before its end or detach. Registration failure retires
without detach. Keep the first signal and release every accepted callback
once. Main and an independent frame hold a live claim. A background frame
alone has none. Recheck live questions on idle and close unreferenced waits.
Observe a failing main after retirement. Timers use Node's one-shot timers
with the declared reference. Test stale and repeated notifications,
reentrant stop, synchronous delivery, failed admission and slot retirement.

Derive the key in the reserve overload from the closed allocation type.
Only the private binding takes a numeric key. Claim a vacant key before
running its factory. Reject recursive entry and publication without a claim.
Release of the unpublished reservation removes its claim for retry.
Publication keeps the allocation identity. Link thread and executor
entries in publication order, including nested initializers. On close
or endthread, close admission first and remove each entry before
calling its end in reverse publication order. Run all ends and propagate
the last escaping failure. Closing one executor leaves thread slots live.
An executor passes itself to each of its jobs. The end of a thread passes
nothing, because a checked job of a thread never reads that input.

## Machine boundary

Keep each native implementation in src/native, with a named relative
import and explicit binding in its ets header. Use the provider's real
export spelling. The package checks resolve those imports from source
and reject a native file outside that directory or without a header.
Keep the signed path, line count, digest and review decision for every
approved file. A move preserves the signed bytes. A new file remains
unapproved until both reviewers have read and recorded it.

The target binds the headers in this package to the same-named JavaScript
files. An allocation keeps a header and a payload. Aliases retain the
same identity. Take clears the payload once. Release then returns the
header once. Follow the [common ownership contract](../../../common/design/LLD.md#public-value-ownership-and-service-libraries).
Neither operation invokes user code. KeyIndex stores only
the association between the checked key and the numeric slot. The
common ordered table owns iteration and cleanup. The exclusive owner
can move because its private Map stores only scalar keys and numeric
rows. Shared calls read only size or perform a lookup. They cannot
invoke user code or expose the Map, an iterator or a stored reference.
Insertion, removal and clear require the exclusive receiver. These
properties justify Send and Sync for the index.

A sequentially consistent operation on a shared word supplies each requested fence.

The text boundary uses UTF-16 offsets. Interior surrogates have no scalar.
Slicing receives checked half-open ranges. A dynamic pattern owns two
engines, without indices for boolean tests and with indices for spans.
Use a FIFO of at most 256 spelling and flag pairs on the literal path.
The checked flags i, m and s leave the boolean test without a cursor.
A search sets lastIndex to the requested boundary and clears it in
finally after a hit, a miss or a failure. Return a fresh flat snapshot.
Keep both engines private. Each operation runs synchronously on one
isolate without invoking a callback. No operation transfers an engine
between isolates. These guarantees allow the owner to move and shared
readers to take turns on that isolate (Send and Sync). Test a fresh
search after each of the three exits.

Read fault facts at delivery from an existing detail or the error's
own code snapshot. An absent or null code without a native cause or
host kind means a local error. A host error without a code still has
detail. Read a retained cause only when no snapshot was taken. Never
invoke an accessor or proxy to classify it. Preserve zero and the empty
string. Classify the raw code using the numeric table
in libs/common/design/LLD-text-and-graphs.md. A message is never a classifier.
Keep the single delivery flag on the original report. Host handles
retain their underlying identity on explicit clone.

### Host turns

Use a notification handle for the caller executor. Its only public
operation queues a turn on Node. Clear its callback at retirement.
There is one common drive callback per executor. Call it on the owner
with the idle flag and its executor. A false result ends the watch.
Use a single one-shot Node timer for a positive timeout. Otherwise
a beforeExit listener lets the drive retire remaining work. Set exit
status 13 when the drive reports an unfinished main. Do not manufacture
a live handle for an indefinite wait. Keep no ticket, subscription or task state in the host.
Use the monotonic clock in nanoseconds for deadlines.
