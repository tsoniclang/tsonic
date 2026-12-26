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

## Use a public type

The [library caller](embedding.md) imports a function from the module
in `exports` and a record from the module in `types`. Classes and
interfaces keep their names in the defining module. For a record,
union, callable or sequence look in `tsonic_types`. The first exported
alias in the selected modules gives it a name. With `export type Row = …`,
import `Row`. Additional aliases denote the same type.

An unnamed record gets `Record_` and a code derived from its structure.
The code normally has eight hex digits and can extend on collision.
Selecting an unrelated function leaves the name unchanged. Check the
manifest for qualified names when modules define the same name.

Supply writable storage for a mutable parameter. Give up access when
transferring ownership. A returned loan can keep the source in use
after the call. Check its [declared origin](../ownership/origins.md)
before changing or releasing that source.

## Use native attributes

A structural record alias has no separate layout for `align`.
Use a class for a type with its own alignment. The shared
`deprecated` marker on an alias or its field can produce a note in
the source. Keep .NET attributes in [C# source files](../modules/targets.md).

A [C symbol](../compile-time/attributes.md#export-a-symbol-on-mojo)
requires a synchronous host function that cannot fail or require a
dispatcher. Pass fixed-width integers, `boolean`, `float32` or
`float64` by value and return one of those types or `void`. To pass
text in either direction, define the encoding, buffer length, lifetime
and ownership in a [native wrapper](libraries.md#supply-the-implementation).

## Read a refusal

| Code | What to check |
| --- | --- |
| `MOJO_VERSION` | Run `pixi run mojo --version` in this project. Match the version required by the backend. |
| `MOJO_DEPENDENCY` | Install the named native dependency in the project’s Pixi environment. |
| `MOJO_LINK` | Check the package markers, the native function or struct, its conventions, overloads, failure rule and type bounds. |
| `MOJO_ATTRIBUTE` | Check that the type has its own layout or that the function meets the C calling convention. |
| `MOJO_EXPORT` | Check the source path, exported name and whether a Mojo caller can use that signature. |
| `LINK10` | A library declaration needs a different signature. Expose just the operation the program can use. |
