# G3 — Dependent types and shapes

**Tsonic · Frontend specification**

[Language foundations and group index](G0-language-foundations.md)

**Computing a value and depending on it are separate decisions.** G2 answers “when must we know four?” This group answers “what does four change about the type?” A four-element array differs from a five-element array. An index less than four can still be supplied at runtime. This contract covers these particular dependencies, not arbitrary mathematical proofs.

The motivating case is `a * b`: the compiler must know the result dimensions and reject incompatible operands without knowing any element of either matrix. A matrix is a library type. The language supplies exact generic arguments and operator selection.

## 1. Preserve an exact dimension

```ts
const channels = comptime(uint32(2) * uint32(2));
type Frame = FixedArray<float32, typeof channels>;

const frame: Frame = [0, 0, 0, 1];
const size = frame.length;
```

**Rule:** the extent is part of the type and `size` has the exact value `4`. A three-element initializer does not satisfy `Frame`. Reject a fractional or out-of-range constant index.

The product has type `uint32` with exact value four. `typeof channels` makes that value available in a type. Bare `2 * 2` would instead use G1’s binary64 arithmetic. Extents require an exact `uint32`, not an integral-looking floating result. `Frame` is precisely `FixedArray<float32, 4>`, not a different specialization because the four was computed. A function receiving a `Frame` learns the length from its type; it need not read a value just to specialize.

A length written in a type is meaningful only if it cannot go stale. A fixed array permits element replacement, not resizing, even through another view. It cannot be passed as a resizable collection or patched with a resizing method.

### Copying is different from borrowing

```ts
const original: FixedArray<int32, 2> = [1, 2];
const other = original;
other[0] = 9;
```

`original[0]` remains `1`. A fixed array is a value under G1. Assignment copies each element according to its semantics. For a positive extent this requires a copyable element type. Taking a mutable borrow of the original instead permits changing the original. A view cannot become independent storage just because copying an array would be convenient.

- `new FixedArray<T, N>()` requires a valid G1 default for every element that exists. Otherwise supply the elements. No observable read of uninitialized storage is permitted.
- `new FixedArray<Owned<File>, 0>()` is valid and the resulting empty array is copyable. It has no file to initialize, copy, release or access. At length one this type has neither an implicit default nor a copy operation. A target may use an empty value even if its normal inline array construct requires positive length. It may not expose a dummy element.
- An exact length does not select stack, heap, object header, alignment or address stability. A platform operation that exposes a contiguous view needs a separate storage guarantee. Reject that operation when the guarantee cannot be met, not all uses of the array.

## 2. Relate operands and results

```ts
import { operator } from "@tsonic/core";

abstract class Matrix<R extends uint32, C extends uint32> {
    get rows(): R { return comptime<R>(); }
    get columns(): C { return comptime<C>(); }

    abstract [operator.multiply]<N extends uint32>(
        right: Matrix<C, N>
    ): Matrix<R, N>;
}

declare let a: Matrix<2, 3>;
declare const b: Matrix<3, 4>;
declare const c: Matrix<4, 5>;

const first = a * b;
const chained = a * b * c;
```

| Expression | Required answer | Reason |
| --- | --- | --- |
| `a * b` | `Matrix<2, 4>` | Both inner dimensions equal 3. |
| `a * b * c` | `Matrix<2, 5>` | The intermediate result has four columns. |
| `a * c` | Reject | Three columns do not match four rows. |
| `b * a` | Reject | Four columns do not match two rows. Never swap the operands to find a match. |
| `a *= b` | Reject | A user-defined multiplication does not supply compound assignment. Even `a = a * b` fails here: the shape changes. |

### Check the type when it is formed

The two accessors require a single value for each of `R` and `C`. Those are parameters of the **type**, not parameters supplied by a call to the getters. The checked type declaration carries both requirements. The multiplication method introduces its own `N`; that requirement belongs to the method and is satisfied from the right operand’s type. Neither check runs a getter.

```ts
type Valid = Matrix<2, 4>;
type Invalid = Matrix<uint32, 4>;         // Reject even if rows is never read.
type AlsoInvalid = Matrix<2 | 3, 4>;      // One matrix needs one row count.
type Either = Matrix<2, 4> | Matrix<3, 4>;
```

