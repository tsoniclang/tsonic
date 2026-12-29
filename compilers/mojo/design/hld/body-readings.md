# Mojo output from a selected body

These fragments specify the writer's output for the [shared examples](../../../shared/design/hld/body-readings.md). Names such as `File`, `guard` and `end_tickets` stand for the actual closed Mojo types, names and consuming methods. The examples omit module imports. A body fragment includes its enclosing function's raising convention in the description. A function-specific helper is charged to that function even if placed in a separate file. No example is a special case in the writer.

## 1. Positive elements

```mojo
def sum(xs: List[Int32]) -> Int32:
    var total = Int32(0)
    for x in xs:
        if x > 0:
            total += x
    return total
```

Use the selected element protocol without an index. Delivery lends a read of an Int32. Both scalar uses copy. The collection stays unchanged and the item needs neither an address nor escape, so the native loop value suffices. Preserve the original backing for a returned loan of the same integer. Do not sum in machine Int. The closed signed addition wraps at 32 bits.

## 2. Two arguments

```ts
function run(a: int32, b: int32): int32 {
    return save(load(a), parse(b));
}
```

The source returns `save(load(a), parse(b))` in a function that raises Failure. Bind first at the supplied observation, then put only the second evaluation in the handler.

```mojo
def run(a: Int32, b: Int32) raises Failure -> Int32:
    var first = load(a)
    var second: Int32
    try:
        second = parse(b)
    except error:
        first^.release()
        raise error^
    return save(first^, second)
```

Failure of load propagates before acquisition. A failed release replaces the parsing error. Both inputs belong to save from handoff onward. No handler here ends either one after a failed save.

## 3. Three uses of a file

```ts
function work(path: string): void {
    let file = open(path);
    read(file);
    check(file);
    write(file);
}
```

```mojo
def work(path: String) raises Failure:
    var file = open(path)
    var pending: Optional[Failure] = None
    try:
        read(file)
        check(file)
        write(file)
    except error:
        pending = error^
    file^.release()
    if pending:
        raise pending.take()
```

Open raises before the live interval. The first two calls take read arguments and the third takes a mut argument. All four departures reach the same ordered suffix at index zero. Emit the consuming release once. Its failure propagates before the saved error. Adding another fallible read here adds only that read.

## 4. The lock in retire

