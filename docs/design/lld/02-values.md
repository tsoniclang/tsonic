# 2. Values

How each closed type is represented in Mojo. `layout` decides it once for the whole program, and `emit` asks it. Loans in values are in [part 3](03-loans-and-releases.md), function values and interface values in [part 4](04-functions.md), tasks and sequences in [part 5](05-tasks-and-threads.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/shape`, `emit/types/typing` | the simple names and the assembled Mojo types | |
| `layout/class` | field order and the name for the empty field | writing a struct |
| `layout/union` | optional or tagged form, arm tags and scalar unions | word count and tests |
| `layout/box` | which recursive arms need a block | |
| `layout/thread` | atomic or plain counts for each `Shared` | whether a value may go to another thread |
| `layout/constant` | where a constant is: in place, in static memory, or kept by the loop | its text |
| `layout/layout` | the answers of all files of the folder | |
| `emit/types/struct`, `emit/types/variant` | class and record structs, then tagged unions and their methods | layouts |
| `emit/operations/build`, `emit/values/array`, `emit/values/constant` | making objects, arrays and constants | |
| `emit/values/union` | tests of arms and loan conversions | the copy constructors in `emit/types/variant` |
| `emit/operations/list`, `emit/operations/map`, `emit/values/text`, `emit/values/unknown`, `emit/values/shared` | the operations of each type as calls | how they work |
| `runtime/collections`, `runtime/text`, `runtime/numbers/number_text`, `runtime/sharing`, `runtime/storage/unknown` | how they work | types of a program |

## 2. The form of each type

| Tsonic | Mojo | By hand |
| --- | --- | --- |
| `int8` … `uint64`, `float16`, `bfloat16`, `float32`, `float64` | `Int8` … `UInt64`, `Float16`, `BFloat16`, `Float32`, `Float64` | the same |
| `boolean` | `Bool` | the same |
| `Index<N>` | `UInt32`, also for a constant index whose bits are those of an unsigned number | the same |
| `string` | `String`: UTF-8, 24 bytes in place, long texts shared with an atomic count | the same |
| `Position` | a struct with a `String` and an `Int` | an `Int` |
| class, also with `@reference`; record | a struct in place | the same |
| `T[N]` | `Array[T, N]` in place | the same |
| `T[]` | `List[T]` | the same |
| `Slice<T>` | `Span[T, wildcard]` | `Span[T, origin]` |
| `Map<K, V>`, `Set<K>` | `OrderedMap[K, V]` and `OrderedMap[K, Present]` | `Dict[K, V]`, `Set[K]` |
| `T \| null` | `Optional` of the stored arm, including its box if required | the same |
| other unions | a struct with words and a tag | `Variant` |
| function | dispatch number and environment pointer. A read loan copies both fields. | a closure parameter or the same |
| interface | dispatch number and object pointer. Add an element count if the interface can hold a slice. A read loan copies these fields. | a trait parameter or the same |
| `null` alone | `NoneType`. A slot of this type has no variable. | the same |
| `void` as a result | no result | the same |
| `never` | `Never`. A call that gives it ends its block. An empty container can name this type. A checked read keeps its checks and has no value to copy. A lookup with result `never \| null` evaluates the lookup and gives only `None`. | the same |
| loan for reading of a number, a truth value, or a union of only these | the value | the same |
| loan for reading of another union | the union of the loans of its arms ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | a reference |
| any other loan as an input | a reference | the same |
| any other loan in a value or as a result | `Pointer[T, wildcard]` | `Pointer[T, origin]` |
| `Shared<T>`, `Weak<T>` | a pointer to a block with two counts and the value | `ArcPointer[T]` |
| `Atomic<T>` | `Atomic[T]` | the same |
| `Mutex<T>`, guard | the thread that has the lock beside the value; a pointer to it | the same |
| `Task<T>`, `Sequence<T>`, `AsyncSequence<T>` | a handle to a frame in a block. A task returning `void` uses `Base[NoneType]`. | an iterator struct |
| `RegExp`, `Match` | structs of the runtime ([part 4](04-functions.md#13-regular-expressions)) | |
| `Error` | `Failure` with text, source place and listener status | `Error` |
| `Unknown` | a struct of the runtime with a tag | |
| a type of a Mojo library | that type. It has no visible fields in Tsonic, which says nothing about its contents. | the same |

Each closed instance gets its own struct or function. Only origin parameters remain. [P12](../measurements.md) compares this with Mojo specialization on generated programs.

## 3. Classes and records

- **Fields** have the written order in a class. In a record they have the order of `RecordLayout`, which is sorted by name.
- **A record** is a struct like a class. One closed record type has one struct, whatever modules use it, and it stands in `tsonic_types.mojo`. Two records of the same type are therefore the same type in Mojo. The structs of a class and of a record have no functions of the program except constructors: a method is a function of its module, whose first input is the object.
- **An object of a `@reference` class** is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move.
- **A class without fields** has one byte, because otherwise two objects could have the same address.
- **Construction.** A constructor of the program is an `__init__` of the struct, and its body assigns `self.x` one by one. Mojo follows which are filled, also if the constructor fails between two of them (P9). Outside of `__init__` Mojo refuses a struct whose fields are filled one by one. In core this happens only for a written record and for an object without a constructor, and there nothing stands between the writes. So `Begin`, its writes and `Complete` become one call of the constructor that takes every field by name: `Point(x=1, y=2)`. Core has computed all values before `Begin`, so nothing can come between them. Outside a constructor `emit/slots/literal` checks that each `Begin` has exactly the field writes of that object and then its `Complete`. It records the field ids in written order. Each write uses its field and the call uses the same run of fields, including an empty run. A different shape is a compiler error.
- A constructor that assembles a constant from its fields takes all of them by value. A constant cannot store a loan. The type can still need an origin parameter, for example when an optional callback is absent.
- **Several constructors.** Each is an instance with its own number. Mojo chooses an `__init__` by the types and the names of its inputs, and two of ours can have equal inputs in Mojo: two enums, or a loan and a copy of a number. So the first one is `__init__(out self, …)`, and every further one gets a first input that only names it: `__init__(out self, which: Which[1], …)`, called as `Point(Which[1](), …)`. `Which` has no fields and costs nothing. A constant has the values of all fields and not the inputs of a constructor. So a class with constructors that has constants gets one more, `__init__(out self, which: Which[n], var x: …, var y: …)`, which takes every field. Two methods or static functions with one name are functions of the module with a number in their name, like every other pair of functions.

- **A struct with loans** has parameters for their origins ([part 3](03-loans-and-releases.md#2-the-forms-of-a-loan)). A function of the program gets such an object with the wildcards. So a constructor names them too, `def __init__(out self: View_1[Read], …)`, and a hook that `release` calls gets the object through a pointer to this type.

**A type that contains itself** does so through an arm of a union, as in `@reference class Node { next: Node | null; … }`. The shared compiler refuses this for a class without `@reference` (SIG06). Without a union no such object could be made. So a type that can contain itself in place, through fields, records, arrays and unions, is in a block with one owner where it is an arm: `Box[T]` of `runtime/sharing/block`. `layout/box` finds these types. The rule is about the arm and not about the union, so a value keeps its form when its union gets wider. `Node | null` is `Optional[Box[Node]]` everywhere, in a field, a variable and a list, and a loan for change of it is a pointer like every other. By hand it would be `Optional[OwnedPointer[Node]]`, with the same block and the same 16 bytes (P9).

## 4. Absence and unions

Copy the common prefix of the word arrays with equal-length spans. Leave the rest zero. For an optional tested at the same place, use value or take according to whether the payload is borrowed or moved. Keep an emptied owner empty through its final release.

**Absence.** `Optional[T]` keeps absence inside the value for `String`, `List`, `Span` and pointers, so `string | null` has 24 bytes like `string`. `int32 | null` has 8 bytes. `null` inside `null` cannot exist in Tsonic. `Unknown | null` is an `Optional` of the struct for `Unknown`, so the two empty states stay apart.

**Other unions.**

    struct Union_1(Movable):
        var words: Array[UInt64, unionwords[Rect, String]()]
        var tag: UInt32

        def __init__(out self, parts: UnionParts[_]): …
        def open(deinit self) -> UnionParts[…]: …
        def lent(self) -> UnionLoan[Read]: …
        def __deinit__(deinit self): …

- **The tag** is zero for absence. Other arms use one plus the type index throughout the program. `A | B` and `A | B | null` have separate generated structs with the same tags for `A` and `B`.
- The tag is a `UInt32` for every union. The words are aligned to 8 bytes, so a smaller number would save nothing.
- `UnionParts` of `runtime/storage/arm` is a value on its way into a union: words and a tag. `armof(value, tag)` makes it from one arm, `maybearm` from `T | null`, `noarm` from `null`, and `open` from another union. One constructor takes these parts. The other constructors copy an owned union or a loan. In each operation on the tag, `emit/types/variant` writes a single chain of mutually exclusive tests. The release, including a release by steps, tests only arms with something to end. A box and a planned release always count.
- `Widen` of an owned value is `Union_2(armof(x^, 7))` or `Union_2(x^.open())`. After a test the destination can have fewer arms, also only `T | null`: `optionalof[T](x^.open(), 7)`. The shared compiler uses a write for identical types. Two different optional types can share only absence, which a test has already selected before the conversion. `Widen` of a loan is in [part 3](03-loans-and-releases.md#4-loans-that-can-be-missing).
- **From a value that is only `null`** a union needs nothing. What gave it, such as a call of a function whose result is `null`, still runs: it is a statement of its own at its place, and the union is `None` or `noarm`.
- A union of only numbers and truth values has the trait `ImplicitlyCopyable`, because its bits are the whole value.
- **A test** is `x is not None` or a comparison of the tag. A test with several arms, such as `has<{ name: string }>(x)`, compares the tag with each of them. Combine the equalities with `or`. For example, Mojo 1.3.0 at `-O3` on Linux x86-64 compiles the three `UInt32` tests for 4, 5 and 6 to a single unsigned range check, `tag - 4 < 3`.

| Other form | Why it is not used |
| --- | --- |
| `Variant` of Mojo | It has the same size, 32 bytes for `String \| int32` (P9). But it chooses the arm by its type, offers no test for several arms at once, and its tag is the position in its own list of types, so it changes when a union gets wider. |
| `union` and `enum` of Mojo 1.3.0 | An arm that cannot be copied cannot be moved out (P9). The release notes of 1.3.0 call the layout of a `union` unstable. |

**A field that several members have** (`SharedStep`) is one branch on the tag for each read or for each loan, and the loan then has the address of the field. If all members that are left have the field at the same address, the branches are equal and the optimizer of Mojo can join them. Our code does not compute offsets for this.

**Copying after a test.** A `Copy` can name the whole union although `is` has excluded some arms. The tag and the form of the whole union stay.

- A copy is permitted only for the arms that remain after the test. A class with a loan for change has no copy. The checked program has already excluded these arms before the copy runs. A tag contradicting that proof is an internal error. No fallback to the original owner is permitted.
- For an owned union, copy the words and tag once. An unboxed arm whose value consists of its bits and has no planned release needs no test. Layout propagates this property through all fields in place, including nested tagged unions. The additional restrictions on constants in section 11 do not apply to an ordinary copy. If all arms are like this, Mojo supplies the whole `Copyable` copy. A union of scalars needs the implicit convention. Mojo cannot synthesize an implicit copy of `Array[UInt64, N]`, so write only those two assignments for this convention. Otherwise replace the active payload in the new words with its own copy whenever it needs one. The raw words are storage and never a second owner. Loans for reading stay loans, including a loan of a list. An owned `Shared` gets one more owner.
- A loan carries a number or a pointer in place of the owned words. Read the active arm only. From a pointer to a value consisting of bits, copy exactly its size, including for a value smaller than one word. Use the copy of the arm for other owned values.
- For an `Optional` the test comes first, and absence touches no payload.

## 5. Fixed arrays

Use the closed extent in the program as the integer parameter of `Array`. No call remains to obtain the size. Check the generated source for this property. The shared cases cover evaluation, fitting and diagnostics. For an extent from a class constant, read the number on the specialized field or signature. No table of constants indexed by class arguments is needed in the output.

`T[N]` is `Array[T, N]` in place, as the language says. A very large array in a local variable can exhaust the stack. The form does not change for that, because the language promises the place, and the handbook says that a list is the form for large data.

- `ArrayBuild` is a list of its elements in brackets. `ArrayFill` is `Array[T, N]()`: the default value of Mojo is the zero value of the language for numbers, truth values, `Optional` and arrays of them, and it needs no copy of an element.
- An array of planned owners remains an `Array`. `releasearray` takes and ends each element from last to first. A stepped release uses `steparray`.
- An index of the type `Index<N>` needs no check.
- `length` is a constant, and `exchange(i, j)` is that of [section 6](#6-lists-and-slices).

## 6. Lists and slices

A slice is always a loan in the checked program. The emitter gets its type from the form of that loan. A list is `List[T]` of Mojo and a slice is a `Span[T, wildcard]`: a pointer and a count. A list of planned owners is the same `List`, and its release goes through the runtime, because Mojo must not free its elements.

| Operation | Output |
| --- | --- |
| `count` | `UInt32(len(list))` |
| `add`, `reserve` | `append`, `reserve`. When collecting unnamed elements from a pattern, allocate room for the gaps and the remaining tail together. |
| `insert(i, x)` | `insert`. Core has the check `i <= count` before it, with the release of `x`. |
| append of a `Slice<T>` | `appendcopied` of the runtime: `reserve` once for the slice and the second input, the number of single elements that still come. Use `List.extend(view)`. It copies a trivial run in bulk and calls the copy constructor for other elements. |
| append of an owned list or array | the same `reserve`. Use the consuming `List.extend` for a list. For an array move the run in bulk when possible and otherwise move each element. Consume the source storage without ending the transferred elements. |
| a literal with `...`, such as `[a, ...b, c]` | an empty list or one of the first elements, then the operations above in the written order |
| `m.remove(k)`, `m.replace(k, v)` | an `Optional` of the value. For another union it gets a name, and the test is written: `takeoption` on one side, absence on the other. If the value has a planned release, both sides are statements, and the empty side ends the `Optional` with `nothingleft`. |
| `pop` | `poplast` of the runtime: `None` if it is empty, else `pop()`. If the result is another union than `Optional` of the element, the test is written, with the conversion of the element on one side. |
| `remove(i)` | the check, then `pop(i)`, which moves the later elements down |
| `exchange(i, j)` | For arrays, lists and slices, `exchangeat` checks both indices and uses `unsafe_swap_elements` on the span when the indices differ. |
| `replace` of a place | `exchangeplace` of the runtime: takes the value and writes the new one. No loan is stored for it. |
| `clear`, smaller `resize` | elements without a planned release: `clear`, `shrink`. Else the runtime, from the last element to the first. If a release fails, the others still run. A list whose elements are released by steps gives its elements to that release and stays empty. |
| larger `resize` | copies of the third input with the copy function of the type |
| `part`, `partToChange` | a full view, or a checked span from `partfrom` with one limit and `partof` with two. The view preserves access. |
| an array or a list as a slice | `viewarray`, `viewlist` of the runtime, with the access of the place |
| `at[i]` | `checkindex(i, count, place)` when [`Bound.check(test)`](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md) requests it. See the access rule below. |

Evaluate the collection, index and length in program order. Apply `Bound.check(test)` at the specified point. A failing check raises `bounds(place)` before access. Mojo's CPU subscript may terminate the process and cannot report this error. Use the ordinary subscript for in-range fixed literals, guarded destructuring and direct traversal with a captured count. The loop keeps its verified counter and order. For a single host projection identified by [ElementUses.following](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md), bind the checked element at the bound. Pass a view of the same place, the index and the original source position. Compare `Int(i)` to the native length and return the subscript by reference. Consume the nested count there without emitting a separate length. The reference survives the success edge only. Record the original base of that saved pointer in the frame. Use it for [G5](03-loans-and-releases.md) and for separating a result place from calls that read the same variable. Follow fields, subscripts, indices and pointer loads in the inputs of a call. A plain pointer destination has its own origin. Neither the callee nor a standalone projection requires a temporary result. Never evaluate the recorded base again. Keep a separate check for a saved count, a deferred base or an unavailable place. Never read a collection again to recover a length. When a separate `UInt32` count or a proof unavailable to Mojo would leave another check, use `unsafe_get` at that access and state the proof. Device checks follow part 09. Validate both indices of exchange before testing equality.

**Recognizing an extension.** For a list or a text, check the producing operation and the following write once. The operation must be a join or a list addition or append. The write must use a temporary, with no intervening release. Compare the roots and the paths together. Mark the pair only after the checks for that kind of extension.

**Extending a list in its place.** An `add` through a field or a checked element borrows that list directly. In `xs = [...xs, x]` the full slice of `xs` goes into an empty temporary whose only other uses are one `add` or a second spread and the write back. Use the place and operand checks of [section 7](#7-text-and-positions) in `emit/slots/append`. When the prefix has no observable copy or release and the suffix cannot reach it, emit the same `add` at the write, or `List.extend(view)` for a disjoint slice. Trace a whole list or checked slice to a different owned list or independent input. A local view of unknown origin, the list itself or its own slice requires the separate copy. Let `extend` grow the destination geometrically. Reserving its exact next length for each chunk would copy every preceding chunk again. Keep the evaluation of `x` and both selections of the place. An error must leave the destination intact. A different destination, a partial slice, an intervening change or a release keeps the separate list required by common part 17.

The source and the new tail are disjoint. Mojo 1.3 has no consuming `extend` for an array. For this case use one typed `unsafe_memcpy` when the move is trivial and the type supports uninitialized list growth (`Deinitable`). The block operation grows the length by the source count and fills the whole tail before anything else can run. The test compares a 100 MB byte spread to a hand-written allocation and memcpy (at most twice its time), checks a slice and a move, and keeps the strings of a copy after the source changes.

- The capacity of a list and the way in which it grows are those of Mojo.
- A `Slice` in a slot is the view itself, never the address of a variable with a view.
- The checks are ours and do not depend on Mojo, because the option `ASSERT=none` belongs to the user and removes those of Mojo (P20).

## 7. Text and positions

Search a borrowed span of UTF-8 bytes with the origin of the input. Do not retain that span in a match.

**Text** is `String` of Mojo. It is passed by reference, and the last use moves it. P10 compares copying and dropping a long text with a literal. The unit is the byte of UTF-8. `Program` counts units only through the operations `units`, `codeAt` and `width`, which here are the number of bytes, the character at a byte, and the number of bytes that it has.

| Operation | Form |
| --- | --- |
| `===`, `compare`, `contains`, `startsWith`, `endsWith`, `find` | comparison of bytes. The order of UTF-8 bytes is that of the characters. |
| `join` on a list of texts | Call `String.join` on the separator with the borrowed span of texts, without copying them into a second list. |
| `+` and templates (`Join`) | For an extension of a place see below. Otherwise use `join` of the runtime. It measures all parts, takes one block and writes them. Numbers are written into the block without a text of their own. |
| `trim`, `upper`, `lower` | the runtime with the tables of `unicode`: the 25 characters of White_Space, which include U+0085 and not U+FEFF, and the full default case conversion of Unicode 17.0 with the final sigma |
| `split`, `replaceAll` with a text, `toBytes`, `fromBytes`, `fromCode`, `parse` | the runtime. `fromBytes` gives `null` for bytes that are no UTF-8. An empty text to look for fails in `split` and in `replaceAll` with the same fault. |
| `isEmpty`, `byteCount` | the count of bytes that `String` has |
| `characterCount` | one pass that counts the bytes that begin a character |
| `slice(p)`, `slice(p, q)` | Check the positions, then make a new `String` of these bytes. Inline `sliceto` so that a caller that just found both positions can avoid materializing their copies of the text. Retain both text checks and the order check. |

**Extending a text in its place.** In one block, `emit/slots/append` recognizes a copy of the first part of a `Join` and a write of its result back to that place. The root and the path must agree, including the values of any indices. Keep the computations and bounds checks that chose the place. The short mutable loan of `+=` already names it once. This works for a variable, a field, an element and through an exclusive reference such as a capture. Module constants are read-only.

The copy and the join may disappear only when those results have no other use and no intervening operand can reach or change the place. Constants and independent inputs qualify. Two paths from the same owner are independent when they diverge at different owned fields. Follow the temporary loan of the receiver, and decline this proof if either path passes through a further loan or a slice. This also applies to the two lists in section 6. A call must have no route to the place through its arguments, receiver, closure or a live loan. A second use of the place, an unknown effect or a release in the way keeps the ordinary snapshot and join. See common part 18, Joining.

Evaluate all later operands in order before changing the destination, including calls that can fail. At the write emit `place += part` for each suffix, with the usual conversions for numbers and booleans. Mojo grows `String` geometrically and preserves other copies. Reserving the exact length at each write would copy the prefix repeatedly.

`lower` of Mojo makes `ασ` of `ΑΣ`, where Unicode has `ας`, and `strip` leaves white space outside ASCII (P4). So these three are functions of the runtime.

**A narrowed optional on its last read.** For an implicit copy of the whole arm of an owned optional, `emit/slots/variable` asks the common `LoanSources.lastOperations` ([part 0](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/00-core-and-program.md)) for the exact use, including loans. Only a body with a candidate needs this answer. When this is that operation, `emit/operations/transfer` can take the optional and use the same `takeoption` as for an explicit move. This includes a text or a position used to fill a field after reading its code. Keep a copy for an explicit copy, a loan, a capture, an owner with a planned release or a use that is not proved last. Before taking the optional, compute earlier open operands whose reads could otherwise be delayed. Do this also before each enclosing choice up to the scope of the owner. Its earlier operands belong to the outer block. A spare copy uses the original through its reading call. No new release flag is needed. A list or a shared owner passed by an explicit move already takes this path.

A suspension between the write and this read keeps the optional in a field of the task or generator. Taking the whole optional from a `Keep` clears its occupied bit before extracting the arm. Closing the frame then skips the field. If the frame closes at the suspension, the field is still occupied and ends with the frame. A field with a planned release uses a `Space`. Its release list takes the field on cancellation or on the empty arm. After the move the field is absent from the list.

**`Position`** has the text and the offset in bytes. A position is at a character boundary. Before the end of a valid text, the first byte alone gives the width of that character. `nextplace`, `offset16` and `place16` use that width. Only a four-byte character takes two units of UTF-16, and the offset between those units gives no position. Reading the code still decodes the character. A position of an unequal text fails with the fault of the language. Mojo `String` equality checks the two lengths and accepts the same address immediately. At equal lengths but different addresses it compares the bytes.

| Operation | Form, all in `runtime/text/position` |
| --- | --- |
| `start`, `end` | the text with the offset 0 or its count of bytes |
| `find`, `findLast` | Use `String.find` with the starting byte for a forward search. Inline the conversion of its result into an optional position so that a following slice can see its text. Check the starting position first when supplied. Search backward for `findLast`. Both give a position or `None`. |
| `after(b)` | comparison of the bytes at the offset; the position behind them or `None` |
| `next`, `previous` | the offset moves by the bytes of one character; `None` at the end or the start |
| `code` | the character at the offset, or `None` at the end |
| `offset16`, `at16` | a count from the beginning of the text |

The specification allows a backend to leave out the check, or to store the offset alone, where the compiler knows the text. `Program` gives no such answer (part 24, section 10), and the check always stands.

**Numbers as text.** The language fixes the text of an interpolated number so that constants are independent of the compiler host. This contract does not change a native library's own formatting. Integers are those of Mojo. A float has the shortest digits that give the same number again, in the notation of [part 18 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/18-text-and-maps.md): `1e+21`, `100000000000000000000`, `1e-7`, `100`. For 32 and 64 bits Mojo finds the same digits and writes them as `1e+21`, `1e+20`, `1e-07`, `100.0` (P4). `number_text` takes the digits and writes the notation itself.

For `float16` and `bfloat16`, `number_text` compares decimal digits against the exact halfway points between neighbors. At a tie the result with an even last bit wins. Printing takes the first digit count with a candidate inside that interval, choosing the nearest candidate and then an even final digit. Parsing uses the same halfway points. A boundary needs fewer than 100 significant decimal digits, since even the smallest spacing for `bfloat16` is 2⁻¹³³ and its significand has eight bits. Later nonzero digits only distinguish a strict inequality from a tie. The sign is kept separately, including the sign of zero.

## 8. Maps and sets

`OrderedMap[K, V]` keeps parallel lists of keys, values and hashes in insertion order. A table maps hash probes to entry positions. A set uses `Present` as its value.

Keep the low 32 bits of each hash. These cover the table index. A matching hash always needs a key comparison. The number of rows, including gaps, is the number of occupied table slots because a probe skips removed slots.

When the columns of a map without gaps have to grow and its table is at least half full, grow the table with them. This keeps probes short while filling the map. A cached hash occupies four bytes per row. With power-of-two growth the saving covers the extra table slots. An explicit reservation keeps the three-quarter limit and need not round its columns to powers of two.

- `Find` is one search and gives the position of the entry or none. The step to the value uses the position, so there is no second search.
- Map and set insertion hash the key once. A probe skips removed slots and returns either a match or the first free slot. Install a new row at that slot unless the table needs rebuilding. When rebuilding, compact before appending so that a gap can supply storage for the new row. Grow the columns before the table to keep their peak allocations apart. A rebuild places all rows, including the new one, from their saved hashes.
- Removal leaves a gap. Adding a new key rebuilds the table when over half the entries are gaps or the next insertion would take occupancy above three quarters. A rebuild, including one for a larger reservation, closes all gaps in order.
- `replace`, and `remove` of a map, give the old value by a move, or `None`. `add` and `remove` of a set say whether the key is new or was there. `reserve` asks for room in the list and in the table.
- An entry is an `Int32`, less than zero if there is none. `has` tests the result of `Find` with `builtFound`. A borrowed `get` uses `Find` and a choice between a loan of the entry and a loan of `null`. A copying `get` uses `getcopy`. The common compiler rules out `get`, `remove` and `replace` when the value type itself admits `null`.
- `set` installs the new value before releasing the old one. If the release fails, the new value stays. `clear` releases entries from last to first. Ordinary and planned clears keep storage. A stepped release exchanges the map for an empty one and consumes the old storage.
- Keys are texts, whole numbers and truth values, as part 18 says.

`Dict` preserves insertion order but leaves gaps after removal (P9). The table measures two hand-written probes. The prototype stores entries together. The runtime uses parallel lists, so these times describe the probes only.

| 100,000 text keys, ns per entry (P9, two CPUs) | `Dict` in `P9_s5` | Prototype in `P9_s6` |
| --- | ---: | ---: |
| add | 53 to 61 | 63 to 76 |
| find | 12 to 13 | 13 to 14 |
| remove 99 of 100 | 12 | 20 to 24 |
| loop over the 1,000 that are left | 54 to 55 | 0.6 to 1.2 |
| add one and remove the oldest, 10 in the map | 40 | 13 |

## 9. Shared, Weak, Atomic and Mutex

**`Shared` and `Weak`.** One block: strong count, weak count, value. The step to zero comes first and closes `upgrade`: it adds an owner only if the count is not zero, in one step with the test. Then the cleanup of the value begins, once. An `upgrade` from inside this cleanup gives `null`. All strong owners together hold one weak count, which is given up after the cleanup. So the block lives through it, also if the last explicit `Weak` is inside the value and goes away there. This ran with an upgrade on another thread (P23).

**Recursive payloads.** A field can name `Shared[Mutex[Optional[Node]], False]` while Mojo is still defining `Node`. The shared and weak handles move a pointer. Naming either handle does not require a proof that the payload can move. `Counted`, `Mutex` and `OrderedMap` are movable when their payload is. Each operation that moves the payload requires that proof, including construction and taking the value from a lock. The destructor of a shared handle that takes the payload also requires that Mojo can release it. The rule is the same through several classes, lists and maps.

`ArcPointer` of Mojo is not used, for two reasons. `ArcPointer.deinit_with(f)` releases a value that Mojo does not release by itself, but `f` cannot raise, and a release of the language can fail. Its counts are always atomic (P10). Our counts are atomic unless `Program` proves for the whole program that no owner of this block leaves its thread. That a type is not `Sendable` is no such proof.

**`Atomic`** is `Atomic[T]`. `load` and `store` are sequentially consistent, which is the default of Mojo. Only the counts of `Shared` use weaker orders. `Atomic` of Mojo asks for access for change in `store`, and in the language `a.store(v)` only reads `a`. The function `lendstate` of `runtime/storage/place` gives this access, and it takes only an `Atomic` or a `Mutex` ([part 3](03-loans-and-releases.md#5-rules-for-loans), G2; P29).

**`Mutex`.** In `runtime/sharing/mutex` the lock stores the thread that has it (`pthread_self`). A second attempt by the same thread fails at once (P15). On Linux `futex` takes the lock with a single atomic exchange if free. If busy, try briefly, count waiters and sleep in `futex` until the release counter changes. On Darwin `unfair` uses an inline `os_unfair_lock`. Write the owner after locking and clear it before unlocking. The lock's address stays fixed while the owner or any waiter borrows it. A guard is a planned value with a pointer to the mutex. The lock itself owns nothing of the operating system, so Mojo releases a mutex if it can release the value.

A truth value in an `Atomic` is a `UInt8`, because Mojo changes only numbers in one step.

## 10. Copies

`Program.copies(type)` says whether a value may be copied, and a `Copy` in core is the permission. This backend decides only how:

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
| number, truth value, `null` | written in place | the value |
| text | written in place, which makes no block (P10) | in a name before the call. If the loan can leave the function (`LoanFlow`), the text is a constant of the last row. |
| array, class, record, union that has only numbers inside | a `comptime` value of the module, in static memory through `global_constant` | a pointer to there (P28) |
| every other one: a pattern, a list, or one with a text or a list inside | in a block that the loop of the thread keeps | a pointer to there (P28) |

- `global_constant` takes only types whose copy is one of the bits, so no `String` and no `List` (P28). A tagged union with a non-scalar arm still uses the union representation for loans. It and the types containing it stay out of static storage even when all the payloads copy as bits.
- For a local loan of text, give the converted `String` one name in the body before any branch, or a field of the frame of a body that can suspend. The name of a module text by itself has type `StaticString`. Follow `LoanFlow` back from results, fields and outside code to find module texts whose loans can leave. Use the loop for these. A literal passed directly has no origin outside the body.
- **The last row.** Mojo has no variables outside of functions. The [loop](05-tasks-and-threads.md#5-the-loop-of-a-thread) has a place for each of these constants. `loop.keep(k, make)` makes the value at the first use, where `make` is the function with the name of the constant and `k` its number among the constants that the loop keeps, and gives a loan of it, and the end of the loop releases it, after the states of the libraries. So a table of texts is made once, and a loan of a row can leave the function that found it. A function that reaches such a constant gets the loop as an input.
- `layout/constant` decides the row by the type and not by the value: `null` of the type `string | null` is in the last row, because `global_constant` looks at the type too.
- If the constant is taken and not lent, a new value is made in place. A constant without a name in the source, such as `comptime(names())` as an input, gets one in the module that lends it. If it belongs to the last row, that is the name of the function that makes it.
- A filled array whose elements are mostly equal is `changed(Array[T, N](), [positions], [values])`, which Mojo computes at compile time for a constant of a module.
- A constant of the source has its written name.
- A function as a constant, also one made by `code`, is a function value with the empty environment ([part 4](04-functions.md#6-function-values)). The evaluator cannot store a function inside an aggregate constant. A union containing a function is built by the ordinary operations of the program.
- A literal pattern points to a static table. Its `RegExp` value can be kept by the loop when lent, including an unnamed constant. See [part 4](04-functions.md#13-regular-expressions).

## 12. Sizes

- `Int` of Mojo has the width of the platform. Counts of the language are `uint32`. The specification names no error for a list or a text with more elements, and no check is made for it.
- `emit/types/variant` gives `runtime/storage/arm.unionwords` the stored arm types. Mojo uses `size_of` at compile time to fit the largest arm in at least one 64-bit word.

## 13. Tests

| Proof | Group |
| --- | --- |
| each test program under `test/runtime` at `-O3` and with the [host memory check](08-tests.md#memory-checks) | runtime |
| each row of section 2; classes that contain each other; copies of a union after an arm was excluded, and copies of a class with a loan | cases |
| loans of module text and constants in a loop, and an unnamed list constant lent twice | cases `loans/choices/constant-choices` and shared application `foreign` |
| `exchange` with equal and different positions for arrays, lists and slices | cases `lists/exchange` and runtime `values` |
| texts, positions and maps against the tables of part 18 | cases |
| instances of one class and of one function that differ only in a type; constructors and methods whose inputs are equal in Mojo; a `typefn` over the types of numbers; `F<_>` with a class and with a list | cases: `generics`, `classes` |
| lists and maps against programs by hand | cost |
| owners, weak owners and locks, including eight jobs and a separate run with the thread checker | runtime `shared` |
