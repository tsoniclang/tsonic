---
title: "Type aliases"
description: "Give a type a name with `type`. Use that name wherever you would otherwise repeat the type."
spec: ["LANGUAGE.md", "VALUES.md"]
---

## Name a unit

A function that takes `Cents` takes an `int32`. Both spellings work at the call, and both allow the same operations.

```ts {file="postage.ts" call='postage()' gives='350'}
type Cents = int32;

function withStamp(price: Cents): Cents {
    return price + 50;
}

export function postage(): int32 {
    const fee: int32 = 300;
    return withStamp(fee);
}
```

An alias documents a unit. It cannot stop someone passing a count of stamps in place of a price. To keep two units apart, give each unit a [checked scalar type](../generics/where.md#name-a-checked-scalar) with its own check, or use different [classes](classes.md).

## Reuse a record

A type name can refer to another alias. Here the list uses `Stop`, and the function uses `Route`. Neither alias makes a constructor.

```ts {file="route.ts" call='distance()' gives='19'}
type Stop = { name: string, km: int32 };
type Route = Stop[];

export function distance(): int32 {
    const route: Route = [
        { name: "Mill", km: 7 },
        { name: "Harbour", km: 12 }
    ];
    let km = 0;
    for (const stop of route) { km += stop.km; }
    return km;
}
```

Write `export type Route = Stop[]` to make the name available to other files. A type import brings in the name without creating a variable.

## Group alternatives

Parentheses put the alternatives inside the list. Without them `string | int32[]` means one string or a list of integers.

```ts {file="labels.ts" call='label()' gives='42'}
type Label = string | int32;
type Labels = (string | int32)[];

function number(label: Label): int32 {
    if (is<int32>(label)) { return label; }
    return 0;
}

export function label(): int32 {
    const labels: Labels = ["bay", 42];
    return number(labels[1]);
}
```

## Use different types for each field

After the name, write the types that a caller must supply between angle brackets. The first argument replaces `A` and the second replaces `B`.

```ts {file="pair.ts" call='tag()' gives='"apples 12"'}
type Pair<A, B> = { first: A, second: B };
type Stock = Pair<string, int32>;

export function tag(): string {
    const stock: Stock = { first: "apples", second: 12 };
    return `${stock.first} ${stock.second}`;
}
```

You can give trailing parameters [default types](../generics/inference.md). Without defaults, supply the full list.

```ts {file="short.ts" refused="SIG03"}
type Pair<A, B> = { first: A, second: B };
type Stock = Pair<string>;
```

```errors
type Stock = Pair<string>;
             ^ SIG03 expected 2 found 1 Supply the number of type arguments required by this declaration.
```

## Break a cycle

The compiler expands aliases to find the type. Following the names in either direction here leads back to the starting point.

```ts {file="cycle.ts" refused="BIND03"}
type Contents = Folder[];
type Folder = { name: string, children: Contents };
```

```errors
type Folder = { name: string, children: Contents };
                                        ^ BIND03 Expanding this type alias leads back to its own definition.
```

Put a class between the two names, as in the [catalogue of sections](records.md#refer-back-to-a-record). The class supplies an identity for the type. A list lets the number of levels vary. A fixed array with a positive length would still store a child inside its parent. An array of length zero stores no child, though its element type must still be valid.
