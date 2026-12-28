---
title: "Classes with identity"
description: "Use `@reference` when two instances with equal fields still represent different things. The instance has an identity and one owner."
spec: ["OWNERSHIP.md", "lld/03-ownership.md", "lld/09-concurrency.md"]
---

## Compare two instances

The operator `===` checks whether two inputs refer to the same instance. Here the same gate is seen twice through read access.

```ts {file="same.ts" call='sameGate()' gives='true'}
import { reference } from "lang:classes";

@reference
class Gate {
    number: int32;
    constructor(number: int32) { this.number = number; }
}

function same(left: Gate, right: Gate): boolean {
    return left === right;
}

export function sameGate(): boolean {
    const gate = new Gate(4);
    return same(gate, gate);
}
```

A second construction makes a separate gate, even with the same number.

```ts {file="different.ts" call='different()' gives='true'}
import { reference } from "lang:classes";

@reference
class Gate {
    number: int32;
    constructor(number: int32) { this.number = number; }
}

export function different(): boolean {
    const first = new Gate(4);
    const second = new Gate(4);
    return first !== second;
}
```

For an ordinary value class, compare the fields that matter to the application.

## Move an instance

A transfer keeps the identity. Like any other move it leaves the old name without a value.

```ts {file="hand.ts" call='status()' gives='true'}
import { reference } from "lang:classes";

@reference
class Door {
    open: boolean;
    constructor() { this.open = false; }
}

function unlock(door: mut<Door>): void { door.open = true; }

export function status(): boolean {
    let front = new Door();
    unlock(front);
    const exit = move(front);
    return exit.open;
}
```

The ability to change a door comes from `mut`, even with `@reference`. An input that only reads cannot change the object.

## Keep the owner unique

In TypeScript two variables often hold the same object after assignment. A reference class here permits neither implicit nor explicit copying.

```ts {file="copy.ts" refused="CAP04"}
import { reference } from "lang:classes";

@reference
class Gate {}

export function pair(): void {
    const first = new Gate();
    const second = first.clone();
}
```

```errors
const second = first.clone();
                    ^ CAP04 The value does not support the requested copy.
```

If two parts of a calculation need the same gate, lend it to both. To keep several owners of a shared value see [Rc](../concurrency/shared.md).

## Keep identity separate from a label

Use a field comparison when the question is whether two objects have the same label. Here a replacement device has the old serial number but gets its own identity.

```ts {file="replacement.ts" call='compare()' gives='"true false"'}
import { reference } from "lang:classes";

@reference
class Scanner {
    readonly serial: string;
    constructor(serial: string) { this.serial = serial; }
}

export function compare(): string {
    const old = new Scanner("S9");
    const fresh = new Scanner("S9");
    return `${old.serial === fresh.serial} ${old === fresh}`;
}
```

Identity gives no guarantee of a fixed memory address. An object cannot keep a borrow into its own storage because a transfer could relocate that storage. Persistent fields of a reference class cannot keep [loans of local values](views.md).

## Find a device after a transfer

Two scanners have the same model. A repair desk has to recognize the particular scanner it borrowed from the customer. The check compares identities after the scanner changes owners.

```ts {file="repair.ts" call="repair()" gives='"same unit, different unit"'}
import { reference } from "lang:classes";

@reference
class Scanner {
    model: string;
    checked: boolean;

    constructor(model: string) {
        this.model = model;
        this.checked = false;
    }
}

function inspect(device: owned<Scanner>): Scanner {
    device.checked = true;
    return move(device);
}

function match(record: Scanner, device: Scanner): string {
    return record === device ? "same unit" : "different unit";
}

export function repair(): string {
    const device = new Scanner("Q");
    const spare = new Scanner("Q");
    const returned = inspect(move(device));
    const first = match(returned, returned);
    const other = match(returned, spare);
    return first + ", " + other;
}
```
