# 17. Arrays, lists and slices

[Design index](README.md) · [Iteration](15-iteration-and-async.md) · [Descriptions](14-descriptions.md) · [Ownership](../OWNERSHIP.md)

Arrays, lists and slices share the rules below. See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. Three forms

| Written | Meaning | Memory |
| --- | --- | --- |
| `int32[3]` | exactly 3 elements. The number is part of the type. | in place: in the variable or in the object that contains it. A platform can set a size from which the elements stand in one block of the heap, with the same owner. |
| `int32[]` | a list that can grow | one block on the heap, with one owner |
| `Slice<int32>` | a part of one of the two, lent | none of its own: a start and a count |

    const a = [1, 2, 3];               // int32[3]
    const page = new uint8[4096]();    // 4096 zeros
    let b: int32[] = [1, 2, 3];        // can grow
    b.push(4);
    checksum(page.slice(0, 200));      // no copy

- With a number the size is fixed, without one it can grow. A literal without a spread is fixed unless a type asks for a list. A spread always builds a list (section 11). `[]` needs a type.
- The compiler never changes one form into another. A list or an array can be lent as a `Slice`, and that is written by the type of the input.
- `int32[2][3]` is 2 rows of 3: `grid[row][column]`. The first number is the outer one, also with a name for the row: with `type Row = int32[3]`, `Row[2]` is the same type. `int32[][3]` is a list of rows of 3, `int32[2][]` holds two lists. Brackets around a part keep it together: `(int32[2])[3]` is three pairs.
- For `new uint8[4096]()` and every other `ArrayFill` the [zero rule](program/checked-program.md#results) determines whether initialization is possible. Otherwise provide the elements individually.
- The size must fit `uint32`, including zero. In a type use a literal, a name or a qualified name, such as `int32[page.w]`. In a construction, `new int32[two(N)]()` takes an expression. Both ask for [evaluation](07-evaluation.md#values-required-by-types) without an explicit `comptime`. A named calculation can also supply `Index<size>`. Ordinary indices do not ask for evaluation.
- `const` covers the contents, so a list that changes is a `let`.
- There is no second way to write a fixed array. **Reason:** the size in brackets is short, known from C, and TypeScript's parser accepts it.

**The elements of a literal.** If the place asks for an array, its element type is the type of every element, and the number has to be the same. A union context selects an array or list alternative only if there is exactly one such alternative. If the place asks for nothing, the first element that is more than a bare number gives the type of all. `[1, 2]` is `int32[2]` and `[1, 2.5]` is `float64[2]`. The compiler does not look for a type that all elements would fit: `[1, null]` needs a type. An argument whose parameter is not known yet waits for it ([part 5](05-generics.md#array-literals-that-wait)). The elements are evaluated from left to right. Each one gives its value away as in an assignment, so an owner needs `move`.

| Mistake | Report |
| --- | --- |
| another number of elements than the type says, or `new T[3]()` for a type without a start | CALL02 at the literal or at `new`, with both numbers |
| arguments after `new T[3]` | CALL02 |
| an element of another type | BODY02 at the element |
| `[]` where no type asks for an array | CALL06 at the literal |
| an element without a value, `[log()]` | SIG01 at the element |
| an index on something else, or an index that is no `uint32` | INDEX02 |

If the extent is open, check the count and any known index for each closed use, after substituting its value.

## 2. Rules

**Index.** Every index is checked, at compile time where it is known. An `Index<N>` needs no check for `T[N]` with the same `N`. For a list or a slice it says nothing. The elements of `for…of` need no check, because the source cannot change during the loop.

**`Slice<T>` stands for the elements themselves**, not for an object that points to them. So the access of the language works without a new rule:

| Written | Meaning |
| --- | --- |
| `data: Slice<int32>` | reads the elements |
| `data: mut<Slice<int32>>` | can change the elements, not their number, and cannot put another slice in the place |
| `borrow<Slice<int32>, this>`, `mut<Slice<int32>, this>` | as a result, with its origin |

- A slice has no size that is known at compile time. A type parameter and the result of a `typefn` always stand for a type with a size, also after inference, so `T = Slice<int32>` is refused. `Slice<T>` with `T = int32` is fine. An alias `type Bytes = Slice<uint8>` is a name for it and can stand where the slice can.
- So `Slice<T>` stands only where a loan is: as an input for reading, or directly in `borrow<…>` or `mut<…>`. Every other place is SIG11: an `owned<…>` input, a field, a local or a result without a loan, a module constant, an arm of a union, an element, and every type argument.
- A slice cannot be a variable that owns, and it cannot be copied. It lives by the rules of every loan: it ends before its source, and crossing `await` or `yield` requires the [suspension proof](09-concurrency.md#5-what-lives-across-a-suspension).
- An external function taking `mut<Slice<T>>` receives a range of elements for change. The range can come directly from an array or a list, with no variable holding a slice. Changing the elements requires no place for a new range. The [external contract](14-descriptions.md#9-use-of-the-answer) describes the element writes on success and on error.
- A whole array or list fits an input `Slice<T>`. For the bounds and defaults of `a.slice(start, end)` and `a.slice(start)` use the [part 0 calls](program/checked-program.md#steps-of-built-in-calls) and their [results](program/checked-program.md#results).
- The place says whether a part can change: `a.slice(1, 3)` for a `mut<Slice<T>>` is one that can, and everywhere else it reads. Without an annotation a local gets one that reads. A part that can change is only given by a source that can be changed. A `const` never gives one (ACCESS01). The source is then lent for change when `start` and `end` are there, as for any method, so `a.slice(1, a.len())` is accepted.
- While a part is lent for reading, nobody can change the elements, and a list cannot grow, shrink or move. While a part is lent for change, the source cannot be used at all. Single elements with known, different indexes are separate places, as in an array. This also holds for the elements of an input `data: Slice<T>`. But the check of an index of a list or a slice reads the count, and this ends a loan for change of another element. So two such loans at once need an array, or `split`. Within one call both indexes are checked before the first loan begins, so `swap(a[0], a[1])` is accepted for a list too. For a part that the same body has made it does not: `part[0]` is not the first element of the source, so all elements of such a part count as one place.
- `a.split(at)` lends both halves at once, and both can be changed. Only the two halves of one split, and parts of them, are known to be separate. Two calls of `slice` never are. How a program gets the two is in [section 9](#9-split).

A fixed array has one owner and cannot be copied, even as a field of a record or class.

**Elements with an owner** can be taken out of a list with `pop` or `remove`, and not out of a fixed array. `replace(a[i], v)` gives the old one back for a new one, in both, because no hole is left. Elements that must be finished cannot be in a list.

## 3. A list has what a program needs for speed

| Written | Declared as |
| --- | --- |
| `a.len()` | the number of elements, a `uint32`. A slice has it too. |
| `a.push(value)` | `push(this: mut<T[]>, value: owned<T>): void` |
| `a.pop()` | `pop(this: mut<T[]>): T \| null`. The last element, or `null` if there is none. |
| `a.insert(i, value)` | `insert(this: mut<T[]>, index: uint32, value: owned<T>): void`. The element gets the position `i`, and the later ones move up. `i` can be the count, and a greater one fails like `a[i]`. Then the value is released, and nothing has moved. |
| `a.remove(i)` | `remove(this: mut<T[]>, index: uint32): T`. Fails like `a[i]`. |
| `a.clear()` | `clear(this: mut<T[]>): void`. The list becomes empty. Keep capacity where the target controls it (part 0). |
| `a.reserve(n)` | `reserve(this: mut<T[]>, count: uint32): void`. Ask for room for `n` additional elements. Check the sum with the current length before growing. The count stays the same. |
| `a.resize(n, value)` | `resize(this: mut<T[]>, count: uint32, value: borrow<T>): void`, for a `T` with `value.clone()`. Every new element is such a copy. |

- Apply the [capacity request](program/checked-program.md#results) to `reserve(n)`. Ordinary JavaScript arrays have host-managed capacity. Byte lists on JavaScript, and lists on Mojo and .NET, have controlled capacity.
- `a.swap(i, j)` is `swap(this: mut<Slice<T>>, first: uint32, second: uint32): void` for an array, list or slice. Evaluation precedes the [two checks](program/checked-program.md#results), so `second()` runs even in `a.swap(bad, second())`. No element needs copy permission.
- They are operations of the language with the rules of these signatures. So `a.push(a.len())` is accepted as for any method, and `a.push(a.pop() ?? 0)` is ACCESS03: the list can be read until the call begins, and not changed.
- `pop` does not exist if `T` can be `null`, because the two would be mixed up. In generic code each instance is checked ([part 18](18-text-and-maps.md#5-how-the-frontend-does-it)).
- What is released, and in which order, is in [Resources](../RESOURCES.md#values-with-many-elements). `push`, `reserve` and `resize` do not fail by themselves. A smaller `resize` can fail by the release of an element.
- A list has one owner and cannot be copied. It is not `Clone`, because a copy of a list costs a block and a copy of each element. For implicitly copyable elements, [`[...a]`](#11-elements-of-another-list) makes this cost explicit.
- `a[i]` reads the count, checks the index and gives the place of the element, as for an array. It can be read, lent, changed and assigned. `move(a[i])` is refused, because it would leave a hole.
- A class can contain a list of itself (`children: Node[]`), because the elements are not in the object.

## 4. On each platform

Keep the fixed extent of an array, the count and capacity behavior of a list and the live range, access mode and backing identity of a slice. The same closed type must have a consistent layout across a program. A target can choose a size threshold for placing fixed storage in a separate block if it follows from that type alone.

- For example a Rust read of a slice can use `&[i32]`. A slice stored across calls has its declared lifetime. A native span valid for one call cannot implement that lifetime by itself.
- Use the representation chosen for that closed element type and extent consistently in construction, access, public declarations and [unfilled storage](target-access/30-memory.md#2-unfilled-storage). The writer owns the representation table. For example JS distinguishes a fixed float16 array from a growable float16 list. A slice can view either without copying.

## 5. `int[]` of .NET, and similar types

A foreign fixed-size array can have a runtime length. Preserve its declared length, visible range, identity, mutations and retention. Do not let spare capacity determine whether aliases see a change. A copy may replace an input only when the contract preserves every required observation. Transfer ends the old claim exactly once.

For example a synchronous, nonretaining reader can borrow the live slice for its whole call. A caller that needs to see writes through a retained foreign handle must keep that identity. Moving a native list into a CLR array can require copying its live elements and ending the old storage. A managed handle can expose later changes. The C# writer defines the actual handle, span and conversion rules. Apply the careful defaults of [part 14](14-descriptions.md) for any missing retention information.

## 6. Not in these forms

[Part 29](target-access/29-simd.md) defines processor vectors in `@tsonic/simd`. [Part 30](target-access/30-memory.md) defines unfilled storage in `@tsonic/memory` and explicit addresses and allocation in `@tsonic/pointers`. [Part 27](target-access/27-attributes.md) defines alignment requests. None changes the three array forms.

## 7. The frontend

- **Syntax.** An extent follows its element on the same line. All extents after one element are one `ArrayType(element, extents)`. The first is the outermost, so no node has a text with a gap. A literal is an `ArrayLiteral(elements)`. In `new T[4]()` the target of the `Construct` is an `ArrayType` whose extents are parsed in expression grammar. Retain source order and the site of each request. After `new`, `syntax/grammar/lookahead` looks past the name and its type arguments for a bracket.
- **Name.** The kind `Array` is a library type of the compiler without a name in the catalog. Only brackets lead to it, so no name of a program can hide it.
- **Types.** `signatures/inputs/type-syntax` makes the type from the last extent to the first. Each extent is a static input of `uint32`, as the argument of `Index<N>` is.
- **Typing.** `typing/collections/arrays` finds the array that a place asks for and makes the one `Collection` that also serves `Index.from<N>`. `typing/expressions/spine` reads the elements. An element that gives the type is read once, before the bare numbers to its left. These have no effects.
- **Open extent.** `[]` is an `ArrayType` with the leaf `openExtent` in the place of the number. `new T[]()` is refused by the parser. The kind `List` is a library type like `Array`, with one argument and without a name.
- **Operations of a list.** `typing/rows/offers` finds the operation behind a name, and `typing/resources/resources` checks its inputs, as for every other type of the library ([part 18](18-text-and-maps.md#5-how-the-frontend-does-it)). The result is a `ResourceCall`. Each `BuiltIn` says how it takes its receiver and its inputs. Lowering makes a `Call` with a `BuiltInTarget` from it, and the first input is a loan of the list. So all rules for calls hold without a second mechanism, and a backend needs one function for each operation. `a[i]` is `Borrow a`, `Call count`, `Bound`, and then the place with an `ElementStep`.
- **What verify needs to know.** `BuiltIn.effect.elements` has five flags. The `misses` flag means a null result reports no element, so `types/relations/keys` excludes nullable elements for `pop`. `adds`: the last input goes into an element of the first one. `takes`: the result is an element that leaves the list. `releases`: elements of the first input are released when the operation has ended. For `adds` the loans of the value join those of the elements, by the rules of a `Write` to an element with an unknown index. For `releases` the loans that a hook uses must hold, and a failure follows FailedEnd of the actual action, as at replacement. For `takes` the result depends on what the loans in the elements depend on. `mixes`: elements change places. Afterwards every element can hold what any of them held, also for indexes that are known, which is more than can happen. A value that must be finished cannot be an element (FINISH02 where the list is made or filled).

  For each shortening or removal supply the committed contents, transferred result if present and the residual range of end actions on failure. Check stored dependencies at insertion as for a field write.
- **Program.** A literal is an `ArrayBuild`, also for a list, `new T[4]()` an `ArrayFill`. Apply the [zero rule](program/checked-program.md#results) at each level.

**Slices.**

- **Type.** `Slice` is a library type with one argument and a name in the catalog. `types/relations/requirements` knows for each written position whether a loan stands there. `sized` refuses the slice everywhere else, also as a written or inferred type argument (SIG11). A value of the type itself never exists, so no other check of a value has to know it.
- **Operation.** Two constants, `part` and `part to change`, take a loan of an array, a list or a slice. They differ in the access of this loan. One input gives the whole, a second one is the start, a third one the end. `BuiltIn.effect.lends` says that the result is a loan with the access of the first input and that it depends on what this input refers to. Verify reads that as an `OriginPromise` and needs nothing else.
- **Conversion.** `typing/values/slices` makes a part with one input where the place asks for a `Slice<T>` and the value is a `T[N]` or a `T[]`. That is an input, a local with a type, a field that holds a loan, and a result. The elements must have exactly this type. For a place that changes, it also turns a written `part` into a `part to change`. A literal at such a place is an array of its own length. The type of the elements is inferred through this conversion, and an overload can be chosen by it.
- **Places.** `s[i]` is `Borrow s`, `Call count`, `Bound`, then the steps `TargetStep` and `ElementStep`. The index counts from the start of the slice. `for…of` is the same as for a list.
- The author may acknowledge the range of one [access](target-access/28-access.md). This leaves the ordinary type and place rules intact.
- **Verify.** The place behind a slice is the place of its source. An element with a known index is told apart from another one only if the loan came from the caller unchanged. Else the index is unknown to verify, because it does not count from the start of the source.
- **Program.** `program/loans/positions`, `program/types/layouts` and `program/types/type-contents` treat the slice as a type that names its element and owns nothing.
- **Evaluator.** The value of such a loan is a source, a start and a count. A loan of a loan is the same value.

## 8. What a backend does for these types

List and slice methods lower to a `Call` with a `BuiltInTarget`, except for `split` (section 9). Construction, traversal and destructuring have their own operations. Its `type` is the type that the operation works on, and the constant is one of `types/builtins/operations`. The operations of texts are in [part 18](18-text-and-maps.md#6-what-a-backend-does-for-texts).

| Constant | Inputs | Result | What it does |
| --- | --- | --- | --- |
| `builtCount` | loan of a list or a slice | `uint32` | the number of elements |
| `builtAdd` | loan for change, value | | puts the value behind the last element |
| `builtPop` | loan for change | element or `null` | takes the last element out |
| `builtInsert` | loan for change, `uint32`, value | | the later elements move up by one, and the value gets the position. `adds` holds. It cannot fail: in front of it lowering writes `Call count` and a `Bound` with comparison `Through` for the position, using the original count (part 0). All inputs have their values then, and the operation has taken none, so the exits of the `Bound` release the value like every other temporary. |
| `builtAppend` | loan for change, `uint32`, loan for reading of a `Slice<T>` | | copies of all elements behind the last one, for a `T` that is copied implicitly. The extra count is the number of individual elements remaining in the literal, excluding any later spreads (part 0). |
| `builtAppendOwned` | loan for change, `uint32`, `T[]` or `T[N]` to take | | the same with the elements themselves. The list that is taken has none afterwards. `adds` holds. |
| `builtRemove` | loan for change, `uint32` | element | takes one out, the later ones move down. Fails with Bounds. |
| `builtExchange` | loan for change of an array, a list or a slice; `uint32`; `uint32` | | the two elements change places. Fails with Bounds. |
| `builtReplaceValue` | loan for change of any place, value | what was there | no operation of a list: it replaces the whole of what its first input refers to. `BuiltIn.replaces()` says so, and it is the only one. A target needs no storage for this loan. It reads the place, writes the whole place and gives back what it has read. |
| `builtClear` | loan for change | | releases from the last to the first. Keep capacity where the target controls it. |
| `builtReserve` | loan for change, `uint32` | | request room for this number of elements in all |
| `builtResize` | loan for change, `uint32`, loan for reading or a constant | | releases from the last one down, or adds copies of the third input |
| `builtPart` | loan for reading of an array, a list or a slice; start; end | loan for reading of a `Slice<T>` | a start and a count in the same elements. Without the end up to the last element, without both everything. |
| `builtPartToChange` | loan for change of the same, start, end | loan for change of a `Slice<T>` | the same |

- `fails(inputs)` of the constant says for one call whether it can fail. A part with one input cannot. With only a start, fail with `faultBounds` if the start exceeds the count. With both endpoints, first fail with `faultOrder` if the start exceeds the end, then with `faultBounds` if the end exceeds the count. Apply these tests before lending, for both read and change access ([part 0](program/checked-program.md#steps-of-built-in-calls)).
- A slot or a field with a loan of a `Slice<T>` holds the view itself, never the address of a variable with a view. So `Borrow` of a place whose type is a slice gives the same view again, and a `TargetStep` to a slice does nothing. A `Slice<T>` is never the type of a slot with an owned value.
- An `ElementStep` below a slice has an index from the start of the slice, which was compared with its count.
- `clear` and shrinking `resize` detach the removed range. Shorten ends the range last first. On a failing end continue from the saved cursor. Deliver the last failure through FailedEnd.
- `ArrayBuild` and `AggregateConstant` can have the type of a list. For `ArrayFill` use the [zero rule](program/checked-program.md#results).
- A [traversal](program/checked-program.md#traversal) of an array, list or slice uses Advance with Element. The delivered relative position proves that particular access. Keep the original backing and slice offset. This does not prove a separate subscript safe. Sequence traversal uses Produce.

## 9. `split`

Section 2 says what `split` means. No type stands for the pair, so the two results need names at once.

    const [left, right] = data.split(at);                             // both read
    let [low, high]: mut<Slice<int32>> = data.split(at);              // both can be changed
    sort(low); sort(high);

- This is a binding of its own that looks like the pattern for positions of [part 20](20-records-and-patterns.md#7-destructuring). It makes two loans. Nothing is copied, no owner changes, and no value for the pair exists.
- The left side has one or two names. `const [, tail] = data.split(at)` leaves out the first half. `const [head] = data.split(at)` leaves out the second one, and `[head, ]` is the same. No name, three names, a default, a rest and a pattern in place of a name are errors (PATTERN04).
- A type after the pattern is the type of each half. Without it both read, as with `slice`. **Reason:** the place says whether a part can change, and a pattern has no other place for it. A `let` that means "can be changed" would be a second rule. This is the only place where a type after a pattern does not describe the whole right side. A source that can only be read gives no halves that change (ACCESS01), as for a part.
- `split(at)` stands only there: in a `const` or a `let` of a function, also in parentheses. Anywhere else, also as an argument, in an assignment by pattern and in a constant of a module, it is PATTERN04, whose text proposes the two names. A `let` with `mut<…>` means what it means for a part: a loan never stands for another place later.
- It takes an array, a list or a slice. The source and `at` are evaluated once. `at` may be the count, so a half can be empty, also both. It fails like `a[i]` if `at` is greater, and then there is no half.
- While `at` is evaluated, the source is held and not lent: `data.split(data.len() / 2)` can read it, also for halves that change. As for an index, `at` cannot replace or move the source or change its number of elements (ACCESS03, or LOAN02 through an arrow or an object that has a loan of the source already), but it can change an element. A source that is a loan already, from a call or a `slice`, is lent from there on. The two loans begin when the operation has succeeded.
- Both halves are loans with the origin of `data`, also if `data` is itself a slice that a call returned. They end before their backing ends. Across `await` or `yield` apply [all four suspension conditions](09-concurrency.md#5-what-lives-across-a-suspension) to each live half. Preserve the evaluated split position, source and bounds. In `const [low, high] = xs.split(1); await wait(); return high[0];` an owned `xs` in the frame with no conflicting access supplies the backing. A caller's loan of `xs` without retention gives SUSPEND03 at `high[0]`. While a half that can be changed lives, `data` cannot be used at all, not even to read `data.len()`. While a half that reads lives, `data` can be read and not changed. A half that was left out ends at once.
- The text method `split` stays. It gives a `string[]`, for which the ordinary pattern holds. The type of `data` decides.

**How the stages do it.**

| Stage | Does |
| --- | --- |
| typing | the pattern says which call may be a split, and the call is checked as every other one. `typing/rows/offers` has `split` for an array, a list and a slice, with `builtHalves` for reading and `builtHalvesToChange` after conversion for change. Neither reaches core. The statement `Splitting` holds `call`, `first`, `second` and `fails`. The call carries the source, `at` and access. An omitted half has no local. |
| core | `Split { first, second, source, at, fails }` belongs to the operations that fill several slots, beside `Unpack`. `source` is a loan with the access of the halves, which the operation takes. For a place, hold it with `Pin` while evaluating a potentially invalidating `at`, then `Unpin` and `Borrow` just before `Split`. A simple read or literal needs no pin (`lowering/places/pins`). A source already granted as a loan keeps that loan while evaluating `at`. Both slots are temporaries, and a `Write` gives each half to its name, as in every declaration of a loan. So a half that would live too long has the finding of every other loan (ORIGIN02). A half without a name has no `Write`. |
| verify | below the place of the source, a split has two places, its first and its second half, as a step `half` in `flow/regions`. A half has the depth of its whole, so an element of a half is compared with an element of the whole. Two places are apart if they are in the two halves of the same split, also if they lie in further halves there. A half overlaps with everything else in the source: the whole, an element, a part, and a half of another split. The facts start at the way on which the split succeeded. |
| program | the loan in each slot refers to the source, as that of a part does |
| instance | if the length of an array and `at` are known only there, the check is made there: the split cannot fail, or it is INDEX01 |
| evaluator, backend | two views: `0` to `at`, and `at` to the count. It fails with the text of `faultBounds`. |

- An element of a half has an index that is not known in the source, as in every part that the body has made.
- A second split of a half gives halves below that half. They are apart from each other and from the other half. Two splits of the same source are not apart, whatever their numbers are.
- If the source can be one of several parts of one whole, for example after an `if` that has split it, the halves lie in the smallest part that holds all of these. So the number of places does not grow with the number of ways.
- **Again.** The two halves that a split has just made are always apart. When the same split runs again, as in the next round of a loop, the loop needs no rule of its own. The source is then an older half, and its sister lies beside the new pair, or it is a new loan of the whole, and this ordinary `Borrow` ends the older halves that overlap it.
- The verifier does not tell the rounds apart. So a half for change that an object has kept from an earlier round is refused in a few places where it lies beside the new ones.
- A name of a loan never stands for another place, so a loop splits a new part in each round:

      for (let start: uint32 = 0; start + 4 < data.len(); start += 4) {
          let [block, rest]: mut<Slice<int32>> = data.slice(start).split(4);
          fill(block);
          rest[0] = 0;
      }

| File | Owns | Excludes |
| --- | --- | --- |
| typing/patterns/splits | finding the split behind a pattern, its two names and their type | patterns that take values |
| lowering/statements/splits | the pin, the loan, the `Split` and the names | |
| core/operations/split | the operation `Split` | |
| verify/places/splits | the loans of the two halves, and the part of the source in which they lie | loans in general, and what overlaps, which is in `flow/regions` |

**Proof:** for an array, a list and a slice: both halves changed in turn while both live, the source refused meanwhile, 0 and the count as the position, one that is too large, and a half that is split again. Also a source without elements, an index that throws, one that reads the count and one that changes the source, a half left out, a change in each half that the source shows afterwards, two splits of one source, the last use of a half and the source after it, a loop, a half that is returned from a slice and one that would leave a local, `await` with a live half, and each refused form.

## 10. An input for the remaining arguments

```ts
function sum(...values: Slice<int32>): int32 {
    let total = 0;
    for (const value of values) total += value;
    return total;
}

sum(1, 2, 3);        // the call packs three elements into a temporary array
sum();               // the call packs an empty array
sum(...list);        // the array itself, without a copy
```

- It is the last input of a function, a method or a constructor. No comma follows it, and it has no `?` and no value of its own (SYN03). All inputs before it are given. Its type is `Slice<T>`, `T[]` or `T[N]` to read, or `owned<T[]>` or `owned<T[N]>` to take (SIG01 for another one, `mut` included). Prefer `Slice<T>`: it and `T[N]` need no list, and `T[]` makes one for each call.
- The call means the call with an array literal of these arguments at this place. What holds for the literal holds here: moves, order, the release of the first ones if a later one fails, the duty to finish, and cost. Each argument is compared with the type of the elements, like any other argument with its input. So one that does not fit is CALL03 at it, and `T` comes from all of them as in `pair<T>(a: T, b: T)`. The array ends with the call, so a loan of it cannot leave the call (LOAN01). Without arguments it is `[]`: `N` is 0, and `T` comes from another argument or is CALL06.
- `...list` in a call gives an array that exists. It is the last argument of the call (SYN03) and the only one for this input. `sum(1, ...list)` is CALL03 at `...list`, and so is `...list` for a function without such an input. It is an ordinary argument with the access, the copy, the move and the findings of one. A fixed array does not become a list by it. A function that is a value, a member of the language and `new Error` have no such input, so `...` is CALL03 there too.
- `sum([1, 2, 3])` has one argument, an array. This is CALL03 for `Slice<int32>`. The finding proposes `...` if the array would fit then.
- As a value the function takes an array: `const f: (values: Slice<int32>) => int32 = sum;`. A function type has no such input.
- A method that implements another one has such an input exactly if the interface has it (IMPL02).
- Two functions that differ only in this are the same declaration twice (BIND01). In a call the functions without it are asked first ([part 5](05-generics.md#the-order-of-the-choices)). Between two with it only the arguments that are written are compared, one by one. The form of the array does not count, although the call means one with a literal. So `f(1, 2)` is CALL04 between `int32[2]` and `Slice<int32>`, and `f()` is CALL04 between `Slice<int32>` and `Slice<string>`. The array of `...list` is compared like every other argument: of these two a list fits only `Slice<int32>`, and for a value of the type `int32[2]` this type is better.
- An arrow, a function type and an operator have no such input (SYN03). A requirement of an interface and a declaration without a body can have one: a `declare function` and the methods, static functions and constructors of a `declare class`. The library gets one argument for it in the core program, the array. How that is a call of the platform, with one array or with each element, belongs to the link of the target.

**The frontend.** The parser gives the input the role `RestParameter`, and `...list` is a `Spread` around the last argument. The same node also marks source elements in a literal (section 11). `Invocation.place` in `typing/calls/calls` says what the parameter wants for each argument: from the first remaining one on, an element of the array. So the inference, the grades and the trials of arrows treat every argument in the same way, and an array literal among them waits like any other. With `T[N]` the number of the remaining arguments is an equation for `N`. When all arguments have values, `typing/calls/application` makes the array from them as for a literal and puts it in their place. Its node is the call, and a finding about the whole array is there. Only the declaration has the mark, and typing, conformance and descriptions read it there. Types, headers and core have none: core gets the `ArrayBuild` and the call. Check the type of the last input with the other inputs, before a recursive call can ask for the element type. This applies also while the result is being inferred.

## 11. Elements of another list

    const all = [first, ...names, last];
    const both = [...move(left), ...move(right)];
    const copy = [...numbers];

- `...source` stands for the elements of an array `T[N]`, a list or a slice, in their order. It can stand at every position of a literal and more than once. Another source, such as a map, a text or a sequence, is LOOP03, whose text proposes a loop with `push`.
- **The literal is always a list** `T[]`, whatever the sources are. Where the place asks for a `T[N]` it is BODY02, and CALL06 if a call has to find this `N`. Where it asks for a `Slice<T>`, it is a part of a list that ends with the statement. **Reason:** the length of a fixed array is written or can be counted in the literal, and here it depends on another declaration.
- **Type.** The type of the elements comes from the place, and otherwise from the elements and the sources together, by the rules of a literal without `...`. Each source has exactly this type of elements: `[...bytes]` is no `int32[]` for a `uint8[]`.
- **Ownership** is that of [destructuring](20-records-and-patterns.md#7-destructuring). From a new value, such as `move(a)` or the result of a call, the elements move. From a place that exists they are copied if their type is copied implicitly: numbers, texts, records of these. Otherwise it is BODY04, and the text proposes `...move(a)`.
- **Order.** The parts are evaluated and put into the list from left to right, each when it is its turn. So `[...a, change(a)]` has the elements of `a` from before the call. If a part fails, the list ends with what it has.
- `[...a]` is the way to copy a list, so there is no `clone`.

**How it is made.** The parser has `Spread` around the element, the node of section 10. `typing/collections/spread` makes a `ListValue` of the elements and the sources. The operand of a source is a `Slice<T>` whose elements are copied, or an owned array or list. `typing/collections/brackets` has it as an element that says something about `T`. Lowering makes an `ArrayBuild` of an empty list, or of the elements before the first `...`, then `builtAppend` or `builtAppendOwned` for each source and `builtAdd` for each element after it, each when its value is there. The [growth rule](program/checked-program.md#capacity-and-cost) covers the extra capacity input, fresh allocation and reuse of the first spread. Core has no new operation. On .NET an append is `Span.CopyTo`, on Mojo `extend`, on JavaScript a loop with `push`, because `push(...a)` fails for a large `a`.

The two constants are operations of core and no members of a list. `a.addAll(b)` is not in the design.

**Proof:** each kind of source, empty ones, the same source twice, a source that a later element changes, an element that throws after a moved source with a trace of the releases, elements that must not be copied, a literal in a call with an open `T`, a union as the element, 1 000 000 elements, and the number of blocks on each target. For `insert`: position 0, in the middle, at the count and one above it, an owner, an element with a loan.
