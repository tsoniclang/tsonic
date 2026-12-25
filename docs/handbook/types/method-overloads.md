---
title: "Several methods with one name"
description: "Use one method name for related calls with different inputs. The compiler chooses the method before checking whether the receiver permits the operation."
spec: ["GENERICS.md", "lld/05-generics.md", "lld/17-arrays.md"]
---

## Accept text and numbers

The two methods here add an item to the same receipt. One accepts the full label, the other formats an item number.

```ts {file="lines.ts" call='receipt()' gives='"tea #7"'}
class Receipt {
    text: string;
    constructor() { this.text = ""; }
    add(this: mut<this>, label: string): void {
        this.text += label;
    }
    add(this: mut<this>, number: int32): void {
        this.text += ` #${number}`;
    }
}

export function receipt(): string {
    let bill = new Receipt();
    bill.add("tea");
    bill.add(7);
    return bill.text;
}
```

Each declaration has its own body and visibility. Outside the class, only public methods take part. The [selection rules](../functions/selection.md) also apply to generic methods and methods with [remaining inputs](../functions/rest.md).

## Separate the two kinds of call

The class name selects static functions. A value selects instance methods. These groups can share a name.

```ts {file="rate.ts" call='charge()' gives='250'}
class Rate {
    cents(): int32 { return 50; }
    static cents(packs: int32): int32 { return packs * 100; }
    static cents(label: string): int32 {
        return label === "sample" ? 0 : 100;
    }
}

export function charge(): int32 {
    const rate = new Rate();
    return rate.cents() + Rate.cents(2) + Rate.cents("sample");
}
```

## Give a change its own name

The receiver does not distinguish overloads. The two methods here both take zero ordinary inputs.

```ts {file="duplicate.ts" refused="BIND01"}
class Queue {
    size(): int32 { return 0; }
    size(this: mut<this>): int32 { return 0; }
}
```

```errors
size(this: mut<this>): int32 { return 0; }
^ BIND01 This name is already declared in the same scope, or one assignment writes this place twice.
```

The duplicate here is the input signature of `size`. Use different names for operations that differ only in how they take the receiver.

```ts {file="separate.ts" call='before()' gives='6'}
class Meter {
    reading: int32;
    constructor(reading: int32) { this.reading = reading; }
    read(): int32 { return this.reading; }
    reset(this: mut<this>): void { this.reading = 0; }
}

export function before(): int32 {
    let meter = new Meter(6);
    const value = meter.read();
    meter.reset();
    return value;
}
```

An instance field and method cannot share a name. A cleanup or completion method also needs its own name. For instance, a method marked `@drop` cannot have another overload.

## Implement one requirement

An interface gives each name one signature. The method with matching inputs must satisfy the whole requirement. Only that signature is available through an interface value.

```ts {file="interface.ts" call='tag()' gives='"#42"'}
interface Printer { print(number: int32): string; }

class Tag implements Printer {
    print(number: int32): string { return `#${number}`; }
    print(text: string): string { return text; }
}

function ticket(printer: Printer): string {
    return printer.print(42);
}

export function tag(): string {
    return ticket(new Tag());
}
```

The other overload is still available on a `Tag`. See [interface values](interface-values.md) for the type a caller sees.
