# 18. Text, maps and sets

[Design index](README.md) · [Arrays](17-arrays.md) · [Libraries](16-our-libraries.md) · [Values](../VALUES.md)

Text, maps and sets share the rules below. See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

**Goal.** The full speed of the platform and the same result on every platform. If the two are in conflict, the result comes first, and the cost is written here.

## 1. Text

`string` has the form of the platform: UTF-16 on JavaScript and .NET, UTF-8 on Mojo and Rust. It never changes and has no identity. So a backend may let two texts share memory, and it should not copy a part that is only read during a call.

| Written | Meaning |
| --- | --- |
| `a + b`, `a += b` | joins two texts. Both sides are a `string`: no other value becomes a text by itself. |
| `` `${x} pages` `` | joins texts and values. A value is a `string`, a `boolean` or a number. |
| `a === b` | text equality under the [results in part 0](program/checked-program.md#results) |
| `a.compare(b)` | `int32` |
| `a.contains(b)`, `a.startsWith(b)`, `a.endsWith(b)`, `a.isEmpty` | |
| `a.split(b)`, `parts.join(b)` | a `string[]`, and one text from it. A `Slice<string>` has `join` too. |
| `a.replaceAll(b, c)` | a text under [literal replacement](program/checked-program.md#results) |
| `a.trim()`, `a.upper()`, `a.lower()` | a text under the [text and pattern rules](program/checked-program.md#language-faults) |
| `for (const c of text)` | each scalar as a `char` |
| `char("a")` | One Unicode scalar. The argument must be a string literal with exactly one scalar. |
| `c.code` for a `char` | `uint32`, its scalar number |
| `c.code8`, `c.code16` | `uint8` or `uint16`, one UTF-8 or UTF-16 unit. Also on known single-character text as for `"a".code`. |
| `"a".code` | the number of the character, a constant. The text is known at compile time and has exactly one character, otherwise it is an error. |
| `int32.parse(a)`, and so for each number type | the number, or `null` |
| `string.fromCode(c)`, `string.fromBytes(data)` | a text, or `null` if the input is not valid. Bytes are UTF-8. `data` is a `Slice<uint8>`, so a whole list or a part of one fits. |
| `a.toBytes()` | a `uint8[]` in UTF-8 |
| `a.byteCount` | number of UTF-8 bytes, equal to `a.toBytes().count` |
| `a.characterCount` | number of Unicode scalar values |

**Text results.** The [steps](program/checked-program.md#steps-of-built-in-calls), [text and pattern rules](program/checked-program.md#language-faults) and [results in part 0](program/checked-program.md#results) apply equally to evaluation and native code. They cover empty input, Unicode, search, joining, parsing and the spelling of numbers.

A target corrects any difference in its platform’s case data only when a program uses these operations. Change the Unicode version only with a language version.

Refuse a text containing an unpaired surrogate at a platform boundary except for a [library error](program/checked-program.md#where-targets-may-differ).

There is no `length` or `text[3]`, because the number would differ between platforms or cost a pass over the text.

**Examples.** Lowercase the final `Σ` in `ΟΣ` to `ς`. Uppercase `ß` to `SS`. Trim U+0085 and keep U+FEFF. The tie for `1000000000000000.25` gives `1000000000000000.2`. A file and a compiled constant must agree.

**Building a long text.** Apply the [growth rule](program/checked-program.md#capacity-and-cost) using [prefix links](program/checked-program.md#prefix-links) at Write.

## 2. Places in a text

In `"a😀b"` the `b` is at 3 in UTF-16, at 5 in UTF-8, and it is the third character. A place as a number would be different on each platform, and one fixed unit would make text slow on the platforms that use another one. So a place is a type of the language, `Position`, and it knows its text:

    const open = text.find("{{");                       // Position | null
    if (open !== null) {
        const from = open.after("{{");                  // Position | null
        ...
    }

| Written | Meaning |
| --- | --- |
| `text.start`, `text.end` | first and last boundaries |
| `text.find(b)`, `text.find(b, from)`, `text.findLast(b)` | `Position \| null` |
| `p.after(b)` | `Position \| null` |
| `p.next()`, `p.previous()` | `Position \| null` |
| `p.code` | `uint32 \| null` |
| `text.slice(p)`, `text.slice(p, q)` | the part from `p`, up to but not including `q` |
| `p === q`, `p < q` | places in equal texts |
| `text.offset8(p)`, `text.at8(n)` | the number of UTF-8 bytes before the place, and back |
| `text.offset16(p)`, `text.at16(n)` | the number in UTF-16 for a tool that needs it, and back |

- Only `at8` and `at16` accept a number for a position. Use the [results in part 0](program/checked-program.md#results) for search, scalar steps and boundaries in the chosen encoding.
- The offset is a `uint32` from zero. A number inside a character or beyond the end gives `null`. The exact end is valid, including zero for empty text. For `"a😀b"` the `b` begins at 5 in UTF-8 and 3 in UTF-16. On a target that already uses the requested units, validate the boundary and use the offset directly. Otherwise count the prefix without making a copy or a table.
- Apply the [text value check](program/checked-program.md#language-faults). For example, the end of `"é"` cannot be used in `"abc"`.
- `p.code`, `p.next()` and `p.after(b)` use the position’s own text and need no foreign-position check.
- **The check stays at each use,** also where a person can see that the position belongs to the text ([reason](24-native-targets.md#10-what-is-not-answered)).
- The check compares references and lengths first and the contents last. A class that keeps text and position should read through the position.

Without `Position` a function could not take or return a place.

The compiler does not use this type for its own source positions. Its offsets count units of the platform that runs it, and units of UTF-16 where they leave it ([part 1](01-source-to-signatures.md#2-base-and-source)).

## 3. Maps and sets

    let ages = new Map<string, int32>();
    ages.set("Kim", 36);
    const age = ages.get("Kim");                        // int32 | null
    for (const entry of ages) print(`${entry.key}: ${entry.value}`);

| Written | Meaning |
| --- | --- |
| `m.set(k, v)` | append on a miss. On a hit end the old value, install v even on failure, then propagate the error if any. |
| `m.replace(k, v)` | install v and return the old value without ending it, or null on a miss |
| `m.has(k)` | |
| `m.get(k)` | the value or `null`: a copy if the type of the value is copied by itself, otherwise a loan for reading, `borrow<V \| null>`, that comes from `m` |
| `m[k]` | the place of the value, for reading, changing and lending. It fails if there is none. |
| `m.remove(k)` | the value or `null` |
| `m.count`, `m.clear()`, `m.reserve(n)` | the number of entries, remove all entries, ask for room for `n` entries in all |
| `for (const entry of m)` | `entry.key` and `entry.value`, both lent from the map itself. There is no object for the pair, so `entry` alone is no value: it cannot be passed, stored or shown. |
| `Set<K>` | `add` (whether it is new), `has`, `remove`, `count`, `clear`, `reserve`. `for (const key of s)` lends each key. |

- `clear` and `reserve` follow the capacity rules of [lists](17-arrays.md). JavaScript maps and sets have host-managed capacity.
- **Keys** are texts, whole numbers and `boolean`. Another type is MAP01, also a type parameter: a type of the program as a key needs an interface for equality and a hash. The language defines neither for user types. `float32` and `float64` are no keys.
- **Order.** Use [Entry traversal](program/checked-program.md#traversal) and [key equality](program/checked-program.md#results). This keeps the output order of a program independent of the platform.
- **Cost.** Finding, adding and removing do not depend on the number of entries, on average. A removed entry leaves a gap, and the gaps are closed when there are too many.
- While an entry is lent or a loop runs, nothing else in the map can be changed, also not another entry and not by `reserve`. A value that is lent for change can be changed itself. `m[k]` never changes the key and leaves no hole.
- `if (m.has(k))` and then `m[k]` are two searches. `m.get(k)` is one.
- `get`, `replace` and `remove`, and `pop` of a list, use `null` for "there is none". They do not exist for a value type that can be `null` itself, because the two would be mixed up. There, `has` and `m[k]` say it exactly. In generic code this counts for the type that is known in the end: `m.remove(k)` is allowed for `Map<string, T>`, and an instance where `T` can be `null` is refused.
- Whether `get` gives a copy or a loan is decided once, where it is written, by the question that decides everywhere whether a value is copied by itself. For a type parameter its bounds answer it: with `T extends ImplicitlyCopyable` it is a copy, without a bound a loan, also in an instance with `int32`. Neither the evaluation nor a backend decides it again.
- Values that must be finished cannot be stored. An owner that can be dropped can.
- A map and a set have one owner, like a list. They are moved or lent, never copied, and have no `===`.
- `set`, `replace` and `add` take keys. `has`, `get`, indexing and `remove` read keys. The [steps of built-in calls](program/checked-program.md#steps-of-built-in-calls) define key retention on each path.
- `Map` and `Set` come from `lang:collections`, included in the default imports. `new Map<K, V>()` and `new Set<K>()` have no arguments and always their type arguments.

## 4. The map of each platform

Each writer chooses a representation satisfying section 3, including order, average cost and reclamation of gaps. Exercise long insertion and deletion runs as well as replacement without a change in position. A native dictionary is suitable only when it meets those conditions.

**A loan for change that may be missing** does not exist. `mut<V | null>` is something else: through it a caller could store `null` in an entry, or a value where there is no entry. What would be needed is a loan inside an arm of a union, with work in types, origins, cleanup and every backend, and `if (m.has(k)) change(m[k]);` does the same with a second search.

## 5. How the frontend does it

Use the same commit and residual-duty contract as part 17. When replacing an entry, expose the new contents on failure of old-value disposal. Keep failure of key or value preparation separate.

**One constant for each operation.** `types/builtins/operations` has one `BuiltIn` for each operation of a text, a position, a list and a resource. Typing, core, verify, the evaluator and a backend use the same constant. It says

- how the receiver and up to two more inputs are passed. A text, a position and a map are lent for reading, a number is given.
- whether the operation can fail,
- whether it stores its inputs in shared storage, and what it does with elements ([part 17](17-arrays.md#7-the-frontend)),
- whether `null` as the result says that there was no element: `pop`, `get`, `replace` and `take`,
- its family: resource, list, text, map, pattern, unknown or place. The evaluator uses it to find the code. `replace value` is the only one of the family `place`.

An operation with a second input that can be left out, such as `find(b, from)`, is one constant. The number of inputs of the `Call` says which form it is.

**Members.** `typing/rows/offers` is the only list of the members of these types. An `Offer` has the constant, the inputs and the result as shapes, and says whether it is a property. A shape is relative to the receiver: the type itself, its element, a `string`, a `uint32`, a `Position`, and the same with `null`. `typing/resources/resources` makes types from the shapes and checks the inputs. A new member is one line there and one constant.

**Whether an operation exists for a type** is one question, `allowed` in `types/relations/keys`: an operation that says with `null` that there was no element is not allowed if an element can be `null`. Typing asks it when it looks for the member. `instances/checks` asks it again for each instance of a generic body, with the closed type, because an open `T` does not say whether it can be `null`. Without the second question the union `T | null` would become one `null`, and an entry with `null` could not be told from none.

**Members of a type name.** `int32.parse(a)`, `string.fromCode(c)` and `string.fromBytes(data)` are offers without a receiver. `string` is a name in the list of the language that has a meaning only in front of such a member.

**Joining.** `a + b` and a template have the same typed form, `Joining`, with their parts in order. Lowering opens a `Joining` inside another one, so `"a" + b + "c"` is one `Join` with three parts. A part is evaluated completely before the next one. A name gives a copy of its value at this moment, as in arithmetic, so a later part can change the variable. `a += b` borrows the place, copies the old text, evaluates the parts of `b`, joins all of them at once and writes. `Join` cannot fail. Only the shared [prefix answer](program/checked-program.md#prefix-links) permits substitution at Replace. A failed part skips the write and keeps its prior effects.

**Templates.** The parser asks the scanner for one piece of text after the other, and reads the expression in `${…}` with the same parser as everywhere, because only the parser knows where a pattern begins (part 19, section 3). A piece is a `TextLiteral`, and empty pieces are left out. A template without `${` is a `TextLiteral` alone. A line break in a template is one line feed, whatever the file has. The escapes are those of a string, and `` \` `` and `\$`. A template with a function in front of it is refused.

**Characters.** `for (const c of text)` uses [Advance with Scalar](program/checked-program.md#traversal). It produces a `char`. Only the target knows how many storage units it traverses. No surrogate half can be an item.

A `char` is an immutable, implicitly copyable 32-bit value in U+0000 through
U+10FFFF excluding U+D800 through U+DFFF. It has no ownership duties. Its
type remains distinct from every number and text through inference, overloads,
constant evaluation and publication. There is no arithmetic, numeric cast
or inference of a character from text. The checker binds the declaration
from `lang:basics` and checks the literal before forming a scalar constant.
Equality, inequality and all four ordering operations compare two characters
by scalar value. A switch uses the same values and equality.

A single UTF-8 unit requires a scalar at most U+007F. A single UTF-16 unit
requires one at most U+FFFF. Apply the text constant rule below also to
`.code8` and `.code16`. Refuse a known non-fitting value with TEXT01 at the
member. On an unknown character use the checked operation at that member,
with the failure edge and cleanups of part 8. Never truncate or take the
first unit. The rules for `uint16("😀".code)` and `Position.code` stay intact.

**Comparing positions** is a `Compare` with the subject `position`. It can fail, because the texts have to be equal.

**`"a".code`** is a constant. The text has to be known in the checked body: a literal, or a `const` of the body with one. A constant of a module is not known there. Otherwise, and with another number of characters, the report is TEXT01.

**Evaluation.** The compiler does all operations of this part. `evaluate/operations/letters` changes the letters. It has the mapping of Unicode 17.0 itself, in `evaluate/operations/letter-rows`: 383 rows for the letters that become one other letter, 103 for those that become several, and 622 for the two properties that decide which `Σ` is at the end of a word. So the result does not depend on the platform that runs the compiler. `scripts/letters.mjs` writes the rows. It takes them from the platform that runs it and refuses to if that one has another version of Unicode. `evaluate/operations/digits` writes numbers. It finds the shortest digits with whole numbers of any size, so the result does not depend on the host. A position is a text and an offset in units of the platform that runs the compiler. `offset8`, `at8`, `offset16` and `at16` convert it. It cannot be a constant of a module, because its number would differ between platforms.

**A map** is the kind `Map` with two type arguments, a set the kind `Set` with one. `types/domains/domains` says which argument is the type of what a container has inside, so layouts, releases, loans and threads treat a map as a list of its values. A key never has a release, a loan or a duty. `types/relations/keys` says which types are keys and how a key is passed: a text is lent for reading, a number and a truth value are given.

**An entry** is an internal Primitive(Entry) position tied to one collection. A Find can yield a missing position. An Entry traversal supplies only present positions. Its current position and the progress of the next request are distinct.

    m.has(k)          entry = Find(m, k); result = Call found(entry)
    m[k]              entry = Find(m, k, fails); then the place m, EntryStep(entry)
    m.get(k)          a copy: Call get(m, k), and the same for the other members
                      a loan: entry = Find(m, k, misses); valid = Call found(entry)
                              Choose valid { a loan of m, EntryStep(entry), as V | null } { a loan of null }

In typing the `get` with a loan is the operation `look`. A call of it is never in core: there it is this `Find`, and an instance uses the constant only for its check. `Find.misses` says that a missing entry becomes `null`. A backend can use the search of its platform that gives the value or nothing. An instance whose values can be `null` is refused by it, as by the other members.

In typing `m[k]` is the same `Element` as `a[i]`: an element with an unknown index, whose bound is the type of the map. So a loan of a value excludes the whole map, and two values can never be shown to be separate. In verify the key and the value of an entry are two parts of the map that do not overlap.

**Map and set traversal.** Use [Advance with Entry](program/checked-program.md#traversal). Borrow the key and then the map value from the same present position. Consume no stored element. Exhaustion enters the break block without putting a position.

`entry.key` and `entry.value` are two locals of the body, each a loan. There is no object for the pair, and what a test shows about `entry.value` is known as for every other name. The name `entry` alone is MAP02, also in an arrow. An arrow takes the loans that it uses.

**`set`** uses [builtPut](program/checked-program.md#steps-of-built-in-calls) for both installation paths, including failure of the old end.

**Evaluation.** Follow the [container rule in part 0](program/checked-program.md#5-control-releases-and-failure), including its rule for keys in the evaluator. No traversal of gaps can duplicate a duty.

| Mistake | Report |
| --- | --- |
| `+` with a text and another type | BODY03 at the other operand, with `String` |
| a value in a template that is no text, number or truth value | BODY03 at the value, with `Scalar` |
| `"ab".code`, `name.code` with an unknown text | TEXT01 at the member |
| `text.length`, `text[0]` | FIELD04, INDEX02 |
| `Map<float64, V>`, `Set<Point>`, `Map<K, V>` with an open `K` | MAP01 at the key |
| `entry` without `.key` or `.value` | MAP02 at the name |
| `m.get(k)`, `m.remove(k)`, `m.replace(k, v)` for a value that can be `null` | FIELD04, as for `pop` of a list. In an instance of generic code it stands at the name of the member too, with the place that asks for the instance. |
| `m[k]` with another type | INDEX02 at the key |

## 6. What a backend does for texts

Every operation is a `Call` with a `BuiltInTarget` of the family `text`, except `Join`, `Compare` and the loop, which section 5 describes. A text, a position and a list are lent for reading, a number is given. In the table `T` is a text, `P` a position and `N` a `uint32`.

| Constants | Inputs | Result |
| --- | --- | --- |
| `builtByteCount`, `builtCharacterCount`, `builtIsEmpty` | T | N, N, `boolean` |
| `builtCompare` | T, T | `int32` under the [results in part 0](program/checked-program.md#results) |
| `builtContains`, `builtStartsWith`, `builtEndsWith` | T, T | `boolean` |
| `builtTrim`, `builtUpper`, `builtLower` | T | T |
| `builtSplit` | T, T | `string[]`. Fails with `faultSeparator` if the second one is empty. |
| `builtReplaceAll` | T, T, T | T under the [results in part 0](program/checked-program.md#results) |
| `builtJoin` | loan of a `string[]` or a `Slice<string>`, T | T |
| `builtToBytes`, `builtFromBytes` | T; loan of a `Slice<uint8>` | `uint8[]`; T or `null` |
| `builtFromCode`, `builtParse` | N; T | T or `null`; the number type or `null`. The type of the target is the number type. |
| `builtStart`, `builtEnd` | T | P |
| `builtFind`, `builtFindLast` | T, T, and for the first also P | P or `null` |
| `builtSlice` | T, P, P or nothing | T |
| `builtOffset8`, `builtAt8` | T, P; T, N | N; P or `null` |
| `builtOffset16`, `builtAt16` | T, P; T, N | N; P or `null` |
| `builtAfter` | P, T | P or `null` |
| `builtCharCode` | `char` | N |
| `builtCode8`, `builtCode16` | `char` | `uint8`, `uint16`. Fail with `faultConversionRange` if the scalar needs several units. |
| `builtNext`, `builtPrevious`, `builtCode` | P | P or `null`, P or `null`, N or `null` |

- `find` with a start, `slice`, `offset8` and `offset16` fail with `faultForeign` if a position belongs to an unequal text, and `slice` then with `faultOrder` if the end is before the start. A `Compare` of positions fails with `faultForeign`. The texts of the errors are in `types/domains/operators`.
- `Join { result, parts }` takes its parts by copy, in order. A part is a text, a number or a truth value. It cannot fail.

## 7. What a backend does for maps and sets

Every operation is a `Call` with a `BuiltInTarget`, except `Find`, the steps and the loop, which section 5 describes. The target type is the map or set except for `builtFound`, which operates on an entry. `count`, `clear` and `reserve` are the constants of lists, and the type says which one is meant. A call with a collection receiver borrows it for reading or change as shown. A key `K` is a loan if it is a text, and a value if it is a number or a truth value. `E` is an entry.

| Constants | Inputs | Result |
| --- | --- | --- |
| `builtMap`, `builtSet` | none | a new empty map or set |
| `builtCount` | map or set | `uint32` |
| `builtGet` | map, K | a copy of the value, or `null` |
| `builtPut` | map for change, key owned, value owned | no result. Follow [builtPut](program/checked-program.md#steps-of-built-in-calls) through installation. |
| `builtReplace` | the same | the old value, or `null` |
| `builtTake` | map for change, K | the value, or `null` |
| `builtInclude` | set for change, key owned | `boolean`: the key is new |
| `builtExclude` | set for change, K | `boolean`: the key was there |
| `builtClear` | map or set for change | nothing. The values are released from the last to the first. The memory is kept. |
| `builtReserve` | map or set for change, `uint32` | nothing |
| `builtFound` | E | `boolean` |

- builtPut and builtClear have no direct failure. Follow the failed end of the selected action after completing required installation or range disposal.
- `Find` with `fails` fails with `faultKey`.
- `EntryStep(entry, key)` is a place in the map. With `key` it can only be read. Without it a `Write` and a loan for change are possible, and `replace` through such a loan. A `Move` of the value or of a part of it is MOVE01, because it would leave a hole in the map. None of them changes which entries there are.
- A native iterator may serve Entry if it preserves the stored key, order, current entry and the loan through the complete round.
- Preserve the [order of Entry](program/checked-program.md#traversal).
- For a `Set`, `EntryStep` has always `key`.

## 8. Proof

1. The same programs with `é`, `😀` and combined characters on every platform give the same output, also for `upper`, `lower`, numbers as text and the order of a map. For `upper` and `lower` there is one digest of what every character becomes, alone and beside a `Σ`. The evaluation and each runtime must have it, on the oldest and on the newest version of the platform.
2. A refused case for each operation with two texts.
3. A program written by hand for the platform for each of: searching a text, a parser with positions, joining 100,000 parts, counting words with a map, a map with many removals. Ours has to come close, and the numbers are recorded. What is allowed is in the workspace policy.
