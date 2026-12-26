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
| `a === b` | same characters |
| `a.compare(b)` | order by the numbers of the characters, the same on every platform |
| `a.contains(b)`, `a.startsWith(b)`, `a.endsWith(b)`, `a.isEmpty` | |
| `a.split(b)`, `parts.join(b)` | a `string[]`, and one text from it. A `Slice<string>` has `join` too. |
| `a.replaceAll(b, c)` | `a` with `c` in the place of every `b`, from left to right, without looking at what was put in. Both are texts, and `$` has no meaning. An empty `b` fails, as for `split`. |
| `a.trim()`, `a.upper()`, `a.lower()` | by the rules of Unicode, without a language. `trim` removes characters with the property White_Space, so also U+0085, but not U+FEFF. |
| `for (const c of text)` | each character as its number, a `uint32` |
| `"a".code` | the number of the character, a constant. The text is known at compile time and has exactly one character, otherwise it is an error. |
| `int32.parse(a)`, and so for each number type | the number, or `null` |
| `string.fromCode(c)`, `string.fromBytes(data)` | a text, or `null` if the input is not valid. Bytes are UTF-8. `data` is a `Slice<uint8>`, so a whole list or a part of one fits. |
| `a.toBytes()` | a `uint8[]` in UTF-8 |
| `a.byteCount`, `a.characterCount` | counts; they read the text |

**Exact rules**
- `find("")` gives the place where the search begins. `split("")` fails. `slice(p, q)` with `q` before `p` fails.
- **Upper and lower case.** `upper` and `lower` give what Unicode 17.0 says, on every target and in the compiler. This is a rule of the language and not of a platform.
  - They follow the full default mapping, so `ß` becomes `SS`, and `Σ` at the end of a word becomes `ς`. Nothing is normalized.
  - The result does not depend on a locale, a language or a setting of the computer.
  - Another version of Unicode comes only with a new version of the language.
  - The platform of a target can have an older or a newer version, or other rules. The target corrects the difference, and the result stays that of 17.0. A program contains the correction only if it uses `upper` or `lower`.
- `trim` does not depend on the version of a platform: the compiler and each runtime have the 25 characters written down. A pattern has the same version, with JavaScript as an exception ([part 19](19-regular-expressions.md), section 2).
- `compare` goes by scalar values, also where the platform stores UTF-16.
- `parse` reads the whole text: a sign, digits, and for any floating type a fraction and an exponent. No spaces, no other base, no words such as `NaN`. A number that does not fit gives `null`.
- Numbers as text: whole numbers are exact, also with 64 bits. Each floating type uses its own shortest digits, so `0.1` stays `0.1`. `-0` is `-0`, and there are `NaN`, `Infinity` and `-Infinity`. An evaluation in the compiler gives the same.
- A text that comes from a platform and contains half of a surrogate pair is refused at the boundary. Only in the text of an error that a library has raised, each half becomes U+FFFD, so that the first error is not lost.

A character is a Unicode scalar value. There is no `length` and no `text[3]`, because the number would differ between platforms or cost a pass over the text.

**Numbers as text** are the same everywhere. Whole numbers are decimal. `float16`, `bfloat16`, `float32` and `float64` have the shortest digits that give the same number again. Zero, and a number that is at least 10^-6 and below 10^21 in these digits, has no exponent: `0.000001`, `100000000000000000000`. Every other number has one digit before the point, and an exponent with its sign: `1.5e-7`, `1.5e+21`. A point stands only if digits follow it: `1`, `1e+21`. The sign of a number does not count here. **Reason:** a file that a program writes, and a constant that is worked out while compiling, must not depend on the target. If several texts of this length do, it is the nearest one, and of two that are equally near the one whose last digit is even: `1000000000000000.25` is `1000000000000000.2`, and not `.3`. JavaScript does this for a `float64`. A target whose platform decides the middle in another way, or lacks one of these formats, brings its own code for it.

