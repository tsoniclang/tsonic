---
title: "Choosing a case with switch"
description: "A `switch` compares one value with several cases. The first matching case runs, and each case ends on its own."
spec: ["lld/20-records-and-patterns.md", "lld/04-unions.md", "lld/02-functions.md"]
---

## Group values with the same result

A case with no statements shares the body of the next case. Write `default` last to cover every other value.

```ts {file="status.ts" call='[status(200),status(204),status(-1),status(500)]' gives='["ok","ok","offline","error"]'}
const missing: int32 = 404;

export function status(code: int32): string {
    switch (code) {
        case 200:
        case 204: return "ok";
        case -1: return "offline";
        case missing: return "missing";
        default: return "error";
    }
}
```

Here the client uses `-1` when it cannot reach the service. The named constant `missing` matches 404.

Numbers and strings used as cases must be known at compile time and fit the comparison type. Value cases need a default even for a small integer. Repeating a value, including `0.0` and `-0.0`, or testing for NaN gives `SWITCH02`.

## Let a case end on its own

Unlike TypeScript, execution stops at the next case even without `return`. A bare `break` at this level is an error.

```ts {file="stop.ts" refused="SWITCH03"}
export function fee(code: string): int32 {
    let cents = 0;
    switch (code) {
        case "rush": cents = 50; break;
        default: cents = 10;
    }
    return cents;
}
```

```errors
case "rush": cents = 50; break;
                         ^ SWITCH03 A case ends by itself, so leave break out. To end a loop around the switch, give the loop a label and name it: `break rows;`.
```

Leave out `break`. Each body has its own local scope. A final case needs a body. An explicit empty block counts.

```ts {file="fee.ts" call='fee("rush")' gives='50'}
export function fee(code: string): int32 {
    let cents = 0;
    switch (code) {
        case "rush": cents = 50;
        default: cents = 10;
    }
    return cents;
}
```

## Cover all the types

Use `is<T>` without parentheses for a type case. Write `null` for absence. The compiler points out a missing member if you leave it uncovered.

```ts {file="incomplete.ts" refused="SWITCH01"}
function text(value: int32 | string | null): string {
    switch (value) {
        case is<int32>: return `${value}`;
        case is<string>: return value;
    }
}
```

```errors
switch (value) {
        ^ SWITCH01 "null" No case takes this type. Add one for it, or default.
```

The missing case is `null`. With all three covered, adding a default would leave it unreachable.

```ts {file="complete.ts" call='text()' gives='"pending"'}
function show(value: int32 | string | null): string {
    switch (value) {
        case null: return "pending";
        case is<int32>: return `${value}`;
        case is<string>: return value;
    }
}

export function text(): string { return show(null); }
```

## Match fields

A `has` case takes the still possible types that have those public fields. Put the specific cases first. A case matched by an earlier one is unreachable.

```ts {file="order.ts" call='order()' gives='"paid"'}
import { has } from "lang:comptime";

type Order = { id: int32, paid: boolean } | { id: int32 } | null;

function state(order: Order): string {
    switch (order) {
        case is<{ id: int32 }>: return "new";
        case has<{ paid: boolean }>: return order.paid ? "paid" : "open";
        case null: return "missing";
    }
}

export function order(): string {
    return state({ id: 1, paid: true });
}
```

Use a variable, a field or an element with a known index for a type switch. A switch with only value cases can take a computed expression directly. Either form evaluates the input once.

## Mix absence and text

Handle `null` first so that only the text type remains for a string comparison.

```ts {file="mixed.ts" call='colour()' gives='"red"'}
function light(state: string | null): string {
    switch (state) {
        case null: return "off";
        case "stop": return "red";
        default: return "green";
    }
}

export function colour(): string { return light("stop"); }
```

A generic type usually needs a default unless the cases cover its entire [numeric bound](../generics/numbers.md). To leave a surrounding loop use a [label](labels.md).

## Route a delivery request

A shop has three ways to hand over an order. Each needs different information. The type of the request determines which fields are available to its case.

```ts {file="route.ts" call="schedule()" gives='"desk 3, walk to Mill Road, van 7"'}
type Pickup = { desk: int32 };
type Local = { street: string };
type Freight = { van: int32, weight: int32 };
type Request = Pickup | Local | Freight;

function route(order: Request): string {
    switch (order) {
        case is<Pickup>:
            return `desk ${order.desk}`;
        case is<Local>:
            return "walk to " + order.street;
        case is<Freight>:
            if (order.weight > 100) {
                return "book a truck";
            }
            return `van ${order.van}`;
    }
}

export function schedule(): string {
    const first = route({ desk: 3 });
    const second = route({ street: "Mill Road" });
    const third = route({ van: 7, weight: 40 });
    return first + ", " +
        second + ", " +
        third;
}
```
