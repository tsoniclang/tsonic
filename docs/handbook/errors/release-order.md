---
title: "The order of release"
description: "Follow the order in which locals, arguments, fields and elements leave a program. See what a handler can still observe when cleanup fails."
spec: ["RESOURCES.md", "../../compilers/shared/design/HLD.md"]
---

## Release the last owner first

When leaving a block, the program releases the values it still owns in reverse order of declaration. This example records the room numbers in the order their passes expire. A [shared counter](../concurrency/shared.md) lets both passes write into one log. All the work here takes place on one thread. Room 2 closes first, then room 1, so appending the two digits gives 21.

```ts {file="passes.ts" call="closeRooms()" gives="21"}
import { drop } from "lang:classes";
import { Rc } from "common:rc";
import { Atomic } from "common:atomic";

type Log = Rc<Atomic<int32>>;

class Pass {
    room: int32;
    log: Log;
    constructor(room: int32, log: Log) {
        this.room = room;
        this.log = log.clone();
    }

    @drop
    close(this: mut<Pass>): void {
        const last = this.log.value.load();
        this.log.value.store(10 * last + this.room);
    }
}

export function closeRooms(): int32 {
    const log = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    {
        const first = new Pass(1, log);
        const second = new Pass(2, log);
    }
    return log.value.load();
}
```

An inner scope ends before an outer one. A loop jump only ends the scopes it leaves. A [move](../ownership/ownership.md) transfers the obligation to release the value.

## Replace a value

Assignment first makes the new value. Once that succeeds it releases the old value and installs the new one. It keeps the variable in its original position in the release order.

```ts {file="labels.ts" call="label()" gives='"Keep"'}
function replacement(): string {
    throw new Error("No paper");
}

export function label(): string {
    let text = "Keep";
    try {
        text = replacement();
    } catch {
        return text;
    }
    return "Updated";
}
```

A call prepares its arguments from left to right. If a later one throws, the call never starts. The program releases any values it already took in reverse order. A moved input stays moved. If the call does start, the receiving function takes responsibility for the arguments it owns, even when it throws.

## Release the parts of a value

The [`@drop` method](cleanup.md) runs before the fields. An object releases fields in reverse declaration order. A union releases the alternative that is actually there.

| Value or operation | Order |
| --- | --- |
| Fixed array or list | Last element to first |
| Map | Last inserted entry to first, value before key |
| Clear a list or map | The same order as releasing the whole collection |
| Shrink a list | Last element down to the new length |
| Replace a list item or map entry | Release the old value and keep its place |
| Remove an item and return it | The caller takes it over |
| Function with owned captures | Last value acquired to first |

Removing and reinserting a map key puts it last. Growing a list leaves the existing items alive. A temporary nobody takes lasts to the end of the full expression, including when that expression is the condition of a loop. The last temporary acquired goes first.

Releasing recursive data through fields and lists does not need a deeper native stack for each link. A `@drop` method that ends another owner makes a nested call for each level, and so do `Rc`, `Arc` and `Map` from the library. A chain of very many `Rc` values can reach the stack limit when it is released. Closing a chain of tasks waiting on one another does make nested calls and can reach the stack limit.

## Catch an error from closing a task

