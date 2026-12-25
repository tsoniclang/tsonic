---
title: "Files, imports and exports"
description: "Give one file a small public interface. Use its functions, constants and types in another file."
spec: ["lld/13-modules.md", "LANGUAGE.md"]
---

## Choose an exported name

A default export gives an unnamed choice to an importer. Tsonic requires each exported declaration to have a name.

```ts {file="charge.ts" refused="SYN06"}
const charge = 20;
export default charge;
```

```errors
export default charge;
       ^ SYN06 in Declaration found default This is not part of the language here. There is no export or import without a name. Write the name in braces, as in export { name } and import { name } from.
```

A default import has no corresponding declaration here.

```ts {file="bill.ts" refused="SYN06"}
import charge from "./charge.ts";
```

```errors
import charge from "./charge.ts";
       ^ SYN06 in ModuleList found charge This is not part of the language here. There is no export or import without a name. Write the name in braces, as in export { name } and import { name } from.
```

Use a named export and braces at the import. This example also gives the function a name so another program can call it.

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

Quoted paths follow the [string rules](../basics/strings.md). The ending `.js` here names the Tsonic file `rate.ts`. A relative path can also end in `.ts` or leave that part out. Write the file name even when the file is called `index.ts`. An import of a folder does not search it for an index.

## Import before running the program

An import that only asks the other file to run has no meaning here.

```ts {file="startup.ts" refused="SYN06"}
import "./price.ts";
```

```errors
import "./price.ts";
       ^ SYN06 in ModuleList found String This is not part of the language here. There is no export or import without a name. Write the name in braces, as in export { name } and import { name } from.
```

A dynamic import asks for a module while the program is running. The compiler needs the complete set of modules when it checks the program.

```ts {file="late.ts" refused="SYN06 SYN06"}
const prices = import("./price.ts");
```

```errors
const prices = import("./price.ts");
               ^ SYN06 in Expression found import This is not part of the language here.
const prices = import("./price.ts");
                     ^ SYN06 in ModuleList found ( This is not part of the language here. There is no export or import without a name. Write the name in braces, as in export { name } and import { name } from.
```

Put the import at the start of the module and call the function where the work belongs. To group names, give one module a local prefix. A TypeScript `namespace` declaration cannot do that here.

```ts {file="units.ts" refused="SYN06"}
namespace Units {}
```

```errors
namespace Units {}
^ SYN06 in Declaration found namespace This is not part of the language here. There are no namespaces. Each file is a module, and import * as name gives all its names.
```

## Use a name for the module

An import with `* as` gives a prefix to all exported names. Use it before a dot to name a type or value. Unlike an object, the prefix cannot be stored in a variable or passed as an argument.

```ts {file="units.ts" project="length"}
export const perKilometre = 1000;
export class Distance {
    readonly metres: int32;
    constructor(km: int32) { this.metres = km * perKilometre; }
}
```

```ts {file="route.ts" project="length" call="length()" gives="3000"}
import * as units from "./units";

export function length(): int32 {
    const trip: units.Distance = new units.Distance(3);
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

## Import a type that takes arguments

A type-only import can supply a [type constructor](../generics/type-constructors.md). The alias below takes one type, so it fits `typefn<1>`. No run-time constructor is needed.

```ts {file="batch.ts" project="wrapped"}
export type Batch<T> = { contents: T, count: int32 };
```

```ts {file="tea.ts" project="wrapped" call="size()" gives="4"}
import type { Batch } from "./batch.ts";

type Product<F extends typefn<1>> = F<string>;

export function size(): int32 {
    const tea: Product<Batch> = { contents: "Tea", count: 4 };
    return tea.count;
}
```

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

To give callers one place to import from, [pass names on](reexports.md). A path without `./` or `../` names a [library](packages.md).
