---
title: "Classes and records as data"
description: "Inspect the public fields of a record or a class while the compiler runs. A field description supplies its name and a reference to its type."
spec: ["lld/22-ast.md", "lld/20-records-and-patterns.md", "lld/13-modules.md"]
---

## List the public fields

Each `FieldAst` has a `name` and a `type`. The fields of a record come in Unicode scalar order by name. Fields of a class keep their declaration order.

```ts {file="headings.ts" call='headings()' gives='"code, price / price, code"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, RecordType, ClassType } from "common:ast";

type Row = { price: int32, code: string };

class Product {
    price: int32;
    code: string;
    constructor(price: int32, code: string) {
        this.price = price;
        this.code = code;
    }
}

function names(type: TypeAst): string {
    if (!is<RecordType | ClassType>(type)) {
        throw new Error("Expected fields");
    }
    let list: string[] = [];
    for (const field of type.fields) {
        list.push(field.name);
    }
    return list.join(", ");
}

export function headings(): string {
    return comptime(names(ast<Row>()) + " / " + names(ast<Product>()));
}
```

The field name is text. It cannot read a value by name at run time. For an operation on actual values see [generating a function](generation.md).

## Notice private state

A class description marks the presence of private fields with `hidden`. It never exposes their names. The flags `drop` and `finish` indicate cleanup and completion methods. Static functions and class constants are absent.

```ts {file="private.ts" call='visible()' gives='"1 public, hidden true"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, ClassType } from "common:ast";

class Badge {
    code: string;
    private pin: int32;
    constructor(code: string, pin: int32) {
        this.code = code;
        this.pin = pin;
    }
}

function summary(type: TypeAst): string {
    if (!is<ClassType>(type)) {
        throw new Error("Expected a class");
    }
    return `${type.fields.len()} public, hidden ${type.hidden}`;
}

export function visible(): string {
    return comptime(summary(ast<Badge>()));
}
```

## Check how to construct a class

The `construction` field can hold a `ConstructorAst`. A public constructor qualifies when each input matches one public field by name and type, uses that field once and needs no `mut` access.

```ts {file="constructor.ts" call='plan()' gives='"2 inputs, 1 missing"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, ClassType, ConstructorAst } from "common:ast";

class Booking {
    name: string;
    seat: int32;
    paid: boolean;
    constructor(name: string, seat: int32) {
        this.name = name;
        this.seat = seat;
        this.paid = false;
    }
}

function summary(type: TypeAst): string {
    if (!is<ClassType>(type)) {
        throw new Error("Expected a class");
    }
    if (type.construction === null) {
        throw new Error("No unique constructor");
    }
    const plan: borrow<ConstructorAst> = type.construction;
    return `${plan.inputs.len()} inputs, ${plan.missing.len()} missing`;
}

export function plan(): string {
    return comptime(summary(ast<Booking>()));
}
```

The local `plan` borrows the constructor description. The missing field is `paid`. A constructor may initialize a field itself or transform the value it receives. The description records the signature alone. A reader rebuilding a value must decide what to do with hidden and missing fields.

## Inspect the inputs in call order

Each `InputAst` gives a name, a type reference and the flags `owned` and `rest`. A remaining input uses the collection type. Pass its value with a spread when building a call.

```ts {file="inputs.ts" call='details()' gives='"items true false"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, ClassType, InputAst } from "common:ast";

class Cart {
    items: string[];
    constructor(items: owned<string[]>) { this.items = move(items); }
}

function first(type: TypeAst): string {
    if (!is<ClassType>(type)) {
        throw new Error("Expected a class");
    }
    if (type.construction === null) {
        throw new Error("Expected a constructor");
    }
    const input: borrow<InputAst> = type.construction.inputs[0];
    return `${input.name} ${input.owned} ${input.rest}`;
}

export function details(): string {
    return comptime(first(ast<Cart>()));
}
```

With several eligible constructors, the one with the most matching fields wins. A tie or no match leaves `construction` equal to `null`.

## Recognize a repeated type

Two references can lead to the same type. Compare them with `same`. When following a recursive class through a list, keep track of the references already visited to stop the walk.

```ts {file="same.ts" call='sameUnits()' gives='true'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, RecordType } from "common:ast";

type Minutes = int32;
type Journey = { walk: Minutes, ride: int32 };

function equal(type: TypeAst): boolean {
    if (!is<RecordType>(type)) {
        throw new Error("Expected a record");
    }
    return type.fields[0].type.same(type.fields[1].type);
}

export function sameUnits(): boolean {
    return comptime(equal(ast<Journey>()));
}
```

## Build headings for nested records

A report needs one heading for each basic field. Pass a prefix down to the next record. This example deliberately stops with an error at a list or class because it has no rule for flattening those values.

```ts {file="report.ts" call='report()' gives='"buyer.city, buyer.name, cents"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, BasicType, RecordType } from "common:ast";

type Address = { name: string, city: string };
type Sale = { cents: int32, buyer: Address };

function headings(type: TypeAst, prefix: string): string[] {
    if (!is<RecordType>(type)) {
        throw new Error("Expected a row");
    }
    let names: string[] = [];
    for (const field of type.fields) {
        const child = ast(field.type);
        const path = prefix + field.name;
        if (is<RecordType>(child)) {
            const nested = headings(child, path + ".");
            for (const name of nested) {
                names.push(name);
            }
        } else {
            if (is<BasicType>(child)) {
                names.push(path);
            } else {
                throw new Error("Use a basic field or a nested record");
            }
        }
    }
    return move(names);
}

export function report(): string {
    return comptime(headings(ast<Sale>(), "").join(", "));
}
```
