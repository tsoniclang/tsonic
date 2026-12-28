---
title: "Constants"
description: "A `const` at the top of a file gives a name to a value the compiler must calculate. Inside a function, `const` only requires that the binding keep its initial value."
spec: ["GENERICS.md", "lld/07-evaluation.md", "lld/13-modules.md", "lld/20-records-and-patterns.md"]
---

## Calculate a value once

The number of seats in this room depends on two other constants. The compiler can follow their names even when a declaration comes later in the file.

```ts {file="room.ts" call='places()' gives='96'}
const capacity = rows * seatsPerRow;
const rows = 12;
const seatsPerRow = 8;

export function places(): int32 {
    return capacity;
}
```

Write `export const` to share a constant with another file. A module has no mutable top-level variables. A [class constant](../types/members.md#name-a-constant-on-the-class) follows the same evaluation rules.

## Give a constant a type

A written type can select the numeric type and supply context for the elements of a list. Leave it out when the value has the intended type on its own.

```ts {file="rates.ts" call='postage()' gives='75'}
const fees: uint16[] = [50, 75, 100];

export function postage(): uint16 {
    return fees[1];
}
```

A module constant is read-only. Giving its value to an owner requires the ordinary [copy rules](../ownership/copying.md). For example, a list needs a new list of its elements.

```ts {file="extra.ts" call='plans()' gives='"3 and 4"'}
const fees: uint16[] = [50, 75, 100];

export function plans(): string {
    let local = [...fees];
    local.push(150);
    return `${fees.len()} and ${local.len()}`;
}
```

## Use a helper in the initializer

A call in a module constant already requests a result during compilation. A local constant used for an [array size or static argument](static.md) makes the same request. A call in another local runs with the program unless you ask for its result with `comptime`. The helper can use local variables and loops.

```ts {file="trip.ts" call='ride()' gives='720'}
function minutes(hours: int32): int32 {
    return hours * 60;
}

const overnight = minutes(12);

export function ride(): int32 { return overnight; }
```

## Name several parts of a value

A module pattern evaluates the right side once. Each name becomes a constant. With `export` each name is available to other files.

```ts {file="bounds.ts" call='width()' gives='80'}
const range = { low: 10, high: 90 };
export const { low, high: top } = range;

export function width(): int32 { return top - low; }
```

A module pattern must introduce a name. A pattern with only gaps cannot define anything for another expression to read.

## Break a dependency cycle

If two inferred types depend on each other, neither can be determined. The compiler reports `CONST01` before there is a value to use.

```ts {file="types.ts" refused="CONST01"}
const subtotal = total;
const total = subtotal;
```

```errors
const subtotal = total;
      ^ CONST01 Constant type inference depends on itself.
```

A type annotation can settle the type question. The values themselves must still be computable. These two need each other's unfinished value.

```ts {file="values.ts" refused="CONST02"}
const subtotal: int32 = total - 20;
const total: int32 = subtotal + 20;
```

```errors
const subtotal: int32 = total - 20;
      ^ CONST02 Evaluating this constant requires its own unfinished value.
```

Begin with an independent amount instead.

```ts {file="base.ts" call='bill()' gives='120'}
const subtotal: int32 = 100;
const total: int32 = subtotal + 20;

export function bill(): int32 { return total; }
```

The same dependency rules apply when a function call or a class constant connects the declarations. Use [comptime](comptime.md) to request a value where the context does not already require one.
