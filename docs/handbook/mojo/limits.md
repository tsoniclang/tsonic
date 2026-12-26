---
title: "Platform behaviour and refusals"
description: "Check when a task closes and find the cause of an unavailable Mojo operation."
spec: ["lld/14-descriptions.md", "lld/09-concurrency.md"]
---

## Wait for work and handle errors

An [await](../concurrency/waiting.md) of completed work can continue at once. A call started as a statement runs in the background. If the owner of a suspended task goes away, the task closes immediately and runs its cleanup. Leaving an async loop closes the sequence. A failure during cleanup can replace an error already in flight.

An open sequence request ends without an item on close. A normal return from `main` lets background calls finish. Timers, sockets and listeners alone do not keep the loop running. A failed entry closes outstanding background tasks.

The return in `preferLocal` closes the task in `pending`. Closing runs the waiting function's [finalizers](../errors/finally.md) and releases its locals. It skips its handlers. An error from cleanup reaches the code that closed the task. An external operation may still complete later.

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

Only Mojo can run [GPU kernels](../gpu/first.md), on a supported Linux system with a compatible device. Check the device and its features before choosing a computation.

## Read a refusal

| Code | What to check |
| --- | --- |
| `MOJO_VERSION` | Run `pixi run mojo --version` in this project. Match the version required by the backend. |
| `MOJO_LINK` | Check the package markers, the native function or struct, its conventions, overloads, failure rule and type bounds. |
| `MOJO_EXPORT` | Check the source path, exported name and whether a Mojo caller can use that signature. |
| `LINK10` | A library declaration needs a different signature. Expose just the operation the program can use. |
