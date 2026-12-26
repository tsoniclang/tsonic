---
title: "Throwing and catching"
description: "Throw an error when a function cannot do its job. Catch it where the program can decide what to do next."
spec: ["lld/08-failure.md", "RESOURCES.md", "LANGUAGE.md"]
---

## Stop a calculation

A box holds twelve bottles. An order must contain at least one bottle. Use `throw` to stop before calculating the number of boxes for an invalid order.

```ts {file="boxes.ts" call="boxes(0)" throws="Order at least one bottle"}
export function boxes(bottles: int32): int32 {
    if (bottles < 1) {
        throw new Error("Order at least one bottle");
    }
    return 1 + (bottles - 1) / 12;
}
```

`new Error(text)` takes one string. Creating the error does not stop the calculation. The `throw` statement does. When `boxes` throws, its caller gets no box count.

TypeScript lets you throw a string, a number or an object. Tsonic requires an `Error`.

```ts {file="label.ts" refused="BODY02"}
export function label(name: string): string {
    if (name === "") { throw "Missing recipient"; }
    return name;
}
```

```errors
if (name === "") { throw "Missing recipient"; }
                         ^ BODY02 expected Error found string The value does not have the type that this place asks for.
```

Wrap the message in `new Error(...)`. A valid name reaches the return statement.

```ts {file="label.ts" call='label("Ada")' gives='"Ada"'}
export function label(name: string): string {
    if (name === "") {
        throw new Error("Missing recipient");
    }
    return name;
}
```

## Show the message to the caller

`error.message` gives the message itself. The `Error:` prefix in an uncaught
error report and the platform stack trace are separate from that string.

Put the operations that might fail inside `try`. If a call throws, the rest of that block is skipped. The nearest enclosing `catch` receives the error, even if the throw happens several calls away.

```ts {file="notice.ts" call='notice("")' gives='"Cannot print. Missing recipient"'}
function label(name: string): string {
    if (name === "") {
        throw new Error("Missing recipient");
    }
    return name;
}

export function notice(name: string): string {
    try {
        const recipient = label(name);
        return "Printing for " + recipient;
    } catch (error) {
        return "Cannot print. " + error.message;
    }
}
```

The name `error` belongs to the `catch` block. It owns the `Error`. Its only field, `message`, is read-only. The string you read is yours to keep after the block ends.

## Use a default when the message does not matter

A failed operation such as an array access outside the bounds also throws an `Error`. If all you need is a fallback, leave out the name and the parentheses.

```ts {file="delivery.ts" call="delivery(4)" gives='"Ask at the counter"'}
export function delivery(zone: uint32): string {
    const days = ["Monday", "Wednesday", "Friday"];
    try {
        return days[zone];
    } catch {
        return "Ask at the counter";
    }
}
```

Keep the `try` small. Here the only operation that can fail is the lookup. If you expect an unknown zone as part of normal service, you can check the index first and [return a missing result](results.md).

A `try` needs at least one of `catch` and [`finally`](finally.md). Write both when the program needs to handle a failure and also do something on every exit.

## Pass an error on

A handler can do some work and let an outer handler deal with the failure. Throwing a named error transfers ownership. This version forgets to transfer it.

```ts {file="retry.ts" refused="BODY04"}
export function load(index: uint32): string {
    const labels = ["Box A", "Box B"];
    try {
        return labels[index];
    } catch (error) {
        throw error;
    }
}
```

```errors
throw error;
      ^ BODY04 expected ImplicitlyCopyable found Error This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away. A return does not do that by itself either.
```

Use `throw move(error)` to pass the same error on. The handler that throws it cannot catch it again. Here the caller gets both the original message and a count of the failed attempts.

```ts {file="retry.ts" call="report(7)" gives='"1 failed. The index is out of range"'}
function load(index: uint32, failures: mut<int32>): string {
    const labels = ["Box A", "Box B"];
    try {
        return labels[index];
    } catch (error) {
        failures += 1;
        throw move(error);
    }
}

export function report(index: uint32): string {
    let failures = 0;
    try {
        return load(index, failures);
    } catch (error) {
        return `${failures} failed. ${error.message}`;
    }
}
```

The increment survives the throw. An error does not undo changes to a `mut` input. Before entering the outer handler, the program [releases the values](release-order.md) still owned by each scope it leaves.

## Add context to an error

Read the original text and make a new error to say which operation failed. If no handler catches it, the error leaves the function.

```ts {file="packing.ts" call="perBox(48, 0)" throws="Packing plan. Division by zero"}
export function perBox(bottles: int32, boxes: int32): int32 {
    try {
        return bottles / boxes;
    } catch (error) {
        throw new Error("Packing plan. " + error.message);
    }
}
```

A handler can catch [ordinary operation failures](fallible.md). It cannot guarantee recovery if the process runs out of memory or stack space.

If an error reaches the end of `main` with no handler, the program stops. The [target](../reference/targets.md) controls how it reports the error.

## Keep processing the other orders

Put the handler inside the loop so it covers one order at a time. Keep both the successful results and the reasons for rejection. A handler outside the loop would leave the loop at the first rejected order.

```ts {file="orders.ts" call="pack()" gives='"1: 2 boxes; 2: Empty order; 3: 1 box; 4: 3 boxes;"'}
function boxCount(bottles: int32): int32 {
    if (bottles < 1) {
        throw new Error("Empty order");
    }
    return 1 + (bottles - 1) / 12;
}

function packingLabel(count: int32): string {
    if (count === 1) { return "1 box"; }
    return `${count} boxes`;
}

export function pack(): string {
    const orders = [24, 0, 9, 30];
    let report = "";
    let number = 0;
    for (const bottles of orders) {
        number += 1;
        if (number > 1) { report += " "; }
        try {
            const count = boxCount(bottles);
            report += `${number}: ${packingLabel(count)};`;
        } catch (error) {
            report += `${number}: ${error.message};`;
        }
    }
    return report;
}
```

The second call of `boxCount` throws before `packingLabel` runs. The handler adds `2: Empty order;` to the report. The loop then takes the order for nine bottles.
