# 18. Text, maps and sets

[Design index](README.md) · [Arrays](17-arrays.md) · [Libraries](16-our-libraries.md) · [Values](../VALUES.md)

State: that text, `Map` and `Set` belong to the language was agreed with Jeswin on 2026-12-23. The operations are proposed. Nothing in this file is built.

**Goal.** The full speed of the platform and the same result on every platform. If the two are in conflict, the result comes first, and the cost is written here.

## 1. Text

`string` has the form of the platform: UTF-16 on JavaScript and .NET, UTF-8 on Mojo and Rust. It never changes and has no identity. So a backend may let two texts share memory, and it should not copy a part that is only read during a call.

| Written | Meaning |
| --- | --- |
| `a + b`, `a += b` | joins two texts. Both sides are a `string`: no other value becomes a text by itself. |
| `` `${x} pages` `` | joins texts and values. A value is a `string`, a `boolean` or a number. |
| `a === b` | same characters |
| `a.compare(b)` | order by the numbers of the characters, the same on every platform |
| `a.contains(b)`, `a.startsWith(b)`, `a.endsWith(b)`, `a.isEmpty` | |
| `a.split(b)`, `parts.join(b)` | a `string[]`, and one text from it |
| `a.trim()`, `a.upper()`, `a.lower()` | by the rules of Unicode, without a language |
| `for (const c of text)` | each character as its number, a `uint32` |
| `"a".code` | the number of a text with one character. For a literal it is a constant. |
| `int32.parse(a)`, and so for each number type | the number, or `null` |
| `string.fromCode(c)`, `string.fromBytes(data)` | a text, or `null` if the input is not valid. Bytes are UTF-8. |
| `a.toBytes()` | a `uint8[]` in UTF-8 |
| `a.byteCount`, `a.characterCount` | counts; they read the text |

A character is a Unicode scalar value. There is no `length` and no `text[3]`, because the number would differ between platforms or cost a pass over the text.

**Numbers as text** are the same everywhere. Whole numbers are decimal. `float64` and `float32` have the shortest digits that give the same number again, in the notation that JavaScript has.

**Building a long text.** `+=` in a loop can copy the text again and again on some platforms. A `string[]` with `join` adds up the sizes first and allocates once. There is no builder.

## 2. Places in a text

In `"a😀b"` the `b` is at 3 in UTF-16, at 5 in UTF-8, and it is the third character. A place as a number would be different on each platform, and one fixed unit would make text slow on the platforms that use another one. So a place is a type of the language, `Position`, and it knows its text:

    const open = text.find("{{");                       // Position | null
    if (open !== null) {
        const from = open.after("{{");                  // Position | null
        ...
    }

| Written | Meaning |
| --- | --- |
| `text.start`, `text.end` | the two ends |
| `text.find(b)`, `text.find(b, from)`, `text.findLast(b)` | the place where `b` begins, or `null` |
| `p.after(b)` | the place behind `b` if it stands at `p`, else `null` |
| `p.next()`, `p.previous()` | one character on or back, `null` at the end or the start |
| `p.code` | the number of the character at `p`, `null` at the end |
| `text.slice(p)`, `text.slice(p, q)` | the part from `p`, up to but not including `q` |
| `p === q`, `p < q` | places in equal texts |
| `text.offset16(p)`, `text.at16(n)` | the number in UTF-16 for a tool that needs it, and back |

- A program cannot make a position from a number of its own except with `at16`, which gives `null` inside a character or behind the end.
- **Two positions, or a text and a position, in one operation must have equal texts.** Otherwise the operation fails. Equal means `===`. So `end` of `"é"` never works with `"abc"`, and two separate texts with the same contents give the same result on every platform. For the same object this is one comparison of references.
- A position keeps its text alive. If the compiler can prove which text it belongs to, a backend keeps only the number and makes no check. This is the normal case in a parser, and it must cost the same as an index written by hand.

`Position` is the one name that is new compared with the list agreed with Jeswin. Without it a function could not take or return a place.

The compiler does not use this type for its own source positions. They stay in UTF-16 on every platform (part 1).

## 3. Maps and sets

    let ages = new Map<string, int32>();
    ages.set("Ada", 36);
    const age = ages.get("Ada");                        // int32 | null
    for (const entry of ages) print(`${entry.key}: ${entry.value}`);

| Written | Meaning |
| --- | --- |
| `m.set(k, v)` | adds, or replaces and releases the old value |
| `m.replace(k, v)` | the same, and gives the old value or `null` |
| `m.has(k)` | |
| `m.get(k)` | the value or `null`, for a value that is copied by itself |
| `m[k]` | the place of the value, for reading, changing and lending. It fails if there is none. |
| `m.remove(k)` | the value or `null` |
| `m.count`, `m.clear()`, `m.reserve(n)` | |
| `for (const entry of m)` | `entry.key` and `entry.value`, lent |
| `Set<K>` | `add` (whether it is new), `has`, `remove`, `count`, `clear`, `reserve`, `for…of` |

- **Keys** are texts, whole numbers and `boolean`. A type of the program as a key needs an interface for equality and a hash. That is a later design. `float32` and `float64` are no keys.
- **Order.** `for…of` gives the entries in the order in which their keys were added. Replacing keeps the place. A key that is removed and added again comes last. **Reason:** with an order that is not defined, the same program would write different files on different platforms, and some platforms change the order with every run. The order costs little: the entries stand in one block in this order, and a table of numbers finds them. Python, the dictionary of Mojo and JavaScript do the same.
- **Cost.** Finding, adding and removing do not depend on the number of entries. A removed entry leaves a gap, and the gaps are closed when there are too many.
- While an entry is lent or a loop runs, the map cannot be changed in its keys.
- Values that must be finished cannot be stored. An owner that can be dropped can.

| | Form |
| --- | --- |
| JavaScript | `Map`, `Set` |
| .NET, Rust | a block of entries and a table, because the map of the platform has no order. It is measured against that one. |
| Mojo | `Dict` if it keeps the order after removals, else the same |

## 4. Proof

1. The same programs with `é`, `😀` and combined characters on every platform give the same output, also for `upper`, `lower`, numbers as text and the order of a map.
2. A refused case for each operation with two texts.
3. A program written by hand for the platform for each of: searching a text, a parser with positions, joining 100,000 parts, counting words with a map, a map with many removals. Ours has to come close, and the numbers are recorded. What is allowed is in the workspace policy.