**Building a long text.** Repeatedly extending an unshared text in its own place takes time linear in the total number of units, apart from evaluating the operands. This holds for `s += a`, `s = s + a + b` and a template starting with `${s}` when the old value is needed only as the prefix and the later operands cannot observe or change the place. The target can then grow the storage or defer copying. All checks and operands still run in order before the write. On failure the old value remains. Any other copy keeps its own value.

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
| `m.set(k, v)` | adds, or replaces and releases the old value |
| `m.replace(k, v)` | the same, and gives the old value or `null` |
| `m.has(k)` | |
| `m.get(k)` | the value or `null`: a copy if the type of the value is copied by itself, otherwise a loan for reading, `borrow<V \| null>`, that comes from `m` |
| `m[k]` | the place of the value, for reading, changing and lending. It fails if there is none. |
| `m.remove(k)` | the value or `null` |
| `m.count`, `m.clear()`, `m.reserve(n)` | the number of entries, remove all entries, ask for room for `n` entries in all |
| `for (const entry of m)` | `entry.key` and `entry.value`, both lent from the map itself. There is no object for the pair, so `entry` alone is no value: it cannot be passed, stored or shown. |
| `Set<K>` | `add` (whether it is new), `has`, `remove`, `count`, `clear`, `reserve`. `for (const key of s)` lends each key. |

- `clear` and `reserve` follow the capacity rules of [lists](17-arrays.md). On JavaScript, maps and sets use the storage of the platform. A call of `reserve` evaluates its receiver and its argument in order and does nothing else.
- **Keys** are texts, whole numbers and `boolean`. Another type is MAP01, also a type parameter: a type of the program as a key needs an interface for equality and a hash. The language defines neither for user types. `float32` and `float64` are no keys.
- **Order.** `for…of` gives the entries in the order in which their keys were added. Replacing keeps the place. A key that is removed and added again comes last. **Reason:** with an order that is not defined, the same program would write different files on different platforms, and some platforms change the order with every run. The order costs little: the entries stand in one block in this order, and a table of numbers finds them. Python, the dictionary of Mojo and JavaScript do the same.
- **Cost.** Finding, adding and removing do not depend on the number of entries, on average. A removed entry leaves a gap, and the gaps are closed when there are too many.
- While an entry is lent or a loop runs, nothing else in the map can be changed, also not another entry and not by `reserve`. A value that is lent for change can be changed itself. `m[k]` never changes the key and leaves no hole.
- `if (m.has(k))` and then `m[k]` are two searches. `m.get(k)` is one.
- `get`, `replace` and `remove`, and `pop` of a list, use `null` for "there is none". They do not exist for a value type that can be `null` itself, because the two would be mixed up. There, `has` and `m[k]` say it exactly. In generic code this counts for the type that is known in the end: `m.remove(k)` is allowed for `Map<string, T>`, and an instance where `T` can be `null` is refused.
- Whether `get` gives a copy or a loan is decided once, where it is written, by the question that decides everywhere whether a value is copied by itself. For a type parameter its bounds answer it: with `T extends ImplicitlyCopyable` it is a copy, without a bound a loan, also in an instance with `int32`. Neither the evaluation nor a backend decides it again.
- Values that must be finished cannot be stored. An owner that can be dropped can.
- A map and a set have one owner, like a list. They are moved or lent, never copied, and have no `===`.
- `m.set(k, v)`, `m.replace(k, v)` and `s.add(k)` take a key that they keep, so a text is given as in every other place that stores it. `has`, `get`, `m[k]` and `remove` only read the key.
- `Map` and `Set` are names of the language and need no import. `new Map<K, V>()` and `new Set<K>()` have no arguments and always their type arguments.

## 4. The map of each platform

| | Form |
| --- | --- |
| JavaScript | `Map`, `Set` |
| .NET, Rust | a block of entries and a table, because the map of the platform has no order. It is measured against that one. |
| Mojo | the same. `Dict` keeps the order, also after removals, but does not close the gaps (section 3). |

**A loan for change that may be missing** does not exist. `mut<V | null>` is something else: through it a caller could store `null` in an entry, or a value where there is no entry. What would be needed is a loan inside an arm of a union, with work in types, origins, cleanup and every backend, and `if (m.has(k)) change(m[k]);` does the same with a second search.

## 5. How the frontend does it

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

