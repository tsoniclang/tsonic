---
title: "Automatic cleanup with @drop"
description: "Give a class one action to run when its value ends. The compiler runs that action on every ordinary way out, including errors."
spec: ["RESOURCES.md", "lld/03-ownership.md", "lld/08-failure.md", "lld/09-concurrency.md"]
---

## Return a permit

A permit reduces the number of available places by one. When its owner leaves the block, return that place. Write the action as a method with `@drop` above it.

```ts {file="permit.ts" call="available()" gives="4"}
import { drop } from "lang:classes";

class Permit {
    free: mut<int32>;
    constructor(free: mut<int32>) {
        free -= 1;
        this.free = free;
    }

    @drop
    release(this: mut<Permit>): void {
        this.free += 1;
    }
}

export function available(): int32 {
    let places = 4;
    {
        const pass = new Permit(places);
    }
    return places;
}
```

The field `free` [borrows](../ownership/views.md) the caller's number for changes. The method needs that number when the inner block ends, so the borrow lasts until then. `places` is available again on the return line.

The lifetime of `pass` has a known end. The same action runs if a `return`, a jump out of the block or a [throw](throwing.md) ends its life.

## Keep the backing value through cleanup

An [arrow that owns a capture](../ownership/move-closures.md) can hold a view. Here the arrow owns the permit. Releasing the arrow releases the permit, which still needs write access to `places`. A read before that release would compete with the permit.

```ts {file="still-held.ts" refused="LOAN02"}
import { drop } from "lang:classes";

class Permit {
    free: mut<int32>;
    constructor(free: mut<int32>) {
        free -= 1;
        this.free = free;
    }
    @drop release(this: mut<Permit>): void { this.free += 1; }
}

export function early(): int32 {
    let places = 4;
    const permit = new Permit(places);
    const check = move((): int32 => permit.free);
    return places;
}
```

```errors
return places;
^ LOAN02 This access conflicts with a loan that is still live.
```

Put the arrow in a smaller block. The compiler releases it on leaving that block, even if nobody calls it.

```ts {file="released.ts" call="free()" gives="4"}
import { drop } from "lang:classes";

class Permit {
    free: mut<int32>;
    constructor(free: mut<int32>) {
        free -= 1;
        this.free = free;
    }
    @drop release(this: mut<Permit>): void { this.free += 1; }
}

export function free(): int32 {
    let places = 4;
    {
        const permit = new Permit(places);
        const check = move((): int32 => permit.free);
    }
    return places;
}
```

## Let the compiler call the method

The method can have any name. A class has at most one. Its only input is the object itself, with permission to change it. It returns `void`, has no type parameters and cannot wait for a task. Trying to call it yourself could release the same permit twice.

```ts {file="permit.ts" refused="DROP02"}
import { drop } from "lang:classes";

class Permit {
    @drop release(this: mut<Permit>): void {}
}

export function close(): void {
    let pass = new Permit();
    pass.release();
}
```

```errors
pass.release();
     ^ DROP02 A drop method is invoked by cleanup and cannot be called directly.
```

Use an inner block as in `available` to release a permit early. [Moving](../ownership/ownership.md) the permit instead transfers the cleanup to its new owner.

## Handle a possible failure inside the method

Here `total / count` could divide by zero. An error from an operation in the method or a function it calls must be handled inside the method.

```ts {file="average.ts" refused="DROP03"}
import { drop } from "lang:classes";

export class Sample {
    count: int32;
    constructor(count: int32) { this.count = count; }

    @drop
    report(this: mut<Sample>): void {
        const total = 120;
        const mean = total / this.count;
    }
}
```

```errors
report(this: mut<Sample>): void {
                                ^ DROP03 A drop method must keep its receiver intact and prevent errors from escaping.
```

Choose a valid fallback. In this example an empty sample counts as zero. For a result the caller must decide, use [`@finish`](finish.md).

```ts {file="average.ts" call="[average(0), average(3)]" gives="[0, 40]"}
import { drop } from "lang:classes";

class Sample {
    count: int32;
    result: mut<int32>;
    constructor(count: int32, result: mut<int32>) {
        this.count = count;
        this.result = result;
    }

    @drop
    report(this: mut<Sample>): void {
        try {
            this.result = 120 / this.count;
        } catch {
            this.result = 0;
        }
    }
}

export function average(count: int32): int32 {
    let result = -1;
    { const sample = new Sample(count, result); }
    return result;
}
```

The compiler checks the method even if nobody constructs the class. On targets with immediate close, a [failure from closing an owned task](release-order.md) during automatic cleanup can still reach the caller. A [background call](../concurrency/tasks.md#run-work-in-the-background) owns its own outcome.

## Keep the receiver intact

A call through an arrow cannot replace the object whose cleanup is already running. Replacing it would ask for cleanup of that same object again.

```ts {file="receiver.ts" refused="DROP03 DROP03"}
import { drop } from "lang:classes";

class Meter {
    used: int32;
    constructor() { this.used = 0; }

    @drop release(this: mut<Meter>): void {
        let clear = (): void => { reset(this); };
        clear();
    }
}

function reset(meter: mut<Meter>): void {
    meter = new Meter();
}
```

```errors
@drop release(this: mut<Meter>): void {
                                      ^ DROP03 A drop method must keep its receiver intact and prevent errors from escaping.
let clear = (): void => { reset(this); };
            ^ DROP03 A drop method must keep its receiver intact and prevent errors from escaping.
```

Change just the relevant field inside the method, as `release` in the permit example changes the count. There is no need to make a replacement object.

## Let fields release themselves

An object that owns another object already releases that field. Add a method only when the enclosing object also needs an action. Its method runs first, with all its fields present. Keep them present for their own cleanup. The method must never move out or replace the whole object, even through a helper.

In this example a print job holds a printer while it runs. Its `Printer` field borrows the flag and clears it when the job ends. `PrintJob` needs no method to do that.

```ts {file="print.ts" call="[readyAfter(3), readyAfter(0)]" gives="[true, true]"}
import { drop } from "lang:classes";

class Printer {
    busy: mut<boolean>;

    constructor(busy: mut<boolean>) {
        busy = true;
        this.busy = busy;
    }

    @drop
    disconnect(this: mut<Printer>): void {
        this.busy = false;
    }
}

class PrintJob {
    printer: Printer;

    constructor(busy: mut<boolean>) {
        this.printer = new Printer(busy);
    }
}

function print(busy: mut<boolean>, pages: int32): void {
    const job = new PrintJob(busy);
    if (pages < 1) { throw new Error("No pages"); }
}

export function readyAfter(pages: int32): boolean {
    let busy = false;
    try {
        print(busy, pages);
    } catch {
        return !busy;
    }
    return !busy;
}
```

If the print request fails, `print` releases the job before the caller enters `catch`. The handler finds the printer free. See [the order of release](release-order.md) for objects with several fields.
