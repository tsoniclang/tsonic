# 2. Values

[Shared part 0](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/00-core-and-program.md) defines meaning. [Shared part 24](https://github.com/tsoniclang/tsonic/blob/checked-program/spec/current/lld/24-native-targets.md) supplies target queries.

How each closed type is represented in Mojo. `layout` decides it once for the whole program, and `emit` asks it. Loans in values are in [part 3](03-loans-and-releases.md), function values and interface values in [part 4](04-functions.md), tasks and sequences in [part 5](05-tasks-and-threads.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/shape`, `emit/types/typing` | the simple names and the assembled Mojo types | |
| `layout/class` | field order and member spelling | writing a struct |
| `layout/union` | optional or tagged form, arm tags and scalar unions | word count and tests |
| `layout/box` | where a native payload requires separate storage for size, recursion or alignment | rights or allowed source arms |
| `layout/constant` | where a constant is: in place, in static memory, or kept by the loop | its text |
| `layout/layout` | the answers of all files of the folder | |
| `emit/types/struct`, `emit/types/variant` | class and record structs, then tagged unions and their methods | layouts |
| `emit/operations/build`, `emit/values/array`, `emit/values/constant` | making objects, arrays and constants | |
| `emit/values/union` | tests of arms and loan conversions | the copy constructors in `emit/types/variant` |
| `emit/operations/list`, `emit/operations/map`, `emit/values/text`, `emit/values/unknown`, `emit/values/shared` | the operations of each type as calls | how they work |
| `runtime/collections`, `runtime/text`, `runtime/numbers/number_text`, `runtime/sharing`, `runtime/storage/unknown` | how they work | types of a program |

## 2. The form of each type

**Native origins.** A function or interface descriptor can hold a loan even when its current arm has no environment. Give its layout the required origin and never treat the descriptor as origin-free constant data. Propagate read and change origins through owned and supporting fields and payloads held for delivery. A synchronous sequence keeps only the frame address. An item reaching the caller carries its own origins.

| Tsonic | Mojo | By hand |
| --- | --- | --- |
| Int8, Int16, Int32, Int64, UInt8, UInt16, UInt32, UInt64, Float16, BFloat16, Float32, Float64 | Mojo scalar of that exact name | the same |
| `boolean` | `Bool` | the same |
| `Index<N>` | `UInt32`, also for a constant index whose bits are those of an unsigned number | the same |
| `string` | Mojo `String` (§7) | `String` |
| `Position` | a struct with a `String` and an `Int` | an `Int` |
| class, also with `@reference`; record | a struct in place | the same |
| `T[N]` | `Array[T, N]` in place | the same |
| `T[]` | `List[T]` | the same |
| `Slice<T>` | `Span[T, wildcard]` | `Span[T, origin]` |
| `Map<K, V>`, `Set<K>` | `OrderedMap[K, V]` and `OrderedMap[K, Present]` | `Dict[K, V]`, `Set[K]` |
| `T \| null` | `Optional` of the stored arm, including its box if required | the same |
| tagged scalar unions | a struct with a single typed `Variant` payload | the same |
| other unions | a struct with words and a tag | `Variant` |
| function | dispatch number and environment pointer. A read loan copies both fields. | a closure parameter or the same |
| interface | typed receiver for local read deliveries ([lowering §29.1](../lowering.md#291-interfaces-supplied-by-read-loans)). For owned and incoming deliveries see part 4 §7. A read loan copies these fields. | a trait parameter or the same |
| `null` alone | `NoneType`. A slot of this type has no variable. | the same |
| Void, Entry | void results need no value. Use `NoneType` as a generic payload. An Entry is a collection-local `Int` position with negative miss sentinel | native |
| `never` | `Never`. A call that gives it ends its block. An empty container can name this type. A checked read keeps its checks and has no value to copy. A lookup with result `never \| null` evaluates the lookup and gives only `None`. | the same |
| loan for reading of a number, a truth value, or a union of only these | the value | the same |
| loan for reading of another union | the union of the loans of its arms ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | a reference |
| other input loans | references, except a read input with an inline cell uses the pointer in part 3 §3 | the same |
| any other loan in a value or as a result | `Pointer[T, wildcard]` | `Pointer[T, origin]` |
| `Shared<T>`, `Weak<T>` | a pointer to a block with two counts and the value | `ArcPointer[T]` |
| `Atomic<T>` | local cell or `Atomic[T]` (§9) | the same |
| `Mutex<T>`, guard | local or exposed lock (§9), pointer to lock | the same |
| `Task<T>`, `Sequence<T>`, `AsyncSequence<T>` | handle to a stable frame. A void task uses `Base[NoneType]`. | iterator struct |
| `RegExp`, `Match` | structs of the runtime ([part 4](04-functions.md#13-regular-expressions)) | |
| `Error` | `Failure` with text, source place and listener status | `Error` |
| `Unknown` | a struct of the runtime with a tag | |
| a type of a Mojo library | that type. It has no visible fields in Tsonic, which says nothing about its contents. | the same |

Discriminate by shared part 0, Field vocabulary and Declarations, values and entry points. A StaticValue becomes a compile-time argument. It never has a runtime slot. Primitive uses the table above, including Absence for null. Library dispatches by family and argument ids. Class and Record use fields in layout order. Union uses §4. InterfaceType and Function use part 4. Each application gets its own native type. Map native Value to an in-place value, Owner to a consuming native resource and Handle to an identity-bearing value using the actual binding. A missing category denotes an ordinary declaration. [P12](https://github.com/tsoniclang/tsonic-mojo/blob/f91e8c3756b46a9af58c46ecdcc1ee8b7260f6f2/docs/design/measurements.md) compares specialization costs.

## 3. Classes and records

- **Fields** have the written order in a class. In a record they have the order of `RecordLayout`, which is sorted by name. In the generated struct, `layout/class` prefixes `field_` to `copy`, `release`, `Error`, to names starting with `__` and to names starting with `field_` itself. Thus `copy` and `field_copy` remain distinct from each other and from Mojo’s generated method. Use that spelling also for construction, reads, writes, device fields and release. Preserve the names of native provider fields and source metadata.
- **Trait members.** Mojo 1.3.0 supplies only `copy` as a plain method on Copyable, ImplicitlyCopyable and TrivialRegisterPassable. Movable and Deinitable add no plain methods. Planned adds `release` and the type `Error`. Device mirrors use the same field rule. Other wrappers have their own fields. Stepped and Suspended reserve `step`, Suspended also `drop`. Callback wrappers have `invoke` and `end`, kernels `submit`, and combiners `call` and the type `T`. None of those methods takes a source field name.
- **A record** is a struct like a class. One closed record type has one struct, whatever modules use it, and it stands in `tsonic_types.mojo`. Two records of the same type are therefore the same type in Mojo. The structs of a class and of a record have no functions of the program except constructors: a method is a function of its module, whose first input is the object.
- **An object of a `@reference` class** is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move.
- **A class without fields** has no payload. A distinct allocation or a reference owner supplies identity where the source requires it. Do not compare addresses of empty values to recover identity. See [lowering §26](../lowering.md#26-empty-types-r8).
- **Construction.** Read `Constructor(receiver)`. Use the receiver and store order from shared part 24, State. Generate `def __init__(out self, ...)` with the actual inputs. Use direct assignments for tracked first stores. Deliver self only after the last saved continuation. For a partial object use the supplied actions as in part 3 §7. An ordinary instance returning that class remains a function.
- Outside an initializer, read construction at Begin. Use the returned stores and Complete for a single fieldwise call. Otherwise Begin reserves field storage. Give the stored fields native homes until Complete can transfer them into a fieldwise constructor. Preserve each Install, including repeated writes, and access earlier fields through their homes. At Complete a fieldwise transfer can use `Point(x=x^, y=y^)`. Do not scan for literal patterns.
- A constructor that assembles a constant from its fields takes all of them by value. A constant cannot store a loan. The type can still need an origin parameter, for example when an optional callback is absent.
- **Several constructors.** Each is an instance with its own number. Mojo chooses an `__init__` by the types and the names of its inputs, and two of ours can have equal inputs in Mojo: two enums, or a loan and a copy of a number. So the first one is `__init__(out self, …)`, and every further one gets a first input that only names it: `__init__(out self, which: Which[1], …)`, called as `Point(Which[1](), …)`. `Which` has no fields and costs nothing. A constant has the values of all fields and not the inputs of a constructor. So a class with constructors that has constants gets one more, `__init__(out self, which: Which[n], var x: …, var y: …)`, which takes every field. Two methods or static functions with one name are functions of the module with a number in their name, like every other pair of functions.

- **A struct with loans** has parameters for their origins ([part 3](03-loans-and-releases.md#2-the-forms-of-a-loan)). A function of the program gets such an object with the wildcards. So a constructor names them too, `def __init__(out self: View_1[Read], …)`, and a hook that `release` calls gets the object through a pointer to this type.

**Recursive layout.** Use inline edges from `Selection.contents`. Break remaining physical cycles with an owned block, e.g. `Optional[Box[Node]]`. Preserve the same arm through widening. Read the optional payload, constant arm and binding path terminal from that same view.

## 4. Absence and unions

Read conversion(widen). Use possible and absent to map actual tags. Use the supplied payload. Preserve access and backing. Change never widens. A singleton after substitution has no tag. For `f<K>` with both source arms now K, emit the transfer of K, or of its optional payload if absence remains. Never open a nonexistent union. For surviving unions use the checked arm mapping.

For like word layouts copy only the occupied representation, through equal-length spans, after checking the active tag. Zero unused padding. For different forms move or copy the selected payload into the destination representation. For `if(x!==null) take(move(x))` take a present payload once. Never end the emptied shell as a live arm.

**Absence.** `Optional[T]` keeps absence inside the value for `String`, `List`, `Span` and pointers, so `string | null` has 24 bytes like `string`. `int32 | null` has 8 bytes. `null` inside `null` cannot exist in Tsonic. `Unknown | null` is an `Optional` of the struct for `Unknown`, so the two empty states stay apart.

**Scalar alternatives.** [Lowering §15](../lowering.md#15-host-unions-of-distinct-scalar-types-2) gives the host form. Store a single native `Variant` and retain the type of each alternative through testing, reading and widening. The managed storage and release rules below do not apply to it. The enclosing value supplies implicit copying. [Lowering §19](../lowering.md#19-scalar-alternatives-with-the-same-representation-2) distinguishes coincident scalar types. `layout/union` decides which alternatives need a field. `selection/structs` names one shared struct per such type after public names. Use the index extent in its name. `emit/values/choice` uses the same alternative type for the payload list, insertion, test and selection.

**Host alternatives with native destruction.** [Lowering §30.1](../lowering.md#301-host-storage-with-native-destruction) defines the typed fields. There is one optional per nonempty arm, including arms of equal native type. Move a present field out once. Ordinary destruction ends the shell. A loan uses the same tag with read forms, as in part 3.

**Explicit nonrecursive ends.** [Lowering §30.2](../lowering.md#302-explicit-cleanup-of-an-alternative) uses the same typed fields. Preserve the planned release of the active alternative and consume every explicit empty field.

**Recursive release without an inline cycle.** [Lowering §30.3](../lowering.md#303-typed-fields-in-a-release-traversal) keeps the typed fields and supplies the active one to the work list. A list of the same union does not require a box for the union arm.

**Inline recursion.** [Lowering §30.4](../lowering.md#304-recursive-owners-with-inline-fields) keeps the typed optional. The extra owner at a recursive edge is an OwnedPointer. Use the origin of the value behind that owner. Take the owner and consume it when moving the arm out.

**Other unions with a recursive box or device layout.**

    struct Union_1(Movable):
        var words: Array[UInt64, unionwords[Rect, String]()]
        var tag: UInt32

        def __init__(out self, parts: UnionParts[_]): …
        def open(deinit self) -> UnionParts[…]: …
        def lent(self) -> UnionLoan[Read]: …
        def __deinit__(deinit self): …

- **The tag** is zero for absence. Other arms use one plus the type index throughout the program. `A | B` and `A | B | null` have separate generated structs with the same tags for `A` and `B`. Read the unique payload, resolved constant arm and conversion correspondence from shared structure. Do not identify the payload by position.
- Use a `UInt32` tag. A word array provides only the alignment of its words. Check size **and** alignment of each concrete stored form before any reinterpretation. For `Native \| int32` with a 32-byte aligned Native, use typed separate storage for that arm if the words cannot hold its alignment. Box selection for a payload must be consistent through copies, moves, narrowing, dispatch and destruction. A pointer to a properly aligned allocation does fit. Test the emitted assertion on each architecture.
- `UnionParts` carries the chosen storage and tag through construction. Validate the tag against the source alternatives and the checked view before accessing the payload. An impossible tag is an internal defect. Never treat it as absence or the last arm.
- `Widen` preserves the checked correspondence. For equal packed forms a whole move may use `Union_2(x^.open())`. Repack a changed form. No bit copy may create a second owner.
- **From a value that is only `null`** a union needs nothing. What gave it, such as a call of a function whose result is `null`, still runs: it is a statement of its own at its place, and the union is `None` or `noarm`.
- A union of only numbers and truth values has the trait `ImplicitlyCopyable`, because its bits are the whole value.
- **A test** is `x is not None` or a comparison of the tag. A test with several arms, such as `has<{ name: string }>(x)`, compares the tag with each of them. Combine the equalities with `or`. For example, Mojo 1.3.0 at `-O3` on Linux x86-64 compiles the three `UInt32` tests for 4, 5 and 6 to a single unsigned range check, `tag - 4 < 3`.

| Other form | Why it is not used |
| --- | --- |
| `union` and `enum` of Mojo 1.3.0 | An arm that cannot be copied cannot be moved out (P9). The release notes of 1.3.0 call the layout of a `union` unstable. |

**A field that several members have** (`SharedStep`) is one branch on the tag for each read or for each loan, and the loan then has the address of the field. If all members that are left have the field at the same address, the branches are equal and the optimizer of Mojo can join them. Our code does not compute offsets for this.

**Copying after a test.** A `Copy` can name the whole union although `is` has excluded some arms. The tag and the form of the whole union stay.

- A copy is permitted only for the arms that remain after the test. A class with a loan for change has no copy. The checked program has already excluded these arms before the copy runs. A tag contradicting that proof is an internal error. No fallback to the original owner is permitted.
- For an owned union, copy the words and tag once. An unboxed arm whose value consists of its bits and has no planned release needs no test. Layout propagates this property through all fields in place, including nested tagged unions. The additional restrictions on constants in section 11 do not apply to an ordinary copy. If all arms are like this, Mojo supplies the whole `Copyable` copy. Otherwise replace the active payload in the new words with its own copy whenever it needs one. The raw words are storage and never a second owner. Loans for reading stay loans, including a loan of a list. An owned `Shared` gets one more owner.
- A loan carries a number or a pointer in place of the owned words. Read the active arm only. From a pointer to a value consisting of bits, copy exactly its size, including for a value smaller than one word. Use the copy of the arm for other owned values.
- For an `Optional` the test comes first, and absence touches no payload.

## 5. Fixed arrays

Use the closed extent in the program as the integer parameter of `Array`. No call remains to obtain the size. Check the generated source for this property. The shared cases cover evaluation, fitting and diagnostics. For an extent from a class constant, read the number on the specialized field or signature. No table of constants indexed by class arguments is needed in the output.

Choose `Array[T, N]` in place for every closed fixed extent, including zero. Only when an empty array closes a storage cycle, use `Array[NoneType, 0]` so Mojo need not lay out an element that cannot exist. This keeps native indexing and fixed-array signatures direct. A very large local can exhaust the native stack. That is a cost of this Mojo choice. The same type has the same layout in a literal, a field, an argument, a result and [unfilled storage](06-libraries.md#8-native-files). For `unsafe(()=>unfilledArray<int32,2>())` write `Array[Int32, 2](uninitialized=True)` in the adapter. A flat growable `int32[]` uses `List[Int32]`.

- Emit ArrayBuild as a literal. For ArrayFill use `Array[T,N]()` where it realizes shared Results. Construct an empty array directly at zero extent, even without an element default.
- An array of planned owners remains an `Array`. `releasearray` takes and ends each element from last to first. A stepped release uses `steparray`.
- Emit the supplied Bound even for a statically typed index when its fields require the check.
- `length` is a constant, and `exchange(i, j)` is that of [section 6](#6-lists-and-slices).

## 6. Lists and slices

A slice is always a loan in the checked program. The emitter gets its type from the form of that loan. A flat list is `List[T]` of Mojo and a slice is a `Span[T, wildcard]`: a pointer and a count. A list of planned owners is the same `List`, and its release goes through the runtime, because Mojo must not free its elements.

| Operation | Output |
| --- | --- |
| `count` | `UInt32(len(list))` |
| `add`, `reserve` | `appendone` and `reserve`. The inline helper checks the new length before `append`. When collecting unnamed elements from a pattern, allocate room for the gaps and the remaining tail together. |
| `insert(i, x)` | `insertone` checks the new length before `insert`. Core has the check `i <= count` before it, with the release of `x`. |
| append of a `Slice<T>` | `appendcopied` of the runtime: `reserve` once for the slice and the second input, the number of single elements that still come. Use `List.extend(view)`. It copies a trivial run in bulk and calls the copy constructor for other elements. |
| append of an owned list or array | the same `reserve`. Use the consuming `List.extend` for a list. For an array move the run in bulk when possible and otherwise move each element. Consume the source storage without ending the transferred elements. |
| a literal with `...`, such as `[a, ...b, c]` | an empty list or one of the first elements, then the operations above in the written order |
| `m.remove(k)`, `m.replace(k,v)` | Use Optional for the old value. Convert to another union by taking the present value or ending the empty Optional. See §8. |
| `pop` | `poplast` of the runtime: `None` if it is empty, else `pop()`. If the result is another union than `Optional` of the element, the test is written, with the conversion of the element on one side. |
| `remove(i)` | the check, then `pop(i)`, which moves the later elements down |
| `exchange(i, j)` | For arrays, lists and slices, `exchangeat` checks both indices and uses `swap_elements` on the span when the indices differ. |
| `replace` of a place | `exchangeplace` of the runtime: takes the value and writes the new one. No loan is stored for it. |
| `clear` and shrinking `resize` | commit the new length before ending removed values. Preserve capacity. Drain detached claims in reverse through the supplied range and failures |
| larger `resize` | copies of the third input with the copy function of the type |
| `part`, `partToChange` | a full view, or a checked span from `partfrom` with one limit and `partof` with two. The view preserves access. |
| an array or a list as a slice | `viewarray`, `viewlist` of the runtime, with the access of the place |
| subscript | `checkindex` for Below, inclusive helper for Through, before the access. Apply shared part 0, Bound to fails, acknowledged and the test build. |

For UnpackList read pattern(body, id) once. Clip intervals to the original count. Use each supplied destination, including the open last interval. Keep named positions in source order.

Use the saved index after the check. Use a checked native subscript. Only the explicitly acknowledged index outside test mode reaches the separate helper of [lowering §7](../lowering.md#7-checked-collection-access-and-presence-7-8-11-12-22-25). A current Element position projects directly from the same base. Indexing elsewhere retains its own check. Evaluate range limits before lending a Span. Use shared part 0, Part and PartToChange for the defaults and order of faults.

**Prefix storage.** `emit/slots/append` consumes `prefix(write)`. Index each step once by operation id. Follow Direct to its producer. Arm names a store by Choose id and side. During ordinary emission fill the common prepared slot on the executed side only. Share a build after a choice. Preserve the tag or absence of each Widen. Keep a destination through the exact address dependencies in its uses. This index replaces all inspection of neighboring statements.

For `xs=[...xs,x]` read `canGive` on the first copying append. Keep the original occupied through all operand and length checks. Save suffix inputs in fill order under their normal owners. A failed suffix cannot take the prefix. At Replace with permission, use the destination for the prefix and matching disposal only. Grow unique storage geometrically and append each saved run once. Retain every other end and flag change through Install.

**Cost (shared part 0, Capacity and cost).** With `canGive` and shared backing, copy once into private storage at Replace and append the saved inputs. Keep that storage unique until shared again. Existing views stay valid. Count linear work only for permitted chains. Without permission execute ordinary list builds and `builtAppend` copies where written. For fresh storage with a sole leading spread use exact final capacity, adding the supplied extra count once in a wide sum.

For `xs=[...xs,...xs.slice(1)]` read the old suffix into independent storage or build a fresh list. A reserve can invalidate a view. Use a bulk move only on disjoint storage with a trivial move and initialized source. Mojo 1.3 has no consuming `extend` for an array. For this case use one typed `unsafe_memcpy` when the move is trivial and the type supports uninitialized list growth (`Deinitable`). The block operation grows the length by the source count and fills the whole tail before anything else can run. The test compares a 100 MB byte spread to a hand-written allocation and memcpy under the limit of part 8, checks a slice and a move, and keeps the strings of a copy after the source changes.

- Separate logical length from native reserve. Check the prospective count in a wider integer before mutation (§12).
- A `Slice` in a slot is the view itself, never the address of a variable with a view. Preserve the visible bounds, backing, element access and entire checked interval. A call-only span cannot implement a longer interval. For `hold(xs.slice(i,j))` keep the actual range and its backing to the last permitted use even when the callee keeps the view. The call consumes no copy of the list.
- The checks are ours and do not depend on Mojo, because the option `ASSERT=none` belongs to the user and removes those of Mojo (P20).

## 7. Text and positions

Search a borrowed span of UTF-8 bytes with the origin of the input. Do not retain that span in a match.

Use Mojo `String` throughout. The scalar iterator keeps a private byte cursor (part 4 §9).

| Operation | Form |
| --- | --- |
| `===`, `compare`, `contains`, `startsWith`, `endsWith`, `find` | comparison of bytes. The order of UTF-8 bytes is that of the characters. |
| `join` on a list of texts | Call `String.join` on the separator with the borrowed span of texts, without copying them into a second list. |
| `Join` | form parts once at the supplied cuts. Use the prefix rule below for repeated growth |
| `trim`, `upper`, `lower` | runtime with shared part 24, Tables of Unicode |
|`split`, `replaceAll` with a text, `toBytes`, `fromCode`, `parse`|Runtime implementations of shared part 0, Results and Language faults.|
| `fromBytes` | Decode once with the standard checked constructor. See [lowering §28](../lowering.md#28-text-ranges-and-foreign-bytes-19-20). |
| `isEmpty`, `byteCount` | the count of bytes that `String` has |
| `characterCount` | one pass that counts the bytes that begin a character |
| `slice(p)`, `slice(p, q)` | Check the positions, then make a new `String` of these bytes. Inline the standard byte range operation from lowering §28. Retain both text checks and the order check. |

**Text growth.** Follow §6 at each Write. In `s=s+(p?part():".")` save only the chosen suffix. Check lengths at the original cuts. Retain required inputs through suspension. A failing `part` leaves `s` intact. With `canGive` use `s += suffix` only at Replace. Test uniqueness there, counting all retained copies. Grow geometrically or detach once. Without permission emit ordinary Copy and Join at native cost.

`lower` of Mojo makes `ασ` of `ΑΣ`, where Unicode has `ας`, and `strip` leaves white space outside ASCII (P4). So these three are functions of the runtime.

For `s=s+s` perform the second read at its checked cut. Take `canGive` as supplied. Never infer it from that read.

**`Position`** has the text and the offset in bytes. A position is at a character boundary. Before the end of a valid text, the first byte alone gives the width of that character. `nextplace`, `offset16` and `place16` use that width. Only a four-byte character takes two units of UTF-16, and the offset between those units gives no position. Reading the code still decodes the character. A position of an unequal text fails with the fault of the language. Mojo `String` equality checks the two lengths and accepts the same address immediately. At equal lengths but different addresses it compares the bytes.

| Operation | Form in `runtime/text/position` or the typed text writer |
| --- | --- |
| `start`, `end` | the text with the offset 0 or its count of bytes |
| `find`, `findLast` | Use `String.find` with the starting byte for a forward search. Inline the conversion of its result into an optional position so that a following slice can see its text. Check the starting position first when supplied. Search backward for `findLast`. Both give a position or `None`. |
| `after(b)` | comparison of the bytes at the offset; the position behind them or `None` |
| `next`, `previous` | the offset moves by the bytes of one character; `None` at the end or the start |
| `code` | the character at the offset, or `None` at the end |
| `offset16`, `at16` | a count from the beginning of the text |
| `offset8` | Check `ownplace` at the original call first. Return the stored byte index as a `UInt32`. |
| `at8` | At a UTF-8 boundary return the original string and its byte index as an optional position. Else return absence. |

For shared part 18 the typed writer uses
`StringSpan.is_codepoint_boundary` on the existing text and the
index converted to `Int`. On the supported 64-bit targets this
conversion preserves every `UInt32`. The pinned library accepts
both ends and rejects a continuation byte or an index past the end.
Read no byte before checking the bound. Neither operation counts
characters, allocates an index or copies the bytes. Keep evaluation
and the checked failure edge of `offset8` at the call. In `a😀b`
test 0, 1, 5 and 6, absence at 2, 3, 4 and past the end, a different
text and a distinct equal text.

Keep the backing through every position use. Implement the origin check of shared part 24, Runtime checks. Test both slice origins before order.

**Numeric text.** Implement Join and Parse from shared part 0, Results in `number_text`. Scan bytes with a checked accumulator. For floating widths compare decimal digits with exact halfway boundaries in the requested domain. Keep sign and a sticky bit separately. Use the same interval arithmetic to print the shortest decimal. Never pass half widths through a rounded decimal of another format.

## 8. Maps and sets

`OrderedMap[K, V]` keeps parallel lists of keys, values and hashes in insertion order. A table maps hash probes to entry positions. A set uses `Present` as its value.

Keep the low 32 bits of each hash. These cover the table index. A matching hash always needs a key comparison. The number of rows, including gaps, is the number of occupied table slots because a probe skips removed slots.

When the columns of a map without gaps have to grow and its table is at least half full, grow the table with them. This keeps probes short while filling the map. A cached hash occupies four bytes per row. With power-of-two growth the saving covers the extra table slots. An explicit reservation keeps the three-quarter limit and need not round its columns to powers of two.

- `Find` probes once and retains the entry position for projection. `builtGet` probes once and returns an independent native copy on hit or absence on miss. In `const v=m.get("k"); m.clear(); return v;` no loan survives the call.
- Map and set insertion hash the key once. A probe skips removed slots. On a hit return the live row already read for comparison. Use that row directly without fetching it again from the table. On a miss return the free slot. Install a new row at that slot unless the table needs rebuilding. When rebuilding, compact before appending so that a gap can supply storage for the new row. Grow the columns before the table to keep their peak allocations apart. A rebuild places all rows, including the new one, from their saved hashes.
- Removal leaves a gap. Adding a new key rebuilds the table when over half the entries are gaps or the next insertion would take occupancy above three quarters. A rebuild, including one for a larger reservation, closes all gaps in order.
- For builtReplace and builtPut use shared part 0, Steps of built-in calls. On a hit keep the stored key and end the incoming duplicate. Transfer the old value on replacement. Set operations reuse the same probes. Reserve room in both columns and table.
- The entry index preserves insertion order. In `m.set(a,x); m.set(b,y); m.set(a,z)` iterate a then b. Remove a and reinsert it to get b then a. `find` followed by an update at the found index keeps the row in place. Preserve average constant lookup, insertion and removal cost with the load and gap limits above. An ordered table alone gives no bound on accumulated gaps.
- `Find` uses a native `Int` wide enough for all UInt32 indices and missing entries. Use the same width for table positions and traversal. Convert the hash to Int before masking. Keep hashes separate from positions. `builtFound` tests presence. Use the same present row for both EntryStep projections (part 4 §9). Key hashing must agree with the equality of the closed key type.
- `builtPut` keeps the incoming value and a loan of the selected optional while its old payload is detached. Finish installation in EndRemaining on either route. For clear retain the allocation while draining detached entries. Reserve room before committing a new row. Part 3 §9 supplies stepped release. Clearing preserves list and map capacity through success and failure. Refill to the previous count needs no growth.

`Dict` preserves insertion order but leaves gaps after removal (P9). The table measures two hand-written probes. The prototype stores entries together. The runtime uses parallel lists, so these times describe the probes only.

| 100,000 text keys, ns per entry (P9, two CPUs) | `Dict` in `P9_s5` | Prototype in `P9_s6` |
| --- | ---: | ---: |
| add | 53 to 61 | 63 to 76 |
| find | 12 to 13 | 13 to 14 |
| remove 99 of 100 | 12 | 20 to 24 |
| loop over the 1,000 that are left | 54 to 55 | 0.6 to 1.2 |
| add one and remove the oldest, 10 in the map | 40 | 13 |

## 9. Shared, Weak, Atomic and Mutex

**Shared and Weak.** Keep strong and weak counts beside the payload. Use the upgrade and last-owner rule of shared part 0, Results. The strong owners retain one weak claim through payload cleanup, even if it fails. This keeps the block alive when the last explicit Weak is itself a field. P23 exercises a concurrent upgrade.

Use shared part 24, Structure. Choose plain counts unless the payload may cross. Otherwise use atomic counts. Copy with a single increment, relaxed fetch_add for a shared counter. A previous count of zero is a compiler defect. Promotion alone must test for zero before incrementing, using compare_exchange on the shared counter. Abort at a previous count of 0x80000000 or above in either operation. The upper half leaves room for concurrent increments before the process stops. Preserve the checked last strong end in either case.

**Recursive payloads.** Type a handle as a pointer without instantiating its payload inline. Require the native move trait only when actually moving the payload. A lock, map and counted block must support the selected release of each contained value.

`ArcPointer.deinit_with` cannot propagate a typed cleanup failure. The runtime block holds the counts while the selected release executes, including on error.

**Atomic.** Read SharedOwners.reached on the atomic type. For an unexposed type use a private scalar cell in program order. Otherwise use Mojo `Atomic[T]` with default ordering. Restrict `lendstate` to these atomic and mutex representations ([part 3](03-loans-and-releases.md#5-rules-for-loans), G2, P29).

**`Mutex`.** Select one gate for each payload T. Use the exposed gate if SharedOwners.reached holds for either Mutex<T> or Guard<T> among the selected types. Both spellings use this one result. An exported guard needs the exposed gate even when the program has no mutex of its type. Check both that case and a local mutex with the same payload as an exported guard. Use a local cell with a busy bit for an unexposed type. On both paths use explicit `ref self` for gate updates, including the slow path. An implicit read receiver may be passed by value or marked readonly in LLVM. Check the writes across two read aliases and after release. Test reentry before granting a guard and clear on unlock even on failure. For an exposed type use the standard sleeping lock with its native origin-bound guard. Check the current thread before locking (P15). A second attempt by the same thread must fail at once. Record the thread on acquisition and clear it before release. Keep the lock stationary until the last waiter or guard ends. The end of the payload retains its own failure, access and transfer rules. No typed payload or direct system mutex representation crosses the [host boundary](../lowering.md#8-host-runtime-boundary-21-27-28).

A truth value in an `Atomic` is a `UInt8`, because Mojo changes only numbers in one step.

## 10. Copies

`copies(type)` answers explicit copyability. Each Copy already has permission for the actual value. This backend decides only how:

| Value | Copy |
| --- | --- |
| numbers, truth values, loans for reading | the bits |
| texts, positions, `Shared`, `Weak`, `RegExp`, `Unknown` | the copy of Mojo or the runtime, retaining shared storage when present |
| class, record | the copy that Mojo makes from those of the fields |
| union with a tag | the words and tag, then the copy of the active arm only if needed |

`Program.copies` governs copies in Tsonic. Mojo can derive a fieldwise `Copyable` implementation. A struct that can occupy static storage also needs that trait. At a native call, `selection/arguments` checks the trait of the actual representation. That check cannot authorize another source copy. Section 4 specifies the explicit and implicit conventions for tagged unions.

## 11. Constants

| Constant | Where it is | Loan of it |
| --- | --- | --- |
| number, truth value, `null` | written in place | the value. If the original supplies a later read, bind the scalar by value. A module constant such as `afterOperation` has no native origin for a `ref` |
| text | native literal for an immediate value | stable loop storage for a lent constant |
| array, class, record, union that has only numbers inside | a `comptime` value of the module, in static memory through `global_constant` | a pointer to there (P28) |
| every other one: a pattern, a list, or one with a text or a list inside | in a block that the loop of the thread keeps | a pointer to there (P28) |

- `global_constant` takes only types whose copy is one of the bits, so no `String` and no `List` (P28). A tagged union with a non-scalar arm still uses the union representation for loans. It and the types containing it stay out of static storage even when all the payloads copy as bits.
- Keep addressed nonstatic constants in the native loop, giving their loans a stable home regardless of result path. Use the source identity and closed type as key. The module spelling of a literal alone is `StaticString`.
- **The last row.** Mojo has no variables outside of functions. The [loop](05-tasks-and-threads.md#5-the-loop-of-a-thread) has a place for each of these constants. `loop.keep(k, make)` makes the value at the first use, where `make` is the function with the name of the constant and `k` its number among the constants that the loop keeps, and gives a loan of it, and the end of the loop releases it, after the states of the libraries. So a table of texts is made once, and a loan of a row can leave the function that found it. A function that reaches such a constant gets the loop as an input.
- `layout/constant` decides the row by the type and not by the value: `null` of the type `string | null` is in the last row, because `global_constant` looks at the type too.
- If the constant is taken and not lent, a new value is made in place. A constant without a name in the source, such as `comptime(names())` as an input, gets one in the module that lends it. If it belongs to the last row, that is the name of the function that makes it.
- Match each Constant tag. Scalar reconstructs domain bits. Text uses a literal. Pattern uses the common reader. Absence selects the empty arm. Aggregate supplies ordered components. FilledArray uses `changed` on a zero array with the ordered changes. Callable selects its instance or external and an empty environment. A named module constant keeps its declaration and owner for naming.
- A literal pattern points to a static table. Its `RegExp` value can be kept by the loop when lent, including an unnamed constant. See [part 4](04-functions.md#13-regular-expressions).

## 12. Sizes

- Use native `Int` for storage positions. Before a collection length exceeds UInt32.max, terminate as in shared part 0, Level and assumptions. Use `runtime/collections/list.checkedcount` on the wide sum before growth, including spreads and table insertions. Table capacity itself can exceed the maximum count. No wrap, catch, or extra release. Compact a map before a gap alone would make an otherwise valid index unrepresentable.
- `emit/types/variant` gives `runtime/storage/arm.unionwords` the stored arm types. Mojo uses `size_of` at compile time to fit the largest arm in at least one 64-bit word.

## 13. Tests

| Proof | Group |
| --- | --- |
| each test program under `test/runtime` at `-O3` and with the [host memory check](08-tests.md#memory-checks) | runtime |
| each row of section 2; classes that contain each other; copies of a union after an arm was excluded, and copies of a class with a loan | cases |
| loans of module text and constants in a loop, and an unnamed list constant lent twice | cases `loans/choices/constant-choices` and shared application `foreign` |
| `exchange` with equal and different positions for arrays, lists and slices | cases `lists/exchange` and runtime `values` |
| scalar traversal, text positions, keys and exact faults under shared part 0, Results | cases |
| instances of one class and of one function that differ only in a type; constructors and methods whose inputs are equal in Mojo; a `typefn` over the types of numbers; `F<_>` with a class and with a list | cases: `generics`, `classes` |
| lists and maps against programs by hand | cost |
| owners, weak owners and locks, including eight jobs and a separate run with the thread checker | runtime `shared` |

Check singleton union substitutions with and without absence, invalid tags, aligned native arms, repeated field ids, growth from the same list, and an intervening failing end. Verify retained capacity after both successful and failing recursive clear. Check repeated eligible text extension for linear total work.

### Integer magnitude for BFloat16

Select the unsigned data type before forming the working scalar Word.
Construct Word from the unsigned magnitude before rounding. Word is
UInt128 for a 128-bit input and UInt64 for every narrower input. This preserves every bit
of the magnitude, including the magnitude of a signed minimum.
Apply the sign separately after rounding as before.
