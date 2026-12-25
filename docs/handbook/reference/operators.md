---
title: "Operators and precedence"
description: "Precedence determines which operands belong to an operator. Parentheses make a different grouping explicit."
spec: ["LANGUAGE.md", "VALUES.md", "GENERICS.md", "lld/02-functions.md"]
---

## Read an expression

Higher rows bind more tightly. Operators on the same row group from left to right unless the table gives another direction. The table describes expressions. [Assignments](#update-a-place) are statements.

| Operation | Example | Rule |
| --- | --- | --- |
| Grouping | `(a + b) * c` | The parentheses set the grouping |
| Access, call, construction | `rows[i].cost(2)`, `new Box(1)` | [Receiver and arguments](../functions/assignment.md) in source order |
| Power `**` | `2 ** 3 ** 2` | [Powers](../basics/arithmetic.md) group from the right |
| Prefix `+`, `-`, `!`, `~`, `await` | `-amount`, `!ready`, `await load()` | Work from the innermost prefix out |
| Multiply, divide, remainder | `a * b / c % d` | [Arithmetic](../basics/arithmetic.md) at one numeric type |
| Add and subtract | `a + b - c` | `+` also [joins two strings](../basics/strings.md) |
| Shifts `<<`, `>>`, `>>>` | `flags >>> 2` | [Shift count](../basics/bits.md) has type `uint32` |
| Order `<`, `<=`, `>`, `>=` | `price <= limit` | [Compare numbers](../basics/comparisons.md) of the same type |
| Equality `===`, `!==` | `value !== null` | [Test a value](../basics/comparisons.md) or [identity](../ownership/reference.md) |
| Bitwise AND `&` | `bits & mask` | [Keep shared bits](../basics/bits.md) |
| Bitwise XOR `^` | `bits ^ mask` | Toggle the selected bits |
| Bitwise OR `\|` | `bits \| mask` | Set the selected bits |
| Logical AND `&&` | `open && ready` | [Skip the right side](../functions/conditions.md) if the left is false |
| Logical OR `\|\|`, fallback `??` | `ready \|\| urgent`, `price ?? 0` | Skip the right side for true or for a [present value](../basics/absence.md), respectively |
| Conditional and arrow | `ready ? a : b`, `n => n + 1` | Choose [one branch](../functions/conditions.md) or give an [arrow](../functions/arrows.md) its body |

An operator that binds more tightly can still run later. Here the invoice reads the base fee, the item count and the unit price in that order. The multiplication produces the second input to addition.

```ts {file="order.ts" call='bill()' gives='"123 gives 7"'}
function read(log: mut<int32>, value: int32): int32 {
    log = log * 10 + value;
    return value;
}

export function bill(): string {
    let log = 0;
    const total = read(log, 1) + read(log, 2) * read(log, 3);
    return `${log} gives ${total}`;
}
```

A conditional groups from the right. In `a ? x : b ? y : z` the second test runs only if `a` is false.

## Place a sign next to a power

Unary plus keeps the number and its type. Unary minus negates it. A prefix operator on the left of a power needs parentheses.

```ts {file="power.ts" refused="SYN06"}
export function square(n: int32): int32 {
    return -n ** 2;
}
```

```errors
return -n ** 2;
          ^ SYN06 in Expression found ** This is not part of the language here. Say what the sign belongs to: (-a) ** b, or -(a ** b).
```

Put the parentheses around the signed base to square it, or around the power to negate the result.

```ts {file="signs.ts" call='signs(3)' gives='"9 and -9 and 3"'}
export function signs(n: int32): string {
    const square = (-n) ** 2;
    const debit = -(n ** 2);
    return `${square} and ${debit} and ${+n}`;
}
```

## Separate a fallback from a boolean choice

A missing setting takes the default. A closed account disables the service whatever the setting says. Use parentheses when mixing `??` with `&&` or `||`.

```ts {file="mixed.ts" refused="SYN06"}
function active(setting: boolean | null, open: boolean): boolean {
    return setting ?? true && open;
}
```

```errors
return setting ?? true && open;
                       ^ SYN06 in Expression found && This is not part of the language here.
```

Here the parentheses apply the default first. The test for an open account still applies to an explicit `true`.

```ts {file="default.ts" call='permissions()' gives='"true, false"'}
function active(setting: boolean | null, open: boolean): boolean {
    return (setting ?? true) && open;
}

export function permissions(): string {
    return `${active(null, true)}, ${active(true, false)}`;
}
```

## Update a place

Every [assignment](../functions/assignment.md) finds its destination once. A compound update reads the old value before the right side. If computing the replacement fails, there is no store.

| Form | Example | Change |
| --- | --- | --- |
| `=` | `amount = price` | Replace the old value |
| `+=`, `-=` | `amount += tax`, `amount -= fee` | Add or subtract, or append text with `+=` |
| `*=`, `/=`, `%=` | `n *= 2`, `n /= 3`, `n %= 10` | Multiply, divide or take a remainder |
| `**=` | `n **= 2` | Raise to a power |
| `&=`, `\|=`, `^=` | `bits &= mask`, `bits \|= mask`, `bits ^= mask` | Keep, set or toggle bits |
| `<<=`, `>>=`, `>>>=` | `n <<= 2`, `n >>= 1`, `n >>>= 1` | Shift left, right or right with zero fill |
| `??=` | `cost ??= 0` | Assign only for absence |
| `&&=`, `\|\|=` | `ok &&= ready`, `ok \|\|= urgent` | Assign only when true or only when false |
| `++`, `--` | `n++`, `++n`, `n--`, `--n` | Add or subtract one |

Both positions of `++` and `--` give the same change. Neither supplies a value to a surrounding expression.

```ts {file="platform.ts" call='waiting()' gives='6'}
export function waiting(): int32 {
    let people = 6;
    people++;
    ++people;
    people--;
    --people;
    return people;
}
```

A class can [define](../types/operators.md) binary `+`, `-`, `*`, `/` and `%`. A compound assignment can use the definition if the result fits back into the destination.

## Check integer overflow

The built-in integer operations normally wrap at their width. `checked` applies to eligible arithmetic and [integer conversions](../basics/conversions.md) written inside the parentheses. A function call alone supplies no operation to check.

```ts {file="outside.ts" refused="NUM03"}
function next(n: uint8): uint8 { return n + 1; }

export function ticket(n: uint8): uint8 {
    return checked(next(n));
}
```

```errors
return checked(next(n));
       ^ NUM03 This arithmetic scope has no applicable operation.
```

Put the request around the operation inside the function. A callback or a user-defined operator likewise needs any check in its own body.

```ts {file="inside.ts" call='ticket(255)' throws="The result does not fit the type"}
function next(n: uint8): uint8 { return checked(n + 1); }

export function ticket(n: uint8): uint8 { return next(n); }
```

A checked left shift also tests whether the shifted value fits. Bounds, shift counts and division by zero have their [own checks](../errors/fallible.md) in either mode.
