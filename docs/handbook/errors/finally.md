---
title: "Doing work on every exit"
description: "Use finally to restore a setting, record an attempt or release a resource even when a calculation fails."
spec: ["RESOURCES.md"]
---

## Count every attempt

Put the work that must happen after the attempt in `finally`. Here both returns go through the same increment. The function borrows `count` for changes with [`mut`](../ownership/ownership.md).

```ts {file="lookup.ts" call="visits()" gives="2"}
function find(index: uint32, count: mut<int32>): string {
    const aisle = ["B", "C"];
    try {
        return aisle[index];
    } catch {
        return "unknown";
    } finally {
        count += 1;
    }
}

export function visits(): int32 {
    let count = 0;
    find(1, count);
    find(9, count);
    return count;
}
```

If the lookup succeeds, the `try` chooses the result. If it fails, the `catch` chooses it. The caller receives that result after `finally` ends. A `finally` also runs when execution reaches the end of the block without a return.

## Restore a setting and pass the error on

Leave out `catch` to let the caller handle an error. This function temporarily silences notifications. The caller gets the original setting back even when the import stops with an error.

```ts {file="import.ts" call="alertsAfterFailure()" gives="true"}
function importRows(alerts: mut<boolean>): void {
    const previous = alerts;
    alerts = false;
    try {
        throw new Error("No header");
    } finally {
        alerts = previous;
    }
}

export function alertsAfterFailure(): boolean {
    let enabled = true;
    try {
        importRows(enabled);
    } catch {
        return enabled;
    }
    return false;
}
```

## Keep the chosen result

The program evaluates a return expression before entering `finally`. Changing a local number afterwards leaves the chosen number alone.

```ts {file="credit.ts" call="credit()" gives="15"}
export function credit(): int32 {
    let balance = 15;
    try {
        return balance;
    } finally {
        balance = 0;
    }
}
```

A [returned borrow](../ownership/returns.md) still needs its original value while the return waits. This function promises to lend out `price`, then tries to change it too soon.

```ts {file="price.ts" refused="LOAN02"}
export function priceOf(price: mut<int32>): borrow<int32> {
    try {
        return price;
    } finally {
        price = 0;
    }
}
```

```errors
price = 0;
^ LOAN02 This access conflicts with a loan that is still live.
```

To keep the old price and reset the original, return a number by value. That is how `credit` keeps its balance.

## Avoid hiding a failure

A `return`, `break` or `continue` cannot leave `finally` (`FINALLY01`). For example, a `return 0;` in a `finally` block would hide a missing rate and make the shipment look free. Choose the fallback in `catch` instead.

```ts {file="charge.ts" call="charge()" gives="0"}
export function charge(): int32 {
    try {
        throw new Error("Missing rate");
    } catch {
        return 0;
    }
}
```

A loop inside `finally` can still use `break` and `continue` to control that loop. A function defined inside `finally` can return to its own caller.

A sequence can `yield` in `try` or `catch`. In `finally`, both `yield` and `yield*` are refused (`FINALLY02`), even on an unreachable path. Cleanup can still `await` when it cannot run during close.

An error thrown in `finally` replaces a waiting error or result. The matching `catch` protects only the `try` block, so a handler further out receives the new error. See [how the program releases a discarded result](release-order.md).

## Count every line the reader inspects

A `continue` leaves the block to begin another iteration. A `break` leaves the loop. Both run `finally` on the way out. In this reader a negative quantity means a correction to skip and zero ends the batch.

```ts {file="batch.ts" call="readBatch()" gives='"3 lines, 1 accepted, 8 units"'}
function summary(lines: int32, accepted: int32, units: int32): string {
    return `${lines} lines, ${accepted} accepted, ${units} units`;
}

export function readBatch(): string {
    const quantities = [8, -4, 0, 20];
    let lines = 0;
    let accepted = 0;
    let units = 0;

    for (const quantity of quantities) {
        try {
            if (quantity < 0) {
                continue;
            }
            if (quantity === 0) {
                break;
            }
            units += quantity;
            accepted += 1;
        } finally {
            lines += 1;
        }
    }
    return summary(lines, accepted, units);
}
```

The first line reaches the end of `try`. The correction and the end marker leave it early. Each adds one to `lines`. The final quantity never enters the loop body.
