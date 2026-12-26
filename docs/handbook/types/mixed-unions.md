---
title: "Records and classes in one union"
description: "A record and a class can offer the same fields while keeping distinct types. Read shared fields directly and narrow the union for the rest."
spec: ["lld/20-records-and-patterns.md", "lld/04-unions.md", "VALUES.md"]
---

## Read a public field

A delivery has an address. A collection has a counter number. Both have a name, so a label needs no test.

```ts {file="label.ts" call='label()' gives='"Mira"'}
class Collection {
    readonly name: string;
    counter: int32;
    constructor(name: string, counter: int32) {
        this.name = name;
        this.counter = counter;
    }
}

type Order = Collection | { name: string, address: string };

function customer(order: Order): string {
    return order.name;
}

export function label(): string {
    return customer(new Collection("Mira", 3));
}
```

A shared field has the same type on every remaining member. You can read it, copy it or lend it for reading. A field holding a function can be called. Instance methods require a single class.

## Ask which service to use

A record literal builds a record, even if a class has fields of those names. Use `new` for the class. After a test each branch sees its own type.

```ts {file="route.ts" call='route()' gives='"Dock Road"'}
class Collection {
    desk(): string { return "Front counter"; }
}

type Order = Collection | { address: string };

function routeTo(order: Order): string {
    if (is<Collection>(order)) {
        return order.desk();
    }
    return order.address;
}

export function route(): string {
    return routeTo({ address: "Dock Road" });
}
```

## Change only a selected member

Reading one field can work across several members. A write or a move requires one member to be left.

```ts {file="rename.ts" refused="FIELD06"}
class WalkIn {
    name: string;
    constructor(name: string) { this.name = name; }
}

function correct(order: mut<WalkIn | { name: string }>): void {
    order.name = "Lee";
}
```

```errors
order.name = "Lee";
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

The message suggests changing the binding. Here the value is already writable and both members have a writable name. Select one member before writing to that field.

```ts {file="select.ts" call='name()' gives='"Lee"'}
class WalkIn {
    name: string;
    constructor(name: string) { this.name = name; }
}

function correct(order: mut<WalkIn | { name: string }>): void {
    if (is<WalkIn>(order)) {
        order.name = "Lee";
    }
    else {
        order.name = "Lee";
    }
}

export function name(): string {
    let order: WalkIn | { name: string } = new WalkIn("Lea");
    correct(order);
    return order.name;
}
```

## Pick the type of a literal

The compiler tries the record members with exactly the supplied names. Exactly one must fit. The integer literal here fits both sizes.

```ts {file="ambiguous.ts" refused="RECORD02"}
type Count = { pieces: int8 } | { pieces: int32 };
function small(): Count {
    return { pieces: 1 };
}
```

```errors
return { pieces: 1 };
       ^ RECORD02 No member of the expected union fits the literal, or more than one does. If several fit, give a value its type, as in { n: int32(1) }.
```

Write a conversion on the field. The compiler checks the alternatives without running the expression twice.

```ts {file="decide.ts" call='small()' gives='true'}
type Count = { pieces: int8 } | { pieces: int32 };

function compact(count: Count): boolean {
    return is<{ pieces: int8 }>(count);
}

export function small(): boolean {
    return compact({ pieces: int8(1) });
}
```

A record with `pieces: int8 | int32` has a single type and a choice inside one field. The two alternatives of `Count` put the choice around the entire record.
