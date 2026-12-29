# 2. Values

Read P0 slots, places and closed layouts through P24 `TypeContents`. JS chooses representation. Read ownership, finish, visibility and end effects even for native scalar storage.

Numbers with an id such as J1 are in the [measurements](../measurements.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/layout | `Layout`, which holds the answers of the files above | |
| layout/classes | closed native constructor and method bindings, compatible interface slots ([private classes](#private-classes)) | selection of instances and deliveries |
| layout/model/shape | the JavaScript form of a closed type, and whether two forms can be told apart by `typeof` | |
| layout/model/union | which unions carry a tag, the tag of each arm | tests as code |
| emit/frame/closed | the program, and the answers about its closed types | |
| emit/operations/build | objects, arrays, and which file builds the other values | |
| emit/operations/growth | index P0 prefix links per body, consume the prepared suffix at Replace and place [single ordinary spreads](#plain-spread) | permission to reuse |
| emit/slots/literal | initial fields of an incomplete object | order of first stores |
| emit/values/array | an array or a list from its elements, an array with the zero value of its type | |
| emit/slots/induction | lexical operations, direct slots and the unit step shared by exact construction and sequence emission | choosing an array representation or a sequence implementation |
| emit/slots/arrays | exact private construction by [exact construction](#exact-construction) | storage groups and shared placement |
| emit/operations/list | bounds check at the supplied fault site, removal and delivery of a list item ([section 6](#6-lists-and-slices)) | how a list is released |
| emit/values/slice | a slice of the whole and of a part ([section 6](#6-lists-and-slices)) | the place of an element: `emit/values/place` |
| emit/values/text | string concatenation and `Join` ([section 7](#7-text-and-characters)) | |
| emit/values/union | the test whether an arm is active, and `Widen` | |
| emit/values/constant | constants as expressions, and constants of a module | |
| runtime/collections/array.mjs | `change` for a constant, `cutList`, `appendAll`, `resizeList`, `gaps`, `leaveOut` | |
| runtime/collections/bytes.mjs | a list of `uint8`: make, add, take away, change the size, copy from and to a library | |
| runtime/collections/slice.mjs | range checks, slicing, removal and swap | |
| runtime/text/text.mjs | format a float at its own width for Join | text library methods |

## 2. The form of each type

| Tsonic | JavaScript | By hand |
| --- | --- | --- |
| integers up to 32 bits and floats | number | the same |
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
| Block, UnsafeCell, Word | [part 10](10-machine.md) selects slots, addresses and aligned words | arrays, fields and typed storage |
| function | function. If the closure owns something that has to be released, it has a property `release`. | function |
| interface | direct receiver under [interface delivery](04-functions.md#interface-delivery), otherwise a constructor per delivery, own `value`, prototype `$mN` by slot, `release` or `step` for cleanup | dispatch table of part 4 |
| task | an observed promise with the closing contract in [part 5](05-tasks-and-threads.md) | Promise |
| sequence | a generator object | the same |
| async sequence | unprimed async generator, guarded when inputs require it, or native iterable (part 5) | async generator |
| Error | Error with captured text and separate origin | Error |
| Never, Void | no delivered value to store | no result |
| StaticValue | type argument only, no runtime slot | — |

Read the closed type by id. A carrier has a kind and a closed element. Ordinary classes and records retain their declared fields even when a field holds a carrier. Use the actual active arm for a union. A static argument contributes no JS operand.

Use `void 0` for an empty field only when the representation distinguishes vacancy. Use the supplied flags wherever presence matters. Keep every closed type id. `Value` uses provider conversion, `Owner` the native resource with its duties, `Handle` the native identity. A null category uses program layout.

### 2.1. Integer widths above 32

The checked domain supplies width and sign. For 128 bits combine the
upper pair of uint32 words shifted left by 64 with the unsigned lower
pair. Interpret the upper pair alone as signed for int128. The existing
64-bit literal printer can write each part exactly. A literal, a value
from a container and a result of an operation all denote one bigint.

Reduce with `BigInt.asIntN` or `BigInt.asUintN` at the domain width.
Check a potentially zero divisor and the uint32 shift count before the
operation. Normalize the signed minimum divided by minus one. Use the
unsigned pattern for logical right shift and restore the result domain
even at count zero. Reduce each product of integer power at its width.

Compare a truncated float to the inclusive lower and exclusive upper
power of two before conversion. Round the exact bigint directly to
binary32 and bfloat16, including a carry to infinity. For binary16 all
integers up to the overflow boundary are exactly representable by a
number. Use Number for the single rounding to binary64.

A declared host parameter of either 128-bit type accepts only a bigint
in the declared range.
The shared checker validates packed projections, alignment and loans.
A JavaScript object exposes no physical address. Reject a reached raw
pointer requirement before emission. Neither 128-bit integer is a word.

### Native access

| JavaScript form | Selection or access | Limits |
| --- | --- | --- |
| Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array | Compiler for crossing atomics and Uint8Array for bytes | Ordinary fixed typed storage missing except bytes. Clamped stores would change results. |
| Float16Array, Float32Array, Float64Array | Compiler for fixed float16 | Fixed typed f32 and f64 missing. Bfloat16 requires explicit bits. |
| BigInt64Array, BigUint64Array | Compiler for crossing atomics | General fixed typed storage missing. Reads return bigint. |
| Stable object keys | Compiler for records and reserved fields | No physical offset guarantee. |
| Indexed for and for…of | User writes either. Compiler indexes arrays and loans. | Retain the bounds of the actual view. |
| new Array(n), new Uint8Array(n) | User fixed arrays and byte reserve. Compiler for exact builds. | Keep logical length separate from capacity. |
| s += x, parts.join("") | User and compiler | Preserve conversion and formatting. |
| bytes.subarray(i, j) | Compiler for byte boundaries. User slices. | A view shares storage. Copy for independent ownership. General typed views missing. |
| Atomics, SharedArrayBuffer | Word operations on shared storage. | General raw buffer and full Atomics API missing. |
| Worker | Native binding via node:worker_threads | Separate heaps. Include delivery and startup cost. |
| DataView | Compiler for numeric bits | General user view missing. Preserve endianness and range. |
| Worker port transfer | node:worker_threads | Require explicit ownership and no surviving alias upon detachment. |
| WebAssembly | General binding missing | Separate module, memory and call boundary. SIMD library lanes alone give no instruction guarantee. |
| Generators and callbacks | User and compiler | A retained pull iterator cannot become a push callback. |
| await | User and compiler | Await of an already resolved promise still takes a microtask. |

## 3. Classes and records

Use [private classes](#private-classes) for native construction and copies. For plain data use one object literal for a P24 `construction` group when all values are available at its `Complete`, no protected range intervenes and no end needs the partial object. In this group the destination of a field write and the object of `Complete` denote the literal under construction. Neither reads an already built expression. At `Complete` take only the field expressions, none for an empty class. Preserve evaluation order even if keys must be reordered. Do not look for a group in the stores.

Otherwise, including a constructor without `Complete`, reserve all keys at `Begin` in `fieldsOf` order. For example `{ a: void 0, b: void 0 }` has the same shape whether b or a arrives first. Use computed keys for `__proto__`. At `Write` assign the selected field. Keep arrival order separately where a partial end needs it (part 3). `Complete` needs no new object. Constructor delivery uses [part 4](04-functions.md#3-instances). No store scan is needed. Record keys stay in layout order even if the producers run in a different order.

### Private classes

Use the selected constructor as the class binding for its closed owner. Name it from the class, with the ordinary module collision rule. Emit `new Ticket(id)` at a construction call. A constructor and its methods share the defining module. Distinct closed instantiations have distinct bindings. Keep records as literals and keep the data convention of part 2 for a class without a unique selected constructor, outside data, provider values and types that can lose their prototype. This includes nested values passed through clone, worker and shared-memory representations. A module export of an internal binding for another generated module does not expose a data type.

At Begin the receiver of a native constructor is `this`. Store each input at its checked position. Declare fields in layout order when a reservation is needed, including a computed key for `__proto__`. Never put input evaluations in field initializers. Preserve partial storage, completion and the original receiver through local handlers and delivery. A throw after b and a have arrived ends a before b. The whole hook runs only for a complete owner. A JS constructor returns its own receiver on ordinary completion.

A copy that needs independent storage must preserve the prototype and copy each field by its selected rule. Allocate without running the user constructor. If any construction, copy or transfer cannot keep that prototype, use the plain layout for the type throughout. Never add a class at a public entry to repair an incoming object.

## 4. Absence and unions

**Unions.** The arms are told apart by `null` and `typeof` if every arm has a different form. Otherwise the union is `{ tag, value }`, and absence stays `null`. The tag is a small number that belongs to the arm type in the whole program, so a value that goes from one tagged union into another keeps its object. `Widen` gives a value the form of another type. It can start from one arm, from a union with fewer arms, from a union with more arms of which some are excluded by a test, and from a loan for reading, which is the value. If only the result has a tag, the arm is found first and its tag is added; an arm that the result does not have cannot be there and is not tested. If only the source has a tag, the result is `value.value`. If both have absence, it is `value !== null ? value.value : null`. If both have a tag, or neither, nothing is written. Taking an arm out of a tagged union reads `value`. Absence is `null` in both forms. In an instance of a generic function an arm can be a union itself: for `T | B` with `T = A | C` the arm has a tag as well and is the object of the whole union, and with `T = A | null` it is `value !== null ? value.value : null`. No loan for change can start at an arm that is a type parameter.

**Test.** See [union tests](#union-tests). Use `Test.arms` on the stored tag or discriminating native type. Preserve the source evaluation for a single type. Use `conversion(widen)` to select the new tag, bare payload or null. A read view keeps the original backing.

**A field that several members have** is in [part 4](04-functions.md#10-taking-values-apart).

### Union tests

Use the form of each closed arm in [part 2](02-values.md#4-absence-and-unions). For `int32 | null` test against null. For `string | int32` use `typeof`. For an object alongside null and a third kind, exclude null before testing for an object. Keep tags for collisions such as two numbers, two bigint types, two objects or two callable types. A narrower or wider view uses the conversion of part 2. Never choose a different form from the current value alone.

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
- Use one fixed-array form in ordinary storage and constants. Convert at a foreign boundary or shared-memory load.
- `new int32[4096]()` is `new Array(4096).fill(0)`. Apply P0 `ArrayFill` directly in the final array, including zero extent.
- Keep `bfloat16` in its rounded representation. Use the domain rounder at the result site.

Use the closed extent in the program as the numeric length of the array. No helper call or expression for the size remains at run time. Check the generated source for this property. The shared cases cover evaluation, fitting and diagnostics. For an extent from a class constant, read the number on the specialized field or signature. No table of constants indexed by class arguments is needed in the output.

**Arrays and lists.** `const a:float16[2]=[1,2]` gives `new Float16Array([1,2])`. Use initialized typed arrays for byte and float16 zeros. Ordinary arrays take their P0 zero. `new int32[2][3]()` gives an indexed loop building two independent three-element rows by [nested arrays](#nested-arrays).

### Nested arrays

Allocate each ordinary outer array at its closed extent. Initialize each row by index with a fresh recursively initialized array. No partially filled array escapes. Use an expression with a local loop where construction occurs inside another expression. Keep typed-array initialization and the P0 element zero at the leaves.

## 6. Lists and slices

Apply [discarded results](#discarded-results) and [plain spread](#plain-spread) where proved. Otherwise apply P0 list and array calls. These fragments assume prepared inputs. `Bound`, `Split` and in-call checks keep their separate sites.

| Operation | List in an array | List of `uint8` |
| --- | --- | --- |
| element | `x[i]` | `x.data[i]` |
| `[a, b]` | `[a, b]` | `makeBytes(new Uint8Array([a, b]))` |
| `len()` | `x.length` | `x.count` |
| `push(v)` | `x.push(v)` | `addByte(x, v)` |
| `pop()` | `x.length ? x.pop() : null` with the selected present tag if needed | `popByte(x)` |
| `remove(i)` | a test that calls `bounds`, then `x.splice(i, 1)[0]` | the same test, then `removeByte(x, i)` |
| `swap(i, j)` | Check both indices before the first write, then exchange the elements with a temporary. Use this form for whole arrays and lists where the storage is a name and both indices are names or literals. Other inputs use `exchange(x, 0, x.length, i, j, …)` | `exchange(x.data, 0, x.count, i, j, …)` |
| `insert(i, v)` | `x.splice(i, 0, v)` after the earlier Through check | `insertByte(x, i, v)` |
| append | loop over prepared parts, push copied or taken items | reserve from count and extra. Store one byte directly. For several use `set`, with `subarray` only for a proper part |
| `clear()` | set length to zero if plain, otherwise detach and end the old range | `clearBytes(x)` |
| `reserve(n)` | nothing, because JavaScript has no such operation. `n` is still computed. | `reserveAdditional(x, n)` |
| `resize(n, v)` | `resizeList(x, n, v, copy, release)` | `resizeBytes(x, n, v)` |

Use a pre-removal length for presence. Never test a nullable payload. Shrink by detaching the suffix into a temporary before ending it. Clear detaches every live item. Traverse the detached parts by [part 3](03-loans-and-releases.md#7-releases), including FailedEnd.

### Growth at Write

At each Write read P0 `prefix(write)` by `step`. Use `Direct` or the selected `Arm` store. Keep the chosen payload, marks, operand order, snapshots and claims through calls and waits. Do not search neighboring rows.

For `s = s + (p ? part() : ".")` use an engine string. Save the suffix. With `canGive` keep the native `s = s + suffix` at Replace for a local, using the saved base and key for a place. JS strings are immutable. A Copy already shares the prefix, and the engine can use its ordinary concatenation without a second spelling. A failing `part()` leaves the old string in the catch. Keep string storage and concatenation native.

For `xs = [...xs, f()]` index the supplying append by operation id. When it can give, consume the full view at that step but omit copying its elements. The literal now holds only the prepared suffix. Later fills, other spreads and their ownership work stay in order. A mixed choice remembers whether its selected arm gave. Never repeat the test. At Replace transfer that suffix once to the original list and keep its occupied place, including any enclosing tag. Only the matching end and installation become this in-place update. Preserve flag changes. Use array push or the byte append above, with geometric growth.

JS list owners have private outer storage. Construction creates it, a list copy duplicates it, moves transfer it, and native boundaries copy or transfer the storage. Element claims can still be shared. P0 rules out live views at Replace. If storage can be shared, take one private copy and retain that storage until shared again. Permission alone does not prove uniqueness.

Respect the capacity and cost requirements. Use engine array growth and geometric byte capacity on reuse. For a fresh controlled literal beginning with its only spread, allocate exactly prefix count plus supplied extra. Keep any other copy, count check, claim and end at its specified step. Publish at `Install`.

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
| `part.swap(i, j)` | `exchange(part.data, part.start, part.count, i, j, …)`. It checks `i` and then `j`, and calls `bounds`. |
| `part.len()` | `part.count` |
| `part[i]` | `part.data[part.start + i]`, after the check of `i` against `part.count` |

- A descriptor keeps one ABI across locals, fields and calls. J3 measures the cost of this choice.

- For `checkPart` follow the check order of `Part` and `PartToChange` in the operation rules. `Split` checks its one cut and creates both descriptors. Use the language fault rules for the exact messages.
- Pass a slice descriptor for reading. A change loan that can replace a slot uses part 3.
- **An element of a slice** has the address `part.data` and `part.start + i`. So a loan for change of an element works as for an array.
- An expression of an element uses the slice twice. So a temporary that is the beginning of such a place gets a variable.
- The storage cannot change while the slice lives, so `data` of a list of `uint8` can be in it.

### Discarded results

A native call needs no presence result when the checked call has no result reader, including action reads. Use `xs.pop()` and `xs.splice(i, 1)` directly in that case. Preserve the index check before splice. Keep the ordinary result and its pending end when removing an owner. An empty pop is still allowed. Never discard input evaluations.

### Exact construction

Read `storage(program, selection)` once. Ask for the group of the selected loan node of a list slot, then its needs. An unknown group retains the general layout. Capacity, removal, a saved view, an incompatible forwarding use or an observable intermediate length prevents a fixed construction. A length change alone gives no proof of a final length.

An exact construction needs a private empty list or a new fixed array followed by a proved complete set of first writes. For an indexed build use a zero initial counter, the shared guard with a fixed upper bound and the same counter incremented once, with no other counter write. One unconditional insertion or write to the corresponding index must occur per round. Exclude early exits, observers, unproved calls, missing indices, foreign aliases and any failure or end that could expose a prefix. No hole may be read. The ordinary representation and its checks apply when any proof is missing.

For a plain list use `new Array(n)` and store at the index. For a completely overwritten fixed array omit the initial fill. Keep bounds and element conversions. Use a `Uint8Array(n)` for exact byte construction. If the general byte handle is needed after completion it must keep its data and logical count. Never expose capacity as a partial length. Preserve growth and outstanding views outside the proved construction.

### Plain spread

Emit `[...xs]` for one complete ordinary array spread into an empty list with identity element copies, no end, no special storage and the standard array iterator. Preserve the sole source evaluation and actual copy point. Keep the part and append operation for subranges, external iterators, ownership work, other contributions and prefix reuse.

## 7. Text and characters

Use well-formed JS strings and compare text for equality by value. At a
native return repair malformed host text once. A character is a Unicode
scalar represented by a number. The loop in [part 4](04-functions.md#9-loops-over-values)
advances by one scalar. Use [part 10](10-machine.md) for scalar conversions.

For `Join` evaluate parts in order and concatenate their spellings. Empty
input gives the empty string. For a `char`, use `String.fromCodePoint` on
the scalar once. Its `.code` is an integer and uses decimal notation.
Use unpadded decimal integers and lowercase truth values. Choose `showDouble`, `showSingle`, `showHalf` or `showBFloat`
by the source format. Use the shortest rounding decimal and the fixed
and exponent thresholds of [the number rules](../../../../docs/language/VALUES.md#from-token-to-number).
Preserve negative zero and spell nonfinite values exactly.

## 8. Library values

Use the selected fields, accessors and cleanup of the package. A borrowed
element of a user container is the result of one ordinary call. Keep its
actual backing through all following evaluations, including an update.
Use a cursor returned by an ordinary selected call exactly as delivered.

## 9. Carriers

[Part 10](10-machine.md#storage-and-interior-fields) gives the layout at a
field, local and loan. Use it consistently at nested and external boundaries.
Retain the element type in the layout graph even when storage starts empty.

## 10. Copies

Use `Copy` only for a representation copy. Duplicate independent fields in layout order, copy the active arm and keep each carried read loan with the same origin, access and backing. Preserve external handle identity. For a hook, interface dispatch or made structural copy emit the selected call. A failure follows the checked cleanup of its constructed prefix. Only the [prefix rule](#growth-at-write) permits substituting old storage at Write.

**Sharing unchanged objects.** Layout may reuse the representation of a copied value only when no reached use can observe the sharing. In `function duplicate(p: Pixel): Pixel { return p.clone(); }` the two owners can outlive each other and share an unchanged GC object because JavaScript keeps it alive for both, whereas P24 `original` only permits a read in place of an implicit copy. A write, a borrow for change or an identity comparison that can distinguish the copies requires independent storage. Mark the object directly containing a changed field. Propagate the need to containing values through P24 type contents. Replacing `line.from` changes the line. Writing `line.from.red` also changes the pixel. Resources still obey section 9. Use `selection.outside` and `selection.contents` for exposure. Readonly fields alone do not make a mutable child safe to share.

Construction writes to private storage cannot expose sharing. Use P24 `form.receiver` for the constructor result. It stays unfinished through every return. Even a second direct field write before return is private if no reached method borrows the whole receiver. A method can copy the receiver after all fields are set. In that case a later write must leave the copy unchanged. For a temporary the exception covers direct first stores between Begin and Complete. Never extend it to a nested write into a previously built child.

## 11. Constants

Decode the four Scalar words and width including negative zero. Quote Text. Absence gives null. Build Aggregate in order and patch FilledArray positions on its zero array. Use P24 `activeType` for a union constant, `optionalPayload` for a unique nullable payload and `bindingType` when given an indexed binding path. JS provider conversions read their supplied tree and have no indexed binding path. Bind Callable by Instance or External adapter. Preserve module constant identity. Visit children in order. Count each enclosing aggregate or filled array once. Allow 256. On the next one give JS_LIMIT at the requesting declaration. A scalar inside the last permitted aggregate adds no level.

## 12. Sizes

Use an exact JS number for each uint32 index. Where Node runs out of storage below the uint32 limit, rely on that platform limit. For a mutable byte list the caller supplies `count ≤ data.length ≤ 0xffffffff`. A provider supplying bytes must also keep the length within `0xffffffff`. On growth alone, check the wide required count including supplied extra before allocating or writing. On overflow use `process.exit(1)` without a catch or cleanup. This ends the current execution on the main thread or in a worker. The parent of a worker can observe its exit status. Cap geometric capacity at `0xffffffff`. Test add, insert and append at the last byte and one past it in separate processes. Follow §11 for constants and queue type requests.

## 13. Tests

Named cases: `-0` in all four floating formats, in a template and as a constant; an element used after `pop` is released once, after that use; a list of 3 bytes with room for 8; a part of a part; a loan to an element that is itself absent; a `Buffer` that shows a part of a larger one; an external function that expects a typed array.

1. Compare the P0 execution evaluator subset on random programs. Check the others by native traces.
2. Loans of elements, parts, halves and projected fields across a call and a suspension.
3. Measure units appended and copied with true, false and absent links. Include an alias, a throwing suffix and an independent wait.
4. Each table above again as a cost test, and a program written by hand beside it.
5. **Unions.** `test/output/layout/model/unions.test.mjs`: from every union of two classes, a text, a number and absence into every other one that has an arm of it, as an argument, a local, a field, an element, a capture, the result of a branch and the result of a function, and each of them as the type of a parameter `T` in `T | B`.
6. Compare copied and independent storage with readonly and mutable uses, including foreign exposure.

7. Run the [machine cases](10-machine.md#fixture-boundary) for storage, cells and words, including a loan kept through a write to a sibling field.