`Either` is a choice between two complete types, not one matrix with an unknown row count. A use that needs one particular shape must narrow the choice first.

Attach a checked requirement to the declaration whose inputs decide it. Include unconditional exact-value uses of the type’s own parameters in its stored shape and member definitions. A requirement conditional on a type argument follows G2’s static choice rule. A condition needing a method’s own arguments stays with that method until they are supplied. Substitution through aliases, exports or G5 constructors preserves these requirements. An open generic definition may pass a symbolic parameter on; a completed use must satisfy it. This rule does not depend on the name `Matrix` or on which methods happen to be called.

The library exposes dimensions and multiplication, not an array of rows. A flat buffer, tiles or device storage can implement that contract. A library exposing a particular storage view must honor the view as well. Substituting a native matrix instruction is valid only if it implements the selected operation, including access, precision, order and failure behavior. Shape compatibility alone is insufficient.

Preventing one argument from contributing to inference does not establish equality. A choice of `3 | 6` does not establish equality with `3`. Two independent `uint32` values are not equal just because their types agree. Neither an assertion nor a conversion establishes a shape.

A generic dimension may remain **symbolic**. The same `K` on both sides expresses the necessary relationship without knowing the final number yet:

```ts
function product<M extends uint32, K extends uint32, N extends uint32>(
    left: Matrix<M, K>,
    right: Matrix<K, N>,
): Matrix<M, N> {
    return left * right;
}
```

At `product(a, b)` the left operand supplies `M = 2` and `K = 3`. The right confirms `K = 3` and supplies `N = 4`. This selects the same specialization as `product<2, 3, 4>(a, b)`. Both operands are still evaluated once at runtime, left to right.

At `product(a, c)` the two requirements on `K` are `3` and `4`. Reject the call rather than infer a union, pick one argument or add a runtime test. An explicit `product<2, 3, 5>(a, c)` cannot change the right matrix. For unknown sizes a library may instead offer a fallible runtime operation.

## 3. Compute a dependent result

Joining an array of length two and one of length five gives length seven. We can calculate that length before the program runs even when the bytes come from the network.

```ts
function joinedLength<A extends uint32, B extends uint32>() {
    const left = comptime<A>();
    const right = comptime<B>();
    if (comptimeif(left > 4_294_967_295 - right)) {
        compileerror("Combined length exceeds uint32");
    } else {
        return comptime(left + right);
    }
}

type JoinedLength<A extends uint32, B extends uint32> =
    ReturnType<typeof joinedLength<A, B>>;

declare function concat<T, A extends uint32, B extends uint32>(
    left: FixedArray<T, A>,
    right: FixedArray<T, B>,
): FixedArray<T, JoinedLength<A, B>>;

declare const prefix: FixedArray<uint8, 2>;
declare const payload: FixedArray<uint8, 5>;
const packet = concat(prefix, payload);
```

`JoinedLength<2, 5>` asks for the return type of the specialized function. Its required evaluation has the exact result `7`. The checker must preserve that result rather than widen it to `uint32` or `number`. This is a language extension, not a claim that ordinary TypeScript computes the sum. The alias is a library abbreviation, not a second arithmetic language. A caller importing `concat` must get the same answer as one in the defining module.

`packet` has type `FixedArray<uint8, 7>`. Joining the actual bytes remains a runtime operation. Extents count elements, not bytes. The explicit guard rejects `joinedLength<4294967295, 1>()` before addition, regardless of the ordinary overflow policy. A wrapped sum would not describe the joined array.

With symbolic inputs, retain the dependence on `A` and `B` until they are known. Compare the same parameters or the same checked computation applied to the same inputs. Once the inputs are known, compare the resulting values in the required domain, not the spelling of the calculation. A library cannot hide the computation needed to determine an imported result. Do not require a proof that two arbitrary functions agree.

