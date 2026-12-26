# Generic contracts, selection and compile-time work

Keep four inputs distinct. A **type** describes a value. A **type constructor**
such as `Box` needs arguments before it describes a value. A **static value**
such as the width 4 can distinguish two types. An ordinary runtime argument
is still a runtime value, even when its author supplied a literal.

## Kinds and conformance

```ts
interface Drawable {
    draw(): int32;
}

interface Resizable {
    resize(this: mut<this>, size: uint32): void;
}

function resizeAndDraw<T extends Drawable & Resizable>(item: mut<T>): int32 {
    item.resize(4);
    return item.draw();
}
```

A class must explicitly `implement` the required interface (TypeScript
`implements` clause). For each requirement substitute the concrete self,
generic arguments and original parameter identities, then check a public
instance member with the same modes, types, arity, result, origin relations
and compatible exit guarantees. Parameter *names* may differ if the origin
relations still match. No structurally inferred conformance to an interface. An interface
cannot claim a compiler-derived transfer or sharing capability.

A bound by shape, `T extends { name: string }`, asks for public fields with
exactly these types. A record, a class, a union whose members all have them,
and a parameter with such a bound fit. The body can read, copy and lend these
fields, and cannot change or move them. `has<{ age: int32 }>(x)` asks the same
in a body, and each instance has its own answer.

### Plain values

A bound `T extends Plain` permits a plain argument. It also fits an entry
of a type constructor as in `F extends typefn<[Plain]>`. A numeric bound
guarantees this property. A record or fixed array needs it for every field
or element, including the element of an array of length zero. A class
declares `implements Plain` and must satisfy that check with the bounds
on its own parameters. A native class must also describe a device value
that needs no conversion and has only plain type parameters.

`boolean`, an index with a bound, a union, a loan and a value with identity
or cleanup do not satisfy this bound. A body that also copies its argument
writes `T extends Plain & Copyable` or `T extends Plain & ImplicitlyCopyable`.

### Bounds of numeric types

```ts
function sum<T extends int32 | float64>(values: Slice<T>): T {
    let total: T = 0;
    for (const value of values) total += value;
    return total;
}
```

A bound can be a union of at least two different numeric types. Expand aliases
and remove equal members first. What is a bound by shape or an interface after
that stays one. Every other union as a bound is an error, and so is such a
union together with another bound (KIND01). A bound has no parentheses.

1. `T` is exactly one member, the same one everywhere in an application.
   Another type is BOUND01, also a union of members, `never`, or a type
   parameter whose set is not contained in this one. The bound takes no part
   in finding `T`: `sum([1, 2])` is `sum<int32>`, whatever the bound says.
