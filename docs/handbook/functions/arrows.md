---
title: "Arrow functions and function types"
description: "An arrow makes a function value. Write the inputs before `=>` and give an expression or a block for the result."
spec: ["lld/06-closures.md", "lld/20-records-and-patterns.md", "lld/05-generics.md"]
---

## Return an expression

A type after the parameter name describes the input. Without a written result the compiler uses the type of the expression.

```ts {file="minutes.ts" call='minutes()' gives='180'}
export function minutes(): int32 {
    const hoursToMinutes = (hours: int32) => hours * 60;
    return hoursToMinutes(3);
}
```

## Name the function type

In a type, the part after `=>` is the result type. A variable with that type supplies the missing information to its arrow. A single untyped parameter needs no parentheses.

```ts {file="tax.ts" call='tax()' gives='15'}
type Charge = (cents: int32) => int32;

export function tax(): int32 {
    const tenth: Charge = price => price / 10;
    return tenth(150);
}
```

With zero or several parameters use parentheses. A block needs `return` for each path that gives a value.

```ts {file="shipping.ts" call='charge()' gives='90'}
export function charge(): int32 {
    const base = (): int32 => 50;
    const cost = (units: int32, rate: int32): int32 => {
        if (units <= 0) { return 0; }
        return base() + units * rate;
    };
    return cost(2, 20);
}
```

## Return a record

Parentheses around a record distinguish the literal from a block.

```ts {file="ticket.ts" call='seat()' gives='7'}
export function seat(): int32 {
    const ticket = (row: int32) => ({ row, paid: false });
    return ticket(7).row;
}
```

## Give the compiler a parameter type

A later call does not determine the type of a local arrow.

```ts {file="unknown.ts" refused="ARROW01"}
export function minutes(): int32 {
    const convert = hours => hours * 60;
    return convert(3);
}
```

```errors
const convert = hours => hours * 60;
                ^ ARROW01 Provide a compatible callable type for this arrow function.
```

Write `(hours: int32) => hours * 60` or put a function type on `convert`. In a union of function types the written parts must identify one suitable signature. It tries signatures with the exact number of inputs first. If none fit, it considers signatures with more inputs. The compiler does not use the operations inside the body to choose among them.

## Leave off unused inputs

A caller might provide both an item and its position. An arrow used in that position can omit trailing inputs.

```ts {file="position.ts" call='price()' gives='250'}
function quote(read: (cents: int32, index: int32) => int32): int32 {
    return read(125, 0);
}

export function price(): int32 {
    return quote(cents => cents * 2);
}
```

The call still evaluates every argument. An omitted input that requires ownership still receives cleanup. For a function that uses an outer variable, see [captures](../ownership/closures.md).
