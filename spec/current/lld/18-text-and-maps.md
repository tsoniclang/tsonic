# 18. Text, maps and sets

[Design index](README.md) · [Arrays](17-arrays.md) · [Libraries](16-our-libraries.md) · [Values](../VALUES.md)

State: agreed with Codex and approved by Jeswin on 2026-12-23. Built in the frontend: text and positions (sections 1, 2 and 5), except for what section 5 calls open. Maps and sets are not built yet. A name or an operation that the text calls proposed can still change, in the design first.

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
| `a.split(b)`, `parts.join(b)` | a `string[]`, and one text from it. A `Slice<string>` has `join` too. |
| `a.trim()`, `a.upper()`, `a.lower()` | by the rules of Unicode, without a language. `trim` removes characters with the property White_Space, so also U+0085, but not U+FEFF. |
| `for (const c of text)` | each character as its number, a `uint32` |
| `"a".code` | the number of the character, a constant. The text is known at compile time and has exactly one character, otherwise it is an error. |
| `int32.parse(a)`, and so for each number type | the number, or `null` |
| `string.fromCode(c)`, `string.fromBytes(data)` | a text, or `null` if the input is not valid. Bytes are UTF-8. `data` is a `Slice<uint8>`, so a whole list or a part of one fits. |
| `a.toBytes()` | a `uint8[]` in UTF-8 |
| `a.byteCount`, `a.characterCount` | counts; they read the text |

**Exact rules**
- `find("")` gives the place where the search begins. `split("")` fails. `slice(p, q)` with `q` before `p` fails.
- `upper` and `lower` follow the full default mapping of Unicode, so `ß` becomes `SS`, and `Σ` at the end of a word becomes `ς`. Nothing is normalized. One version of Unicode is fixed for all platforms with each version of Tsonic. A platform that has another one, or other rules, brings its own table for the difference.
- `compare` goes by scalar values, also where the platform stores UTF-16.
- `parse` reads the whole text: a sign, digits, and for `float32` and `float64` a fraction and an exponent. No spaces, no other base, no words such as `NaN`. A number that does not fit gives `null`.
- Numbers as text: whole numbers are exact, also with 64 bits. `float32` uses its own shortest digits, so `0.1` stays `0.1`. `-0` is `-0`, and there are `NaN`, `Infinity` and `-Infinity`. An evaluation in the compiler gives the same.
- A text that comes from a platform and contains half of a surrogate pair is refused at the boundary. Only in the text of an error that a library has raised, each half becomes U+FFFD, so that the first error is not lost.

A character is a Unicode scalar value. There is no `length` and no `text[3]`, because the number would differ between platforms or cost a pass over the text.

**Numbers as text** are the same everywhere. Whole numbers are decimal. `float64` and `float32` have the shortest digits that give the same number again, in the notation that JavaScript has.

**Building a long text.** `+=` in a loop can copy the text again and again on some platforms. A `string[]` with `join` adds up the sizes before it copies. There is no builder.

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
- A position keeps its text alive. `p.code`, `p.next()` and `p.after(b)` use only the text of the position, need no check and are the way for a parser.
- **Without the check.** The compiler can know that a position belongs to a text: from `start`, `end`, `find`, `at16` and a check that succeeded, on through copies, `next`, `previous`, `after` and joins of ways. A new value for the text or a call that may change it ends this. It is kept in the checked program, and only from there may a backend leave the check out or store the number alone. Between two inputs, or for two fields that others can change, it is not known, and the check stays.
- The check compares references and lengths first and the contents last. A class that keeps text and position should read through the position. Tsumo is changed to this.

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
| `for (const entry of m)` | `entry.key` and `entry.value`, both lent from the map itself. There is no object for the pair, so `entry` alone is no value: it cannot be passed, stored or shown. |
| `Set<K>` | `add` (whether it is new), `has`, `remove`, `count`, `clear`, `reserve`. `for (const key of s)` lends each key. |

