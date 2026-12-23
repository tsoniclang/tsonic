# 17. Arrays, lists and slices

[Design index](README.md) · [Iteration](15-iteration-and-async.md) · [Descriptions](14-descriptions.md) · [Ownership](../OWNERSHIP.md)

State: agreed with Codex and approved by Jeswin on 2026-12-23. Built: `T[N]` with its literal, and `Index`. Lists and slices are not built yet. A name or an operation that the text calls proposed can still change, in the design first.

## 1. Three forms

| Written | Meaning | Memory |
| --- | --- | --- |
| `int32[3]` | exactly 3 elements. The number is part of the type. | in place: in the variable or in the object that contains it. No heap where the platform has such values. |
| `int32[]` | a list that can grow | one block on the heap, with one owner |
| `Slice<int32>` | a part of one of the two, lent | none of its own: a start and a count |

    const a = [1, 2, 3];               // int32[3]
    const page = new uint8[4096]();    // 4096 zeros
    let b: int32[] = [1, 2, 3];        // can grow
    b.add(4);
    checksum(page.slice(0, 200));      // no copy

- With a number the size is fixed, without one it can grow. A literal is fixed unless a type asks for a list. `[]` needs a type.
- The compiler never changes one form into another. A list or an array can be lent as a `Slice`, and that is written by the type of the input.
- `int32[2][3]` is 2 rows of 3: `grid[row][column]`. The first number is the outer one, also with a name for the row: with `type Row = int32[3]`, `Row[2]` is the same type. `int32[][3]` is a list of rows of 3, `int32[2][]` holds two lists. Brackets around a part keep it together: `(int32[2])[3]` is three pairs.
- `new uint8[4096]()` needs an element that has a start: numbers, `boolean`, a type with `null`, and arrays of these. Other elements are given one by one. The name before the bracket is a type. With 0 elements every type is allowed.
- `N` in `int32[N]` can be a static parameter.
- `const` covers the contents, so a list that changes is a `let`.
- `FixedArray` is removed. There is no second way to write it. **Reason:** the size in brackets is short, known from C, and TypeScript's parser accepts it.
- `Fin<N>` is now called `Index<N>`, because that says what it is.

**The elements of a literal.** If the place asks for an array, its element type is the type of every element, and the number has to be the same. A place that asks for a union asks for the array in it, if there is exactly one. If the place asks for nothing, the first element that is more than a bare number gives the type of all. `[1, 2]` is `int32[2]` and `[1, 2.5]` is `float64[2]`. The compiler does not look for a type that all elements would fit: `[1, null]` needs a type. The elements are evaluated from left to right. Each one gives its value away as in an assignment, so an owner needs `move`.

| Mistake | Report |
| --- | --- |
| another number of elements than the type says, or `new T[3]()` for a type without a start | CALL02 at the literal or at `new`, with both numbers |
| arguments of `new T[3](…)` | CALL02 |
| an element of another type | BODY02 at the element |
| `[]` where no type asks for an array | CALL06 at the literal |
| an element without a value, `[log()]` | SIG01 at the element |
| an index on something else, or an index that is no `uint32` | INDEX02 |

If the number is a static parameter, the count is checked for each closed use.

## 2. Rules

**Index.** Every index is checked, at compile time where it is known. An `Index<N>` needs no check for `T[N]` with the same `N`. For a list or a slice it says nothing. The elements of `for…of` need no check, because the source cannot change during the loop.

**`Slice<T>` stands for the elements themselves**, not for an object that points to them. So the access of the language works without a new rule:

| Written | Meaning |
| --- | --- |
| `data: Slice<int32>` | reads the elements |
| `data: mut<Slice<int32>>` | can change the elements, not their number, and cannot put another slice in the place |
| `borrow<Slice<int32>, this>`, `mut<Slice<int32>, this>` | as a result, with its origin |

- A slice has no size that is known at compile time. A type parameter and the result of a `typefn` always stand for a type with a size, also after inference, so `T = Slice<int32>` is refused. `Slice<T>` with `T = int32` is fine.
- A slice cannot be a variable that owns, and it cannot be copied. It lives by the rules of every loan: it ends before its source, and not across `await` or `yield`.
- A whole array or list fits an input `Slice<T>`. `a.slice(start, end)` lends a part. The end is not included, both are checked once, and an empty part is allowed.
- A part that can change is only given by a source that can be changed. A `const` never gives one.
- While a part is lent for reading, nobody can change the elements, and a list cannot grow, shrink or move. While a part is lent for change, the source cannot be used at all. For single elements with known, different indexes the rule of today stays.
- `a.split(at)` lends both halves at once, and both can be changed. Only the two halves of one split, and parts of them, are known to be separate. Two calls of `slice` never are.

