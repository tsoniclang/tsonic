---
title: "Strings and templates"
description: "A string holds text. Use quotes for a fixed value and backticks for a template that puts values into a sentence."
spec: ["LANGUAGE.md", "VALUES.md", "lld/18-text-and-maps.md"]
---

## Write text in quotes

Single and double quotes give the same type. Choose the pair that makes the contents easy to read. A space inside the quotes is part of the text.

```ts {file="door.ts" call="notice()" gives='"Our tour begins at \\"Pier 3\\"."'}
export function notice(): string {
    const first = "Our tour";
    const last = ' begins at "Pier 3".';
    return first + last;
}
```

Use a backslash for a quote inside the same kind of quotes. Write `\\` for a backslash, `\n` for a new line and `\t` for a tab. A Unicode escape gives a character by its number.

```ts {file="gate.ts" call="gate()" gives='"Gate\t\\"C\\"\n→ C:\\\\Trips"'}
export function gate(): string {
    return "Gate\t\"C\"\n\u2192 C:\\Trips";
}
```

## Write an escape

An escape starts with a backslash. A path in an [import](../modules/imports.md) uses the same rules as any quoted string. A backslash just before a line break continues the string on the next line without adding a character.

```ts {file="route.ts" call="route()" gives='"North/South"'}
export function route(): string {
    return "North/\
South";
}
```

The following escapes let a program write control characters, for example when sending a command to a printer.

| Escape | Character |
| --- | --- |
| `\b` | Backspace |
| `\f` | Form feed |
| `\n` | Line feed |
| `\r` | Carriage return |
| `\t` | Tab |
| `\v` | Vertical tab |
| `\0` | Zero, only when no decimal digit follows |

```ts {file="printer.ts" call="controls()" gives='"X\bY\tZ\r\n\v\f\0"'}
export function controls(): string {
    return "X\bY\tZ\r\n\v\f\0";
}
```

Write two hexadecimal digits after `\x` or four after `\u`. Braces allow any character number up to `10FFFF` in hexadecimal. For example, the two parts of the UTF-16 representation of 😀 produce the same text as its single character number.

```ts {file="badge.ts" call="sameBadge()" gives="true"}
export function sameBadge(): boolean {
    return "\x41\u0020\uD83D\uDE00" === "A \u{1F600}";
}
```

One half on its own is called an isolated surrogate. It cannot form a character. The same restriction applies to text arriving from another language.

```ts {file="badge.ts" refused="SYN10"}
export function badge(): string {
    return "\uD83D";
}
```

```errors
return "\uD83D";
       ^ SYN10 Use a valid escape sequence in this string.
```

Use the complete pair or the brace form above. A missing hexadecimal digit, an out-of-range number or an octal escape also gives `SYN10`.

```ts {file="portion.ts" refused="SYN11"}
export function portion(): string {
    return "1\/2";
}
```

```errors
return "1\/2";
         ^ SYN11 Unknown string escape. Use the character directly or double the backslash.
```

A slash needs no escape. Write a second backslash only when you want an actual backslash.

```ts {file="portion.ts" call="portion()" gives='"1/2"'}
export function portion(): string {
    return "1/2";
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

A template can span lines. Each line break becomes one line feed, whatever the file uses. Spaces between the backticks stay in the result.

```ts {file="address.ts" call='address("Noa", "Pier 3")' gives='"Noa\nPier 3"'}
export function address(name: string, stop: string): string {
    return `${name}
${stop}`;
}
```

Use `` \` `` to print a backtick. Escape the dollar sign in `\${name}` when showing a reader the template itself. In the result, `\x60` is the character number for a backtick.

```ts {file="guide.ts" call="instruction()" gives='"Write \x60${name}\x60."'}
export function instruction(): string {
    return `Write \`\${name}\`.`;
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
    return `${1e-7} ${1e-6} ${1e21} ` +
        `${1.0 / zero} ${-1.0 / zero} ${zero / zero}`;
}
```

## Print a receipt

Build each line separately. A [list](../collections/lists.md) stores the lines until `join` makes one string with a new line between each pair. This avoids copying a growing receipt on platforms where appending to a string copies the earlier text.

```ts {file="receipt.ts" call="receipt()" gives='"Tea 2 x 125 = 250\nBread 1 x 310 = 310\nTotal 560 cents"'}
import { add, multiply } from "common:checked";

type Item = { name: string, quantity: uint32, cents: uint32 };

function cost(item: Item): uint32 {
    return multiply(item.quantity, item.cents);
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
        lines.push(line(item, subtotal));
        total = add(total, subtotal);
    }

    lines.push(`Total ${total} cents`);
    return lines.join("\n");
}
```
