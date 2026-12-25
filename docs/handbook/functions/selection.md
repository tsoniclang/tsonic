---
title: "How an overload is chosen"
description: "The compiler looks for a declaration that fits all the arguments. If more than one fits, it compares them one argument at a time."
spec: ["GENERICS.md", "lld/05-generics.md", "lld/04-unions.md"]
---

## Prefer an exact match

First the name, visibility, number of inputs and written type arguments put limits on the choices. The compiler works out missing type arguments and checks their bounds. Here both functions take the number, but one matches its exact type.

```ts {file="exact.ts" call='price()' gives='"number"'}
function show(value: int32 | string): string { return "either"; }
function show(value: int32): string { return "number"; }

export function price(): string {
    return show(42);
}
```

A match through a union and a match through an implemented [interface](../types/interfaces.md) have the same lower rank. An arrow that leaves off inputs ranks below both. Among such arrows, omitting fewer inputs wins.

## Fix a numeric choice

For a written number the default type wins when it fits. For `10` that type is `int32`. Here only two other types are available, and neither wins.

```ts {file="wide.ts" refused="CALL04"}
function width(value: int16): string { return "signed"; }
function width(value: uint16): string { return "unsigned"; }

export function field(): string { return width(10); }
```

```errors
export function field(): string { return width(10); }
                                         ^ CALL04 No single overload is a better match than all the others.
```

The message lists the tied declarations. Supply an input with a type. Reordering the declarations or changing the expected result cannot break a tie.

```ts {file="explicit.ts" call='field()' gives='"unsigned"'}
function width(value: int16): string { return "signed"; }
function width(value: uint16): string { return "unsigned"; }

export function field(): string { return width(uint16(10)); }
```

## Compare all arguments

To win, a declaration must do at least as well for every input and better for at least one. A better match on the left cannot cancel a worse one on the right.

```ts {file="cross.ts" refused="CALL04"}
function rate(days: int32, km: int16): int32 { return 10; }
function rate(days: int16, km: int32): int32 { return 20; }

export function fee(): int32 { return rate(2, 6); }
```

```errors
export function fee(): int32 { return rate(2, 6); }
                                      ^ CALL04 No single overload is a better match than all the others.
```

Choose the first with `rate(2, int16(6))`. A value that already has a numeric type keeps it through selection.

## Compare collections

An array literal has a grade for each element and one for the collection. A fixed array wins over a list or a slice when all the elements match equally well. A list and a slice tie.

```ts {file="pair.ts" call='kind()' gives='"pair"'}
function kindOf(items: int32[]): string { return "list"; }
function kindOf(items: int32[2]): string { return "pair"; }

export function kind(): string { return kindOf([2, 5]); }
```

With [remaining arguments](rest.md) the call supplies individual items. Only those arguments count, so the collected array gives no preference.

## Try a fixed signature first

If any ordinary signature fits, a declaration collecting the remaining arguments waits out that call. Within each group the compiler tries inference without [claims](../generics/claims.md) before using them. A claim never settles a tie.

```ts {file="fixed.ts" call='[one(),two()]' gives='["single","batch"]'}
function pack(item: int32): string { return "single"; }
function pack(...items: Slice<int32>): string { return "batch"; }

export function one(): string { return pack(1); }
export function two(): string { return pack(1, 2); }
```

## Keep a generic choice

A type parameter stands for every type its bound allows. A call in a generic body must work for all of them. Putting a particular type into that body later cannot change the chosen function.

```ts {file="generic.ts" call='print()' gives='"general"'}
function label<T>(item: T): string { return "general"; }
function label(item: int32): string { return "integer"; }

function relay<T>(item: T): string {
    return label(item);
}

export function print(): string { return relay<int32>(7); }
```

The generic declaration has no penalty. A direct `label(int32(7))` would tie. After selection the compiler checks moves, permission to change the inputs and the use of the result. It never retries a worse match to avoid an access error.
