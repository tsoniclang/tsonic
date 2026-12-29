# Rust output from typed bodies

These are proposed Rust listings for the [four readings](../../../shared/design/hld/body-readings.md) and ten further source functions. The source samples stand alone with their indicated dependencies. They use different example contracts where the same helper name occurs. Their imports and shared runtime declarations are outside the functions. All outputs are safe Rust. Names of authored items keep their original spelling.

In the asynchronous examples, task::started pins and polls the future at the call. The executor controls later polls and close. The inner future returns Delivery with Delivered, Failed and Closed variants, including a close Result. A pending task becomes a root only at a selected retention or background transfer. The entry Result reports failure of native admission, never early execution failure. A synchronous sequence uses the same typed delivery protocol internally.

## 1. Sum of positive elements

```ts
export function sum(xs: int32[]): int32 {
    let total = 0;
    for (const x of xs) {
        if (x > 0) total += x;
    }
    return total;
}
```

```rust
pub fn sum(xs: &Vec<i32>) -> i32 {
    let mut total = 0i32;
    for &x in xs {
        if x > 0 {
            total = total.wrapping_add(x);
        }
    }
    total
}
```

Preserve the selected public list ABI. Elements has no index. The read binding neither escapes nor needs an address. ItemDelivery.sourceUnchanged permits the native iterator. The closed addition wraps in debug and release builds.

## 2. Two arguments

```ts
function run(a: int32, b: int32): int32 {
    return save(load(a), parse(b));
}
```

```rust
fn run(a: i32, b: i32) -> Result<i32, Failure> {
    let first = load(a)?;
    let second = match parse(b) {
        Ok(value) => value,
        Err(error) => {
            first.try_release()?;
            return Err(error);
        }
    };
    save(first, second)
}
```

A failed load propagates directly. Failure of parse consumes the first owner, whose end can replace that error. Ownership transfers immediately before save. A failure there has no caller end. Returning the final Result directly is the tail form of PassOn.

## 3. One file and three uses

```ts
function work(path: string): void {
    let file = open(path);
    read(file);
    check(file);
    write(file);
}
```

```rust
fn work(path: &str) -> Result<(), Failure> {
    let mut file = open(path)?;
    let result = read(&file)
        .and_then(|()| check(&file))
        .and_then(|()| write(&mut file));
    file.try_release()?;
    result
}
```

Each borrow ends at its call. All three failures and the normal exit reach suffix zero. Restrict the short-circuiting Result chain to that interval. One release runs before forwarding the saved result. Its failure wins. A failed open acquires nothing.

## 4. Retiring the broker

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

```rust
fn retire(broker: &Broker, error: Option<Failure>, ending: bool, exec: &Executor)
    -> Result<(), Failure>
{
    let mut pending = Vec::new();
    let mut outcome = 'tickets: {
        let mut notifications = match Map::new() {
            Ok(map) => map,
            Err(e) => break 'tickets Err(e),
        };
        let mut result = 'work: {
            let mut guard = match broker.book.lock() {
                Ok(g) => g,
                Err(e) => break 'work Err(e),
            };
            let changed = 'locked: {
                let book = guard.value_mut();
                let keepPair = book.armed && error.is_some();
                if ending {
                    book.ended = true;
                }
                book.armed = keepPair;
                let batch = std::mem::take(&mut book.tickets);
                let old = try_release(pending);
                pending = batch;
                if let Err(e) = old {
                    break 'locked Err(e);
                }
                let empty = match Map::new() {
                    Ok(map) => map,
                    Err(e) => break 'locked Err(e),
                };
                let callbacks = std::mem::replace(&mut book.notifications, empty);
                let old = try_release(notifications);
                notifications = callbacks;
                if let Err(e) = old {
                    break 'locked Err(e);
                }
                book.budget = 0;
                Ok(keepPair)
            };
            release(guard);
            let keepPair = match changed {
                Ok(keep) => keep,
                Err(e) => break 'work Err(e),
            };
            (|| -> Result<(), Failure> {
                if ending && broker.posts.retire(true)?.unwrap_or(false) {
                    ring(&broker.driver);
                }
                let prior = match broker.retire(keepPair) {
                    Err(secondary) if error.is_none() => Err(secondary),
                    _ => Ok(()),
                };
                let message = match &error {
                    Some(e) => e.message(),
                    None => String::from("Executor ended"),
                };
                let mut cursor = notifications.iterate();
                while let Some(entry) = cursor.next()? {
                    (entry.value)(Some(fresh(&message, s320)), exec)?;
                }
                if !pending.is_empty() {
                    match error {
                        None => (at(&pending, 0, s324)?.resume)(Some(fresh(&message, e324)), exec)?,
                        Some(e) => (at(&pending, 0, s326)?.resume)(Some(e), exec)?,
                    }
                    let mut i = 1u32;
                    while i < count(pending.len()) {
                        (at(&pending, i, s329)?.resume)(Some(fresh(&message, e329)), exec)?;
                        i = i.wrapping_add(1);
                    }
                }
                prior
            })()
        };
        if let Err(e) = try_release(notifications) {
            result = Err(e);
        }
        result
    };
    if let Err(e) = try_release(pending) {
        outcome = Err(e);
    }
    outcome
}
```

