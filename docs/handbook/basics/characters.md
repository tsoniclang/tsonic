---
title: "Characters and positions"
description: "A character in Tsonic is a Unicode scalar value. Use a position to point between characters, even when different characters occupy different amounts of memory."
spec: ["VALUES.md"]
---

## Count characters and bytes

In `"a😀b"` there are three characters. The two letters occupy one byte each in UTF-8, an encoding for storing and sending text. The face takes four. Both counts require reading the text.

```ts {file="size.ts" call='size("a😀b")' gives='"3 characters in 6 bytes"'}
export function size(text: string): string {
    const count = text.characterCount();
    return `${count} characters in ${text.byteCount()} bytes`;
}
```

A single visible mark can contain several characters. The accent in this example follows the letter as a separate character. Tsonic compares the exact sequences, without converting one spelling to another.

```ts {file="spelling.ts" call="same()" gives="false"}
export function same(): boolean {
    return "é" === "e\u0301";
}
```

A character can take several bytes in UTF-8 or two units in UTF-16. Tsonic provides neither a numeric index nor a `length` property on a string.

```ts {file="first.ts" refused="INDEX02"}
export function first(text: string): string {
    return text[0];
}
```

```errors
return text[0];
       ^ INDEX02 expected Array found string Use an index type valid for this collection and length.
```

## Read the number of each character

A [loop over a string](../functions/for-of.md) gives a `char` for each character. Read `.code` for its `uint32` number. For a literal, write `char("A").code`. Use `.code8` for a single UTF-8 unit or `.code16` for a single UTF-16 unit. A character outside the requested range fails.

```ts {file="lines.ts" call='lines("one\ntwo\nthree")' gives="3"}
export function lines(text: string): uint32 {
    if (text.isEmpty()) { return 0; }
    let total: uint32 = 1;
    for (const character of text) {
        if (character === char("\n")) { total += 1; }
    }
    return total;
}
```

Use `fromCode` in the other direction. An invalid number, including a surrogate reserved for part of a UTF-16 pair, gives [null](absence.md).

```ts {file="symbol.ts" call="[symbol(128512), symbol(55296)]" gives='["😀", "unknown"]'}
export function symbol(code: uint32): string {
    return fromCode(code) ?? "unknown";
}
```

## Step through the text

A `Position` stores only an offset. It holds no text and borrows nothing. The start lies before the first character. The end lies after the last. Call `text.code(p)` at a position to get the number of the character that follows, or `null` at the end.

```ts {file="first.ts" call='[first("😀!"), first("")]' gives='["😀", ""]'}
export function first(text: string): string {
    const from: Position = text.start();
    const code = text.code(from);
    if (code === null) { return ""; }
    return fromCode(code) ?? "";
}
```

`start` and `end` are functions that `common:prelude` supplies for a string. A local variable with one of these names hides the function, and `text.start()` is then refused with `FIELD04`. Choose another name for the variable, as `from` above.

Move one whole character with `text.next(p)` or `text.previous(p)`. Trying to move past either end gives `null`. The two positions in `slice` include the start and exclude the end.

```ts {file="last.ts" call='[last("go😀"), last("")]' gives='["😀", ""]'}
export function last(text: string): string {
    const from = text.previous(text.end());
    if (from === null) { return ""; }
    return text.slice(from, text.end());
}
```

## Match a position to its text

Use `first.compare(second)` to compare offsets. Positions do not support `===` or `<` directly. It gives a negative number when `first` comes before `second`, zero when the offsets coincide and a positive number otherwise.

Use a position with the text that supplied it. Another text accepts the offset if it also falls on a character boundary there. A position past the end or inside a character causes a report. An offset of zero is valid even in an empty string.

```ts {file="borrowed.ts" call='suffix("car", "bus")' gives='"car"'}
export function suffix(label: string, other: string): string {
    return label.slice(other.start());
}
```

```ts {file="order.ts" call="order()" gives='"-1 0 1"'}
export function order(): string {
    const text = "ab";
    const first = text.start();
    const last = text.end();
    const forward = first.compare(last);
    const back = last.compare(first);
    return `${forward} ${first.compare(first)} ${back}`;
}
```

## Read a UTF-8 byte offset

Use `at8` to convert a byte offset to a position and `offset8` to count the bytes before it. In `"a😀b"`, `b` starts at byte 5 and the text ends at byte 6. An offset inside a character, such as 2, gives `null`. An offset larger than `byteCount` also gives `null`.

```ts {file="tail.ts" call='[suffix("a😀b", 5), suffix("a😀b", 2)]' gives='["b", null]'}
export function suffix(text: string, bytes: uint32): string | null {
    const start = text.at8(bytes);
    return start === null ? null : text.slice(start);
}
```

## Exchange positions with an editor using UTF-16

Editors often count UTF-16 units from zero. Use `at16` to read such an offset and `offset16` to send one back. Offsets inside a two-unit character or beyond the end give `null`.

```ts {file="editor.ts" call="[highlight(1), highlight(2), highlight(4), highlight(7)]" gives="[1, null, 4, null]"}
export function highlight(offset: uint32): uint32 | null {
    const text = "a😀b";
    const place = text.at16(offset);
    if (place === null) { return null; }
    return text.offset16(place);
}
```

## Decode a file

The result of `toBytes` is a list of UTF-8 bytes. Pass a list or a [slice](../collections/slices.md) to `fromBytes`. An incomplete or invalid sequence gives `null`.

```ts {file="file.ts" call='[roundTrip("café"), broken()]' gives='["café", null]'}
export function roundTrip(text: string): string | null {
    const bytes = text.toBytes();
    return fromBytes(bytes);
}

export function broken(): string | null {
    const bytes: uint8[] = [195];
    return fromBytes(bytes);
}
```
