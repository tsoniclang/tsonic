# JavaScript output from typed bodies

These are hand-written design targets for the [four shared readings](../../../shared/design/hld/body-readings.md) and ten further cases. Each pair contains the full source and proposed JavaScript for the measured definition. Treat each reading as a separate fixture. Short names stand for the selected imports, program functions, type ends and runtime exports. The declarations of those independently selected functions and common runtime files are outside the function spans. There are no omitted local helpers or state machines. An executor appears only at a selected call or definition requiring one.

## Function sizes

Use [the shared size rule](../../../shared/design/hld/body-examples.md#4-size-tests). Each triple is physical lines, nonblank lines and UTF-8 bytes, with LF after each line including the last. Charge the larger of output lines and output bytes divided by 100 rounded up. Divide by physical source lines including the declaration. Each instance has a hard limit of four times the source. Apply that limit before rounding. These counts measure the text below. Actual emitted files must be attributed and measured again under [part 8](08-tests.md#6-cost).

| Reading | Source L / nonblank / B | JavaScript L / nonblank / B | Charged | Factor |
| --- | ---: | ---: | ---: | ---: |
| 1. Sum the positive elements | 7 / 7 / 144 | 7 / 7 / 141 | 7 | 1.00× |
| 2. Hand off two arguments | 3 / 3 / 87 | 11 / 11 / 214 | 11 | 3.67× |
| 3. One file and three calls | 6 / 6 / 122 | 10 / 10 / 176 | 10 | 1.67× |
| 4. Retire the broker | 42 / 42 / 1439 | 70 / 70 / 2711 | 70 | 1.67× |
| 5. Closure changing a variable | 9 / 9 / 174 | 9 / 9 / 169 | 9 | 1.00× |
| 5 · add | 3 / 3 / 73 | 3 / 3 / 75 | 3 | 1.00× |
| 6. Switch | 7 / 7 / 160 | 7 / 7 / 145 | 7 | 1.00× |
| 7. Destructure with rest | 5 / 5 / 140 | 5 / 5 / 102 | 5 | 1.00× |
| 8. Spread | 3 / 3 / 81 | 3 / 3 / 56 | 3 | 1.00× |
| 9. An await inside a loop | 8 / 8 / 221 | 8 / 8 / 209 | 8 | 1.00× |
| 10. Generator | 5 / 5 / 121 | 5 / 5 / 88 | 5 | 1.00× |
| 11. A class with a fallible end | 22 / 22 / 423 | 26 / 26 / 448 | 26 | 1.18× |
| 11 · pending | 7 / 7 / 124 | 7 / 7 / 125 | 7 | 1.00× |
| 11 · File including declarations | 11 / 11 / 214 | 11 / 11 / 194 | 11 | 1.00× |
| 11 · File constructor | 3 / 3 / 54 | 3 / 3 / 47 | 3 | 1.00× |
| 11 · File.close | 5 / 5 / 131 | 6 / 6 / 132 | 6 | 1.20× |
| 11 · visit | 4 / 4 / 85 | 8 / 8 / 129 | 8 | 2.00× |
| 12. Replace a live owner | 5 / 5 / 110 | 14 / 14 / 252 | 14 | 2.80× |
| 13. Return inside try and catch with a finally | 10 / 10 / 181 | 10 / 10 / 167 | 10 | 1.00× |
| 14. Two awaits with a live owner | 5 / 5 / 117 | 9 / 9 / 172 | 9 | 1.80× |

The component rows for readings 5 and 11 show the individual limits. They are already included in the enclosing rows. Do not add them twice.

## 1. Sum the positive elements

The unchanged dense array, absent index, stable scalar read and empty cleanup allow direct iteration. The selected operation wraps at signed 32 bits. This is the source of [the first reading](../../../shared/design/hld/body-page.md#sum-the-positive-elements).

```ts
export function sum(xs: int32[]): int32 {
    let total = 0;
    for (const x of xs) {
        if (x > 0) total += x;
    }
    return total;
}
```

```js
export function sum(xs) {
    let total = 0;
    for (const x of xs) {
        if (x > 0) total = (total + x) | 0;
    }
    return total;
}
```

## 2. Hand off two arguments

Use the returning form in [reading 2](../../../shared/design/hld/body-readings.md#2-two-arguments). The only end in the caller is the first owner's hook. It can replace a parse failure. A failed load has no owner. Both inputs belong to save on entry, including on failure. The Save supplied by the fixture takes a File and an integer. The File is shown in reading 11.

```ts
export function run(a: int32, b: int32): int32 {
    return save(load(a), parse(b));
}
```

```js
export function run(a, b) {
    const first = load(a);
    let second;
    try {
        second = parse(b);
    } catch (error) {
        first.close();
        throw error;
    }
    return save(first, second);
}
```

## 3. One file and three calls

Use the function body as the block in [reading 3](../../../shared/design/hld/body-readings.md#3-one-file-and-three-uses). All four exits after open enter the same Ordered suffix. The mutable use changes the file through the stable object. The binding itself needs no replacement. A failed open precedes the protected interval. A failing close takes precedence over a pending failure.

```ts
function processFile(path: string): void {
    let file = open(path);
    read(file);
    check(file);
    write(file);
}
```

```js
function processFile(path) {
    const file = open(path);
    try {
        read(file);
        check(file);
        write(file);
    } finally {
        file.close();
    }
}
```

## 4. Retire the broker

Use the complete [broker source](../../../../libs/common/src/executor/broker.ts) and [shared trace](../../../shared/design/hld/body-examples.md#3-retiring-the-broker). As in that trace, only the callback calls take the executor here. The closed Map operations are newMap, iterate and advance. The last delivers an entry or null. The selected method on posts is retirePosts and the distinct method on the broker is retireRegistration. The selected release routines end both collection types on paths outside this function too. The guard has a stable direct receiver. The cursor has no outstanding end. Failure is the runtime Error subclass. The shared module site brokerSite identifies this package and file. This example keeps each supplied index check in place, before construction or transfer of the argument.

The outer intervals start only after acquisition. Neither creation of an empty map has a failure exit in this broker. Failed lock acquisition skips unlock. Either replacement installs the exchanged owner even if the old end throws. A failed first replacement skips the second exchange. The second map is constructed before touching the old map. Even on failure unlock precedes the outer collection ends.

Post retirement and ringing precede the protected broker call. Its finalizer runs on either outcome of that call. Only an earlier error suppresses secondary. A callback failure stops delivery. Only the first ticket can receive the original error. Every fresh failure has its own identity. A failure ending notifications still reaches the pending end, whose failure wins.

```ts
function retire(broker: Broker, error: owned<Error | null>, ending: boolean): void {
    let pending: Ticket[] = [];
    let notifications = new Map<uint64, Resume>();
    let keepPair = false;
    {
        let guard = broker.book.lock();
        keepPair = guard.value.armed && error !== null;
        if (ending) {
            guard.value.ended = true;
        }
        guard.value.armed = keepPair;
        pending = replace(guard.value.tickets, []);
        notifications = replace(guard.value.notifications, new Map<uint64, Resume>());
        guard.value.budget = 0;
    }
    if (ending && (broker.posts.retire(true) ?? false)) {
        ring(broker.driver);
    }
    try {
        broker.retire(keepPair);
    } catch (secondary) {
        // Shutdown alone has no earlier registration or driver failure.
        if (error === null) {
            throw move(secondary);
        }
    } finally {
        const message = error === null ? "Executor ended" : error.message;
        for (const entry of notifications) {
            entry.value(new Error(message));
        }
        if (pending.len() > 0) {
            if (error === null) {
                pending[0].resume(new Error(message));
            } else {
                pending[0].resume(move(error));
            }
            for (let i: uint32 = 1; i < pending.len(); i += 1) {
                pending[i].resume(new Error(message));
            }
        }
    }
}
```

```js
function retire(broker, error, ending, exec) {
    let pending = [];
    try {
        let notifications = newMap();
        try {
            let keepPair;
            const guard = lock(broker.book);
            try {
                const book = guard.value;
                keepPair = book.armed && error !== null;
                if (ending) {
                    book.ended = true;
                }
                book.armed = keepPair;
                const emptyTickets = [];
                const batch = book.tickets;
                book.tickets = emptyTickets;
                try {
                    endTickets(pending);
                } finally {
                    pending = batch;
                }
                const emptyMap = newMap();
                const callbacks = book.notifications;
                book.notifications = emptyMap;
                try {
                    endNotifications(notifications);
                } finally {
                    notifications = callbacks;
                }
                book.budget = 0;
            } finally {
                unlock(guard);
            }
            if (ending && (retirePosts(broker.posts, true) ?? false)) {
                ring(broker.driver);
            }
            try {
                retireRegistration(broker, keepPair);
            } catch (secondary) {
                if (error === null) throw secondary;
            } finally {
                const message = error === null ? "Executor ended" : error.message;
                const cursor = iterate(notifications);
                for (;;) {
                    const entry = advance(cursor);
                    if (entry === null) break;
                    entry.value(new Failure(message, "broker.ts:320:25"), exec);
                }
                if (pending.length > 0) {
                    if (error === null) {
                        if (0 >= pending.length) bounds("Index", brokerSite, 10107, 10117);
                        pending[0].resume(new Failure(message, "broker.ts:324:35"), exec);
                    } else {
                        if (0 >= pending.length) bounds("Index", brokerSite, 10183, 10193);
                        pending[0].resume(error, exec);
                    }
                    for (let i = 1; i < pending.length; i = (i + 1) >>> 0) {
                        if (i >= pending.length) bounds("Index", brokerSite, 10310, 10320);
                        pending[i].resume(new Failure(message, "broker.ts:329:35"), exec);
                    }
                }
            }
        } finally {
            endNotifications(notifications);
        }
    } finally {
        endTickets(pending);
    }
}
```

## 5. Closure changing a variable

The lifetime of the exclusive capture ends before the outer return. The native lexical binding is already one mutable location, with no address crossing an ABI. The arrow never changes its own binding. Both invocations update the same total, yielding 15. Charge the entire arrow to accumulate.

```ts
export function accumulate(): int32 {
    let total = 0;
    let add = (amount: int32): void => {
        total += amount;
    };
    add(7);
    add(8);
    return total;
}
```

```js
export function accumulate() {
    let total = 0;
    const add = (amount) => {
        total = (total + amount) | 0;
    };
    add(7);
    add(8);
    return total;
}
```

## 6. Switch

The subject runs once. Strict comparison, source order, the miss and the unconditional exits agree with native switch. There is no fallthrough or extra break.

```ts
function direction(n: int32): string {
    switch (n) {
        case -1: return "left";
        case 1: return "right";
        default: return "stay";
    }
}
```

```js
function direction(n) {
    switch (n) {
        case -1: return "left";
        case 1: return "right";
        default: return "stay";
    }
}
```

## 7. Destructure with rest

Move the [owned source](../../../../docs/handbook/functions/destructuring.md) into the pattern. The rest owns a new list and moves to the caller. Use the dense, fixed length int32 source with a list rest. The selected first position is in bounds. No default, separate dynamic check or end intervenes. Rest is independent native array storage. A dynamic PatternCheck between extractions would require separate statements at those positions.

```ts
function remainder(stock: owned<int32[3]>): int32[] {
    const [first, ...tail] = move(stock);
    record(first);
    return move(tail);
}
```

```js
function remainder(stock) {
    const [first, ...tail] = stock;
    record(first);
    return tail;
}
```

## 8. Spread

Each item is a plain scalar. The ordinary dense array has the standard iterator. The range is copied before reading last and no element needs a hook. This Construct has no matching growth grant. It returns a fresh list even if the caller discards xs.

```ts
function extend(xs: int32[], last: int32): int32[] {
    return [...xs, last];
}
```

```js
function extend(xs, last) {
    return [...xs, last];
}
```

## 9. An await inside a loop

The selected readAt supplies the current request. Each iteration awaits exactly once. A ready result owes the native turn. No independent task root, inline resume or cancellation adapter is required. The activation keeps count, i and total. Rejection skips the update, step and all later requests.

```ts
async function sumReadings(count: owned<uint32>): Task<int32> {
    let total = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        const value = await readAt(i);
        total += value;
    }
    return total;
}
```

```js
async function sumReadings(count) {
    let total = 0;
    for (let i = 0; i < count; i = (i + 1) >>> 0) {
        const value = await readAt(i);
        total = (total + value) | 0;
    }
    return total;
}
```

## 10. Generator

The [generator input](../../../../docs/handbook/concurrency/sequences.md#give-the-generator-its-inputs) is owned. Its item is a copied integer. A stable ordinary array and integer offers require no cleanup on unopened or paused close. The first request enters the body. Each subsequent request resumes after the current yield. No synthetic first request or step object is emitted.

```ts
function* positives(xs: owned<int32[]>): Sequence<int32> {
    for (const x of xs) {
        if (x > 0) yield x;
    }
}
```

```js
function* positives(xs) {
    for (const x of xs) {
        if (x > 0) yield x;
    }
}
```

## 11. A class with a fallible end

Use the fallible cleanup fixture from the selected-body damage cases. The source imports drop from lang:classes and started from the fixture boundary. Its declared provider starts the supplied sequence, takes its first item and returns the same paused sequence. Thus items.return() enters the generator's finally. This is a failure in cleanup, with no direct throw in the drop hook. The generator is internal and its synchronous return is present. For n equal to 2 the error replaces the pending return from visit. Otherwise visit returns n. All scalar fields are acquired by the only constructor. No independent class copy or addressable receiver is required.

The generator, constructor, hook and caller are measured separately below. The source fixture file name is file.ts and the body begins at line 1. The outer class declaration and field belong to the type total.

```ts
function* pending(): Sequence<int32> {
    try {
        yield 1;
    } finally {
        throw new Error("close");
    }
}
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
function visit(n: int32): int32 {
    const file = new File(n);
    return file.n;
}
```

```js
function* pending() {
    try {
        yield 1;
    } finally {
        throw new Failure("close", "file.ts:5:15");
    }
}
class File {
    constructor(n) {
        this.n = n;
    }
    close() {
        if (this.n === 2) {
            const items = started(pending());
            items.return();
        }
    }
}
function visit(n) {
    const file = new File(n);
    try {
        return file.n;
    } finally {
        file.close();
    }
}
```

## 12. Replace a live owner

Use File from reading 11. The destination is a local. The first acquisition precedes its protection. A failed second load leaves the first owner installed. Once the second load succeeds the replacement entry installs next exactly once even when the first close fails. The outer end then sees the new owner. Its failure takes precedence.

```ts
function change(a: int32, b: int32): int32 {
    let file = load(a);
    file = load(b);
    return file.n;
}
```

```js
function change(a, b) {
    let file = load(a);
    try {
        const next = load(b);
        try {
            file.close();
        } finally {
            file = next;
        }
        return file.n;
    } finally {
        file.close();
    }
}
```

## 13. Return inside try and catch with a finally

The protected call delivers a language failure. Its handler cannot catch an error thrown by log or finish. Either native return carries a scalar through finally. A failure from finish replaces the earlier result or error. No payload needs an explicit end.

```ts
function choose(n: int32): int32 {
    try {
        return parse(n);
    } catch (error) {
        log(error.message);
        return -1;
    } finally {
        finish();
    }
}
```

```js
function choose(n) {
    try {
        return parse(n);
    } catch (error) {
        log(error.message);
        return -1;
    } finally {
        finish();
    }
}
```

## 14. Two awaits with a live owner

In this fixture open and read are asynchronous, and close is synchronous and fallible. The first wait has no live file. The second holds the owner and the read support across the native turn. An immediate throw by read or a rejection at the second await enters the same finalizer. A failing close replaces the pending failure or integer and rejects f. There is no separate task admission, cancellation right or inline requirement.

```ts
async function f(): Task<int32> {
    const file = await open();
    const n = await read(file);
    return n + 1;
}
```

```js
async function f() {
    const file = await open();
    try {
        const n = await read(file);
        return (n + 1) | 0;
    } finally {
        file.close();
    }
}
```
