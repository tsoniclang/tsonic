---
title: "Files, imports and exports"
description: "Give one file a small public interface. Use its functions, constants and types in another file."
spec: ["lld/13-modules.md", "LANGUAGE.md"]
---

## Import a named function

One source file is one module. A package normally keeps its source files in `src`. Save these two files side by side there. The file labels on this page are relative to `src`.

```ts {file="price.ts" project="shop"}
const packing = 20;

export function total(cents: int32): int32 {
    return cents + packing;
}
```

```ts {file="order.ts" project="shop" call="bill()" gives="270"}
import { total } from "./price.ts";

export function bill(): int32 {
    return total(250);
}
```

`export` makes `total` available by name. The constant `packing` stays private to `price.ts`. Importing a Tsonic module runs no statements. Start a program in [`main`](programs.md).

## Choose a path and a local name

`./` starts in the importing file's folder. `../` goes up one folder. A relative path must stay in the same package. An import can give the function a different local name with `as`.

```ts {file="money/rate.ts" project="sale"}
export const percent = 10;
export function discount(cents: int32): int32 {
    return cents * percent / 100;
}
```

```ts {file="orders/sale.ts" project="sale" call="pay()" gives="450"}
import { discount as saving } from "../money/rate.js";

export function pay(): int32 {
    return 500 - saving(500);
}
```

The ending `.js` here names the Tsonic file `rate.ts`. A relative path can also end in `.ts` or leave that part out. Write the file name even when the file is called `index.ts`. An import of a folder does not search it for an index.

## Use a name for the module

An import with `* as` gives a prefix to all exported names. Use it before a dot to name a type or value. Unlike an object, the prefix cannot be stored in a variable or passed as an argument.

```ts {file="units.ts" project="length"}
export type Distance = { metres: int32 };
export const perKilometre = 1000;

export function metres(km: int32): Distance {
    return { metres: km * perKilometre };
}
```

```ts {file="route.ts" project="length" call="length()" gives="3000"}
import * as units from "./units";

export function length(): int32 {
    const trip: units.Distance = units.metres(3);
    return trip.metres;
}
```

## Import only a type

A class supplies both a type and a value for construction. `import type` brings in only the type. This makes the construction below a mistake.

```ts {file="parcel.ts" project="type"}
export class Parcel {
    weight: int32;
    constructor(weight: int32) { this.weight = weight; }
}
```

```ts {file="box.ts" project="type" refused="LINK06"}
import type { Parcel } from "./parcel.ts";

export function pack(): Parcel { return new Parcel(3); }
```

```errors
box.ts:3
export function pack(): Parcel { return new Parcel(3); }
                                            ^ LINK06 "Parcel" Import the value before using it at runtime.
```

Use a regular named import when you need to construct an object. For a function that only reads it, the type is enough. A type-only namespace import restricts all the names under the prefix in the same way.

## Split a packing list into three files

The first file declares the parcel and the second reads one. Only the file that creates a parcel needs the value of the class.

```ts {file="parcel.ts" project="packing"}
export class Parcel {
    name: string;
    weight: int32;

    constructor(name: string, weight: int32) {
        this.name = name;
        this.weight = weight;
    }
}
```

```ts {file="labels.ts" project="packing"}
import type * as boxes from "./parcel.ts";

export function label(box: boxes.Parcel): string {
    return `${box.name} (${box.weight} kg)`;
}
```

```ts {file="packing.ts" project="packing" call="packing()" gives='"Books (3 kg), Pens (1 kg)"'}
import { Parcel } from "./parcel.ts";
import { label } from "./labels.ts";

export function packing(): string {
    const boxes = [new Parcel("Books", 3), new Parcel("Pens", 1)];
    let text = "";
    for (const box of boxes) {
        if (text !== "") text += ", ";
        text += label(box);
    }
    return text;
}
```

Unlike TypeScript, Tsonic has neither default imports nor imports for side effects alone. To give callers one place to import from, [pass names on](reexports.md). A path without `./` or `../` names a [library](packages.md).
