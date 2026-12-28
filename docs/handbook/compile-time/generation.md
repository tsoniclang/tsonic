---
title: "Generating a function for a type"
description: "A library can inspect one type at compile time and generate operations for its fields. The running program then uses ordinary field access on each value."
spec: ["lld/23-code.md", "lld/22-ast.md", "lld/07-evaluation.md"]
---

## Choose an operation for each type

The helper below produces a function for a list or a fixed array. A list needs a read of its current count. A fixed array already has a length in its type.

```ts {file="length.ts" call='sizes()' gives='"2 and 3"'}
import { code } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeReference, TypeAst, ListType, ArrayType } from "common:ast";

type Source = { text: string, types: TypeReference[] };

function lengthBody(type: TypeAst): Source {
    if (is<ListType>(type)) {
        return { text: "items => items.len()", types: [] };
    }
    if (is<ArrayType>(type)) {
        return { text: `items => ${type.length}`, types: [] };
    }
    throw new Error("Expected a list or array");
}

function length<T>(items: T): uint32 {
    const read = code<(items: T) => uint32>(lengthBody(ast<T>()));
    return read(items);
}

export function sizes(): string {
    const list: int32[] = [10, 20];
    const row = [1, 2, 3];
    return `${length(list)} and ${length(row)}`;
}
```

The compiler checks `length` with the declared function type. Once `T` is known, it checks the generated arrow with that particular type. The two calls produce different bodies.

## Stop when a type cannot be handled

Throw a clear error in the helper when its input has the wrong form. The compiler reports it at the request. This prevents a missing case from silently producing a wrong answer.

```ts {file="unsupported.ts" refused="CONST04"}
import { code } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeReference, TypeAst, ListType } from "common:ast";

function size(type: TypeAst): { text: string, types: TypeReference[] } {
    if (!is<ListType>(type)) {
        throw new Error("Expected a list");
    }
    return { text: "items => items.len()", types: [] };
}

export function length(): uint32 {
    const read = code<(n: int32) => uint32>(size(ast<int32>()));
    return read(5);
}
```

```errors
const read = code<(n: int32) => uint32>(size(ast<int32>()));
             ^ CONST04 found Throw A required compile-time evaluation failed. Expected a list
```

## Give an unnamed type a local name

Put references from the description into `types`. The names before the arrow correspond to those references in order. Here `Column` stands for the exact type of the first field, even though the field type has no alias.

```ts {file="column.ts" call='count()' gives='2'}
import { code } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeReference, TypeAst, RecordType, FieldAst } from "common:ast";

type Row = { items: { price: int32 }[] };
type Source = { text: string, types: TypeReference[] };

function readItems(type: TypeAst): Source {
    if (!is<RecordType>(type)) {
        throw new Error("Expected a record");
    }
    const field: borrow<FieldAst> = type.fields[0];
    return {
        text: "<Column>(row) => { const c: borrow<Column> = row.items; " +
            "return c.len(); }",
        types: [field.type]
    };
}

export function count(): uint32 {
    const length = code<(row: Row) => uint32>(readItems(ast<Row>()));
    return length({ items: [{ price: 30 }, { price: 45 }] });
}
```

The generated function has fixed types. Its leading names do not introduce generic parameters. Use parentheses around its inputs when supplying names. A duplicate name, a name already visible here or a different number of names and references gives `CODE05`.

## Check the number of names

This text introduces `Column` without supplying a reference. Supply the reference as above or leave out the name when the text never uses it.

```ts {file="names.ts" refused="CODE05"}
import { code } from "lang:comptime";

export function number(): int32 {
    const read = code<(n: int32) => int32>({
        text: "<Column>(n) => n",
        types: []
    });
    return read(3);
}
```

```errors
const read = code<(n: int32) => int32>({
             ^ CODE05 The names in < and > do not fit the types of this `code`. Write one name in < and > for each type that `code` gets.
```

## Write a CSV file from a record

A spreadsheet needs one heading for each field and one cell for each value in the same order. The [record description](fields.md) supplies both. The compiler builds the header and chooses how to write each field. The program supplies the actual data.

```ts {file="csv.ts" call='stock()' gives='"count,name,open\r\n12,\\"Tea, black\\",true"'}
import { comptime, code } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeReference, TypeAst, BasicType, RecordType } from "common:ast";

type Source = { text: string, types: TypeReference[] };

function cell(text: string): string {
    if (text.contains(",") || text.contains('"')
        || text.contains("\r") || text.contains("\n")) {
        return '"' + text.replaceAll('"', '""') + '"';
    }
    return text;
}

function header(type: TypeAst): string {
    if (!is<RecordType>(type)) {
        throw new Error("Expected a record");
    }
    let names: string[] = [];
    for (const field of type.fields) {
        names.push(field.name);
    }
    return names.join(",");
}

function writer(type: TypeAst): Source {
    if (!is<RecordType>(type)) {
        throw new Error("Expected a record");
    }
    let parts: string[] = [];
    for (const field of type.fields) {
        const kind = ast(field.type);
        if (!is<BasicType>(kind) || kind.name === "null") {
            throw new Error("Cannot write CSV field " + field.name);
        }
        const read = "row." + field.name;
        if (kind.name === "string") {
            parts.push("cell(" + read + ")");
        }
        else {
            parts.push('`${' + read + '}`');
        }
    }
    return { text: "row => " + parts.join(' + "," + '), types: [] };
}

function csv<T>(row: T): string {
    const write = code<(row: T) => string>(writer(ast<T>()));
    return write(row);
}

function table<T>(row: T): string {
    return comptime(header(ast<T>())) + "\r\n" + csv(row);
}

export function stock(): string {
    return table({ name: "Tea, black", open: true, count: 12 });
}
```

The fields arrive in name order. The generated function uses template strings for the number `count` and the boolean `open`. Only `name` needs `cell`. The comma in the name stays inside one pair of quotes. Any quote inside the name is doubled.

For more rows of the same type, write the header once and call `csv` for each row. A list, a nested record or a field that can be absent stops compilation with the field name.

## Follow generated calls

A generated body can call a generic helper that itself needs a generated function. The compiler processes newly requested bodies in rounds. It reuses a request for the same location and enclosing application. Different locations have distinct bodies even when the text matches.

A shop groups daily receipts by till. A till contains a list of amounts in cents. Generate a loop for each layer of lists. One amount needs no loop.

```ts {file="tills.ts" call='day()' gives='480'}
import { code } from "lang:comptime";
import { ast } from "lang:ast";
import { TypeReference, TypeAst, BasicType, ListType } from "common:ast";

type Source = { text: string, types: TypeReference[] };

function addition(type: TypeAst): Source {
    if (is<BasicType>(type) && type.name === "int32") {
        return { text: "amount => amount", types: [] };
    }
    if (is<ListType>(type)) {
        const loop = "<Part>(items) => { let sum = 0; "
            + "for (const item of items) sum += total<Part>(item); "
            + "return sum; }";
        return { text: loop, types: [type.element] };
    }
    throw new Error("Expected cents or a list of receipts");
}

function total<T>(items: T): int32 {
    const add = code<(items: T) => int32>(addition(ast<T>()));
    return add(items);
}

export function day(): int32 {
    const tills: int32[][] = [[100, 80], [], [300]];
    return total(tills);
}
```

The first loop calls `total<int32[]>` for each till. The second calls `total<int32>` for each amount. At that point the generated function returns its argument. The compiler needs three functions regardless of how many tills the shop opens.

A generator that requests a larger type on every round cannot finish. The [project limits](../command-line/limits.md) apply to the text, its evaluation, the new functions and the depth of these rounds.
