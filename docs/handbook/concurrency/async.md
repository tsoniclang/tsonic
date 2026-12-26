---
title: "Async functions and tasks"
description: "Use async to start a calculation that can wait. Use await when you need its result."
spec: ["lld/09-concurrency.md", "lld/15-iteration-and-async.md", "RESOURCES.md"]
---

## Wait for a result

A normal function can return a price as an `int32`. An `async` function returns a task, a value that represents work that might still be running. Write `Task<int32>` for a task that delivers a price.

```ts {file="price.ts" call="await invoice()" gives="240"}
async function price(): Task<int32> {
    return 80;
}

export async function invoice(): Task<int32> {
    const cents = await price();
    return cents * 3;
}
```

The call to `price` gives a task. The expression `await price()` gives the number 80. Inside an `async` function, return the number itself. The function delivers it through the task.

The task from `price()` is already complete. The code after `await price()` may continue immediately or on a later turn. Do not rely on other work running in between.

Check the [target restrictions](../reference/targets.md#tasks-and-async-sequences) before returning another task as a result.

A task has one owner, who can take the result only once.

For a library call from outside Tsonic, follow the host example for
[JavaScript](../javascript/embedding.md), [Mojo](../mojo/embedding.md),
[C#](../csharp/embedding.md#call-a-library-with-tasks) or
[Rust](../rust/embedding.md#call-a-library-with-tasks).
A .NET caller awaits the task on the library host. A Rust caller runs
the future on the library’s thread loop.

## Read a TypeScript task type

`Task` is the name of the type. For code from TypeScript, the compiler accepts `Promise<T>` and treats it as `Task<T>` on every target. Write `Task` in new code. The alias is a type only. Using the alias as a value in `new Promise(...)` or `Promise.all(...)` gives [BIND04](../start/diagnostics.md). Use an async function and `await`. A task has no `then` method. A type argument is required. The wrong number gives SIG03.

```ts {file="typescript.ts" call="await price()" gives="80"}
export async function price(): Promise<int32> {
    return 80;
}
```

## Give a task a name

A local variable can hold the task until you are ready. Transfer it with [`move`](../ownership/ownership.md) when you wait. The task belongs to the waiting operation from then on.

```ts {file="stock.ts" refused="BODY04"}
async function stock(): Task<int32> { return 20; }

export async function remaining(): Task<int32> {
    const pending = stock();
    return await pending;
}
```

```errors
return await pending;
             ^ BODY04 expected ImplicitlyCopyable found Task<int32> This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

```ts {file="stock.ts" call="await remaining()" gives="17"}
async function stock(): Task<int32> { return 20; }

export async function remaining(): Task<int32> {
    const pending = stock();
    const reserved = 3;
    return await move(pending) - reserved;
}
```

A call starts the function immediately. It runs until the first wait, a return or a throw. While the function waits, other work can run on the same thread.

## Catch an error at the wait

A failure inside the body reaches the caller through the task. This also applies when the body throws before its first wait. Put [`try`](../errors/throwing.md) around the wait.

```ts {file="address.ts" call="await destination()" gives='"Ask for an address"'}
async function address(): Task<string> {
    throw new Error("No address");
}

export async function destination(): Task<string> {
    const pending = address();
    try {
        return await move(pending);
    } catch {
        return "Ask for an address";
    }
}
```

An error in an argument happens earlier. In this example the lookup can fail before `format` gets called. The handler covers both the lookup and the wait.

```ts {file="parcel.ts" call="await parcel()" gives='"No such parcel"'}
async function format(name: string): Task<string> {
    return "Parcel for " + name;
}

export async function parcel(): Task<string> {
    const names = ["Ana", "Ben"];
    let index: uint32 = 5;
    try {
        return await format(names[index]);
    } catch {
        return "No such parcel";
    }
}
```

## Keep only a completed calculation

A wait in the right half of an expression can keep the left half alive. An integer read before the wait is independent. Comparing [identities](../ownership/reference.md) needs the original object, so keeping a borrowed object for the comparison fails.

```ts {file="identity.ts" refused="SUSPEND03"}
@reference
class Package {
    id: int32;
    constructor(id: int32) { this.id = id; }
}

async function next(): Task<Package> { return new Package(5); }

export async function same(item: Package): Task<boolean> {
    return item === await next();
}
```

```errors
return item === await next();
       ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits. Write owned<T> for this input. Then the function has the value itself while it waits.
```

If the question is whether the label matches, read its number first. Two different objects can have the same label. For object identity, [give ownership](../ownership/ownership.md) of the input to the task instead.

```ts {file="label.ts" call="await agrees()" gives="true"}
@reference
class Package {
    id: int32;
    constructor(id: int32) { this.id = id; }
}

async function next(): Task<int32> { return 5; }

async function sameNumber(item: Package): Task<boolean> {
    return item.id === await next();
}

export async function agrees(): Task<boolean> {
    return await sameNumber(new Package(5));
}
```

## Wait for work that has no result

A timer is useful for spacing retries. The [Node timer library](../libraries/globals.md) provides `schedulerWait`. It takes a number of milliseconds and returns `Task<void>`. Waiting tells you the timer has ended.

This desk checks for a seat up to three times. The example models a seat that first becomes available on the second check.

```ts {file="desk.ts" call="await reserve()" gives='"Seat 8 on check 2"'}
import { schedulerWait } from "node:timers/promises";

async function freeSeat(attempt: int32): Task<int32 | null> {
    if (attempt < 2) {
        return null;
    }
    return 8;
}

async function pause(): Task<void> {
    await schedulerWait(1);
}

export async function reserve(): Task<string> {
    let attempt = 1;
    while (attempt <= 3) {
        const seat = await freeSeat(attempt);
        if (seat !== null) {
            return `Seat ${seat} on check ${attempt}`;
        }
        if (attempt < 3) {
            await pause();
        }
        attempt += 1;
    }
    return "No seats";
}
```

Every call here waits for the previous one. [Start several tasks](tasks.md) before waiting when the work is independent.
