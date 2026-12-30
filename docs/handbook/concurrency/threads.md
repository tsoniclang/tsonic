---
title: "Threads and data races"
description: "Check which values a worker can take over and which it can read at the same time as another worker."
spec: ["RESOURCES.md", "BOUNDARIES.md"]
---

## Know where threads come from

On a target with shared threads, use `spawn` from `common:threads` for a dedicated thread. Call `join` once to wait for the result. Use `pooled` to submit a job to the executor pool and await its task.

```ts sketch
import { spawn, pooled } from "common:threads";

export async function total(): Task<int32> {
    const t = spawn<int32>(() => 21);
    const pending = pooled<int32>(() => 20);
    const left = move(t).join();
    return left + await pending;
}
```

Each job owns its captures and can run once. If starting the job fails, its captures are released. Dropping a thread handle without joining lets the worker finish independently. The worker's unclaimed result is released when it becomes available. For [Node workers](../javascript/embedding.md), use the host's message passing facilities.

## Separate the input from the work

A thread runs a sequence of instructions. Two threads can run at the same time. A data race happens when they access the same storage without coordinating and at least one writes.

One way to avoid a race is to hand the worker its own input. The [bound](../generics/capabilities.md) `Send` asks the compiler whether a type can pass from one thread to another. Here the caller gives away the job. The job contains only two integers.

```ts {file="job.ts" call="area()" gives="600"}
import { Send, Sync } from "lang:capabilities";

class Job implements Send, Sync {
    width: int32;
    height: int32;
    constructor(width: int32, height: int32) {
        this.width = width;
        this.height = height;
    }
}

function handOff<T extends Send>(input: owned<T>): T {
    return move(input);
}

export function area(): int32 {
    const job = handOff(new Job(20, 30));
    return job.width * job.height;
}
```

`handOff` checks the requirement. The example runs on one thread.

## Let several threads read

`Sync` allows several threads to read the same value concurrently. A shared read does not transfer ownership. Use both bounds when both promises matter.

```ts {file="label.ts" call="title()" gives='"Dispatch"'}
import { Sync } from "lang:capabilities";

function heading<T extends Sync>(text: T): borrow<T> {
    return text;
}

export function title(): string {
    const name = "Dispatch";
    return heading(name);
}
```

Use `implements Send` to check the class as soon as it is declared. If a later edit adds a field or method that breaks the guarantee, the compiler reports the claim. `Sync` works independently.

Import the two capabilities from `lang:capabilities` if your project does not already bring them into scope.

An author who can guarantee the safety of a whole class can import `Unsafe` from `lang:unsafe` and write `implements Unsafe<Send>`, `implements Unsafe<Sync>` or both. The compiler trusts the author, including for fields, methods and cleanup. An incorrect promise can make the program unsafe. It does not supply a transport for a native object or extend any loan.

For a `declare class`, use the trusted form for each guarantee the platform supplies. A checked class claim needs a body. For example, an external owner that can move to another thread can declare `implements Unsafe<Send>`.

The trusted form transfers the proof to the author. In this example the
only field is an integer and there is no cleanup. Prefer `implements Send`
when the compiler can check the proof.

```ts {file="trusted.ts" call="ticket()" gives="7"}
import { Unsafe } from "lang:unsafe";
import { Send } from "lang:capabilities";
class Ticket implements Unsafe<Send> {
    readonly id: int32;
    constructor(id: int32) { this.id = id; }
}
export function ticket(): int32 { return new Ticket(7).id; }
```

For a generic class, `Unsafe<Send, Send<K>, Sync<V>>` promises transfer only when K can be sent and V can be shared. You can still use the class locally with other arguments. A bound on the class itself would apply even to those local uses.

Qualify an interface or function when its concrete implementation will be hidden.
The compiler checks the supplier when the value enters the interface or function type.

```ts {file="qualified.ts" call="areaOfSquare()" gives="1"}
import { Send, Sync, ThreadBound } from "lang:capabilities";
interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
class Window implements ThreadBound {}
export function areaOfSquare(): int32 {
    const shape: Shape & Send = new Square();
    const jobs: ((() => void) & Sync)[] = [];
    return shape.area();
}
```

Parenthesize the function before adding `& Send` or `& Sync`.
A qualifier on the result alone would describe the wrong value.
A `Window` can move locally. Its marker keeps it on its thread even if all
of its fields are numbers. A container holding it inherits that restriction.