**Joining.** `a + b` and a template have the same typed form, `Joining`, with their parts in order. Lowering opens a `Joining` inside another one, so `"a" + b + "c"` is one `Join` with three parts. A part is evaluated completely before the next one. A name gives a copy of its value at this moment, as in arithmetic, so a later part can change the variable. `a += b` borrows the place, copies the old text, evaluates the parts of `b`, joins all of them at once and writes. `Join` cannot fail. The target can omit the snapshot only if it proves that every later part is independent of the place. It keeps all checks and waits for all the parts to succeed before it starts to extend the text. An error skips the write and preserves any effects of evaluating the parts.

**Templates.** The parser asks the scanner for one piece of text after the other, and reads the expression in `${…}` with the same parser as everywhere, because only the parser knows where a pattern begins (part 19, section 3). A piece is a `TextLiteral`, and empty pieces are left out. A template without `${` is a `TextLiteral` alone. A line break in a template is one line feed, whatever the file has. The escapes are those of a string, and `` \` `` and `\$`. A template with a function in front of it is refused.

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

**Evaluation.** The compiler does all operations of this part. `evaluate/operations/letters` changes the letters. It has the mapping of Unicode 17.0 itself, in `evaluate/operations/letter-rows`: 383 rows for the letters that become one other letter, 103 for those that become several, and 622 for the two properties that decide which `Σ` is at the end of a word. So the result does not depend on the platform that runs the compiler. `scripts/letters.mjs` writes the rows. It takes them from the platform that runs it and refuses to if that one has another version of Unicode. `evaluate/operations/digits` writes numbers. It finds the shortest digits with whole numbers of any size, so the result does not depend on the host. A position is a text and an offset in units of the platform that runs the compiler. `offset16` and `at16` convert it. It cannot be a constant of a module, because its number would differ between platforms.

**A map** is the kind `Map` with two type arguments, a set the kind `Set` with one. `types/domains/domains` says which argument is the type of what a container has inside, so layouts, releases, loans and threads treat a map as a list of its values. A key never has a release, a loan or a duty. `types/relations/keys` says which types are keys and how a key is passed: a text is lent for reading, a number and a truth value are given.

**An entry** is a value of the kind `Entry`, which has no name in the language and no place in a program: a number that means something only for one map and one backend, or none. `Find`, and `first` and `following` for a loop, give one. `found` tests it. The step `EntryStep` leads from the map to the key or to the value of the entry. An entry is good as long as nothing is added to the map or taken out of it. Lowering uses it at once, or holds the map until then, as it does for the index of a list.

    m.has(k)          entry = Find(m, k); result = Call found(entry)
    m[k]              entry = Find(m, k, fails); then the place m, EntryStep(entry)
    m.get(k)          a copy: Call get(m, k), and the same for the other members
                      a loan: entry = Find(m, k, misses); valid = Call found(entry)
                              Choose valid { a loan of m, EntryStep(entry), as V | null } { a loan of null }

In typing the `get` with a loan is the operation `look`. A call of it is never in core: there it is this `Find`, and an instance uses the constant only for its check. `Find.misses` says that a missing entry becomes `null`. A backend can use the search of its platform that gives the value or nothing. An instance whose values can be `null` is refused by it, as by the other members.

In typing `m[k]` is the same `Element` as `a[i]`: an element with an unknown index, whose bound is the type of the map. So a loan of a value excludes the whole map, and two values can never be shown to be separate. In verify the key and the value of an entry are two parts of the map that do not overlap.

**The loop over a map** is the one `Loop` with an entry instead of an index.

    entry = Call first(map)
    loop {
        valid = Call found(entry); Choose valid { } { Leave(break) }
        key   = Borrow map, EntryStep(entry, key)
        value = Borrow map, EntryStep(entry, value)
        body
    } step { entry = Call following(map, entry) }

`entry.key` and `entry.value` are two locals of the body, each a loan. There is no object for the pair, and what a test shows about `entry.value` is known as for every other name. The name `entry` alone is MAP02, also in an arrow. An arrow takes the loans that it uses.

**`set`** stores the new value and releases the old value. A failure of the release leaves the new value stored and passes the error on. The release cannot observe the order of the two operations because `set` has exclusive access to the map. So `set` has the effects `adds` and `releases`, and `clear` has `releases`. A `clear` releases the values from the last to the first.

**Evaluation.** The compiler does all operations of maps and sets. The evaluator keeps the old cell in place while releasing it and holds the replacement in `Installing` until the release ends, even on failure. This storage choice cannot be observed under the exclusive access of `set`. The result of a constant cannot be a map or a set: no backend has a form for one, so it is CONST03.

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
| `builtCompare` | T, T | `int32`: less than 0, 0 or more than 0 |
| `builtContains`, `builtStartsWith`, `builtEndsWith` | T, T | `boolean` |
| `builtTrim`, `builtUpper`, `builtLower` | T | T |
| `builtSplit` | T, T | `string[]`. Fails with `faultSeparator` if the second one is empty. |
| `builtReplaceAll` | T, T, T | T: the first one with the third in the place of every second. Fails with `faultSeparator` if the second one is empty. |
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

- `find` with a start, `slice` and `offset16` fail with `faultForeign` if a position belongs to an unequal text, and `slice` then with `faultOrder` if the end is before the start. A `Compare` of positions fails with `faultForeign`. The texts of the errors are in `types/domains/operators`.
- `Join { result, parts }` takes its parts by copy, in order. A part is a text, a number or a truth value. It cannot fail.

## 7. What a backend does for maps and sets

Every operation is a `Call` with a `BuiltInTarget`, except `Find`, the steps and the loop, which section 5 describes. The type of the target is that of the map or the set. `count`, `clear` and `reserve` are the constants of lists, and the type says which one is meant. The first input is a loan of it, for change if the table says so. A key `K` is a loan if it is a text, and a value if it is a number or a truth value. `E` is an entry.

| Constants | Inputs | Result |
| --- | --- | --- |
| `builtMap`, `builtSet` | none | a new empty map or set |
| `builtCount` | map or set | `uint32` |
| `builtGet` | map, K | a copy of the value, or `null` |
| `builtPut` | map for change, key owned, value owned | nothing. Store the new value and release the old one. A failure of the release leaves the new value stored. The order of the two cannot be observed. |
| `builtReplace` | the same | the old value, or `null` |
| `builtTake` | map for change, K | the value, or `null` |
| `builtInclude` | set for change, key owned | `boolean`: the key is new |
| `builtExclude` | set for change, K | `boolean`: the key was there |
| `builtClear` | map or set for change | nothing. The values are released from the last to the first. The memory is kept. |
| `builtReserve` | map or set for change, `uint32` | nothing |
| `builtFound` | E | `boolean` |
| `builtFirst`, `builtFollowing` | map; map, E | E. Only for a loop. `following` goes over the gaps of removed entries. |

- None of them fails by itself. `builtPut` and `builtClear` have an error edge `released` if the release of a value can fail. Everything is complete then: the new value is stored, or the map is empty.
- `Find` with `fails` fails with `faultKey`.
- `EntryStep(entry, key)` is a place in the map. With `key` it can only be read. Without it a `Write` and a loan for change are possible, and `replace` through such a loan. A `Move` of the value or of a part of it is MOVE01, because it would leave a hole in the map. None of them changes which entries there are.
- `for…of` is a `Loop` with an entry slot of the role `loop`. The map does not change in it, so a backend can use an iterator of its platform for the two calls.
- The order is that of the first insertion. `builtPut` and `builtReplace` for a key that is there keep its place.
- For a `Set`, `EntryStep` has always `key`.

## 8. Proof

1. The same programs with `é`, `😀` and combined characters on every platform give the same output, also for `upper`, `lower`, numbers as text and the order of a map. For `upper` and `lower` there is one digest of what every character becomes, alone and beside a `Σ`. The evaluation and each runtime must have it, on the oldest and on the newest version of the platform.
2. A refused case for each operation with two texts.
3. A program written by hand for the platform for each of: searching a text, a parser with positions, joining 100,000 parts, counting words with a map, a map with many removals. Ours has to come close, and the numbers are recorded. What is allowed is in the workspace policy.