- **Keys** are texts, whole numbers and `boolean`. A type of the program as a key needs an interface for equality and a hash. That is a later design. `float32` and `float64` are no keys.
- **Order.** `for…of` gives the entries in the order in which their keys were added. Replacing keeps the place. A key that is removed and added again comes last. **Reason:** with an order that is not defined, the same program would write different files on different platforms, and some platforms change the order with every run. The order costs little: the entries stand in one block in this order, and a table of numbers finds them. Python, the dictionary of Mojo and JavaScript do the same.
- **Cost.** Finding, adding and removing do not depend on the number of entries, on average. A removed entry leaves a gap, and the gaps are closed when there are too many.
- While an entry is lent or a loop runs, nothing else in the map can be changed, also not another entry and not by `reserve`. A value that is lent for change can be changed itself. `m[k]` never changes the key and leaves no hole.
- `if (m.has(k))` and then `m[k]` with the same map and key looks the entry up once, if nothing in between can change either.
- `get`, `replace` and `remove`, and `pop` of a list, use `null` for "there is none". They do not exist for a value type that can be `null` itself, because the two would be mixed up. There, `has` and `m[k]` say it exactly.
- Values that must be finished cannot be stored. An owner that can be dropped can.

| | Form |
| --- | --- |
| JavaScript | `Map`, `Set` |
| .NET, Rust | a block of entries and a table, because the map of the platform has no order. It is measured against that one. |
| Mojo | `Dict` if it keeps the order after removals, else the same |

**A lent value that may be missing**, such as a loan or `null` as the result of `get`, does not exist in the language. It would be large work in types, places, origins and cleanup, and `has` with `m[k]` does the same at the same cost.

## 5. How the frontend does it

**One constant for each operation.** `types/operations` has one `BuiltIn` for each operation of a text, a position, a list and a resource. Typing, core, verify, the evaluator and a backend use the same constant. It says

