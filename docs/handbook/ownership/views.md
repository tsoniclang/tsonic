---
title: "Storing a borrow"
description: "A class can hold a borrow in a field. The resulting value is called a view because it depends on storage that belongs to someone else."
spec: ["OWNERSHIP.md", "LANGUAGE.md"]
---

## Read through a field

Write `borrow<T>` for a field that reads another place. The constructor binds the field to the caller's value.

```ts {file="display.ts" call='read()' gives='18'}
class Display {
    readonly source: borrow<int32>;
    constructor(source: int32) {
        this.source = source;
    }
    read(): int32 { return this.source; }
}

export function read(): int32 {
    const temperature = 18;
    const panel = new Display(temperature);
    return panel.read();
}
```

A record can hold borrows too. The function that makes it names the [origins](origins.md) of the whole record in its result type.

```ts {file="pair.ts" call="longer()" gives='"three"'}
type Pair = { left: borrow<string>, right: borrow<string> };

function pair(a: string, b: string): origins<Pair, a | b> {
    return { left: a, right: b };
}

export function longer(): string {
    const first = "three";
    const second = "one";
    const words = pair(first, second);
    const left = words.left.byteCount();
    if (left > words.right.byteCount()) { return words.left; }
    return words.right;
}
```

A borrow alone cannot be a type argument, as in `Box<borrow<int32>>`. Put it in a class or a record and use that type as the argument.

## Keep the source available

The borrow in the display stays live until the last use of the display that needs it. Writing the source before then conflicts with that read.

```ts {file="conflict.ts" refused="LOAN02"}
class Display {
    readonly source: borrow<int32>;
    constructor(source: int32) { this.source = source; }
}

export function read(): int32 {
    let temperature = 18;
    const panel = new Display(temperature);
    temperature = 21;
    return panel.source;
}
```

```errors
return panel.source;
       ^ LOAN02 This access conflicts with a loan that is still live.
```

Read first and save an independent value if the original must change.

```ts {file="save.ts" call='read()' gives='"18 to 21"'}
class Display {
    readonly source: borrow<int32>;
    constructor(source: int32) { this.source = source; }
}

export function read(): string {
    let temperature = 18;
    const panel = new Display(temperature);
    const before = panel.source.clone();
    temperature = 21;
    return `${before} to ${temperature}`;
}
```

## Store permission to change a place

A field declared with `mut` holds exclusive access. A write through the field changes the original. The caller needs writable access to the view too.

```ts {file="edit.ts" call='total()' gives='15'}
class Editor {
    slot: mut<int32>;
    constructor(slot: mut<int32>) { this.slot = slot; }
    add(this: mut<this>, amount: int32): void {
        this.slot += amount;
    }
}

export function total(): int32 {
    let cents = 10;
    let edit = new Editor(cents);
    edit.add(5);
    return cents;
}
```

Assigning through `slot` updates the number. It never redirects that field to a different number. A view holding exclusive access cannot be copied.

## Name the source in each constructor

A field can name its source in the constructor inputs. With several constructors the name applies to each one that has that parameter. Another constructor must have a unique eligible input.

```ts {file="choice.ts" call='read()' gives='7'}
class Display {
    value: borrow<int32, current>;
    constructor(current: int32, previous: int32) {
        this.value = current;
    }
    constructor(single: int32) { this.value = single; }
}

export function read(): int32 {
    const high = 7;
    const low = 4;
    const panel = new Display(high, low);
    return panel.value;
}
```

A name must appear in at least one constructor. Change the origin to `current` in this class so it matches the parameter in the previous example.

```ts {file="unknown.ts" refused="ORIGIN01"}
class Screen {
    value: borrow<int32, reading>;
    constructor(current: int32) { this.value = current; }
}
```

```errors
value: borrow<int32, reading>;
                     ^ ORIGIN01 It has to be clear from which input something borrowed comes. Name an input that is borrowed or that can hold a borrow, and name it once.
```

## Preserve the caller's source

A function can read through a borrowed display. Replacing the caller's display with one tied to a different input would change the caller's lifetime requirements, even if the function threw afterwards.

```ts {file="redirect.ts" refused="ORIGIN02"}
class Display {
    value: borrow<int32>;
    constructor(current: int32) { this.value = current; }
}

function refresh(display: mut<Display>, next: int32): void {
    display = new Display(next);
}
```

```errors
display = new Display(next);
          ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

Return a new display so the caller can see its origin.

```ts {file="fresh.ts" call='reading()' gives='8'}
class Display {
    value: borrow<int32>;
    constructor(current: int32) { this.value = current; }
}

function refresh(next: int32): Display {
    return new Display(next);
}

export function reading(): int32 {
    const next = 8;
    const display = refresh(next);
    return display.value;
}
```

A borrow of the display itself also needs that display to stay alive. Moving a view can carry its access to the original data onward. Borrowing a view that holds exclusive access lets you [borrow through it](places.md#lend-part-of-a-writable-input-again) only while the parent permission lasts.

## Keep the lifetime through a container

Moving a view into a record keeps the source borrowed. Moving the enclosing record transfers that dependency along with the view.

```ts {file="container.ts" call='read()' gives='16'}
class Gauge {
    reading: borrow<int32>;
    constructor(value: int32) { this.reading = value; }
}

export function read(): int32 {
    const weight = 16;
    const parcel = { code: "A", gauge: new Gauge(weight) };
    const shipment = move(parcel);
    return shipment.gauge.reading;
}
```

The same rule follows actual fields through generic classes and collections. A type parameter that no field uses stores nothing. If cleanup reads a view, its source must last through that cleanup. A local borrow cannot be put into a long-lived reference object or a [shared owner](../concurrency/shared.md).

## Edit a pair of balances

A transfer can hold permission to change two amounts without owning either account. The bank keeps the accounts. After the last operation on the transfer it can read both updated balances.

```ts {file="transfer.ts" call="balances()" gives='"70 and 50"'}
type Account = { cents: int32 };

class Transfer {
    debit: mut<int32, from>;
    credit: mut<int32, to>;

    constructor(from: mut<int32>, to: mut<int32>) {
        this.debit = from;
        this.credit = to;
    }

    pay(this: mut<this>, amount: int32): void {
        if (amount > this.debit) { return; }
        this.debit -= amount;
        this.credit += amount;
    }
}

export function balances(): string {
    let cash: Account = { cents: 100 };
    let card: Account = { cents: 20 };
    let transfer = new Transfer(cash.cents, card.cents);
    transfer.pay(20);
    transfer.pay(10);
    return `${cash.cents} and ${card.cents}`;
}
```
