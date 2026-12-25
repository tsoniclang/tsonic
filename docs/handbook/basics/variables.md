---
title: "Variables and constants"
description: "Give a value a name with const. Use let when the program needs to change it."
spec: ["LANGUAGE.md", "OWNERSHIP.md"]
---

## Name a value

A ticket costs 450 cents. The line that begins with `const` declares a variable called `price`. The `=` gives it its first value. Each time the program reads `price` it gets that number.

```ts {file="tickets.ts" call="admission(3)" gives="1350"}
export function admission(tickets: int32): int32 {
    const price = 450;
    return tickets * price;
}
```

The function receives the number of tickets and returns their price in cents. `int32` means a [whole number](numbers.md) with 32 bits. The compiler infers that same type for `price` from `450`. This is called type inference.

## Write the type when it matters

A colon after a name introduces its type. Here the total must fit in an unsigned integer, a type that cannot hold negative values.

```ts {file="stock.ts" call="available()" gives="37"}
export function available(): uint32 {
    const shelf: uint32 = 30;
    const display: uint32 = 7;
    return shelf + display;
}
```

The type applies on every assignment. A variable that starts as a number cannot later hold a string.

```ts {file="count.ts" refused="BODY02"}
export function remaining(): int32 {
    let count = 10;
    count = "sold out";
    return count;
}
```

```errors
count = "sold out";
        ^ BODY02 expected int32 found string The value does not have the type that this place asks for.
```

Keep a number for the count and [choose a separate message](../functions/conditions.md) when the count reaches zero. If the number might be missing, use a [type that includes null](absence.md).

## Change a value

A `const` cannot receive a second value.

```ts {file="seats.ts" refused="LOCAL02"}
export function seatsLeft(): int32 {
    const seats = 12;
    seats = seats - 1;
    return seats;
}
```

```errors
seats = seats - 1;
^ LOCAL02 This name cannot be assigned. A variable that changes needs let.
```

Declare `seats` with `let` instead. Each assignment reads the old number before it stores the replacement. The short form `-=` subtracts from the current value.

```ts {file="seats.ts" call="seatsLeft()" gives="9"}
export function seatsLeft(): int32 {
    let seats = 12;
    seats = seats - 1;
    seats -= 2;
    return seats;
}
```

You can also [give a variable its first value later](scope.md). Tsonic requires `let` or `const` for local variables. There is no `var`.

## Protect a whole value

In TypeScript, a property of a `const` object can often change. In Tsonic, `const` also protects the parts of the value. Here `order` is a [record](../types/records.md), a value with named fields.

```ts {file="order.ts" refused="FIELD06"}
export function addCup(): int32 {
    const order = { cups: 2, cost: 300 };
    order.cups += 1;
    return order.cups;
}
```

```errors
order.cups += 1;
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Use `let` if the order itself changes.

```ts {file="order.ts" call="addCup()" gives="900"}
export function addCup(): int32 {
    let order = { cups: 2, cost: 300 };
    order.cups += 1;
    return order.cups * order.cost;
}
```

A constant value can still [move to a new owner](../ownership/ownership.md). Moving ends the old variable's use of the value. Assignment of a number instead copies it, so changing the new variable leaves the first one alone.

## Reconcile a ticket desk

Keep the opening count and the ticket price unchanged. Use a running count for seats and a second one for money. Each sale has to fit before either counter changes. The final line uses a [template](strings.md) to put the numbers into a string.

```ts {file="desk.ts" call="closeDesk()" gives='"9 sold, 3 left, 4050 cents"'}
export function closeDesk(): string {
    const opening = 12;
    const price = 450;
    let seats = opening;
    let cash = 0;

    const firstOrder = 4;
    if (firstOrder <= seats) {
        seats -= firstOrder;
        cash += price * firstOrder;
    }

    const secondOrder = 5;
    if (secondOrder <= seats) {
        seats -= secondOrder;
        cash += price * secondOrder;
    }

    const returned = 2;
    seats += returned;
    cash -= price * returned;

    const lastOrder = 2;
    if (lastOrder <= seats) {
        seats -= lastOrder;
        cash += price * lastOrder;
    }

    const sold = opening - seats;
    return `${sold} sold, ${seats} left, ${cash} cents`;
}
```
