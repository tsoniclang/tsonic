# 2. Values

[Lowering the checked program](../lowering.md) owns Rust form selection and the safety boundary.

How each closed type is represented in Rust. `layout` decides it once for the whole program, and `emit` asks it. Loans in values are in [part 3](03-loans-and-releases.md), function values and interface values in [part 4](04-functions.md), tasks and sequences in [part 5](05-tasks-and-threads.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/shape`, `emit/types/typing` | scalar types and their composition into the Rust type of a closed value | |
| `emit/slots/space`, `emit/body`, `emit/values/build` | use the shared construction run to assign the complete value | deriving first stores |
| `layout/class` | class identity, native owners and field names | functions of the struct |
| `layout/union` | native spelling of each part for the manifest, value and loan | deriving the optional payload |
| `layout/box` | physical indirection on selected inline edges | ownership groups |
| `selection/arguments`, `emit/types/typing` | Send and Sync bounds and the selected owner representation | granting source transfers |
| `layout/layout` | the answers of all files of the folder | |
| `emit/types/struct`, `printer/struct` | fields in order, derives, private identity byte, getters and release | layouts |
| `emit/types/variant` | enum and loan arms, conversions using part 3 projections | forming raw addresses |
| `emit/body`, `emit/values/array`, `emit/values/constant` | making objects, arrays and constants | |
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
| String | static UTF-8, borrowed str, owned String, Text for a retained claim | the same |
| `Position` | a struct with a `Text` and an offset | `usize` |
| class, also with `@reference`; record | a struct in place | the same |
| Array `T[N]` | `[T; N]` in place for positive N, `tsonic_runtime::Empty<T>` for zero | the same |
| List `T[]` | `Vec<T>` | the same |
| `Slice<T>` | `&[T]` or `&mut [T]` with a known lifetime, use the original selected range | `&[T]`, `&mut [T]` |
| `Map<K, V>`, `Set<K>` | `Map<K, V>`, `Set<K>` of the runtime | `HashMap`, or `IndexMap` of a crate |
| `T \| null` | `Option<T>` | the same |
| other unions | a generated `enum` | the same |
| function | function item or typed closure as in part 4 | `Box<dyn FnMut>`, `&mut dyn FnMut` |
| interface | `Box<dyn Shape>` with a generated trait | `Box<dyn Shape>`, `&dyn Shape` |
| `null` alone | `Option<Infallible>`. Its sole value is `None`. This keeps absence distinct from void, including behind a loan. | the same |
| `void` as a result | `()`, also when Rust omits the return type | the same |
| `never` | `Infallible` in every type position, including a result. | `!` for a diverging expression |
| immutable scalar loan | a Rust reference, or the loaded scalar at its last use | the same |
| loan for reading of another union | the union of the loans of its arms ([part 3](03-loans-and-releases.md#4-loans-that-can-be-missing)) | a reference |
| any other loan as an input | a reference | the same |
| any other loan in a value or as a result | tied reference or stable projection | a reference with a lifetime |
| `Shared<T>`, `Weak<T>` | std strong and weak handles by crossing | `Rc<T>`, `Arc<T>` |
| `Atomic<T>` | `AtomicI32` and the others of `std` | the same |
| Mutex, Guard | tracked native mutex, guard with owner token | std::sync::Mutex, MutexGuard |
| Task, Sequence, AsyncSequence | handle to a pinned activation ([part 5](05-tasks-and-threads.md)) | Future or iterator |
| `RegExp`, `Match` | structs of the runtime ([part 4](04-functions.md#13-regular-expressions)) | |
| `Error` | `Failure`: text, place in the source | `Box<dyn Error>` |
| `Unknown` | an enum of the runtime | `Box<dyn Any>` |
| a type of a crate | that type with the lifetimes of its origins ([part 6](06-libraries.md#5-forms)) | the same |

Use part 0, Field vocabulary and Components of the program tables. Primitive Entry is a collection position with a missing sentinel. An Index is a u32. StaticValue supplies bits for specialization, never a runtime parameter. Class with no category uses section 3. Value, Owner and Handle use the native value, unique resource and identity binding of part 6. Keep requiresFinish and field visibility independent of Rust destructors. Boolean uses bool. Emit constants Scalar from typed bits (Bits), Text from a literal, Absence from its empty representation, Pattern through part 4, Aggregate and FilledArray per section 11, and Callable via the declared instance or external.

**Divergence.** A native diverging expression coerces to `Infallible`. If the checked call has no normal successor, emit its failure and release edges and finish the impossible success path with `unreachable!()`. A broken native promise must never lead to unchecked execution.

**Small numbers.** `numbers/small.rs` owns both encodings. Use the
rounded bits in `Program` for a constant. Convert a runtime value from
the exact integer or from the sign, significand and exponent of its
source format directly. A single nearest-even rounding selects the
result, including at a subnormal boundary or carry into infinity.
Preserve both zeros, subnormals, infinity
and NaN. An arithmetic operation rounds at its own width. For the two short formats the native runtime uses binary64 intermediates for basic operations where the significand bounds in `numbers/small.rs` exclude a second rounding error. Convert directly back to the selected format after every operation. Use a hardware
instruction where its rounding and exceptional cases agree. Otherwise
use integer significands with guard and sticky bits (quotient and
remainder for division). [Part 4](04-functions.md#12-numbers) owns
operator selection.

Read a provider's plain requirement at its parameter. Check the native ABI there. The Rust type gives no further source capability.

## 3. Classes and records

    @reference class Point { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }

    pub struct T0 {
        pub(crate) stride: [core::mem::MaybeUninit<u8>; (core::mem::size_of::<(i32, i32)>() == 0) as usize],
        pub(crate) field0: i32,
        pub(crate) field1: i32,
    }

The public alias is `types::Point`. A Rust caller gets it from an exported function. Only ordinary records have a public field constructor (part 1, Names).

- **Fields** are named in the written order in a class. In a record they have the order of `RecordLayout`, which is sorted by name. Rust orders them in memory as it likes, which leaves the fewest gaps. A program cannot see it.
- **A record** is a struct like a class. One closed record type has one struct in `tsonic_types.rs`, whatever modules use it.
- **An object of a `@reference` class** is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move.
- **No fields.** Emit a unit struct and its value by name. A record factory returns `Self`. Only a class with reference identity keeps `empty: u8` set to zero. Two simultaneous objects of that class need distinct addresses.
- **A reference class with fields** needs distinct addresses even if all its fields have size zero. Rust computes the size of the tuple of field types at compile time. A private-to-the-backend marker array has one byte when that size is zero and zero bytes otherwise. Its element is `MaybeUninit<u8>` so a partial constructor never has to initialize a hidden user field. The marker carries no data or release obligation.
- **Ordinary construction.** Ask `construction(program, code, outline, begin)` from part 24 §3 once, using the body outline. For a complete run use one assignment of a struct literal. Keep each earlier argument and any failure in its original position. Index each granted write by its field from the shared run. At a first installation take the operand for the literal directly. Emit no store or destination projection for that field. Keep the order of installation even when it differs from declaration order. Preserve the routes at Begin, each Replace and completion, and Complete. Record each input beside its position among the route actions. Bind an input at that position if work intervenes before the last installation. Place adjacent final inputs in the literal itself. Form the whole at the last installation before its completion actions. A zero-field run needs just its value. Allocate no field guards for a complete run. An independent conditional duty on the destination follows part 3.
- **Constructor fields with explicit ends.** In a straight-line constructor with no whole receiver access and unconditional receiver releases, the existence of a hook or a field release does not require contiguous storage before handoff. Retain each explicit release in the shared projection. Consume the separate local at a checked field end. For a checked whole end, assemble the initialized fields in declaration order and run that whole end, including its hook, once. Successful handoff uses the same assembly. Preserve conditional storage and genuine whole-address requirements.
- **Other construction.** With no grant use separate field bindings and the original stores. Declare the bindings once in the block that covers the last checked end. Do not shadow them at Begin. For a constructor receiver use part 3 through delivery. Use part 3 storage for branches and one result at handoff. With `this.left=open(a); this.right=open(b)` the second failure can have this form.

      let left = open(a)?;
      let right = match open(b) {
          Ok(v) => v,
          Err(e) => return Err(end_left(left, e)),
      };
      Ok(Pair { left, right })

  Keep fields through local catches and pending returns. Constructor completes at delivery.
- **Several constructors** have separate private instance names, such as `m0::f1` and `m0::f2`. Their callers supply the checked arguments in order.
- **A struct has no `Drop`**, so a field can be moved out of a variable, as the language allows. What it releases is in [part 3](03-loans-and-releases.md#7-releases).

Use selection.contents inline candidates. Cut Rust size cycles deterministically with a private block, excluding pointers and empty arrays. Take recursive release groups directly from part 24, Structure.

Keep a live loan tied to its owner. For a transferable selection retain its indices with the backing and reborrow only under the original rights. Never recreate a reference after its owner was consumed.

## 4. Absence and unions

For `f<K>(x:owned<T|K|null>)` substitution can leave just K and absence. Read conversion for each Widen. It gives both closed types, the reachable alternatives, payload, absence and access. Test the incoming representation once. Take an owner, or reborrow the original backing for a read. A change loan keeps its exact type. Package directly into the destination. In a proved non-null arm `Some(k)` gives `k`. No singleton enum, implicit clone, alternate proof by tag intersection or retest of a changed place.

Use a pattern on the selected payload. Hold the matched borrow, split disjoint fields together and never borrow a parent through a live conflicting child.

**Absence.** Use part 24's unique optional payload for `Option<T>`. A missing `Option<Unknown>` differs from a present Unknown holding absence. Rust chooses niches.

**Other unions.** Use an enum with one case per closed non-null alternative. Wrap it once in Option if absence remains. Use one name allocation for the public type and all needed companion forms. The next loan enum illustrates private erasure. A public Rust borrower uses lifetimes and private fields as in part 3.

    type Item = Circle | string | int32;

    pub enum Union_1 {
        Nominal_c26b02cc(Circle), Int32_1adaaabc(i32), String_1027a409(Text)
    }
    #[derive(Clone, Copy)]
    pub enum Union_1_Loan<'a> {
        Nominal_c26b02cc(&'a Circle), Int32_1adaaabc(i32), String_1027a409(&'a Text)
    }

- `A | B | null` uses `Option<Union_1>`. A niche is an optimization. ABI and correctness do not depend on its presence.
- Name each arm by its part in the manifest. Use the type kind, an underscore and part 24’s closed code, including any extension. Use this spelling for the value, its loan and every pattern. Keep the order of the checked arms. Adding an earlier class must preserve a Rust client that constructs and matches a public arm.
- **A test** is `matches!(x, Union_1::Int32_1adaaabc(_))` or `is_some`. A test of several arms joins their patterns with `|`.
- At a single branch use `if let` for the selected discriminant or variant when part 24 grants the test at its use. A temporary predicate store may disappear only with its own placement grant and a single whole filler. Keep a raw access inside its existing boundary. An independent later projection still uses its checked place, including any intervening change. An ordered chain uses one `match` as before.
- Use a pattern at the place. Combine a proved conversion into a Rust match only if the order and access stay identical. Missing alternatives in the native match must be excluded by the checked proof. Use a safe invariant failure for an impossible arm. Do not introduce unsafe unreachable code to satisfy exhaustiveness.
- `Widen` from a payload can be `Union_2::Int32_1adaaabc(x)`. A conversion between enums remaps each checked arm. Share one conversion only for identical source and target representation, access and admitted alternatives.
- **From a value that is only `null`** a union needs nothing. What gave it still runs: it is a statement of its own at its place, and the union is `None`.

| Other form | Why it is not used |
| --- | --- |
| a tag with the same number in the whole program and a `union` for the content, as in the Mojo backend | Getting wider would cost nothing, but Rust could not use unused bits for the tag, nor check that a `match` has all arms. The native form is as fast for a test (R13). |

**A field that several members have** (`SharedStep`) is a `match` for each read or for each loan, and the loan then has the address of the field. If all members that are left have it at the same address, the optimizer joins the branches.

**Closed shape tests.** With all or none of the arms selected, evaluate the place once by reference and use the known answer. A shared field in a nullable type with one value arm projects through the option payload. In a tagged union use the field position supplied for the selected arm. A shared step reaches an owned value. Only a field step may introduce another stored loan.

**Copying after a test.** A `Copy` can name the whole union although `is` has excluded some arms. If all arms can be copied, the enum has `Clone`. Otherwise the copy is a `match` over the arms that are left.

## 5. Fixed arrays

The extent is closed before emission. Use one native form per closed type at construction, access, public boundaries and in the result of an unfilled operation. For `unsafe(()=>unfilledArray<int32,2>())` the result is `[i32;2]`. For `unsafe(()=>unfilled<uint8>(n))` it is a `Vec<u8>` of length n. The adapter may initialize zero-valid Plain elements before making the length visible. No reference to uninitialized T is allowed. Keep the caller’s write-before-read obligation. On failure free the storage without ending unwritten elements.

Every `T[0]` uses `tsonic_runtime::Empty<T>` in storage, arguments, results and constants. Rust requires a finite element layout even for `[T; 0]`. The language allows a class to have a field of its own type at zero extent, directly or through another class. One zero-sized marker `PhantomData<fn() -> T>` retains the element type without a layout dependency or allocation. Its `Deref` and `DerefMut` supply empty slices, and its `Copy` and `Clone` bounds match those of the native array. Construction and release visit no elements.

Select the collection once. Coerce a positive array or vector to its borrowed slice. An Empty marker supplies an empty Rust slice by reference. Convert at boundaries that require a native `[T; 0]`.

For positive N use `[T; N]` in place.

- ArrayBuild gives `[a,b,c]` or `vec![a,b,c]`. ArrayFill uses Empty at zero extent without an element default. Otherwise apply part 0, Results, with independent array initializers.
- Use ElementStep and its optional Bound as described below. An Index alone adds no operation.
- `length` is a constant, and `exchange(i, j)` is that of [section 6](#6-lists-and-slices).

## 6. Lists and slices

Choose the list representation once in layout. Use shared part 24 §3, `storage(program, selected)`. For a whole list obtain the node with `selected.loans.nodes.slot(body, slot)`, its group with `group(node)`, then its requirements with `needs(group)`. No answer, or null for Unknown, needs a general Vec. Never repeat the group analysis in Rust.

Only a known group without lengthChange, capacity or removal can use a fixed representation. Require an exact extent uniform across all constructions for an array. For a borrowed input with a matching interval use a slice with the read or change right of that input. Respect both readProjection and changeProjection in every member. The group grants no access, reuse, or change in ABI. Whole transfers and direct calls use the same selected representation. Maps, sets and text retain the general representation in the absence of specific evidence.

A slice uses the loan forms of part 3. No element borrow grants ownership of a Vec header. Preserve the checked backing, live range and permissions when the slice is stored. For `save(xs.slice(i,j))` a tied argument may use `save(&xs[i..j])` after the checks if xs survives every retained access. An adapter-local copy is invalid if the receiver can see later writes. A foreign length does not authorize access to spare capacity. A transfer ends the old claim once.

| Operation | Output |
| --- | --- |
| `count` | Use `list.len() as u32` under the count invariant. Where native lengths can enter unchecked, use `list::count(list.len())` to enforce the limit. |
| `add` | `push` with a proved growth bound and sufficient room. Otherwise `list::add` checks for terminal exhaustion before push, including zero-sized elements. |
| `reserve(n)` | For `n > capacity` call `reserve(n - len)` once. The request is total room and the count does not change. |
| `insert(i, x)` | `insert`. Preserve the earlier Core check `i <= count` and enforce the same growth limit as add. |
| append of a `Slice<T>` | `spread_slice` of the runtime: `extend_from_slice` |
| owned append | `spread_list` moves the Vec into an empty, unallocated destination. `[...move(xs)]` keeps the allocation. Otherwise append elements. |
| fresh allocation for a literal | For a single leading spread request exactly `extent + extra` slots per part 0, Capacity and cost. Keep spare capacity on reuse. |
| `pop` | `pop()` |
| `remove(i)` | the check, then `remove(i)`, which moves the later elements down |
| exchange(i,j) | both checks in order, then `xs.swap(i,j)` only for unequal indices |
| `replace(place,value)` | `std::mem::replace` on the selected writable place, returning the displaced value |
| clear, smaller resize | Use `clear()` when there is no end to observe. Otherwise detach all removed elements first. Retain capacity. End them backwards via part 3, even after error. |
| larger `resize` | borrow the fill value once, copy it once per new element, leave the old prefix in place |
| `part`, `partToChange` | check both bounds before ordering, then borrow the selected slice |
| an array or a list as a slice | `as_slice` on the place |
| `at[i]` | evaluate once, honor Bound and its error route, then use the checked element |

- Use safe indexing after the required Bound or on a proven position. A missing proof gives no unchecked native right. Use `swap` for exchange. Use `get_disjoint_mut` only for simultaneously live elements with established disjoint rights.
- **Subscripts.** `emit/operations/list` writes the checked failure at Bound, before any later work. `emit/values/place` follows only the exact `ElementStep.bound` of a selection. Keep the iterator reference for a traversal. Otherwise `tree/expression.Element` records the owner, saved index, access mode and any row 25 premise. A missing bound denotes a statically valid selection. `printer/code` writes `xs[i as usize]` for lists, arrays and slices after the required check or static proof. Let the selected place inherit only its owner's access requirements in `printer/access`. Never derive an address from a cast or element stride. The element is a place through its last field, store or reborrow. There is no second failure or selection statement.
- **Row 25.** Only a linked Below Bound that can fail, explicitly acknowledged in an ordinary build, permits this single subscript to use `get_unchecked` or `get_unchecked_mut`. Keep the site on the element. In a test build keep the Bound and ordinary indexing. Never infer a premise from a matching index, adjacent instruction, enclosing expression or routine. `emit/routine` records the presence of a selected exception in its own expression range on its calling convention. `printer/module` places just that routine and its generated entries in a private sibling module, reachable by its original internal path. There is no callable unchecked indexing helper. Evaluate the selected owner and saved index outside the exceptional operation. The source author guarantees this index is below this length, and checked loan rights still govern mutability. Write this premise and site at the access. A false premise can cause undefined behavior. Keep every other access subject to its own proof.

- For list replacement use section 7.
- A `Vec` in Rust can have at most `isize::MAX` bytes. Counts of the language are `uint32`. Keep the count representable before a growth, including append, and at native entry. Never truncate it. Exceeding this range is exhausted storage. End the process without a catchable error.

## 7. Text and positions

Use `&str` for a temporary observation, `String` for owned data and static text for literals. A retained range carries its original text and UTF-8 byte boundaries. Validate bytes once at ingress. Use a shared backing only for outstanding claims that need it. Use std storage and typed slices.

Build a join, replacement, case change or template in a local `String`. Move the finished buffer once into its destination. An arbitrary Text claim can be copied, retained and sent to a different thread. When this general form is required, a dynamic value owns an `Arc<String>`. A literal uses `&'static str` and no allocation. A retained dynamic part shares the same allocation. Keep both bounds relative to the original owner, including on a slice of a slice. Use two u32 bounds when both fit and a shared descriptor with full native bounds otherwise. No truncation. Preserve the three-word optional text on the 64-bit target.

Use a literal subslice for a part of a literal and the empty literal for an empty part. Retain a part for slice, tail, trim, split, a match or a group. Use the same checked range for slice and its immediate byte count. Do not keep a separate chain of parents. Read with native string slicing, without rescanning bytes. Compare and hash the selected contents. The same range of the same storage is a constant-time equality case. A position remains valid on an independently allocated equal text.

On extension use `Arc::get_mut` only for the whole dynamic string. A shared value, literal or part copies exactly its selected prefix into a fresh string before extension. Short-lived builders never test uniqueness per character. Use native formatting of prepared arguments and decimal integers.

Use the prepared receiver of a native list or text method unchanged. Preserve the explicit reference to the selected place through the method call, including a method obtained by Rust dereference coercion. Removing the reference would ask Rust to infer a new loan.

Use the ordinary methods `is_empty`, `contains`, `starts_with` and `ends_with` on a borrowed receiver. A single literal scalar is a char. Borrow any other needle as `&str`, including a combining sequence or the empty text. Use the generic Needle trait only for operations that must also keep positions, split or replace. Use `len()` for bytes and `chars().count()` for scalar count with the same checked width conversion as a list. Keep the language whitespace predicate for trim and preserve the owner when the full text survives.

Ask part 24 §5 Nesting.presence at a two-input find or findLast.
Only a granted position test can use a bool. Follow the existing
Fillers links back from that test to give its whole holders, including
read loans, the same physical bool. If the links cannot name all
holders keep the position representation. At the original search
emit contains with the same prepared arguments. Preserve each transfer
and write. Test absence by negating the bit and presence by reading it.
Any further negation stays at its own use. A start argument, another
observer or an escaping position keeps the complete search and checks.
This grant never licenses a byte offset for a walk.

For Join use the prepared arguments once. `join` allocates for the measured UTF-8 length. Use the numeric formatter for templates. Preserve input rights through the last read.

For `text.slice(a, b).byteCount` or `text.slice(a, b).isEmpty`, require both sole-use placement grants from part 0, from slice to the read loan and from that loan to the observation. Keep the three checked inputs, both source checks, the order check and the failure route at slice. Save only the UTF-8 byte count from that checked range. For isEmpty compare it with zero at the observation. An empty UTF-8 string is exactly a range of zero bytes. No text or view survives the call. Otherwise keep the ordinary Text. Compare success and both failure kinds with an escaping slice and check allocations on a long input.

### Replacement of a prefix

Read `prefix(write)` from part 0, Prefix links. Follow Direct or the executed Arm store through transfers and Widen. Keep the saved place, indices, active tag and all operand checks. Never repeat a condition. With no grant, emit ordinary Copy and Join or the ordinary list build at their stated steps.

With `canGive`, keep the destination intact through suffix evaluation. At Replace substitute the old contents for the named prefix copy and matching disposal only. Check actual uniqueness there, including any copy saved by a callback. Grow unique Text geometrically via `Text::extend`. For a literal or shared buffer copy the prefix once into private storage. Install once.

For a granted read leave the prefix in its original place. Accumulate only the suffix in the incoming text or list. A single text already owns the entire suffix. Move that claim into the incoming value without formatting it or allocating another buffer. An empty suffix uses the empty text. Keep the end of the incoming claim on failure. When a choice supplies the prefix, record which source ran in this visit. At Replace extend the destination and swap the buffers so the ordinary install receives the full value. The old end then disposes of the spent suffix storage. Match the checked union arm on both sides if the payload widened.

In `s=s+(p?part():".")` failure or close before Replace leaves s intact. End the prepared operands. Later cleanup sees the installed result. Keep these facts across a wait. For `s=s+indentOf(s)` finish the read first and obey the same grant. `s=s+s` keeps both inputs.

For the granted initial list append, keep suffix elements with their actual duties until Replace. Extend the destination Vec with `push` or `append`, preserving capacity and growing geometrically. Handle a failure before transfer with its supplied cleanup. For both types require linear total work only for the granted chain under part 0, Capacity and cost.

For a fixed suffix of individual scalar additions in the same block, each addition can keep its value in a Rust local. Follow the granted Direct links. Evaluate each operand at its own step. At Replace push the saved values in that order and transfer the buffer. This avoids allocating a second Vec per iteration of `xs = [...xs, n]`. Keep the Vec for a dynamic suffix, an arm, or elements with release duties. Check both the allocation count over repeated growth and the old contents when a later operand fails.

### Scalar text

Read UTF-8 by scalar boundary. Use part 24, Tables of Unicode, for case and trim. Convert UTF-16 offsets by counting encoded units. Use strict decoding and `char::from_u32`. Apply part 0, Results, for all position and conversion cases.

**`Position`** has the text and the offset in bytes. An offset is always at the beginning of a character. A position of an unequal text fails with the fault of the language. The comparison of two texts looks at the two addresses and counts first, and at the bytes only if these differ. `next`, `previous`, `after`, `code`, `find`, `findLast`, `offset16`, `at16`, `offset8` and `at8` are functions of `runtime/text/position`. Retain both source claims even for two local searches of the same receiver. Check the sources and bounds order at the original operations.

In src/emit/values/text.ts select the two byte operations by their
checked builtins. Keep the site of offset8. In runtime/text/position.rs
reuse checked to require equal text and list::count to convert the
stored byte number. For at8 use str::is_char_boundary, which accepts
zero and the end and rejects interior bytes and offsets past the end.
Only construct a position after that check. Neither conversion scans
for an offset, builds a table or copies the bytes. The two functions
are the six lines approved for the private representation. Update the
exact file digest in test/architecture/native.test.mjs. Check the
boundaries of `a😀b` and a position of another text in
test/output/offsets.test.mjs.

For R15 read shared part 24 §5 `textWalks(program, code)` once per
body. A non-null `source(slot)` identifies an unchanged borrowed text
throughout the walk. Represent that position locally by a byte offset
of type `usize` and a nullable holder by `Option<usize>`. Keep absence
distinct from the boundary just past the last scalar. Copies, projections
and assignments use the same representation. Evaluate each input once
in the original order. Start at zero and end at the UTF-8 byte length.
Read the first scalar of the suffix for `code` and `next`. For `previous`
read the last scalar of the prefix. Add or subtract that scalar's UTF-8
width only on success. No scalar gives absence. A null proof leaves the
complete position and all checks in place. Check both paths in
`test/output/offsets.test.mjs`.

Use `number_text` for Join and Parse under part 0, Results. Keep the original numeric format through formatting and round from digits directly to that format.

### Selected Rust forms for positions, storage and values

Use a single decision per checked place and operation. The following rules refine §§7–9 and the bindings in 1 §6 and 3 §§3–6.

- For a Find whose sole observer is builtFound according to Nesting.presence, emit map::contains_key(&map, &key) at Find. Its result and the intervening single-source copies are bool. The observer reads this value. Other searches keep their position or fault. Read the key and value through references to the indexed live slot. A mutable entry cannot reborrow all entries while a distinct entry is lent. Retain the checked exclusive projection in that case. Preserve insertion order, holes, replacements and end order.
- Use Rc or Arc with their Weak family selected by cross. The sealed family provides construction, downgrade, upgrade and into_inner. Each planned strong end consumes its handle once through into_inner. The native handle owns ordinary destruction without a separate presence flag or Drop wrapper. A planned last release invokes the stored end after upgrade has become impossible. An unwinding or plain native drop destroys only the payload. A recursive last release queues the owned payload in a box on the existing deep-end walk. The erased queue owns a box for each such step. Expose &T from Shared and Guard and &mut T from the exclusive Guard. Reentry and poison handling remain in the lock owner.
- For fixed indices at a single simultaneous call use get_disjoint_mut on the original array. A stable scalar index can stay in a saved read, including a constant index, at the checked operation. Do not combine earlier grants. When constructor arms write fields only, each path can initialize the same separate field locals before a struct literal. Keep contiguous storage on a whole receiver use and the existing guard on conditional end obligations. A union argument obtained by widening a borrowed alternative has no complete enum to lend. Keep its tagged loan. Use if let for a direct alternative test and match for a supplied chain, retaining each uncombined projection.
- Keep operands in their original order. Share the active checked access scope with nested arguments of a checked call and the initializer of a fixed constant. Never extend it to an adjacent statement. Keep the authored spelling and every evaluation of a source assignment. A store overwritten before the binding's first emitted observation can have unused_assignments on that store alone. Omit unused temporary names when an observer consumes no operand. Separate assignments in exclusive resume arms initialize once. A direct terminal return does not continue the loop or complete the protected body. Keep declaration attributes with the type they name. The executor helper for native completion and native aliases can be required by the provider surface but unused by the selected program. Limit dead_code to each such item.
- Carry the saved reference through every single-source temporary that delivers the checked loan. The producer and the receiving local must have the same Rust type. Neither the position nor its check is recomputed.
- In the final statement tree, two writes that initialize one constructor part in opposite arms count as one initialization. In a loop, a straight suffix ending in return may include a branch whose arms only compute values and finish normally or return. No such path repeats the preceding stores. A complete guard payload in an if let needs no outer parentheses. Retain the grouping on a projection that continues through a field.
- For a direct external call with an uninhabited result and no normal edge, keep the explicit unreachable!() required by §2. Rust also sees that Infallible has no value, so it warns about the required assertion. Limit allow(unreachable_code) to the block containing that invocation and assertion. Keep normal arguments, failure handling and every subsequent statement under their existing lint rules.
- Exercise the combined forms with membership and indexed access, two elements, a held update, a conditional constructor, optional and widened values, last-owner release, failed recursive locking, non-divisible lane counts and the installed library clients.

## 8. Maps and sets

Use std HashMap or HashSet when shared facts exclude observing order, including ends. Otherwise use the following ordered form.

`Map<K, V>` is a list of entries in insertion order and a table of positions. A set has entries without a value. Preserve average constant lookup, insertion and removal. An update in place keeps its ordinal. For `m.remove(k); m.set(k,v)` remove the old slot, then append a new one. The Rust insertion path uses `entries.push(entry)` even if there was a gap before a surviving key. Rebuilds keep the relative order of all live entries.

- Find performs one search. By its fails and misses fields use the entry for presence, fault on a required miss or give None on the optional loan miss. The successful projection reuses that position.
- Emit each get and update in order. A successful get stores the index as a hint in a relaxed atomic. An exclusive update checks it after any compaction. Require range, occupancy and the actual key. Otherwise probe normally. A clone starts without a hint. No reference or authority survives a call.
- A key that is removed leaves a gap. The gaps are closed when more than half of the entries are gaps, at the next change and never during iteration. When gaps alone would exhaust the 32-bit position space, compact before extending the storage. The sentinel is `u32::MAX`. The last index of a full collection is one less.
- Determine membership before reserving space for an insertion. A replacement must never grow the table, even at the load limit. On a miss retain the free position unless the table is rebuilt. Reprobe a rebuilt table before storing.
- On a hit builtPut and builtReplace keep the key and end the duplicate first. For builtPut follow part 3, EndRemaining. For returns and set membership use part 0, Steps of built-in calls. Reserve live room allowing for gaps and table load.
- For Entry expose a borrowing `map::entries` iterator over occupied slots with their indices. Detach on clear and keep capacity for reuse.
- The hash function starts with a random number of the process and multiplies and folds 8-byte words. Fold a 32-bit integer directly as the same four bytes and tail length. Linear probing stops at a free slot. Deletion shifts a following slot into the gap only if its probe sequence crosses that gap.

`HashMap` has no order. The crate `indexmap` has the same form as ours, but removing an entry either puts the last one in its place or moves all later ones: 376,000 ns with 200,000 entries (R14).

## 9. Shared, Weak, Atomic and Mutex

Use `SharedOwners(program, selection).cross(payload)` once per closed payload. Confined Shared and Weak use `Rc` and its Weak. Crossing ones use `Arc` and its Weak. Require Rust Send and Sync independently. Each planned strong end consumes its handle through `into_inner`. Only the returned payload owes the final end. Every competing planned release participates. A plain drop cannot deliver an end error.

Use the ordered operations and representations in §14.

**`Mutex`.** Pair the native mutex with a thread owner token. Test reentry before acquisition unless excluded by a shared proof. A guard carries the token and `MutexGuard`. Follow part 0, Results, on release and reentry.
Its planned release clears that number before the native guard unlocks.
A failure on the reentrant path leaves the first guard untouched.

**Bounded library operations.** The Rust provider in
`platform-rust/src/threads.ts` declares the contracts of shared part 14
§4. Select the same native module and export as for any checked external.
A fresh callback receives a group valid only during this invocation.
An owned job tied to the receiver must retain its borrowed referents
through join. Rust needs the actual region on the token and the job.
Only a proved worker environment crosses threads. Reserve before handoff,
end a refused job, join in registration order on both exits and apply the
first worker failure before ending the parent environment (shared part 9
§6). An erased callable with an unbounded lifetime cannot stand for this
interface.

The runtime API in `runtime/sharing/mutex.rs` exposes the condition
factory, wait and the two signals. No operation gives access to an
unlocked guard. Each condition owns a separate std Condvar and the
mutex's stable identity. Its invariant type parameter carries no payload.
Use the declared spelling `signalAll` at the native method alone.
A mutex starts with identity zero. At first binding reserve a nonzero
64-bit number without wrap and install it by compare-exchange. Concurrent
factories use the winner. Exhaustion with no installed identity fails.
A move carries the number with the mutex. Identity comparisons need no
publication of payload data. The lock publishes that data.

Verify the identity with the guard still held. A mismatch leaves every
field intact. Keep the original obligation in the guard. Take its
MutexGuard from an Option and clear the owner marker. Condvar wait
registers and releases the lock together. Recover a poisoned guard as on
initial entry. Restore the guard and thread marker before returning.
No callback runs in the gap. Final drop clears the marker only while
holding the lock. Check independent wait sets on one mutex, mismatched
guards, moves, notification during release and one eventual unlock
after wake or failure.

## 10. Copies

Use `copies(type)` for explicit capability and the actual Copy for each verified occurrence. The forms below implement that row.

| Value | Copy |
| --- | --- |
| bitwise Copy representation | Rust copy |
| Text, Shared, Weak, pattern | clone the permitted handle |
| eligible records, classes and unions | field Clone where equivalent, otherwise generated copy of the active contents |
| list, map, set, array | no whole Copy under part 0 `copies`. Element copies belong to their individual operations. |

A verified copy after narrowing may exclude a noncopyable arm. In that case match by reference and clone only the remaining payloads. When converting to a smaller union, name only arms of the destination. A missing arm is unreachable by the shared proof.

Use the selected part edges to propagate native Clone needs. Counted fields, native aliases, recursive blocks and fields without a permitted copy preclude a bitwise copy. A derive gives no language permission.

Derive `Clone` only for a copyable representation where field clones implement the prescribed copy. An explicit native owner declaration with `Copyable` promises an independent
copy through the Rust `Clone` trait. A handle can instead promise another
handle to the same object. Check the native trait at the reached class and
emit a qualified trait call so an inherent method cannot shadow it. A
missing implementation is RUST_LINK. Discovering `Clone` alone in Rust
never grants a Tsonic owner the copy contract. A raw move or a count increment cannot replace that call. Rust copies a value without a word only if its type is `Copy`, and then the copy is one of bits, which nobody can see. So Rust refuses an output that would use a value twice without an operation in core.

A slot with a number is read as `x`, and a slot with an owner as `x`, which moves it. The tree says which one it is, and the printer writes both alike.

## 11. Constants

Print an integer as decimal digits in the exact domain, e.g. `12i32` or `255u8`. A suffix fixes the receiver width even inside an expression with no expected type. Interpret the sign bit at the selected width, including the minimum value, and group negative receivers. Keep floating point bit patterns including signed zero and NaN payloads.

For a reachable module place store one typed value. Rust must establish Sync, including each nested field. Use a function item for a constant callable. Use LazyLock for a list, compiled pattern or allocated block. No write to a constant place is legal.

| Constant | Where it is | Loan of it |
| --- | --- | --- |
| number, truth value, `null` | written in place or `pub(crate) static VALUE_0: i32 = 10;` for a module place | the value |
| text, array, class, record or union of numbers and texts | `pub(crate) static VALUE_1: [Text; 2] = [Text::literal("a"), Text::literal("b")];` | `&VALUE_1` |
| one with a list inside. A map or a set cannot be a constant. | `pub(crate) static VALUE_2: LazyLock<Vec<Text>> = LazyLock::new(\|\| …);`, made at its first use, once for the process | `&*VALUE_2` |
| function | a function value with the code and no environment | the value |
| pattern | static `LazyLock<RegExp>` owning an Arc table on first use ([part 4](04-functions.md#13-regular-expressions)) | borrow the initialized value |

- A static address outlives a local loan. It grants no transfer across threads.
- If the constant is taken and not lent, a new value is made in place. A text costs nothing. Of a list a `clone()` is made.
- A constant without a name in the source, such as `comptime(names())` as an input, gets a `static` with a name of its own in the module that lends it.
- Native thread safety is required for the entire static type. Never assert Sync for a container to disguise a missing bound.
- Static storage stays allocated. Follow all actions on claims taken from it.

For a sparse `FilledArray`, emit the repeated zero once. Apply each
changed position in ascending order with `core::mem::replace` and wrap
the displaced zero in `ManuallyDrop`. Each position occurs once. Zeros
are numbers, false, absence or arrays of zeros, so none owns storage.
This keeps a sparse array of nullable text in a static initializer.
Rust cannot evaluate the destructor of an overwritten Option<Text>
there even when its value is None.

## 12. Sizes

- `usize` has 64 bits on every system that is planned. An index is `u32` in the program and is made wider at the address.
- Rust computes native layouts. Estimated size proves no alignment, ABI or validity property.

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
| text, positions and maps against part 0, Results and Traversal | cases |
| instances of one class and of one function that differ only in a type; constructors and methods with one name | cases: `generics`, `classes` |
| lists, maps and texts against programs by hand | cost |
| owners, weak owners and locks, also on eight threads | runtime |

## Target access

Use the optional ElementStep.bound by id. Null contributes no check. At Bound evaluate index and count once. Implement its guard with `fails && (test || !acknowledged)`. Keep the failed route even for an omitted check. Use the saved index when projecting later. A Rust subscript must never substitute a panic. Restrict raw projections to part 3.

| Shared decision | Rust output and owner |
| --- | --- |
| acknowledged access | Apply only its Bound policy above. Keep the original saved base, index and unrelated checks. |
| `attr(inline);` or a class with field attributes | `emit/routine` and the type emitter attach selected attributes to the declaration item. The printer writes `#[inline]`, `#[repr(align(N))]`, `#[unsafe(export_name = "...")]` on a single ABI-compatible boundary, and `#[deprecated]` with its message. Rust checks target alignment limits, layout conflicts, reserved names and representable ABI before output. Do not silently change a calling convention. |
| Imported attribute | The reader supplies the bound crate identity, path, allowed sites and typed arguments. Select the crate through the ordinary library link. Print a Rust attribute from validated components only. Unknown, incompatible, unsafe or unsupported descriptors require a source refusal. No text interpolation or macro expansion during inspection. |
| CPU SIMD | Keep Packed transparent over [T; N] with scalar alignment. Process f32 and f64 in complete fixed blocks with chunks_exact and finish the remainder in order. Use the scalar operation for every lane and round the product before addition. Preserve wrapping integer arithmetic, mask order, NaNs and signed zero. Use checked indexing, slice copies and array mapping for lanes, loads, stores, gathers and permutations, including zero lanes, repeated positions and unaligned subslices. Preserve the shared checks and leave reductions and conversions in the package. |
| Uninitialized storage, pointers and allocators | The memory package initializes zero-valid Plain storage before creating typed values, without granting a read or copy to the caller. The pointer package keeps raw pointers with provenance. No reference or read before initialization. The package owners track initialized ranges. Check size and alignment before allocation. Retain allocator identity and layout until deallocation, including after partial initialization or transfer. Handle zero-size allocations separately. An explicit heap allocation can fail through its declared result. Exhausting the language collection count terminates the program. Never substitute the global allocator for a selected allocator. |

For part 0 AttributePlace choose the Rust item by Function, Class, Record, Method, Field, Constructor or Parameter by the checked subject and position. Emit inline as a hint, align as repr alignment, cname as a C symbol and deprecated as metadata or a comment where Rust lacks that site. For an imported marker bind the descriptor or refuse at the marker. Do not execute a marker during inspection.

Check indexed reads and writes with effectful operands, nested bounds,
test-mode faults and a release on overwrite. Compare attribute output
and duplicate-symbol refusals, CPU lanes against scalar reference values
on both hosts, and allocator traces including partial failures. Run pointer
cases under both Miri models. Record the comparison with handwritten code
under the same checks and platform features, with 1.1 times as the goal.

### Shared inputs and current limits

Resolve `selection.attributes` in order. Read their arguments and sites from `Program.attributes`. Reject class alignment above 536870912 bytes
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

Native SIMD and pointer operations are provider calls with their own contracts. Use the installed crate's bindings. A test build changes only the Bound check.

### Rust attribute identities

Match each marker
by its authored origin plus member or parameter kind and position. A structural field index is not this key. Preserve record alias identity through layout selection.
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
Coalesce the same generated derive once. Refuse conflicting implementations at the marker. No derive by string.
An attribute macro needs a described argument contract. Macros called
with an exclamation mark and helpers with untyped syntax stay in native
files. The shared reader reports unknown imports and invalid marker sites.

### Unknown values

Keep the closed tag and exact payload, including signed zero and handle identity. Apply part 0, Results, for every projection including builtAsNumber across numeric tags.

## Thread promises on a local nominal type

The generated struct represents one closed application. Its declaration
bounds already hold for that application. Read Program.threadPromise
independently for Sendable and Shareable. A null answer authorizes no
implementation. Require the corresponding shared capability for this
application. A failed condition leaves local use legal.

For a granted promise, emit the unsafe implementation of Send or Sync
on that local struct only. The author supplies the safety premise for
the entire class. Keep each condition as a where predicate on the
actual type at the published parameter position. A Sendable condition
requires Send and a Shareable condition requires Sync, independently of
the trait being implemented. An empty list alone gives an implementation
without predicates. Never apply a promise to a native alias, a different
application or the other capability. Rust's automatic field checks
cannot establish an author's invariant over the fields and methods.
The native boundary still requires shared crossing evidence and the
Rust bounds on the concrete value.


## 14. Native representations for bounded calls, slots and scalars

Read the native item from the checked link of the declared binding
(shared part 14 §4). The provider imports the exact exported function
or type. Retain the existing class identity and match members there.
In command/links and emit/adapters, consume the checked external id
and input bound. Source names cannot select an operation.

For §9 the fresh bound introduces a scoped callback. The receiver
bound consumes a job whose loans live through that invocation's join.
Use std::thread::scope in runtime/sharing/scope.rs. Group borrows its
scope and records scoped join handles in registration order. Reserve a
place before handoff. A job owns the capture environment with separate
invocation and end operations. A rejected launch runs its end without
calling the body. A successful launch consumes it on the worker. The
first failed worker in registration order replaces any body failure
after all joins. A caught launch error leaves earlier jobs registered.
An exclusive guard input borrows the same runtime guard mutably for
the duration of wait. Part 9 of the shared design defines both exits.

In emit/adapters/runtime and printer/runtime keep process, executor
and thread keys separate even at the same closed type. For thread.slot
use one typed thread-local weak reference per closed state type.
Route every generated function for the same key to its first body.
Keep the strong shares in one thread-local retirement list in
runtime/sharing/shared.rs. Admit a call only while the list is open.
Reject recursion on the active key. Run the factory outside a registry
borrow. Failure leaves the slot empty. Publish after successful return,
so nested installations retire after the outer one. End every supplied
factory on its calling thread. Close admission before retiring strong
shares in reverse publication order. Surviving shares keep their own
claims. Shared selection excludes a state with a fallible or
executor-dependent end.

Map the signed and unsigned 128-bit domains to i128 and u128 in
layout/shape and the reader. In tree/literal and printer/numbers
preserve the four published words from high to low. Construct the exact
pattern and interpret its sign once. Reuse the integer operations and
their existing fault sites in numbers/number.rs. Extend decimal parsing
in numbers/number_text.rs and preserve the full magnitude for the one
ties-to-even rounding in numbers/small.rs. In storage/unknown.rs check
the integer range before any saturating float cast. Recover a float
only when the round trip preserves the exact integer.

For Atomic use AtomicBool, the corresponding std integer or AtomicPtr.
Pass the actual raw address to AtomicPtr and recover NonNull from the
observed pointer. Never convert through an integer. Use the checked
success and failure orders of BuiltInTarget directly. Emit load, store,
swap, compare_exchange and fetch_add in emit/values/shared and the
printer. Strong comparison returns the old value from either outcome.
Keep evaluation of receiver and operands in the existing preparation
order. Shared admission refuses 128-bit atomic payloads at compile
time and suggests an explicit Mutex for a wide value.

In selection/once use one shared Suppliers table. carriesJob selects the carrier at each slot,
including a forwarded argument or a capture. Resolve every supplier of a receiving call. For a
closure, mark the body from its own supplier row. For a named function, use the exact operation
and input position where it enters that flow. A different use of the same function keeps its
ordinary convention. A missing proof prevents emission at the call.

Construct the typed capture record once at its supplier. Store real Rust references for loans
that cross the worker boundary. The job erases the record type behind a Send interface with
separate invocation and consuming end operations. Invoke through a shared reference for ordinary
calls. A record with exclusive loans needs exclusive access during each call. Only that case
needs a RefCell. Handoff consumes the job and runs its end after the worker call, including
failure. Refusal runs just the end. Bind job inputs and the receiving group to the same scope
lifetime. A containing capture record must carry that lifetime.

### 14.1. Packed value classes

Shared part 1 owns admission and placement. Only a value class may request packing. A structural
record with the marker is an error in shared. In emit/types/struct query program.packed(type)
with the closed TypeId. A null result leaves the ordinary declaration unchanged. Use the
supplied physical sequence for storage. Resolve every name and field attribute by the logical
index. Do not reorder evaluation, destructuring or end operations. A nested packed class retains
its own layout and array elements keep the supplied stride.

Use repr(C, packed(n)) for a directly representable class. With an explicit outer alignment use
repr(C) on the outer class. For each field use the shared PackedProjection at its offset. If the
field has its natural alignment, keep it directly on the class. Its natural placement reaches
that same offset. Otherwise place the field alone at offset zero in a repr(C, packed(n)) tuple
struct. Construct its storage at initialization and project its only field on access, including
destructuring. This keeps Rust references to aligned fields legal without changing an offset or
forming a loan of a temporary. Never combine align and packed on one Rust item. Do not put a
Rust type with explicit alignment inside packed storage. A native or device signature needs the
complete matching placement, including stride. Report an unrepresentable layout at the
requesting site before writing output.

Read the shared access decision at the operation and place. Transfer unaligned values by value
and never form an unaligned reference. A temporary cannot satisfy an address demand. A loan must
reach the original aligned storage. Keep ordinary evaluation order and evaluate each projection
once. Cover nested values, an outer alignment above the cap and an array stride, as well as the
shared refusal on a record.

In layout/whole ask Selection.indirectCaller before choosing a whole union parameter.
Keep public entries and outside calls on their published representation. In selection/arguments
ask Selection.endWork for retained source duties before Rust adds physical destruction.
