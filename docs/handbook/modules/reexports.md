---
title: "Passing names on"
description: "Give callers one public module while keeping implementations in separate files."
spec: ["lld/13-modules.md"]
---

## Pick the public names

An `export` list can pass on just the names you want callers to see. Use `as` to give one a public name. A re-export alone does not put the name in scope inside the file that passes it on.

```ts {file="tax.ts" project="invoice"}
export const percent = 5;
export function addTax(cents: int32): int32 {
    return cents + cents * percent / 100;
}
```

```ts {file="payments.ts" project="invoice"}
export { addTax as gross } from "./tax.ts";
```

```ts {file="bill.ts" project="invoice" call="amount()" gives="210"}
import { gross } from "./payments.ts";

export function amount(): int32 { return gross(200); }
```

Callers can import `gross` from `payments.ts`. They have to go to `tax.ts` itself for `percent`.

## Pass on both a function and a type

A single list can carry types and values. Write `type` before each type-only name in a mixed list. To pass on only selected types use `export type` with a list in braces.

```ts {file="catalog.ts" project="prices"}
export type Product = { title: string, cents: int32 };
export type Order = { item: Product, count: int32 };
export function cost(order: Order): int32 {
    return order.item.cents * order.count;
}
```

```ts {file="shop.ts" project="prices"}
import { cost, type Order } from "./catalog.ts";
export { cost as total, type Order };
export type { Product } from "./catalog.ts";
```

```ts {file="till.ts" project="prices" call="price()" gives="240"}
import { total, type Product, type Order } from "./shop.ts";

export function price(): int32 {
    const tea: Product = { title: "Tea", cents: 120 };
    const order: Order = { item: tea, count: 2 };
    return total(order);
}
```

## Pass on a type that takes arguments

A type-only import can supply a [type constructor](../generics/type-constructors.md). The alias below takes one type, so it fits `typefn<1>`. No run-time constructor is needed.

```ts {file="batch.ts" project="wrapped"}
export type Batch<T> = { contents: T, count: int32 };
```

```ts {file="warehouse.ts" project="wrapped"}
export type { Batch } from "./batch.ts";
```

```ts {file="tea.ts" project="wrapped" call="size()" gives="4"}
import { typefn } from "lang:comptime";
import type { Batch } from "./warehouse.ts";

type Product<F extends typefn<1>> = F<string>;

export function size(): int32 {
    const tea: Product<Batch> = { contents: "Tea", count: 4 };
    return tea.count;
}
```

## Preserve a name of the language

A re-export of a name from the language keeps its meaning even with another spelling. Here `Prices` still constructs a [map](../collections/maps.md). The caller can pass it to a function asking for `Map`.

```ts {file="names.ts" project="names"}
export { Map as Prices };
```

```ts {file="lookup.ts" project="names" call="price()" gives="120"}
import { Prices } from "./names.ts";

function tea(items: Map<string, int32>): int32 { return items["Tea"]; }

export function price(): int32 {
    let prices = new Prices<string, int32>();
    prices.set("Tea", 120);
    return tea(prices);
}
```

## Pass on a group

A re-export cannot introduce a namespace for a caller. Use the plain star to pass on names and [import with a prefix](imports.md) where needed.

```ts {file="stock.ts" refused="SYN06"}
export * as stationery from "./paper.ts";
```

```errors
export * as stationery from "./paper.ts";
         ^ SYN06 in ModuleList found as This is not part of the language here. A module is no value and has no name for others. Write export * from, or export { a, b } from.
```

`export *` passes on the other module's exports, including any it passes on in turn. Two routes to the same declaration still give one name.

```ts {file="paper.ts" project="paper"}
export const sheets = 500;
```

```ts {file="stock.ts" project="paper"}
export * from "./paper.ts";
```

```ts {file="supplies.ts" project="paper"}
export * from "./paper.ts";
export * from "./stock.ts";
```

```ts {file="order.ts" project="paper" call="reams()" gives="1000"}
import { sheets } from "./supplies.ts";
export function reams(): int32 { return 2 * sheets; }
```

Cycles of re-exports are possible. Every name still needs a declaration. A module prefix from [`import * as`](imports.md) cannot be exported as a value.

## Resolve a clash

If two different declarations give the same name through `*`, Tsonic points out the conflict. Here two shops have different prices.

```ts {file="north.ts" project="shops"}
export const price = 120;
```

```ts {file="south.ts" project="shops"}
export const price = 130;
```

```ts {file="prices.ts" project="shops" refused="BIND01"}
export * from "./north.ts";
export * from "./south.ts";
```

```errors
prices.ts:2
export * from "./south.ts";
^ BIND01 This name is already declared in the same scope, or one assignment writes this place twice. Both modules export price. Say which one is meant, as in export { price } from.
```

A name the module exports explicitly takes precedence over a star export. Here a shop's price gets the name `price`. The other also has an explicit name, `alternate`.

```ts {file="north.ts" project="chosen"}
export const price = 120;
```

```ts {file="south.ts" project="chosen"}
export const price = 130;
```

```ts {file="prices.ts" project="chosen"}
export * from "./north.ts";
export * from "./south.ts";
export { price } from "./north.ts";
export { price as alternate } from "./south.ts";
```

```ts {file="quote.ts" project="chosen" call="difference()" gives="10"}
import { price, alternate } from "./prices.ts";

export function difference(): int32 { return alternate - price; }
```

## Pass on types only

Use `export type *` to pass on types while leaving out functions and constants. A later `export *` does not restore a class constructor that a type-only step left out.

```ts {file="product.ts" project="catalog"}
export type Product = { title: string, price: int32 };
export const tax = 6;
```

```ts {file="catalog.ts" project="catalog"}
export type * from "./product.ts";
```

```ts {file="shelf.ts" project="catalog" call="label()" gives='"Tea 60"'}
import type { Product } from "./catalog.ts";

export function label(): string {
    const tea: Product = { title: "Tea", price: 60 };
    return `${tea.title} ${tea.price}`;
}
```

Stars work for source modules, including installed Tsonic packages. A target can describe an outside module one name at a time. For those modules, list the names explicitly.
