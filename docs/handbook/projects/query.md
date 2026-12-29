---
title: "Build a query from an arrow function"
description: "Write one condition to filter a list of products and to prepare a query for the same rows in a database."
spec: ["lld/22-ast.md", "lld/23-code.md", "lld/07-evaluation.md"]
---

## Write a condition for the shop

A shop needs products with at least five units in stock. Put the comparison in an [arrow function](../functions/arrows.md). The caller supplies both the row and the limit. A product exactly at the limit qualifies.

```ts {file="shop.ts" call="stocked()" gives="true"}
type Product = { name: string, stock: int32, cents: int32 };

function select(product: Product, threshold: int32,
                keep: (row: Product, limit: int32) => boolean): boolean {
    return keep(product, threshold);
}

export function stocked(): boolean {
    const tea: Product = { name: "Tea", stock: 5, cents: 120 };
    return select(tea, 5, (row, limit) => row.stock >= limit);
}
```

## Choose the database result

A database query has a fixed part, the SQL text, and a value for each question mark. Keep the value separate. A caller can change the threshold without changing the SQL text.

```ts {file="query.ts" call="example()" gives='"SELECT name FROM products WHERE stock >= ?"'}
type Query = { text: string, value: int32 };

export function example(): string {
    const query: Query = {
        text: "SELECT name FROM products WHERE stock >= ?",
        value: 5
    };
    return query.text;
}
```

The same rule applies to a product already in memory. Writing the comparison in two places risks changing just one of them. Instead, start with a single arrow written at the call.

## Inspect the operation

An [ast parameter](../compile-time/expressions.md) gives the compiler the structure of the arrow. A comparison is an `OperationAst`. Its name distinguishes the direction and whether equality counts.

```ts {file="operator.ts" call="comparison()" gives='"greaterOrEqual"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { ExpressionAst, OperationAst } from "common:ast";

type Product = { name: string, stock: int32, cents: int32 };

function operation(node: ExpressionAst): string {
    if (is<OperationAst>(node)) {
        return node.name;
    }
    throw new Error("Expected a comparison");
}

function inspect(
    test: ast<(row: Product, limit: int32) => boolean>
): string {
    return comptime(operation(test.result));
}

export function comparison(): string {
    return inspect((row, limit) => row.stock >= limit);
}
```

## Limit the forms that have a translation

This project handles the two integer columns `stock` and `cents`. It accepts `>=` and `<=`. If an arrow asks for a different operation, stop with a message during compilation.

```ts {file="unsupported.ts" refused="CONST04"}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { ExpressionAst, OperationAst } from "common:ast";

function symbol(node: ExpressionAst): string {
    if (is<OperationAst>(node)) {
        if (node.name === "greaterOrEqual") {
            return ">=";
        }
        if (node.name === "lessOrEqual") {
            return "<=";
        }
    }
    throw new Error("Use >= or <=");
}

function inspect(
    test: ast<(left: int32, right: int32) => boolean>
): string {
    return comptime(symbol(test.result));
}

export function invalid(): string {
    return inspect((amount, limit) => amount > limit);
}
```

```errors
return inspect((amount, limit) => amount > limit);
       ^ CONST04 found Throw A required compile-time evaluation failed. Use >= or <=
```

## Translate both sides

Put the next two files under `src` of a [program](../modules/programs.md). The left side must read a field of input 0, the product. The right side must read input 1, the threshold. The checks reject a reversed comparison or a calculation on either input. The translator returns only column names and symbols it recognizes.

```ts {file="filter.ts" project="query"}
import { comptime, code } from "lang:comptime";
import { ast } from "lang:ast";
import {
    TypeReference, ExpressionAst, InputRead, FieldRead, OperationAst
} from "common:ast";

export type Product = { name: string, stock: int32, cents: int32 };
type Comparison = { column: string, symbol: string };
type Source = { text: string, types: TypeReference[] };
type Result = { sql: string, value: int32, matches: string[] };

function input(node: ExpressionAst, position: uint32): boolean {
    return is<InputRead>(node) && node.position === position;
}

function column(node: ExpressionAst): string {
    if (is<FieldRead>(node) && input(node.object, 0)) {
        if (node.name === "stock") {
            return "stock";
        }
        if (node.name === "cents") {
            return "cents";
        }
    }
    throw new Error("Choose stock or cents from the product");
}

function inspect(node: ExpressionAst): Comparison {
    if (!is<OperationAst>(node) || node.inputs.len() !== 2) {
        throw new Error("Expected a comparison");
    }
    if (!input(node.inputs[1], 1)) {
        throw new Error("Compare with the limit");
    }
    const name = column(node.inputs[0]);
    if (node.name === "greaterOrEqual") {
        return { column: name, symbol: ">=" };
    }
    if (node.name === "lessOrEqual") {
        return { column: name, symbol: "<=" };
    }
    throw new Error("Use >= or <=");
}

function predicate(rule: Comparison): Source {
    const body = `(row, limit) => row.${rule.column} ${rule.symbol} limit`;
    return { text: body, types: [] };
}

export function select(
    products: Slice<Product>,
    threshold: int32,
    test: ast<(row: Product, limit: int32) => boolean>
): Result {
    const rule = comptime(inspect(test.result));
    const keep = code<(row: Product, limit: int32) => boolean>(
        predicate(inspect(test.result))
    );
    let matches: string[] = [];
    for (const product of products) {
        if (keep(product, threshold)) {
            matches.push(product.name);
        }
    }
    const sql =
        `SELECT name FROM products WHERE ${rule.column} ${rule.symbol} ?`;
    return { sql: sql, value: threshold, matches: move(matches) };
}
```

`comptime` supplies the description for the SQL. [code](../compile-time/code.md) builds a function from the same description and checks it against the given type. Only the product and limit enter that function at run time. Keep the program's values out of both generated source and SQL text.

## Run both comparisons

Install the [globals library](../libraries/globals.md) and choose `src/main.ts` as the entry. The program runs the in-memory filter. It prints the SQL and the value a database driver would bind to the question mark. It needs no database connection.

```ts {file="main.ts" project="query" prints="SELECT name FROM products WHERE stock >= ?\n5\nTea, Beans\nSELECT name FROM products WHERE cents <= ?\n100\nRice, Beans\n"}
import { select, type Product } from "./filter.ts";
import { console } from "js:globals";

export function main(): void {
    const goods: Product[] = [
        { name: "Tea", stock: 5, cents: 120 },
        { name: "Rice", stock: 2, cents: 90 },
        { name: "Beans", stock: 8, cents: 100 }
    ];
    const stocked = select(goods, 5, (row, limit) => row.stock >= limit);
    console.log(stocked.sql);
    console.log(`${stocked.value}`);
    console.log(stocked.matches.join(", "));

    const cheap = select(goods, 100, (row, limit) => row.cents <= limit);
    console.log(cheap.sql);
    console.log(`${cheap.value}`);
    console.log(cheap.matches.join(", "));
}
```

Tea meets the stock limit exactly. Beans meet the price limit exactly. The examples therefore test both the direction and the equality part of each comparison. The in-memory results follow the order of the list. The SQL contains no ordering clause.