Arithmetic cannot infer the programmer’s intent. `comptime(uint32(4_294_967_295) + 1)` is a valid zero by G1, even in an extent. It would be a **wrong implementation of concatenation**. The guard belongs to the operation promising the mathematical sum. Computing a valid length says nothing about the right to copy elements: this example passes copyable byte arrays by value.

## 4. Tie an index to its actual bound

```ts
declare function element<N extends uint32>(
    items: FixedArray<int32, N>,
    index: Fin<N>,
): int32;

function lookup(items: FixedArray<int32, 4>, index: uint32): int32 | undefined {
    if (index >= items.length) return undefined;
    return element(items, index);
}
```

`Fin<N>` is a checked refinement: **a `uint32` strictly below the exact extent N**. It carries the integer, not a wrapper or a proof object. Only the resolved bounded-index declaration in the language library introduces this relation. An import alias preserves it; a same-named user type, a brand or an assertion cannot introduce it. A plain alias for `uint32` would lose the bound. `N` is the generic extent. The index is an ordinary argument and may vary on every call. What matters is that the value actually supplied satisfies the relation. A bound on a runtime value is not a request to evaluate that value while compiling.

| Use with a four-element array | Decision |
| --- | --- |
| `element(items, 3)` / `element(items, 4)` | Accept the first, reject the second. No dynamic test is needed for either decision. |
| `element(items, index)` before the guard | Reject: `uint32` excludes negative values, not four or greater. |
| The call after the guard | Accept: the very same index survived a real runtime comparison against the fixed length. Preserve that comparison. |
| Reassign the index, allow a call to overwrite it, or test against a larger array instead | The old comparison no longer establishes the required bound. Testing the same index against a different array of the **same fixed extent** does suffice. |
| `7 as Fin<4>` or an arbitrary user predicate returning `true` | Neither manufactures permission for an out-of-bounds access. |

**Minimum evidence:** accept an exact in-range integer, a value already checked against the same bound, or a direct comparison establishing the relation on every path reaching this use. For a symbolic extent, require the same dimension. A zero extent admits no index, not even a default. Do not insert a check to satisfy the stronger signature.

### Arithmetic makes a new integer, not a new guarantee

```ts
function advance(index: Fin<4>): Fin<4> | undefined {
    const next = index + 1;
    if (next < 4) return next;
    return undefined;
}
```

Read the operand as `uint32`. The result of built-in arithmetic or a bit operation has the ordinary integer type, **not** the operand’s bound. Three plus one is four, which does not fit `Fin<4>`. The guard establishes the bound for the new value. An exact static result can also be checked directly. A write back, including `index++`, requires the new value to meet the declared destination type. No automatic wrapping at the refinement’s bound, no implicit check and no general inequality solver.

```ts
if (source.index < items.length) {
    element(items, source.index);         // Reject if index is a getter.
}

const index = source.index;
if (index < items.length) {
    element(items, index);                // Same value, same bound.
}
```

A getter could produce three and then seven. Repeating its spelling does not repeat the observation. Reading once into a local preserves both the value and the number of getter calls intended by the second program. A write or a possible write through an alias invalidates a fact about mutable storage. At a branch join keep only facts established on all incoming paths. A stable copied integer does not depend on later mutations of its source.

### Ordinary indexing is a runtime operation

For a fixed array, `items[index]` requests an element, not a proof. Use an integer index: a bare index literal has `uint32` context. A literal or language-level exact index outside the array is a source error. A dynamic signed or unsigned index must designate an actual element or fail at that access. Check the original value before any narrowing conversion. Evaluate the receiver and index once, in order. No wrapping, clamping, hidden default or unchecked read.

```ts
declare const items: FixedArray<int32, 4>;
const live = factorial(3);
const exact = comptime(factorial(3));
const first = items[live];                // Bounds failure when reached.
const second = items[exact];              // Reject: exact index 6.
```

Consider the accesses separately. G2’s `factorial` declares a `uint32` result. Predicting six in the first case does not authorize a compiler diagnostic in place of the catchable failure. In the second, the programmer requests that exact result before execution. A real guard can make another check unnecessary; the guard and its effects still run.

Use an explicitly fallible library lookup when absence is the desired answer. These are different contracts:

