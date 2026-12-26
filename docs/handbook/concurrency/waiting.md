---
title: "Programs that wait"
description: "Make the program wait for its work by giving main a Task<void> result. Handle failures before the program ends."
spec: ["lld/15-iteration-and-async.md", "lld/09-concurrency.md", "lld/13-modules.md"]
---

## Wait in main

A program starts with one call of `main`. Mark it `async` to use [`await`](async.md) in the body. The program waits for the task that `main` returns.

```ts {file="main.ts" prints="Starting\nReady\n"}
import { console } from "js:globals";
import { schedulerWait } from "node:timers/promises";

export async function main(): Task<void> {
    console.log("Starting");
    await schedulerWait(1);
    console.log("Ready");
}
```

The console comes from [`js:globals`](../libraries/process.md). The timer comes from [`node:timers/promises`](../libraries/globals.md). It waits at least one turn before continuing. Other work can run in between.

## Return a task directly

A normal function can give the caller a task without waiting inside its own body. The start of the program looks at the return type of `main`. It waits for `Task<void>` either way.

```ts {file="main.ts" prints="Sent\n"}
import { console } from "js:globals";
import { schedulerWait } from "node:timers/promises";

async function send(): Task<void> {
    await schedulerWait(1);
    console.log("Sent");
}

export function main(): Task<void> {
    return send();
}
```

A normal `main` cannot itself use `await`. Add `async` as in the first example if it needs to do something afterwards.

```ts {file="main.ts" entry="main" refused="SUSPEND02"}
async function send(): Task<void> {}

export function main(): void {
    await send();
}
```

```errors
await send();
^ SUSPEND02 This suspension operation is invalid in the enclosing function.
```

## Finish without returning a number

The entry function takes no arguments or type parameters. It must return `void` or `Task<void>`. A task delivering a number is a different type.

```ts {file="main.ts" entry="main" refused="ENTRY02"}
export async function main(): Task<int32> {
    return 2;
}
```

```errors
export async function main(): Task<int32> {
                              ^ ENTRY02 expected void or Task<void> found Task<int32> The application entry must return void or Task<void>.
```

Give the calculation its own function. Wait for its answer and print it from `main`.

```ts {file="main.ts" prints="2 parcels\n"}
import { console } from "js:globals";

async function count(): Task<int32> { return 2; }

export async function main(): Task<void> {
    const packages = await count();
    console.log(`${packages} parcels`);
}
```

## Keep the program alive for the right work

When `main` returns normally, [background calls](tasks.md#run-work-in-the-background) can finish. Mojo keeps the loop running for them. Timers, sockets and listeners alone do not keep it running. On Node an open server or timer can keep the process alive. A pending promise alone cannot. A failed entry closes outstanding background tasks on Mojo. An explicit process exit ends the program immediately.

There is no built-in timeout for `main`. A timer or an outside request can still deliver a result even when no task is ready. A target that establishes there is no possible source of the awaited result reports the stalled program.

## Report a failed delivery

An error that escapes `main` before or after a wait ends the program. Node prints the [uncaught error](../errors/throwing.md) and exits with status 1. Here the program handles a refused delivery, then tries the next address.

```ts {file="main.ts" prints="Office sent\nMissing address\nWarehouse sent\n"}
import { console } from "js:globals";
import { schedulerWait } from "node:timers/promises";

async function deliver(address: string): Task<void> {
    if (address === "") {
        throw new Error("Missing address");
    }

    await schedulerWait(1);
    console.log(address + " sent");
}

async function attempt(address: string): Task<void> {
    try {
        await deliver(address);
    } catch (error) {
        console.log(error.message);
    }
}

export async function main(): Task<void> {
    const addresses = ["Office", "", "Warehouse"];
    for (const address of addresses) {
        await attempt(address);
    }
}
```

Each entry finishes before the next call. The caller sees the error between two successful deliveries.