The complete [broker source](../../../../libs/common/src/executor/broker.ts#L292) supplies the 42-line span. The tickets and work labels keep one suffix per owner. Taking the ticket list is an exchange with an empty vector. Each old end consumes its occupant and the next statement installs the prepared replacement, even on failure. The locked block ends before the guard release. That release precedes ending notifications and then pending. An empty-map failure leaves original notifications and the new pending list. A failed notifications end during replacement leaves both new values installed.

The local Result closure covers calls after unlocking. When retirement fails, retain the secondary failure only without a previous error. A cursor or callback failure in the finalizer supersedes it. Check each ticket before preparing its argument. Move the original failure at most once. Names beginning with s or e in the calls denote distinct original source locations. fresh constructs a failure with the supplied message at that site. Each later failing end displaces its predecessor. The complete cursor in this example has no observable end of its own.

## 5. A changing capture

```ts
function advance(n: int32): int32 {
    let value = n;
    let bump = (): void => {
        value += 1;
    };
    twice(bump);
    return value;
}
```

```rust
fn advance(n: i32) -> i32 {
    let mut value = n;
    let mut bump = || value = value.wrapping_add(1);
    twice(&mut bump);
    value
}
```

The closed twice accepts a synchronous, non-retaining callable with exclusive invocation. The source binding uses `let` because bump changes a capture. Rust borrows value through the mutable closure until its last use. No reference counting or interior mutability is needed.

## 6. Switch with shared labels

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

```rust
fn classify(n: i32) -> i32 {
    match n {
        2 | 3 => 1,
        _ => 0,
    }
}
```

Use the common body once for the two effect-free keys. The subject is evaluated once. Effectful keys stay in the unmatched branch and guards run only after a match.

## 7. Destructuring with an owned rest

```ts
function score(xs: owned<int32[4]>): int32 {
    const [first, , ...tail] = move(xs);
    return first + sumItems(tail);
}
```

```rust
fn score(xs: [i32; 4]) -> i32 {
    let [first, _, a, b] = xs;
    let tail = vec![a, b];
    first.wrapping_add(sumItems(&tail))
}
```

The extent fixes the two remaining positions. The tail is an owned list. Rust moves its elements or copies these scalars as permitted. The ignored scalar has no end code. With dynamic length, emit PatternCheck at its own point, including between defaults, before later acquisitions.

## 8. Spread

```ts
function surround(xs: int32[]): int32[] {
    return [before(), ...xs, after()];
}
```

```rust
fn surround(xs: &[i32]) -> Vec<i32> {
    let head = before();
    let mut result = Vec::with_capacity(xs.len() + 2);
    result.push(head);
    result.extend_from_slice(xs);
    result.push(after());
    result
}
```

The first call precedes reading the spread. Capacity here uses the proven list extent and target usize range. The spread copies integers. No in-place permission is supplied. A failing later part would enter the end for just the installed prefix.

## 9. Await in a loop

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

```rust
fn collect(count: i32) -> Result<Task<i32>, Failure> {
    task::started(async move {
        let mut sum = 0i32;
        let mut i = 0i32;
        while i < count {
            let value = match readNext().await {
                Delivered(value) => value,
                Failed(error) => return Failed(error),
                Closed(result) => return Closed(result),
            };
            sum = sum.wrapping_add(value);
            i = i.wrapping_add(1);
        }
        Delivered(sum)
    }, |_| Ok(()))
}
```

The entry polls eagerly. This reading permits inline resume and the selected immediate producer readNext is awaited directly in the owner frame. The loop body resumes at delivery. No repeated prefix or test occurs there. The private accumulator cannot change while suspended. Close or failure bypasses both additions. The result has no fallible end.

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

```rust
fn down(n: i32) -> Sequence<i32> {
    sequence::sequence(move |items| async move {
        match items.start().await {
            Delivered(()) => {}
            stop => return stop,
        }
        let mut i = n;
        while i > 0 {
            match items.give(i, |_| Ok(())).await {
                Delivered(()) => {}
                stop => return stop,
            }
            i = i.wrapping_sub(1);
        }
        Delivered(())
    })
}
```

The input is owned. The producer uses the runtime request protocol. The start gate handles unopened close before the first source statement. An offer suspends until the next request, which continues after the offer. A claimed item belongs to the caller. The unclaimed integer has an infallible empty end. The public sequence is synchronous and starts no executor job.

## 11. Class with a fallible end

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

```rust
struct File {
    n: i32,
}

impl File {
    fn new(n: i32) -> Self {
        Self { n }
    }

    fn close(&mut self) -> Result<(), Failure> {
        if self.n == 2 {
            let items = started(pending())?;
            items.close()?;
        }
        Ok(())
    }
}

impl TryRelease for File {
    fn try_release(mut self) -> Result<(), Failure> {
        self.close()
    }
}
```

The hook has no explicit throw. The helper started returns the producer after the first item, and its required close can fail. This is the hook's cleanup edge. The integer field needs no additional release. Use the consuming trait because Drop cannot report failure. When fields require work, run their selected ends even after hook failure. The full class charge includes both implementations. The constructor spans three source lines and three output lines. The method spans five source lines and seven output lines.

## 12. Replacement store

```ts
function change(dst: mut<File>, n: int32): void {
    dst = acquire(n);
}
```

```rust
fn change(dst: &mut Option<File>, n: i32) -> Result<(), Failure> {
    let next = acquire(n)?;
    let old = dst.take().expect("occupied at replacement");
    let result = old.try_release();
    *dst = Some(next);
    result
}
```

The mutable argument is the selected owner home. This Option represents the vacancy during explicit consumption. An occupied entry warrants take. An acquisition failure leaves the old file untouched. A failed old end still installs next before the handler sees the result. There is no second install.

## 13. Return through catch and finally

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

```rust
fn readOrZero() -> Result<i32, Failure> {
    let result = match read() {
        Ok(n) => n,
        Err(error) => {
            drop(error);
            0
        }
    };
    note()?;
    Ok(result)
}
```

Both arms return an integer. The handler binds the source error and its end cannot fail. Run the finalizer once beyond the catch. A failed note displaces the pending return. An owned displaced return would have its own residual end.

## 14. Two awaits with a live file

```ts
async function f(): Task<int32> {
    const file = await open();
    const n = await read(file);
    return n + 1;
}
```

```rust
fn f() -> Result<Task<i32>, Failure> {
    task::started(async {
        let file = match open().await {
            Delivered(file) => file,
            Failed(error) => return Failed(error),
            Closed(result) => return Closed(result),
        };
        let result = match read(&file).await {
            Delivered(n) => Delivered(n.wrapping_add(1)),
            Failed(error) => Failed(error),
            Closed(result) => Closed(result),
        };
        match (result, file.try_release()) {
            (value, Ok(())) => value,
            (Closed(_), Err(error)) => Closed(Err(error)),
            (_, Err(error)) => Failed(error),
        }
    }, |_| Ok(()))
}
```

The first delivery starts the file duty. A failed or closed open leaves no duty. Only successful acquisition enters the read. The second immediate producer borrows the stable file through its last poll, including cancellation. End that borrow before the one consuming release. A release error replaces a result, read failure or close error. The close outcome stays Closed, so the closer receives its error. The owner pins this one future. There is no second root for either immediate wait.

## Line charges

Apply the [shared size rule](../../../shared/design/hld/body-examples.md#4-size-tests) to each closed function separately. Count lines including blanks, nonblank lines and UTF-8 bytes with one final LF. Charge the larger of the Rust line count and its bytes divided by 100 rounded up. Compare the charge to four times the source lines before rounding. These numbers measure the listings only. Reconcile every emitted file after implementation, including one-use wrappers, frames and helpers wherever emitted. Account for genuinely shared support separately. Missing attribution fails the gate.

| Reading | Source lines | Nonblank | Bytes | Rust lines | Nonblank | Bytes | Charge | Factor |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1. Sum of positive elements | 7 | 7 | 144 | 9 | 9 | 170 | 9 | 1.29× |
| 2. Two arguments | 3 | 3 | 80 | 11 | 11 | 269 | 11 | 3.67× |
| 3. One file and three uses | 6 | 6 | 115 | 8 | 8 | 223 | 8 | 1.33× |
| 4. Retiring the broker | 42 | 42 | 1439 | 85 | 85 | 3217 | 85 | 2.02× |
| 5. A changing capture | 8 | 8 | 148 | 6 | 6 | 138 | 6 | 0.75× |
| 6. Switch with shared labels | 9 | 9 | 155 | 6 | 6 | 87 | 6 | 0.67× |
| 7. Destructuring with an owned rest | 4 | 4 | 123 | 5 | 5 | 132 | 5 | 1.25× |
| 8. Spread | 3 | 3 | 83 | 8 | 8 | 214 | 8 | 2.67× |
| 9. Await in a loop | 9 | 9 | 195 | 16 | 16 | 517 | 16 | 1.78× |
| 10. A synchronous producer | 7 | 7 | 127 | 17 | 17 | 455 | 17 | 2.43× |
| 11. Class with a fallible end | 11 | 11 | 214 | 23 | 20 | 387 | 23 | 2.09× |
| 12. Replacement store | 3 | 3 | 74 | 7 | 7 | 227 | 7 | 2.33× |
| 13. Return through catch and finally | 9 | 9 | 144 | 11 | 11 | 204 | 11 | 1.22× |
| 14. Two awaits with a live file | 5 | 5 | 117 | 19 | 19 | 682 | 19 | 3.80× |
