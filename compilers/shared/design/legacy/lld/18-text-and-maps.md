# 18. Text, maps and sets

[Design index](README.md) · [Arrays](17-arrays.md) · [Libraries](16-our-libraries.md) · [Values](../../../../../docs/language/VALUES.md)

Text, maps and sets share the rules below. See [target coverage](../../../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

**Goal.** The full speed of the platform and the same result on every platform. If the two are in conflict, the result comes first, and the cost is written here.

## 1. Text

`string` has the form of the platform: UTF-16 on JavaScript and .NET, UTF-8 on Mojo and Rust. It never changes and has no identity. So a backend may let two texts share memory, and it should not copy a part that is only read during a call.

| Written | Meaning |
| --- | --- |
| `a + b`, `a += b` | joins two texts. Both sides are a `string`: no other value becomes a text by itself. |
| `` `${x} pages` `` | joins texts and values. A value is a `string`, a `boolean` or a number. |
| `a === b` | text equality under the [results in part 0](details/library-results.md) |
| `a.compare(b)` | `int32` |
| `a.contains(b)`, `a.startsWith(b)`, `a.endsWith(b)`, `a.isEmpty()` | |
| `a.split(b)`, `parts.join(b)` | a `string[]`, and one text from it. A `Slice<string>` has `join` too. |
| `a.replaceAll(b, c)` | a text under [literal replacement](details/library-results.md) |
| `a.trim()`, `a.toUppercase()`, `a.toLowercase()` | a text under the [text and pattern rules](details/library-results.md) |
| `for (const c of text)` | each scalar as a `char` |
| `char("a")` | One Unicode scalar. The argument must be a string literal with exactly one scalar. Any other literal is TEXT01 at the argument. |
| `char(code)` for a `uint32` | One scalar. A known surrogate or value above U+10FFFF is TEXT01 at the argument. Otherwise check dynamically with the conversion range failure of part 0. |
| A character in a template or combined with text using `+` | Append the scalar once in evaluation order. |
| `c.code` for a `char` | `uint32`, its scalar number |
| `c.code8`, `c.code16` | `uint8` or `uint16`, one UTF-8 or UTF-16 unit. A known scalar that needs more than one is TEXT01 at the name; otherwise the read fails at run time. |
| `parseInt32(a)`, and so for each number type | the number, or `null` |
| `fromCode(c)`, `fromBytes(data)` | a text, or `null` if the input is not valid. Bytes are UTF-8. `data` is a `Slice<uint8>`, so a whole list or a part of one fits. |
| `a.toBytes()` | a `uint8[]` in UTF-8 |
| `a.byteCount()` | number of UTF-8 bytes, equal to `a.toBytes().len()` |
| `a.characterCount()` | number of Unicode scalar values |

**Text results.** Use the [package results](details/library-results.md) for text, positions and parsing.

A target corrects any difference in its platform’s case data only when a program uses these operations. Change the Unicode version only with a language version.

Refuse a text containing an unpaired surrogate at a platform boundary except for a [library error](program/checked-program.md#where-targets-may-differ).

There is no `length` or `text[3]`, because the number would differ between platforms or cost a pass over the text.

**Examples.** Lowercase the final `Σ` in `ΟΣ` to `ς`. Uppercase `ß` to `SS`. Trim U+0085 and keep U+FEFF. The tie for `1000000000000000.25` gives `1000000000000000.2`. A file and a compiled constant must agree.

**Building a long text.** Apply the [growth rule](program/checked-program.md#capacity-and-cost) using [prefix links](program/checked-program.md#prefix-links) at Write.

## 2. Places in a text

In `"a😀b"` the `b` is at 3 in UTF-16, at 5 in UTF-8, and it is the third character. A place as a number would be different on each platform, and one fixed unit would make text slow on the platforms that use another one. So a place is a class of `common:text`, `Position`, and it knows its text:

    const open = text.find("{{");                       // Position | null
    if (open !== null) {
        const from = open.after("{{");                  // Position | null
        ...
    }

| Written | Meaning |
| --- | --- |
| `text.start()`, `text.end()` | first and last boundaries |
| `text.find(b)`, `text.find(b, from)`, `text.findLast(b)` | `Position \| null` |
| `p.after(b)` | `Position \| null` |
| `p.next()`, `p.previous()` | `Position \| null` |
| `p.code()` | `uint32 \| null` |
| `text.slice(p)`, `text.slice(p, q)` | the part from `p`, up to but not including `q` |
| `p.compare(q)` | places in equal texts |
| `text.offset8(p)`, `text.at8(n)` | the number of UTF-8 bytes before the place, and back |
| `text.offset16(p)`, `text.at16(n)` | the number in UTF-16 for a tool that needs it, and back |

- Only `at8` and `at16` accept a number for a position. Use the [results in part 0](details/library-results.md) for search, scalar steps and boundaries in the chosen encoding.
- The offset is a `uint32` from zero. A number inside a character or beyond the end gives `null`. The exact end is valid, including zero for empty text. For `"a😀b"` the `b` begins at 5 in UTF-8 and 3 in UTF-16. On a target that already uses the requested units, validate the boundary and use the offset directly. Otherwise count the prefix without making a copy or a table.
- Apply the [text value check](details/library-results.md). For example, the end of `"é"` cannot be used in `"abc"`.
- `p.code()`, `p.next()` and `p.after(b)` use the position’s own text and need no foreign-position check.
- Apply the check at every use unless the same text identity is already proved by ordinary optimization.
- The check compares references and lengths first and the contents last. A class that keeps text and position should read through the position.

Without `Position` a function could not take or return a place.

The compiler does not use this type for its own source positions. Its offsets count units of the platform that runs it, and units of UTF-16 where they leave it ([part 1](01-source-to-signatures.md#2-base-and-source)).

## 3. Maps and sets

[Ordered tables](details/library-surface.md#3-ordered-tables) own the
signatures, key domain, costs, access and iteration order. Retain
[entry cleanup](details/library-results.md#observable-results) across
failure, compaction, clear and replacement.

    let ages = new Map<string, int32>();
    ages.set("Kim", 36);
    const age = ages.get("Kim");
    for (const entry of ages) print(entry.key);

## 4. The map of each platform

Every platform builds the same ordinary implementation. A missing key on
required lookup throws before the right side. There is no optional writable
loan. `mut<V | null>` would allow storing null into a non-nullable slot.

## 5. How the frontend does it

Resolve [imported receivers](26-public-contracts.md#7-imported-receivers)
and [projections](26-public-contracts.md#4-projected-places) like those
of any other library. Text concatenation and interpolation retain the
Join operation. Text iteration uses Advance with Scalar. A constant
single-unit conversion must fit. A variable conversion retains the
ordinary checked edge. All other operations of the package use the
same checked bodies for constant evaluation where permitted and for
execution. Use only the selected package's Unicode tables.

## 6. What a backend does for texts

Implement scalar traversal and Join on the target string representation.
Expose checked unit operations through the platform package. Preserve
valid Unicode at the boundary, individual scalar results and linear
growth for successive appends. The library owns cursor offsets.

## 7. What a backend does for maps and sets

Emit the selected class methods and ordinary storage operations. Do
not choose a second map representation or rerun membership to form a
loan. Preserve the selected backing through the loan's last use.

## 8. Proof

1. The same programs with `é`, `😀` and combined characters on every platform give the same output, also for `upper`, `lower`, numbers as text and the order of a map. For `upper` and `lower` there is one digest of what every character becomes, alone and beside a `Σ`. The evaluation and each runtime must have it, on the oldest and on the newest version of the platform.
2. A refused case for each operation with two texts.
3. A program written by hand for the platform for each of: searching a text, a parser with positions, joining 100,000 parts, counting words with a map, a map with many removals. Ours has to come close, and the numbers are recorded. What is allowed is in the workspace policy.
