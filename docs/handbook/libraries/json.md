---
title: "Reading and writing JSON"
description: "Install @tsonic/json to read a document into a Tsonic type and to turn a typed value back into text."
spec: ["lld/16-our-libraries.md", "lld/20-records-and-patterns.md", "lld/13-modules.md"]
---

## Read an object

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

JSON is a separate [library](../modules/packages.md). Install it in the package that imports it.

```sh
npm install @tsonic/json
```

All four targets use the same import. For JavaScript and Mojo the npm
step installs the library. For C# add the native project and restore.

```sh
dotnet add reference node_modules/@tsonic/json/json.csproj
dotnet restore
```

For Rust add the installed crate by path and fetch its dependencies.

```sh
cargo add --path node_modules/@tsonic/json
cargo fetch
```

Choose the expected type before reading. `parse<Order>` reads a JSON object and checks that its fields have the right types. No cast is necessary.

```ts {file="order.ts" call="total()" gives="360"}
import { parse } from "@tsonic/json";

type Order = { item: string, price: int32, quantity: int32 };

export function total(): int32 {
    const order = parse<Order>('{"item":"Rice","price":120,"quantity":3}');
    return order.price * order.quantity;
}
```

## Keep large integers exact

An integer field needs a whole number in the range of its type. The library reads digits directly, so a 64-bit identifier can survive a trip through text without losing precision.

```ts {file="identifier.ts" call="ticket()" gives='"9007199254740993"'}
import { parse, stringify } from "@tsonic/json";

export function ticket(): string {
    const id = parse<int64>("9007199254740993");
    return stringify<int64>(id);
}
```

A decimal fraction or an exponent in the input needs a floating-point type. Writing a nonfinite floating-point value throws.

## Choose what to keep

An absent [nullable field](../basics/absence.md) becomes `null`. Any other field of the requested record is required. The parser validates the whole document before calling any constructor. It skips extra fields when building the result. Duplicate names, invalid escapes and trailing text are errors even when you only want part of a document.

```ts {file="contact.ts" prints='{\n  "name": "Noor",\n  "phone": null\n}\n'}
import { parse, stringify } from "@tsonic/json";
import { console } from "js:globals";

type Contact = { name: string, phone: string | null };

export function main(): void {
    const person = parse<Contact>('{"name":"Noor","age":41}');
    console.log(stringify<Contact>(person, 2));
}
```

The second argument of `stringify` gives the spaces per level. Leaving it out gives compact text. Writing borrows the value. It stays available for another use.

## Read lists, arrays and maps

A list uses a JSON array. A fixed array also checks the number of elements. A map with text keys uses a JSON object. A map with integer or boolean keys uses an array of key and value pairs. Map keys must be unique.

```ts {file="prices.ts" call="sum()" gives="200"}
import { parse } from "@tsonic/json";

export function sum(): int32 {
    const prices = parse<int32[2]>("[80,120]");
    return prices[0] + prices[1];
}
```

```ts {file="labels.ts" prints='[[2,"Rice"],[5,"Tea"]]\n'}
import { parse, stringify } from "@tsonic/json";
import { console } from "js:globals";

export function main(): void {
    const labels = parse<Map<int32, string>>('[[2,"Rice"],[5,"Tea"]]');
    console.log(stringify<Map<int32, string>>(labels));
}
```

## Find a bad value

The dollar sign stands for the whole document. A field name or an array index after it leads to the value. Positions count UTF-16 units from zero. Here the first price is a number and the second is a boolean.

```ts {file="invalid.ts" call="read()" throws="$[1] — expected number at UTF-16 offset 4"}
import { parse } from "@tsonic/json";

export function read(): void {
    parse<int32[]>("[80,false]");
}
```

## Validate each item

A class needs public fields. To read it, supply a public constructor that covers the fields. Each matching object calls the constructor once. A failure in it stops conversion. A class with a [finish obligation](../errors/finish.md) cannot be read this way.

```ts {file="stock.ts" prints="Tea 3\nRice 2\n$[0] — Quantity must be positive at UTF-16 offset 1\n"}
import { parse } from "@tsonic/json";
import { console } from "js:globals";

class Stock {
    readonly name: string;
    readonly quantity: int32;

    constructor(name: string, quantity: int32) {
        this.name = name;
        this.quantity = quantity;
        if (quantity <= 0) {
            throw new Error("Quantity must be positive");
        }
    }
}

function report(text: string): void {
    const rows = parse<Stock[]>(text);
    for (const row of rows) {
        console.log(`${row.name} ${row.quantity}`);
    }
}

export function main(): void {
    report('[{"name":"Tea","quantity":3},{"name":"Rice","quantity":2}]');
    try {
        report('[{"name":"Tea","quantity":0}]');
    } catch (error) {
        console.log(error.message);
    }
}
```

For a [union](../types/unions.md), the parser prefers a unique matching type that recognizes every supplied name, even in nested data. If none recognizes all names, only a single matching type succeeds. A tie is ambiguous.

```ts {file="delivery.ts" call="delivery()" gives='"express"'}
import { parse } from "@tsonic/json";

type Order = { id: int32 };
type Delivery = { id: int32, service: string };

export function delivery(): string {
    const order = parse<Order | Delivery>('{"id":3,"service":"express"}');
    if (is<Delivery>(order)) {
        return order.service;
    }
    return "collection";
}
```

## Imports from @tsonic/json

| Name and arguments | Result |
| --- | --- |
| `parse<T>(text)` | A checked value of type `T` |
| `stringify<T>(value)` | Compact JSON text |
| `stringify<T>(value, spaces)` | Text with the requested indentation |
