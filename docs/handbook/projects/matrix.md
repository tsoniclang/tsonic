---
title: "Multiply matrices with checked sizes"
description: "Calculate the ingredients for several orders. Put the dimensions in the array types so that the compiler checks whether two tables fit."
spec: ["lld/05-generics.md", "lld/17-arrays.md", "lld/02-functions.md"]
---

## Calculate one column

A bakery sells three products. A row gives how many of each product a customer orders. A column gives how many grams of flour go into one of each product. Multiply corresponding entries and add them to get the flour for that order.

```ts {file="flour.ts" call="flour()" gives="350"}
import { add, multiply } from "common:checked";

export function flour(): int32 {
    const order = [2, 1, 0];
    const grams = [100, 150, 50];
    let total = 0;
    for (let i: uint32 = 0; i < 3; i++) {
        total = add(total, multiply(order[i], grams[i]));
    }
    return total;
}
```

## Put two orders in a matrix

A matrix is a rectangular table. Use an [array of arrays](../collections/rows.md) with the number of rows first. The second customer orders one of the middle product and four of the last.

```ts {file="orders.ts" call="lastProduct()" gives="4"}
export function lastProduct(): int32 {
    const orders: int32[2][3] = [
        [2, 1, 0],
        [0, 1, 4]
    ];
    return orders[1][2];
}
```

## Ask for matching dimensions

A quantity without a recipe would give a wrong total. Use one [size parameter](../generics/values.md) for the number of quantities and the number of recipes. Here the compiler finds two different values for `Products`.

```ts {file="mismatch.ts" refused="CALL06"}
import { comptime } from "lang:comptime";
import { add, multiply } from "common:checked";

function grams<Products extends comptime<uint32>>(
    order: int32[Products], flour: int32[Products]
): int32 {
    let total = 0;
    for (let i: uint32 = 0; i < Products; i++) {
        total = add(total, multiply(order[i], flour[i]));
    }
    return total;
}

export function flour(): int32 {
    const order = [2, 1, 0];
    const recipes = [100, 150];
    return grams(order, recipes);
}
```

```errors
return grams(order, recipes);
                    ^ CALL06 The type arguments cannot be worked out from this call, or two inputs contradict each other.
```

The complete calculation includes the third recipe. It has two columns, one for flour and one for sugar. Multiply a two-by-three order table by a three-by-two recipe table. The shared size is three products. The output has two rows of orders and two columns of ingredients.

## Multiply any two tables that fit

Put the two files below in `src` of a [program](../modules/programs.md). The three size parameters stand for counts known at compile time. The inputs can contain quantities received later. The innermost loop calculates one cell of the result. The [checked expression](../basics/arithmetic.md) covers the multiplication and addition.

```ts {file="matrix.ts" project="bakery"}
import { comptime } from "lang:comptime";
import { add } from "common:checked";

export function multiply<
    Rows extends comptime<uint32>,
    SharedSize extends comptime<uint32>,
    Columns extends comptime<uint32>
>(
    left: int32[Rows][SharedSize],
    right: int32[SharedSize][Columns]
): int32[Rows][Columns] {
    let result = new int32[Rows][Columns]();
    for (let row: uint32 = 0; row < Rows; row++) {
        for (let col: uint32 = 0; col < Columns; col++) {
            let total = 0;
            for (let k: uint32 = 0; k < SharedSize; k++) {
                total = add(total, multiply(left[row][k], right[k][col]));
            }
            result[row][col] = total;
        }
    }
    return move(result);
}
```

## Read the results

Use `src/main.ts` as the entry and install the [globals library](../libraries/globals.md). The compiler works out the dimensions from the arguments. Naming the result type makes the expected shape visible at the call.

```ts {file="main.ts" project="bakery" prints="350 g flour, 50 g sugar\n350 g flour, 110 g sugar\n"}
import { console } from "js:globals";
import { multiply } from "./matrix.ts";

export function main(): void {
    const orders: int32[2][3] = [
        [2, 1, 0],
        [0, 1, 4]
    ];
    const recipes: int32[3][2] = [
        [100, 10],
        [150, 30],
        [50, 20]
    ];
    const grams: int32[2][2] = multiply(orders, recipes);
    for (const row of grams) {
        console.log(`${row[0]} g flour, ${row[1]} g sugar`);
    }
}
```

Both orders happen to need 350 grams of flour. The second uses more sugar. The shape check can catch a missing recipe, but it cannot tell whether the two tables list their products in the same order.
