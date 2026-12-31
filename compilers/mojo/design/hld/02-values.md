# 2. Values

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

How each closed type is represented in Mojo. `layout` decides it once for the whole program, and `emit` asks it. Loans in values are in [part 3](03-loans-and-releases.md), function values and interface values in [part 4](04-functions.md), tasks and sequences in [part 5](05-tasks-and-threads.md).

## Literal evaluation and transfer

    var first = make(seed)
    var second = make(seed + 2)
    var items: Array[Row, 2] = [first^, second^]
    var next = same if done else same + 1

Each array element with an existing temporary stays there until construction. If evaluating a later element fails, cleanup sees the same live owner. An element that still needs evaluation gets its own storage at its evaluation point. A scalar or owned text conditional with just the result assignment in each arm and no suspension uses a native conditional expression. Mojo evaluates only the chosen arm. Keep preparations, deliveries and cleanup inside their own branches when either arm needs statements. A read of text joins the borrowed bytes.

    var production: String = "Interface" if required else "Class" if named else "Parameters"

## Taking ownership from a read

    var message: Optional[String] = String(reason)
    var selected = local.copy() if local is not None else other^

A read-only loan of concrete text uses `StringSpan[o]` on the host.
The same descriptor carries the bytes through an input, local, field,
optional, tagged alternative, capture or result. An element borrowed
from a list or map and a borrowed map key refer to the bytes of the
stored String. A selected copy, clone or transfer to owned storage
produces the String once, at its observation. A mutable loan needs
the original object. A type parameter, device operation or native
interface keeps its declared representation. When such a consumer
requires the original String, retain its address at the supplier.

