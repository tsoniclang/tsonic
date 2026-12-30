---
title: "Type constructors"
description: "A type constructor takes one or more types to make a type. With `typefn` a generic parameter can stand for a class or alias that still needs arguments."
spec: ["GENERICS.md", "LANGUAGE.md"]
---

## Keep the choice in one place

A reader of a settings file may find a missing port or a missing flag. The rest of the application needs both. Use one declaration for the fields and choose how each type handles absence. Here `F extends typefn<1>` means that `F` takes one type argument.

```ts {file="settings.ts" call='port()' gives='8080'}
import { typefn } from "lang:comptime";

type Maybe<T> = T | null;
type Present<T> = T;

type Settings<F extends typefn<1>> = {
    port: F<int32>,
    secure: F<boolean>
};

function resolve(raw: Settings<Maybe>): Settings<Present> {
    return { port: raw.port ?? 8080, secure: raw.secure ?? false };
}

export function port(): int32 {
    const raw: Settings<Maybe> = { port: null, secure: true };
    return resolve(raw).port;
}
```

In `Settings<Maybe>` each field may be `null`. In `Settings<Present>` the port is an `int32` and the flag is a `boolean`. The `resolve` function supplies the missing defaults.

## Apply a type twice

A box needs an item type. Write `F extends typefn<1>` for something that accepts one type argument. Here the alias applies the chosen constructor twice.

```ts {file="nested.ts" call='value()' gives='8'}
import { typefn } from "lang:comptime";

class Box<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

type Nested<F extends typefn<1>, T> = F<F<T>>;

export function value(): int32 {
    const parcel: Nested<Box, int32> =
        new Box<Box<int32>>(new Box<int32>(8));
    return parcel.item.item;
}
```

`Nested<Box, int32>` expands to `Box<Box<int32>>`. This use of a parameter as a type constructor goes beyond TypeScript. No class object is passed at run time.

## Supply an alias

An alias can choose some arguments of another declaration in advance. Here `Labelled` fixes the key type and leaves the value open.

```ts {file="entry.ts" call='price()' gives='80'}
import { typefn } from "lang:comptime";

type Entry<K, V> = { key: K, value: V };
type Labelled<T> = Entry<string, T>;
type Price<F extends typefn<1>> = F<int32>;

export function price(): int32 {
    const row: Price<Labelled> = { key: "tea", value: 80 };
    return row.value;
}
```

You can also leave one argument open in place. `Entry<string, _>` fixes the key and takes the value, just like `Labelled`.

```ts {file="open.ts" call='price()' gives='80'}
import { typefn } from "lang:comptime";

type Entry<K, V> = { key: K, value: V };
type Price<F extends typefn<1>> = F<int32>;

export function price(): int32 {
    const row: Price<Entry<string, _>> = { key: "tea", value: 80 };
    return row.value;
}
```

A type constructor must take exactly the required number of arguments. Passing `Entry` directly to `Price` would leave a second argument unsupplied.

```ts {file="arity.ts" refused="KIND02"}
import { typefn } from "lang:comptime";

type Entry<K, V> = { key: K, value: V };
type Price<F extends typefn<1>> = F<int32>;
type Row = Price<Entry>;
```

```errors
type Row = Price<Entry>;
                 ^ KIND02 expected 1 found 2 The type constructor does not match the required kind or arity.
```

## Take two arguments

The number in `typefn<2>` is a positive literal. Each application supplies both types, even if a declaration normally gives one of its arguments a default.

```ts {file="two.ts" call='book()' gives='"Bay"'}
import { typefn } from "lang:comptime";

type Pair<A, B> = { first: A, second: B };
type Booking<F extends typefn<2>> = F<int32, string>;

export function book(): string {
    const seat: Booking<Pair> = { first: 9, second: "Bay" };
    return seat.second;
}
```

## Provide an operation on the result

Knowing that `F` accepts a type tells the function nothing about fields on `F<int32>`. Nor does it promise that the result can be copied, stored indefinitely or discarded without finishing it. Supply a function that knows the chosen container.

```ts {file="read.ts" call='amount()' gives='15'}
import { typefn } from "lang:comptime";

type Price<T> = { cents: T };

function read<F extends typefn<1>>(
    item: F<int32>, amount: (row: F<int32>) => int32
): int32 {
    return amount(item);
}

export function amount(): int32 {
    const price: Price<int32> = { cents: 15 };
    return read<Price>(price, row => row.cents);
}
```

## Leave the constructor out at a call

A value whose class takes exactly the required number of arguments supplies `F` by itself. `Box<int32>` gives `Box`.

```ts {file="found.ts" call='kept()' gives='true'}
import { typefn } from "lang:comptime";

class Box<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

function holds<F extends typefn<1>, X>(value: F<X>): boolean {
    return true;
}

export function kept(): boolean { return holds(new Box<int32>(4)); }
```

A class with two arguments leaves a choice, because either one could be open. Write the constructor there, for example `holds<Pair<_, string>, int32>(pair)`. A record type names no constructor, so write `F` as in the example before. A [claim](claims.md) that names the constructor also supplies it.

## Give a constructor a default

A class, an interface or an alias can state the constructor it uses when the caller gives none.

```ts {file="default.ts" call='read()' gives='3'}
import { typefn } from "lang:comptime";

class Box<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

class Settings<F extends typefn<1> = Box> {
    port: F<int32>;
    constructor(port: owned<F<int32>>) { this.port = move(port); }
}

export function read(): int32 {
    const settings = new Settings(new Box<int32>(3));
    return settings.port.item;
}
```

If the constructor only accepts some types, state [bounds on its arguments](constructor-bounds.md).
