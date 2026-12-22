# Cleanup

A method marked `@drop` runs when its object ends. You do not call it, and you cannot forget it.

```ts run example() = 0
class Stats {
    open: int32;
    constructor() { this.open = 0; }
}

class Session {
    stats: mut<Stats>;

    constructor(stats: mut<Stats>) {
        stats.open += 1;
        this.stats = stats;
    }

    @drop
    close(this: mut<Session>): void { this.stats.open -= 1; }
}

function work(stats: mut<Stats>, stopEarly: boolean): void {
    const session = new Session(stats);
    if (stopEarly) return;    // close runs here
}                             // and here

export function example(): int32 {
    let stats = new Stats();
    work(stats, true);
    work(stats, false);
    return stats.open;        // 0
}
```

This is not garbage collection. The moment is known, and the same on every platform. A file is closed, a lock is freed and a connection returned at the end of the block, and not some time later.

## When an object ends

- Its variable goes out of scope: at the end of the block, or by `return`, `break`, `continue` or an error.
- Its variable or field gets a new value. The old one is cleaned up when the new one is ready.
- It is the result of an expression that nobody uses. It ends with the statement.
- The object that owns it ends.

A value that was moved away has another owner, who cleans it up. No object is cleaned up twice.

## The order

Variables are cleaned up in reverse order: the last one declared goes first. This way an object can use everything that was there when it was made.

```ts run example() = 21
class Log {
    text: int32;
    constructor() { this.text = 0; }
}

class Part {
    log: mut<Log>;
    readonly number: int32;
    constructor(log: mut<Log>, number: int32) { this.log = log; this.number = number; }

    @drop
    end(this: mut<Part>): void { this.log.text = this.log.text * 10 + this.number; }
}

function one(log: mut<Log>, number: int32): void { const part = new Part(log, number); }

export function example(): int32 {
    let log = new Log();
    one(log, 2);
    one(log, 1);
    return log.text;
}
```

For an object, its own `@drop` method runs first, and then its fields are cleaned up, the last declared first. The elements of an array go from the last to the first.

## Objects without `@drop`

An object without such a method is still cleaned up: its fields are. So a class that owns a `Session` needs no code for it.

## What the method may do

- It has no parameters and no result.
- It cannot let an error out. If something in it can throw, it has to catch it.
- It cannot use `await`.
- The object must be complete afterwards, because its fields are cleaned up next.

```ts fails DROP03
import { Error } from "tsonic/resources";

function close(id: int32): void {
    if (id < 0) throw new Error("not open");
}

// ---
export class File {
    readonly id: int32;
    constructor(id: int32) { this.id = id; }

    @drop
    end(this: mut<File>): void { close(this.id); }
}

export function example(): void { const f = new File(1); }
```

```errors
end(this: mut<File>): void { close(this.id); }
                           ^ DROP03 A drop method must keep its receiver intact and prevent errors from escaping.
```

If the end of an object can fail in a way that matters, or if there are two ways to end it, use [`@finish`](finish.md).

## Restrictions

- A class has at most one `@drop` method. It can have any name.
- It cannot be called directly. To end an object early, move it into a function that takes `owned<T>` and does nothing.
- A class with `@drop` cannot be `Copyable`.