2. A `T` can be copied without a release, sent and shared, and it holds no
   loan. So it meets the bounds that ask for this, and a result `T` needs no
   origin. A class or a type alias whose parameter has such a bound does not
   fit `typefn<1>` (KIND02), but it can fit an
   [entry with a set](#bounds-for-the-arguments-of-a-type-constructor).
3. Arithmetic, bit operations, comparison and `===` are allowed on two values
   of the same `T` if every member has the operator. The result is `T`, for
   comparisons `boolean`. Two different parameters, or a `T` and a closed
   type, do not fit. The count of a shift is a `uint32`, and a count that is
   known must be valid for every member. `checked` needs an operation that can
   be checked for every member. Each member keeps its own rule for wrapping,
   rounding, zero and NaN.
4. A written number where a `T` is expected, or beside a `T`, is a `T` if it
   fits every member. So `0` is right for `int32 | float64`, and `0.5` and
   `1.0` are not. The count of a shift is not beside a `T` in this sense: it
   is a `uint32`. With `T extends int8 | int16`, `x << 1` is right and `x << 8`
   is refused. A value that has a type already, such as `int32(1)`, is no `T`.
5. `D(x)` is allowed for every numeric type `D`. `T(x)` does not exist. A `T`
   does not become a value of the union of its members.
6. `is<A>(x)` is answered in the instance and gives an `x` of type `T` no other
   type. If the type of `x` is a union that has a `T` in it, such as
   `T | null`, the test narrows it as for every other type parameter. In a
   `switch` the cases cover `T` if they take all members, and a `default` is
   then SWITCH02.
7. The definition is checked once. The value of a `T` is not known there, also
   if it was written as a number. An operation can fail if it can for one
   member, and handlers, FINISH02 and DROP03 follow from that. An instance uses
   its closed type: it can leave out ways and never adds one. A known index or
   a `comptime` that is wrong for its type is a finding of the instance, as
   with `N extends comptime<int32>`.
8. A declaration is selected once, for `T`. Overloads for the single members do
   not fit a `T`. Two functions that differ only in their bounds are the same
   declaration twice (BIND01).
9. The set of a method contains the set that the interface promises (IMPL02).
   Descriptions hold the set in a fixed order, and two forms of a module have
   the same set. A finding names the first member in that order for which
   something is wrong. The order is `int8`, `int16`, `int32`, `int64`, `uint8`,
   `uint16`, `uint32`, `uint64`, `float16`, `bfloat16`, `float32`, `float64`.

### Interfaces as bounds

In a **bound**, an interface supplies requirements at check time. No
runtime argument is added for the bound. Require all intersection members.
The template is valid only for operations justified by its bounds or universal
rules, even if all known callers happen to offer more. Where two bounds
refer to the same member, coalesce only the same compatible requirement;
a conflicting call needs a uniquely selected declaration. Store the actual
conforming member for each concrete class use. Implementations cannot turn read
access into exclusive access or introduce new caller obligations.

## Interface values

```ts
interface Shape { area(): int32; }
class UnitSquare implements Shape { area(): int32 { return 1; } }
class Tile implements Shape { area(): int32 { return 4; } }

function measure<T extends Shape>(s: T): int32 { return s.area(); }
function read(s: Shape): int32 { return s.area(); }

function pick(large: boolean): Shape {
    if (large) return new Tile();
    return new UnitSquare();
}
```

`measure(new Tile())` specializes to a direct call. In `read(pick(flag))`,
the very same checked `read` body returns 4 or 1. The selector is the
receiver's verified implementation of `Shape.area`, not a lookup for a
property called "area". A class with an identical method but no claim
cannot supply either parameter. Neither class inherits from Shape.

- Write the ordinary interface name in a type position, including a local,
  field, parameter, result, element or alias. It denotes a value whose
  concrete class is hidden. It is not a constructor or a value-level name.
  An unannotated `new Tile()` still has type Tile. Never infer a common
  interface by scanning unrelated classes.
- The interface application must fix its arguments, for example
  `Sink<int32>`. Enclosing parameters may supply them until specialization.
  Each requirement must have a single callable signature independent of
  the hidden class, apart from its receiver. Receiver modes and the
  **origin** `this` are allowed. A method with its own generic parameters
  denotes a family rather than one fixed slot. A method using concrete
  `this` as an input or result would expose the hidden type. For example,
  `same(other: this)` cannot take an arbitrary second Shape: the two
  hidden classes might differ. Either form keeps the interface usable
  as a bound only. Never silently remove such methods. Core capabilities
  remain bounds only.
- A matching explicit claim permits delivery to the requested interface,
  including from a parameter with that exact bound. Distinct claims that
  become the same application after substitution prove one destination.
  For example, `Pair<A, B>` implementing `Tag<A>` and `Tag<B>` supplies
  `Tag<int32>` when both arguments are `int32`. An existing interface
  value already supplies its own contract: `measure<Shape>(s)` forwards
  the same choice, not a second wrapper or a guessed class method.
  There is no conversion between different interfaces, variance through
  containers, or recovery of the hidden class by `is`. A union test sees
  the declared interface arm. For an individual supplier entering a
  union, an exact arm wins. Otherwise one uniquely matching interface
  arm may receive it: a Tile can enter `Shape | null` as Shape, but
  enters `Tile | Shape` as Tile. Two matching interfaces require a
  choice in source. This does not rewrite an existing union's arms.
- [Access and ownership](OWNERSHIP.md#receivers-and-actual-access) stay
  independent of dispatch. A read borrows, a mutable slot must have the
  exact storage type, and ownership transfer keeps the concrete cleanup.

## Type constructors

```ts
class Box<T> {
    item: T;
    constructor(item: owned<T>) {
        this.item = move(item);
    }
}

type Twice<F extends typefn<1>, T> = F<F<T>>;
type PairWithText<T> = Pair<string, T>;
type Answer = Twice<Box, int32>;
type Named = Twice<PairWithText, int32>;
```

`Answer` is `Box<Box<int32>>`. `Named` is
`Pair<string, Pair<string, int32>>`. `Pair` here takes two unconstrained
type arguments. Supplying it directly instead of `PairWithText` is invalid.

- `typefn<N>` is a bound with positive literal arity. Its domain is N
  ordinary type arguments, its result a type. The actual declaration must
  accept **every** type in that domain; a constructor restricted to numbers
  cannot satisfy an unrestricted unary bound. No implicit currying, higher
  kind arguments to a constructor parameter, value-level constructor token,
  or inference by reversing an arbitrary alias. Apply all N arguments.
- A named alias can explicitly bind some slots of a family. Keep the alias
  identity when it is the supplied constructor; substitute capture-free
  before expanding the fully applied result. Equality of results does not
  imply equality or injectivity of the argument constructors. An alias
  discarding an argument cannot be inverted to infer that argument.
- An abstract `F<T>` is not assumed copyable, storable in the heap,
  transferable or free of explicit completion obligations. A generic may
  pass it on by ownership. Operations requiring stronger properties need
  matching bounds or a sound structural derivation. Constructor use alone
  never calls user code.
- Guard transparent expansion against cycles. Indirect recursive structures
  via an identity or explicit handle have finite value layout. Recursive
  inline containment of positive extent has no finite layout. A zero-length
  fixed array stores no element; its element type must still be well formed.

### Bounds for the arguments of a type constructor

```ts
interface Ordered { rank(): int32; }
class Sorted<T extends Ordered> { }
interface Mapper<F extends typefn<[Ordered]>> { }

class Vector<T extends int32 | float64 | uint32> { }
interface Scale<F extends typefn<[int32 | float64]>> { }
```

`Sorted` fits `F` in `Mapper`. It does not fit `typefn<1>`. `Vector` fits `F` in
`Scale`, because its set contains the set of the entry. With
`T extends int32 | uint32` it would not (KIND02).

- `typefn<[Ordered, _]>` is a bound with one entry for each argument. An entry
  is an interface, a shape or a capability, several of these with `&`, or a
  union of [numeric types](#bounds-of-numeric-types). `_` is an entry without
  a bound. If no entry has one, the form is `typefn<N>`, and
  `typefn<[_]>` is KIND01, as are an empty list, `comptime` and `typefn` in
  an entry, and one that names a type parameter or `this`. An entry is about
  every argument, so it cannot depend on a type that is chosen elsewhere.
  An entry has no name, no `?` and no `...` (SYN03).
- In a body, `F<X>` needs an `X` that fulfils the entry (BOUND01). This is
  checked in the definition, also if nobody uses it. Nothing follows from an
  entry for `F<X>` itself.
- A class or an alias fits `typefn<[...]>` if it accepts every argument that
  the entries permit, proved from declared claims, fields and capabilities and
  never from the uses in a program (KIND02, with the bound that asks for
  more). So a parameter
  `F extends typefn<[Ordered]>` can be given on for
  `typefn<[Ordered & Copyable]>`, and not for `typefn<1>`. A method that
  implements another one accepts each `F` that the interface permits (IMPL02).

## Default types

```ts
class Box<T = int32> {
    item: T;
    constructor(item: owned<T>) {
        this.item = move(item);
    }
}

type Pair<A, B = A> = { first: A; second: B };
class Buffer<N extends comptime<uint32> = 64> { }
```

A type parameter of a class, an interface or an alias can have a default. A
function and a method have none, because a call finds their types.

- The parameters with a default are the last ones. A default can use the
  parameters before it, and nothing after it (KIND01). For a `comptime`
  parameter it is what can stand there as an argument: a written value, a
  constant, or a parameter before it with the same type. A parameter
  `F extends typefn<...>` has no default.
- A default fulfils the bound of its parameter for all arguments that the
  parameters before it permit, also if nobody uses it (BOUND01).
  `class Good<T extends Ordered, U extends Ordered = T>` is right, and
  `class Bad<T, U extends Ordered = T>` is not.
- Where type arguments are written, the last ones can be left out if they have
  a default. If all have one, `Box` is `Box<int32>`, also in `is<Box>(x)`,
  after `implements` and after `new`. The arguments of a constructor do not
  choose: `new Box("x")` is CALL03. `Box<>` and a hole are no forms. `_`
  never means a default, and beside a `_` all arguments are written (SIG03).
- `Box` and `Box<int32>` are one type. Where a type constructor is asked for,
  as in `Twice<Box, int32>`, `Box` is the constructor with all its parameters.
- A default that needs itself through arguments that are left out is an error
  (BIND03): `class Loop<T = Loop>`, and `class More<T, U = More<T[]>>`.
  `class Good<T = Good<int32>>` is right, because it leaves nothing out.
- The names in a default are those of its declaration, also for a user in
  another package. It belongs to the public description of the declaration.

## Overloads

Overloads are functions of a module, methods, static functions, constructors
or operators in a single declaration family. Bodies with distinct applicable signatures are separate
functions, not erased declarations plus a catch-all body. Two definitions
differing only by result, access mode, origin, effects or a type parameter's
name are not overloads. Use canonical parameter types and static arities to
distinguish signatures. Imports of the same declaration do not add candidates.

1. Resolve the name/receiver or operator slots first. Collect only accessible
   declarations in those families. Reject invalid family declarations even
   without calls. Check source arity, then explicit arguments and kinds.
2. Use the types proved at the actual use, including independent narrowing of
   stable places. Infer remaining parameters by exact structural
   matching of applications with known heads. A repeated binder must agree.
   A known static component can bind a static parameter. Bare literals remain
   pending until an input fixes their type; otherwise use their defaults for
   a free ordinary parameter. An array literal waits in the same way: its
   elements are typed, and the parameter says whether it is a fixed array, a
   list or a slice. For `T[]`, `T[N]` and `Slice<T>` the first element that is
   more than a bare number gives `T`, and otherwise the default of the numbers.
   For `T` alone it is the fixed array that it is without a place. An operand
   of a declared operator does not wait: it is a fixed array.
   No inference from the desired result alone,
   inversion of arbitrary static computations or guessing a type constructor.
   If no candidate fits, a second choice also reads
   [written claims](#types-from-claims).
3. Substitute, check constraints, then type pending expressions under each
   remaining candidate, including typed arrow expectations. An established
   value must match exactly, by union inclusion, or by delivery to a
   declared interface as above. Test delivery against a fixed destination,
   not as a way of guessing generic arguments. In the second choice
   only a [written claim](#types-from-claims) gives a type. No numeric conversions,
   coercions or optional parameters invented during applicability.
   An arrow missing annotations needs one callable expectation. In a
   union consider only callable arms of that arity consistent with every
   written component, including grants and result origins. If there is none,
   consider the arms with more inputs, because an arrow may leave out the
   last ones. Exactly one
   such arm supplies the missing information. Do not use the body to
   choose an arm; add annotations to disambiguate. If an arrow has no
   written result and the types of its inputs are known, its body gives a
   type for the result of the parameter, before the defaults of literals. A callable that fits
   via a union ranks by inclusion, not exact match. Distinct overloads
   still test their respective callable expectations independently.
4. Per argument prefer exact to inclusion or interface delivery. Both
   nonexact fits have equal rank. An arrow that leaves out inputs comes after
   both, and the fewer it leaves out the better. For a literal, prefer its
   fitting default over other fitting nondefault types; those tie. Compare
   elementwise, not by summing costs: a better candidate must be no worse
   everywhere and better somewhere. Apply the same test to literal injection
   within a union before considering inclusion. The elements of an array
   literal are compared like arguments of their own, and its form is one more:
   a fixed array is better than a list or a slice, because it is what the
   literal is without a place. Those two tie, so a call that only they
   distinguish is ambiguous. It can become accepted later. A preference that
   changed later would give existing programs another meaning. The arguments
   of an [input for the remaining arguments](lld/17-arrays.md#10-an-input-for-the-remaining-arguments)
   are compared one by one, and the form of its array does not count: the call
   has no literal. So `f(1, 2)` is ambiguous between `int32[2]` and
   `Slice<int32>` there.
   If none of the functions fits, those with an
   [input for the remaining arguments](lld/17-arrays.md#10-an-input-for-the-remaining-arguments)
   are asked in the same way. One surviving nondominated
   candidate is required. A generic does not lose merely for being generic.
5. Only then enforce the actual selection's move, access, loan, safety and
   contextual result requirements. Neither nonexact fit is a
   conversion of writable storage; check the [exact place](OWNERSHIP.md).
   Never choose another candidate to hide an illegal borrow, missing
   permission or invalid result. No trial moves a value, performs a call
   or emits speculative diagnostics.

```ts
function tag(value: int16): int32 { return 1; }
function tag(value: uint16): int32 { return 2; }

function run(): int32 {
    return tag(int16(10));
}
```

`tag(10)` ties. Adding an exact `int32` overload selects it. Swapping source
or import order cannot affect either result. An explicit conversion in the
argument is the selection signal, not a cast on the result.

### Types from claims

```ts
interface Source<T> { next(): T; }
class Ones implements Source<int32> { next(): int32 { return 1; } }

function first<T>(source: Source<T>): T { return source.next(); }
function all<T, S extends Source<T>>(source: S): T { return source.next(); }
```

`first(new Ones())` finds `T = int32`, because `Ones` says that it implements
`Source<int32>`. `all(new Ones())` finds `S = Ones`, and then `T` from the bound
of `S`.

1. A call is first chosen without claims, as the steps above say, with all
   findings after the choice. Only if no candidate fits, it is chosen a second
   time with claims. So a claim never changes the meaning of a call that fits
   without it, and never decides a tie. This is done for the functions without
   an input for the remaining arguments, and after that for those with one. A
   function that fits only because a call in the body of an arrow needs a
   claim is one that needs a claim itself. If nothing fits, the finding is that
   of the choice with claims, where more of the types are known.
2. If a parameter is an application of an interface with open arguments, or a
   union with one as a member, and the argument is a class, the claims of the class for this interface are
   read, after substitution. Equal ones count once. If exactly one agrees with
   what is known, it gives the open arguments. If several do, they wait for the
   other arguments. An interface value gives its own application, and a type
   parameter the applications in its bounds.
3. A bound of a type parameter that is found is read in the same way. This
   gives a static argument that stands there itself, as `N` in `Size<N>`, and
   never one that is computed.
4. A type constructor is found only as it is written in a claim:
   `implements Functor<Box>` gives `F = Box`. It is never found by comparing
   `F<X>` with a class, because `Box<Box<int32>>` can come from `Box` and from
   an alias.
5. What is still open is CALL06. If several claims are possible, it shows them.

### Several constructors

```ts
class Moment {
    readonly milliseconds: int64;
    constructor() { this.milliseconds = now(); }
    constructor(milliseconds: int64) { this.milliseconds = milliseconds; }
    constructor(year: int32, month: int32, day: int32) {
        this.milliseconds = daysBefore(year, month, day) * 86_400_000;
    }
}
```

A class can have several constructors. They are one family, and `new` chooses
from it as a call chooses from the functions with one name.

- The type comes first: the written type arguments and the
  [defaults](#default-types) fix the class, and no argument of `new` changes
  it. A constructor has no type parameters of its own. So nothing has to be
  found, and a claim is never needed for the choice itself. An
  [input for the remaining arguments](lld/17-arrays.md#10-an-input-for-the-remaining-arguments)
  counts as in a function.
- Two constructors with the same inputs are BIND01, by the same comparison as
  for functions.
- Each one is `private` or public by itself. A private one takes part in the
  choice only inside of the class. If a user has no constructor that they can
  see, `new` is FIELD02.
- Each one fills all fields by the ordinary rules (FIELD01, FIELD03, FIELD06),
  and has its own errors and its own [loans](OWNERSHIP.md#views-and-generic-storage).
  None calls another one. Work that they share goes into a function.
- A class with constructors has no empty constructor besides them.

### Several methods with one name

```ts
class Lines {
    private items: string[];
    constructor() { this.items = []; }
    add(this: mut<Lines>, text: string): void { this.items.add(text); }
    add(this: mut<Lines>, number: int32): void { this.items.add(`${number}`); }
}
```

The methods of a class with one name are one family, and so are its static
functions with one name. A call chooses as it does from functions of a module,
also with type parameters, written claims and an input for the remaining
arguments.

- A method and a static function never stand in one family. The one is called
  on a value and the other on the class, so they can share a name.
- `this` has the same type in all of them, so it takes no part in the choice.
  Two methods that differ only in how they take `this` are BIND01. Whether the
  value may be changed or moved is checked for the one that is chosen.
- Each one is `private` or public by itself, as a constructor is.
- An interface has one method for each name. If a class has several, the one
  with the inputs of the requirement, after its types are put in, implements
  it. Two that fit would have the same inputs, which is BIND01. If none fits,
  that is IMPL02. A value of the interface shows only this one.
- A field shares its name with no method, and a method with `@drop` or
  `@finish` shares its name with no other one (BIND01).

### When a selection is final

One call occurrence in one checked context has one selection, including
on later loop iterations. It may not rely, even indirectly, on assuming
its own selection to establish a refinement. Reject such a dependency at
the call with the relevant operations and back edge. Do not guess a fixed
point, choose a broader overload to break the tie or dispatch at runtime.
An independent guard inside the loop can establish a new fact. Ordinary
recursion, stable flow and calls whose choice is independent of the
disputed fact are not selection cycles.

In a generic definition, bind ordinary calls and operators once under the
declared bounds. An operator on a value of a [bounded numeric
type](#bounds-of-numeric-types) is chosen once as well: the operation is the
same in every instance, and its numeric type comes with the instance.
Specialization substitutes the selected declaration's
arguments, not a fresh candidate set. Fill a selected requirement with its
verified implementation or the identical slot on an interface input.
Discharge explicit static and storage obligations. Do not reopen ordinary
overloads, even if substitution reveals
a more specific input, a newly matching overload or an unreachable branch.

```ts
function describe<T>(value: T): string { return "generic"; }
function describe(value: int32): string { return "integer"; }
function display<T>(value: T): string { return describe(value); }
```

`display<int32>(42)` returns `"generic"`. A direct `describe(int32(42))`
ties under the ordinary ranking rules. In contrast, `item.draw()` under a
`Drawable` bound keeps that requirement and uses its concrete implementation.

## Operator declaration

Only binary `+ - * / %` have slots. A declaration is a public static method
keyed by the corresponding canonical `operators` member. It takes two
ordinary read parameters in source order. At least one parameter's outer
nominal declaration is its enclosing class. No orphan declarations, runtime
property lookup, reversal, implicit in-place receiver or synthesized companion.
Search both participating declarations, deduplicate by declaration identity
and resolve one family by the same overload rules. Built-in scalar operations
are closed. A compound update must be able to put the actual result back.

```ts
class Matrix<R extends comptime<uint32>, C extends comptime<uint32>> {
    cells: float32[R][C];

    constructor(cells: owned<float32[R][C]>) {
        this.cells = move(cells);
    }

    static [operators.multiply]<
        M extends comptime<uint32>,
        K extends comptime<uint32>,
        N extends comptime<uint32>
    >(left: Matrix<M, K>, right: Matrix<K, N>): Matrix<M, N> {
        return product<M, K, N>(left, right);
    }
}
```

`product` is a normal declared function with that input/output relation;
there is no matrix opcode. The static method binds its **own** parameters,
not instance type variables. For `Matrix<2,3> * Matrix<3,4>`, left binds
M=2 and K=3, right checks K=3 and binds N=4. The result is `Matrix<2,4>`.
For right `Matrix<4,5>` there is a conflict on K, not a runtime bounds error.
Two operand types independently defining equally good slots cause ambiguity.

## Constant expressions

Use **one** definition of optional scalar knowledge for shift counts,
index validity and distinct fixed elements. After type and
operation selection the closed set is:

- Scalar literals, static parameters, module constants and explicit
  `comptime` results in the required domain.
- An immutable local scalar owner initialized entirely by such expressions.
  Follow its initializer transitively. A read-only loan is not such an owner.
- Grouping and built-in scalar operations on constant operands, including
  conversions, checked arithmetic and conditionals. Require constant
  constituents throughout; evaluate only the taken path.

Use the original types, overflow policy and order. A typed constant is
not a fresh literal for ranking. A symbolic value depending on a static
parameter is not a particular integer until established. Do not assume
different parameters denote different indices. An ordinary argument,
mutable local, field load, ordinary function call or overloaded operator
does not qualify, even if pure or folded by an optimizer.

This is a rule for **knowledge**, not a request to execute every expression.
A definite bad index or shift count is a source error. If an ordinary
expression would fault before producing a value, it supplies no constant
result; preserve its runtime fault and control flow. Required evaluation
instead reports a reached fault. Resource refusal is never permission to
classify a required fact as dynamic.

For length four, `values[2 + 2]` and `values[i]` after
`const i: uint32 = 4;` are invalid. `values[readIndex()]` checks at runtime,
even if the function always returns four. These checks alone never require an ordinary call to run while compiling.
A value already requested by a type, a module initializer or `comptime`
is available to them.

## Static values and shapes

```ts
function readSamples<N extends comptime<uint32>>(
    microphone: mut<Microphone>
): float32[N] {
    let samples = new float32[N]();
    for (let index: uint32 = 0; index < N; index += 1) {
        samples[index] = microphone.read();
    }
    return move(samples);
}
```

- A static value parameter occupies a generic slot. Its domain is a
  fixed-width integer or boolean. An extent asks for `uint32`. Evaluate in
  the expression's own type. A known integer of any integer type fits if its
  exact value is in range. Check before conversion. A boolean fits only a
  boolean. This rule changes neither the type of a read nor ordinary conversions.
- Both places require evaluation. In `new T[two(N) + 1]()` the brackets
  contain an expression. In a type or between angle brackets, use a
  literal, name or qualified name. For example, `const size = two(N);`
  supplies `T[size]` and `read<size>()`. Calls, choices and fields of
  constants follow [mandatory evaluation](#mandatory-evaluation). All reads
  of such a constant share its answer. There is no call left at run time.
- A calculation that depends on open parameters denotes its own opaque
  term. Two uses of the same constant in the same domain agree. Separate
  calculations stay distinct, even with identical text. A parameter used
  directly keeps its identity. Inference never solves for an input of a
  calculation. A local term can be used in a loop or a nested arrow. It
  cannot enter a field, a signature or an inferred result that escapes its
  declaring body. Report that use and the local declaration.
- With closed inputs evaluate each requested calculation once per
  application, in dependency order. Intern the exact result in the required
  domain before forming dependent instances and layouts. Equal closed
  arguments share the same callee. A fault identifies the application that
  requested the calculation. The usual growth and work limits apply.
- Inside a body the static name denotes the immutable typed constant. A call
  `readSamples<4>(mic)` fixes the layout; it does **not** perform four reads
  while compiling. A second call performs four new reads. The compiler does
  not specialize on an ordinary runtime argument merely because it sees 4.
- Dimensions agree on the same bound parameter, the same opaque term or
  equal typed values after substitution. Distinct free variables are not equal
  because a caller happens to pass the same number. Factor a common parameter
  into the signature. No dependent pattern matching, proof terms, implicit
  equation solver or arbitrary runtime integer in a type.
- `T[N]` has exactly N directly stored elements. `T[R][C]` is an array of R
  arrays of C elements, so the first index is the first extent. Empty is legal,
  owns no T, has no valid index and requires no dummy T. `new T[N]()` is
  defined for zero extent and for elements with a specified implicit zero
  (numeric, boolean false, a type admitting absence, or an array of these).
  For other elements write a literal: `[a, b]` has exactly N elements,
  evaluated in order. Its element type is the one that its place expects.
  Without one it is the type of the elements, which must be the same, and
  number literals are `int32`. `[]` needs an expected type. Never invent
  an empty handle. Finish or unwind each element like an owned field.
  Distinguish valid dimensions from target storage and address-size limits.
- An ordinary index has type `uint32`. A statically known out-of-range
  index is invalid; a dynamic index checks against length before access and
  faults if outside. For a formal N a constant-index validity requirement
  depending on N is attached to that checked use and checked at specialization.
  Direct indexing, bound validity and disjointness are three separate facts.
- `Index<N>` is a bounded unsigned index into [0,N). The trusted library
  constructor `Index.from<N>(i)` takes `uint32` and returns `Index<N> | null`;
  no unchecked constructor or unchecked conversion. `Index<0>` has no values.
  An index known to be `Index<N>` needs no new check at a matching extent.
  No implicit relation between different extents, no assertion of disjointness.

```ts
function read(values: float32[4], index: uint32): float32 | null {
    const bounded = Index.from<4>(index);
    if (bounded === null) return null;
    return values[bounded];
}
```

## Mandatory evaluation

```ts
function square(value: uint32): uint32 { return value * value; }
const extent: uint32 = comptime(square(8));
type Tile = float32[extent];
```

`comptime(expr)` requests a value now. Module constants, fixed extents and
static value arguments already ask for one. Follow the immutable inputs of
a request to their initializers. A run-time input cannot supply an answer.
A call elsewhere in a function remains an ordinary call, even with constant
arguments. Static requests on open
parameters are recorded, then evaluated for each closed instance before
publication to a concrete target. Faced with a static value and runtime
data, an ordinary expression remains runtime; only the input is fixed.

A constant of a generic class can read the static parameters of that class.
For example, `static readonly size: uint32 = N * 2;` gives `Ring<4>` the
size 8. Where the class application is known, use `Ring.size` in an array type,
a static argument or a value expression. A static function has no current application. A read of another constant that depends on those
parameters has the same dependency. A constant independent of the arguments
has one value for the class. See [class constants](lld/13-modules.md#constants-of-a-class).

A request always runs, also in a place that is never reached. A test around it
does not decide whether it runs, so `if (false) { comptime(p(0)); }` has the
finding of `p(0)`. A constant local gives the value of its initializer. If a
test before the request leaves only some members of its union, the value has to
be one of them:

```ts
const x: uint32 | null = 3;
if (x !== null) use(comptime(p(x)));      // p gets 3
const y: uint32 | null = null;
if (y !== null) use(comptime(p(y)));      // CONST03 at y: the tested value is null here
use(comptime(y === null ? 1 : p(y)));     // 1: this test belongs to the request
```

The evaluator runs selected, checked operations with the same types, order,
short circuiting, arithmetic, failure, move and cleanup semantics as ordinary
code. Permit local variables, mutation of evaluation-owned state, fresh local
allocation, loops, recursion and eligible calls. No environmental reads,
clock, randomness, network, file access, threads, synchronization, foreign
or unsafe code, suspension, runtime identity import, observable cleanup or
compiler reflection. A reachable prohibited effect fails; no executing
arbitrary implementation-language functions. Ordinary nonexecuted branches
must still type-check. No compile-time branch that removes ill-typed syntax.

Only finite, fully initialized, immutable-by-value data may cross back:
scalars, strings, absence, fixed arrays, lists, records, regular expressions,
closed alternatives and recursively materializable value classes without
loans, observable cleanup or required completion. No map, pointer, identity,
callback, lock or guard escapes (`CONST03`). Module
constants are read-only; taking ownership requires the ordinary copy rules.
A checked constant may be shared physically only where unobservable.

A cyclic value dependency, actual fault, unmaterializable result or exhausted
budget is a diagnostic at the request with the dependency chain. Never
silently emit runtime code. The low-level design has the [order of evaluation and its limits](lld/07-evaluation.md).