The next examples use [immediate close](../mojo/limits.md#wait-for-work-and-handle-errors). With [deferred cleanup](../javascript/limits.md#work-with-promises-and-async-generators), an error path can release the result later, after the other owners in this block. To order that cleanup explicitly, await the task. A [call as a statement](../concurrency/tasks.md#run-work-in-the-background) transfers ownership to the background.

A [task](../concurrency/async.md) can be waiting when its owner goes away. Closing it runs its `finally`. If that throws, the remaining releases still happen. The last error replaces any earlier error on the way to the handler. Here [`schedulerWait`](../libraries/globals.md#wait-between-attempts) keeps each task pending until a later turn.

```ts {file="cancel.ts" target="mojo" call="lastError()" gives='"first"'}
import { schedulerWait } from "node:timers/promises";

async function upload(name: string): Task<void> {
    try {
        await schedulerWait(1);
    } finally {
        throw new Error(name);
    }
}

export function lastError(): string {
    try {
        const first = upload("first");
        const second = upload("second");
        throw new Error("stop");
    } catch (error) {
        return error.message;
    }
}
```

The second upload closes first, replacing `stop` with `second`. The first upload closes last. Its message reaches the handler. The same rule applies to a [sequence](../concurrency/sequences.md).

Replacement also finishes before an error from cleanup reaches the handler. The old task has gone and the handler finds `null`. After a failed release during a clear, the collection is empty.

```ts {file="replace.ts" target="mojo" call="cancel()" gives="true"}
import { schedulerWait } from "node:timers/promises";

async function send(): Task<void> {
    try {
        await schedulerWait(1);
    } finally {
        throw new Error("Incomplete");
    }
}

export function cancel(): boolean {
    let pending: Task<void> | null = send();
    try {
        pending = null;
    } catch {
        return pending === null;
    }
    return false;
}
```

The same rule applies to a shorter list after `resize`. Here the last [shared owner](../concurrency/shared.md) of a pending task goes away. Even when that task throws during close, the handler sees the requested length. The extra argument gives `resize` a value to copy if it needs to grow the list.

```ts {file="shrink.ts" target="mojo" call="left()" gives="1"}
import { Rc } from "common:rc";
import { schedulerWait } from "node:timers/promises";

async function send(): Task<void> {
    try {
        await schedulerWait(1);
    } finally {
        throw new Error("Cancelled");
    }
}

export function left(): uint32 {
    const first = new Rc<Task<void>>(schedulerWait(1));
    let work: Rc<Task<void>>[] = [
        first.clone(), new Rc<Task<void>>(send())
    ];
    try {
        work.resize(1, first);
    } catch {
        return work.len();
    }
    return 0;
}
```

A `return` first prepares a result. If a release fails on the way out or [`finally`](finally.md) chooses another exit, the program releases the discarded result too. It refuses to abandon a result that [must be finished](finish.md).

## Count the parts a constructor installed

A failed constructor only releases fields it has installed, last installed first. As soon as all fields are present, the object has its ordinary cleanup, even if a later check fails.

Even after setting the last field, a constructor must give `this` to its caller. Moving it to another owner inside the constructor is a mistake.

```ts {file="handoff.ts" refused="FIELD03"}
class Parcel {
    weight: int32;
    constructor(weight: int32) {
        this.weight = weight;
        send(move(this));
    }
}

function send(parcel: owned<Parcel>): void {}
```

```errors
send(move(this));
          ^ FIELD03 The receiver is unavailable or would escape before initialization.
```

Give the parcel away after the constructor returns. To move out just one field later, follow the [partial move rules](../ownership/partial.md). A read-only field cannot be taken that way.

```ts {file="parcel.ts" call="post()" gives="5"}
class Parcel {
    weight: int32;
    constructor(weight: int32) { this.weight = weight; }
}

function send(parcel: owned<Parcel>): int32 { return parcel.weight; }

export function post(): int32 {
    const ready = new Parcel(5);
    return send(move(ready));
}
```

## Watch the cleanup of an incomplete scanner

In this example, building the scanner takes one power supply. The supply records 1 on release. A complete scanner records 2 before the supply goes. A failed test before the serial number is installed leaves only the power supply to release.

```ts {file="scanner.ts" call="[inspect(false), inspect(true)]" gives="[1, 21]"}
import { drop } from "lang:classes";
import { Rc } from "common:rc";
import { Atomic } from "common:atomic";

type Log = Rc<Atomic<int32>>;

class Power {
    log: Log;
    constructor(log: Log) { this.log = log.clone(); }

    @drop
    off(this: mut<Power>): void {
        const cell = this.log.value.load();
        this.log.value.store(cell * 10 + 1);
    }
}

class Scanner {
    power: Power;
    serial: int32;

    constructor(log: Log, numbered: boolean) {
        this.power = new Power(log);
        if (!numbered) {
            throw new Error("No number");
        }
        this.serial = 120;
        throw new Error("Test failed");
    }

    @drop
    stop(this: mut<Scanner>): void {
        this.power.log.value.store(2);
    }
}

export function inspect(numbered: boolean): int32 {
    const log = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    try {
        const scanner = new Scanner(log, numbered);
    } catch {
        return log.value.load();
    }
    return 0;
}
```

The second inspection fails after assigning `serial`. It runs `stop` and then `off`, giving 21.