- how the receiver and up to two more inputs are passed. A text, a position and a map are lent for reading, a number is given.
- whether the operation can fail,
- whether it stores its inputs in shared storage, and what it does with elements ([part 17](17-arrays.md#8-the-frontend)),
- its family: resource, list or text. The evaluator uses it to find the code.

An operation with a second input that can be left out, such as `find(b, from)`, is one constant. The number of inputs of the `Call` says which form it is.

**Members.** `typing/offers` is the only list of the members of these types. An `Offer` has the constant, the inputs and the result as shapes, and says whether it is a property. A shape is relative to the receiver: the type itself, its element, a `string`, a `uint32`, a `Position`, and the same with `null`. `typing/resources` makes types from the shapes and checks the inputs. A new member is one line there and one constant.

**Members of a type name.** `int32.parse(a)`, `string.fromCode(c)` and `string.fromBytes(data)` are offers without a receiver. `string` is a name in the list of the language that has a meaning only in front of such a member.

**Joining.** `a + b` and a template have the same typed form, `Joining`, with their parts in order. Lowering opens a `Joining` inside another one, so `"a" + b + "c"` is one `Join` with three parts. A part is evaluated completely before the next one. A name gives a copy of its value at this moment, as in arithmetic, so a later part can change the variable. `a += b` borrows the place, copies the old text, evaluates the parts of `b`, joins all of them at once and writes. `Join` cannot fail.

**Templates.** The parser asks the scanner for one piece of text after the other, and reads the expression in `${…}` with the same parser as everywhere, because only the parser knows where a pattern begins (part 19, section 3). *(Until patterns are built, the scanner gives a whole template as one token.)* A piece is a `TextLiteral`, and empty pieces are left out. A template without `${` is a `TextLiteral` alone. A line break in a template is one line feed, whatever the file has. The escapes are those of a string, and `` \` `` and `\$`. A template with a function in front of it is refused.

**Characters.** `for (const c of text)` is the one `Loop` with a count and an index, as for a list. Only the numbers mean something else: they count the units in which the platform stores a text. Three operations are needed.

    count = Call units(text)
    index = 0
    loop {
        valid = Compare index < count; Choose valid { } { Leave(break) }
        c     = Call code at(text, index)
        index = index + Call width(c)          // one step for each character
        body
    }

`units` is the length of the text on the platform, `code at` the character that begins there, and `width` the number of units of a character. None of them can fail. There is no object for the place, no `null` and no call that is hidden. They have no name in the language, so a program never sees such a number. The index goes on before the body, so `continue` needs nothing.

**Comparing positions** is a `Compare` with the subject `position`. It can fail, because the texts have to be equal.

**`"a".code`** is a constant. The text has to be known in the checked body: a literal, or a `const` of the body with one. A constant of a module is not known there. Otherwise, and with another number of characters, the report is TEXT01.

**Evaluation.** The compiler does all operations of this part, with two exceptions: `upper` and `lower` need the tables of Unicode, which are part of a platform, so a constant that needs them is CONST03. `evaluate/digits` writes numbers. It finds the shortest digits with whole numbers of any size, so the result does not depend on the host. A position is a text and an offset in UTF-16. It cannot be a constant of a module, because its number would differ between platforms.

**Open:** the fact that a position belongs to a text, so that a backend can leave the check out ("Without the check" in section 2). Every operation with a text and a position can fail until then.

| Mistake | Report |
| --- | --- |
| `+` with a text and another type | BODY03 at the other operand, with `String` |
| a value in a template that is no text, number or truth value | BODY03 at the value, with `Scalar` |
| `"ab".code`, `name.code` with an unknown text | TEXT01 at the member |
| `text.length`, `text[0]` | FIELD04, INDEX02 |

## 6. What a backend does for texts

Every operation is a `Call` with a `BuiltInTarget` of the family `text`, except `Join`, `Compare` and the loop, which section 5 describes. A text, a position and a list are lent for reading, a number is given. In the table `T` is a text, `P` a position and `N` a `uint32`.

| Constants | Inputs | Result |
| --- | --- | --- |
| `builtByteCount`, `builtCharacterCount`, `builtIsEmpty` | T | N, N, `boolean` |
| `builtCompare` | T, T | `int32`: less than 0, 0 or more than 0 |
| `builtContains`, `builtStartsWith`, `builtEndsWith` | T, T | `boolean` |
| `builtTrim`, `builtUpper`, `builtLower` | T | T |
| `builtSplit` | T, T | `string[]`. Fails with `faultSeparator` if the second one is empty. |
| `builtJoin` | loan of a `string[]` or a `Slice<string>`, T | T |
| `builtToBytes`, `builtFromBytes` | T; loan of a `Slice<uint8>` | `uint8[]`; T or `null` |
| `builtFromCode`, `builtParse` | N; T | T or `null`; the number type or `null`. The type of the target is the number type. |
| `builtStart`, `builtEnd` | T | P |
| `builtFind`, `builtFindLast` | T, T, and for the first also P | P or `null` |
| `builtSlice` | T, P, P or nothing | T |
| `builtOffset16`, `builtAt16` | T, P; T, N | N; P or `null` |
| `builtAfter` | P, T | P or `null` |
| `builtNext`, `builtPrevious`, `builtCode` | P | P or `null`, P or `null`, N or `null` |
| `builtUnits`, `builtCodeAt`, `builtWidth` | T; T, N; N | N. Only for a loop, see section 5. |

- `find` with a start, `slice` and `offset16` fail with `faultForeign` if a position belongs to an unequal text, and `slice` then with `faultOrder` if the end is before the start. A `Compare` of positions fails with `faultForeign`. The texts of the errors are in `types/operators`.
- `Join { result, parts }` takes its parts by copy, in order. A part is a text, a number or a truth value. It cannot fail.

## 7. Proof

1. The same programs with `é`, `😀` and combined characters on every platform give the same output, also for `upper`, `lower`, numbers as text and the order of a map.
2. A refused case for each operation with two texts.
3. A program written by hand for the platform for each of: searching a text, a parser with positions, joining 100,000 parts, counting words with a map, a map with many removals. Ours has to come close, and the numbers are recorded. What is allowed is in the workspace policy.
