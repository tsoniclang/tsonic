---
title: "Search, slice and change text"
description: "Use a search to find a position, then take the part of a string you need. Each change gives a new string."
spec: ["VALUES.md"]
---

## Test for a word

Use `contains` for a sequence anywhere in the text. Test the beginning with `startsWith` and the end with `endsWith`. All three distinguish uppercase and lowercase letters.

```ts {file="files.ts" call='[report("may-sales.csv"), report("may-sales.txt")]' gives="[true, false]"}
export function report(name: string): boolean {
    return name.startsWith("may-") &&
        name.contains("sales") &&
        name.endsWith(".csv");
}
```

## Clean up a label

Use `trim` to remove Unicode whitespace at both ends. It includes the next-line character U+0085 and leaves a byte order mark U+FEFF alone. Use `isEmpty` to test whether anything remains.

```ts {file="label.ts" call='[label("  Tea\u0085"), label(" \t "), label("\uFEFFTea")]' gives='["Tea", "unknown", "\uFEFFTea"]'}
export function label(text: string): string {
    const clean = text.trim();
    if (clean.isEmpty()) { return "unknown"; }
    return clean;
}
```

The case conversions use Unicode 17.0, independently of the computer's language. A single letter may become two. A letter at the end of a word may change differently from one in the middle.

```ts {file="names.ts" call="title()" gives='"STRASSE / ος"'}
export function title(): string {
    return "Straße".toUppercase() + " / " + "ΟΣ".toLowercase();
}
```

## Compare two names

Use `compare` for order. A negative result puts the first string before the second, zero means equal and a positive result puts it after. The order uses [character numbers](characters.md). A dictionary for a particular language might place the words differently.

```ts {file="order.ts" call='[before("Able", "Baker"), before("Bee", "Bee")]' gives="[true, false]"}
export function before(left: string, right: string): boolean {
    return left.compare(right) < 0;
}
```

## Find a separator

Use `find` for the first occurrence and `findLast` for the last. A search gives a [position](characters.md#step-through-the-text) at the beginning of the match or `null` when nothing matches. The `text.after(p, part)` method steps past a specific string only if it starts there.

```ts {file="filename.ts" call='[leaf("out/new/index.html"), leaf("log")]' gives='["index.html", "log"]'}
export function leaf(path: string): string {
    const slash = path.findLast("/");
    if (slash === null) { return path; }
    const start = path.after(slash, "/");
    if (start === null) { return path; }
    return path.slice(start);
}
```

Pass a position as the second argument to continue a search. Searching for an empty string gives the position where the search began.

```ts {file="segment.ts" call='middle("red,green,blue")' gives='"green"'}
export function middle(line: string): string {
    const first = line.find(",");
    if (first === null) { return ""; }
    const from = line.after(first, ",");
    if (from === null) { return ""; }
    const second = line.find(",", from);
    if (second === null) {
        return line.slice(from);
    }
    return line.slice(from, second);
}
```

A slice cannot end before it starts.

```ts {file="slice.ts" call='middle("tea")' throws="The end is before the start"}
export function middle(text: string): string {
    return text.slice(text.end(), text.start());
}
```

## Split, join and replace

Split at every occurrence of a separator. Join a list of strings or a slice of it with a separator between the parts. A replacement treats the new text literally. Neither the dollar sign nor a copy of the old text in the replacement starts another substitution.

```ts {file="table.ts" call='show("tea|coffee|water")' gives='"tea / coffee / water"'}
export function show(line: string): string {
    const fields = line.split("|");
    return fields.join(" / ");
}
```

An empty separator in `split` or `replaceAll` raises an [error](../errors/throwing.md). For a pattern, see [replacing and splitting](replacement.md).

```ts {file="offers.ts" call='offer("tea and tea")' gives='"$2 tea and $2 tea"'}
export function offer(line: string): string {
    return line.replaceAll("tea", "$2 tea");
}
```

## Read a quantity on each line

Choose the function for the result type, such as `parseInt32` or `parseFloat64`. Every integer type from `parseInt8` and `parseUint8` to `parseInt128` and `parseUint128` has one, and so have `float16`, `bfloat16`, `float32` and `float64`. It reads the whole string in decimal. A sign is allowed. Floating-point types also accept a fraction and an exponent. Extra spaces, a base prefix, the word `NaN` or a number outside the range give `null`.

This program trims each line before reading it. A blank line is harmless. A bad quantity stops the report with the number of its line.

```ts {file="orders.ts" call='[total(" 2\n\n5"), total("2\n0x10")]' gives='["7 items", "Check line 2"]'}
import { add } from "common:checked";

function quantity(line: string): uint32 | null {
    return parseUint32(line);
}

function problem(line: uint32): string {
    return `Check line ${line}`;
}

export function total(input: string): string {
    let sum: uint32 = 0;
    let number: uint32 = 0;
    const lines = input.split("\n");

    for (const line of lines) {
        number += 1;
        const entry = line.trim();
        if (entry.isEmpty()) { continue; }

        const count = quantity(entry);
        if (count === null) {
            return problem(number);
        }
        sum = add(sum, count);
    }

    return `${sum} items`;
}
```