A named compile-time text becomes a native String at an owned read. Copying the compile-time descriptor alone leaves the wrong type. A coalescing expression whose result remains optional gives the selected container to its destination. Copy it when the source remains live and the result owns its value. A loan stays a loan, and a transfer remains a single transfer. A newly computed owned optional with no other home can move intact to an optional destination even if its content has no release plan.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/shape`, `emit/types/typing` | the simple names and the assembled Mojo types | |
| `layout/class` | field order and member spelling | writing a struct |
| `layout/union` | optional or tagged form, arm tags and scalar unions | word count and tests |
| `layout/box` | where a native payload requires separate storage for size, recursion or alignment | rights or allowed source arms |
| `layout/constant` | literal, static storage or a typed owner | spelling |
| `layout/layout` | the answers of all files of the folder | |
| `emit/types/struct`, `emit/types/variant` | class and record structs, then tagged unions and their methods | layouts |
| `emit/expressions/construction`, `emit/values/array`, `emit/values/constant` | making objects, arrays and constants | |
| `emit/values/union` | tests of arms and loan conversions | the copy constructors in `emit/types/variant` |
| `emit/operations/list`, `emit/values/text` | list, span and string expressions | selected package methods |
| `runtime/collections`, `runtime/text`, `runtime/numbers/number_text` | native primitives | nominal layout |

## 2. The form of each type

**Native origins.** A function or interface descriptor can hold a loan even when its current arm has no environment. Give its layout the required origin and never treat the descriptor as origin-free constant data. Propagate read and change origins through owned and supporting fields and payloads held for delivery. A synchronous sequence keeps only the frame address. An item reaching the caller carries its own origins.

| Tsonic | Mojo | By hand |
| --- | --- | --- |
| Int8, Int16, Int32, Int64, UInt8, UInt16, UInt32, UInt64, Float16, BFloat16, Float32, Float64 | Mojo scalar of that exact name | the same |
| `boolean` | `Bool` | the same |
| `string` | Mojo `String` for storage, `StringSpan` for a proven read (§7) | `String` |
| class, also with `@reference`; record | a struct in place | the same |
| `T[N]` | `Array[T, N]` in place | the same |
| `T[]` | `List[T]` | the same |
| `Slice<T>` | `Span[T, wildcard]` | `Span[T, origin]` |
| `T \| null` | `Optional` of the stored arm, including its box if required | the same |
| tagged scalar unions | a struct with a single typed `Variant` payload | the same |
| other host unions | tag and one typed optional per payload | tagged structure |
| function | tag and typed environment or a direct routine | closure parameter or the same |
| interface | typed receiver for each delivery, with its access and origins | [part 4](04-functions.md#7-interface-values) |
| `null` alone | `NoneType`. A slot of this type has no variable. | the same |
| void | omit the result or use NoneType as a generic payload | the same |
| `never` | `Never`. A call that gives it ends its block. An empty container can name this type. A checked read keeps its checks and has no value to copy. A lookup with result `never \| null` evaluates the lookup and gives only `None`. | the same |
| loan for reading of a number, a truth value, or a union of only these | the value | the same |
| loan for reading of another union | the union of the loans of its arms ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | a reference |
| other input loans | references, except a read input with an inline cell uses the pointer in part 3 §3 | the same |
| saved loan | actual origin or retained backing and coordinates | [part 3](03-loans-and-releases.md) |
| Block, UnsafeCell, Word | [typed carriers](10-machine.md#1-input-and-ownership) with the closed element | the same |
| `Task<T>`, `Sequence<T>`, `AsyncSequence<T>` | handle to a stable frame. A void task uses `Base[NoneType]`. | iterator struct |
| `Error` | `Failure` with text, source place and listener status | `Error` |
| a type of a Mojo library | that type. It has no visible fields in Tsonic, which says nothing about its contents. | the same |

Discriminate by the fields, declarations, values and entry points. A StaticValue becomes a compile-time argument. It never has a runtime slot. Primitive uses the table above, including Absence for null. Read carrier identity only through program.types.carrier. Class and Record use fields in layout order. Union uses §4. InterfaceType and Function use part 4. Each application gets its own native type. Map native Value to an in-place value, Owner to a consuming native resource and Handle to an identity-bearing value using the actual binding. A missing category denotes an ordinary declaration. [P12](../measurements.md) compares specialization costs.

## 3. Classes and records

- **Fields** have the written order in a class. In a record they have the order of `RecordLayout`, which is sorted by name. In the generated struct, `layout/class` prefixes `field_` to `copy`, `release`, `Error`, to names starting with `__` and to names starting with `field_` itself. Thus `copy` and `field_copy` remain distinct from each other and from Mojo’s generated method. Use that spelling also for construction, reads, writes, device fields and release. Preserve the names of native provider fields and source metadata.
- **Trait members.** Mojo 1.3.0 supplies only `copy` as a plain method on Copyable, ImplicitlyCopyable and TrivialRegisterPassable. Movable and Deinitable add no plain methods. Planned adds `release` and the type `Error`. Device mirrors use the same field rule. Other wrappers have their own fields. Stepped and Suspended reserve `step`, Suspended also `drop`. Callback wrappers have `invoke` and `end`, kernels `submit`, and combiners `call` and the type `T`. None of those methods takes a source field name.
- **A record** is a struct like a class. One closed record type has one struct, whatever modules use it, and it stands in `tsonic_types.mojo`. Two records of the same type are therefore the same type in Mojo. The structs of a class and of a record have no functions of the program except constructors: a method is a function of its module, whose first input is the object.
- **An object of a `@reference` class** is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move.
- **A class without fields** has no payload. A distinct allocation or a reference owner supplies identity where the source requires it. Do not compare addresses of empty values to recover identity.
- **Construction.** Read `Constructor(receiver)`. Use the receiver and store order from the storage facts. Generate `def __init__(out self, ...)` with the actual inputs. Use direct assignments for tracked first stores. Deliver self only after the last saved continuation. For a partial object use the supplied actions as in part 3 §7. An ordinary instance returning that class remains a function.
- Outside an initializer, read construction at Begin. Use the returned stores and Complete for a single fieldwise call. Otherwise Begin reserves field storage. Give the stored fields native homes until Complete can transfer them into a fieldwise constructor. Preserve each Install, including repeated writes, and access earlier fields through their homes. At Complete a fieldwise transfer can use `Point(x=x^, y=y^)`. Do not scan for literal patterns.
- A constructor that assembles a constant from its fields takes all of them by value. A constant cannot store a loan. The type can still need an origin parameter, for example when an optional callback is absent.
- **Operations on all fields.** Collect the operations actually needed by a closed type during the existing source-order walk, before naming methods. Retain that walk for the writer. A whole construction, aggregate constant, reassembly after a split or device zero can require the fieldwise initializer. A destructure, owned spread or split can require the consuming method. A type with only source construction and ordinary field reads needs neither. In particular, declaring an unused consuming method can itself violate Mojo's origin rules when several fields borrow the same mutable origin.

```mojo
var row = Row(text)
row.output.write(piece)
```

- **Several constructors.** Each is an instance with its own number. Mojo chooses an `__init__` by the types and the names of its inputs, and two of ours can have equal inputs in Mojo: two enums, or a loan and a copy of a number. So the first one is `__init__(out self, …)`, and every further one gets a first input that only names it: `__init__(out self, which: Which[1], …)`, called as `Point(Which[1](), …)`. `Which` has no fields and costs nothing. A constant has the values of all fields and not the inputs of a constructor. So a class with constructors that has constants gets one more, `__init__(out self, which: Which[n], var x: …, var y: …)`, which takes every field. A construction field by field, such as the one in `clone`, calls it too: `Owner(Which[1](), …)`. Use positions for this explicit initializer because local parameter names may differ from field names. If the order differs, save the inputs in source order before arranging them by field position. Without the first input Mojo would look for a written constructor with these names. Two methods or static functions with one name are functions of the module with a number in their name, like every other pair of functions.

- **A struct with loans** has parameters for their origins ([part 3](03-loans-and-releases.md#2-the-forms-of-a-loan)). A function of the program gets such an object with the wildcards. So a constructor names them too, `def __init__(out self: View_1[Read], …)`, and a hook that `release` calls gets the object through a pointer to this type.

**Recursive layout.** Use inline edges from `Selection.facts.contents`. Break remaining physical cycles with an owned block, e.g. `Optional[Box[Node]]`. Preserve the same arm through widening. Read the optional payload, constant arm and binding path terminal from that same view.

### Empty values

A class or record with no fields has an empty field list. Keep its
nominal type, traits and methods. Use the native fieldwise constructor
when the source has none. Print an empty statement in a body with
no members. Supply zero field arguments at a construction, including
when building an arm of a union. Entering an explicit constructor still
checks the selected output slot. With no fields that step writes
nothing. Constructor effects, failure, cleanup and the selected arm
remain observable.

An object's identity belongs to the source reference owner. Empty
values need no artificial field. Check two empty nominal types in a
union, a constructor with effects and repeated storage in a list. No
union discriminator may depend on the payload's size or address.
## 4. Absence and unions

Read conversion(widen). Use possible and absent to map actual tags. Use the supplied payload. Preserve access and backing. Change never widens. A singleton after substitution has no tag. For `f<K>` with both source arms now K, emit the transfer of K, or of its optional payload if absence remains. Never open a nonexistent union. For surviving unions use the checked arm mapping.

For like word layouts copy only the occupied representation, through equal-length spans, after checking the active tag. Zero unused padding. For different forms move or copy the selected payload into the destination representation. For `if(x!==null) take(move(x))` take a present payload once. Never end the emptied shell as a live arm.

**Absence.** `Optional[T]` keeps absence inside the value for `String`, `List`, `Span` and pointers, so `string | null` has 24 bytes like `string`. `int32 | null` has 8 bytes. `null` inside `null` cannot exist in Tsonic.

Use a native Variant where copying is sufficient and each alternative has a distinct representation. Wrap coincident native alternatives by nominal type. Select only the active arm by its checked correspondence. Host payloads requiring moves or explicit cleanup use [typed fields](02a-alternatives.md). A device value always follows [part 9](09-kernels.md).

- The tag of an arm is zero for absence, otherwise one plus the closed type index of the corresponding arm in the union's REPRESENTATIVE. A union that shares its definition with no other is its own representative. Read the unique payload, resolved constant arm and conversion correspondence from shared structure. Do not identify the payload by position.
- **From a value that is only `null`** a union needs nothing. What gave it, such as a call of a function whose result is `null`, still runs: it is a statement of its own at its place, and the union is `None` or `noarm`.
- A union of only numbers and truth values has the trait `ImplicitlyCopyable`, because its bits are the whole value.
- **A test** is `x is not None` or a comparison of the tag. A test with several arms, such as `has<{ name: string }>(x)`, compares the tag with each of them. Combine the equalities with `or`. For example, Mojo 1.3.0 at `-O3` on Linux x86-64 compiles the three `UInt32` tests for 4, 5 and 6 to a single unsigned range check, `tag - 4 < 3`.

| Other form | Why it is not used |
| --- | --- |
| `union` and `enum` of Mojo 1.3.0 | An arm that cannot be copied cannot be moved out (P9). The release notes of 1.3.0 call the layout of a `union` unstable. |

**A field that several members have** (`SharedStep`) is one branch on the tag for each read or for each loan, and the loan then has the address of the field. If all members that are left have the field at the same address, the branches are equal and the optimizer of Mojo can join them. Our code does not compute offsets for this.

**Copying after a test.** A `Copy` can name the whole union although `is` has excluded some arms. The tag and the form of the whole union stay.

- A copy is permitted only for the arms that remain after the test. A class with a loan for change has no copy. The checked program has already excluded these arms before the copy runs. A tag contradicting that proof is an internal error. No fallback to the original owner is permitted.
- Read and copy only the active permitted alternative. Preserve origins of carried read loans. The presence test precedes projection.
- For an `Optional` the test comes first, and absence touches no payload.

### A value for a place of another type

A value can arrive with another type than its place has: `A` for `A | B`, `A | B | null` for `A | B`, or `A | B` for `A` after a test. One function, `typedInput`, writes this change. Every place that takes a value calls it with the type that arrives and the type of the place.

| Place | Its type |
| --- | --- |
| an input of a function | the input of the selected signature |
| an input that a machine operation stores, such as the value of `xs.push(x)` or `exchange(u, x)` | `MachineTarget.storedInput`. The operation only looks at an input for which this is null |
| a field, an element, a saved operand | the declared type |
| a capture | the type of the selected environment slot |
| the result of a function | the result of the signature. For a task it is the type argument of the result |
| an arm of `?:`, `??`, `&&` and the right side of an update | the type of the whole expression |
| a cast to a type that has an interface as one arm | the interface view first, then the union with it |

- **One arm out of a union.** An owned value is taken apart, and the arm is moved out. For a loan the place of that arm is read. The tag needs no test, because the shared compiler has excluded the other arms.
- **A union that leaves its place.** When the operand of a cast is moved, its place is emptied first, and the new type is formed from the moved value.
- **A choice between two loans.** When one arm is lent for change and the other for reading, the result is a loan for reading.
- **A smaller union for reading** has the same fields under the same names, so its loan is built from the fields of the larger loan.

## 5. Fixed arrays

Use the closed extent in the program as the integer parameter of `Array`. No call remains to obtain the size. Check the generated source for this property. The shared cases cover evaluation, fitting and diagnostics. For an extent from a class constant, read the number on the specialized field or signature. No table of constants indexed by class arguments is needed in the output.

Choose `Array[T, N]` in place for every closed fixed extent, including zero. Only when an empty array closes a storage cycle, use `Array[NoneType, 0]` so Mojo need not lay out an element that cannot exist. This keeps native indexing and fixed-array signatures direct. A very large local can exhaust the native stack. That is a cost of this Mojo choice. The same type has the same layout in a literal, a field, an argument, a result and [unfilled storage](06-libraries.md#8-native-files). For `unsafe(()=>unfilledArray<int32,2>())` write `Array[Int32, 2](uninitialized=True)` in the adapter. A flat growable `int32[]` uses `List[Int32]`.

- Emit a selected array Construct with its closed element type. Use `Array[T,N]()` for Fill when it gives the required zero element. An array without elements is written `[]`, because its element type need not have a zero value. For a nested array use the selected closed zero recursively, including for extent zero.
- An array of planned owners remains an `Array`. `releasearray` takes and ends each element from last to first. A stepped release uses `steparray`.
- Emit the supplied Bound even for a statically typed index when its fields require the check.
- `length` is a constant, and `exchange(i, j)` is that of [section 6](#6-lists-and-slices).

## 6. Lists and slices

A slice is always a loan in the checked program. The emitter gets its type from the form of that loan. A flat list is `List[T]` of Mojo and a slice is a `Span[T, wildcard]`: a pointer and a count. A list of planned owners is the same `List`, and its release goes through the runtime, because Mojo must not free its elements.

[Part 10 §2](10-machine.md#2-actions) specifies the full action set. For Len convert the native length once to UInt32. Push and Insert use checked addition and the native append or insert. An insertion checks its position with `splitcheck` at the bounds point of the call. This stands behind the inputs and before the handoff, so a failure still finds the item with its owner. The native insertion after it cannot fail and stands in no `try`. Append from a slice reserves for the slice and later single elements. AppendOwned uses consuming List.extend for a list and initialized moves for an array. Materialize each literal with its declared element type before moving it into a conditional cell. In `[a,...b,c]` construct the prefix and handle each spread at its own cut.

Pop returns None for an empty list. Remove uses pop(i) after the bound. Translate the returned optional by active arm. Form a Span from the actual place with its original access. Apply defaults at the supplied cuts. The checked operation owns the source failure route even when Mojo has an additional native check.

For Destructure take the ordered parts and rest directly. Keep each PatternCheck at its own sequence position. A consumed list rest owns a list. Clip removed intervals to the original count, shorten at the selected point and end the indicated remaining range once.

A source bound runs at its operation, before any later operand. Use its published check with the build mode. An ordinary access is a Mojo subscript of the saved owner and index, including a proof of range and a device access conditional on a successful device check. A fixed array index outside its static extent must not produce a compile-time error in an untaken arm. Use a runtime integer operand for this case. Do not evaluate the index twice. A current item of the round needs no second projection.

Only a linked `Bound` with explicit acknowledgement in an ordinary build permits the dedicated element helper in `collections/slice.mojo`. The caller promises that this exact saved index is in the view. The helper changes no origin or access and returns just that element. Test builds retain the bound and use the ordinary subscript. The inventory admits the one annotated body only. Check an acknowledged access followed by an ordinary one, and both under test mode.

A range uses the checked endpoints on the same span. Native slicing keeps that span's origin. Exchange first checks both indices, does nothing when equal and otherwise uses `swap_elements`. Read runtime tables, bytes and count-limited columns by subscript. A present optional yields `value()` or `take()`. After moving the payload out of an optional with a required end, assert the container empty when consuming it. Absence still follows the original alternative.

An acknowledged subscript uses `acknowledgedindex` only for its own possible bound failure in ordinary mode. Test mode checks the bound then uses ordinary subscripting. Evaluate the position once in both modes.

**Prefix storage.** Read Event.giveTo at the installation it qualifies. Only the named matching store may reuse the prefix. Keep each AppendRange, precondition and its failure cleanup in evaluation order, including an empty spread and a prefix inside a conditional child. A missing permission always means independent storage.

For `xs=[...xs,x]` keep the current occupant through all operand and length checks. Save suffix inputs before committing a growth. A failed preparation retains the old xs. The form follows the way from the value of the store to the granted list or text:

- **It is the value of the store.** The other parts are evaluated first, and a part that is a call gets a name. Where the store stands, the calls append them, and there is no store:

      xs = [...xs, f(), 4]      var t = f(); appendone(xs, t); appendone(xs, Int32(4))
      xs = [...xs, ...ys]       appendcopied(xs, viewlist(ys))
      s = `${s}${x},`           s.write(x, ",")

- **It is one arm of the value, its type differs from the type of the place, or the replacement has work of its own.** After its last part the arm takes the old content out of the place, `var t = exchangeplace(xs, List[Int32]())`, appends to it and gives `t^`. The store replaces the place as always.
- **It stands elsewhere**, or an element needs a planned release: a fresh list or text, as without the permission.

A spread that is not the last part goes into a new list together with the parts after it, since these can change its source. That list is appended as a whole. `String.write` grows the buffer geometrically and does not allocate for a part. `emit/expressions/growth` owns the decision and the calls.

**Cost (the capacity and cost requirements).** With `Event.giveTo` for the matching store and shared backing, copy once into private storage at Replace and append the saved inputs. Keep that storage unique until shared again. Existing views stay valid. Count linear work only for permitted chains. Without permission execute ordinary list builds and `builtAppend` copies where written. For fresh storage with a sole leading spread use exact final capacity, adding the supplied extra count once in a wide sum.

For `xs=[...xs,...xs.slice(1)]` read the old suffix into independent storage or build a fresh list. A reserve can invalidate a view. Use a bulk move only on disjoint storage with a trivial move and initialized source. Use the consuming native list operation where available. Otherwise reserve once and append each initialized array element by move. Check a large byte spread against a hand-written control and the independence of copied strings after source mutation.

- Separate logical length from native reserve. Check the prospective count in a wider integer before mutation (§12).
- A `Slice` in a slot is the view itself, never the address of a variable with a view. Preserve the visible bounds, backing, element access and entire checked interval. A call-only span cannot implement a longer interval. For `hold(xs.slice(i,j))` keep the actual range and its backing to the last permitted use even when the callee keeps the view. The call consumes no copy of the list.
- The checks are ours and do not depend on Mojo, because the option `ASSERT=none` belongs to the user and removes those of Mojo (P20).

## 7. Text

Use Mojo String and compare UTF-8 bytes for equality and scalar order. Iterate by scalar as in [part 4](04-functions.md#9-loops-over-values). ScalarUnit belongs to part 10. Package text operations are ordinary calls.

A synchronous read of text can use the UTF-8 bytes of the caller's text
through `StringSpan`. A literal supplies its static bytes. A local or field of
type `String` lends its bytes for the call. Neither conversion copies the text.
Keep the view through comparisons, joins and calls with the same input form.
Construct `String(view)` at the use that requires ownership. A span has no
address of a `String` to lend. A stored or returned loan therefore keeps the
original place and origin under [part 3](03-loans-and-releases.md).
[Part 4](04-functions.md#5-calls-and-results) selects the parameter form.

Use the standard variadic String constructor for a Join. The argument
order is the order of the source parts. Each argument has one read
and one conversion. Keep saved operands where shared placement requires
them. Use the ordinary string or literal directly. Use integers at their
checked width, including the least signed and greatest unsigned values.
Select the lowercase literals for a boolean with one conditional read.
Render a float once with the existing width-specific operation before
handing it to the constructor. The native boolean and floating spellings
are not the language contract.

When a proven append needs one converted suffix, use the same rule.
Evaluate all possibly overlapping or effectful suffixes before the first
mutation. For a replacement that reads its own target, preserve the
ordinary saved value before assigning. In particular, Mojo can construct
the result of `+` directly in the destination. If either text still reads
that storage, finish the sum in a local and move the result into place.
Do not copy the operand or turn a prepend into an append. A constructor that has already
produced an owned string retains no loan of its parts. No private byte
allocation, size pass or write through a pointer is needed.

Decode only the written prefix of the floating-point formatter’s digit buffer with checked UTF-8. Invalid output is an internal fault.

Check mixed literals, Unicode, both booleans, limits of the integer
widths, negative zero and a changed source used twice. Also check a
failed later operand, append to self and a field of a receiver.
**Conversion between unions.** An arm changes its storage with its union. Where the two unions store the arm differently, take the arm out of the source and build the destination from it, one test for each arm that the conversion allows. The last arm needs no test.

**Text growth.** Follow §6 at each Write. In `s=s+(p?part():".")` save only the chosen suffix. Check lengths at the original cuts. Retain required inputs through suspension. A failing `part` leaves `s` intact. With `Event.giveTo` for the matching store append only at Replace, in the forms of the prefix storage above. Without permission emit ordinary Copy and Join at native cost.

For `s=s+s` perform the second read at its checked cut. Take `Event.giveTo` for the matching store as supplied. Never infer it from that read.

**Operands that an operation only reads.** A sum of texts, an interpolation and a comparison read their operands. Write the place itself and never a copy of it, also when shared marks the use as a copied value. A sum or interpolation of exactly two texts uses native `s + x`. Keep `String(...)` for mixed types and longer sequences. Preserve the checked observation order and a single allocation for the result. Shared gives a use its own saved value when a later operand can change the place.

**Numeric text.** Format interpolation in `number_text`. Use the exact interval of the closed width for the shortest decimal. Preserve sign and negative zero. Never print a half through an already rounded decimal of another format.

## 8. Source classes

Use one layout and one set of instance rules for all ordinary source classes, including package types. Fields, discriminator tests, table probes, iterator calls and release operations are the selected bodies. See [part 10 §5](10-machine.md#5-source-and-package-declarations).

## 9. Carriers

Select storage by the closed carrier row, including behind a nominal field. Preserve the element type for layout, origins and cleanup. [Part 10 §1](10-machine.md#1-input-and-ownership) owns the native forms.

## 10. Copies

Copy duplicates the representation permitted at this exact use. Copy scalars by value, retain a String through its ordinary native copy and copy only the selected alternative of a union. Fieldwise copies preserve all read origins. A native Copyable bound is checked on the actual representation and cannot authorize a source copy. No duplication of an exclusive loan.

Use Program.implicit to decide when copying the representation is legal. Program.copies includes explicit clone bodies and cannot justify a Mojo Copyable conformance. Static bits may also use Copyable to materialize constants.

A clone hook or made structural body is an ordinary selected call under [part 4 §3](04-functions.md#3-instances). Its result has the carried origins of the copied components. On failure end the committed partial construction in reverse acquisition order. For Resize use the published clone id for each new element and the release answer for the discarded suffix independently.

## 11. Constants

For a loan leaving its activation, keep one immutable typed owner per selected constant for the process. Keep it in the global table of the Mojo runtime, `std.ffi._get_global`, under a key identifying both the compiled program and the constant. Compute `programkey` once from a 64-bit hash of the ordered Mojo files, including the lengths of paths and text, before inserting the name declaration. A named constant has one accessor in its declaring module. Return a read reference to the published value. Use the accessor, for example `terminal.same(token_less())`, at every read, including imports. Only the accessor names the key. Qualify the declared name by the unique module path (including the package instance) and include the selected type for a class member. A maker is an initializer, never an identity. Unnamed scalar and text literals stand directly wherever a lasting address is unnecessary. For an unnamed escaping value, use a separate key space and its source module, span and selected type. Publish once and lend a read-only address without an executor. A failed publication is an installation failure. The process owner can hold a value with planned cleanup, even when another arm of its type would need an explicit release. The constant stays live until process exit, and its end in the global table does nothing. `std.ffi._Global` frees the block of the value at exit without the memory the value owns, while another thread may still read the constant. The memory check ignores what `_makeconstant` allocates, and nothing else.

Pass the joined key through `get_static_string` in `storage/place.mojo`. Mojo builds a `StaticString` that is joined at compile time on the heap at every use, so each read of the constant would allocate, and the block would never be released.

Use the resolved value and type, including the selected arm of a constant union. Emit a typed literal at a value read when it requires no backing. Use comptime for pointer-free static values with a supported Mojo representation. A lent constant requires a stable owner. Preserve one address for the duration of all dependent loans, including repeated reads and cross-module uses. Use a typed backing object for a String, list or aggregate that needs runtime construction. A constant argument lent only within a call can share one typed place in the enclosing activation. Use the checked result binding for direct arguments. For a loan stored in a slot follow selected backing to results, fields and outside uses. Keep the place in the frame across suspension. A constant that backs an escaping loan needs storage beyond that activation. Demand for a constant never adds an executor input.

For a list constant of 512 or more numbers, write one hexadecimal literal in element order. Each element occupies its closed bit width, highest digit first. Build the List once at the original construction site by reading same-width unsigned words and bitcasting. Keep smaller lists readable. Fixed arrays retain their extent.

The shared compiler supplies a slash literal as constant data for an ordinary selected call. Preserve every field and source order.

## 12. Sizes

- Count in a wide native integer. Check against UInt32.max before committing growth, including every spread. Exceeding the limit follows the allocation policy, with no wrap or catchable failure. After checking room, consume a fixed array with `deinit_with` and append each transferred value in order.
- `emit/types/variant` gives `runtime/storage/arm.unionwords` the stored arm types. Mojo uses `size_of` at compile time to fit the largest arm in at least one 64-bit word.

## 13. Tests

| Proof | Group |
| --- | --- |
| each test program under `test/runtime` at `-O3` and with the [host memory check](08-tests.md#memory-checks) | runtime |
| each row of section 2; classes that contain each other; copies of a union after an arm was excluded, and copies of a class with a loan | cases |
| loans of module text and constants in a loop, and an unnamed list constant lent twice | cases `loans/choices/constant-choices` and shared application `foreign` |
| `exchange` with equal and different positions for arrays, lists and slices | cases `lists/exchange` and runtime `values` |
| scalar traversal, interpolation and exact conversion faults | cases |
| instances of one class and of one function that differ only in a type; constructors and methods whose inputs are equal in Mojo; a `typefn` over the types of numbers; `F<_>` with a class and with a list | cases: `generics`, `classes` |
| lists against programs by hand | cost |
| typed storage, cell access, atomic width and order | selection and runtime |

Check singleton union substitutions with and without absence, invalid tags, aligned native arms, repeated field ids, growth from the same list, and an intervening failing end. Verify retained capacity after both successful and failing recursive clear. Check repeated eligible text extension for linear total work.

### Integer magnitude for BFloat16

Select the unsigned data type before forming the working scalar Word.
Construct Word from the unsigned magnitude before rounding. Word is
UInt128 for a 128-bit input and UInt64 for every narrower input. This preserves every bit
of the magnitude, including the magnitude of a signed minimum.
Apply the sign separately after rounding as before.

### Packed value classes

Shared LLD 1 §3 admits `packed(n)` on a Plain value class. Each
closed class has one layout. Query `program.packed(type)` with its
closed TypeId. Ordinary classes and structural records retain their
ordinary representation. A marker on a record is invalid in shared.

Use `count()` and `at(physical).logical` for the physical field order.
Select each field by its logical position in the class. Use the
plan's offset, size and capped alignment for storage. Preserve logical
positions in all expressions, initializers and deprecation labels.
Evaluate each receiver, index and value once in source order.

The stored unit is `Scalar[_unit[alignment]]`, the unsigned number of that
many bytes. One function copies the leaves of a field. It asks reflection
for the native type of the field by its full name with the module: a
number, a Bool and an array of the standard library go as whole bytes,
and every other struct goes field by field, because it can have gaps.

Mojo 1.3 can raise alignment with `@align` but cannot lower it.
Keep each naturally placed field typed. For a field whose required
alignment exceeds the placement guarantee, store its exact extent
in units of the capped alignment. Use native byte order. Transfer
scalar values through initialized bytes. A nested Plain value retains
its field offsets and tail padding. A fixed array retains its element
stride. Transfer only initialized leaves. Never read padding or expose
a reference to an underaligned value. Set the class alignment from
the plan, including any stronger outer alignment. Check that Mojo
can represent every offset, extent and stride at the selected native
or device boundary. Refuse incompatible storage at the requesting use.

For scalar values bitcast between register values of the same width.
For a whole nested value, walk only numeric leaves using the native
field offsets and array strides. Start the destination bytes at zero.
Recover the value in naturally aligned local `MaybeUninit[T]` storage
only after initializing each leaf. Keep an offset into the original
units for field and element projections. Apply `placeas` at byte
alignment for a byte view and at the checked leaf alignment for
a loan. Never reinterpret an intermediate unaligned aggregate.

For a value read or assignment use the complete projection to the
leaf. A loan or pointer must use the original storage and the shared
alignment proof through the full field and index path. A temporary
cannot serve a loan. In particular a first field at zero can be
borrowed when the class alignment is sufficient, even with cap one.
Check offsets 1, 2 and 4 after a byte, a stronger outer alignment,
an aligned loan, a rejected underaligned loan and an array of nested
values with unchanged neighboring bytes.

### Checked subscripts

An ordinary bound has two saved operands, index and length. Run the source check at that operation. Emit the native subscript only at the read, write, move or loan of the element. Use the original index slot. The bound has no other result. On device keep the published condition and guard the actual access. An acknowledged access follows §6.

Do not inspect the following operation to construct an address at the check. A scalar read needs neither a pointer variable nor a type parameter for its lifetime. If a later call actually borrows the element, use its place and the original owner. Follow a local reference binding back to that owner for assignment order. There is no auxiliary table of checked pointers. Test neighboring accesses with different acknowledgement, index expressions that count calls, a handler, a store whose right operand can fail and an access into a fixed array.

## Values without a copy

A text made of parts reads its parts. Pass each part as it stands, never as `part.copy()`. The same holds for each operand that an operation only reads. A comparison with a union reads it through `ref` and does not copy it. A module constant or a plain field of it can be lent in place at a read formal when shared proves `sourceUnchanged` and no save or end is required. Preserve a copy that gives the program a separate owner.

An owned rest of an object or an array contains only the parts that no other name took. A part without a name is ended when it has something to end, and otherwise left out.

### Positions in packed arrays

The runtime counts packed elements with the native `Int`. An index of another width is converted at this call, after its bounds check.

## Growing a live value

    var output: String = ""
    for piece in pieces:
        output.write(piece)

The selected permission to reuse the old content belongs to one store. A direct local or a field of the receiver needs no extra reference for its address. A single unconditional install of that same content, without any earlier or later cleanup work, is the append itself. Preserve its completion event. Compute other operands before appending. Keep the ordinary replacement path for guards, other actions, changing routes, conversions and conditional arms.
