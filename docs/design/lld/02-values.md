# 2. Values

Read P0 slots, places and closed layouts through P24 `TypeContents`. JS chooses representation. Read ownership, finish, visibility and end effects even for native scalar storage.

Numbers with an id such as J1 are in the [measurements](https://github.com/tsoniclang/tsonic-js/blob/515e95c57f460c190062237d6a630383fcd73876/docs/design/measurements.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/layout | `Layout`, which holds the answers of the files above | |
| layout/maps | scalar map layout for all selected uses of a closed type under [§11](../lowering.md#11-private-maps) | entry and traversal proofs |
| layout/classes | closed native constructor and method bindings, compatible interface slots ([lowering §§1–4](../lowering.md#1-private-classes)) | selection of instances and deliveries |
| layout/model/shape | the JavaScript form of a closed type, and whether two forms can be told apart by `typeof` | |
| layout/model/union | which unions carry a tag, the tag of each arm | tests as code |
| layout/model/memory | how many bytes a value takes in shared memory, and which types fit there | code |
| layout/counts | local and shared-memory representations | thread rights |
| emit/frame/closed | the program, and the answers about its closed types | |
| emit/operations/build | objects, arrays, and which file builds the other values | |
| emit/operations/growth | index P0 prefix links per body, consume the prepared suffix at Replace and place [single ordinary spreads](../lowering.md#32-plain-spread) | permission to reuse |
| emit/slots/literal | initial fields of an incomplete object | order of first stores |
| emit/values/array | an array or a list from its elements, an array with the zero value of its type | |
| emit/slots/arrays | exact private construction by [§§13–15](../lowering.md#1315-exact-construction) | storage groups and shared placement |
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
| runtime/map.mjs | lookup, updates and reverse ends | traversal |
| runtime/shared.mjs, shared-worker.mjs, atomic.mjs, mutex.mjs, mutex-worker.mjs | section 9 | |

## 2. The form of each type

| Tsonic | JavaScript | By hand |
| --- | --- | --- |
| integers up to 32 bits, floats, an index | number | the same |
| `int64`, `uint64`, `int128`, `uint128` | bigint | the same |
| boolean, text | the same | the same |
| char | number containing a Unicode scalar, four bytes in plain memory ([part 7 §8.6](07-command.md#86-shared-language-inputs-and-character-values)) | number |
| absence | `null` | `null` or `undefined` |
| class | private class or plain data, with the written fields in layout order | a class with a constructor |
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
| interface | direct receiver under [lowering §4](../lowering.md#4-interface-delivery), otherwise a constructor per delivery, own `value`, prototype `$mN` by slot, `release` or `step` for cleanup | dispatch table of part 4 |
| `Shared`, `Weak`, `Atomic`, `Mutex`, guard, task | the objects of [section 9](#9-shared-weak-atomic-and-mutex) and of the runtime files | the object itself; `Atomics` on shared memory; a `Promise` |
| sequence | a generator object | the same |
| async sequence | unprimed async generator, guarded when inputs require it, or native iterable (part 5) | async generator |
| `Unknown` | tagged payload ([part 6](06-libraries.md#10-unknown)) | external value |
| Error | Error with captured text and separate origin | Error |
| Entry | map cell, set key with presence, or boolean for presence alone | search result |
| Never, Void | no delivered value to store | no result |
| StaticValue | type argument only, no runtime slot | — |

Dispatch ClosedType by P0 type form. Primitive selects the scalar rows above, including Boolean as a JS boolean and String as text. Library selects the row for its LibraryFamily. Index uses an exact number. Class, Record and InterfaceType use their layouts. Union uses section 4. Function uses the callee form of part 4. StaticValue has no value expression.

Use `void 0` for an empty field only when the representation distinguishes vacancy. Use the supplied flags wherever presence matters. Keep every closed type id. `Value` uses provider conversion, `Owner` the native resource with its duties, `Handle` the native identity. A null category uses program layout.

### 2.1. Integer widths above 32

The checked domain supplies width and sign. For 128 bits combine the
upper pair of uint32 words shifted left by 64 with the unsigned lower
pair. Interpret the upper pair alone as signed for int128. The existing
64-bit literal printer can write each part exactly. A literal, a value
from a container and a result of an operation all denote one bigint.

Use `BigInt.asIntN` and `BigInt.asUintN` at the domain width. A checked
operation compares its exact result to the normalized result at its
fault site. Test the divisor before division and remainder. Check a
uint32 shift count before making it a bigint. Shift the unsigned pattern
for logical right shift and restore the result domain even at count zero.
Use the domain width to bound the work and retain the low bits in
integer power. An exponent at least the width needs only its parity
and a magnitude sufficient to prove checked overflow.

Compare a truncated float to the inclusive lower and exclusive upper
power of two before conversion. Round the exact bigint directly to
binary32 and bfloat16, including a carry to infinity. For binary16 all
integers up to the overflow boundary are exactly representable by a
number. Use Number for the single rounding to binary64.

A declared host parameter of either 128-bit type accepts only a bigint
in its domain. Reject an out-of-range value before the body runs.
Unknown extraction uses the ordinary exact representability rule.
Reject a choice of host overloads that only differ in bigint width.
Use two unsigned 64-bit little-endian transfers at offsets 0 and 8 for
the sixteen-byte bridge. Interpret the assembled sign once. Shared
atomic admission excludes both types. Use the common loan proof for a
packed projection. The shared checker rejects the same record markers,
invalid layouts and unaligned loans on every target. Erase the marker
after checking. JavaScript objects and the private worker encoding keep
their ordinary representations. Neither exposes a raw memory layout.
Refuse a reached operation requiring a physical pointer provider.

## 3. Classes and records

Use [lowering §1](../lowering.md#1-private-classes) for native construction and copies. For plain data use one object literal for a P24 `construction` group when all values are available at its `Complete`, no protected range intervenes and no end needs the partial object. Preserve evaluation order even if keys must be reordered. Do not look for a group in the stores.

Otherwise, including a constructor without `Complete`, reserve all keys at `Begin` in `fieldsOf` order. For example `{ a: void 0, b: void 0 }` has the same shape whether b or a arrives first. Use computed keys for `__proto__`. At `Write` assign the selected field. Keep arrival order separately where a partial end needs it (part 3). `Complete` needs no new object. Constructor delivery uses [part 4](04-functions.md#3-instances). No store scan is needed. Record keys stay in layout order even if the producers run in a different order.

## 4. Absence and unions

**Unions.** The arms are told apart by `null` and `typeof` if every arm has a different form and none is `Unknown`. An `Unknown` can itself contain null, so it needs a tag beside absence. Otherwise the union is `{ tag, value }`, and absence stays `null`. The tag is a small number that belongs to the arm type in the whole program, so a value that goes from one tagged union into another keeps its object. `Widen` gives a value the form of another type. It can start from one arm, from a union with fewer arms, from a union with more arms of which some are excluded by a test, and from a loan for reading, which is the value. If only the result has a tag, the arm is found first and its tag is added; an arm that the result does not have cannot be there and is not tested. If only the source has a tag, the result is `value.value`. If both have absence, it is `value !== null ? value.value : null`. If both have a tag, or neither, nothing is written. Taking an arm out of a tagged union reads `value`. Absence is `null` in both forms. In an instance of a generic function an arm can be a union itself: for `T | B` with `T = A | C` the arm has a tag as well and is the object of the whole union, and with `T = A | null` it is `value !== null ? value.value : null`. No loan for change can start at an arm that is a type parameter.

**Test.** See [lowering §22](../lowering.md#22-union-tests). Use `Test.arms` on the stored tag or discriminating native type. Preserve the source evaluation for a single type. Use `conversion(widen)` to select the new tag, bare payload or null. A read view keeps the original backing.

**A field that several members have** is in [part 4](04-functions.md#10-taking-values-apart).

## 5. Fixed arrays

| Element | `T[N]` | `T[]` |
| --- | --- | --- |
| `uint8` | `Uint8Array` | an object `{ data, count }` with a `Uint8Array` that grows by doubling |
| `float16` | `Float16Array` | an array |
| every other type | an array | an array |

A `Slice<float16>` can refer to either form without copying. A list taken from a fixed array by destructuring uses `Array.from` on the view, so it can grow. JavaScript has no `BFloat16Array`. Both forms of `bfloat16` use ordinary arrays of already rounded numbers.

For the other elements each `Slice<T>` sees one form of storage. A function that got both kinds took 1.0 ms where one kind took 0.5 to 0.6 ms (J2).

Measured with Node 26.13.1, each case in a process of its own and the middle one of three runs (J1). Some of these arrays may not have been made at all, because Node saw that nobody keeps them. What has to be measured again is in the [measurements](https://github.com/tsoniclang/tsonic-js/blob/515e95c57f460c190062237d6a630383fcd73876/docs/design/measurements.md#3-not-measured).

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
- Use one fixed-array form in ordinary storage and constants. Convert at a foreign boundary or shared-memory load.
- `new int32[4096]()` is `new Array(4096).fill(0)`. Apply P0 `ArrayFill` directly in the final array, including zero extent.
- Shared `float16` uses `DataView.getFloat16` and `setFloat16`. `bfloat16` stores the high 16 bits of its exact float32 representation. Use P0 `AsNumber` for `Unknown`.
- An `Atomic` and a `Mutex` in shared memory keep their typed arrays and their layout. The form of a value that is loaded from it does not change them.

Use the closed extent in the program as the numeric length of the array. No helper call or expression for the size remains at run time. Check the generated source for this property. The shared cases cover evaluation, fitting and diagnostics. For an extent from a class constant, read the number on the specialized field or signature. No table of constants indexed by class arguments is needed in the output.

**Arrays and lists.** `const a:float16[2]=[1,2]` gives `new Float16Array([1,2])`. Use initialized typed arrays for byte and float16 zeros. Ordinary arrays take their P0 zero. `new int32[2][3]()` gives an indexed loop building two independent three-element rows by [§33](../lowering.md#33-nested-arrays).

## 6. Lists and slices

Apply [§§12–15](../lowering.md#12-discarded-results) and [§32](../lowering.md#32-plain-spread) where proved. Otherwise apply P0 list and array calls. These fragments assume prepared inputs. `Bound`, `Split` and in-call checks keep their separate sites.

| Operation | List in an array | List of `uint8` |
| --- | --- | --- |
| element | `x[i]` | `x.data[i]` |
| `[a, b]` | `[a, b]` | `makeBytes(new Uint8Array([a, b]))` |
| `count` | `x.length` | `x.count` |
| `add(v)` | `x.push(v)` | `addByte(x, v)` |
| `pop()` | `x.length ? x.pop() : null` with the selected present tag if needed | `popByte(x)` |
| `remove(i)` | a test that calls `bounds`, then `x.splice(i, 1)[0]` | the same test, then `removeByte(x, i)` |
| `exchange(i, j)` | Check both indices before the first write, then exchange the elements with a temporary. Use this form for whole arrays and lists where the storage is a name and both indices are names or literals. Other inputs use `exchange(x, 0, x.length, i, j, …)` | `exchange(x.data, 0, x.count, i, j, …)` |
| `insert(i, v)` | `x.splice(i, 0, v)` after the earlier Through check | `insertByte(x, i, v)` |
| append | loop over prepared parts, push copied or taken items | reserve from count and extra. Store one byte directly. For several use `set`, with `subarray` only for a proper part |
| `clear()` | set length to zero if plain, otherwise detach and end the old range | `clearBytes(x)` |
| `reserve(n)` | nothing, because JavaScript has no such operation. `n` is still computed. | `reserveBytes(x, n)` |
| `resize(n, v)` | `resizeList(x, n, v, copy, release)` | `resizeBytes(x, n, v)` |

Use a pre-removal length for presence. Never test a nullable payload. Shrink by detaching the suffix into a temporary before ending it. Clear detaches every live item. Traverse the detached parts by [part 3](03-loans-and-releases.md#7-releases), including FailedEnd.

### Growth at Write

At each Write read P0 `prefix(write)` by `step`. Use `Direct` or the selected `Arm` store. Keep the chosen payload, marks, operand order, snapshots and claims through calls and waits. Do not search neighboring rows.

For `s = s + (p ? part() : ".")` use an engine string. Save the suffix. With `canGive` keep the native `s = s + suffix` at Replace for a local, using the saved base and key for a place. JS strings are immutable. A Copy already shares the prefix, and the engine can use its ordinary concatenation without a second spelling. A failing `part()` leaves the old string in the catch. Keep string storage and concatenation native.

For `xs = [...xs, f()]` index the supplying append by operation id. When it can give, consume the full view at that step but omit copying its elements. The literal now holds only the prepared suffix. Later fills, other spreads and their ownership work stay in order. A mixed choice remembers whether its selected arm gave. Never repeat the test. At Replace transfer that suffix once to the original list and keep its occupied place, including any enclosing tag. Only the matching end and installation become this in-place update. Preserve flag changes. Use array push or the byte append above, with geometric growth.

JS list owners have private outer storage. Construction creates it, a list copy duplicates it, moves transfer it, and native boundaries copy or transfer the storage. Element claims can still be shared. P0 rules out live views at Replace. If storage can be shared, take one private copy and retain that storage until shared again. Permission alone does not prove uniqueness.

Respect P0 “Capacity and cost”. Use engine array growth and geometric byte capacity on reuse. For a fresh controlled literal beginning with its only spread, allocate exactly prefix count plus supplied extra. Keep any other copy, count check, claim and end at its specified step. Publish at `Install`.

On failure or close before Replace keep the old value and end prepared inputs on their route. Only the matching copy and disposal can be elided. Never repeat a completed store or release after a failure.

Require linear repeated growth only for successful `canGive` chains. With false or no link use ordinary Copy and Join or copying append at their original positions. A callback retaining a copy still counts in the storage check.

### Slices

Once materialized, a `Slice<T>` is one object `{ data, start, count }` in every place: as an input, a result, in a field, in a capture. It is made where a part or a whole array is lent, and it never changes.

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

- For `checkPart` follow the check order of `builtPart` and `builtPartToChange` in P0 “Operations”. `Split` checks its one cut and creates both descriptors. Use P0 “Language faults” for the exact messages.
- Pass a slice descriptor for reading. A change loan that can replace a slot uses part 3.
- **An element of a slice** has the address `part.data` and `part.start + i`. So a loan for change of an element works as for an array.
- An expression of an element uses the slice twice. So a temporary that is the beginning of such a place gets a variable.
- The storage cannot change while the slice lives, so `data` of a list of `uint8` can be in it.

## 7. Text and positions

Use well-formed JS strings throughout. Follow P0 text calls and supplied trim set. Native trim differs on U+0085 and U+FEFF. Store immutable `{text, at}` with a UTF-16 index. Check text equality before offsets. Use part 5 for foreign failures.

A direct host call can supply a malformed string despite the well-formed input requirement. Keep cursor movement within the string even then. A boundary is inside a pair only between an actual high surrogate and its following low surrogate. Advance and retreat by two units across such a pair and by one across an isolated unit. The end position always has a null code and no successor. This limit applies to next, previous and lookup by offset. Check both directions, a genuine pair, either isolated half, a high half before an ordinary character and the JSON scanner on truncated host input.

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
| join of text list | `x.join(y)` on already formatted strings |
| `toBytes`, `fromBytes` | `encodeText(x)`, `decodeText(part)` |
| `start`, `end`, `find`, `findLast` | `startOf(x)`, `endOf(x)`, `findText(x, y, 0)`, `findLast(x, y)` |
| `find` from `p` | `findText(x, y, placeIn(x, p, …))` |
| `slice(p)`, `slice(p, q)` | `x.slice(placeIn(x, p, …))`, `sliceText(x, placeIn(x, p, …), placeIn(x, q, …), …)` |
| `offset8`, `at8` | `byteOffset(x, p, …)`, `placeAtByte(x, n)` |
| `offset16`, `at16` | `placeIn(x, p, …)`, `placeAt(x, n)` |
| `after`, `next`, `previous`, `code` of a position | `afterText(p, y)`, `nextPlace(p)`, `previousPlace(p)`, `codeAt(p)` |
| `parse` | `readInteger(x, low, high)`, `readWide(x, low, high)`, `readDouble`, `readSingle`, `readHalf` or `readBFloat` on x by result type |
| `fromCode` | `textOfCode(n)` |
| traversal | indexed scalar traversal under [§18](../lowering.md#18-characters) |

`…` stands for `operation, site, start, end`. Apply [§§17–19](../lowering.md#17-positions) for proved offsets and presence. Check both texts of a `slice` before the order of the positions.
- Implement P0 “Results” for `Join`, `builtJoin` and `Parse`. Select `showDouble`, `showSingle`, `showHalf` or `showBFloat` by source format. Use exact decimal conversion at the requested precision where JS number conversion differs. Preserve negative zero.
- Measured for the runtime file, 200,000 texts (J7): `String(x)` 100 ns for each, the text of a `float32` 230 ns, reading a `float32` 125 ns and `Number(text)` 45 ns. The order by characters takes 27 ns for a text of 10 characters, and `<` 12 ns.

### UTF-8 positions

Keep the UTF-16 index in a position. For `offset8` apply the same
text-value and fault-site check as `offset16` before counting. Scan the
prefix by Unicode scalar. Count 1, 2, 3 or 4 bytes below 0x80, 0x800,
0x10000 or above, respectively. Advance two code units for a four-byte
scalar. For `at8` stop at the requested count or the first boundary
past it. Only an exact count returns a position. Return null inside a
scalar and past the end. Neither operation copies, re-encodes or indexes
the text in a table. Evaluate the receiver and argument once in order.

Check zero on empty text, each scalar width, unequal texts and the
end. In `"a😀b"`, `b` is at byte 5 and the end is 6. Bytes 2, 3, 4 and
7 give null. Check both runtime functions and an emitted call.

## 8. Maps and sets

| | Form |
| --- | --- |
| `Map<K, V>` | a `Map` from the key to the value under [§11](../lowering.md#11-private-maps), otherwise to `{ key, value }` |
| `Set<K>` | a `Set` |

- **Reason for the entry:** the value has a place. A loan for change of a whole value is the entry with the key `"value"`, like every other loan with an address. `entry.key` and `entry.value` of a loop are read from it, and no pair is made. A change of a value looks the key up once.
- Counting 200,000 words took 3.9 ms with an object for each entry and 4.4 ms with `get` and `set` (J8). The object needs more memory. That has to be measured with a large map.
- Use native insertion order. Replacing `m.set(k,v)` keeps the position. Removing and adding k again places it last. Count the entry only while present. The runtime owns table gaps. Qualify each Node line for average constant work in lookup, addition and removal, and reclamation under repeated insertion and deletion. A guarantee of sublinear access by itself is insufficient. No second JS order index.
- Use native equality on closed keys, including engine strings.

| Operation | Output |
| --- | --- |
| `new Map()`, `new Set()` | the same |
| `m.count` | `m.size` |
| presence alone | `m.has(k)` represents the Find result consumed by builtFound |
| optional loan | `m.get(k)` once. Test the entry for absence, retain the cell on success. |
| `m[k]` | `entry(m, k, …)`, which fails if there is none, and then `.value`. The entry is what the slot of the `Find` holds. |
| `m.get(k)` | copy the present cell's value or give the absent result |
| `m.set(k, v)` | `put(m, k, v, release)`, with the replacement order below |
| `m.replace(k, v)`, `m.remove(k)` | transfer the previous value on a hit. Encode absence on a miss. |
| `s.add(k)`, `s.remove(k)` | `include(s, k)`, `s.delete(k)` |
| `m.clear()` | `m.clear()`, or `clearMap(m, release)` if the values have something to release. A map releases itself in the same way. |
| `m.reserve(n)` | Evaluate the receiver and n in order including effects, failures and ends. No capacity call. |

The table describes the cell form. On a hit keep the original cell. Implement P0 `builtPut` with the old end in `try` and assignment in `finally`. Propagate its saved failure after installation. Use the checked key claims of P0 map and set calls for replacement, removal and set membership. For visible ends, clear and whole-map disposal use the same reverse traversal as [part 3](03-loans-and-releases.md#9-deep-structures). Save the keys once. Detach one cell at a time. Retain its key until its full value has ended, even on failure.

The loop over a map or a set is in [part 4](04-functions.md#9-loops-over-values).

## 9. Shared, Weak, Atomic and Mutex

Read P24 `SharedOwners.reached` and `cross` for exposure. Seed JS storage exclusions below, including `contents.containsLoan`. Propagate them once through `contents.named()` to containers, including Weak. Do not reconstruct containment. Use one representation per closed type. Read `Outside.gives` and `crosses` for boundary direction.

| Way | When | Shared | Atomic | Mutex |
| --- | --- | --- | --- | --- |
| simple | no workers or unexposed | `{value}` under [§29](../lowering.md#29-local-shared), otherwise `share(value)` | `{value}` | `{value, held}` |
| across | exposed transferable representation in a worker build | `shareAcross(value)` | typed shared word | shared lock and fixed payload |
| local | workers, exposed but confined by payload or JS layout | local count | local word | local lock |

Validate the closed atomic payload before choosing even a local form. A malformed checked payload is an internal error. In shared memory use the integer typed array with the payload width and sign, including BigInt64Array or BigUint64Array at 64 bits. Use Uint8Array for a boolean and read a truth value. Never silently substitute a width.

What has to stay in its thread:

- for a `Shared`: functions, interface values, tasks, sequences, guards, errors, objects of a `@reference` class, objects with a loan in a field, a `Mutex` that is local, and everything that contains one of them;
- for a `Mutex`: an object of a `@reference` class, which would come out as another object, and every value without a fixed size in shared memory. A fixed size have numbers, truth values, `null`, and the classes, unions and arrays of a fixed length that are made of these, up to 2^32 - 8 bytes and 128 types inside each other. Store height with any cached size. Include the outer path on a cache hit. Wrapping a payload of height 128 in one more container exceeds the limit in either discovery order.

P24 exposure allows outside code to see a value. It never requires a thread transfer. Preserve local use and check provider support at the external use.

| Operation | simple and local | across |
| --- | --- | --- |
| `weaken`, `upgrade` | the same object, `upgrade(handle)` | the same object, `upgradeAcross(handle)` |
| `load`, `store` | `cell.value`, `cell.value = value` | `Atomics.load(cell, 0)`, with `!== 0` for a boolean; `Atomics.store(cell, 0, value)` |
| `lock` | `lock(mutex, "Lock", site, start, end)` | `lockAcross(mutex, load, "Lock", site, start, end)` |
| the end of a guard | `unlock(guard)` | `unlockAcross(guard, store)` |
| the release of a `Mutex` whose value has something to release | the release of `mutex.value` | the release of `load(mutex.data, 0)` |

**A `Mutex` in one thread** is `{ value, held }`. The guard is this object itself, so `guard.value` is the place of the value, and a list in it is changed where it is. `lock` sets `held`, and `unlock` takes it away on each way out of the block. Nobody ever waits: a guard does not live across a suspension, so whoever finds `held` set is inside the block of the holder, and gets the fault `LockReentry`.

**A `Mutex` in shared memory** has a word with the thread that holds it, and behind it the value. Taking the lock moves the value out to the guard `{ mutex, value }`, and the end of the guard stores it again. Store ordinary values consecutively in little-endian order. Numbers take their own width, a boolean takes 1 byte and an index takes 4. Use the same consecutive field encoding for a checked packed class. It carries the values between workers without exporting an address or padding. A union has the position of its arm in 1 byte (2 for more than 256 arms, 4 for more than 65536), then the arm; its size is that of the largest arm. A null occupies zero bytes. Load it as null and store nothing, including in an array of nulls. Keep the fixed count on reconstruction. A zero-width part cannot move the next offset or suppress a union tag. For each type with parts there are two functions, `load(view, offset)` and `store(view, offset, value)`.

## 10. Copies

At Copy or a copying built-in use P0 ownership and copy steps. Pass immutable scalars directly. A copied record or class needing independent fields gets an object in layout order. Copy the active arm, including after narrowing. Preserve a copied loan's backing. A Shared copy retains one strong claim, a Weak copy one weak claim. Preserve Handle identity. Copy a pattern with independent search state or initialize that state before each use. No general omission for a read parameter. Only the [prefix rule](#growth-at-write) permits substituting the old storage at Write.

**Sharing unchanged objects.** Layout may reuse the representation of a copied value only when no reached use can observe the sharing. In `function duplicate(p: Pixel): Pixel { return copy(p); }` the two owners can outlive each other and share an unchanged GC object because JavaScript keeps it alive for both, whereas P24 `original` only permits a read in place of an implicit copy. A write, a borrow for change or an identity comparison that can distinguish the copies requires independent storage. Mark the object directly containing a changed field. Propagate the need to containing values through P24 type contents. Replacing `line.from` changes the line. Writing `line.from.red` also changes the pixel. Resources still obey section 9. Use `Selection.outside` and `SharedOwners` for exposure. Readonly fields alone do not make a mutable child safe to share.

Construction writes to private storage cannot expose sharing. Use P24 `form.receiver` for the constructor result. It stays unfinished through every return. Even a second direct field write before return is private if no reached method borrows the whole receiver. A method can copy the receiver after all fields are set. In that case a later write must leave the copy unchanged. For a temporary the exception covers direct first stores between Begin and Complete. Never extend it to a nested write into a previously built child.

## 11. Constants

Decode the four Scalar words and width including negative zero. Quote Text. Use checked Pattern flags. Absence gives null. Build Aggregate in order and patch FilledArray positions on its zero array. Use P24 `activeType` for a union constant, `optionalPayload` for a unique nullable payload and `bindingType` when given an indexed binding path. JS provider conversions read their supplied tree and have no indexed binding path. Bind Callable by Instance or External adapter. Preserve module constant identity. Visit children in order. Count each enclosing aggregate or filled array once. Allow 256. On the next one give JS_LIMIT at the requesting declaration. A scalar inside the last permitted aggregate adds no level.

## 12. Sizes

Use an exact JS number for each uint32 index. Where Node runs out of storage below the uint32 limit, rely on that platform limit. For a mutable byte list the caller supplies `count ≤ data.length ≤ 0xffffffff`. A provider supplying bytes must also keep the length within `0xffffffff`. On growth alone, check the wide required count including supplied extra before allocating or writing. On overflow use `process.exit(1)` without a catch or cleanup. This ends the current execution on the main thread or in a worker. The parent of a worker can observe its exit status. Cap geometric capacity at `0xffffffff`. Test add, insert and append at the last byte and one past it in separate processes. Follow §11 for constants and queue type requests.

## 13. Tests

Named cases: `-0` in all four floating formats, in a template and as a constant; an element used after `pop` is released once, after that use; a list of 3 bytes with room for 8; a part of a part; a map entry that is missing and one with an empty `Unknown`; a `Buffer` that shows a part of a larger one; an external function that expects a typed array.

1. Compare the P0 execution evaluator subset on random programs. Check the others by native traces.
2. Loans of elements, parts, halves and entries across a call and a suspension.
3. Measure units appended and copied with true, false and absent links. Include an alias, a throwing suffix and an independent wait.
4. Each table above again as a cost test, and a program written by hand beside it.
5. **Unions.** `test/output/layout/model/unions.test.mjs`: from every union of two classes, a text, a number and absence into every other one that has an arm of it, as an argument, a local, a field, an element, a capture, the result of a branch and the result of a function, and each of them as the type of a parameter `T` in `T | B`.
6. **Sharing.** `test/runtime/sharing/sharing.test.mjs`: values that outside code sees, stored twice: with `readonly` fields only, with another field, with a changeable value in a `readonly` field, of a generic class in both forms, and returned by an external function that keeps them. `test/output/layout/layout.test.mjs` has the rule for each form of a type.

### Ordered atomic updates

Use the closed operation and the order pair from shared part 24.
Orders are compile-time facts. All legal orders use the sequentially
consistent JavaScript Atomics operations across workers. Use
`Atomics.exchange` and `Atomics.add` for exchange and fetchAdd.
Return the observed old value. Decode a boolean from its byte.

Only the existing confinement proof permits an ordinary local cell.
Save the receiver and operand in that order before reading the cell.
Save the old value once, store the replacement or the sum wrapped to
the payload width and return the saved value. Keep the store when the
result is discarded. Evaluate no user code between the read and write.

### Atomic compare and exchange

`cell.compareExchange(expected, desired)` returns the old value. Evaluate the receiver, expected and desired once, in that order, even for a mismatch. Use the same validated storage as load and store. For a crossing cell emit a single strong `Atomics.compareExchange(cell, 0, expected, desired)`. Use the byte view for booleans and compare the returned byte with zero. Bigint views use bigint arguments and return bigint.

For a confined cell, materialize the arguments before reading the old value. Use one read, one strict equality test and a conditional write. There is no suspension, user code or coercion between the read and the write. A discarded result still performs the exchange. Test match and miss, argument effects and previous values for local cells and across every supported shared view.
