# 17. Arrays, lists and slices

[Design index](README.md) · [Iteration](15-iteration-and-async.md) · [Descriptions](14-descriptions.md) · [Ownership](../OWNERSHIP.md)

State: the three forms were agreed on 2026-12-23. The rest is proposed and not reviewed. Nothing in this file is built.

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
- `int32[2][3]` is 2 rows of 3: `grid[row][column]`.
- `N` in `int32[N]` can be a static parameter.
- `const` covers the contents, so a list that changes is a `let`.
- `FixedArray` is removed. There is no second way to write it.

## 2. Rules

- Every index is checked, at compile time where it is known. No check is needed for a `Fin<N>` or for the elements of `for…of`.
- While a slice or a loan of an element lives, the source cannot change, grow or move. `mut<Slice<T>>` can change elements and not the count.
- The parts of `split(at)` do not overlap, so both can be changed at the same time.
- An element with an owner can be taken out of a list with `pop` or `remove`, and not out of a fixed array.

## 3. A list has what a program needs for speed

`count`, `add`, `pop`, `remove`, `clear`, `reserve(count)` for one allocation instead of many, `resize(count, value)` for a size that is only known when the program runs. The names are proposed.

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
| input `Span<int>`, `ReadOnlySpan<int>` | a slice, no copy |
| input `int[]`, only read during the call | the block of the list if it is full, else a copy |
| input `int[]` that the library can keep | a copy, or the list is given away with `move` |
| result `int[]` | a handle, because the library may still hold it. It can be passed on without a copy, and `toList()` copies it. |

What .NET does not say in its metadata, such as whether an input is kept, follows the careful values of [part 14](14-descriptions.md).

## 6. Not in these forms

Vectors for SIMD, memory that is not set to zero first, a prescribed layout or alignment, and memory at a given address (`unsafe`). Each needs its own design. None of them changes the three forms.