Check what an object holds and what its methods can do. Here the caller supplies an unknown function. There is no guarantee that it can run on a different thread.

```ts {file="printer.ts" refused="SEND01"}
import { Send } from "lang:capabilities";

function requireTransfer<T extends Send>(item: T): void {}

class Printer {
    report(write: () => void): void { write(); }
}

export function prepare(printer: Printer): void {
    requireTransfer<Printer>(printer);
}
```

```errors
requireTransfer<Printer>(printer);
                ^ SEND01 The value or its cleanup cannot cross this transfer boundary.
```

A class with a cleanup method must also be safe to release on the receiving thread. A call tied to one thread still matters when wrapped in a `try`. Catching its error cannot change where the call ran.

## Choose how to protect a value

| Value | Transfer or concurrent access |
| --- | --- |
| Numbers, booleans and strings | Both |
| Class or record | Check its stored values and the operations available to the recipient |
| [`Rc<T>`](shared.md) and `Weak<T>` from `common:rc` | Stay on one thread |
| [`Arc<T>`](shared.md) and [`Weak<T>`](weak.md) from `common:arc` | Both require `T extends Send & Sync` |
| [`Atomic<T>`](atomic.md) | Both, for supported numbers and booleans |
| [`Mutex<T>`](locks.md) | Both if `T` can be sent, since only one user gets in |
| A held lock or a borrow from the caller | Cannot be sent away |
| Task, sequence or async sequence | Stays on the thread that started it |
| Unqualified function, unqualified interface value or `Unknown` | Neither guarantee |
| Qualified function or interface value | Exactly the listed guarantees |
| Class marked `ThreadBound` | Neither guarantee |
| Value from an outside library | Depends on the library's contract |

A worker cannot take over a running [task](async.md). Send it the data and start the task there. A task can keep a value that cannot be sent while it waits because it resumes on its own thread.

## Choose the lifetime of a slot

Import `slot` and a selector from `common:threads`. Calls with the same
selector and closed type share the first successfully made value. A
type alias names the same slot. The factory runs only when needed.

```ts sketch
import { slot, process, thread, executor } from "common:threads";

class Limit {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
}

export function total(): int32 {
    const all = slot<Limit>(process, () => new Limit(10));
    const local = slot<Limit>(thread, () => new Limit(2));
    const loop = slot<Limit>(executor, () => new Limit(1));
    return all.value.n + local.value.n + loop.value.n;
}
```

Run `total` on the program thread of an executor. The process call
returns `Arc<Limit>`. The thread and executor calls return `Rc<Limit>`.
Pool jobs on the same live thread see the same thread slot.

A process slot keeps one shared owner per closed type. A detached thread
may still use it after `start` returns. The process never runs a destructor
for that owner. Arrange any required final action in `start` and first
join the threads that depend on it. Use a thread or executor slot for a
value that must end with that thread or executor. Those slots end in
reverse order of successful initialization.

## Finish borrowed work before returning

An operation that lets a worker borrow a value must wait for the worker to finish before the borrow ends. Reading the value requires a shareable type. Exclusive access requires a transferable type and leaves the caller no simultaneous access. Use [`scope` and `group.spawn`](channels.md#let-threads-borrow) for such jobs. The scope waits for every
job even if its body throws. The [condition variable example](locks.md#wait-for-a-change)
borrows the mutex and the condition variable this way.

A callback that owns another callback also owns its captures. The thread checks apply to both, including any native operations in their bodies. Sending work away without waiting requires data the worker can keep independently.

## Prepare a batch for workers

A batch that can be sent away must own its inputs. Keep formatting decisions on the sending side when they need a callback. This example builds the strings first, then checks the resulting list and hands it to an ordinary local function. No callback travels with it.

```ts {file="batch.ts" call="prepare()" gives='"Crate 4, Crate 8"'}
import { Send } from "lang:capabilities";

function label(id: int32): string {
    return `Crate ${id}`;
}

function labels(format: (id: int32) => string): string[] {
    let rows: string[] = [];
    rows.push(format(4));
    rows.push(format(8));
    return move(rows);
}

function dispatch<T extends Send>(value: owned<T>): T {
    return move(value);
}

function display(lines: string[]): string {
    let text = "";
    for (const line of lines) {
        if (text !== "") { text += ", "; }
        text += line;
    }
    return text;
}

export function prepare(): string {
    const batch = dispatch(labels(label));
    return display(batch);
}
```

The list crosses `dispatch` by ownership. The formatter stays with `labels`.
