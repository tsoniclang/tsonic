# 2. Values

How each closed type is represented in Rust. `layout` decides it once for the whole program, and `emit` asks it. Loans in values are in [part 3](03-loans-and-releases.md), function values and interface values in [part 4](04-functions.md), tasks and sequences in [part 5](05-tasks-and-threads.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/shape` | the type of Rust for each closed type | |
| `layout/class` | fields of a class or a record in their order, what is derived, the byte of a class without fields | functions of the struct |
| `layout/union` | when a union is an `Option`; the arms of its enum and their names | tests as code |
| `layout/box` | classes that contain themselves, and at which arm the pointer is | |
| `layout/thread` | atomic or plain counts for each `Shared` | whether a value may go to another thread |
| `layout/constant` | where a constant is: in place, in static memory, or made at its first use | its text |
| `layout/layout` | the answers of all files of the folder | |
| `emit/types/struct` | the struct of a class or a record with its release | layouts |
| `emit/types/variant` | the enum of a union, the enum of its loan, the addresses of the arms, the ways between two unions | |
| `emit/operations/build`, `emit/values/array`, `emit/values/constant` | making objects, arrays and constants | |
| `emit/values/union` | tests of an arm, `Widen` | |
| `emit/operations/list`, `emit/operations/map`, `emit/values/text`, `emit/values/unknown`, `emit/values/shared` | the operations of each type as calls | how they work |
| `runtime/collections`, `runtime/text`, `runtime/numbers`, `runtime/sharing`, `runtime/storage` | how they work | types of a program |

## 2. The form of each type

| Tsonic | Rust | By hand |
| --- | --- | --- |
| `int8` … `uint64`, `float32`, `float64` | `i8` … `u64`, `f32`, `f64` | the same |
| `float16`, `bfloat16` | distinct transparent `F16`, `BF16` over `u16`, including in arrays and constants | format types or hardware intrinsics |
| `boolean` | `bool` | the same |
| `Index<N>` | `u32`, also for a constant index | `usize` |
| `string` | `Text`: UTF-8, 24 bytes in place, texts shared with an atomic count | `String`, `Arc<str>` |
| `Position` | a struct with a `Text` and an offset | `usize` |
| class, also with `@reference`; record | a struct in place | the same |
| `T[N]` | `[T; N]` in place for positive N, `tsonic_runtime::Empty<T>` for zero | the same |
| `T[]` | `Vec<T>` | the same |
| `Slice<T>` | `&[T]`, `&mut [T]` as an input, otherwise `*const [T]`, `*mut [T]` | `&[T]`, `&mut [T]` |
| `Map<K, V>`, `Set<K>` | `Map<K, V>`, `Set<K>` of the runtime | `HashMap`, or `IndexMap` of a crate |
| `T \| null` | `Option<T>` | the same |
| other unions | a generated `enum` | the same |
| function | `Function<F>` of the runtime: two pointers, environment and code | `Box<dyn FnMut>`, `&mut dyn FnMut` |
| interface | `Box<dyn Shape>` with a generated trait | `Box<dyn Shape>`, `&dyn Shape` |
| `null` alone | `()`. A slot of this type has no variable. | the same |
| `void` as a result | no result | the same |
| `never` | `Infallible` inside of another type. A function that gives it has the result `!`, or `Result<Infallible, Failure>` if it can fail. A read of such a place is `match *p {}`, behind which Rust knows that nothing follows. | the same |
| loan for reading of a number, a truth value, or a union of only these | the value | the same |
| loan for reading of another union | the union of the loans of its arms ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | a reference |
| any other loan as an input | a reference | the same |
| any other loan in a value or as a result | `*const T`, `*mut T` | a reference with a lifetime |
| `Shared<T>`, `Weak<T>` | a pointer to a block with two counts and the value | `Rc<T>`, `Arc<T>` |
| `Atomic<T>` | `AtomicI32` and the others of `std` | the same |
| `Mutex<T>`, guard | the lock of `std` and its owner beside the value; a pointer to it | `Mutex<T>`, `MutexGuard` |
| `Task<T>`, `Sequence<T>`, `AsyncSequence<T>` | a pointer to a block, or a future in place ([part 5](05-tasks-and-threads.md)) | `JoinHandle`, `impl Iterator` |
| `RegExp`, `Match` | structs of the runtime ([part 4](04-functions.md#13-regular-expressions)) | |
| `Error` | `Failure`: text, place in the source | `Box<dyn Error>` |
| `Unknown` | an enum of the runtime | `Box<dyn Any>` |
| a type of a crate | that type with the lifetimes of its origins ([part 6](06-libraries.md#5-forms)) | the same |

There is one struct or function for each closed instance, and no type parameters in the output. Rust makes one copy for each instance too.

**Small numbers.** `numbers/small.rs` owns both encodings. Use the
rounded bits in `Program` for a constant. Convert a runtime value from
the exact integer or from the sign, significand and exponent of its
source format directly. A single nearest-even rounding selects the
result, including at a subnormal boundary or carry into infinity. This
also applies to decimal input. Preserve both zeros, subnormals, infinity
and NaN. An arithmetic operation rounds at its own width. For the two short formats the native runtime uses binary64 intermediates for basic operations where the significand bounds in `numbers/small.rs` exclude a second rounding error. Convert directly back to the selected format after every operation. Use a hardware
instruction where its rounding and exceptional cases agree. Otherwise
use integer significands with guard and sticky bits (quotient and
remainder for division). [Part 4](04-functions.md#12-numbers) owns
operator selection.

**Plain.** Use the shared capability check. Numbers, records of plain
fields and fixed arrays of plain elements qualify, even for a length of
zero where the element check still applies. A value class must explicitly
implement `Plain` and satisfy the field and parameter checks. A native
class also needs a conversion-free device representation. Booleans,
`Index<N>`, unions, loans, values with identity and values with cleanup
do not qualify. A separate `Copyable` or `ImplicitlyCopyable` bound
permits each kind of copy. Neither Rust traits nor the library policy
`takes: "plain"` establish this capability.

## 3. Classes and records

    @reference class Point { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }

    pub struct Point { pub x: i32, pub y: i32 }
    impl Point { pub unsafe fn new(x: i32, y: i32) -> Self { Point { x, y } } }

- **Fields** are named in the written order in a class. In a record they have the order of `RecordLayout`, which is sorted by name. Rust orders them in memory as it likes, which leaves the fewest gaps. A program cannot see it.
- **A record** is a struct like a class. One closed record type has one struct in `tsonic_types.rs`, whatever modules use it.
- **An object of a `@reference` class** is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move.
- **A class without fields** has one field `empty: u8`, because otherwise two objects could have the same address.
- **A reference class with fields** needs distinct addresses even if all its fields have size zero. Rust computes the size of the tuple of field types at compile time. A private-to-the-backend marker array has one byte when that size is zero and zero bytes otherwise. Its element is `MaybeUninit<u8>` so a partial constructor never has to initialize a hidden user field. The marker carries no data or release obligation.
- **Construction.** `Begin`, the writes of all fields and `Complete` with nothing between them become one struct expression: `Point { x, y }`. `emit/slots/literal` finds this and compares the fields that are written with those of the object. An intervening operation, replacement release or scope cleanup prevents folding. The storage pass assigns the temporary a `Space` and each write initializes its own field. Keep the verifier's release lists for that storage, including plain destruction. Process `Complete` on its own edge even after a folded literal. A constructor with a fallible call between writes also fills a `Space`.

      let mut this = Space::<Pair>::new();
      fill(&raw mut (*this.at()).left, open(a)?);
      …
      return Ok(this.take());

  Each field is written through its own address, so no reference to an object that is not complete exists. If the constructor fails, the plan of `Program` releases the fields that are filled. The optimizer removes the `Space`, as in R21.
- **Several constructors** are several functions: `Point::new`, `Point::new_1`.
- **A struct has no `Drop`**, so a field can be moved out of a variable, as the language allows. What it releases is in [part 3](03-loans-and-releases.md#7-releases).

**A type that contains itself through a live value** does so through an arm of a union, as in `@reference class Node { next: Node | null; … }`. The shared compiler refuses this for a class without `@reference` (SIG06). A type that can contain itself in place, through fields, records, arrays and unions, is in a block with one owner where it is an arm: `Block<T>` of the runtime. `layout/box` finds these types. The rule is about the arm and not about the union, so a value keeps its form when its union gets wider. `Node | null` is `Option<Block<Node>>` everywhere, with 8 bytes. By hand it would be `Option<Box<Node>>` with the same block and the same size.

`Block<T>` is a pointer from `Box::into_raw`. A loan can point into the object while its owner moves. With `Box` this is undefined, because Rust takes a `Box` for the only way to its content (R2).

## 4. Absence and unions

**Arm addresses.** For inline payloads, a shared pattern locates the arm.
`place::project` applies that address to the owner's original raw pointer.
For a recursive arm, `Block::payload` reads the stored `NonNull` directly.
The allocated value is outside the enum and never uses its provenance.

**Absence.** A slot narrowed to absence alone has one value, `None` of type `Option<core::convert::Infallible>`. A read passes this zero-sized value directly. For a nullable payload, `Option<T>` keeps absence inside of the value where the type has unused bits: `Text`, `Vec`, pointers, `bool`, enums. So `string | null` has 24 bytes like `string`. `int32 | null` has 8 bytes. `null` inside of `null` cannot exist in Tsonic. `Unknown | null` is an `Option` of the enum for `Unknown`, so the two empty states stay apart.

**Other unions.** During slice 3 internal spellings use `Union_<type id>`
and `Arm<member id>`. A nullable union wraps its enum in Option. A
projection of a known arm borrows its payload for access or consumes
the whole enum on a move. Tagged cleanup and recursive payloads require
the release and storage plans below. The public spelling at completion is
shown here.

    type Item = Circle | string | int32;

    pub enum Union_1 { Circle(Circle), Text(Text), Int32(i32) }
    #[derive(Clone, Copy)]
    pub enum Union_1_Loan { Circle(*const Circle), Text(*const Text), Int32(i32) }

- `A | B | null` is `Option<Union_1>`, with the enum of `A | B`. The tag has unused values, so it takes no more room.
- The name of an arm is that of its type, with a number if it is taken. The order of the arms is that of the program.
- **A test** is `matches!(x, Union_1::Circle(_))`, or `is_some`. A test of several arms names all of them, `Union_1::Circle(_) | Union_1::Text(_)`, and Rust makes the shortest comparison of tags.
- **An arm as a place** is one generated function for each arm: `Union_1::at_Circle(p)` gives the address of the content from the address of the union, for reading and for change. It makes no reference for change, because two loans inside of one arm could live at the same time (R19). `inside` of the runtime does the same for `Option`. What was tested before is not tested again: the function tells Rust that the other arms cannot be there.
- **`Widen`** of an owned value to another union is a `match` with one line for each arm that the source can have:

      match x { Union_1::Circle(v) => Union_2::Circle(v), Union_1::Int32(v) => Union_2::Int32(v), _ => unreachable_unchecked() }

  From one type it is the arm itself, `Union_2::Circle(x)`. `emit/types/variant` writes one function for each pair of unions that the program uses, into `tsonic_types.rs`. After a test the destination can have fewer arms, and an arm that the test excluded is the last line of the `match`.
- **From a value that is only `null`** a union needs nothing. What gave it still runs: it is a statement of its own at its place, and the union is `None`.

| Other form | Why it is not used |
| --- | --- |
| a tag with the same number in the whole program and a `union` for the content, as in the Mojo backend | Getting wider would cost nothing, but Rust could not use unused bits for the tag, nor check that a `match` has all arms. The native form is as fast for a test (R13). |

**A field that several members have** (`SharedStep`) is a `match` for each read or for each loan, and the loan then has the address of the field. If all members that are left have it at the same address, the optimizer joins the branches.

**Closed shape tests.** With all or none of the arms selected, evaluate the place once by reference and use the known answer. A shared field in a nullable type with one value arm projects through the option payload. In a tagged union use the field position supplied for the selected arm. A shared step reaches an owned value. Only a field step may introduce another stored loan.

**Copying after a test.** A `Copy` can name the whole union although `is` has excluded some arms. If all arms can be copied, the enum has `Clone`. Otherwise the copy is a `match` over the arms that are left.

## 5. Fixed arrays

The extent is closed before emission. Every `T[0]` uses `tsonic_runtime::Empty<T>` in storage, arguments, results and constants. Rust requires a finite element layout even for `[T; 0]`. The language allows a class to have a field of its own type at zero extent, directly or through another class. One zero-sized marker `PhantomData<fn() -> T>` retains the element type without a layout dependency or allocation. Its `Deref` and `DerefMut` supply empty slices, and its `Copy` and `Clone` bounds match those of the native array. Construction and release visit no elements.

For raw slice inputs, `emit/operations/list.sliceBase` selects the base once.
A positive extent uses Rust array-to-slice pointer coercion. An empty marker
has no element alignment guarantee, so `slice::empty` and `empty_mut` form
a length-zero slice with a dangling pointer aligned for the element. The adapter converts at boundaries that require a native `[T; 0]`.

For positive N, `T[N]` is `[T; N]` in place. A very large array in a local variable can exhaust the stack. The form does not change for that, because the language promises the place, and the handbook says that a list is the form for large data.

- `ArrayBuild` is `[a, b, c]`. `ArrayFill` is `[0; N]` for numbers and truth values, `[const { None }; N]` for `Option`, and the same with an inner array for arrays of arrays.
- An index of the type `Index<N>` needs no check. For both constant and dynamic indices, project a fixed array or slice
  through `*(&raw const a).cast::<T>().add(i)` for a read or the same
  operation with `&raw mut` for a write. This preserves other element
  loans even for nested projections. Only Vec uses its pointer methods.
- `Index.from<N>(i)` is `if i < N { Some(i) } else { None }`.
- `length` is a constant, and `exchange(i, j)` is that of [section 6](#6-lists-and-slices).

## 6. Lists and slices

A list is `Vec<T>`. A slice is always a loan in the checked program, and has the form of a loan.

| Operation | Output |
| --- | --- |
| `count` | `list.len() as u32` |
| `add` | `list::add` checks growth before `push` |
| `reserve(n)` | For `n > capacity` call `reserve(n - len)` once. The request is total room and the count does not change. |
| `insert(i, x)` | `insert`. Core has the check `i <= count` before it. |
| append of a `Slice<T>` | `spread_slice` of the runtime: `extend_from_slice` |
| append of an owned list or array | `spread_list` and `spread_array` of the runtime: moves the block of elements at once |
| a literal with `...`, such as `[a, ...b, c]` | a list with room for all parts whose count is known, then the operations above in the written order |
| `pop` | `pop()` |
| `remove(i)` | the check, then `remove(i)`, which moves the later elements down |
| `exchange(i, j)` | both checks, then `ptr::swap` of the two addresses, which may be equal |
| `replace` of a place | `exchange` of the runtime: takes the value and writes the new one |
| `clear`, smaller `resize` | elements without a planned release: `clear`, `truncate`. Else the runtime, from the last element to the first. If a release fails, the others still run. |
| larger `resize` | borrow the fill value once, copy it once per new element, leave the old prefix in place |
| `part`, `partToChange` | `part` of the runtime: the check of the two limits, then the slice from its address and count |
| an array or a list as a slice | `as_slice` through the address of the place |
| `at[i]` | `check(i, count, place)?`, then `*at(std::ptr::slice_from_raw_parts(list.as_ptr(), list.len()), i)` without a second check |

- The caller of `at` forms a raw slice pointer from the `Vec` and `at` adds the index. No reference to all elements is made while a loan of one of them lives, because for one model of Rust that ends the loan (R2, rule 3).
- **The checks are ours**, because the language gives an error for a wrong index and Rust gives a panic. An index that is proved costs nothing, and one with our check about 10 percent (R11).
- **Extending a list in its place.** For `xs = [...xs, x, y]`, evaluate the suffix copies before the first push. Push each element in source order. The spread must cover the complete destination and the temporary list must have only the spread, add and write uses. A call outside this sequence, a release or a flag transition preserves the original operations. Rust controls the growth factor.
- A `Vec` in Rust can have at most `isize::MAX` bytes. Counts of the language are `uint32`. Keep the count representable before a growth, including append, and at native entry. Never truncate it. Exceeding this range is exhausted storage. End the process without a catchable error.

## 7. Text and positions

**Text.** `Text` has a pointer to the bytes, their count, and the address of the head of the block, or null for a text in static memory. The head has an atomic count of the owners and the room in the block. The unit is the byte of UTF-8. `Text` gives a `&str` without cost, so every function of Rust takes it.

The count is always atomic. `SharedOwners` proves for one block that its owners stay in their thread, but all texts have one type, a literal counts nothing, and the gain would be about 2 ns for a copy. So texts do not use this proof.

| Operation | Form |
| --- | --- |
| a literal | `Text::literal("…")`, which makes no block (0.7 ns) |
| copy | one more owner (3.6 ns), nothing for a literal |
| `===`, `compare`, `contains`, `startsWith`, `endsWith`, `find` | those of `str`. The order of UTF-8 bytes is that of the characters. |
| `+` and templates (`Join`) | `join` of the runtime. It measures all parts, takes one block and writes them. Capture up to 64 bytes of formatting while measuring. Longer templates replay only pure formatting of captured arguments. List joins include every separator in the checked sum and share a lone element. |
| `trim`, `upper`, `lower` | the runtime with the tables of `unicode`. Rust gives the same results today (R11), but its version of Unicode follows that of the compiler, and the language fixes 17.0. |
| `split`, `replaceAll` with a text, `toBytes`, `fromBytes`, `fromCode`, `parse` | the runtime. A part of a split text is a text with a block of its own. `fromBytes` gives `null` for bytes that are no UTF-8. |
| `isEmpty`, `byteCount` | the count |
| `characterCount` | `chars().count()` |
| `slice(p)`, `slice(p, q)` | the check of the positions, then a new text of these bytes |

**Search.** For `contains`, `startsWith`, `endsWith`, both forms of `find`,
`findLast`, `after`, `split` and text `replaceAll`, the emitter uses a Rust
`char` when the needle is a constant of exactly one Unicode scalar. This
includes scalars outside the basic multilingual plane. Only a constant
operand of the call provides this evidence. A loan of a named text keeps
its text form. Pass every other needle as a text, including empty strings.
The runtime selects the native `str` operation by argument type. Keep the
source first through the forward search so an out-of-line call uses the
same argument order as the public operation. For a text needle, forward and
reverse search retain the one-byte length check and use the byte as an
ASCII character when it is the entire needle. A constant scalar needs
no such check. The same position checks precede each search. Offsets and the
advance of `after` count UTF-8 bytes. Empty separators still fail at the
call site.

**Reading an input without making its copy.** Select the address at the original
copy operation when `Facts.spare` marks that operation. The shared verifier
has checked the entire interval through the call, including later arguments,
changes, moves and suspension. Use the same address for the loan of the
temporary. Keep projections, failure sites and unrelated cleanup in order.
The omitted copy acquires no claim and needs no drop. The receiver, path
length, kind of callee and result type do not decide whether a copy is spare.

A native input that retains a value needs its own claim. For a spare copy
that widens before the call, form the loan representation of the final
union from the original arm. A temporary owned union would acquire an
unnecessary claim. Keep explicit copies and all copies without the fact.

**Extending a text in its place.** `s += part` in a loop has to take linear time. If the text is the only owner of its block, `extend` writes behind the last byte and takes a block of twice the size when there is no room. Otherwise it makes a new block. The emitter recognizes a copy of the held place, a text suffix,
a join and a store to the same place. Format multiple suffix parts using the same rules as a normal join.
A single immediately consumed implicit copy of an immutable text input can
lend that input. The input contract keeps it unchanged for the call. A
destination that could invalidate the input requires the caller to take a
snapshot. Self-appends and possible aliases inside the body keep their
snapshot. Pass the suffix before borrowing the destination. The runtime
accepts an owned or borrowed suffix and reads it only during the append.
Removed temporaries
must be single-use. Preserve the suffix before taking the mutable
reference. Keep the ordinary join if a branch, release, call or flag
change intervenes. When a moved list is spread into an empty destination
without a buffer, transfer its allocation and reserve remaining space.

**`Position`** has the text and the offset in bytes. An offset is always at the beginning of a character. A position of an unequal text fails with the fault of the language. The comparison of two texts looks at the two addresses and counts first, and at the bytes only if these differ. `next`, `previous`, `after`, `code`, `find`, `findLast`, `offset16` and `at16` are functions of `runtime/text/position`.

**Numbers as text.** Write integers exactly. For each floating format
`number_text` finds the decimal intervals that round to the source at
its own width. Compare scaled integers with the midpoints to both
neighbours, including an endpoint only on an even significand. Try
increasing numbers of significant digits and choose the nearest in
the first nonempty interval, ties to the even last digit. Use the same
algorithm for a narrow format as for `f64` with its own exponent limits.
For normal `f32` and `f64` in the fixed range, use Rust's shortest
fixed digits unless the input could be a midpoint. For decimal step
10^q a tie has value (2k + 1) × 10^q / 2. In reduced form its power
of two must be q − 1. Count trailing zero bits of the significand
to check this condition, then use the full interval procedure for
every possible tie. R26 shows why the native digits alone do not
suffice. Emit `-0`, `NaN`, `Infinity` and `-Infinity` explicitly.
Use fixed notation for zero and magnitudes in [10⁻⁶, 10²¹) in the chosen
digits. Otherwise write one leading digit and a signed exponent, as in
`1e+21`. Omit an empty fraction.

**`parse`** consumes the whole decimal grammar of shared part 18. Require
digits, no whitespace, no names of exceptional values, and a fraction or
exponent only for a float. Use checked integer accumulation or round the
decimal directly at the destination width. Malformed or out-of-range
text gives `null`. Validate signs, integer digits, fraction and exponent before
calling the destination parser for `f32` or `f64`. For both 16-bit formats
search adjacent representable values by comparing the input digits with
their exact midpoints. Keep a sticky digit beyond the longest midpoint
to distinguish an exact tie from a decimal just above it. The formatter
and narrow parser share a base-10⁹ expansion of a binary coefficient times
a power of two. Its 88 words cover the lower bound of the smallest
binary64 subnormal. The same conversions serve templates and `Unknown`
where their respective contracts call for them.

## 8. Maps and sets

`Map<K, V>` is a list of entries in insertion order and a table of positions. A set has entries without a value.

- `Find` is one search and gives the position of the entry or none. The step to the value uses the position, so there is no second search.
- A key that is removed leaves a gap. The gaps are closed when more than half of the entries are gaps, at the next change and never during iteration. When gaps alone would exhaust the 32-bit position space, compact before extending the storage. The sentinel is `u32::MAX`. The last index of a full collection is one less.
- `replace`, and `remove` of a map, give the old value by a move, or `None`. `add` and `remove` of a set say whether the key is new or was there. `reserve(n)` asks for `n` live entries in all, allowing for holes in the list and the load limit of the table.
- `clear` releases from the last to the first, in each entry the value before the key, and keeps the memory.
- Keys are texts, whole numbers and truth values, as part 18 says. The hash function multiplies and folds words of 8 bytes and begins with a random number of the process, so that the starting state varies between processes. Linear probing stops at a free slot. Deletion shifts a following slot into the gap only if its probe sequence crosses that gap.

`HashMap` has no order. The crate `indexmap` has the same form as ours, but removing an entry either puts the last one in its place or moves all later ones: 376,000 ns with 200,000 entries (R14).

## 9. Shared, Weak, Atomic and Mutex

**`Shared` and `Weak`.** One block: strong count, weak count, value. The step to zero comes first and closes `upgrade`: it adds an owner only if the count is not zero, in one step with the test. Then the release of the value begins, once. All strong owners together hold one weak count, which is given up after the release. So the block lives through it, also if the last `Weak` is inside of the value and goes away there.

`Rc` and `Arc` are not used, because their last owner releases the value with `Drop`, which cannot fail and has another order. A shared block stores the release function for the payload. The emitter
chooses it from `Releasing.has(payload)` at construction. A plain payload
uses native destruction. Every strong owner still has a planned release,
because moving that release changes the observable result of `upgrade`.
`Local` and `Concurrent` name the plain and atomic specializations.
A weak owner contributes no strong count.

The counts are atomic unless `SharedOwners` of `Program` proves for the whole program that no owner of this block leaves its thread. That a type is not `Sendable` is no such proof. The type is `Shared<T, Plain>` or `Shared<T, Atomic>`.

**`Atomic`** is the type of `std` for the number, with `SeqCst` for `load` and `store`, the two operations in shared part 9. A truth value is an `AtomicBool`. Only integers and booleans are admitted. A loan for reading is enough for a change, as in the language.

**`Mutex`.** The lock is that of `std` and is beside the value, with the number of the thread that has it. `std` marks a lock as poisoned only when a panic leaves the function that has it. No panic leaves a function of the program, so the mark is never set and is not asked for. A second attempt of the same thread finds its own number and gives the failure of the language. A guard holds a native `MutexGuard` and a reference to the owner number.
Its planned release clears that number before the native guard unlocks.
A failure on the reentrant path leaves the first guard untouched.

## 10. Copies

`Program.copies(type)` says whether a value may be copied, and a `Copy` in core is the permission. This backend decides only how:

| Value | Copy |
| --- | --- |
| numbers, truth values, loans for reading; arrays, classes, records and unions of only these | the bits: the type derives `Copy` |
| texts, positions, `Shared`, `Weak`, `RegExp`, `Unknown` | `clone()` of the runtime, which counts |
| lists, maps | `clone()`, which copies each element |
| other classes, records and unions | `clone()`, which Rust derives from those of the fields |

A verified copy after narrowing may exclude a noncopyable arm. In that case match by reference and clone only the remaining payloads. When converting to a smaller union, name only arms of the destination. A missing arm is unreachable by the shared proof.

The shared compiler checks implicit and explicit permissions separately. Rust receives the verified operation and the closed layout's copy permission. In `layout/box`, propagate the need for a clone through the same inline storage edges used for recursive boxing. Counted fields, native aliases, recursive blocks and fields without a permitted copy rule out a bitwise copy of the containing value. Read loans carry only a pointer or a copied scalar. A Rust derive never authorizes another source operation.

Derive `Clone` only for a copyable representation where field clones implement the prescribed copy. An explicit native owner declaration with `Copyable` promises an independent
copy through the Rust `Clone` trait. A handle can instead promise another
handle to the same object. Check the native trait at the reached class and
emit a qualified trait call so an inherent method cannot shadow it. A
missing implementation is RUST_LINK. Discovering `Clone` alone in Rust
never grants a Tsonic owner the copy contract. A raw move or a count increment cannot replace that call. Rust copies a value without a word only if its type is `Copy`, and then the copy is one of bits, which nobody can see. So Rust refuses an output that would use a value twice without an operation in core.

A slot with a number is read as `x`, and a slot with an owner as `x`, which moves it. The tree says which one it is, and the printer writes both alike.

## 11. Constants

For a reachable module place the crate stores one `VALUE_n` in
`tsonic_types`. The following table shows the payloads. Use the Rust payload directly, including inside `LazyLock`, so Rust checks
its thread safety. Only a type containing a function value or a raw address
needs the transparent `Fixed<T>` wrapper and a read through `get()`. Decide
this once from the storage structure, including every arm and element.
Only verified immutable constants may use its unsafe constructor. A nested
list, function adapter or pattern requires first-use initialization of
the containing value. A write to a constant place cannot be emitted.

| Constant | Where it is | Loan of it |
| --- | --- | --- |
| number, truth value, `null` | written in place; `pub const LIMIT: i32 = 10;` if it has a name | the value |
| text, array, class, record or union of numbers and texts | `pub static NAMES: [Text; 2] = [Text::literal("a"), Text::literal("b")];` | `&raw const NAMES` |
| one with a list inside. A map or a set cannot be a constant. | `pub static WORDS: LazyLock<Vec<Text>> = LazyLock::new(\|\| …);`, made at its first use, once for the process | `&raw const *WORDS` |
| function | a function value with the code and no environment | the value |
| pattern | `static` with its steps in static memory ([part 4](04-functions.md#13-regular-expressions)) | its address |

- A static value lives as long as the program, so a loan of it can go anywhere, also to another thread. Nothing in a constant can change: `Shared`, `Atomic`, `Mutex` and guards cannot be built while the compiler evaluates.
- If the constant is taken and not lent, a new value is made in place. A text costs nothing. Of a list a `clone()` is made.
- A constant without a name in the source, such as `comptime(names())` as an input, gets a `static` with a name of its own in the module that lends it.
- Rust wants every type in a `static` to be `Sync`. `Text`, `Block` and the other types of the runtime say so if their content is. The two pointers of a function value are not, and neither is a class with such a field. A constant with one stands in `Fixed<T>` of the runtime, which says `Sync`: nothing in a constant can change, and its functions have no environment.
- A constant is not released at the end of the program. Nobody can see this, because an object with a hook cannot be a constant (part 7 of the specification).
- A large array whose elements are mostly equal is written as `{ let mut a = [0; 1000]; a[3] = 7; a }`, which Rust computes while it builds.

## 12. Sizes

- `usize` has 64 bits on every system that is planned. An index is `u32` in the program and is made wider at the address.
- Rust computes every size. `layout/size` only estimates one, to decide how an input of an async function goes down ([part 5](05-tasks-and-threads.md#4-await)), and both forms are right.

## 13. Tests

| Proof | Group |
| --- | --- |
| both 16-bit formats at every bit pattern, parse/format round trip except NaN payloads, signed zero and subnormal edges at every width | runtime |
| `float16(1.0004882812500002)` gives `1.0009765625`, `bfloat16(1.0039062500000002)` gives `1.0078125`, `float16(int32(65520))` gives infinity. Compare constants and calls with runtime inputs. | cases |
| each file of the runtime at its limits, also in Miri | runtime |
| each row of section 2; classes that contain each other; copies of a union after an arm was excluded, and copies of a class with a loan | cases |
| two loans for change inside of one arm, used in turns; the same in an `Option`, an array and a list | memory |
| each row of section 11 lent, returned from a function and used after it, also on another thread | cases, programs |
| `exchange` with equal and different positions for an array, a list and a slice | runtime |
| texts, positions and maps against the tables of part 18 | cases |
| instances of one class and of one function that differ only in a type; constructors and methods with one name | cases: `generics`, `classes` |
| lists, maps and texts against programs by hand | cost |
| owners, weak owners and locks, also on eight threads | runtime |

## Target access

The following rules apply once the new shared operations are available.
Until then a missing shared form is a compiler dependency. Never recognize
a call by spelling, infer privileges from an enclosing unsafe block, or
reparse source in the Rust backend.

**Checked element selection.** For one checked element access through a native slice, use get or get_mut and turn None into the bounds failure at the original source site. Route that failure through the assigned cleanup edge. A question mark is valid only on a direct return edge. Select the element at the original check point, including when a store has an effectful right side. Preserve the order of replacement and destruction. Never introduce an indexing panic. For a retained element address where making a slice reference would overlap a live loan, keep the single length check and project from the original base. Preserve alignment at zero extent. Only the marked unchecked projection omits its check in a normal build.

Read ElementStep.bound in the current body. An absent link has no bound operation to consume. For a checked projection, join only the named Bound and the matching place use in the same block, adjacent on the success path or separated only by pure operations without a write, call, check or release. Keep failure at the original check with its original cleanup. Write let Some(element) = xs.get(i as usize) else { return Err(tsonic_runtime::fault::bounds(site)) } on a direct failure return. Substitute get_mut for mutation and the assigned failure continuation for a handled error. Select once for a read-modify-write. When the intervening operations or retained loans prevent this form, leave the check in position and scope the verified access to its own unsafe expression. Do not move the check past the right side. Nothing here permits lifting a borrow or a storage check out of a loop.

| Shared decision | Rust output and owner |
| --- | --- |
| One unchecked read or write, as in `unsafe(() => values[i])` or `unsafe(() => values[i] = x)` | `emit/values/place` consumes the flag of this projection alone. Use the existing typed base and index temporaries. Apply pointer arithmetic to the element base, including a slice's offset, once. Skip only that bounds comparison in a normal build. Test output follows the ordinary checked path, including its source place. Preserve validation of conversions, prior projections, the right side, hooks on a replaced element and all loan rules. |
| `attr(inline);` or a class with field attributes | `emit/routine` and the type emitter attach selected attributes to the declaration item. The printer writes `#[inline]`, `#[repr(align(N))]`, `#[unsafe(export_name = "...")]` on a single ABI-compatible boundary, and `#[deprecated]` with its message. Shared assembly rejects duplicate symbols across roots. Rust checks target alignment limits, layout conflicts, reserved names and representable ABI before output. Do not silently change a calling convention. |
| Imported attribute | The reader supplies the bound crate identity, path, allowed sites and typed arguments. Select the crate through the ordinary library link. Print a Rust attribute from validated components only. Unknown, incompatible, unsafe or unsupported descriptors require a source refusal. No text interpolation or macro expansion during inspection. |
| CPU SIMD | The native Packed binding carries the closed lane type and count. Use a transparent array with scalar alignment. The library processes complete f32 and f64 blocks using SSE2 or NEON, then a scalar tail. Integer operations use wrapping primitives. The short float fallback rounds each product and sum. The package selects the reduction. Native `Packed.ordered` folds lanes left to right from zero with `T::accumulate`. The fallback in `src/vector.ts` adds in that same order. Preserve the order even for vectorized products. Conversions and division stay in package source. Use stable `core::arch` operations where supported by the CPU features guaranteed by the selected platform. For optional features dispatch outside inner loops to a compatible implementation. A fixed array of lanes is a portable representation where the operation has the same result. Preserve lane order, masks, overflow, NaNs, signed zero and alignment. No wider load across an allocation boundary. The shared vector source checks lane, gather and shuffle positions. The native lane and indexed load functions consume those preconditions directly. Repeated positions keep their order. Zero positions cause no read. Instructions specific to one CPU use explicit library links. |
| Uninitialized storage, pointers and allocators | The memory package initializes zero-valid Plain storage before creating typed values, without granting a read or copy to the caller. The pointer package keeps raw pointers with provenance. No reference or read before initialization. The package owners track initialized ranges. Check size and alignment before allocation. Retain allocator identity and layout until deallocation, including after partial initialization or transfer. Handle zero-size allocations separately. An explicit heap allocation can fail through its declared result. Exhausting the language collection count terminates the program. Never substitute the global allocator for a selected allocator. |

An `attr(...);` line precedes its subject. Consecutive lines apply to the
same next declaration or statement, with comments allowed between them.
The subject may be a function, class, record type or a loop with a supported
marker. The optional final object names class members or parameters.
For example, `attr(align(64));` before a class sets its alignment.
Members inside the class body cannot have separate attribute lines.
An absent subject, an unknown member or a marker that does not fit is a
shared diagnostic. No attribute executes or changes ownership or cleanup. Only
`@reference`, `@drop` and `@finish` use the prefix form. The shared
compiler diagnoses site errors and illegal markers. Rust reports unavailable
representations at the selected operation and unsupported imported attributes
at their use with `RUST_ATTRIBUTE`.

Check indexed reads and writes with effectful operands, nested bounds,
test-mode faults and a release on overwrite. Compare attribute output
and duplicate-symbol refusals, CPU lanes against scalar reference values
on both hosts, and allocator traces including partial failures. Run pointer
cases under both Miri models. Record the comparison with handwritten code
under the same checks and platform features, with 1.1 times as the goal.

### Shared inputs and current limits

Read [typed markers](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md)
from `Program.attributes`. Use the core identity or the imported binding.
Read argument names, values and sites from the arena. Shared diagnostics
ATTR01–03 precede emission. Reject class alignment above 536870912 bytes
and unsupported record alignment. Reserve C names across closed instances
and native inputs. Require a non-generic synchronous infallible function
with C-compatible arguments and result. The reader collects no_mangle and export_name from the inspected
crate's Rustdoc index, including private and hidden definitions. Its
cache is separate from public-only documentation. Reject a conflicting
cname at its attribute before writing. Visibility still controls imports.
Symbols contributed solely by binary objects, build scripts or transitive
crates outside these documents require the final native linker.
A structural alias has no independent layout. Use a class for alignment. General imported macros with typed
arguments still require descriptor support.

Use [Bound.check(test)](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md)
with `options.test`, copied directly from `plan.test` by the command. Keep each index expression once.
[SIMD](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md)
loadAt and storeAt and [pointer operations](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md)
remain unchecked under that flag. Resolve each native crate from the package’s own
`tsonic.json` and `Cargo.toml` in `libs/{memory,pointers,simd}`. Check installed cases under both build modes.

For a Tsonic body the only extra rule is a whole-operation `requires`
with text. Check the body, its arguments and nested calls independently.
The shared checker requires an acknowledgement at the call or construction,
including calls through an interface or a bounded type. A conditioned
implementation requires a conditioned interface. An unconditioned method
can still be called directly. Refuse an erasure that loses the condition.
Emit only the checked delivery and preserve the native contract.

### Rust attribute identities

Shared assembly admits `cname` only for a single function without type
parameters. The same symbol on separate declarations gives `ATTR03` with
both sites, including across library roots. Rust reserves `main` and
validates the ABI of each selected function.

Part 27 supplies one row for each checked marker. Match a closed subject
by its origin. Preserve record alias identity through layout selection.
If the target cannot represent that distinction, diagnose the marker
before emitting anything. Use the row's site for unavailable attributes.
Deprecation always compiles. Print Rust metadata on a distinct item or
field. For a parameter, structural alias or structural field, print the
quoted source label and message as one line comment in the root. Never
deprecate its containing function or another alias of the same layout.

A described derive macro arrives through an ordinary import. For example,
`import { Serialize } from "serde";` followed by `attr(Serialize);` on
a class requests `#[derive(serde::Serialize)]`. Look up its native path
by the bound item ID. An alias in the source cannot change this path.
Preserve all requested derives and omit a duplicate of a trait generated
by the layout itself. A text supplied by the program cannot name a derive.
An attribute macro needs a described argument contract. Macros called
with an exclamation mark and helpers with untyped syntax stay in native
files. The shared reader reports unknown imports and invalid marker sites.

### Unknown values

Keep a present absent value distinct from an empty Option. Use signed
128-bit storage for all integer inputs so every uint64 survives. Widen
floating inputs to f64. For an integer question reject negative zero,
non-finite values, fractions and out-of-range values. For a floating
question compare the widened answer with the input, preserving signed
zero and accepting NaN. A handle retains its native identity through
a thread-local reference count. Only a native adapter can ask for the
concrete handle. External class bindings are still required to import one.

For a sparse `FilledConstant`, emit the repeated zero once. Apply each
changed position in ascending order with `core::mem::replace` and wrap
the displaced zero in `ManuallyDrop`. Each position occurs once. Zeros
are numbers, false, absence or arrays of zeros, so none owns storage.
This keeps a sparse array of nullable text in a static initializer.
Rust cannot evaluate the destructor of an overwritten Option<Text>
there even when its value is None.

Use `core::convert::Infallible` for `never` in a type position, including
inside Result. A native diverging expression coerces to it. If the
verified call has no normal successor, finish the success path with
`unreachable!()` after emitting its failure and release edges. A violated
native non-return promise must never lead to unchecked execution.

### Single lookup for map updates

For an adjacent read and replacement on the same map and stable key,
the emitter may pass the old optional integer directly to a wrapping
addition. Both the missing value and the increment must be constants.
Keep the existing key on a hit and clone a borrowed text key only on
insertion. Match the verified optional test, both branch writes and
the exact inputs. Never remove an explicit copy, release, flag change,
fallible operation or observable evaluation. A vacant slot can change
during growth or compaction. Probe again only in that case.

### Private lists for joining text

A synchronous routine may store references in a local list that starts
empty and is used only for appending a read-only text parameter and
joining. Verify every use and the sole initialization before choosing
the local representation. The parameter lives through the join even
when the append executes repeatedly. Keep the owned list for explicit
copies, reassignment, escaping lists and all other sources. Both forms
share checked length measurement and return owned text.

### Local search offsets

A pair of positions from two searches on one stable text input or
constant read loan may use byte offsets when both optional results
are confined to null tests and the same slice. Each offset comes from
a UTF-8 search boundary. The proof establishes common origin, not order.
Two independent searches may find the right delimiter first. Use
checked subtraction for a length and preserve the original wrong-order
failure and site. Retain ordinary positions for escaping or mixed inputs.
