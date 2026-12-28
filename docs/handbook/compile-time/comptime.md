---
title: "Running a calculation in the compiler"
description: "Use `comptime` to require a value during compilation. The compiler checks the calculation and includes its result in the program."
spec: ["GENERICS.md", "lld/07-evaluation.md", "lld/08-failure.md"]
---

## Calculate part of a result

A baker packs twelve rolls in each tray. The tray capacity is independent of today's orders. Only the multiplication by `trays` needs the caller.

```ts {file="trays.ts" call='rolls(5)' gives='60'}
import { comptime } from "lang:comptime";

function capacity(rows: int32, columns: int32): int32 {
    return rows * columns;
}

export function rolls(trays: int32): int32 {
    const perTray = comptime(capacity(3, 4));
    return trays * perTray;
}
```

An ordinary call may have the same result. The difference is that a `comptime` request must succeed before the program can run.

## Keep run-time inputs outside

A parameter supplied by the running program is unavailable to the compiler. This remains true when some callers supply a literal.

```ts {file="input.ts" refused="CONST03"}
import { comptime } from "lang:comptime";

function capacity(rows: int32, columns: int32): int32 {
    return rows * columns;
}

export function rolls(trays: int32): int32 {
    return comptime(capacity(3, 4) * trays);
}
```

```errors
return comptime(capacity(3, 4) * trays);
       ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant.
```

Keep `trays` outside the request as in the first example. An input that must be fixed for each type belongs in a [static parameter](static.md).

## Catch a failure in the calculation

The same operators, order of evaluation, checks and cleanup apply. A reached error that leaves the request becomes a compiler diagnostic.

```ts {file="failure.ts" refused="CONST04"}
import { comptime } from "lang:comptime";

function checkedSize(n: int32): int32 {
    if (n <= 0) {
        throw new Error("Use at least one seat");
    }
    return n;
}

export function seats(): int32 {
    return comptime(checkedSize(0));
}
```

```errors
return comptime(checkedSize(0));
       ^ CONST04 found Throw A required compile-time evaluation failed. Use at least one seat
```

The helper can recover from an expected failure using normal control flow.

```ts {file="recovery.ts" call='seats()' gives='1'}
import { comptime } from "lang:comptime";

function checkedSize(n: int32): int32 {
    if (n <= 0) {
        throw new Error("Use at least one seat");
    }
    return n;
}

function capacity(n: int32): int32 {
    try {
        return checkedSize(n);
    } catch (error) {
        return 1;
    }
}

export function seats(): int32 {
    return comptime(capacity(0));
}
```

## Put the decision inside the request

A request in an unreachable branch still has to succeed. An outer condition governs execution of the resulting program.

```ts {file="branch.ts" refused="CONST04"}
import { comptime } from "lang:comptime";

function fail(): int32 { throw new Error("No capacity"); }

export function seats(): int32 {
    if (false) { return comptime(fail()); }
    return 1;
}
```

```errors
if (false) { return comptime(fail()); }
                    ^ CONST04 found Throw A required compile-time evaluation failed. No capacity
```

A choice inside the request runs only its selected side. Both expressions must still pass type checking.

```ts {file="choice.ts" call='seats()' gives='1'}
import { comptime } from "lang:comptime";

function fail(): int32 { throw new Error("No capacity"); }

export function seats(): int32 {
    return comptime(false ? fail() : 1);
}
```

## Decide what can leave the compiler

Numbers, strings, booleans, absence, regular expressions and records, arrays, lists and value classes made from eligible data can become results. A closed union can carry such a value too. A value class with cleanup or a required finish cannot supply a constant. Objects with identity and values that borrow must also stay out of the result.

```ts {file="map.ts" refused="CONST03"}
import { comptime } from "lang:comptime";

export function count(): uint32 {
    const table = comptime(new Map<string, int32>());
    return table.len();
}
```

```errors
const table = comptime(new Map<string, int32>());
              ^ CONST03 This cannot be worked out while the program is compiled, or the result cannot be a constant.
```

An evaluated function can build temporary data and return an eligible answer. A calculation may change its own temporary data. It cannot depend on the clock, randomness, files or the network. Foreign and unsafe calls are unavailable. The same applies to synchronization, suspension and work on another thread. A result cannot carry a function, map or guard back into the program. Exceeding a [project limit](../command-line/limits.md) stops compilation.

## Prepare a table of delivery charges

Compute the full table before the program starts. The caller still chooses a row at run time. The helper owns the growing list, changes it locally and returns it when complete.

```ts {file="table.ts" call='quote(3)' gives='175'}
import { comptime } from "lang:comptime";

function charge(boxes: int32): int32 {
    if (boxes === 0) { return 0; }
    return 100 + boxes * 25;
}

function build(last: int32): int32[] {
    let amounts: int32[] = [];
    for (let boxes = 0; boxes <= last; boxes++) {
        const cents = charge(boxes);
        amounts.push(cents);
    }
    return move(amounts);
}

function lookup(table: int32[], boxes: uint32): int32 {
    if (boxes >= table.len()) {
        throw new Error("Ask for a large order quote");
    }
    return table[boxes];
}

export function quote(boxes: uint32): int32 {
    const amounts = comptime(build(8));
    return lookup(amounts, boxes);
}
```
