# 2. Values

How each type of the language looks in JavaScript. The rules are in parts [15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md), [17](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/17-arrays.md), [18](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/18-text-and-maps.md) and [20](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/20-records-and-patterns.md) of the specification.

`layout` decides, once for the whole program, how values and loans are represented. `emit` translates one body after the other and asks `layout`. It decides nothing about ownership: every release comes from the verified facts.

Numbers with an id such as J1 are in the [measurements](../measurements.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/layout | `Layout`, which holds the answers of the files above | |
| layout/model/shape | the JavaScript form of a closed type, and whether two forms can be told apart by `typeof` | |
| layout/model/union | which unions carry a tag, the tag of each arm | tests as code |
| layout/fixed | types whose objects never change after they are complete | |
| layout/model/memory | how many bytes a value takes in shared memory, and which types fit there | code |
| layout/counts | the way of each `Shared`, `Weak`, `Atomic`, `Mutex` and guard: simple, local or across | what may go to another thread, and which types code outside can have, which the frontend decides |
| emit/frame/closed | the program, and the answers about its closed types | |
| emit/operations/build | objects, arrays, and which file builds the other values | |
| emit/slots/literal | which operations build an object as one literal | writing it |
| emit/values/array | an array or a list from its elements, an array with the zero value of its type | |
| emit/operations/list | the operations of a list ([section 6](#6-lists-and-slices)) | how a list is released |
| emit/values/slice | a slice of the whole and of a part ([section 6](#6-lists-and-slices)) | the place of an element: `emit/values/place` |
| emit/values/text | the operations of a text and of a position, and `Join` ([section 7](#7-text-and-positions)) | |
| emit/operations/map | the operations of a map and a set ([section 8](#8-maps-and-sets)) | |
| emit/values/union | the test whether an arm is active, and `Widen` | |
| emit/values/shared | the calls that make, copy, upgrade and give away an owner | how they are counted |
| emit/values/lock | the operations of an `Atomic`, a `Mutex` and a guard, including the typed array of a shared atomic | which values can go to another thread |
| emit/adapters/memory | the functions that load and store a type in shared memory | the lock, which is in the runtime |
| emit/values/constant | constants as expressions, and constants of a module | |
| runtime/array.mjs | `change` for a constant, `cutList`, `appendAll`, `resizeList`, `gaps`, `leaveOut` | |
| runtime/bytes.mjs | a list of `uint8`: make, add, take away, change the size, copy from and to a library | |
| runtime/slice.mjs | the check of the two ends of a part, and `join` of a slice | |
| runtime/text.mjs | what JavaScript does not have: order by characters, counts, `trim` by the rules of Unicode, numbers of `float16`, `bfloat16` and `float32`, reading numbers, UTF-8 | |
| runtime/position.mjs | `Position` | |
| runtime/map.mjs | entries, the cursor of a loop, and the operations of section 8 | |
| runtime/shared.mjs, shared-worker.mjs, atomic.mjs, mutex.mjs, mutex-worker.mjs | section 9 | |

## 2. The form of each type

| Tsonic | JavaScript | By hand |
| --- | --- | --- |
| integers up to 32 bits, floats, an index | number | the same |
| `int64`, `uint64` | bigint | the same |
| boolean, text | the same | the same |
| absence | `null` | `null` or `undefined` |
| class | an object literal with the written field names, always all fields and in the same order | a class with a constructor |
| record type | the same, with the fields in the order of the type. Both are an `ObjectShape` in layout/model/shape. | an object literal |
| handle of a library | the object of the library itself ([part 6](06-libraries.md#7-links-and-calls)) | the same |
| array of `uint8` | `Uint8Array` | the same |
| array of `float16` | `Float16Array` | the same |
| other array | array | array, or a typed array for many numbers |
| list of `uint8` | an object `{ data, count }` of the runtime | the same, or an array |
| other list | array | the same |
| slice | an object `{ data, start, count }` ([section 6](#slices)) | the array with a start and an end |
| map, set | a `Map` from the key to `{ key, value }`, a `Set` ([section 8](#8-maps-and-sets)) | a `Map` from the key to the value, a `Set` |
| pattern, match | a `RegExp`, the array that `exec` gives ([part 4](04-functions.md#13-regular-expressions)) | the same |
| position in a text | an object `{ text, at }` of the runtime, which never changes | an index |
| function | function. If the closure owns something that has to be released, it has a property `release`. | function |
| interface | an object with the field `value`, made by a constructor. There is one constructor for each class and interface. Its prototype is the **table**, with a function for each member and `release`, which is a function or `null`. | the object itself, with its methods |
| `Shared`, `Weak`, `Atomic`, `Mutex`, guard, task | the objects of [section 9](#9-shared-weak-atomic-and-mutex) and of the runtime files | the object itself; `Atomics` on shared memory; a `Promise` |
| sequence | a generator object | the same |
| async sequence | an async generator, or the async iterable of a native file ([part 5](05-tasks-and-threads.md#8-async-sequences)) | an async generator |
| `Unknown` | the value itself ([part 6](06-libraries.md#10-unknown)) | the same |

`void 0` is never a value of the language. It marks storage that is empty.

**Types that nothing uses.** The type table of a program also has types of definitions that no function reaches: open types, and classes without a layout. Tables with one row for each type are filled once, in the order of the types, and skip them. They are never an error, and they add nothing to the output. Only the numbers of the tags can change with them.

## 3. Classes and records

An object is an object literal with all fields, always in the same order, so the engine gives all objects of a type one shape. A `@reference` class has the same form: JavaScript passes every object by reference. Every `Begin` builds a class or a record. Layout checks that the type has an object shape and gives the same field list to the literal check and to the writer, including the empty list.

**One literal.** The construction of an object ends with its `Complete`, or for the object of a constructor with a `Leave` that returns. `Begin`, the writes to its fields and the end become one object literal if
- the object has a field, and every field is written once, in declaration order for classes, in any order for records;
- these operations are all in one block in the sense of the next section, also if they are in different scopes, and no `try` ends between a write and the end;
- nothing else mentions the object before the end: no operation reads it, and no release that does something needs one of its fields;
- the end is not a `Leave` in a `Protect` with a finalizer, which could still write a field.

A record always uses layout order for its keys. When writes differ from layout order, give unstable expressions names in evaluation order before placing each value in its field. Literals and stable names need no extra binding.

If two objects are built at the same time and their operations are mixed, only one becomes a literal, because the open expressions are a stack. `emit/slots/literal` finds these operations. Then `Begin` writes nothing. A `Write` adds its value to the open expressions, for a loan with a passed key also the key. So the values are computed in the order of the operations, and a statement in between gives them names. The end takes as many open expressions as the class has fields and keys, and gives the literal to the slot. For `emit/slots/homes`, the end is the operation that writes the slot.

Otherwise the object starts with all fields as `void 0`, and gets them one by one. Both have the same shape for the engine. A field for a key follows the field of its base. In a constructor that writes a later field first, the empty object already has both the base and the key of a loan that needs them.

## 4. Absence and unions

**Unions.** The arms are told apart by `null` and `typeof` if every arm has a different form. Otherwise the union is `{ tag, value }`, and absence stays `null`. The tag is a small number that belongs to the arm type in the whole program, so a value that goes from one tagged union into another keeps its object. `Widen` gives a value the form of another type. It can start from one arm, from a union with fewer arms, from a union with more arms of which some are excluded by a test, and from a loan for reading, which is the value. If only the result has a tag, the arm is found first and its tag is added; an arm that the result does not have cannot be there and is not tested. If only the source has a tag, the result is `value.value`. If both have absence, it is `value !== null ? value.value : null`. If both have a tag, or neither, nothing is written. Taking an arm out of a tagged union reads `value`. Absence is `null` in both forms. In an instance of a generic function an arm can be a union itself: for `T | B` with `T = A | C` the arm has a tag as well and is the object of the whole union, and with `T = A | null` it is `value !== null ? value.value : null`. No loan for change can start at an arm that is a type parameter.

**Test of an arm.** The arms of a generic union can have become one type. Then the place has no arm to test, and the answer is written as `true` or `false`: whether the operation names that type. A test can also name no arm at all, because none of the wanted types is left in the instance. Then the answer is `false`, for a union as well. A value that was computed only for a test with a known answer is still computed. Otherwise the place is a union. In a tagged union it is `value.tag === 3`, with `value !== null` before it if the union has absence. In an untagged union it is a comparison with `null` or a `typeof`. If absence is the only other arm, `value !== null` is enough. `Widen` of an untagged union into a tagged one tests its arms and adds the tag of the active one.

**A field that several members have** is in [part 4](04-functions.md#10-taking-values-apart).

## 5. Fixed arrays

| Element | `T[N]` | `T[]` |
| --- | --- | --- |
| `uint8` | `Uint8Array` | an object `{ data, count }` with a `Uint8Array` that grows by doubling |
| `float16` | `Float16Array` | an array |
| every other type | an array | an array |

A `Slice<float16>` can refer to either form without copying. A list taken from a fixed array by destructuring uses `Array.from` on the view, so it can grow. JavaScript has no `BFloat16Array`. Both forms of `bfloat16` use ordinary arrays of already rounded numbers.

For the other elements each `Slice<T>` sees one form of storage. A function that got both kinds took 1.0 ms where one kind took 0.5 to 0.6 ms (J2).

Measured with Node 26.13.1, each case in a process of its own and the middle one of three runs (J1). Some of these arrays may not have been made at all, because Node saw that nobody keeps them. What has to be measured again is in the [measurements](../measurements.md#3-not-measured).

| Case | Array | Typed array |
| --- | ---: | ---: |
| 200,000 times `int32[2]`, made and read | 0.1 ms | 10.4 ms |
| `int32[4096]`, 60 times made, filled and read | 0.5 ms | 0.7 ms |
| `float64[4096]`, the same | 0.8 ms | 1.3 ms |
| 1,000,000 `int32`, made, filled and read | 1.9 ms | 3.1 ms |
| 1,000,000 times `add` of a `uint8` | 3.7 ms | 2.6 ms |
| 100,000 times `int64[2]`, made and read | 0.3 ms | 9.7 ms |
| `int64[4096]`, made, filled and read | 0.11 ms | 0.03 ms |

- `uint8` is a `Uint8Array` because of memory, one byte for each element, and because the functions of Node take and give this form. A small one is slow to make, as the first row shows for `int32`.
- `int64` in large arrays is the one case where the array is clearly slower. Open: whether that matters in a program.
- The form is the same everywhere, also for an external function, for the value of a `Mutex` and for a constant.
- `new int32[4096]()` is `new Array(4096).fill(0)`, so the array has no holes. For `int64` and `uint64` the value is `0n`, for `float64` it is `0`. For `new int32[2][3]()` each row is an array of its own, never the same one twice: `new Array(3).fill(null).map(() => new Array(2).fill(0))`.
- In shared storage, `float16` uses `DataView.getFloat16` and `setFloat16`. A `bfloat16` is a `Uint16` word with the high 16 bits of the exact `float32` representation. Numeric access in an `Unknown` gives the original number only if rounding to the requested format gives back that number, including the sign of zero.
- An `Atomic` and a `Mutex` in shared memory keep their typed arrays and their layout. The form of a value that is loaded from it does not change them.

Use the closed extent in the program as the numeric length of the array. No helper call or expression for the size remains at run time. Check the generated source for this property. The shared cases cover evaluation, fitting and diagnostics. For an extent from a class constant, read the number on the specialized field or signature. No table of constants indexed by class arguments is needed in the output.

**Arrays and lists.** From elements: `[a, b]`, for `uint8` `new Uint8Array([a, b])`. With the zero value: `new Uint8Array(4)`, `new Array(4).fill(0)`, and `0n`, `false` or `null` for 64 bits, a boolean or a type with absence. An array of arrays gets a new array for each element: `new Array(3).fill(null).map(() => new Array(2).fill(0))`. No other type has a zero value. A list is changed by its operations and not only through a place, so `layout/fixed` counts a call of an operation that takes the list for change like a `Write`.

## 6. Lists and slices

- `pop` and `remove` give the element to the caller, who owns it from then on. `clear`, a `resize` to fewer elements and the end of the list release what they contain. The order is that of the common specification. If growing fails, the list is as before.

| Operation | List in an array | List of `uint8` |
| --- | --- | --- |
| element | `x[i]` | `x.data[i]` |
| `[a, b]` | `[a, b]` | `makeBytes(new Uint8Array([a, b]))` |
| `count` | `x.length` | `x.count` |
| `add(v)` | `x.push(v)` | `addByte(x, v)` |
| `pop()` | `x.pop() ?? null`, for an `Unknown` `foundUnknown(x.pop(), tag)` | `popByte(x)` |
| `remove(i)` | a test that calls `bounds`, then `x.splice(i, 1)[0]` | the same test, then `removeByte(x, i)` |
| `exchange(i, j)` | Check both indices before the first write, then exchange the elements with a temporary. Use this form for whole arrays and lists where the storage is a name and both indices are names or literals. Other inputs use `exchange(x, 0, x.length, i, j, …)` | `exchange(x.data, 0, x.count, i, j, …)` |
| `insert(i, v)` | a test that calls `bounds` if `i` is greater than the count, then `x.splice(i, 0, v)`. If the test fails, `v` is released. | the same test, then `insertByte(x, i, v)` |
| a part `...part` of a literal, `append` in the core | `appendAll(x, part.data, part.start, part.count, copy)`: one `push` for each element, with its copy. For a list or an array that is given away, its own elements, from 0 up to its count, and `copy` is `null`. How many places are needed after that is not used. | `appendBytes(x, part.data, part.start, part.count)`, with `set` |
| `clear()` | `x.length = 0`, or the release of the list if the elements need one | `clearBytes(x)` |
| `reserve(n)` | nothing, because JavaScript has no such operation. `n` is still computed. | `reserveBytes(x, n)` |
| `resize(n, v)` | `resizeList(x, n, v, copy, release)` | `resizeBytes(x, n, v)` |

- `x.pop()` gives `undefined` only for an empty list, because an element is never `undefined`. An element that can be `null` has no `pop` in the language.
- `copy` and `release` are the functions of the element type, or `null` if a copy is the value or nothing has to be released. When growing a list without a copy function, set its length once and fill the new range with one native `fill`. For the first growth of an empty list the whole new array is filled, so omit the start index. For a type with a copy function, call it once for each new element. A failing copy leaves only completed copies in the list.
- **Release.** An array or a list is released from its last element to the first. At the unconditional end of a small local fixed array, [part 3](03-loans-and-releases.md#7-releases) allows a direct release by index. In the general helper each element is taken out first: `while (value.length !== 0) release(value.pop());`. If the release of an element can throw, `cutList(value, 0, release)` of the runtime does the same, goes on after an error and throws the last one at the end. So an array that is released is empty afterwards, and nobody can release an element twice. `resizeList` ends with the same function.
- `clear` and `resize` can end with such an error. The operation then has an edge `released`, as a `Write` has for the value before it.

### Slices

A `Slice<T>` is one object `{ data, start, count }` in every place: as an input, a result, in a field, in a capture. It is made where a part or a whole array is lent, and it never changes.

| Tsonic | Output |
| --- | --- |
| an array or a list where a slice is wanted | `{ data: row, start: 0, count: row.length }` |
| the same for a list of `uint8` | `{ data: list.data, start: 0, count: list.count }` |
| `row.slice(p)` | `checkPart(row.length, 0, p, …);`, then `{ data: row, start: p, count: row.length - p }` |
| `row.slice(p, q)` | `checkPart(row.length, p, q, …);`, then `{ data: row, start: p, count: q - p }` |
| a slice where a slice is wanted | the same object |
| `part.slice(p, q)` | the same with `part.data`, `part.start + p` and `part.count` |
| `const [low, high] = row.split(p)` | `checkPart(row.length, 0, p, …);`, then `low = { data: row, start: 0, count: p }` and `high = { data: row, start: p, count: row.length - p }` |
| `part.split(p)` | the same with `part.data`, `part.start` and `part.count` |
| `part.exchange(i, j)` | `exchange(part.data, part.start, part.count, i, j, …)`. It checks `i` and then `j`, and calls `bounds`. |
| `part.count` | `part.count` |
| `part[i]` | `part.data[part.start + i]`, after the check of `i` against `part.count` |
| `parts.join(b)` | `joinPart(parts, b)` |
| `string.fromBytes(part)` | `decodeText(part)` |

- An earlier version of this design gave a slice to a function as three inputs. 200,000 calls with a part of 16 elements took 1.4 ms with three inputs and 1.6 ms with an object (J3); a copy of the part took 4.3 ms and `subarray` 5.4 ms. The difference does not pay for a second form, which every function value, table of an interface, closure and result would have to know.

- `checkPart` looks at the end first and fails with `Bounds`, then at the order and fails with `Order`, as the interpreter does. With `p` alone, `p` is checked as an end.
- **A loan of a slice is the object itself**, also a loan for change. It never has an address: no operation replaces what such a loan refers to, because a slice cannot be stored by itself. A `TargetStep` to a slice does nothing.
- **An element of a slice** has the address `part.data` and `part.start + i`. So a loan for change of an element works as for an array.
- An expression of an element uses the slice twice. So a temporary that is the beginning of such a place gets a variable.
- The storage cannot change while the slice lives, so `data` of a list of `uint8` can be in it.
- An array whose elements can be changed through a slice counts as changed for `layout/fixed`, because the part for change is made from it.

## 7. Text and positions

- `string` is the text of JavaScript. A text from outside that contains half of a surrogate pair is refused where it comes in.
- `upper` and `lower` use Unicode 17.0 ([part 18](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/18-text-and-maps.md) of the specification, section 1). In `src/emit/values/text.ts`, `sameMethod` selects `toUpperCase` or `toLowerCase` directly. This removes `src/runtime/letters.mjs` and both entries in `src/runtime/catalog.ts`. Node 26.13.1 provides these mappings, including the final sigma. `test/runtime/text/letters.test.mjs` checks the platform version and the emitted operations on all Unicode characters against the same digest as the compiler.
- `Position` is an object `{ text, at }` with a number in UTF-16. It never changes. A walk through a text with one object for each step took 0.3 ms, with plain numbers 0.2 ms (J5).
- An operation with a position of another text fails. The check compares the two texts with `!==`, which is quick for the same object. A comparison of two positions checks this too and then compares the numbers. It can be left out where the program says that the position belongs to the text; the frontend does not say it yet.
- Open: a local position whose text is known could be the number alone. That is done only if a whole program shows a difference.
- `join` on a list and `+=` in a loop took the same time for 200,000 parts (J6), so `+=` needs no other form.
- **Joining.** Core joins all parts at once (`Join`). The output is `a + b + c`. If neither of the first two parts is a text, it begins with `""`, because `+` would add two numbers. A truth value, a whole number and a text are written as they are. The four floating types use `showDouble(x)`, `showSingle(x)`, `showHalf(x)` or `showBFloat(x)` for the digits of that precision.

Both profiles run on Node. For `byteCount`, count UTF-8 bytes in a loop for fewer than 16 UTF-16 units.
For longer strings use `Buffer.byteLength` from `node:buffer`, which needs no intermediate byte array.
On Node 26.13.1 the loop took 22 ns against 36 ns for five ASCII units and 49 ns against 40 ns for
fifteen. At sixteen Latin-1 units the times were 56 and 38 ns. Count a supplementary character as four bytes
on either side of the threshold.

| Operation | Output |
| --- | --- |
| `isEmpty`, `contains`, `startsWith`, `endsWith` | `x === ""`, `x.includes(y)`, `x.startsWith(y)`, `x.endsWith(y)` |
| `byteCount`, `characterCount`, `compare`, `trim` | `countBytes(x)`, `countCharacters(x)`, `compareText(x, y)`, `trimText(x)` |
| `upper`, `lower` | `x.toUpperCase()`, `x.toLowerCase()` |
| `split(y)` | `x.split(y)` if `y` is a constant that is not empty, else `splitText(x, y, …)` |
| `replaceAll(y, z)` | `x.replaceAll(y, z)` if `y` is a constant that is not empty and `z` a constant without `$`, else `replaceText(x, y, z, …)`. It fails for an empty `y` as `split` does, and gives `z` as the result of a function, because `$` has a meaning in a text there. |
| `join` of a list | `x.join(y)` |
| `toBytes`, `fromBytes` | `encodeText(x)`, `decodeText(part)` |
| `start`, `end`, `find`, `findLast` | `startOf(x)`, `endOf(x)`, `findText(x, y, 0)`, `findLast(x, y)` |
| `find` from `p` | `findText(x, y, placeIn(x, p, …))` |
| `slice(p)`, `slice(p, q)` | `x.slice(placeIn(x, p, …))`, `sliceText(x, placeIn(x, p, …), placeIn(x, q, …), …)` |
| `offset16`, `at16` | `placeIn(x, p, …)`, `placeAt(x, n)` |
| `after`, `next`, `previous`, `code` of a position | `afterText(p, y)`, `nextPlace(p)`, `previousPlace(p)`, `codeAt(p)` |
| `parse` | `readInteger(x, low, high)`, `readWide(x, low, high)`, `readDouble(x)`, `readSingle(x)` by the type |
| `fromCode` | `textOfCode(n)` |
| in a loop over characters | `x.length`, `x.codePointAt(i)`, `code > 0xffff ? 2 : 1` |

`…` stands for `operation, site, start, end`. The texts of a `slice` are both checked before the order of the positions.
- Numbers as text: `String(x)` for whole numbers and `float64`, with a test before it for `-0`, which JavaScript writes as `0`. The same test comes before the three narrower formats. Each needs the shortest digits that read back to the same value. For `float16` and `bfloat16` the reader tests consecutive 16-bit patterns. At an exact midpoint in binary64 the original decimal digits decide which neighbor to use. `toExponential` finds them. In the middle between two texts it takes the larger one, and the rule of the language is the even one, so the runtime decides this case itself. Constants from the compiler have the same text.
- Measured for the runtime file, 200,000 texts (J7): `String(x)` 100 ns for each, the text of a `float32` 230 ns, reading a `float32` 125 ns and `Number(text)` 45 ns. The order by characters takes 27 ns for a text of 10 characters, and `<` 12 ns.

## 8. Maps and sets

| | Form |
| --- | --- |
| `Map<K, V>` | a `Map` from the key to an entry `{ key, value }` |
| `Set<K>` | a `Set` |

- **Reason for the entry:** the value has a place. A loan for change of a whole value is the entry with the key `"value"`, like every other loan with an address. `entry.key` and `entry.value` of a loop are read from it, and no pair is made. A change of a value looks the key up once.
- Counting 200,000 words took 3.9 ms with an object for each entry and 4.4 ms with `get` and `set` (J8). The object needs more memory. That has to be measured with a large map.
- JavaScript keeps the order of adding, and a removed entry leaves no gap for the program. A loop over 2,000 entries that were left of 200,000 took 0.01 ms (J8).
- Keys are numbers, truth values and texts, and `===` is their equality in JavaScript too, also for a `bigint`. Fractions are no keys.

| Operation | Output |
| --- | --- |
| `new Map()`, `new Set()` | the same |
| `m.count` | `m.size` |
| `m.has(k)` | `m.has(k)`. The `Find` gives the truth value, and the question whether it found something is this value. |
| `m.get(k)` as a loan | `m.get(k)`: the entry, or `undefined`. The question whether it found something is this value, and it is only asked in a condition. Then `.value`, or `null`. |
| `m[k]` | `entry(m, k, …)`, which fails if there is none, and then `.value`. The entry is what the slot of the `Find` holds. |
| `m.get(k)` | `get(m, k) ?? null`, then a copy if the type of the result needs one |
| `m.set(k, v)` | `put(m, k, v, release)`. `release` is `null` if a value needs none. |
| `m.replace(k, v)`, `m.remove(k)` | `replace(m, k, v) ?? null`, `take(m, k) ?? null` |
| `s.add(k)`, `s.remove(k)` | `include(s, k)`, `s.delete(k)` |
| `m.clear()` | `m.clear()`, or `clearMap(m, release)` if the values have something to release. A map releases itself in the same way. |
| `m.reserve(n)` | nothing |

- Whether a key is there is asked of the entry, never of the value, which can be empty itself. `get`, `replace` and `take` give `undefined` if there is no entry, and no value is that. For values of the type `Unknown` the result is `foundUnknown(get(m, k), tag)`, because `Unknown | null` has two empty states.
- **`put`** stores the new value and then releases the old one. The release cannot observe the order because `set` has exclusive access to the map. A failure of the release leaves the new value stored. Replacing keeps the entry and its place.
- **`clearMap`** takes the values out, empties the map, and releases from the last to the first. It goes on after an error and throws the last one, as `cutList` does.

The loop over a map or a set is in [part 4](04-functions.md#9-loops-over-values).

## 9. Shared, Weak, Atomic and Mutex

**Who can reach the value.** Without `worker` the program has one thread. With `worker` only a value that code outside of the program gets or gives can come to another one, and `SharedOwners` of the frontend says for which types that is possible ([part 24 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md), section 7). `layout/counts` selects one of three ways for the owners of a `Shared` or a `Weak`, for an `Atomic` and for a `Mutex`, by the type inside:

| Way | When | Shared | Atomic | Mutex |
| --- | --- | --- | --- | --- |
| simple | no other thread, or no code outside has a value of this type | a number: `share(value)` | a field: `{ value }` | an object: `createMutex(value)` |
| across | the value can be in another thread | a count in shared memory: `shareAcross(value)` | shared memory: `createAtomic(Int32Array, value)` | shared memory: `createMutexAcross(size, store, value)` |
| local | code outside has such a value, but it has to stay in its thread | as simple, and the handle cannot be posted: `keepLocal(share(value))` | does not occur | the same: `keepLocal(createMutex(value))` |

For an atomic in shared memory, use the integer typed array with the width and sign of the payload. At 64 bits these are `BigInt64Array` and `BigUint64Array`. A boolean uses `Uint8Array` and reads back as a truth value. The frontend admits no other payload. If a checked atomic violates that invariant, stop before choosing a representation. A fallback could silently change the stored value.

What has to stay in its thread:

- for a `Shared`: functions, interface values, tasks, sequences, guards, errors, objects of a `@reference` class, objects with a loan in a field, a `Mutex` that is local, and everything that contains one of them;
- for a `Mutex`: an object of a `@reference` class, which would come out as another object, and every value without a fixed size in shared memory. A fixed size have numbers, truth values, `null`, and the classes, unions and arrays of a fixed length that are made of these, up to 2^32 - 8 bytes and 128 types inside each other.

Nothing is refused. Whether code outside posts a value is not known here, and a function that a library keeps can own a `Mutex` with a list without any thread. If such a handle is posted, Node throws a `DataCloneError` at that place.

| Operation | simple and local | across |
| --- | --- | --- |
| `weaken`, `upgrade` | the same object, `upgrade(handle)` | the same object, `upgradeAcross(handle)` |
| `load`, `store` | `cell.value`, `cell.value = value` | `Atomics.load(cell, 0)`, with `!== 0` for a boolean; `Atomics.store(cell, 0, value)` |
| `lock` | `lock(mutex, "Lock", site, start, end)` | `lockAcross(mutex, load, "Lock", site, start, end)` |
| the end of a guard | `unlock(guard)` | `unlockAcross(guard, store)` |
| the release of a `Mutex` whose value has something to release | the release of `mutex.value` | the release of `load(mutex.data, 0)` |

**A `Mutex` in one thread** is `{ value, held }`. The guard is this object itself, so `guard.value` is the place of the value, and a list in it is changed where it is. `lock` sets `held`, and `unlock` takes it away on each way out of the block. Nobody ever waits: a guard does not live across a suspension, so whoever finds `held` set is inside the block of the holder, and gets the fault `LockReentry`.

**A `Mutex` in shared memory** has a word with the thread that holds it, and behind it the value. Taking the lock moves the value out to the guard `{ mutex, value }`, and the end of the guard stores it again. The value is stored without gaps, little endian: numbers in their width, a boolean in 1 byte, an index in 4, the fields of a class and the elements of an array one after the other. A union has the position of its arm in 1 byte (2 for more than 256 arms, 4 for more than 65536), then the arm; its size is that of the largest arm. For each type with parts there are two functions, `load(view, offset)` and `store(view, offset, value)`.

## 10. Copies

Three cases, by the closed type:
1. Numbers, text and other values without parts that change: the value itself.
2. A class whose objects never change: the same object. `layout/fixed` finds these types by looking at every operation of the program: no `Write` and no `Borrow` for change goes through a field or an element of the type once an object is complete, no `Compare` asks for the identity of two of them, and code outside the program cannot change one. A write through a loan or a capture counts, because it begins with a `Borrow` of the place. The parts must be such values as well. An object of a temporary is complete at its `Complete`. The object of a constructor, `body.result`, is under construction in the whole body, because a finalizer can still write a field after a `return`. If the constructor hands out the object as a whole, by a copy or a loan, a write of a field in this body counts as a change.
   Outside code sees a type that is part of the signature of an external function or of an export, also inside another type there. If an interface is part of it, so are the classes behind the interface and the types of its members. It may change only what the declared types let it change. So a type that it sees is changeable if it is a class with a field that is not `readonly` (`Field.frozen`), an array or a list, whose elements can always be assigned, or a resource. A type that contains a changeable one by value is changeable too, also through a `readonly` field, a union or a type argument, because somebody else can have the inner object. A class with only `readonly` fields down to the last one is shared with outside code. This holds in both directions: for an argument or a result that outside code keeps, and for an object that it has made and that the program keeps. That two values are the same object can be observed only outside.
3. Everything else: a function for the type that builds a new object, or `.slice()` for an array of values of case 1 or 2. For `Shared` the function counts one more owner.

A copy that a call gets for a reading input is not made if it is spare (`Facts.spare`): nothing changes the place before the call is over, so the call gets the object itself in case 3 as well.

`emit/adapters/helper` decides the case. The function for a type is `copy` of its fields in a new object literal, or a test of the arms that need one. The elements of an array that need a function are copied with `.map(copy)`. A list has no copy. A field that holds a loan for reading keeps it. A `Weak` is the same object, because nobody counts it.

A union can have an arm without a copy, for example a class with a list, and the program can still copy it where a test has excluded this arm. The core operation has the type of the whole union. So the function for the union has a test for such an arm that calls `uncopied`, which throws: it never gives the object itself back. Whether a type has a copy is `copies` of `Program`, by the rule of the check. `layout/fixed` only says how the copy is made: an object that never changes can stay the same. A loan for reading in a field stays the same loan in the copy. The other functions for types have no such arms: every type can be released, and `memory` has only types that a worker can use.

## 11. Constants

**Constants.** A `StaticConstant` belongs to a template and never reaches this compiler. If one is there, the program is broken and the compiler stops with an error. A function is used by its binding. A number, a text and a union without a tag that holds one of these are written in place. An object, an array or a union with a tag is one constant of the module in cases 1 and 2, with the wanted name `constant`; objects inside it are written inside its literal. In case 3 every use builds a new object. A constant of the source is always one constant of its own module, and its value is written in its declaration. A filled array is written as in `ArrayFill`; if some elements differ, `change` of the runtime sets them, as in `change(new Uint8Array(1000), [5, 9], [1, 2])`.

## 12. Sizes

- A list, an array and a text have the limits of the engine. The output does not check them. A list that cannot grow ends with an error of JavaScript.
- An index is a `uint32`, and `number` has every one of them exactly.
- Constants, types and blocks can be nested only to a certain depth ([high-level design, section 5](../HLD.md#5-limits-and-refusals)).

## 13. Tests

Named cases: `-0` in all four floating formats, in a template and as a constant; an element used after `pop` is released once, after that use; a list of 3 bytes with room for 8; a part of a part; a map entry that is missing and one with an empty `Unknown`; a `Buffer` that shows a part of a larger one; an external function that expects a typed array.

1. Every operation in the comparison with the interpreter of the frontend, with random programs.
2. Loans of elements, parts, halves and entries, in the test of the loans (every loan is an address there).
3. The programs of part 18 of the specification, section 8.
4. Each table above again as a cost test, and a program written by hand beside it.
5. **Unions.** `test/layout/model/unions.test.mjs`: from every union of two classes, a text, a number and absence into every other one that has an arm of it, as an argument, a local, a field, an element, a capture, the result of a branch and the result of a function, and each of them as the type of a parameter `T` in `T | B`.
6. **Sharing.** `test/runtime/sharing/sharing.test.mjs`: values that outside code sees, stored twice: with `readonly` fields only, with another field, with a changeable value in a `readonly` field, of a generic class in both forms, and returned by an external function that keeps them. `test/layout/layout.test.mjs` has the rule for each form of a type.
