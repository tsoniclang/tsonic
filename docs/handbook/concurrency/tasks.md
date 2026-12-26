---
title: "Starting several tasks"
description: "Start independent operations together. Decide where to take each result and what to do with unfinished work."
spec: ["lld/09-concurrency.md", "RESOURCES.md"]
---

## Start both before waiting

Each call to an [async function](async.md) starts work. Keep the resulting tasks in separate variables. Wait for the first result with `await move(first)`. The other task can make progress while you wait.

```ts {file="quotes.ts" call="await lowest()" gives="80"}
import { schedulerWait } from "node:timers/promises";

async function quote(cents: int32): Task<int32> {
    await schedulerWait(1);
    return cents;
}

export async function lowest(): Task<int32> {
    const first = quote(95);
    const second = quote(80);
    const a = await move(first);
    const b = await move(second);
    return a < b ? a : b;
}
```

The program takes the results in the order written. Either quote can be ready first. Starting several tasks does not start several [threads](threads.md). Avoid depending on the order in which two ready tasks resume.

## Keep the result for repeated use

An `await` consumes the task even when it throws. A second attempt to wait for it is a use after a move.

```ts {file="fee.ts" refused="LOCAL01"}
async function fee(): Task<int32> { return 12; }

export async function both(): Task<int32> {
    const pending = fee();
    const outward = await move(pending);
    return outward + await move(pending);
}
```

```errors
return outward + await move(pending);
                            ^ LOCAL01 This binding may be uninitialized or already consumed.
```

For a round trip at one rate, take the number once and use that number twice.

```ts {file="fee.ts" call="await both()" gives="24"}
async function fee(): Task<int32> { return 12; }

export async function both(): Task<int32> {
    const pending = fee();
    const rate = await move(pending);
    return rate + rate;
}
```

## Run work in the background

Write the call as a statement. In a callback, use a block such as `() => { save(); }`. In a conditional statement such as `local ? save() : upload();`, the selected call runs in the background. Every target keeps the task on its thread after the caller returns. The task owns its inputs. It cannot keep a loan of a local or give a result that needs explicit completion. The runtime releases an ordinary result when it arrives. An error reaches the platform's uncaught error handler. Use `await` if you need to handle a failure yourself.

```ts {file="main.ts" prints="Starting\nSaved\n"}
import { schedulerWait } from "node:timers/promises";
import { console } from "js:globals";

async function saveReport(): Task<void> {
    await schedulerWait(1);
    console.log("Saved");
}

export function main(): void {
    console.log("Starting");
    saveReport();
}
```

If you already have a task in a variable, [await it later](async.md#give-a-task-a-name) or pass it to a function that will. Writing `pending;` leaves it in the variable. Writing `move(pending);` alone releases the moved task. Neither starts background work.

## Close work you no longer need

A named task belongs to its owner. This example leaves a task in `pending` at the end of the block.

```ts {file="backup.ts" target="js" entry="main" refused="JS_ASYNC01"}
import { schedulerWait } from "node:timers/promises";

export function main(): void {
    const pending = schedulerWait(100);
}
```

```errors
}
^ JS_ASYNC01 Await this task, hand it on, or call it as a statement to run it in the background.
```

On Mojo the same block closes the task immediately. Closing runs the waiting function's [finalizers](../errors/finally.md) and releases its locals. It skips its handlers. An error from cleanup reaches the code that closed the task. An external operation may still complete later.

```ts {file="backup.ts" target="mojo" call="preferLocal()" gives='"Closing backup"'}
import { schedulerWait } from "node:timers/promises";

async function backup(): Task<string> {
    try {
        await schedulerWait(100);
        return "Remote";
    } finally {
        throw new Error("Closing backup");
    }
}

export function preferLocal(): string {
    try {
        const pending = backup();
        return "Local";
    } catch (error) {
        return error.message;
    }
}
```

On JavaScript, if an exception ends ownership, the task can keep running. Its result is released when it arrives. Neither its error nor an error of that late cleanup reaches the former owner. This differs from a deliberate background call, whose error Node reports.

## Wait with a result or an error ready

A `finally` that waits can have a return value or an error waiting with it. The task holds that value until cleanup finishes. Here a receipt stays available after its original name has given it away. The error in the second call also arrives after the wait.

```ts {file="receipt.ts" call="await orders()" gives='"sent, missing"'}
class Receipt {
    text: string;
    constructor(text: string) { this.text = text; }
}

async function record(): Task<void> {}

async function send(ready: boolean): Task<Receipt> {
    try {
        if (!ready) throw new Error("missing");
        const receipt = new Receipt("sent");
        return move(receipt);
    } finally {
        await record();
    }
}

export async function orders(): Task<string> {
    const first = await send(true);
    try {
        const second = await send(false);
        return second.text;
    } catch (error) {
        return first.text + ", " + error.message;
    }
}
```

The `try` itself has no wait here. If closing a waiting task can reach the `finally`, that cleanup [cannot suspend again](../libraries/http.md#close-after-a-wait).

## Wait for a list of tasks

Tsonic has no built-in equivalent of JavaScript's `Promise.all` or `Promise.race`. To start one request per supplier, put the tasks into a list before waiting. A loop over a list lends each element. Even moving the list into a loop does not give the loop ownership of each task.

```ts {file="quotes.ts" refused="MOVE01"}
async function quote(n: int32): Task<int32> { return n; }

export async function total(): Task<int32> {
    let tasks: Task<int32>[] = [];
    tasks.add(quote(95));
    let sum = 0;
    for (const task of move(tasks)) {
        const cents = await move(task);
        sum += cents;
    }
    return sum;
}
```

```errors
const cents = await move(task);
                         ^ MOVE01 The source does not grant ownership for this move.
```

`remove(0)` takes the first task out of the list and hands it to the caller. This example takes each result in request order. If a wait throws, the remaining tasks still belong to the list and follow the [target's release rules](../reference/targets.md#tasks-and-async-sequences) when it goes away.

```ts {file="quotes.ts" call="await total()" gives="250"}
import { schedulerWait } from "node:timers/promises";

async function quote(n: int32): Task<int32> {
    await schedulerWait(1);
    return n;
}

export async function total(): Task<int32> {
    let tasks: Task<int32>[] = [];
    for (const n of [95, 80, 75]) tasks.add(quote(n));
    let sum = 0;
    while (tasks.count > 0) {
        const task = tasks.remove(0);
        const cents = await move(task);
        sum += cents;
    }
    return sum;
}
```

## Compare offers even if one supplier fails

If one wait throws and the function exits, it will also release any other task it still owns. To consider both suppliers, handle a failure separately for each offer. Here `usable` takes ownership of a task and returns a missing price on failure.

```ts {file="suppliers.ts" call="await compare()" gives='"Order at 125"'}
import { schedulerWait } from "node:timers/promises";

async function offer(cents: int32): Task<int32> {
    await schedulerWait(1);
    if (cents <= 0) throw new Error("No stock");
    return cents;
}

async function usable(task: owned<Task<int32>>): Task<int32 | null> {
    try {
        return await move(task);
    } catch {
        return null;
    }
}

export async function compare(): Task<string> {
    const first = offer(0);
    const second = offer(125);
    const a = await usable(move(first));
    const b = await usable(move(second));
    if (a === null) {
        if (b === null) return "No offers";
        return `Order at ${b}`;
    }
    if (b === null) return `Order at ${a}`;
    const best = a < b ? a : b;
    return `Order at ${best}`;
}
```

Both offers start before the first wait. The failure of the first supplier does not close the second task.
