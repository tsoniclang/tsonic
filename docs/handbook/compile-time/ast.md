---
title: "Reading types with ast"
description: "A library that writes JSON, builds a query or checks a form needs the names and types of your fields. `ast` gives them to code that runs in the compiler."
spec: ["LANGUAGE.md", "GENERICS.md"]
---

## Compare two types

`typeid<T>()` gives a number for a type in this program. An alias has
the same number as the type it names. Use the number for comparisons
within a program. It can change between builds.

```ts {file="same-type.ts" call="sameType()" gives="true"}
import { typeid } from "lang:ast";

type Count = uint32;

export function sameType(): boolean {
    return typeid<Count>() === typeid<uint32>()
        && typeid<Count>() !== typeid<int32>();
}
```

## Get the name of a basic type

An abstract syntax tree, or AST, describes the structure of a type or an expression. Use `ast<T>()` to inspect a type without constructing a value of it. The result has type `TypeAst`. This is a union of descriptions. Check which description you have before reading its fields. Throw an error for a kind your code cannot handle.

```ts {file="name.ts" call='unit()' gives='"uint16"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, BasicType } from "common:ast";

function basic(type: TypeAst): string {
    if (is<BasicType>(type)) { return type.name; }
    throw new Error("Expected a basic measurement type");
}

export function unit(): string {
    return comptime(basic(ast<uint16>()));
}
```

A [named scalar](../generics/where.md#name-a-checked-scalar) has a `RefinedType` description. Its `base` refers to the underlying scalar. A `BasicType` names a number type, `boolean`, `string` or `null`. The `comptime` expression leaves an ordinary string for the running program.

## Read one level at a time

An `ArrayType` describes a fixed array by its length and element type. The element is a `TypeReference`, a reference to another type description. Call `ast` with the reference to inspect the next level.

```ts {file="array.ts" call='row()' gives='"4 uint8"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, BasicType, ArrayType } from "common:ast";

function describe(type: TypeAst): string {
    if (!is<ArrayType>(type)) {
        throw new Error("Expected a fixed array");
    }
    const item = ast(type.element);
    if (!is<BasicType>(item)) {
        throw new Error("Expected a basic element");
    }
    return `${type.length} ${item.name}`;
}

export function row(): string {
    return comptime(describe(ast<uint8[4]>()));
}
```

A `ListType` also has an `element` but no fixed length. Follow the
element reference in the same way.

```ts {file="list.ts" call='itemKind()' gives='"string"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, BasicType, ListType } from "common:ast";

function describe(type: TypeAst): string {
    if (!is<ListType>(type)) { throw new Error("Expected a list"); }
    const item = ast(type.element);
    if (!is<BasicType>(item)) { throw new Error("Expected a basic type"); }
    return item.name;
}

export function itemKind(): string {
    return comptime(describe(ast<string[]>()));
}
```

## Separate absence from other alternatives

A `UnionType` keeps `null` in the flag `absent`. Its list `members` contains the other types, each once. Their order is independent of how the union was written.

```ts {file="union.ts" call='choices()' gives='"int32, string, absent"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, BasicType, UnionType } from "common:ast";

function describe(type: TypeAst): string {
    if (!is<UnionType>(type)) {
        throw new Error("Expected a union");
    }
    let names: string[] = [];
    for (const member of type.members) {
        const part = ast(member);
        if (!is<BasicType>(part)) {
            throw new Error("Expected a basic type");
        }
        names.push(part.name);
    }
    if (type.absent) { names.push("absent"); }
    return names.join(", ");
}

export function choices(): string {
    return comptime(describe(ast<string | int32 | null>()));
}
```

The order goes from basic types to arrays, lists, maps, records, classes and unions. Within one kind the compiler compares the parts in a fixed order. Adding a member can change every later position. Never use that position as an identifier in a file or on a network.

## Keep the description in the compiler

A helper with `TypeAst` in its signature runs in the compiler. A function that returns ordinary text still needs a compile-time context for a call to that helper.

```ts {file="runtime.ts" refused="AST01 AST01"}
import { ast } from "lang:ast";
import { TypeAst, BasicType } from "common:ast";

function basic(type: TypeAst): string {
    if (is<BasicType>(type)) { return type.name; }
    throw new Error("Expected a basic type");
}

export function name(): string {
    return basic(ast<int32>());
}
```

```errors
return basic(ast<int32>());
       ^ AST01 This can stand only where the compiler runs code. It has no value when the program runs. Work the result out with comptime(...), or write a parameter or a result with a type of an AST, so that only the compiler runs this function.
return basic(ast<int32>());
             ^ AST01 This can stand only where the compiler runs code. It has no value when the program runs. Work the result out with comptime(...), or write a parameter or a result with a type of an AST, so that only the compiler runs this function.
```

The first message marks the call to the helper and the second marks the request for the type. Wrap the calculation in [comptime](comptime.md) as in the first example. A module constant or the argument of [code](code.md) also provides a place for this calculation. An AST itself cannot leave that place, even inside a record.

## Check the types a description reaches

The compiler follows public fields, elements, keys, values and union members. An unsupported type on that path is an error even when the helper inspects only the outer kind.

```ts {file="unsupported.ts" refused="AST02"}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, RecordType } from "common:ast";

function fields(type: TypeAst): uint32 {
    if (!is<RecordType>(type)) {
        throw new Error("Expected a record");
    }
    return type.fields.len();
}

export function count(): uint32 {
    return comptime(fields(ast<{ test: () => boolean }>()));
}
```

```errors
return comptime(fields(ast<{ test: () => boolean }>()));
                           ^ AST02 "() => boolean" An AST cannot show this type. A function is no data. The way to it: field test.
```

Use a description of the data you want to examine. A list of strings is supported here.

```ts {file="supported.ts" call='count()' gives='1'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeAst, RecordType } from "common:ast";

function fields(type: TypeAst): uint32 {
    if (!is<RecordType>(type)) {
        throw new Error("Expected a record");
    }
    return type.fields.len();
}

export function count(): uint32 {
    return comptime(fields(ast<{ tags: string[] }>()));
}
```

Along with the types above, `RecordType` and `ClassType` show [fields](fields.md). A class of a library is shown like your own, with its public fields. Descriptions exclude classes with an identity, classes of the platform, interfaces, functions, loans, tasks, sequences, `Unknown`, `void` and `never`. A loan can prevent description even when it occurs in a private field.

An unused type argument does not by itself prevent a description. It can still decide the order of two members of a union. If that comparison needs an unsupported kind of type, the compiler reports `AST02`. The [project limit](../command-line/limits.md) on instances also bounds the number of distinct types a single request can visit. Exceeding it gives `AST06`.
