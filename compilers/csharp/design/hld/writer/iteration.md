# Iteration and suspension

[Writer entry points](../LLD.md#entry-points)

## Cursor traversal

`Traversal.source.save` is the owned cursor, distinct from the collection.
The selected `Cursor.advance` uses it as the receiver on every request.
Read the optional result once. On absence emit `exhausted` then leave
the loop. Otherwise bind the selected arm with `deliver.access`, apply
`deliver.point` and enter the body. A continue starts at the next
request. Enclose the loop in a finalizer only for an explicit closing
use. A producer's `MoveNext` and `Current` belong to the producer protocol.

## Requests on a selected producer

`Store.previous` is the one saved read of a compound store before
the right operand. Declare its `saved` binding from the selected
place at `old`, enter its projected completion and let the operator call
read that binding. The conditional old-value test is independent.

A synchronous producer eligible for `foreach` supplies the pattern
`Cursor<T>.GetEnumerator() -> Enumerator`. The struct takes the cursor,
`MoveNext() -> bool` calls `MoveNext(out T)`, `Current -> T` delivers
the element, and `Dispose()` ends the registration. Use direct out
delivery for explicit loops. The imported reader and published
enumerator keep their own boundaries.

`AsyncReader` prints the evaluated source's `ReadAsync(flow)`. Use the
same owner as an ordinary wait. Its struct result is the pattern reader
for `await foreach`, or a named reader for explicit requests. On an
explicit iteration place `MoveNextAsync` at the test inside the loop
and end the cursor by its own name from finally. The reader shares the
registration of the cursor and does not take it, so the first of both
to end it closes the producer. The named cursor protocol remains
a separate source call. A completed asynchronous dispose has no extra
turn. Its only operation is to end the cursor.

The runtime signatures in `async/Sequence.cs` are

```cs
Cursor<T>.Enumerator GetEnumerator()
Cursor<T>.AsyncReader ReadAsync(Flow owner)
AsyncReader GetAsyncEnumerator()
Request MoveNextAsync()
T Current { get; }
ValueTask DisposeAsync()
Request GetAwaiter()
bool IsCompleted { get; }
bool GetResult()
void OnCompleted(Action continuation)
void UnsafeOnCompleted(Action continuation)
```

`Request` is a struct awaiter. It contains an immediate answer or
the one pending `Advance<T>` gate and a reference to the cursor's
existing registration. Store the current element there until delivery,
then clear it. For a native async iterator use `Step` once. It reads
a ready result directly. For any other source issue one request,
then read immediately if the worker is absent or available. A ready
answer creates no gate. Only a pending move passes to `Advance`.
The gate owns the cursor until delivery or cancellation and registers
the continuation with the parent flow. Its delivered turn restores
the same registration. Closure while outstanding clears the registration
and closes the child first. Exhaustion and request failure consume the
handle. Dispose after either is a no-op. Do not retain the old
`Next(Flow, out Turn<T>)` entry. The synchronous `Next()` still serves
the published reader. No interface conversion of these structs is
required.

## Ordered activation, offers and close

For a region whose ordered ends all have an unconditional
`activeFrom` at `Enter` or after a statement, open each certified
interval there. Group adjacent ends with the same activation. Close
those blocks from inner to outer. Each finally emits only the range
it protects in the supplied order. A move that can skip the action
requires the individual entry, as do missing or conditional intervals.
No ordering of point positions is involved.

The ordinary runtime closes a started iterator with the CLR `Dispose`
or `DisposeAsync` operation. The synchronous path calls `Dispose`. The
asynchronous path calls `DisposeAsync` and reads its completed result
once. Suspension at that disposal is an invariant error. The existing
close paths set `Interrupted`, preserve unopened behavior, settle any
outstanding move first and then dispose. Registration is detached
before close, so a second close does nothing. Every source finalizer is
a native CLR `try/finally` and runs during that disposal. Exercise both
iterator kinds before the first item, at a plain offer and at a
protected offer. Check that closing twice has no additional effect, a
throwing finalizer reaches the closer and no next request runs. A
protected offer runs the intervening native finalizers in order. Check
that close runs any remaining outer cleanup exactly once and never
produces another item.

For a producer with unopened work use the supplied close block before
any body work and outside protection of the started body. Synchronous
`Iterator.Close` enters `Produce` with `Interrupted` set. Run the
initial ends once and exit with `yield break`. `AsyncIterator.Discard`
checks for an absent iterator before any move. In that existing branch
call `protected virtual void CloseUnopened()`. The default is empty.
Only an activation with initial work overrides it. Render that block
directly against its parameters without a yield, move or user body.
Report any `Fault` to the closer through `Discard`. Reserve `Produce`,
`CloseUnopened` and `Interrupted` with the ordinary name allocator
before assigning iterator fields. A started CLR iterator disposes inside
the active native finalizers. In particular an inner source finally
precedes the local end and then the end of the owned input. Preserve an
unstarted plain iterator's lazy entry without a wrapper when it has no
such work.

## Starting an asynchronous iterator

Both iterator forms create a cursor with `Start()`. The async
variant overrides `Produce` and starts on the first request.
`Execute` belongs to a task. Calling it at iterator creation
would start the body before an element is requested.

## Native iteration, identity and union expressions

The `Scalars` protocol takes one evaluated text, a zero unit
offset and `TryNextScalar(ref offset, out var c)`. The text
operation advances by the width of one scalar. A suspended loop
retains the text and offset. A producer return after its selected
cleanup is `yield break`. Parenthesize an awaited result when it
is the receiver of `ReadAsync` or `Background`.

Use the existing `Binary.pointerIdentity` to choose `Owner.Same`
and its negation. Only ordinary value comparisons use C# equality.

The native type used for a union conversion can occur only in
an expression. Record each such type when constructing the
expression. Submit these requests through `Layout.select` at
`Frame.finish` with all the ordinary binding requests. Layout
already deduplicates them. Never walk the output again. A
conversion from `UnionLoan` reads the selected source payload
before inspecting native fields. The absence arm has a tag and
no payload. Preserve any evaluation of the original expression
and produce the empty representation without accessing `a0`.

## Offers in protected code

Read `Protected.offers` for the protected body and handler. Every
source finalizer is a native CLR `try/finally` and contains no yield.
Errors in a finalizer replace pending transfers and await remains
ordinary CLR suspension under CLOSE01. A body with no live handler can
yield inside native `try/finally`. A yielding handler uses a saved
`Fault` and executes after the catch. A native finally still encloses
the handler and the body.

Only a yielding body under a live catch needs a local iterator. It
costs one extra iterator object plus any captured local storage.
Protect each `MoveNext` or awaited `MoveNextAsync`, then yield
`Current` outside the catch. Dispose the reader outside the catch
before entering the source handler. A failure on advancement reaches
the handler. A failure from the caller closing the sequence propagates
to that caller.

The local iterator's selector starts at zero for early sequence end.
Fallthrough assigns one. An explicit exit to an enclosing loop sets
its own code from two upward and ends that reader. After disposal, a
caught fault takes priority. Otherwise resume the chosen exit in the
outer scope. Use the current loop depth at the transfer, without
inspecting already generated statements or rediscovering offers.
