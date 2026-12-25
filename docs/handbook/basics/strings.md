---
title: "Strings and templates"
description: "A string holds text. Use quotes for a fixed value and backticks for a template that puts values into a sentence."
spec: ["LANGUAGE.md", "VALUES.md", "lld/18-text-and-maps.md"]
---

## Write text in quotes

Single and double quotes give the same type. Choose the pair that makes the contents easy to read. A space inside the quotes is part of the text.

```ts {file="door.ts" call="notice()" gives='"Our tour begins at \"Pier 3\"."'}
export function notice(): string {
    const first = "Our tour";
    const last = ' begins at "Pier 3".';
    return first + last;
}
```

Use a backslash for a quote inside the same kind of quotes. Write `\\` for a backslash, `\n` for a new line and `\t` for a tab. A Unicode escape gives a character by its number.

```ts {file="gate.ts" call="gate()" gives='"Gate\t\"C\"\n→ C:\\Trips"'}
export function gate(): string {
    return "Gate\t\"C\"\n\u2192 C:\\Trips";
}
```

## Join two strings

The `+` operator joins two strings. A string never changes. Even when `+=` gives a variable a new value, another variable keeps the old text.

```ts {file="path.ts" call="paths()" gives='"out → out/today"'}
export function paths(): string {
    let path = "out";
    const parent = path;
    path += "/today";
    return parent + " → " + path;
}
```

Both sides of `+` must be strings. TypeScript accepts a number on one side of this addition. Tsonic requires the programmer to choose between adding numbers and writing text.

```ts {file="room.ts" refused="BODY03"}
export function room(number: int32): string {
    return "Room " + number;
}
```

```errors
return "Room " + number;
                 ^ BODY03 expected string found int32 An operand has an incompatible type for this operation.
```

## Put values into a sentence

Surround the sentence with backticks. The expression inside `${…}` runs when the program reaches it. A template accepts strings, numbers and booleans. Use a field for a [record](../types/records.md) and choose what to print for a [missing value](absence.md).

```ts {file="room.ts" call="room(7, true)" gives='"Room 7, floor 2, ready true"'}
export function room(number: int32, ready: boolean): string {
    const floor = number / 5 + 1;
    return `Room ${number}, floor ${floor}, ready ${ready}`;
}
```

A template can span lines. Each line break and each space between the backticks appears in the result.

```ts {file="address.ts" call='address("Noa", "Pier 3")' gives='"Noa\nPier 3"'}
export function address(name: string, stop: string): string {
    return `${name}
${stop}`;
}
```

## Show a number without losing digits

[Whole numbers](numbers.md) print in decimal even when they need 64 bits. A floating-point number uses the shortest digits that read back as that value in its own type. A minus sign survives on negative zero. No trailing point appears on a whole number.

```ts {file="report.ts" call="report()" gives='"9007199254740993 / 0.1 / -0"'}
export function report(): string {
    const id: uint64 = 9_007_199_254_740_993;
    const reading: float32 = 0.1;
    const correction = -0.0;
    return `${id} / ${reading} / ${correction}`;
}
```

A nonzero magnitude below 0.000001 or at least 10²¹ uses an exponent. Special results print as `Infinity`, `-Infinity` or `NaN`.

```ts {file="scale.ts" call="scale(0)" gives='"1e-7 0.000001 1e+21 Infinity -Infinity NaN"'}
export function scale(zero: float64): string {
    return `${1e-7} ${1e-6} ${1e21} ${1.0 / zero} ${-1.0 / zero} ${zero / zero}`;
}
```

## Print a receipt

Build each line separately. A [list](../collections/lists.md) stores the lines until `join` makes one string with a new line between each pair. This avoids copying a growing receipt on platforms where appending to a string copies the earlier text.

```ts {file="receipt.ts" call="receipt()" gives='"Tea 2 x 125 = 250\nBread 1 x 310 = 310\nTotal 560 cents"'}
type Item = { name: string, quantity: uint32, cents: uint32 };

function cost(item: Item): uint32 {
    return checked(item.quantity * item.cents);
}

function line(item: Item, subtotal: uint32): string {
    return `${item.name} ${item.quantity} x ${item.cents} = ${subtotal}`;
}

export function receipt(): string {
    const items: Item[] = [
        { name: "Tea", quantity: 2, cents: 125 },
        { name: "Bread", quantity: 1, cents: 310 }
    ];
    let lines: string[] = [];
    let total: uint32 = 0;

    for (const item of items) {
        const subtotal = cost(item);
        lines.add(line(item, subtotal));
        total = checked(total + subtotal);
    }

    lines.add(`Total ${total} cents`);
    return lines.join("\n");
}
```
