---
title: "Booleans and comparisons"
description: "A boolean is either true or false. Comparisons produce booleans that a program can use to make a decision."
spec: ["VALUES.md", "LANGUAGE.md"]
---

## Test a limit

Use `<` and `>` for strict limits. Use `<=` and `>=` when a value at the limit also qualifies.

```ts {file="entry.ts" call="[fits(11), fits(12), fits(13)]" gives="[true, true, false]"}
export function fits(people: int32): boolean {
    return people <= 12;
}
```

Both sides must have the same numeric type. If you compare values of different sizes, [convert one of them](conversions.md) first.

## Compare values for equality

Use `===` for equality and `!==` for inequality. A number never silently becomes a string. Two strings must contain exactly the same characters in the same order.

```ts {file="tickets.ts" call='[valid("A14"), valid("a14")]' gives="[true, false]"}
export function valid(code: string): boolean {
    return code === "A14";
}
```

Equality works on numbers, booleans, strings and [missing values](absence.md). For a [reference class](../ownership/reference.md), equality asks whether two names lead to the same object. For a record, choose the fields that matter and compare them individually.

```ts {file="delivery.ts" call="sameStreet()" gives="true"}
export function sameStreet(): boolean {
    const first = { house: 14, street: "Ash" };
    const second = { house: 17, street: "Ash" };
    return first.street === second.street;
}
```

Using `===` on two whole records gives BODY03. It would leave the compiler to guess whether to compare every field or only a few of them.

## Order text by character

Using `<` on strings also gives BODY03. The message says that the operation needs numeric inputs.

```ts {file="names.ts" refused="BODY03"}
export function earlier(left: string, right: string): boolean {
    return left < right;
}
```

```errors
return left < right;
       ^ BODY03 expected Numeric found string An operand has an incompatible type for this operation.
```

Use [compare](string-operations.md#compare-two-names) for character order and compare the result with zero.

```ts {file="names.ts" call='earlier("April", "May")' gives="true"}
export function earlier(left: string, right: string): boolean {
    return left.compare(right) < 0;
}
```

## Combine decisions

Use `&&` when both tests must hold. Use `||` when at least one must hold. A leading `!` reverses a boolean.

```ts {file="doors.ts" call="[open(10, false), open(12, true)]" gives="[true, false]"}
export function open(hour: int32, holiday: boolean): boolean {
    const morning = hour >= 9 && hour < 12;
    const afternoon = hour >= 13 && hour < 18;
    return !holiday && (morning || afternoon);
}
```

The second operand runs only if it can affect the result. In the next example, passing zero people skips the division.

```ts {file="tables.ts" call="[enough(20, 0), enough(20, 5)]" gives="[false, true]"}
export function enough(seats: int32, people: int32): boolean {
    return people > 0 && seats / people >= 4;
}
```

## Ask a yes or no question

JavaScript accepts a number as a condition. Tsonic needs a boolean. A bare count leaves it unclear whether negative values belong.

```ts {file="places.ts" refused="BODY03"}
export function ticket(count: int32): string {
    if (count) return "available";
    return "sold out";
}
```

```errors
if (count) return "available";
    ^ BODY03 expected boolean found int32 An operand has an incompatible type for this operation.
```

Write the comparison you intend.

```ts {file="places.ts" call="[ticket(-1), ticket(2)]" gives='["sold out", "available"]'}
export function ticket(count: int32): string {
    if (count > 0) return "available";
    return "sold out";
}
```

## Recognise an invalid measurement

The floating-point value NaN is unequal to itself. Any test for an order with NaN gives false. Positive and negative zero compare equal.

```ts {file="ratio.ts" call="[invalid(0), invalid(2)]" gives="[true, false]"}
export function invalid(total: float64): boolean {
    const ratio = total / total;
    return ratio !== ratio;
}
```
