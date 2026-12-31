---
title: "For people who know Rust"
description: "Pass an owner, return a borrow and choose between local and cross-thread ownership."
spec: ["OWNERSHIP.md", "LANGUAGE.md"]
---

## Pass a value

A plain parameter borrows its argument for reading. Write `mut<T>` for
exclusive access and `owned<T>` to take the owner. Write `move(x)` when
handing a named owner to a new owner.

| Rust | Tsonic |
| --- | --- |
| `name: &Book` | `name: Book` |
| `name: &mut Book` | `name: mut<Book>` |
| `name: Book` | `name: owned<Book>` |
| `Option<i32>` | `int32 \| null` when absence is the only alternative |
| `&[i32]` | `Slice<int32>` |
| `Vec<i32>` | `int32[]` |
| `Result<T, E>` and `?` | `throw new Error("Empty")` raises an error. A call propagates it unless a `catch` handles it. |
| `trait` and `impl` | Define `interface Readable` and write `class Book implements Readable`. |
| `Drop` | An `@drop` method runs when the owner ends. |
| `Iterator` | `[operators.iterate]` makes a cursor. `[operators.next]` advances it. |
| `match` | Use `switch` with a type test such as `case is<Book>:`. |
| `mpsc::sync_channel` | [`channel<T>(capacity)`](../concurrency/channels.md) makes a bounded queue. `await` works on both ends. |
| `thread::scope` | [`scope`](../concurrency/channels.md#let-threads-borrow) joins its threads, so they can borrow. |
| `wrapping_add`, `checked_add`, `Wrapping<T>` | [`common:wrapping` and `common:checked`](../basics/arithmetic.md#recognise-overflow). Plain `+` follows the target and its build. |
| `RefCell<T>` | Use `Cell<T>` for local replacement or `Mutex<T>` for a guarded change. |
| `impl Fn() + 'static` | `origins<() => string, never>` promises that the returned function holds no loans. Rust permits borrows of static data here. |
| `async fn` | An `async` call starts its `Task` immediately. Use `await` to get the result. |

## Return a borrow

There are no lifetime parameters to write. When a result could come from
more than one input, name the possible sources. Here the result borrows
the book from `shelf`. It cannot outlive that shelf.

```ts {file="book.ts" call="read()" gives='"Birds"'}
class Book {
    title: string;
    constructor(title: string) { this.title = title; }
}

function first(shelf: Book[]): borrow<Book, shelf> {
    return shelf[0];
}

export function read(): string {
    const shelf: Book[] = [new Book("Birds")];
    return first(shelf).title;
}
```

A class declares its fields, constructor and methods together. A class
value has one owner unless it opts into copying. Use `implements Copy`
for automatic copies of eligible fields. Use `implements Clone` for an
explicit `book.clone()` when the class supports it. Both names come from
`lang:capabilities`. See [copying](../ownership/copying.md) for a custom clone.

## Share on one thread

Start with `Rc` when the owners stay on one thread. Cloning a handle
keeps the same allocation alive. Write each `.value` explicitly. For
example, `label.value.get()` calls `get` on the cell in the handle.

```ts {file="label.ts" call="read()" gives="2"}
import { Rc } from "common:rc";
import { Cell } from "common:cell";

export function read(): int32 {
    const label = new Rc<Cell<int32>>(new Cell<int32>(1));
    const other = label.clone();
    other.value.set(2);
    return label.value.get();
}
```

Use `label.downgrade()` for a [weak handle](../concurrency/weak.md).
`upgrade()` returns an owner or `null`. Each of `common:rc` and
`common:arc` exports its own `Weak`.

## Share across threads

Choose `Arc` for an owner that crosses a thread boundary. `Send` allows
transfer and `Sync` allows concurrent reads. Sharing `Arc<T>` across
threads requires both for `T`. Each clone updates the count atomically.
To change several fields together, use `Arc<Mutex<T>>`.

```ts sketch
import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
import { spawn } from "common:threads";

export function updated(): int32 {
    const total = new Arc<Mutex<int32>>(new Mutex<int32>(40));
    const worker = total.clone();
    const job = spawn(move((): void => {
        let guard = worker.value.lock();
        guard.value += 2;
    }));
    move(job).join();
    const result = total.value.lock();
    return result.value;
}
```

This example requires shared threads. `worker.value` borrows the mutex.
`guard.value` accesses the protected integer. `lock()` returns a guard
directly. There is no poisoning result to unwrap. Taking the same lock
again on the owning thread throws.

There is no `RwLock` in this library. Share immutable data through `Arc`
for concurrent reads. Use a [mutex](../concurrency/locks.md) for exclusive
access or an [atomic cell](../concurrency/atomic.md) for one supported number
or flag. End the guard before `await`. A [condition variable](../concurrency/locks.md#wait-for-a-change)
can release the lock while a thread waits and reacquire it before returning.