The [original function](../../../../libs/common/src/executor/broker.ts#L292) owns pending and notifications outside this fragment. Both collections have explicit ends. Here `replace` is a whole-value exchange with no intervening end. `end_tickets` consumes the list, running the checked ends in descending order. Both old ends can raise Failure. The local replacement entries each have a single installation on either result of the old end. A native finally can express that one action. Its body never contains the rest of a cleanup plan.

```mojo
def retire(broker: Broker, var error: Optional[Failure], ending: Bool,
           loop: Executor) raises Failure:
    var pending = List[Ticket]()
    var failure: Optional[Failure] = None
    try:
        var notifications = Notifications()
        try:
            var keepPair = False
            var guard = broker.book.lock()
            try:
                keepPair = guard.value.armed and Bool(error)
                if ending:
                    guard.value.ended = True
                guard.value.armed = keepPair
                var batch = replace(guard.value.tickets, List[Ticket]())
                try:
                    end_tickets(pending^)
                finally:
                    pending = batch^
                var empty = Notifications()
                var callbacks = replace(guard.value.notifications, empty^)
                try:
                    notifications^.release()
                finally:
                    notifications = callbacks^
                guard.value.budget = 0
            finally:
                guard^.release()
            if ending:
                var signal = broker.posts.retire(True)
                if signal and signal.value():
                    ring(broker.driver)
            try:
                broker.retire(keepPair)
            except secondary:
                if not error:
                    failure = secondary^
            var message = String("Executor ended") if not error else error.value().text.copy()
            var cursor = notifications.iterate()
            var entry = cursor.next()
            while entry:
                entry.value().value(Failure(message.copy(), s320), loop)
                entry = cursor.next()
            if len(pending) > 0:
                if not error:
                    at(pending, 0, s324).resume(Failure(message.copy(), e324), loop)
                else:
                    at(pending, 0, s326).resume(error.take(), loop)
                var i = UInt32(1)
                while i < UInt32(len(pending)):
                    at(pending, i, s329).resume(Failure(message.copy(), e329), loop)
                    i += 1
        except body_error:
            failure = body_error^
        notifications^.release()
    except later:
        failure = later^
    end_tickets(pending^)
    if failure:
        raise failure.take()
```

The outer failure variable lets both fallible collection ends run once and gives the last failure priority without duplicating a cleanup tail inside nested finally blocks. The selected cursor here has no observable end. The at calls check each ticket before the corresponding error transfer. The site constants distinguish checks and error construction. The first ticket alone may receive the original error. The callback block runs once after broker.retire even on its failed path. Failure there replaces any saved secondary error.

The enclosing region handles lock failure and every escaping failure here. Its successive ends consume notifications and pending. Save the first failure, overwrite it on either failed end, then propagate the survivor. If allocating empty fails, unlock precedes ending the original notifications and the new pending. If the old notification end fails, install callbacks before unlocking. A failed old pending end skips both the map allocation and the budget store. Unlock is observable and infallible. No condition tests for a guard when lock fails. See [shared size accounting](../../../shared/design/hld/body-examples.md#4-size-tests) for charging the entire 42-line function, including unrelated exits and its later source finalizer.

## 5. A changing capture

The callee `twice` accepts a nonescaping callable by mutable reference. Both invocations and the caller see the same variable. Use a named environment with a constrained origin. No environment allocation or release is required for this loan.

```ts
function advance(n: int32): int32 {
    let value = n;
    const bump = (): void => {
        value += 1;
    };
    twice(bump);
    return value;
}
```

```mojo
@fieldwise_init
struct Bump[o: MutOrigin](Movable):
    var value: Pointer[Int32, Self.o]

    def __call__(mut self):
        self.value[] += 1

def advance(n: Int32) -> Int32:
    var value = n
    var bump = Bump(Pointer(to=value))
    twice(bump)
    return value
```

Use the actual access of the capture. A captured copy takes its own field. A shared binding with a longer lifetime takes the selected stable owner with the same cell reached from the caller. For a general callable slot the closed dispatch adapter wraps this environment.

## 6. Switch with a shared label

```ts
function classify(n: int32): int32 {
    switch (n) {
        case 2:
        case 3:
            return 1;
        default:
            return 0;
    }
}
```

```mojo
def classify(n: Int32) -> Int32:
    if n == 2 or n == 3:
        return 1
    return 0
```

The subject is already a binding. Use the supplied tests of that binding. A key with preparation belongs in the still-unmatched arm and a guard runs only for a match. A false key with a required prefix executes that prefix. Share the body of labels that also select the miss. Never guess a switch from an if chain.

## 7. Destructuring and rest

Here the selected fixed extent proves that the first two positions exist. The pattern consumes the owned fixed array. Its rest owns a fresh list whose elements have the selected scalar representation.

```ts
function score(xs: owned<int32[4]>): int32 {
    const [first, , ...tail] = move(xs);
    return first + sumItems(tail);
}
```

```mojo
def score(var xs: Array[Int32, 4]) -> Int32:
    var first = xs[0]
    var tail = List[Int32](xs[2], xs[3])
    return first + sumItems(tail)
```

A dynamic extent uses the supplied check at its position in the pattern. The skipped Int32 has no observable end. The list is independent of xs and ordinary Mojo destruction ends it after sumItems. For a consumed pattern use the given acquisitions and remaining ends even for omitted fields. Preserve any selected default before the next check.

## 8. Spread

```ts
function surround(xs: int32[]): int32[] {
    return [before(), ...xs, after()];
}
```

```mojo
def surround(xs: List[Int32]) -> List[Int32]:
    var values = List[Int32]()
    values.append(before())
    values.reserve(len(values) + len(xs) + 1)
    values.extend(xs)
    values.append(after())
    return values^
```

The read range contributes copies, with one later element. Evaluate it after before. For a consumed range move each acquired element. For a field group bind its source once even if no field survives, then install in the given order. Failure ends the acquired prefix.

## 9. An await in a loop

```ts
async function collect(count: int32): Task<int32> {
    let sum: int32 = 0;
    let i: int32 = 0;
    while (i < count) {
        sum += await readNext();
        i += 1;
    }
    return sum;
}
```

Use the typed frame and owner driver of [part 5](05-tasks-and-threads.md#15-typed-frames-and-workers). The names `start_task`, `Child`, `attach`, `pending`, `received` and `close` below denote the closed task operations of that ABI. Attach consumes the started task into the frame. Pending links this frame to the outstanding child on its owner. It cannot initiate a second poll from a callback. Close detaches before retiring the child. A ready result in this example requires no turn. The result and error travel through the typed task outcome.

```mojo
@fieldwise_init
struct Collect(Movable):
    var count: Int32
    var sum: Int32
    var i: Int32
    var child: Child[Int32]

    def step(mut self, loop: Executor) raises Failure -> Step:
        while self.child.active() or self.i < self.count:
            if not self.child.active():
                self.child.attach(readNext(loop))
            if self.child.pending(loop):
                return stepwait
            var value = self.child.received(loop)
            self.sum += value
            self.i += 1
        return completed(self.sum)

    def close(deinit self, loop: Executor) raises Failure:
        self.child^.close(loop)

def collect(count: Int32, loop: Executor) -> Task[Int32]:
    var work = Collect(count, 0, 0, Child[Int32]())
    return start_task(work^, loop)
```

Here the only resume point is the held child. The selected continuation must skip a source test or earlier observation. The following rule applies even for an apparently pure comparison. An active child goes directly to delivery, a fresh iteration evaluates the test and acquires the new child. The accumulator is private to the frame and holds the earlier integer for this read. A separate save binding is used when supplied. A failed delivery skips both additions. The calling convention enters step eagerly and uses the package's existing root when awaited directly.

## 10. A synchronous producer

```ts
function* down(n: owned<int32>): Sequence<int32> {
    let i = n;
    while (i > 0) {
        yield i;
        i -= 1;
    }
}
```

```mojo
@fieldwise_init
struct Down(Producer):
    comptime Item = Int32
    var i: Int32
    var offered: Bool

    def next(mut self) raises Failure -> Optional[Int32]:
        if self.offered:
            self.i -= 1
            self.offered = False
        if self.i <= 0:
            return None
        self.offered = True
        return self.i

    def close(deinit self, started: Bool) raises Failure:
        pass

def down(var n: Int32) -> Sequence[Int32]:
    return Sequence[Int32](Down(n, False))
```

The typed sequence adapter invokes next only on request. It holds each delivered value up to acceptance. The flag resumes after the offer on the next request. Both close entries here have empty work, including the unclaimed Int32. A producer with owned inputs instead runs the initial closed exit before its first request and the corresponding paused exit after it. Rejection of an offered owner follows EndOffer before moving on.

## 11. A class with a fallible end

A hook that throws directly is refused by DROP03. This example uses a hook that acquires a started sequence whose required close can fail. As in the shared two-argument fixture, started returns the sequence after its first item. Its finalizer raises on close. An end failure therefore arises through cleanup. The small example assumes no additional field duty.

```ts
class File {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    @drop close(this: mut<File>): void {
        if (this.n === 2) {
            const items = started(pending());
        }
    }
}
```

```mojo
struct File(Movable, not Deinitable):
    var n: Int32

    def __init__(out self, n: Int32):
        self.n = n

    def close(mut self) raises Failure:
        if self.n == 2:
            var items = started(pending())
            items^.release()

    def release(deinit self) raises Failure:
        self.close()
```

A failing hook is never called from a Mojo destructor. If owned fields still need ends, keep the hook's error, consume those fields in their selected order and propagate the last escaping failure. The class charge includes the wrapper. The method and constructor limits also apply individually.

## 12. Store with replacement

```ts
function change(dst: mut<File>, n: int32): void {
    dst = acquire(n);
}
```

Use the retained physical home for this mutable place. `take` vacates it without running a destructor and `fill` consumes the replacement. They denote operations of a typed owner, never an untyped offset.

```mojo
def change(mut dst: Keep[File], n: Int32) raises Failure:
    var fresh = acquire(n)
    try:
        dst.take().release()
    finally:
        dst.fill(fresh^)
```

A failed acquire leaves the previous value untouched. The installation covers both outcomes of the old end. A conditional store evaluates its predicate on the original selected place and executes this whole right side and replacement only on the writing arm.

## 13. Return through a handler and finalizer

```ts
function readOrZero(): int32 {
    try {
        return read();
    } catch (error) {
        return 0;
    } finally {
        note();
    }
}
```

```mojo
def readOrZero() raises Failure -> Int32:
    var result: Int32
    try:
        result = read()
    except error:
        result = 0
    note()
    return result
```

A single pending return suffices because both arms return an integer. The finalizer is outside the handler. Its failure displaces the return. For an owned result use the supplied residual entry to end the displaced payload. A locally caught error in the finalizer leaves the earlier return intact.

## 14. Two awaits with a live file

```ts
async function f(): Task<int32> {
    const file = await open();
    const n = await read(file);
    return n + 1;
}
```

```mojo
@fieldwise_init
struct F(Movable):
    var opening: Child[File]
    var file: Keep[File]
    var reading: Child[Int32]
    def step(mut self, loop: Executor) raises Failure -> Step:
        if self.opening.active():
            if self.opening.pending(loop): return stepwait
            self.file.fill(self.opening.received(loop))
            self.reading.attach(read(self.file.at(), loop))
        if self.reading.pending(loop): return stepwait
        return completed(self.reading.received(loop) + 1)
    def close(deinit self, loop: Executor) raises Failure:
        if self.opening.active(): self.opening^.close(loop)
        try:
            self.reading^.close(loop)
        finally:
            if self.file.there(): self.file.take().release()
def f(loop: Executor) -> Task[Int32]:
    return start_task(F(Child[File](open(loop)), Keep[File](), Child[Int32]()), loop)
```

Use the same driver contract as in reading 9. Its terminal result is provisional. On terminal success, failure or cancellation the driver consumes the activation by calling close exactly once before publishing the outcome. A pending step keeps the activation. This use of close as the common tail requires the selected exits to agree on that suffix. The driver revokes notifications before close. A child's received consumes the outstanding result even on error. Closing an empty child does nothing.

The first wait owns the opening task alone. Failed opening leaves file vacant. Successful opening empties that child and fills file before starting read. The second wait holds the file in stable storage through the child's last read. No return into step can restart open or read. If cancellation interrupts the second wait, finish the child's close before taking the file. The unconditional finalizer is local to closing the reader. A failed file release supersedes a read error, a child close error or the saved integer. No release runs twice. No extra state tag or integer field is needed.

## Line charges

These counts measure the design listings above. No compiler or native run is implied. Count every line inside the Mojo fence, including blank lines, any function-specific wrapper and the final LF. Charge the larger of that count and UTF-8 bytes divided by 100 rounded up. The hard maximum is four times each corresponding source span. Compare before rounding. The first denominator is the seven-line sum in [the shared reading](../../../shared/design/hld/body-page.md#sum-the-positive-elements), the fourth is the 42-line broker function. Other spans are the declarations printed here.

| Reading | Source lines | Mojo lines | Nonblank | Bytes | Charged | Factor |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1. Positive elements | 7 | 6 | 6 | 135 | 6 | 0.86× |
| 2. Two arguments | 3 | 9 | 9 | 230 | 9 | 3.00× |
| 3. Three uses of a file | 6 | 12 | 12 | 283 | 12 | 2.00× |
| 4. The lock in retire | 42 | 60 | 60 | 2354 | 60 | 1.43× |
| 5. A changing capture | 8 | 12 | 10 | 268 | 12 | 1.50× |
| 6. Switch with a shared label | 9 | 4 | 4 | 88 | 4 | 0.44× |
| 7. Destructuring and rest | 4 | 4 | 4 | 142 | 4 | 1.00× |
| 8. Spread | 3 | 7 | 7 | 219 | 7 | 2.33× |
| 9. An await in a loop | 9 | 24 | 21 | 788 | 24 | 2.67× |
| 10. A synchronous producer | 7 | 20 | 17 | 502 | 20 | 2.86× |
| 11. A class with a fallible end | 11 | 13 | 10 | 317 | 13 | 1.18× |
| 12. Store with replacement | 3 | 6 | 6 | 161 | 6 | 2.00× |
| 13. Return through a handler and finalizer | 9 | 8 | 8 | 163 | 8 | 0.89× |
| 14. Two awaits with a live file | 5 | 20 | 20 | 876 | 20 | 4.00× |

The release gate measures each actual closed function again after native layout. Attribute every adapter, frame, closure and helper used solely for that copy to it across files. Reconcile shared runtime and headers separately. Missing or unassigned text fails the gate. A short listing cannot authorize a changed check, timing, duty or error location.
