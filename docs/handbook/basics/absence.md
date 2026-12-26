---
title: "Missing values"
description: "Write null for a missing value and include it in the type. Test for it before using the value, or give a default."
spec: ["VALUES.md", "LANGUAGE.md", "lld/04-unions.md"]
---

## Leave room for a missing value

A book can be free or have no recorded price. Use zero for a free book. Use `null` when the price is unknown. The vertical bar in `int32 | null` gives a choice between two types, called a [union](../types/unions.md).

```ts {file="book.ts" call='[price("free"), price("paper"), price("other")]' gives="[0, 500, null]"}
export function price(edition: string): int32 | null {
    if (edition === "free") { return 0; }
    if (edition === "paper") { return 500; }
    return null;
}
```

A plain `int32` cannot hold `null`. The compiler checks that each path through the function returns a value its caller expects.

```ts {file="book.ts" refused="BODY02"}
export function price(known: boolean): int32 {
    if (known) { return 500; }
    return null;
}
```

```errors
return null;
       ^ BODY02 expected int32 found null The value does not have the type that this place asks for.
```

In TypeScript a program can distinguish `undefined` from `null`. Tsonic treats the two spellings as one absence, in a type and as a value. An uninitialised [variable](scope.md) is different. Reading it is an error.

```ts {file="missing.ts" call="missing()" gives="true"}
export function missing(): boolean {
    const value: undefined = null;
    return value === undefined && null === undefined;
}
```

## Check before doing arithmetic

An arithmetic operation needs a number. The compiler refuses this addition because the price might be missing.

```ts {file="postage.ts" refused="BODY03"}
export function withPostage(price: int32 | null): int32 {
    return price + 95;
}
```

```errors
return price + 95;
       ^ BODY03 expected Numeric found int32 | null An operand has an incompatible type for this operation. The value can be null. Test it with === null first, or say with ?? what counts instead.
```

Return early for the missing case. In the remaining lines the compiler knows that `price` is an integer. This is called narrowing. A later assignment can change which case the variable holds.

```ts {file="postage.ts" call="[withPostage(null), withPostage(0)]" gives="[null, 95]"}
export function withPostage(price: int32 | null): int32 | null {
    if (price === null) { return null; }
    return price + 95;
}
```

For a result from a call, store it once and test the stored value. A second call could return a different result. There is no postfix `!` to silence the check or `?.` to skip it.

## Supply a default

The operator `??` keeps the left value if it is present. It evaluates the right side only if the left side is absent. Zero, an empty string and `false` all count as present.

```ts {file="settings.ts" call='[label(null, null, null), label(0, "", false)]' gives='["5 days, name [guests], alerts true", "0 days, name [], alerts false"]'}
export function label(
    days: int32 | null,
    name: string | null,
    alerts: boolean | null
): string {
    const limit = days ?? 5;
    const reader = name ?? "guests";
    const enabled = alerts ?? true;
    return `${limit} days, name [${reader}], alerts ${enabled}`;
}
```

The fallback can also [throw an error](../errors/throwing.md). A function returning `never` has no path back to its caller with a result. The caller can still use the price as a number when it is present.

```ts {file="checkout.ts" call="charge(null)" throws="No recorded price"}
function missing(): never {
    throw new Error("No recorded price");
}

export function charge(price: int32 | null): int32 {
    return price ?? missing();
}
```

## Save a default only when needed

Use `??=` to fill a missing value in a variable, field or element. The program finds the destination once. It computes the replacement only if it will store it.

```ts {file="limit.ts" call="[limit(0), limit(null)]" gives="[0, 5]"}
export function limit(days: int32 | null): int32 {
    let current = days;
    current ??= 5;
    return current;
}
```

## Choose a delivery address

An order can supply an address. Otherwise use the address on the account, then a pickup point. An empty or blank line is present as a string, so this program explicitly treats it as missing before using `??`.

```ts {file="address.ts" call='[delivery("  ", "East Road"), delivery("King Street", null), delivery(null, null)]' gives='["Deliver to East Road", "Deliver to King Street", "Collect at shop"]'}
function cleaned(address: string | null): string | null {
    if (address === null) {
        return null;
    }

    const line = address.trim();
    if (line.isEmpty) {
        return null;
    }
    return line;
}

function destination(
    order: string | null,
    account: string | null
): string | null {
    return cleaned(order) ?? cleaned(account);
}

export function delivery(
    order: string | null,
    account: string | null
): string {
    const address = destination(order, account);

    if (address === null) {
        return "Collect at shop";
    }

    return "Deliver to " + address;
}
```
