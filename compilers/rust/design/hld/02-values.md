# 2. Values

[Part 1](01-output.md#selection-rules) governs selection. [Part 8](08-tests.md#safety-boundary) defines the safety boundary.

How each closed type is represented in Rust. `layout` decides it once for the whole program, and `emit` asks it. Loans in values are in [part 3](03-loans-and-releases.md), function values and interface values in [part 4](04-functions.md), tasks and sequences in [part 5](05-tasks-and-threads.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/shape`, `emit/types/typing` | scalar types and their composition into the Rust type of a closed value | |
| `emit/expressions/construction`, `emit/frame/bindings` | place each acquired part and retain only initialized duties |
| `layout/class` | class identity, native owners and field names | functions of the struct |
| `layout/union` | native spelling of each part for the manifest, value and loan | deriving the optional payload |
| `layout/box` | physical indirection on selected inline edges | ownership groups |
| `layout/ends` | physical releases, recursive queues, native drop | comparing shared release paths |
| `layout/bounds` | selected static witnesses and forwarded requirements | selecting source methods |
| `selection/arguments`, `emit/types/typing` | selected Send and Sync bounds on native types | choosing library ownership |
| `layout/layout` | the answers of all files of the folder | |
| `emit/types/struct`, `printer/struct` | fields in order, derives, private identity byte, getters and release | layouts |
| `emit/types/variant` | enum and loan arms, conversions using part 3 projections | forming raw addresses |
| `emit/body`, `emit/values/array`, `emit/values/constant` | making objects, arrays and constants | |
| `emit/values/union` | tests of an arm, `Widen` | |
| `emit/operations/list`, `emit/values/text`, `layout/carrier` | indexed expressions, text joins and carrier layout | library method choice |
| `runtime/collections`, `runtime/text`, `runtime/numbers`, `runtime/sharing`, `runtime/storage` | how they work | types of a program |

## 2. The form of each type

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Primitive.Int8` | `n: int8` | Domain, signed width and scalar bits | `i8` |
| `Primitive.Int16` | `n: int16` | Domain, signed width and scalar bits | `i16` |
| `Primitive.Int32` | `n: int32` | Domain, signed width and scalar bits | `i32` |
| `Primitive.Int64` | `n: int64` | Domain, signed width and scalar bits | `i64` |
| `Primitive.UInt8` | `n: uint8` | Domain and unsigned width | `u8` |
| `Primitive.UInt16` | `n: uint16` | Domain and unsigned width | `u16` |
| `Primitive.UInt32` | `n: uint32` | Domain and unsigned width | `u32` |
| `Primitive.UInt64` | `n: uint64` | Domain and unsigned width | `u64` |
| `Primitive.Float16` | `n: float16` | Domain, rounding and bit pattern | `F16` |
| `Primitive.BFloat16` | `n: bfloat16` | Domain, rounding and bit pattern | `BF16` |
| `Primitive.Float32` | `n: float32` | Domain, rounding and bit pattern | `f32` |
| `Primitive.Float64` | `n: float64` | Domain, rounding and bit pattern | `f64` |
| `Primitive.Boolean` | `ok: boolean` | Kind and truth bits | `bool` |
| `Primitive.String` | `s: string` | Kind and text value | `&str for a read, String for owned text.` |
| `Primitive.Absence` | `return null` | Absence constant and type | `Option<Infallible>` |
| `Primitive.Void` | `function log(): void {}` | Signature and absent result slot | `()` |
| `Primitive.Never` | `function stop(): never { throw new Error("x") }` | Result kind and completes | `Infallible` |
| `Primitive.Int128` | `i: int128` | four signed words interpreted once | `i128` |
| `Primitive.UInt128` | `i: uint128` | four unsigned words | `u128` |
| `StaticValue` | `a: int32[3]` | Domain and bits of extent or static argument | `[i32; 3]` |
| `Class` | `new X()` | ClassLayout, reference, fixed, category Value/Owner/Handle, external and identity | `struct Total { n: i32 }` |
| `InterfaceType` | `const r: Reader = new FileReader()` | InterfaceLayout.requirements and Delivery | `Box<dyn Shape>` |
| `Record` | `const p = { x: 1 }` | RecordLayout field positions and modes | `struct Row { x:i32, y:i32 }` |
| `Union` | `x: A \| B` | Alternatives and conversion, including absence | `Option<T>` |
| `Function` | `f: (x: int32) => int32` | Signature inputs, result and ResultBinding | `Function item or closure. A named callable type can use fn(i32) -> i32.` |
| `Library.Array` | `new uint8[32]()` | Element and static extent | `[u8; 32] for this extent` |
| `Library.List` | `let xs: int32[] = []` | Element, growth and cleanup | `Vec<T>` |
| `Library.Slice` | `xs.slice(1)` | Element, range, access and support | `&[T]` |
| `Library.Task` | `t: Task<X>` | Inner type, maker, delivery and close | `impl Future with explicit start, result and close` |
| `Library.Sequence` | `s: Sequence<X>` | Item, first request and close | `Iterator with explicit end when needed` |
| `Library.AsyncSequence` | `s: AsyncSequence<X>` | Item, request wait and close | `Pinned producer with request and close` |
| `Library.Error` | `new Error("x")` | Failure carrier and message | `Failure` |
| `Carrier` | `Block<T>`, `UnsafeCell<T>`, `Word<T>` | Closed kind and element | [Part 10](10-machine.md#1-representation-and-operations) |
| Loan | `x: mut<T>` | Support, rights and lifetime | [Part 3](03-loans-and-releases.md#2-the-forms-of-a-loan) |
| External | Imported type | Closed identity, category and origins | [Part 6](06-libraries.md#5-forms) |

Use static bits at specialization only. Apply section 3 to a class without a native category. Class fields, variants and ordinary methods implement library abstractions. A package can define a map, an owner with strong and weak references or a lock without acquiring a target tag. Preserve `requiresFinish` and field visibility independently of Rust destruction.

**Divergence.** A native diverging expression coerces to `Infallible`. If the checked call has no normal successor, emit its failure and release edges and finish the impossible success path with `unreachable!()`. A broken native promise must never lead to unchecked execution.

**Floating literals.** Spell finite f32 and f64 constants from their
selected bits with the platform decimal formatter. Preserve signed zero.
Include a suffix for single precision and where a method receiver needs
an explicit type. Add a decimal point to an unsuffixed integral spelling
without an exponent. Keep the original bits for infinities, NaN payloads
and both short formats.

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
        pub(crate) field0: i32,
        pub(crate) field1: i32,
    }

The public alias is `types::Point`. A Rust caller gets it from an exported function. Only ordinary records have a public field constructor (part 1, Names).

- **Fields** are named in the written order in a class. In a record they have the order of `RecordLayout`, which is sorted by name. Rust orders them in memory as it likes, which leaves the fewest gaps. A program cannot see it.
- **A record** is a struct like a class. One closed record has one struct in the home of its selected alias or, without a home, in the generated support module.
- **An object of a `@reference` class** is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move.
- **No fields.** Emit a unit struct and its value by name. A record factory returns `Self`. Only a class with reference identity keeps `_identity: u8` set to zero. Two simultaneous objects of that class need distinct addresses.
- **A reference class with fields** needs distinct addresses even if all its fields have size zero. Omit the marker if a stored field guarantees a positive size. An owned scalar, vector, string or boxed payload including an optional box provides this guarantee. Otherwise Rust computes the size of the tuple of field types at compile time. A private-to-the-backend marker array has one byte when that size is zero and zero bytes otherwise. Its element is `MaybeUninit<u8>` so a partial constructor never has to initialize a hidden user field. The marker carries no data or release obligation.
- **Ordinary construction.** Ask `construction(program, code, outline, begin)` from the writer interface once, using the body outline. For a complete run use one assignment of a struct literal. Keep each earlier argument and any failure in its original position. Index each granted write by its field from the shared run. At a first installation take the operand for the literal directly. Emit no store or destination projection for that field. Keep the order of installation even when it differs from declaration order. Preserve the routes at Begin, each Replace and completion, and Complete. Record each input beside its position among the route actions. Bind an input at that position if work intervenes before the last installation. Place adjacent final inputs in the literal itself. Form the whole at the last installation before its completion actions. A zero-field run needs just its value. Allocate no field guards for a complete run. An independent conditional duty on the destination follows part 3.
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
- **Field moves must remain available.** A struct which allows a move out of a field keeps ordinary Rust fields. A complete owner can implement `Drop` only under the conditions of [part 3](03-loans-and-releases.md#10-what-the-platform-releases-by-itself).

Use facts.contents inline candidates. Cut Rust size cycles deterministically with a private block, excluding pointers and empty arrays. Take recursive release groups directly from the control structure.

Keep a live loan tied to its owner. For a transferable selection retain its indices with the backing and reborrow only under the original rights. Never recreate a reference after its owner was consumed.

## 4. Absence and unions

For `f<K>(x:owned<T|K|null>)` substitution can leave just K and absence. Read conversion for each Widen. It gives both closed types, the reachable alternatives, payload, absence and access. Test the incoming representation once. Take an owner, or reborrow the original backing for a read. A change loan keeps its exact type. Package directly into the destination. In a proved non-null arm `Some(k)` gives `k`. No singleton enum, implicit clone, alternate proof by tag intersection or retest of a changed place.

Use a pattern on the selected payload. Hold the matched borrow, split disjoint fields together and never borrow a parent through a live conflicting child.

**Absence.** Use the unique optional payload from the writer interface for `Option<T>`. Preserve each level of absence. Rust selects any niche.

**Other unions.** Use an enum with one case per closed non-null alternative. Wrap it once in Option if absence remains. `A | B` and `A | B | null` have one enum and one loan enum, because `pop` of a list of `A | B` gives `Option` of the element itself. `Types.withoutAbsence` gives the common key for one name allocation. Prefer an authored alias for that key, then one on the selected nullable form. An anonymous choice takes the names of its alternatives. The enum is written once, for the type that the program reaches first. Its release group, its executor and whether its release can fail are those of either type. Use one name allocation for the public type and all needed companion forms. Choose each read input from the shared union suppliers. Borrow the stored enum directly when every supplier passes the whole value. Non-escaping moves and bitwise payload copies can also form a temporary of this type without a new clone. Keep a loan enum for a borrowed payload, a narrower union, an unresolved supplier or a copy that may require a new claim. Keep shared generic signatures uniform and preserve the lifetime contract of escaping inputs. A single optional payload keeps its ordinary nullable form. Make the same choice at the declaration and at each handoff. The next loan enum illustrates private erasure. A public Rust borrower uses lifetimes and private fields as in part 3.

    type Item = Circle | string | int32;

    pub enum Item {
        Circle(Circle), Int32(i32), String(String)
    }
    #[derive(Clone, Copy)]
    pub enum ItemLoan<'a> {
        Circle(&'a Circle), Int32(i32), String(&'a str)
    }

- The loan of a stored enum is a method at its definition. `row.item.view()` gives `ItemLoan<'_>` of the same union. A wider or narrower loan enum without type parameters has a method with its name, such as `as_item_or_number()`. Write a method once, and only for a pair that the program uses. Map it over an optional value: `row.item.as_ref().map(Item::view)`. An arm that the target does not have is unreachable. A generic target and a loss of absence keep their match at the use.
- `A | B | null` uses `Option<Item>`. A niche is an optimization. ABI and correctness do not depend on its presence.
- Apply Rust type style to the chosen class, interface, record, enum and case stems before comparing names. With `styleNames` off keep authored spellings. Native link names and source data stay unchanged. When spelling alone causes a collision, reserve the declaration already written in Rust style first and use a source path word for a competing local name.
- Allocate each case once in its enum, from its type or primitive label. Distinguish repeated names by closed arguments and then the defining module. Use this spelling for the manifest, the value, its loan and every pattern. Keep the order of the checked arms. Adding an earlier class must preserve a Rust client that constructs and matches a public arm.
- An optional place test carries its subject and polarity through emission. Only that typed test
  or a checked union arm can justify a presence pattern. A user method's spelling conveys no proof.
- **A test** is `matches!(x, Item::Int32(_))` or `is_some`. A test of several arms joins their patterns with `|`.
- At a single branch use `if let` for the selected discriminant or variant when the writer interface grants the test at its use. A temporary predicate store may disappear only with its own placement grant and a single whole filler. Keep a raw access inside its existing boundary. An independent later projection still uses its checked place, including any intervening change. An ordered chain uses one `match` as before.
- A place below an arm is reached by one pattern that ends at the requested field. The scrutinee is the place of the whole union, not a loan of it. So a loan of one field leaves its neighbours free, and a field that several members have is one pattern with alternatives:

      let p = match *x { X::A(A { v: ref payload, .. }) | X::D(D { v: ref payload, .. }) => payload };
      if matches!(*x, X::A(_)) { *(match *x { X::A(A { a: ref mut payload, .. }) => payload, _ => unreachable!() }) = 0; }
      p.n

  An arm inside of an arm stands in the same pattern. The pattern ends early where Rust cannot continue it: at an arm that is stored in a block, at a packed field and at a union of loans, whose arms are references already. A scrutinee that is a value and not a place is lent, and the pattern takes its default binding.
- Rust reads the variant for each match and refuses that while a changing loan below the arm lives: two patterns for `x` and `y` of one arm end in E0503, "cannot use `*u` because it was mutably borrowed", as soon as the first loan is a changing one. So one match gives every part that is used while such a loan can live, and nothing asks the union again until the match has ended:

      let s = match *u { X::A(A { a: P { x: ref payload, .. }, .. }) => payload, _ => unreachable!() };
      let (y, p) = match *u { X::A(A { a: P { y: ref mut y, .. }, p: ref p, .. }) => (y, p), _ => unreachable!() };
      add(&mut *y, p.n);
      whole(u) + s.n

  Rust follows the loan of each part by itself. So the earlier loan `s` stays usable, and after the last use of `y` the whole union can be read while `s` and `p` still live. A loan of the whole arm would cover `s` too and is refused with E0502.
- **The parts** are the deepest places that are used below the arm and do not contain each other. Where `a` and `a.x` are both used, `a` is the part. The pattern ends early where Rust cannot continue it, as for a single place. A part has the strongest access of its uses, and a shared use of a changing part is `&*x`.
- **The match begins** at the first changing loan below the arm and is written only if a second use follows. Otherwise the loan keeps its single pattern. It ends at a use that conflicts with all its changing loans: a read of the whole union, or a place that contains or lies inside of every changed part. Shared has proved that none of these loans lives there. After that the next use asks the union again. It also ends with the call for whose arguments it began, unless the result of the call lends. In a loop the uses of a match from before the loop ask the union again if the loop has a conflict, since the next round would meet it. A conflict in one branch does not end the match for the other branch. An arm inside of an arm has a match of its own, which goes through the part of the outer one.
- **Known open form.** A part is changed first and lent shared afterwards, a changing loan of a neighbour lives across both, and the whole union is read while the shared loan still lives:

      let y: mut<C> = u.a.y;  add(u.a.x, 1);  const s: borrow<C> = u.a.x;  add(y, u.p.n);  const w = whole(u);  return s.n + w;

  Shared accepts it. Rust has no safe form of it with patterns: `x` needs a changing loan in the match, and `s` then keeps that loan alive at the read of the union.
- The value that a constructor has completed on one way and not on another stands in an `Option` beside its parts. A use of one field takes a pattern into it, `match value { Some(Pair { a: ref mut part, .. }) => part, None => … }`, and lends the slot as little as a union.
- Use a pattern at the place. Combine a proved conversion into a Rust match only if the order and access stay identical. Missing alternatives in the native match must be excluded by the checked proof. Use a safe invariant failure for an impossible arm. Do not introduce unsafe unreachable code to satisfy exhaustiveness.
- `Widen` from a payload can be `Item::Int32(x)`. A conversion between enums remaps each checked arm. From `A | B` to `A | B | null` it is `Some(x)`. Share one conversion only for identical source and target representation, access and admitted alternatives.
- **An input that waits** for a later input of its call is held. The read of a union has no pointer form, so the held value is the address of its place, and the view of the arm follows at the handoff. A built-in operation converts the item it stores to the type of the storage, by the one rule `storedInput`. The result of a conditional has the form in which its arms were delivered.
- **From a value that is only `null`** a union needs nothing. What gave it still runs: it is a statement of its own at its place, and the union is `None`.

| Other form | Why it is not used |
| --- | --- |
| a tag with the same number in the whole program and a `union` for the content, as in the Mojo backend | Getting wider would cost nothing, but Rust could not use unused bits for the tag, nor check that a `match` has all arms. The native form is as fast for a test (R13). |

**A field that several members have** (`SharedStep`) is a `match` for each read or for each loan, and the loan then has the address of the field. If all members that are left have it at the same address, the optimizer joins the branches.

**Closed shape tests.** With all or none of the arms selected, evaluate the place once by reference and use the known answer. A shared field in a nullable type with one value arm projects through the option payload. In a tagged union use the field position supplied for the selected arm. A shared step reaches an owned value. Only a field step may introduce another stored loan.

After a test, copy the selected view only. Match by reference where a different arm cannot be duplicated. Preserve the active discriminant and any carried loans as in section 10.

## 5. Fixed arrays

The extent is closed before emission. Use one native form per closed type at construction, access, public boundaries and in the result of an unfilled operation. For `unsafe(()=>unfilledArray<int32,2>())` the result is `[i32;2]`. For `unsafe(()=>unfilled<uint8>(n))` it is a `Vec<u8>` of length n. The adapter may initialize zero-valid Plain elements before making the length visible. No reference to uninitialized T is allowed. Keep the caller’s write-before-read obligation. On failure free the storage without ending unwritten elements.

Every `T[0]` uses `tsonic_runtime::Empty<T>` in storage, arguments, results and constants. Rust requires a finite element layout even for `[T; 0]`. The language allows a class to have a field of its own type at zero extent, directly or through another class. One zero-sized marker `PhantomData<fn() -> T>` retains the element type without a layout dependency or allocation. Its `Deref` and `DerefMut` supply empty slices, and its `Copy` and `Clone` bounds match those of the native array. Construction and release visit no elements.

Select the collection once. Coerce a positive array or vector to its borrowed slice. An Empty marker supplies an empty Rust slice by reference. Convert at boundaries that require a native `[T; 0]`.

For positive N use `[T; N]` in place.

- ArrayBuild gives `[a,b,c]` or `vec![a,b,c]`. ArrayFill uses Empty at zero extent without an element default. Otherwise apply the results, with independent array initializers.
- Use ElementStep and its optional Bound as described below. A library index converts to its checked unsigned offset before the access.
- `length` is a constant, and `exchange(i, j)` is that of [section 6](#6-lists-and-slices).

## 6. Lists and slices

Choose the list representation once in layout. Use the writer interface, `storage(program, selected)`. For a whole list obtain the node with `selected.loans.nodes.slot(body, slot)`, its group with `group(node)`, then its requirements with `needs(group)`. An absent answer needs a general Vec. Never repeat the group analysis in Rust.

Only a known group without lengthChange, capacity or removal can use a fixed representation. Require an exact extent uniform across all constructions for an array. For a borrowed input with a matching interval use a slice with the read or change right of that input. Respect both readProjection and changeProjection in every member. The group grants no access, reuse, or change in ABI. Whole transfers and direct calls use the same selected representation.

A slice uses the loan forms of part 3. No element borrow grants ownership of a Vec header. Preserve the checked backing, live range and permissions when the slice is stored. For `save(xs.slice(i,j))` a tied argument may use `save(&xs[i..j])` after the checks if xs survives every retained access. An adapter-local copy is invalid if the receiver can see later writes. A foreign length does not authorize access to spare capacity. A transfer ends the old claim once.

| Operation | Output |
| --- | --- |
| `count` | Use `list.len() as u32` under the count invariant. Where native lengths can enter unchecked, use `list::count(list.len())` to enforce the limit. |
| `add` | `push` with a proved growth bound and sufficient room. Otherwise `list::add` checks for terminal exhaustion before push, including zero-sized elements. |
| `reserve(n)` | Check room for n additional elements against the count limit. Call `v.reserve(n)` without changing length. |
| `insert(i, x)` | `insert`. Preserve the earlier Core check `i <= count` and enforce the same growth limit as add. |
| borrowed append | Reserve for the source length plus the supplied extra. Append the admitted copies in source order. |
| owned append | `spread_list` moves the Vec into an empty, unallocated destination. `[...move(xs)]` keeps the allocation. Otherwise append elements. |
| fresh allocation for a literal | For a single leading spread request exactly `extent + extra` slots per the capacity and cost requirements. Keep spare capacity on reuse. |
| `pop` | `pop()` |
| `remove(i)` | the check, then `remove(i)`, which moves the later elements down |
| exchange(i,j) | both checks in order, then `xs.swap(i,j)` only for unequal indices |
| `replace(place,value)` | `std::mem::replace` on the selected writable place, returning the displaced value |
| clear, smaller resize | Use `clear()` when there is no end to observe. Otherwise detach all removed elements first. Retain capacity. End them backwards via part 3, even after error. |
| larger `resize` | The selected instance and growth failure route are in [part 10](10-machine.md#4-machine-call-ownership). |
| `part`, `partToChange` | Compare two explicit endpoints first. Then check the upper endpoint, or the sole start, against the length. Lend the original slice. |
| an array or a list as a slice | `as_slice` on the place |
| `at[i]` | evaluate once, honor Bound and its error route, then use the checked element |

- Use safe indexing after the required Bound or on a proven position. A missing proof gives no unchecked native right. Use `swap` for exchange. Use `get_disjoint_mut` only for simultaneously live elements with established disjoint rights.
- **Subscripts.** `emit/operations/list` writes the checked failure at Bound, before any later work. `emit/expressions/places` follows only the exact `ElementStep.bound` of a selection. Keep the iterator reference for a traversal. Otherwise `tree/expression.Element` records the owner, saved index and fixed-array flag. A missing bound denotes a statically valid selection. `printer/code` writes `xs[i as usize]` for lists, arrays and slices after the required check or static proof. Let the selected place inherit only its owner's access requirements in `printer/access`. Never derive an address from a cast or element stride. The element is a place through its last field, store or reborrow. There is no second failure or selection statement.
- An acknowledged subscript can omit its own language check in an ordinary build. Keep the corresponding Bound in a test build. In both modes use safe Rust indexing. Never infer a right to use an unchecked Rust operation. Preserve every other check, the order of the owner and selector and the site of each retained failure.

- For list replacement use section 7.
- A `Vec` in Rust can have at most `isize::MAX` bytes. Counts of the language are `uint32`. Keep the count representable before a growth, including append, and at native entry. Never truncate it. Exceeding this range is exhausted storage. End the process without a catchable error.

## 7. Text and joins

Borrow a string as `&str` and keep an owner in `String`. Use `&String` when
an interface expects the address of the exact owner, for example a
loan of a generic `T` instantiated with `String`. Modification uses
`&mut String`. A literal can supply a static loan. A read of a failure message, an erased string, or a native fault name borrows the owner's bytes. An escaping or saved value needs its own storage. Keep the input origin of a loan through an optional. A host error that retains a borrowed code, message or place owns that text. An owned occurrence must own its bytes. Validate
foreign bytes once on entry. Test slice bounds and UTF-8 boundaries
with `str::get`. Translate absence at the selected failure point.
Only a loan may retain the slice without owning a result.

A generic read uses the view of the original type parameter. Borrow a
string as `&str` when the storage type is `String`. Use `&T` for an
ordinary shared reference. Retain the source binder and one function
body. A loan of the view neither reconstructs the owner nor copies its
bytes. A generic result can still lend the exact owner. In a fallible
call, convert the success payload at the return site when the enclosing
function promises a slice. A match reads the full slice of its subject
once. Coalescence uses the same payload conversion as an optional transfer.

A selected move transfers the allocation. Read through a loan without
allocating. An independent owner made from a surviving borrowed source
requires a byte copy. Keep that cost visible at the selected operation.
Do not infer an alternative carrier from a use or turn every read into
an owning copy. A builder written by the author is a library value.

Use the prepared receiver of a native list or text method unchanged. Preserve the explicit reference to the selected place through the method call, including a method obtained by Rust dereference coercion. Removing the reference would ask Rust to infer a new loan.

For Join use the prepared arguments once. `join` allocates for the measured UTF-8 length. Format non-text growth operands directly into the granted destination with words::append. Use the numeric formatter for templates. Add the prepared UTF-8 lengths and scalar output bounds with checked arithmetic, write once into the reserved String and return it by move. Preserve input rights through the last read. A part whose use has no save binding is lent from its place, also when the use is a copy: the join reads every part once and keeps none.

### Replacement of a prefix

Use Event.giveTo on the install event of the selected AppendRange. It authorizes only the matching store in its branch. Keep the destination intact through evaluation of the suffix and all failing preparations. For an authorized update use the saved source and append the observed suffix in order. Without that permission build a fresh result and perform the supplied replacement. A similar spelling, a single apparent consumer or spare Rust capacity confers no permission.

Keep checked length arithmetic, observation time, active variant, ownership of each acquired item and the failure site. On a failed preparation end the acquired prefix as specified. On a failed old end install at the projected action. Check conditional arms independently, including one failing scalar after a spread, an alias of the destination and an empty suffix.

The form follows the way from the value of the store to the granted list. Shared has proved that nothing changes the old list on this way.

- **The list is the value of the store.** The parts after the spread are evaluated into names. Where the store stands, the calls append them, and there is no store:

      xs = [...xs, f(), 4];     let a = f()?; let b = 4i32; list::add(&mut xs, a); list::add(&mut xs, b);
      xs = [...xs, ...ys];      list::spread_slice(&mut xs, 0u32, &ys);

- **The list is one arm of the value, or its type differs from the type of the place, or the replacement has work of its own.** After its last part the arm takes the old list out of the place and appends to it. Between this point and the store nothing is evaluated. The other arms are ordinary values, and the store replaces the place as always:

      xs = c ? [...xs, 5] : [];
      xs = if c { let a = 5i32; let mut v = std::mem::replace(&mut xs, vec![]); list::add(&mut v, a); v } else { vec![] };

- **The list stands elsewhere**, for example inside of another list. It is copied.

A range that is not the last part is copied into a new list together with the parts after it, since these can change the range. That list is appended as a whole. The last range is lent directly: a construction with a part that lends from the place itself has no permission (shared `bodies.md`, `Event.giveTo`). Where the place holds a union, such as `int32[] | null`, the content that grows is the arm which the spread lends. A place that can still be empty, such as a part of an object under construction, is copied: no address of its content can be written.

At a string store use `push_str` or `push` only when the shared
installation grant allows extension of the exact destination. Prepare
all suffixes and finish any fallible evaluation first. A saved old
value or a loan into the prefix must remain valid. Construct the
independent result if the grant is absent or such a loan would overlap
the write. A conditional grants reuse only in the selected arm.

      s = s + f() + "!";        let a = f()?; s.push_str(&a); s.push('!');
      s += "x";                 s.push('x');

### Scalar text

Read a scalar with `str::chars` and preserve the UTF-8 boundary through suspension. Join formats numeric values in the original domain with `number_text`. A string method, search cursor or slash constant follows its ordinary closed body or selected native call. No class changes representation because a later call tests its result.

## 8. Simultaneous access

Evaluate one call for each projected receiver. Save the returned loan and its support for the entire update. A user cursor advances by ordinary calls and a test for absence. Its item carries the origins of the returned view. Keep the cursor and source alive through exit cleanup.

- For fixed indices at a single simultaneous call use get_disjoint_mut on the original array. A stable scalar index can stay in a saved read, including a constant index, at the checked operation. Do not combine earlier grants. When constructor arms write fields only, each path can initialize the same separate field locals before a struct literal. Keep contiguous storage on a whole receiver use and the existing guard on conditional end obligations. A union argument obtained by widening a borrowed alternative has no complete enum to lend. Keep its tagged loan. Use if let for a direct alternative test and match for a supplied chain, retaining each uncombined projection.
- Keep operands in their original order. Share the active checked access scope with nested arguments of a checked call and the initializer of a fixed constant. Never extend it to an adjacent statement. Keep the authored spelling and every evaluation of a source assignment. A store overwritten before the binding's first emitted observation can have unused_assignments on that store alone. Omit unused temporary names when an observer consumes no operand. Separate assignments in exclusive resume arms initialize once. A direct terminal return does not continue the loop or complete the protected body. Keep declaration attributes with the type they name. The executor helper for native completion and native aliases can be required by the provider surface but unused by the selected program. Limit dead_code to each such item.
- Carry the saved reference through every single-source temporary that delivers the checked loan. The producer and the receiving local must have the same Rust type. Neither the position nor its check is recomputed.
- In the final statement tree, two writes that initialize one constructor part in opposite arms count as one initialization. In a loop, a straight suffix ending in return may include a branch whose arms only compute values and finish normally or return. No such path repeats the preceding stores. A complete guard payload in an if let needs no outer parentheses. Retain the grouping on a projection that continues through a field.
- For a direct external call with an uninhabited result and no normal edge, keep the explicit unreachable!() required by §2. Rust also sees that Infallible has no value, so it warns about the required assertion. Limit allow(unreachable_code) to the block containing that invocation and assertion. Keep normal arguments, failure handling and every subsequent statement under their existing lint rules.
- Exercise two distinct element changes, nested updates, a held loan through a branch and early exit while a user cursor is active.

## 9. Carriers and library values

Apply [part 10](10-machine.md) only to a closed carrier row. The fields of a library class may contain carriers. Keep the class's representation and end, including the chosen final-owner path, ordinary. Bind `let g = gate.lock()` by the same local rules as any other value. Where its type precludes suspension, shared verification already excludes a live grant at the pause.

## 10. Copies

When a checked narrowing leaves only implicitly copyable arms of a noncopyable union, inspect
the original by reference. Copy only the selected payload, keeping its original storage intact.
No excluded arm requires a copy operation.

An implicit `Copy` duplicates the selected representation without calling a hook. An independently retained string needs owned bytes. A read keeps the original bytes in place. Keep a loan component's access and origins, including after reassignment of the source. Never infer copy permission from a Rust trait.

Only `program.implicit(type)` permits deriving Clone or Copy from
representation and field layout. In particular, a wrapper with a
checked clone hook can contain a field with no native Clone. Its
callers use that hook. A native bound still requires actual evidence.

An explicit `x.clone()` may be that same representation copy, an ordinary call to the selected hook or an ordinary call to a made instance. For the last two use [part 4](04-functions.md#3-instances). The checked body takes the live fields in construction order and its failure route ends the completed prefix in reverse. A native trait method is available only under its selected external contract. A selected method bound requires a Rust implementation, otherwise report RUST_LINK.

## 11. Constants

Print an integer as decimal digits in the exact domain, e.g. `12i32` or `255u8`. A suffix fixes the receiver width even inside an expression with no expected type. Interpret the sign bit at the selected width, including the minimum value, and group negative receivers. Keep floating point bit patterns including signed zero and NaN payloads.

For a reachable module place store one typed value. Rust must establish Sync, including each nested field. Use a function item for a constant callable. Use LazyLock for a list or another dynamically initialized aggregate. No write to a constant place is legal.

| Constant | Where it is | Loan of it |
| --- | --- | --- |
| number, truth value, `null` | written in place or `pub(crate) static VALUE_0: i32 = 10;` for a module place | the value |
| a string constant used for reading | `static TITLE: &str = "title";` | the static str slice |
| owned strings in an array, class, record or union | `pub(crate) static VALUE_1: LazyLock<[String; 2]> = LazyLock::new(\|\| ["a".into(), "b".into()]);` | `&*VALUE_1` |
| one with a list inside | `pub(crate) static VALUE_2: LazyLock<Vec<String>> = LazyLock::new(\|\| …);`, made at its first use, once for the process | `&*VALUE_2` |
| function | a function value with the code and no environment | the value |

A constant has `#[allow(dead_code)]`, because a test that the compiler decided can have been its only reader.

- A static address outlives a local loan. It grants no transfer across threads.
- For an owned occurrence materialize the checked constant afresh. A callable constant names the declared function or external. Preserve static backing for a borrowed occurrence.
- A constant without a name in the source, such as `comptime(names())` as an input, gets a `static` with a name of its own in the module that lends it.
- Native thread safety is required for the entire static type. Never assert Sync for a container to disguise a missing bound.
- Static storage stays allocated. Follow all actions on claims taken from it.

For a sparse `FilledArray`, emit the repeated zero once. Apply each
changed position in ascending order with `core::mem::replace` and wrap
the displaced zero in `ManuallyDrop`. Each position occurs once. Zeros
are numbers, false, absence or arrays of zeros, so none owns storage.
This keeps a sparse array of nullable text in a static initializer.
Rust cannot evaluate the destructor of an overwritten Option<String>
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
| scalar iteration, comparison and native text boundaries | cases |
| instances of one class and of one function that differ only in a type; constructors and methods with one name | cases: `generics`, `classes` |
| lists and text joins against handwritten Rust | cost |
| ordinary library owners with ends and projected loans, also on workers | programs |

## Target access

Use the optional ElementStep.bound by id. Null contributes no check. At Bound evaluate index and count once. Implement its guard with `fails && (test || !acknowledged)`. Keep the failed route even for an omitted check. Use the saved index when projecting later. A Rust subscript must never substitute a panic. Restrict raw projections to part 3.

| Shared decision | Rust output and owner |
| --- | --- |
| acknowledged access | Apply only its Bound policy above. Keep the original saved base, index and unrelated checks. |
| `attr(inline);` or a class with field attributes | `emit/routine` and the type emitter attach selected attributes to the declaration item. The printer writes `#[inline]`, `#[repr(align(N))]`, `#[unsafe(export_name = "...")]` on a single ABI-compatible boundary, and `#[deprecated]` with its message. Rust checks target alignment limits, layout conflicts, reserved names and representable ABI before output. Do not silently change a calling convention. |
| Imported attribute | The reader supplies the bound crate identity, path, allowed sites and typed arguments. Select the crate through the ordinary library link. Print a Rust attribute from validated components only. Unknown, incompatible, unsafe or unsupported descriptors require a source refusal. No text interpolation or macro expansion during inspection. |
| CPU SIMD | Keep Packed transparent over [T; N] with scalar alignment. Process f32 and f64 in complete fixed blocks with chunks_exact and finish the remainder in order. Use the scalar operation for every lane and round the product before addition. Preserve wrapping integer arithmetic, mask order, NaNs and signed zero. Use checked indexing, slice copies and array mapping for lanes, loads, stores, gathers and permutations, including zero lanes, repeated positions and unaligned subslices. Preserve the shared checks and leave reductions and conversions in the package. |
| Uninitialized storage, pointers and allocators | The memory package initializes zero-valid Plain storage before creating typed values, without granting a read or copy to the caller. The pointer package keeps raw pointers with provenance. No reference or read before initialization. The package owners track initialized ranges. Check size and alignment before allocation. Retain allocator identity and layout until deallocation, including after partial initialization or transfer. Handle zero-size allocations separately. An explicit heap allocation can fail through its declared result. Exhausting the language collection count terminates the program. Never substitute the global allocator for a selected allocator. |

For the checked program AttributePlace choose the Rust item by Function, Class, Record, Method, Field, Constructor or Parameter by the checked subject and position. Emit inline as a hint, align as repr alignment, cname as a C symbol and deprecated as metadata or a comment where Rust lacks that site. For an imported marker bind the descriptor or refuse at the marker. Do not execute a marker during inspection.

Check indexed reads and writes with effectful operands, nested bounds,
test-mode faults and a release on overwrite. Compare attribute output
and duplicate-symbol refusals, CPU lanes against scalar reference values
on both hosts, and allocator traces including partial failures. Run pointer
cases under both Miri models. Record the comparison with handwritten code
under the same checks and platform features, with 1.1 times as the goal.

### Shared inputs and current limits

Resolve `facts.attributes` in order. Read their arguments and sites from `Program.attributes`. Reject class alignment above 536870912 bytes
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

## Thread promises on a local nominal type

The generated struct represents one closed application. Its declaration
bounds already hold for that application. Read Program.threadPromise
independently for Send and Sync. A null answer authorizes no
implementation. Require the corresponding shared capability for this
application. A failed condition leaves local use legal.

Print an implementation when both answers of shared are positive: Program.threadPromise
finds the written promise of the class, and Program.sendable or Program.shareable grants the
capability to this closed type. The first answer alone names only the declaration, whose
conditions can be false for this application. rustc reports a false bound of a closed type as an
error, so an application without the grant gets no implementation, and its local use stays legal.
Do not decide from the fields whether rustc would derive the capability. That would be a second
solver.

emit/types/promise.ts adds one row per type and capability after the struct. printer/struct.ts
prints it. The rows stand in a file of their own, `tsonic_threads.rs`, beside `tsonic_types.rs`.
It holds nothing else. A crate root that declares this module must permit the audited implementation in its child, because a Rust `forbid` is inherited. Keep `#![forbid(unsafe_code)]` on the types and every ordinary source module without its own boundary. Each implementation has a proof line with the source class and its
place. Keep each condition as a where predicate on the actual type at the published parameter
position. Emit each condition as its own Rust `Send` or `Sync` bound, independently of the trait
being implemented. An empty list alone gives an implementation without predicates. Never apply a
promise to a native alias, a class declared elsewhere, a different application or the other
capability. The approval is the row for the promise of a class in [part 8](08-tests.md#safety-boundary).
The native boundary still requires shared crossing evidence and the
Rust bounds on the concrete value.

## 14. Native representations for bounded calls, slots and scalars

Read the native item from the checked link of the declared binding
(the external contract). The provider imports the exact exported function
or type. Retain the existing class identity and match members there.
In command/links and emit/adapters, consume the checked external id
and input bound. Source names cannot select an operation.

Map the signed and unsigned 128-bit domains to i128 and u128 in
layout/shape and the reader. In tree/literal and printer/numbers
preserve the four published words from high to low. Construct the exact
pattern and interpret its sign once. Reuse the integer operations and
their existing fault sites in numbers/number.rs. Extend decimal parsing
in numbers/number_text.rs and preserve the full magnitude for the one
ties-to-even rounding in numbers/small.rs.

In selection/once use the selected Invocation.suppliers at each ordinary argument position. Keep each supplied invocation, callExecutor and endExecutor distinct. A capture takes its Binding.supplier. Empty means no supplier and null means unresolved. Preserve the public callback ABI when there is no closed specialization. Never scan assignments or producers.

Construct the typed capture record once at its supplier. Store real Rust references for loans
that cross the worker boundary. The job erases the record type behind a Send interface with
separate invocation and consuming end operations. Invoke through a shared reference for ordinary
calls. A record with exclusive loans needs exclusive access during each call. A type with such
a record supplies the demanded methods. A changing call uses an exclusive receiver. A shared
call uses call_ref for the plain functions and the records that change nothing. The selected
receiver mode determines the demand, including through supplier views. A shared invocation alone
needs neither the exclusive dispatcher nor the changing bodies. Construction and release of a
stored record still take place even if its value is overwritten before the first call. The checker lends a changing function exclusively,
so a shared loan never reaches the excluded records. Where the arms of a choice lend both, each
arm makes its own call. A receiver-bound job has one outcome. The bridge takes
`Job<'scope>` tied to the receiving group. A containing capture record carries that lifetime.
Store one `FnOnce` that owns the supplied value. Refusal ends it on the submitting thread.
Acceptance invokes it on the worker. A direct invocation borrows the environment, exclusively
when necessary, then ends it even if the invocation failed. For a direct call, give a written
function or closure record to `Job::new` or `Job::exclusive`. A saved function uses its own
invocation and release methods. When the selected invocation supplies a worker entry,
`Job::consuming` gives it the original bounded callable. The entry owns its end on both outcomes.
This choice is per submission, independent of the shared external signature.

The body of the scope can lend a captured place to a job, so its captured loans outlive the region of the group:
`fn closure_0<'scope, 'env: 'scope>(environment: &Captures0<'env>, group: &Group<'scope, '_>)`. A function value
that stores such a body says the same in its call: `fn call<'scope>(&self, a0: &Group<'scope, '_>) where 'env: 'scope`.
A body without captured loans names nothing.

### 14.1. Packed value classes

The source model owns admission and placement. Only a value class may request packing. A structural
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

For input loans use the ordinary published representation. Use.wholeBacking supports only its own activation. In selection/arguments use facts.endWork for retained source duties before adding native physical destruction. Use Binding.storage.requiresBacking and its optional list needs as described in [writer storage](writer.md#2-body-and-binding-access).

### Constant and layout rows

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `ScalarConstant` | `const n: int32 = 1` | Domain and bits | `1i32` |
| `TextConstant` | `const s = "é"` | Exact text | `"é" for borrowed text` |
| `AbsentConstant` | `const x: A \| null = null` | Typed absence | `None` |
| `AggregateConstant` | `const a = [1, 2]` | Ordered components | `[1,2]` |
| `FilledConstant` | `const a = new uint8[16]()` | Extent, zeros and changed positions | `[0u8; 16]` |
| `CallableConstant` | `const f = twice` | Selected instance or external | `twice` |

### Class identities and markers

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Category.Value` | `hostPoint()` | External ClassForm | `let v = x` |
| `Category.Owner` | `open()` | External ClassForm | `let owner = x` |
| `Category.Handle` | `window()` | External ClassForm | `let handle = x.clone()` |
| `Layout.ClassLayout` | `new X()` | Program layout by closed type | `struct Total { n:i32 }` |
| `Layout.InterfaceLayout` | `r.read()` | Program layout by closed type | `Box<dyn Shape>` |
| `Layout.RecordLayout` | `p.x` | Program layout by closed type | `Row { x,y }` |
| `AttributePlace.Function` | `function f() {}` | Attribute subject and site | `fn f() {}` |
| `AttributePlace.Class` | `class X {}` | Attribute subject and site | `struct X` |
| `AttributePlace.Record` | `type P = { x: int32 }` | Attribute subject and site | `struct Row { x:i32 }` |
| `AttributePlace.Method` | `f(): void {}` | Attribute subject and site | `fn f(&self) {}` |
| `AttributePlace.Field` | `x: int32` | Attribute subject and site | `struct X { n:i32 }` |
| `AttributePlace.Constructor` | `constructor() {}` | Attribute subject and site | `Self { n }` |
| `AttributePlace.Parameter` | `x: int32` | Attribute subject and site | `fn f(x:i32) {}` |
| `CoreMarker.inline` | `f()` | Resolved marker and arguments | `#[inline]` |
| `CoreMarker.align` | `new X()` | Resolved marker and arguments | `#[repr(align(16))]` |
| `CoreMarker.cname` | `export function f() {}` | Resolved marker and arguments | `Emit the exact C symbol at the isolated export boundary.` |
| `CoreMarker.deprecated` | `old()` | Resolved marker and arguments | `#[deprecated]` |
| `CoreMarker.packed` | `attr(packed(1))` | Physical field order and alignment | Use the checked packing cap. |
| `CoreMarker.native` | `attr(native({ … }))` | Signature and effects | No runtime instruction. |

### Origins of declarations and uses

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Origin.Acknowledged` | `unsafe(() => host())` | Only the exact linked call whose checked safety premise this acknowledgement covers | `unsafe { provider::read(x) }` |
| `Origin.Written` | `f()` | Written site | `f(x)` |
| `Origin.Transfer` | `move(x)` | Explicit transfer | `let y = x` |
| `Origin.ImplicitCopy` | `const y = n` | Implicit copy proof | `let y = x;` |
| `Origin.Temporary` | `f(g())` | Intermediate site | `let arg = f()` |
| `Origin.Argument` | `f(x)` | Actual position | `f(x)` |
| `Origin.Receiver` | `x.f()` | Receiver position | `x.method()` |
| `Origin.Result` | `return v` | Result handoff | `return x` |
| `Origin.Closing` | `{ f() }` | Closing brace | `drop(x)` |
| `Origin.Condition` | `if (ok) f()` | Predicate | `if ok { f() }` |
| `Origin.Omitted` | `const cb: (x: int32) => int32 = () => 1` | Missing arguments | `\|_\| 1` |
| `Origin.Suspension` | `function* rows() { yield x; }` | Pause site | `items.give(x,end).await` |

### Fields of a record spread

The expression of a taken field has the type of the destination, and the source holds the type of its own field. When the two differ, as `string` into `string | null`, installGroup's caller delivers the field from the source type to the type of the destination field with convertUnion.

### Stores in finalizer routes

The write count belongs to the emitted place. Count each distinct store
place once across the mutually exclusive resume arms. A shared store
printed in two arms still has one place. Never subtract a preceding
initializer when coalescing those copies.

### Borrowed optional patterns

A test for the presence of one or more immutable local options can bind
their payloads by reference in the true arm. Combine only tests of the
already stored local tags. Leave the producing statements and their names
in evaluation order. A borrowed pattern may shadow the local spelling
only when every use in that arm is a read of its payload. Keep the whole
option when it is reassigned, consumed, captured or read as a whole.
Never speculate a right-hand call, projection, index, failure or cleanup.

A whole-enum formal fixes the operand form before observation. Keep this
requirement through read saves and both alternatives of a conditional
or a retained optional. Match the address of the optional once and lend
that same address on presence. Evaluate the fallback only on absence.
A saved owner still owns the value. Only the call borrows that home.
A match borrowing an already dereferenced shared input uses its original
reference, preserving the same place and payload bindings.

For a binary enum tested by a guard, the departing branch may itself
need a payload. Keep the complementary proof available to reads after
that departure. When both alternatives are read, one exhaustive match
executes the departing block in one arm and supplies the other payload
to a binding in the continuing scope. Require the same stable subject,
complementary native tags and compatible reference forms. A chain or a
branch with two continuing paths supplies no such binding.

A loan of an existing whole enumeration can escape a call along the
declared result origins. Read the separate shared supplier answers for
the input, returned loan and declared local. Preserve a complete shared
reference through exact forwarding. Only a nonescaping input may rely
on a temporary. Never promote a temporary into a borrowed result. Any
unknown source, narrower union or borrowed payload retains the view
representation for its destination. A generic signature continues to
use the common representation of its family.

When a declaration has the selected permission to lend its initializer,
a whole stored enum of the same type can supply its address directly.
Record that reference on the Rust binding and read the original place
at every use. An initializer that already carries a view keeps the view.
Conversions from an individual arm to a complete enum use the formal
type, including at a selected save before later arguments.

A borrowed element of a collection follows the supplier decision of its
loop binding. Both a native iterator and a cursor over changing storage
deliver the reference to the element itself when the binding borrows
the complete enumeration. Only a binding represented by a view needs
a conversion at the top of the loop. Neither delivery copies the element.

### Small values read by direct calls

A synchronous internal routine can receive a read of a concrete Rust
`Copy` record or fixed array by value when its native representation is
known to fit in 16 bytes. The layout decision belongs to the formal.
Use it for the parameter, its local place and every direct handoff.
Evaluate and save the source at the selected points. At handoff a
reference to the value supplies one bitwise read. A subsequent use
that needs a loan takes a reference to the local value.

Keep the address where it is observable, where an origin in the result
names the input, or when the backing must survive the call. Keep the
receiver convention, external and public signatures, dispatch through
a trait or function value, and shared generic signatures. An unknown
size, identity, custom representation or stored loan prevents this
choice. The rule changes neither the selected access nor a source
obligation. Test both sides of the size bound, a returned loan, a
generic call, a trait method and a saved operand.
