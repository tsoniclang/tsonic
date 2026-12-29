---
title: "Generic classes"
description: "A generic class uses its type parameters in fields, constructors and methods. Choose the arguments when you name the class type or create an instance."
spec: ["GENERICS.md", "OWNERSHIP.md", "lld/05-generics.md"]
---

## Choose the item type

A container can hold any one type chosen at construction. This locker owns its contents. Its method lends them to the caller.

```ts {file="locker.ts" call='contents()' gives='"hat 12"'}
class Locker<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
    read(): borrow<T, this> { return this.item; }
}

export function contents(): string {
    const cloakroom = new Locker<string>("hat");
    const number = new Locker<int32>(12);
    return `${cloakroom.read()} ${number.read()}`;
}
```

The two lockers have different types. A constructor takes the class arguments already chosen. Its ordinary inputs cannot choose different ones.

## Give a size a name

Use a class constant when a field and a method need the same calculation. Here each sample occupies two entries.

```ts {file="ring.ts" call='read()' gives='8'}
import { comptime } from "lang:comptime";

class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    private readonly items: int32[Ring.size];

    constructor(items: owned<int32[Ring.size]>) {
        this.items = move(items);
    }

    width(): uint32 { return Ring.size; }
}

export function read(): uint32 {
    const ring = new Ring<4>(new int32[8]());
    return ring.width();
}
```

The constructor of `Ring<4>` takes eight entries. The one on `Ring<3>` takes six. Within the class, `Ring.size` has the current value of `N` available. Outside the class, write the known length or use a named constant. Writing `Ring.size` by itself would leave `N` unspecified. A static function has no current application, so give it a static parameter of its own.

## Use several parameters

A record alias can also take parameters. Use separate names when the key and the value need different types.

```ts {file="entry.ts" call='caption()' gives='"row 5"'}
type Entry<Key, Value> = { key: Key, value: Value };

export function caption(): string {
    const seat: Entry<string, int32> = { key: "row", value: 5 };
    return `${seat.key} ${seat.value}`;
}
```

## Keep types separate

A locker of integers cannot stand in for a locker of optional integers. A caller of the second type might put `null` in it.

```ts {file="widen.ts" refused="CALL03"}
class Locker<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

function read(box: Locker<int32 | null>): int32 {
    return box.item ?? 0;
}

export function number(): int32 {
    return read(new Locker<int32>(4));
}
```

```errors
return read(new Locker<int32>(4));
            ^ CALL03 expected Locker<int32 | null> found Locker<int32> The argument does not match its parameter.
```

Choose the wider type when constructing the locker, even when its first value is present.

```ts {file="optional.ts" call='number()' gives='4'}
class Locker<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

export function number(): int32 {
    const box = new Locker<int32 | null>(4);
    return box.item ?? 0;
}
```

## Give a method its own input type

A method can introduce a second type for one call. Here the value stored in the class stays fixed. The result of the calculation can change each time.

```ts {file="method.ts" call='price()' gives='15'}
class Stock<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }

    inspect<U extends int32 | float64>(read: (item: T) => U): U {
        return read(this.item);
    }
}

export function price(): int32 {
    const stock = new Stock<string>("tea");
    return stock.inspect<int32>(name => name === "tea" ? 15 : 0);
}
```

## Return the type supplied to a method

A generic result can carry a borrow. Even if the argument can be copied, the compiler needs to know whether the result depends on the receiver or on the argument. The receiver is the object before the dot.

```ts {file="origin.ts" refused="ORIGIN01"}
import { Clone } from "lang:capabilities";

interface Backup {
    take<T extends Clone>(item: T): T;
}
```

```errors
take<T extends Clone>(item: T): T;
                                   ^ ORIGIN01 It has to be clear from which input something borrowed comes. It can come from more than one input. Write origins<T, a | b>, or borrow<T, a> and mut<T, a>, with the names of the inputs that it comes from.
```

Name the input as the [origin](../ownership/origins.md) in both signatures. The result can then depend on `item` alone.

```ts {file="backup.ts" call="saved()" gives="8"}
import { Clone } from "lang:capabilities";

interface Backup {
    take<T extends Clone>(item: T): origins<T, item>;
}

class Local implements Backup {
    take<T extends Clone>(item: T): origins<T, item> {
        return item.clone();
    }
}

export function saved(): int32 {
    const backup = new Local();
    return backup.take(8);
}
```

## Create values with a static function

There is one static function on the class. It has no instance from which to get `T`. Give the function its own parameter.

```ts {file="make.ts" call='size()' gives='2'}
class Parcel<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }

    static pack<U>(item: owned<U>): Parcel<U> {
        return new Parcel<U>(move(item));
    }
}

export function size(): uint32 {
    const names: string[] = ["Al", "Mo"];
    const parcel = Parcel.pack(move(names));
    return parcel.item.len();
}
```

If the contents carry a borrow, the parcel keeps that dependency. See [storing a borrow](../ownership/views.md).

## Keep a history of readings

The history owns a list of one element type. Each new reading moves into the list. The caller can borrow a reading by position without copying the list or its elements.

```ts {file="history.ts" call="weather()" gives='"Bay 18"'}
type Weather = { station: string, degrees: int32 };

class History<T> {
    private readings: T[];

    constructor() {
        this.readings = [];
    }

    add(this: mut<this>, value: owned<T>): void {
        this.readings.push(move(value));
    }

    at(index: uint32): borrow<T, this> {
        return this.readings[index];
    }
}

export function weather(): string {
    let log = new History<Weather>();
    log.add({ station: "Hill", degrees: 15 });
    log.add({ station: "Bay", degrees: 18 });
    const chosen = log.at(1);
    const station = chosen.station;
    return `${station} ${chosen.degrees}`;
}
```
