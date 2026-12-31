# 2. Values

Use closed types, `Facts.contents`, selected bindings and the ordered uses of each typed expression. Read ownership, finish, visibility and end effects even for scalar storage.

Numbers with an id such as J1 are in the [measurements](../measurements.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| layout/layout | `Layout`, which holds the answers of the files above | |
| layout/classes | closed native constructor and method bindings, compatible interface slots ([private classes](#private-classes)) | selection of instances and deliveries |
| layout/model/shape | the JavaScript form of a closed type, and whether two forms can be told apart by `typeof` | |
| layout/model/union | which unions carry a tag, the tag of each arm | tests as code |
| emit/frame/closed | the program, and the answers about its closed types | |
| emit/expressions/expression | dispatch Construct, Fill, Interpolate and Cast | placement of earlier effects |
| emit/expressions/construction | install fields and ranges in order, preserve partial work | permission to reuse |
| emit/statements/stores | use certified growth at the owning replacement | discovering a matching read |
| emit/values/array | an array or a list from its elements, an array with the zero value of its type | |
| emit/expressions/bounds | apply the supplied check and fault site | proving an index |
| emit/expressions/list | native list delivery, removal and growth | end policy |
| emit/values/slice | a slice of the whole and of a part ([section 6](#6-lists-and-slices)) | the place of an element: `emit/values/place` |
| emit/values/text | string concatenation and `Interpolate` ([section 7](#7-text-and-characters)) | |
| emit/values/union | the test whether an arm is active, and selected union delivery | |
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
| interface | direct receiver under [interface delivery](04-functions.md#interface-delivery), otherwise own `value` and a shared `methods` table per delivery, with the declared method names and a reserved `release` or `step` entry | dispatch table of part 4 |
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

For a number remainder keep positive zero at any observable boundary. An
immediate integer sum, difference or bit operation that already coerces its
result can omit the sign correction. A uint32 AND with a nonnegative signed
32-bit mask already has the required range.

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

In a compound text store the first part of the interpolation reads the
selected old text. If that read is immediate and carries no independent
work, let it read the destination directly. Capture it before any later
prefix statements by the ordinary interpolation rule. Use a compound
assignment for the same local or the same field on an inert base.

For an element whose bounds event has no check and no independent work,
put its selector in the subscript when the read consumes it directly. A
location that must be stable across later code still keeps its saved key.

Dense list and fixed array literals consume their elements left to right. An
unnamed single-use save without an end can be the literal element itself.
Preserve separate construction for observable installation or acquisition.

Use [private classes](#private-classes) when every selected operation preserves that form. Use an object literal for plain data if `Construct.parts` already gives its field order and each initialization, partial acquisition, fault and completion occurs at the same instant.

Otherwise reserve one `Construct.receiver` with all keys in layout order. For example `{ a: null, b: null }` has one shape whether b or a arrives first. Use a computed key for `__proto__`. Write the selected positions in initializer order, evaluating each FieldGroup source once. Expose only the acquired fields on a failure and publish the complete object at `Construct.complete`.

### Private classes

Use the selected constructor as the class binding for its closed owner. Name it from the class, with the ordinary module collision rule. Emit `new Ticket(id)` at a construction call. A constructor and its methods share the defining module. A direct caller in another module uses the receiver's prototype just as a local caller does. It needs no separate import or export of the method. Distinct closed instantiations have distinct bindings. Keep records as literals and keep the data convention of part 2 for a class without a unique selected constructor, outside data, provider values and types that can lose their prototype. This includes nested values passed through clone, worker and shared-memory representations. A module export of an internal binding for another generated module does not expose a data type.

For Construct the receiver of a native constructor is `this`. Store each input at its checked position. Declare fields in layout order when a reservation is needed, including a computed key for `__proto__`. Never put input evaluations in field initializers. Preserve partial storage, completion and the original receiver through local handlers and delivery. A throw after b and a have arrived ends a before b. The whole hook runs only for a complete owner. A JS constructor returns its own receiver on ordinary completion.

Use a private class only if ordinary construction and all transfers preserve its methods (rules 19, 21 and 22). A fixed value shares its object on copy. An opaque round trip preserves the object too. Keep plain data where an outside caller can supply a value or a worker can clone one. When a copy needs independent storage without running the user constructor, choose plain data and free functions for the whole closed type. Never fabricate a prototype or change it after construction.

## 4. Absence and unions

**Unions.** The arms are told apart by `null` and `typeof` if every arm has a different form. Otherwise the union is `{ tag, value }`, and absence stays `null`. The tag is a small number that belongs to the arm type in the whole program, so a value that goes from one tagged union into another keeps its object. selected union delivery gives a value the form of another type. It can start from one arm, from a union with fewer arms, from a union with more arms of which some are excluded by a test, and from a loan for reading, which is the value. If only the result has a tag, the arm is found first and its tag is added; an arm that the result does not have cannot be there and is not tested. If only the source has a tag, the result is `value.value`. If both have absence, it is `value !== null ? value.value : null`. If both have a tag, or neither, nothing is written. Taking an arm out of a tagged union reads `value`. Absence is `null` in both forms. In an instance of a generic function an arm can be a union itself: for `T | B` with `T = A | C` the arm has a tag as well and is the object of the whole union, and with `T = A | null` it is `value !== null ? value.value : null`. No loan for change can start at an arm that is a type parameter.

**Test.** See [union tests](#union-tests). Use `Test.arms` on the stored tag or discriminating native type. Preserve the source evaluation for a single type. A built-in operation that stores an item (push, insert, resize, replace, a block or a cell) converts its input to the type of that storage, by the one rule `storedInput`. Use `conversion(widen)` to select the new tag, bare payload or null. A read view keeps the original backing.

**A field that several members have** is in [part 4](04-functions.md#10-taking-values-apart).

### Union tests

Use the form of each closed arm in [part 2](02-values.md#4-absence-and-unions). For `int32 | null` test against null. For `string | int32` use `typeof`. For an object alongside null and a third kind, exclude null before testing for an object. Keep tags for collisions such as two numbers, two bigint types, two objects or two callable types. For an overlapping arm declare one named tag constant per using module. Test and construct with this name, including at library boundaries, in copies and in releases. Keep the tag value assigned by the closed layout for all modules and workers. The binding is private and adds no case object or allocation. A narrower or wider view uses the conversion of part 2. Never choose a different form from the current value alone.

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
- `new int32[4096]()` is `new Array(4096).fill(0)`. Apply `Fill` directly in the final array, including zero extent.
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
| `insert(i, v)` | `x.splice(i, 0, v)` after the supplied inclusive check | `insertByte(x, i, v)` |
| append | loop over prepared parts, push copied or taken items | reserve from count and extra. Store one byte directly. For several use `set`, with `subarray` only for a proper part |
| `clear()` | set length to zero if plain, otherwise detach and end the old range | `clearBytes(x)` |
| `reserve(n)` | nothing, because JavaScript has no such operation. `n` is still computed. | `reserveAdditional(x, n)` |
| `resize(n, v)` | `resizeList(x, n, v, copy, release)` | `resizeBytes(x, n, v)` |

Use a pre-removal length for presence. Never test a nullable payload. Shrink by detaching the suffix into a temporary before ending it. Clear detaches every live item. Traverse the detached parts by [part 3](03-loans-and-releases.md#7-releases), including FailedEnd.

### Growth at replacement

For `s = s + f()` use engine concatenation. Preserve the original read before `f()`, including its value if a callback changes the destination. A string is immutable.

For `xs = [...xs, f()]` read `Event.giveTo` at `AppendRange.install`. It must name the current store. Preserve the full prefix observation and all selected element effects. With that permission and private outer storage, prepare the suffix alone and append it at replacement. Apply the permission only in the selected arm. A destination of an untagged union type, such as `int32[] | null`, holds the list itself and grows too. Under a tag the store makes a new pair and copies. For a shared representation, a different store or no permission, copy at the selected append. A callback retaining an independent copy cannot observe a mutation of that copy.

Use engine array growth or geometric byte capacity for a repeated giving chain. Include the supplied extra count for an exact fresh allocation. Keep checks, acquisitions and snapshots in their original order. A failure or close before replacement ends the prepared inputs and leaves the original intact. A failed old end follows the one required installation in [part 3](03-loans-and-releases.md#6-moves-stores-and-exchange).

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

Use `xs.pop()` or checked `xs.splice(i, 1)` as an expression statement only for a discarded result without observable delivery or end. Preserve a removed owner and its selected end. Check presence using the old length.

### Exact construction

Allocate exactly for a closed Fill extent or complete Construct with supplied counts and private ordinary storage. Keep all checks, conversions, individual element effects and publication points. Use `new Array(n)` followed by the selected installations, or `new Uint8Array(n)` with a byte handle where required. Each mutable row is fresh. A zero fill has no operands. Ordinary loops and stores keep their supplied form. Never search a loop for a guessed first-write pattern.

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

**Sharing unchanged objects.** Use `layout/fixed` only with affirmative containment, identity, access and end facts permitting the same immutable representation for every copy. A changeable field, unknown exposure or observable identity requires independent storage. A constructor uses the supplied receiver and partial occupancy. Do not inspect method bodies to infer permission.

## 11. Constants

Decode the four Scalar words and width including negative zero. Quote Text. Absence gives null. Build Aggregate in order and patch FilledArray positions on its zero array. Use P24 `activeType` for a union constant, `optionalPayload` for a unique nullable payload and `bindingType` when given an indexed binding path. JS provider conversions read their supplied tree and have no indexed binding path. Bind Callable by Instance or External adapter. Preserve module constant identity. A literal aggregate that is only lent for reading belongs to the module, where all its uses read one object. This is the case for the value of a static field that several methods read. Visit children in order. Count each enclosing aggregate or filled array once. Allow 256. On the next one give JS_LIMIT at the requesting declaration. A scalar inside the last permitted aggregate adds no level.

## 12. Sizes

Use an exact JS number for each uint32 index. Where Node runs out of storage below the uint32 limit, rely on that platform limit. For a mutable byte list the caller supplies `count ≤ data.length ≤ 0xffffffff`. A provider supplying bytes must also keep the length within `0xffffffff`. On growth alone, check the wide required count including supplied extra before allocating or writing. On overflow use `process.exit(1)` without a catch or cleanup. This ends the current execution on the main thread or in a worker. The parent of a worker can observe its exit status. Cap geometric capacity at `0xffffffff`. Test add, insert and append at the last byte and one past it in separate processes. Follow §11 for constants and queue type requests.

## 13. Tests

Named cases: `-0` in all four floating formats, in a template and as a constant; an element used after `pop` is released once, after that use; a list of 3 bytes with room for 8; a part of a part; a loan to an element that is itself absent; a `Buffer` that shows a part of a larger one; an external function that expects a typed array.

1. Compare the P0 execution evaluator subset on random programs. Check the others by native traces.
2. Loans of elements, parts, halves and projected fields across a call and a suspension.
3. Measure units appended and copied for a matching grant, a different destination and no grant. Include an alias, a throwing suffix and an independent wait.
4. Each table above again as a cost test, and a program written by hand beside it.
5. **Unions.** `test/output/layout/model/unions.test.mjs`: from every union of two classes, a text, a number and absence into every other one that has an arm of it, as an argument, a local, a field, an element, a capture, the result of a branch and the result of a function, and each of them as the type of a parameter `T` in `T | B`.
6. Compare copied and independent storage with readonly and mutable uses, including foreign exposure.

7. Run the [machine cases](10-machine.md#fixture-boundary) for storage, cells and words, including a loan kept through a write to a sibling field.
