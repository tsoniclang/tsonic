---
title: "Storing a borrow"
description: "A class can hold a borrow in a field. The resulting value is called a view because it depends on storage that belongs to someone else."
spec: ["OWNERSHIP.md", "lld/03-ownership.md", "lld/01-source-to-signatures.md"]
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

A direct borrow cannot be a record field or a type argument. A class can name the borrow and its [origin](origins.md) together. That class can then be stored inside other values.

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
    const before = copy(panel.source);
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

The same rule follows actual fields through generic classes and collections. A local borrow cannot be put into a long-lived reference object or a [shared owner](../concurrency/shared.md).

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
        if (amount > this.debit) return;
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