**Elements with an owner** can be taken out of a list with `pop` or `remove`, and not out of a fixed array. Elements that must be finished cannot be in a list.

## 3. A list has what a program needs for speed

`count`, `add`, `pop`, `remove`, `clear`, `reserve(count)` for one allocation instead of many, `resize(count, value)` for a size that is only known when the program runs. `pop` of an empty list gives `null`, `remove` checks the index. `resize` needs a value that can be copied. If adding or resizing fails, the list is as before. The names are proposed.

## 4. On each platform

| | `int32[3]` | `int32[]` | `Slice<int32>` |
| --- | --- | --- | --- |
| JavaScript | an array | an array | the array with start and count |
| .NET | a value with 3 elements in place | an `int[]` and a count, in place at the owner | `Span<int>`, `ReadOnlySpan<int>` |
| Mojo | `InlineArray` | `List` | `Span` |
| Rust | `[i32; 3]` | `Vec<i32>` | `&[i32]`, `&mut [i32]` |

- .NET: a list has one owner in Tsonic, so it needs no object of its own as `List<int>` has. This has to be measured.
- JavaScript: today a fixed array of numbers is an `Int32Array`. In a small test on Node 26, 4 million arrays of two elements took 69 ms in this form and 2 ms as a plain array. The form for each size and type of element has to be measured.

## 5. `int[]` of .NET, and similar types

It has a size that is known when the program runs, and it cannot grow. A Tsonic program needs no form of its own for it: a list with `resize` or `reserve` is one block too, and a function that must not grow it takes a slice.

| At the boundary | What happens |
| --- | --- |
| input `ReadOnlySpan<int>` | a slice, no copy |
| input `Span<int>` | a slice that can be changed, no copy |
| input `int[]` | a copy of exactly the elements, or the list is given away with `move` |
| given away with `move` | the block itself if it is full, else a copy of the elements. The spare places are never visible. |
| input `int[]` that the library changes, such as `Array.Reverse` | needs a handle, see below, because a change of a copy would be lost |
| result `int[]` | a handle, because the library may still hold it. It can be passed on without a copy, and `toList()` copies it. |

`toArray()` makes such a handle from a list. Then the program sees what the library changes. The rule for an input does not depend on spare places: the library could compare two inputs, and the answer must not change with the capacity.

What .NET does not say in its metadata, such as whether an input is kept, follows the careful values of [part 14](14-descriptions.md).

## 6. Order and size of the work

As estimated by Codex, from the frontend to JavaScript: arrays with a fixed size medium, lists large, slices large. Slices for reading come first, then those that can change, then `split`.

## 7. Not in these forms

Vectors for SIMD, memory that is not set to zero first, a prescribed layout or alignment, and memory at a given address (`unsafe`). Each needs its own design. None of them changes the three forms.

## 8. The frontend

- **Syntax.** An extent follows its element on the same line. All extents after one element are one `ArrayType(element, extents)`. The first is the outermost, so no node has a text with a gap. A literal is an `ArrayLiteral(elements)`. In `new T[4]()` the target of the `Construct` is an `ArrayType`. After `new`, `syntax/lookahead` looks past the name and its type arguments for a bracket.
- **Name.** The kind `Array` is a library type of the compiler without a name in the catalog. Only brackets lead to it, so no name of a program can hide it.
- **Types.** `signatures/type-syntax` makes the type from the last extent to the first. Each extent is a static input of `uint32`, as the argument of `Index<N>` is.
- **Typing.** `typing/arrays` finds the array that a place asks for and makes the one `Collection` that also serves `Index.from<N>`. `typing/spine` reads the elements. An element that gives the type is read once, before the bare numbers to its left. These have no effects.
- **Program.** A literal is an `ArrayBuild`, `new T[4]()` an `ArrayFill`. `ArrayFill` of an array of arrays gives every inner array its own object. The evaluator builds them, and a backend has to do the same.
