---
title: "Remaining arguments"
description: "Put `...` before the last parameter to collect the remaining arguments. A caller can supply them separately or pass an existing collection."
spec: ["lld/17-arrays.md", "GENERICS.md", "lld/05-generics.md"]
---

## Sum any number of values

Use `Slice<T>` when the function only reads. The caller can supply zero or more values without creating a list.

```ts {file="sum.ts" call='totals()' gives='9'}
function total(...amounts: Slice<int32>): int32 {
    let cents = 0;
    for (const amount of amounts) {
        cents += amount;
    }
    return cents;
}

export function totals(): int32 {
    return total() + total(2, 3, 4);
}
```

The first call has no arguments. The second supplies three amounts.

## Keep required inputs first

Every parameter before the last needs an argument. The collected input comes last, with no trailing comma, question mark or default.

```ts {file="ship.ts" call='invoice()' gives='365'}
function invoiceTotal(fee: int32, ...prices: Slice<int32>): int32 {
    let sum = fee;
    for (const price of prices) { sum += price; }
    return sum;
}

export function invoice(): int32 {
    const items = [100, 200];
    return invoiceTotal(65, ...items);
}
```

## Pass an existing collection

Without `...` an array counts as one argument. A whole array cannot stand for one integer.

```ts {file="array.ts" refused="CALL03"}
function sum(...values: Slice<int32>): int32 {
    let result = 0;
    for (const value of values) { result += value; }
    return result;
}

export function bill(): int32 {
    return sum([100, 200]);
}
```

```errors
return sum([100, 200]);
           ^ CALL03 expected int32 found int32[2] The argument does not match its parameter. The input takes the values one by one. Write ... before an array, as in sum(...list).
```

Write `sum(...[100, 200])` or `sum(100, 200)`. A spread supplies the whole collected input. You cannot mix it with an individual item there, as in `sum(50, ...items)`.

## Require a fixed count

Choose `T[N]` for a fixed number. Separate arguments follow the rules for a literal of that size. The list type `T[]` instead builds a list on each such call.

```ts {file="colour.ts" call='red()' gives='255'}
function first(...rgb: uint8[3]): uint8 {
    return rgb[0];
}

export function red(): uint8 {
    return first(255, 128, 0);
}
```

An existing array passed with `...` keeps its type. It cannot stand in for a list. The collection formed from separate arguments lasts only for this call, so a borrow of it cannot escape.

## Take the collected values

Use `owned<T[]>` or `owned<T[N]>` to receive ownership. A writable borrow such as `mut<int32[]>` is unavailable for a collected input.

```ts {file="take.ts" call='count()' gives='3'}
function gather(...names: owned<string[]>): string[] {
    return move(names);
}

export function count(): uint32 {
    const guests = gather("Ira", "Al", "Mia");
    return guests.count;
}
```

Moves and cleanup follow the same order as for a collection literal. With an existing list transfer ownership by writing `gather(...move(names))`.

## Use the function as a value

A function type names one collection parameter. Calls through it supply the collection itself.

```ts {file="callback.ts" call='largest()' gives='9'}
function max(...values: Slice<int32>): int32 {
    let best = 0;
    for (const value of values) {
        if (value > best) {
            best = value;
        }
    }
    return best;
}

export function largest(): int32 {
    const choose: (items: Slice<int32>) => int32 = max;
    return choose([2, 9, 4]);
}
```

Methods, constructors and declarations without bodies can collect arguments. An implementing method has to match the interface. Arrow functions, function types and operators cannot declare this input. See [overload selection](selection.md) for calls that could also use a fixed signature.
