---
title: "Conditions"
description: "An `if` statement chooses which steps run. A conditional expression chooses one of two values. Both need a boolean test."
spec: ["LANGUAGE.md", "lld/02-functions.md", "lld/04-unions.md"]
---

## Take one path

The first true condition selects its block. The final `else` handles the remaining cases. Omit it if there is nothing to do there.

```ts {file="fare.ts" call='[fare(4),fare(11),fare(30)]' gives='[0,50,100]'}
export function fare(age: int32): int32 {
    if (age < 6) {
        return 0;
    } else {
        if (age < 16) {
            return 50;
        } else {
            return 100;
        }
    }
}
```

An `else` belongs to the nearest unmatched `if`. Braces make the grouping visible.

## Test the condition you mean

Tsonic has no implicit test of whether a number is nonzero or a string is nonempty.

```ts {file="count.ts" refused="BODY03"}
export function message(count: int32): string {
    if (count) { return "in stock"; }
    return "sold out";
}
```

```errors
if (count) { return "in stock"; }
    ^ BODY03 expected boolean found int32 An operand has an incompatible type for this operation.
```

Compare the count to zero. Use `!` on a boolean to reverse its meaning.

```ts {file="available.ts" call='message(2)' gives='"in stock"'}
export function message(count: int32): string {
    const empty = count === 0;
    if (!empty) { return "in stock"; }
    return "sold out";
}
```

## Skip unnecessary work

With `&&`, the second test runs only when the first succeeds. With `||`, it runs only when the first fails. Here a missing limit never reaches either comparison.

```ts {file="limits.ts" call='limits()' gives='"true, true"'}
function over(value: int32, limit: int32 | null): boolean {
    return limit !== null && value > limit;
}

function allowed(value: int32, limit: int32 | null): boolean {
    return limit === null || value <= limit;
}

export function limits(): string {
    return `${over(8, 6)}, ${allowed(8, null)}`;
}
```

The right side still has to make sense at compile time. Put parentheses around mixed tests to make the intended grouping clear.

## Choose a value

In `test ? first : second` only the selected expression runs. The expressions need a common type, a declared union or a result that adds absence. A path that cannot return supplies no value.

A declared result type guides both arms. Without one, a number or a calculation on literals takes the number type of the other arm. Here the inner choice gives `1` the type of `x`, then the outer choice gives `0` that same type. Both arms must fit, even if the test is always true.

```ts {file="level.ts" call="[level(false, false, 2.5), level(true, true, 2.5), level(true, false, 2.5)]" gives="[0, 1, 2.5]"}
export function level(
    enabled: boolean,
    full: boolean,
    x: float32
): float32 {
    const value = enabled ? (full ? 1 : x) : 0;
    return value;
}
```

```ts {file="divide.ts" call='[average(12,3),average(12,0)]' gives='[4,0]'}
export function average(sum: int32, count: int32): int32 {
    return count === 0 ? 0 : sum / count;
}
```

## Carry a test past a return

A path that leaves the function contributes no possible values to the next statement. After the early return, the compiler knows the address exists.

```ts {file="address.ts" call='address()' gives='"West"'}
type Address = { street: string };

function line(address: Address | null): string {
    if (address === null) { return "collection"; }
    return address.street;
}

export function address(): string {
    return line({ street: "West" });
}
```

A later change can invalidate that information. See [unions and narrowing](../types/unions.md).