| Request | Unknown index at the call site |
| --- | --- |
| `element(items, index)` with `Fin<N>` | Reject unless the bound is established. |
| `items[index]` | Perform the live access with bounds-failure semantics. |
| `tryat(items, index)` | An explicitly selected lookup can return absence instead of failing. |

A target may use a native checked access or equivalent generated code. A compiler flag that disables checks does not remove the source obligation. Bounds failure follows G0.5, **before** evaluating the right side of an assignment. A successful bounds check establishes only that the element exists, not ownership, exclusivity or a stable address.

### Arrays whose length can change

Ordinary `T[]` and read-only array views have a live length. They are not fixed arrays or dictionaries. An indexed read requests one existing element of type `T`; a writable index replaces one existing element. A failed access is a catchable bounds failure, not absence. A successful read can still yield absence **if `T` permits it**. An explicit fallible lookup is a different operation. Mutation of length is a separate library operation, never an implied consequence of an indexed store.

```ts
function read(items: int32[], index: uint32): int32 {
    return items[index];
}

function write(items: int32[], index: uint32): void {
    items[index] = nextValue();
}
```

For an empty array and index zero, both calls are valid source operations that fail when reached. `nextValue` is not called. The same is true for a literal zero: the **type** provides no fixed bound. Use the fixed-array integer index rules, including checking the original sign and magnitude. Hole syntax and deleting an element are source errors. A store past the end is a live bounds failure, never an enlargement. A missing optional tuple member is governed by its declared optional presence; a required fixed tuple position must exist. Do not add an absent case to every array read through a compiler option.

Evaluate the base and index once. A bound depends on that array's length at that access. A possible resize, including through an alias or callback, invalidates earlier length evidence. While an element is reserved for assignment, lent or passed as a location, reject operations that could invalidate it, including in the right operand. A saved scalar read is independent. Proving an index was in range does not give a dynamic array a type-level extent. G4 still governs transfer and overlapping locations.

For a dynamic sequence whose element type is not freely copyable, transfer the whole owner or borrow it. Do not duplicate the owning collection by ordinary object assignment, spread a sequence into copies of owners or acquire mutable access by widening its element type. A length-changing operation must account for every removed or installed value, including on failure. Completed sequences and rest collections follow G4's release order.

### Is the result a value or a location?

```ts
const points: FixedArray<Point, 2> = [{ x: 1, y: 2 }, { x: 3, y: 4 }];
const temporary = points[0];
temporary.x = 5;                         // points[0].x is still 1.
points[0].x = 10;                        // Changes the stored point.
```

An ordinary read copies according to G1. In a mutation, borrow or reference request, follow stored fields and elements from an actual accessible location. Do not insert a copy between `points[0]` and `.x`. A getter returning a point by value does not supply that location.

**Keep arrays fully initialized.** Reject `move(files[index])`, even for a constant index, and moving a nested field that would leave an incomplete element. A valid bound is not permission to leave a hole. This keeps ordinary indexing and cleanup independent of per-element initialization tracking. For an owning array, borrow an element, transfer the entire array, or use an explicit exchange that installs a replacement and returns the old owner in one operation. A failed preparation leaves the slot intact; after exchange G4’s pending-result rule covers the removed owner. Partial construction is a different case: no complete array is visible yet.

## 5. What stays out

| Candidate | Reason and replacement |
| --- | --- |
| Built-in matrices, tensors, vector widths and units | Libraries choose those types and operations. The language must preserve exact arguments and their relationships, not define the mathematics. |
| A separate primitive per range or invariant | A bounded index needs the relation above. Other invariants such as a nonzero divisor can use explicit checked construction. A cast or a Boolean promise is not a check. |
| A general theorem prover | Equality of the same dimension, evaluated constants and direct bounds are sufficient here. Do not assume arbitrary functions preserve inequalities or prove identities by executing user predicates. |
| Changing ordinary dynamic arrays into fixed arrays | A live length can change through aliases. A comparison alone does not permanently freeze an array. Keep dynamic operations and their failure behavior explicit. |

**Next:** [G4 · Ownership and references](G4-ownership-and-references.md)
