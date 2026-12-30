---
title: "Operators of a class"
description: "A class can define what addition, subtraction, multiplication, division and remainder mean for its values. Each operation is a public static function with two inputs."
spec: ["GENERICS.md", "VALUES.md"]
---

## Add two amounts

Write `static [operators.add]` inside the class. Both operands are read in source order. Return a fresh value to leave the operands unchanged.

```ts {file="bill.ts" call='total()' gives='375'}
import { operators } from "lang:arithmetic";

class Price {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }

    static [operators.add](left: Price, right: Price): Price {
        return new Price(left.cents + right.cents);
    }
}

export function total(): int32 {
    const goods = new Price(325);
    const bag = new Price(50);
    return (goods + bag).cents;
}
```

The five names are `operators.add` for `+`, `operators.subtract` for `-`, `operators.multiply` for `*`, `operators.divide` for `/` and `operators.remainder` for `%`. You cannot define a new spelling, change precedence or redefine equality.

## Give each side its own type

At least one operand must be an instance of the enclosing class. A price times an integer can mean the cost of that many items.

```ts {file="quantity.ts" call='cost()' gives='450'}
import { operators } from "lang:arithmetic";

class Price {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static [operators.multiply](price: Price, units: int32): Price {
        return new Price(price.cents * units);
    }
}

export function cost(): int32 {
    let line = new Price(150);
    line *= 3;
    return line.cents;
}
```

A compound assignment stores the result back in the original place. If the operation returns a different type, use a new variable.

## Compute the loose change

A voucher covers a whole number of cents. Subtract a purchase first. The remainder after using as many vouchers as possible is the cash left over.

```ts {file="vouchers.ts" call='change()' gives='25'}
import { operators } from "lang:arithmetic";

class Amount {
    private readonly cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static [operators.subtract](a: Amount, b: Amount): Amount {
        return new Amount(a.cents - b.cents);
    }
    static [operators.remainder](a: Amount, voucher: int32): int32 {
        return a.cents % voucher;
    }
}

export function change(): int32 {
    const balance = new Amount(500) - new Amount(175);
    return balance % 100;
}
```

Each operator takes two ordinary read inputs. Subtraction here produces another amount. The remainder gives a count of cents.

## Specify operand order

The compiler looks on both classes for matching declarations and considers each declaration once. It never exchanges the arguments to make a call fit.

```ts {file="reversed.ts" refused="CALL03"}
import { operators } from "lang:arithmetic";

class Price {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static [operators.multiply](price: Price, units: int32): Price {
        return new Price(price.cents * units);
    }
}

export function cost(): int32 {
    return (3 * new Price(150)).cents;
}
```

```errors
return (3 * new Price(150)).cents;
        ^ CALL03 expected Price found Integer The argument does not match its parameter.
```

Write `new Price(150) * 3` or provide the second order explicitly.

```ts {file="both.ts" call='cost()' gives='450'}
import { operators } from "lang:arithmetic";

class Price {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static [operators.multiply](price: Price, units: int32): Price {
        return new Price(price.cents * units);
    }
    static [operators.multiply](units: int32, price: Price): Price {
        return price * units;
    }
}

export function cost(): int32 {
    return (3 * new Price(150)).cents;
}
```

Two equally good declarations give an [ambiguous call](../functions/selection.md). You cannot supply an operator for two ordinary numbers through an unrelated class.

## Compute a different result type

An operator can declare its own type parameters. This one divides two lengths in the same unit to give a count. The class parameter `Unit` belongs to an instance. The static operator introduces `U` for itself.

```ts {file="ratio.ts" call='pieces()' gives='4'}
import { operators } from "lang:arithmetic";

class Metres {}
class Length<Unit> {
    value: int32;
    constructor(value: int32) { this.value = value; }
    static [operators.divide]<U>(a: Length<U>, b: Length<U>): int32 {
        return a.value / b.value;
    }
}

export function pieces(): int32 {
    const roll = new Length<Metres>(20);
    const cut = new Length<Metres>(5);
    return roll / cut;
}
```

If one argument used `Length<Seconds>` the two choices for `U` would conflict. The [generic inference rules](../generics/inference.md) apply to these functions too.

## Give access to the content with `.value`

A class that holds one value can lend it through `.value`. `Rc`, `Arc` and
the guard of a mutex do this. Define `[operators.deref]` to lend the content
for reading. Add `[operators.derefMut]` if a user may change it.

```ts {file="till.ts" call="takings()" gives="27"}
import { operators } from "lang:arithmetic";

class Till {
    private cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    [operators.deref](this: Till): borrow<int32, this> {
        return this.cents;
    }
    [operators.derefMut](this: mut<Till>): mut<int32, this> {
        return this.cents;
    }
}

export function takings(): int32 {
    let till = new Till(20);
    till.value += 7;
    return till.value;
}
```

The assignment calls `derefMut` once. The `return` calls `deref`. A method
has no other input and lends a part of its own object. `.value` cannot lend
a result that may be `null`.

Without `derefMut` the content is read-only. An assignment finds no
member to write to.

```ts {file="label.ts" refused="FIELD04"}
import { operators } from "lang:arithmetic";

class Label {
    private words: string;
    constructor(words: string) { this.words = words; }
    [operators.deref](this: Label): borrow<string, this> {
        return this.words;
    }
}

export function rename(): void {
    let label = new Label("Sale");
    label.value = "Sold";
}
```

Write `.value` each time. For example, `order.value.price` reads a field of
the content, and `order.price` looks for a member of the class itself. The
class cannot have another member called `value`. For access with a key, see
[collections of your own](../collections/indexed.md).
