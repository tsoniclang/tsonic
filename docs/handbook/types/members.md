---
title: "Private members, read-only fields and class constants"
description: "Use `private` to limit who can name a member. Use `readonly` to keep a field fixed after construction, and `static readonly` for a constant shared by the class."
spec: ["LANGUAGE.md", "lld/13-modules.md", "lld/07-evaluation.md", "OWNERSHIP.md"]
---

## Keep a field private

An ordinary field is public. A private field is accessible from code inside the class, including a method that reads another instance of the same class.

```ts {file="compare.ts" call='higher()' gives='true'}
class Bid {
    private readonly cents: int32;
    constructor(cents: int32) { this.cents = cents; }

    public beats(other: Bid): boolean {
        return this.cents > other.cents;
    }
}

export function higher(): boolean {
    return new Bid(75).beats(new Bid(60));
}
```

Writing `public` on `beats` is optional. The amount is private and can be set only once. An outside function cannot read it. Use the public `beats` method to compare bids.

```ts {file="outside.ts" refused="FIELD02"}
class Bid {
    private cents: int32;
    constructor(cents: int32) { this.cents = cents; }
}

export function amount(): int32 {
    return new Bid(75).cents;
}
```

```errors
return new Bid(75).cents;
                   ^ FIELD02 This member or constructor is inaccessible here.
```

You can mark a method, a static function or an individual [constructor](constructors.md) private too.

## Set an instance field once

The constructor gives a `readonly` field its value. Even a method with a writable receiver cannot replace it or change a value through that field.

```ts {file="fixed.ts" refused="FIELD06"}
class Parcel {
    readonly id: int32;
    constructor(id: int32) { this.id = id; }
    rename(this: mut<this>, id: int32): void { this.id = id; }
}
```

```errors
rename(this: mut<this>, id: int32): void { this.id = id; }
                                           ^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Use a separate writable field for information that changes.

```ts {file="status.ts" call='status()' gives='"7 sent"'}
class Parcel {
    readonly id: int32;
    sent: boolean;
    constructor(id: int32) {
        this.id = id;
        this.sent = false;
    }
    send(this: mut<this>): void { this.sent = true; }
}

export function status(): string {
    let parcel = new Parcel(7);
    parcel.send();
    return parcel.sent ? `${parcel.id} sent` : "waiting";
}
```

## Name a constant on the class

Write `static readonly` in that order and include the value. Use the class name even inside the class. As with [module constants](../compile-time/constants.md), you can omit the type and refer to later declarations.

```ts {file="packet.ts" call='space()' gives='62'}
class Packet {
    static readonly room = Packet.size - Packet.header;
    static readonly size: uint32 = 64;
    private static readonly header: uint32 = 2;
}

export function space(): uint32 {
    return Packet.room;
}
```

A class constant can supply a fixed size or a case of a `switch`. A value independent of the class arguments is shared. A [size that uses a static parameter](../generics/classes.md#give-a-size-a-name) belongs to each application of the class.

```ts {file="frame.ts" call='first()' gives='8'}
class Frame {
    static readonly width: uint32 = 4;
}

export function first(): uint8 {
    const bytes: uint8[Frame.width] = [8, 0, 0, 0];
    return bytes[0];
}
```

A named import gives you `Frame.width`. A namespace import gives you `network.Frame.width`. A public constant is exported with its class.

## Keep changing state on an instance

A static variable would let one call change shared state for every other call. The only static data a class can declare is a constant.

```ts {file="variable.ts" refused="SYN03"}
class Queue {
    static count: int32 = 0;
}
```

```errors
static count: int32 = 0;
            ^ SYN03 expected LParen found : The next token does not match the required syntax. An interface has only methods. In a class only a constant can be static, as in static readonly limit: uint32 = 16;
```

The compiler expects the opening parenthesis of a static function because the declaration lacks `readonly`. Give the queue a `count` field and initialize it in its constructor. A class constant shares its name space with static functions. An interface or `declare class` has no such constants.
