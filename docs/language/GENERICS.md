# Generic contracts, selection and compile-time work

A generic argument is a type, a constructor awaiting arguments, a static
value or a condition on one subject. For example `Box<int32>`, `Box`, `4`
and `Clone` have these four roles. An ordinary input remains a run-time
value even when the caller writes a literal.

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

An interface with a named requirement needs an explicit `implements` claim.
Substitute the concrete self, generic arguments and original parameter
identities. Each requirement needs one public supplier with matching access,
types, arity, result, origin relations and compatible exit guarantees.
Parameter names may differ if the origin relations still match. A class with
`draw` but no `implements Drawable` fails `T extends Drawable` (BOUND01).
The exception for [interfaces of slots](#interfaces-of-slots) uses the
language's existing operator resolution. An interface cannot claim a
compiler-derived transfer or sharing capability.

A bound by shape, `T extends { name: string }`, asks for public fields with
exactly these types. A record, a class, a union whose members all have them,
and a parameter with such a bound fit. The body can read, copy and lend these
fields, and cannot change or move them. `has<{ age: int32 }>(x)` asks the same
in a body, and each instance has its own answer.

### Where checks

```ts
import { comptime, where } from "lang:comptime";

function isPowerOfTwo(n: uint32): boolean {
    return n !== 0 && (n & (n - 1)) === 0;
}

function fft<N extends comptime<uint32> & where<isPowerOfTwo, N>>(data: float32[N]): float32[N] {
    // The transform can use N as an ordinary static dimension.
    return data.clone();
}
```

For a check on the value being constructed, see
[named scalar types](VALUES.md#named-scalar-types). Only that form has
a value without a name and uses `_` for it.

A `where` on a generic parameter requires a call to return `true` for
each concrete application. The arguments after the function name are
the complete argument list. There is no implied first argument. In
`where<canMove, State, To>` both the enclosing State and the method's To
are explicit. An ordinary value parameter cannot supply either.

A check may stand alone after `extends` or be joined to other requirements
by `&`. This applies to the parameters of functions, methods, classes,
interfaces and type aliases, including interface methods. A parameter
constrained only by `where` is a type parameter. A static parameter still
declares its domain with `comptime`. The ordinary rules for names, scope,
default arguments and kinds apply. A check can name its own parameter.

Resolve the function and check the call at the declaration, even if
there are no applications. Use ordinary call selection and conversions.
Each formal needs an explicit input in order. The formals must be read
parameters and the result must be `boolean`. Use the ordinary syntax for
[static arguments](#static-arguments-in-types) and types.

- A static argument supplies its typed value. For example,
  `where<canMove, State, To>` on `Order<"draft">.go<"sent">` asks for
  `canMove("draft", "sent")`.
- A type supplies exactly the description of its closed type from
  [`ast<T>()`](../handbook/compile-time/ast.md), as a `TypeAst` input.
  The [description vocabulary](LANGUAGE.md#names-of-the-language) must
  be visible where the check is declared. A caller needs no such import.
  In `save<T extends where<isFlat, T>>(row: T)`, `isFlat` can inspect
  T without constructing a T. The body of save still needs an ordinary
  `Clone` bound to call `row.clone()`. A type description never becomes
  a value in the running program.

A check is a required computation. It supplies no [evidence](#conditions).
It cannot occur in a choice of bounds, as a `condition` argument, in
`has` or as the test of a conditional alias. Never infer an argument
from a check, use one to establish another or use its outcome to choose
a declaration. Two overloads cannot differ only in their checks.
An implementing or overriding method must have the same checks in the
same order as the requirement after substitution and renaming its
parameters by position. Compare the selected function and the normalized
arguments, including their types. Equal results alone do not suffice.

#### When a check runs

After ordinary selection, substitute all arguments of the application,
including inferred and defaulted arguments. Preserve the checks of a
selected alias even when its result mentions none of its parameters.
Forward an open check with its application. A partially applied constructor
waits for its remaining arguments. Do not ask for an answer on arbitrary
inputs in the generic definition.

At a concrete use run the checks in parameter order and within each
parameter in written order. Complete their dependencies first. The
[mandatory evaluation rules](#mandatory-evaluation) apply even to a use
in unreachable code. A discarded overload trial creates no use.
The first failed check rejects that application. It cannot choose a
different overload or the other arm of a conditional alias.

During one compilation share the answer to a required calculation
for the same selected closed function and ordered, typed inputs.
A type input is identified by the closed type it describes. Keep each
requesting location separate. Ordinary calls, including dynamic
conversions reached inside a computation, still run on each execution.
Re-entering an unfinished calculation through a required dependency
is a cycle. An ordinary recursive call made by the function follows
the usual evaluation rules.

For every false result, including a [named conversion](VALUES.md#construction-and-extraction),
use the declaration name, the supplied arguments in parentheses separated
by a comma and a space, and ` returned false`. Display scalar values in
their checked domains, quote and escape text and characters, and name
the described type for a type argument. Use the same spelling during
compilation and execution. A thrown error keeps its own message.

Report a compile-time failure at the use with the declaration and the
chain of applications that led to it. For example, if `relay<6>` calls
`fft<6>`, report
`isPowerOfTwo(6) returned false` at the use of `relay<6>` and show both
applications. If `canMove` throws, preserve its message, for example
`An order cannot go from draft to sent`. For a cycle show the repeated
request, for example `CONST02` with `ok<4> → fits(4) → ok<4>`.

### Conditions

`X extends Q` asks whether X meets Q. Use the same question in a parameter
list, the test of a conditional alias and a constructor promise. Resolve the
roles of names at the declaration, including the residual kind of an alias.
Expand transparent aliases with their original binders. Preserve these roles
during substitution.

| Condition | Evidence required |
| --- | --- |
| Interface, capability, record | A claim, the capability's derivation or all the public fields |
| Ordinary type expression, including a parameter of kind type | Equality of normalized types |
| [`base<U>`](#bounds-on-a-base) | The underlying scalar is one of the members of U |
| Parameter of kind `condition` | Evidence for that particular predicate and subject |
| `A & B` | Both proofs, with compatible bindings and suppliers |
| `A` or `B` written with a vertical bar | At least one proof. A body may use only the guarantees common to all remaining choices. |

Parentheses group conditions. A condition applies to its whole subject.
A choice between two classes admits either class. It does not admit a stored
union of those classes. A stored union can itself satisfy a shape common to
every arm. In a type position, including inside `Box<A | B>`, the bar still
forms a stored union. Classify a bare alias at its use according to the
requested kind. `type Num = Add & Copy` carries a condition, and
`type Row<T> = Vec<T>` in `V extends Row<T> & Add` supplies equality and
an operation. An alias producing only a condition cannot be a field (KIND01).

```ts
class Circle {}
class Square {}
class Vec<T> {}
type Either<T extends Circle | Square> = T;
type Same<X, V extends X> = V;
type Only<T extends int32> = T;
type Needs<E> = Source<E> & Copy;
type Holds<T, P extends condition> = T extends P ? boolean : never;
type Check<C extends typefn<1, condition>, E, X extends C<E>> = X;
function total<T, V extends Vec<T> & Add>(a: V, b: V): V { return a + b; }
```

`Either<Circle>` succeeds. `Either<Circle | Square>` fails BOUND01.
`Only` accepts `int32` and fills it when omitted. `Only<int16>` fails
BOUND01. `Same<Drawable>` supplies the interface **value type** Drawable.
Even a class implementing Drawable is a different V (BOUND01). A written
`V extends Drawable` asks for the claim. `total<int32>` supplies
`Vec<int32>` and requires its addition. The empty Vec above lacks it
(BOUND01). Supplying the matching public operator makes the call legal.
The fact assumed inside total grants no rights to another function on Vec.

`Holds<int32, Copy>` is `boolean`. A predicate such as `Needs<int32>`
has one subject. A declaration that still needs E can supply C in Check.
An alias returning `boolean` has result kind type and fails that use
(KIND02). Knowing only `T extends P` permits forwarding the proof for P.
Calling `x.draw()` on that basis alone fails FIELD04.

Keep an equality-constrained input in its written position. After written
arguments and direct evidence, fill absent positions determined by equality.
Follow forward references until no further argument is determined. Check
every supplied argument and every equation again after substitution. An
unresolved cycle cannot supply an argument (SIG03 in a type application,
CALL06 in a call). A disjunction can supply a missing argument only when
all possible answers agree. There is no choice of the first successful arm.

### Determined outputs

```ts
interface Source<out T> { next(): T; }
interface Find<K, out V> { name(): string; }
type ItemOf<S> = S extends Source<infer T> ? T : never;
type Found<S, K> = S extends Find<K, infer V> ? V : never;
class Bad<A, B> implements Find<A, int32>, Find<B, string> {
    name(): string { return "bad"; }
}
```

`out` on an interface parameter says that the subject, interface and
all other **non-output** arguments determine one tuple of outputs. It
does not change variance or access. An output may occur in a method
input. For a class implementing `Source<int32>`, ItemOf gives `int32`.
Bad fails IMPL02 at the second claim because A and B can become equal.
Compare substituted claims, including inherited obligations, built-ins and
re-exports. Require equal outputs wherever keys can coincide. A proof
that depends on unequal free variables is insufficient. Identical claims
count once but still need a unique supplier. Using `out` on a class
parameter fails KIND01. Without a dependency, a projection through a claim
needs another determining occurrence (KIND01 at an ambiguous pattern).
An omitted default is the stated default. Write `infer` to project.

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
writes `T extends Plain & Clone` or `T extends Plain & Copy`.

### Bounds on a base

```ts
import { base } from "lang:comptime";

type Small = base<uint8 | uint16>;

function asNumber<K extends Small>(k: K): uint32 {
    return uint32(base(k));
}
```

The condition `base<U>` accepts a scalar in U or a
[named scalar](VALUES.md#named-scalar-types) with that underlying scalar.
U names one base or a choice of bases, including through aliases. Use
numbers, `char`, `boolean` and `string`. A value of a stored union is
not a single scalar. The condition itself cannot occupy a value position.

`K extends Small` keeps K intact. It permits storage, copying, passing on
and equality of two values of the same K. It promises neither `Plain`
nor a default. A literal cannot introduce K. Arithmetic and overload
selection over the members of U are unavailable on K itself. Ordinary
`K extends uint8 | uint16` retains its [numeric rules](#bounds-of-numeric-types)
and excludes any named type over these numbers.

`base(k)` explicitly reads the exact underlying scalar. For a scalar
itself the result is that scalar. For a named value this is the same
read as spelling its exact base. For an open K use the same base choice
at every occurrence of that K. An independent parameter with the same
bound can choose differently. An operation on the read must work for
each possible choice. Its result can follow those choices without
acquiring the identity K. In particular the body above works
for Month, but `function make<K extends Small>(): K { return 0; }` fails.
The read neither changes the representation nor exposes a mutable loan.

A [where check](#where-checks) beside this condition on K receives
the description of K itself. Checking a generic collection likewise
retains each original type argument.

```ts
import { Key, Map } from "common:collections";
import { RefinedType, TypeAst } from "common:ast";
import { where } from "lang:comptime";

function named(t: TypeAst): boolean { return is<RefinedType>(t); }
function count<K extends Key & where<named, K>, V>(table: Map<K, V>): uint32 {
    return table.len();
}
```

The map in the [price example](VALUES.md#keys-of-named-types) satisfies
both requirements. A map with `uint8` keys satisfies Key and fails the
check with `named(uint8) returned false`.

### Bounds of numeric types

```ts
function sum<T extends int32 | float64>(values: Slice<T>): T {
    let total: T = 0;
    for (const value of values) total += value;
    return total;
}
```

When all remaining alternatives are numeric types, `boolean` or `string`,
apply the following consequences of the ordinary condition rules. For
`T extends (int32 | float64) & Add` both choices remain. For
`T extends (int32 | boolean) & Add` only `int32` remains. An empty
intersection is KIND01. An undecided filter waits for its inputs.
A stored union stays a different type. The bound adds no run-time tag.
Use the [numeric checks](../../compilers/shared/design/lld/signatures/inputs/numeric-bounds.ts)
only to check operations and literals over these alternatives.

1. `T` is exactly one member, the same one everywhere in an application.
   Another type is BOUND01, also a union of members, `never`, or a type
   parameter whose set is not contained in this one. Choices alone do not determine an omitted argument. For example, `sum([1, 2])` is `sum<int32>`, whatever the bound says.
2. A `T` can be copied without a release, sent and shared, and it holds no
   loan. So it meets the bounds that ask for this, and a result `T` needs no
   origin. A class or a type alias whose parameter has such a bound does not
   fit `typefn<1>` (KIND02), but it can fit an
   [entry with a set](#bounds-for-the-arguments-of-a-type-constructor).
3. Arithmetic, bit operations, comparison and `===` are allowed on two values
   of the same `T` if every member has the operator. The result is `T`, for
   comparisons `boolean`. Two different parameters, or a `T` and a closed
   type, do not fit. The count of a shift is a `uint32`, and a count that is
   known must be valid for every member. Each member keeps its own rules for overflow,
   rounding, zero and NaN. For an integer set the exponent of a power
   is a `uint32`. Check [constant overflow](VALUES.md#integer-overflow)
   for each selected member that retains the operation.
4. A written number where a `T` is expected, or beside a `T`, is a `T` if it
   fits every member. So `0` is right for `int32 | float64`, and `0.5` and
   `1.0` are not. The count of a shift is not beside a `T` in this sense: it
   is a `uint32`. With `T extends int8 | int16`, `x << 1` is right and `x << 8`
   is refused. A value that has a type already, such as `int32(1)`, is no `T`.
5. For a wholly numeric set `D(x)` is allowed for every numeric type `D`. `T(x)` does not exist. A `T`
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
8. If a declaration accepts the open type, it is selected once, for `T`.
   Use ordinary ranking and report a tie there. Only when none accepts
   the open type, check every possible choice of the bounded
   parameters. Each choice must have one winner. An instance uses the winner
   already proved for its choice. For example, overloads taking and returning
   `string` and taking and returning `boolean` can give a result of type `T`
   for `T extends string | boolean`. Two functions that differ only in their
   bounds are the same declaration twice (BIND01).
9. The set of a method contains the set that the interface promises (IMPL02).
   Descriptions hold the set in a fixed order, and two forms of a module have
   the same set. A finding names the first member in that order for which
   something is wrong. The order is `int8`, `int16`, `int32`, `int64`, `int128`, `uint8`,
   `uint16`, `uint32`, `uint64`, `uint128`, `float16`, `bfloat16`, `float32`, `float64`,
   `boolean`, `string`.

### Operator bounds

An operator bound says which two values an operation takes, in order,
and which type it gives back. Import the bounds from `lang:capabilities`.
The [operator declarations](#operator-declaration) use `operators` from
`lang:arithmetic`.

| Bound on `L` | Expression | Required result | Public static method |
| --- | --- | --- | --- |
| `Add<R, Out>` | `left + right` | `Out` | `[operators.add]` |
| `Subtract<R, Out>` | `left - right` | `Out` | `[operators.subtract]` |
| `Multiply<R, Out>` | `left * right` | `Out` | `[operators.multiply]` |
| `Divide<R, Out>` | `left / right` | `Out` | `[operators.divide]` |
| `Remainder<R, Out>` | `left % right` | `Out` | `[operators.remainder]` |

In each row `left` has type `L` and `right` has type `R`. The short form
uses `L` for both arguments. Thus `T extends Add` means
`T extends Add<T, T>`. These are library interfaces with defaults.

```ts
interface Add<R = this, out Out = this> {
    [operators.add](left: this, right: R): Out;
}
```

`Multiply<int32>` on Price means `Multiply<int32, Price>`. The first
method in Price below satisfies it. `Multiply<int32, string>` on the
same class fails BOUND01. A third argument fails SIG03. In an interface
default `this` means the subject. It is available when checking a claim,
including one obtained from an operation. The binary slot fixes the result
contract even when an ordinary type parameter could otherwise carry a loan.

For all five bounds the result type must be unable to carry a loan.
Check this when proving a claim or supplying a type argument, even if
the selected method happens to return a value without any loans.
When the result is a type parameter, this fact is available throughout
the signature and body. Ordinary origin checking therefore needs no
origin for `Out` in `product` or for `T` in `sum`. Resolve aliases and
the short form before applying the rule.

The constraint applies only to the result. For example, two borrowed
views may add to an independent matrix. A view that can hold a loan
cannot itself be the result of the bound. A bound returning a container
constrains the whole result and says nothing about an unused parameter
of the container.

```ts
function sum<T extends Add & Copy>(items: Slice<T>, zero: T): T {
    let total = zero;
    for (const item of items) { total = total + item; }
    return total;
}
```

Each number type meets all five bounds on itself. For example, `int32`
meets `Add<int32, int32>`. It does not meet `Add<int16, int32>`.
An untyped literal still follows the ordinary rules for its context.
Joining two strings gives a string, so `string` meets `Add` only.
Neither `boolean` nor `char` has a built-in arithmetic operation.
A [finite scalar bound](#bounds-of-numeric-types) proves an operation
when every admitted type supports it with the required result.
An operator bound alone gives no right to copy, convert, compare, use
a numeric literal as `T` or assume a zero. The caller above supplies zero.

```ts
class Price implements Copy, Multiply<int32, Price>, Multiply<Price, int32> {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }

    static [operators.multiply](p: Price, n: int32): Price {
        return new Price(p.cents * n);
    }
    static [operators.multiply](n: int32, p: Price): Price {
        return p * n;
    }
    static [operators.multiply](p: Price, q: Price): int32 {
        return p.cents * q.cents;
    }
}

function product<L extends Multiply<R, Out>, R, Out>(a: L, b: R): Out {
    return a * b;
}
```

`product(new Price(3), 4)` and `product(4, new Price(3))` each give a
`Price`. Removing the second method makes the second call invalid.
`product(new Price(3), new Price(4))` gives an `int32`.
The [claim inference rules](OVERLOADS.md#types-from-claims) find
`Out` from the two inputs.

The public static operator itself proves the operation, including when
its class is on the right. A class can write `implements` to require and
advertise an operation with the class on the left. Check the claim for
every application allowed by the class parameters, even if unused. It adds
no candidate. A named method such as `multiply` gives no evidence.
Aliases and repeated imports do not add evidence either.

Check the exact two read inputs and the declared result. A method whose
result borrows an operand cannot satisfy the bound.
Preserve the ordinary checks on carried loans, failure and cleanup.
The same operation on the same ordered pair cannot promise two different
results. Different right operands are allowed. A compound assignment
also requires that the result can be stored back into the left place.
For example, `p *= n` works for a writable `Price` and an `int32`,
whereas `p *= p` fails because the result would be an `int32`.

### Interfaces as bounds

In a **bound**, an interface supplies requirements at check time. No
runtime argument is added for the bound. Require all intersection members.
A requirement that is written or reached more than once counts once.
The template is valid only for operations justified by its bounds or universal
rules, even if all known callers happen to offer more. Where two bounds
refer to the same member, coalesce only the same compatible requirement;
a conflicting call needs a uniquely selected declaration. Store the actual
conforming member for each concrete class use. Implementations cannot turn read
access into exclusive access or introduce new caller obligations.

### Interfaces of slots

```ts
interface Readable<T> { [operators.index](i: uint32): borrow<T, this>; }
interface Named<T> {
    name(): string;
    [operators.index](i: uint32): borrow<T, this>;
}
interface Pointer<T> {
    [operators.deref](): borrow<T, this>;
    [operators.derefMut](this: mut<this>): mut<T, this>;
}
```

A nonempty interface consisting entirely of canonical operator slots is
satisfied by the corresponding public operations. A class with the matching
index method fits `Readable<int32>` without a claim. Adding a coincidental
`name` does not supply `Named<int32>` (BOUND01). An empty interface
still requires a claim. Check `indexMut` with `index` and `derefMut` with
`deref` using the [access rules](#access-operators). Requiring a mutable
slot with a different element or origin fails OP03. An implementation
omitting a required slot fails IMPL01. A canonical key determines its receiver.
Keep the existing rules for iteration, clone, access and arithmetic, including
an operator found on the right. A slot alone cannot grant Copy or Clone.

### Static requirements

```ts
interface Zero { zero(this: void): this; }
class Money implements Zero { static zero(): Money { return new Money(); } }
function make<T extends Zero>(): T { return T.zero(); }
interface Monad<F extends typefn<1>, T> { pure<U>(this: void, x: U): F<U>; }
function lift<F extends typefn<[T: _], Monad<F, T>>>(x: int32): F<int32> {
    return F.pure(x);
}
```

`this: void` as the first parameter of a named interface requirement
omits the receiver. `this` in its result still names the implementing
type. `make<Money>()` calls the public static method. An instance method
in its place fails IMPL02. The marker on a class method fails SIG07.
A local value hiding T uses ordinary value lookup.

A call on F requires one supplier whose declaration, specialization,
signature and obligations are independent of all missing entries. Record
that requirement on lift and forward it to each supplier. A family with one
public generic static `pure<U>` meeting the promise for every T works.
Consider `interface Tag { tag(this: void): int32; }` and
`type TaggedId<X extends Tag> = X`. This alias meets
`typefn<[X: Tag], Tag>`, but cannot supply `F.tag()` (BOUND01).
Two possible X can use different methods. Name a particular applied type
to call its method. Merely using `F<X>` does not require one supplier.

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

- A static requirement has no dynamic receiver. An interface requiring
  one, or an access pair without a representable dispatch contract, stays
  usable as a bound. A value parameter of type `Zero` is SIG05.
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

- `typefn<N>` takes a positive literal number of type arguments and produces
  a type. Apply every position. The supplier must accept every promised
  input. An unrestricted unary constructor fits `typefn<[Copy]>`. A
  constructor requiring Copy fails `typefn<1>` (KIND02).
- A bare constructor offers its whole signature, including defaulted slots.
  Use `Pair<_, string>` for one open slot. Each hole abstracts one argument
  of the nearest application, left to right. A slot can expect a constructor
  or a static. Check fixed inputs immediately and dependent obligations over
  the remaining domain. A completed value type such as a field `Box<_>`
  fails KIND01. A wildcard in a pattern ignores one position.
- Compare normalized heads, fixed arguments and remaining domains, renaming
  bound variables by position. `Box<_>`, `type Boxes<X> = Box<X>` and Box
  denote one constructor. `type WithText<X> = Pair<X, string>` denotes
  `Pair<_, string>`. A narrower domain remains significant. Do not invert
  arbitrary aliases or infer equal constructors from equal results.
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

- An entry may ask for a type meeting a condition, a constructor, a
  predicate or a static value. `_` admits an unrestricted type. Use
  `typefn<1>` for an unrestricted unnamed argument. `typefn<[_]>`,
  an empty list and duplicate labels fail KIND01. Optional and rest
  entries fail SYN03. A label is local to the signature. Refer to earlier
  entries or an enclosing parameter. A free label outside fails BIND04.
- Check an application in the definition, even if unused. The supplier
  must admit the entire promised tuple and establish the result for fresh
  arguments under those premises. An outer E stays fixed while X varies.
  At nested inputs reverse the direction of the domain check again.
  Instantiating the promise with one example cannot prove it. A forwarding
  method must preserve that whole domain (IMPL02).
- The second argument describes the result. Omission means an unrestricted
  type. A condition constrains the result type. The kind name `condition`
  means the constructor produces predicates. An entry constraint alone
  confers no operation on the result. Instantiate a result promise when
  applying its head, after proving the inputs. The goal cannot prove itself.

```ts
type Use<E, F extends typefn<[X: Source<E>]>, S extends Source<E>> = F<S>;
type Both<F extends typefn<1, Clone>, T> = F<T>;
type Make<H extends typefn<[M: typefn<1>, T: _]>> = H<Box, int32>;
type Apply<F extends typefn<1>, T> = F<T>;
type Four<F extends typefn<[N: comptime<uint32>]>> = F<4>;
type Id<X> = X;
type Fixed<X> = int32;
class Buffer<N extends comptime<uint32>> {}
interface Sorted<P extends condition, F extends typefn<[T: P]>> {}
interface Mappable<F extends typefn<1>, T> {
    map<U>(f: (x: T) => origins<U, never>): origins<F<U>, never>;
}
```

| Application | Result | Refusal |
| --- | --- | --- |
| `Use<int32, Box, Ones>` with `Ones implements Source<int32>` | `Box<Ones>` | `Use<string, Box, Ones>` fails BOUND01 |
| `Both<Fixed, Money>` | `int32` | `Both<Id, int32>` fails KIND02 because Id cannot guarantee Clone for arbitrary X |
| `Make<Apply>` | `Box<int32>` | `Make<Pair>` fails KIND02 at the constructor input |
| `Four<Buffer>` | `Buffer<4>` | `Four<Box>` fails KIND02 |
| `Sorted<Copy, Box>` | Box admits all copyable types | `Sorted<Copy, SortedByRank>` fails KIND02 if SortedByRank also requires Ordered |
| `Result<T, E> implements Mappable<Result<_, E>, T>` | Mapping changes T and keeps E | Supplying bare Result fails KIND02 because it needs two inputs |

The [combined example](../../compilers/shared/design/hld/generics.md#one-closed-application)
uses a constructor as an argument and a result condition mentioning its own
head. The mention of F in `Mappable<F, T>` names it, without assuming a claim.

## Conditional aliases

```ts
type Element<X> = X extends Box<infer T> ? T : X;
type Deep<X> = X extends Box<infer T> ? Deep<T> : X;
type Kind<X> = X extends Add ? Fast<X> : Slow<X>;
class Cell<T> {}
type Inner<X> = Cell<X> extends Cell<(infer T extends NonNull) | null> ? T : X;
type SamePair<X> = X extends Pair<infer T, infer T> ? T : never;
```

Use the first proven alternative. Advance only on impossibility. Wait on
an open question, including an earlier row that might later succeed.
An invalid computation, conflict, cycle or resource refusal is a finding.
Check both arms for well-formedness under their respective evidence. Demand
only the chosen result. Thus `Deep<Box<Box<int32>>>` gives `int32`, and
`Kind<int32>` gives `Fast<int32>` while `Kind<boolean>` gives `Slow<boolean>`.
The true arm can use Add. Requiring it without proof in the other arm
fails BOUND01. A selected `type Loop<X> = X extends Copy ? Loop<X> : X`
at `int32` repeats an active key (BIND03). Growth without repetition is
charged to the [work limits](../handbook/reference/limits.md).

A capture belongs to the pattern and true arm. A repeated name must have
one answer. `SamePair<Pair<int32, string>>` gives `never`. A reference to
T in the false arm of Element fails BIND04. Capture by direct
position, a field of known type, an injective argument or a determined
claim output. An application through an unknown constructor may erase an
input. `X extends F<infer T> ? T : never` without another determining
occurrence fails KIND01. For `F<X> extends Box<int32> ? A : B` wait for
F when necessary. The constructor could ignore X and always return that
Box. Equal open terms match immediately. Distinct free parameters may coincide.

Do not distribute a test over a union. In a **stored type pattern** with
one undetermined capture, first require all fixed arms. Remove those arms,
check that the residual is disjoint by the capture condition and rebuild
the original union exactly. An empty residual gives `never` when admitted.
`Inner<int32 | string | null>` gives `int32 | string`, `Inner<null>` gives
`never`, and `Inner<int32>` gives `int32` by fallback. An unconstrained
`Cell<infer T | null>` is ambiguous (KIND01), as are two undetermined
captures competing for the same arms. A top-level disjunction instead
needs the same determined bindings in every successful alternative.
`X extends (infer T extends NonNull) | null ? T : X` fails KIND01
because the null alternative does not bind T.

The module `common:prelude` exports `WithoutNull<X>` for this operation. Its
private wrapper keeps the pattern in a stored argument. If you select
imports explicitly, use `import { WithoutNull } from "common:nullable"`.
For example, `WithoutNull<string | null>` is `string`. The alias changes
a type only. A nullable value still needs a check before use.

## Testing a condition on a value

```ts
function display<T>(x: T): boolean {
    if (has<Clone>(x)) {
        const y = x.clone();
        return true;
    }
    return false;
}
```

Evaluate x once. A true edge grants Clone on the observed value. For an
open input retain both feasible edges until the instance supplies its type.
For a stored union partition its arms by the condition and keep a tag branch
when both sets are inhabited. Replacing x or lending it for change invalidates
the fact. Another y of the same T gains no right from this test. A call
requiring the corresponding bound on y still fails BOUND01. The false edge
excludes the matching arms. Both paths keep their own moves, loans and ends.
`has<Clone>(x)` where the definition already requires `T extends Clone`
fails SHAPE01. A definite answer obtained only on closing an instance is
legal. For nominal identity use `is<Circle>(x)`. `has<Circle>(x)` fails
SHAPE02. Predicates, interfaces, shapes, capabilities and their combinations
are conditions for `has`. No reflection is involved.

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
  `F extends typefn<1> = Box` is legal. A binary Pair in that position
  fails KIND02. Check the entire domain, including a result promise.
- A default fulfils the bound of its parameter for all arguments that the
  parameters before it permit, also if nobody uses it (BOUND01).
  `class Good<T extends Ordered, U extends Ordered = T>` is right, and
  `class Bad<T, U extends Ordered = T>` is not.
- Where type arguments are written, the last ones can be left out if they have
  a default. If all have one, `Box` is `Box<int32>`, also in `is<Box>(x)`,
  after `implements` and after `new`. The arguments of a constructor do not
  choose: `new Box("x")` is CALL03. `Box<>` is invalid. An explicit hole
  in a constructor argument remains open. It never asks for a default.
- `Box` and `Box<int32>` are one type. Where a type constructor is asked for,
  as in `Twice<Box, int32>`, `Box` is the constructor with all its parameters.
- A default that needs itself through arguments that are left out is an error
  (BIND03): `class Loop<T = Loop>`, and `class More<T, U = More<T[]>>`.
  `class Good<T = Good<int32>>` is right, because it leaves nothing out.
- The names in a default are those of its declaration, also for a user in
  another package. It belongs to the public description of the declaration.

## [Overloads](OVERLOADS.md#overloads)

## Operator declaration

The binary operations `+ - * / %` have static slots. The
[access operators](#access-operators) below are methods of an instance.
No other operation has a slot. A static declaration is a public static method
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

### Access operators

A class can define what brackets, `.value`, `clone()` and a loop do with it.
Each is a public instance method whose name is a member of `operators`.

| Method | Receiver | Input | Result | Used by |
| --- | --- | --- | --- | --- |
| `[operators.index]` | read | one key, read | `borrow<E, this>` | `x[key]` as a read |
| `[operators.indexMut]` | `mut<this>` | the same key | `mut<E, this>` | `x[key]` as a place to change |
| `[operators.deref]` | read | none | `borrow<E, this>` | `x.value` as a read |
| `[operators.derefMut]` | `mut<this>` | none | `mut<E, this>` | `x.value` as a place to change |
| `[operators.clone]` | read | none | the class | [`x.clone()`](OWNERSHIP.md) |
| `[operators.iterate]`, `[operators.next]` | read, `mut<this>` | none | a cursor, an item or `null` | [`for (const e of x)`](LANGUAGE.md#execution) |

- The first four lend a part of the receiver. The result has `this` as its
  only origin. Its type is neither `void` nor a union with `null`.
- `indexMut` needs an `index` with the same key and element types, and
  `derefMut` a `deref` with the same content type (OP02). With only the
  reading method, a write is refused: INDEX02 for a key, FIELD04 for `.value`.
- A class with `deref` has no other member called `value` (OP02).
- The use decides which method is called. A read calls the reading one. An
  assignment, a compound assignment and a loan for change call the other one
  once and need permission to change the receiver (ACCESS01).
- `.value` selects the content only where it is written. The members of the
  content do not become members of the class: write `shared.value.size`.

```ts
import { operators } from "lang:arithmetic";

class Held<T> {
    private content: T;
    constructor(content: owned<T>) { this.content = move(content); }
    [operators.deref](this: Held<T>): borrow<T, this> { return this.content; }
    [operators.derefMut](this: mut<Held<T>>): mut<T, this> { return this.content; }
}

function add(total: mut<Held<int32>>): int32 {
    total.value += 5;
    return total.value;
}
```

## Quoted arrows

The annotation `ast<F>` stands directly at a parameter of a function or
method with a body, or at one named `const`. Write the function type `F`
there. The compiler never infers the annotation. Reject other positions,
including `let`, fields, destructuring, aliases of the annotation and
result types, with `AST05`.

```ts
type User = { age: int32 };
export const adult: ast<(u: User) => boolean> = u => u.age >= 18;

function select(test: ast<(u: User) => boolean>): void {}
function forward(test: ast<(u: User) => boolean>): void {
    select(test);
}
export function run(): void {
    select(adult);
    forward(adult);
    select(u => u.age >= 18);
}
```

Check the initializer at its declaration even if the constant is unused.
Require a directly written synchronous arrow with one expression. Grouping
is transparent. A block, a reference to another arrow, a conditional
choice of arrows or a wrapped arrow fails with `AST03`. The expression
may read only its own named inputs. Destructured inputs, captures,
outside values and operations absent from the expression tree fail with
`AST04`. Apply the same checks to a direct arrow at a call.

A quoted parameter and a quoted constant have the same two uses.

- Supply an argument for an `ast` parameter. This includes forwarding a
  parameter through another function. For overload selection the name
  occupies the same position as a direct arrow. Its declared function
  type supplies the input and result types for inference. A function
  value supplied in this position fails with `AST03`.
- Read its `FunctionAst` during compilation, for example
  `comptime(test.inputs.len())`. An input read identifies the input
  by its position.

A name cannot be called, stored, moved or otherwise used at run time.
Report the use and the declaration together. The same rules apply through
imports and package boundaries. Compare a common export and its target
form by the function signature and the checked tree. Compare input
positions, types, literal values, selected fields, operations and child
order. Changing parameter names, grouping or source locations preserves
the tree. Changing a selected field or literal changes the tree.

Selection uses the complete ordered list of trees after substituting
forwarded parameters and closing types. A named arrow and its direct
spelling give the same instance with the same receiver, function and
type arguments. The program receives no argument, callable, capture,
storage or cleanup for the tree.

## Constant expressions

Use **one** definition of optional scalar knowledge for integer overflow,
shift counts, index validity, distinct fixed elements and checked scalar
construction. After type and operation selection the closed set is:

- Scalar literals, static parameters, module constants and explicit
  `comptime` results in the required domain.
- An immutable local scalar owner initialized entirely by such expressions.
  Follow its initializer transitively. A read-only loan is not such an owner.
- Grouping and built-in scalar operations on constant operands, including
  conversions, [wrapping operations](VALUES.md#explicit-integer-operations),
  checked arithmetic and conditionals. Require constant constituents
  throughout. Only the selected path contributes to the value.

Use the original types, overflow policy and order. A typed constant is
not a fresh literal for ranking. A symbolic value depending on a static
parameter is not a particular integer until established. Do not assume
different parameters denote different indices. An ordinary argument,
mutable local, field load, ordinary function call or overloaded operator
does not qualify, even if pure or folded by an optimizer.

This is a rule for **knowledge**, not a request to execute every expression.
A definite bad index, invalid shift count or overflowing ordinary integer
operation on constant operands is a source error even in an untaken arm.
When the operands depend on a generic instance, check overflow in each
instance that keeps the operation. An arm removed because the condition
is constant in that instance has no dependent overflow check.

```ts
function f<T extends int8 | int16>(): T {
    const x: T = 127;
    return true ? x : x + 1;
}
```

Here `f<int8>()` returns 127. Changing `true` to `false` keeps the addition
and the compiler rejects `f<int8>()` because 128 does not fit in `int8`.
With that change `f<int16>()` returns 128.

The check of each operation does not execute the arm. If an ordinary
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

- Static domains are fixed-width integers, boolean, char and string.
  Evaluate in the source type. Convert an integer only when its exact
  value fits. An extent requires `uint32`. A char requires one Unicode
  scalar, including a supplementary scalar. Text compares by exact content,
  with no normalization. A typed char and a one-character string differ.
  An expected domain distinguishes a quoted literal. A typed constant keeps
  its domain. A float domain fails KIND01. An argument of the wrong domain
  fails KIND03.
- A value expression supplies `new T[two(N) + 1]()`. In a type or generic
  argument write a literal, a name, a qualified name or an application such
  as `sum<A, B>` of a generic function with no ordinary inputs. Use ordinary
  selection and [mandatory evaluation](#mandatory-evaluation). Check the
  signature dependency first. A request needing its own unfinished value
  fails CONST02 with the dependency chain. An inferred type needing itself
  fails CONST01. A prohibited effect fails CONST03 and a reached fault CONST04.
- A calculation has the identity of its selected operation or callable,
  ordered normalized operands, actuals, result domain and conversions. Follow
  immutable definitions. `two(N)` at two locations denotes one size, as do
  the same two occurrences of `N + 1`. Do not equate `1 + N` by algebra or
  solve for N backwards. Keep each request site and the order of evaluation.
  A calculation can enter a signature when its dependencies can be named
  there. An escaping local dependency outside that scope fails CONST03.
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
  constructor `Index.from<N>(i)` takes `uint32` and throws for a value outside;
  `of` and `ofMut` lend the element of a matching array.
  No unchecked constructor or unchecked conversion. `Index<0>` has no values.
  An index known to be `Index<N>` needs no new check at a matching extent.
  No implicit relation between different extents, no assertion of disjointness.

```ts
function read(values: float32[4], index: uint32): float32 {
    const bounded = Index.from<4>(index);
    return bounded.of(values);
}
```

### Static arguments in types

```ts
class Unit<S extends comptime<string>> {}
class Letter<C extends comptime<char>> {}
type Metre = Unit<"m">;
type Star = Letter<"🌟">;
function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 {
    return A + B;
}
type Joined<A extends comptime<uint32>, B extends comptime<uint32>> = float32[sum<A, B>];
```

`Letter<"ab">` and `Unit<2>` fail KIND03. `Unit<"é">` and
`Unit<"e\u0301">` are distinct. `Joined<2, 3>` is `float32[5]`.
Using a function with one ordinary parameter instead of sum fails CALL02.
`Joined<4294967295, 1>` fails CONST03 for the out-of-range sum. A static
string used only as an argument contributes no run-time allocation.

## Mandatory evaluation

```ts
function square(value: uint32): uint32 { return value * value; }
const extent: uint32 = comptime(square(8));
type Tile = float32[extent];
```

`comptime(expr)` requests a value now. Module constants, fixed extents and
static value arguments already ask for one. So do checks on closed
applications and on known inputs to named conversions. Follow the
immutable inputs of a request to their initializers. A run-time input cannot supply an answer.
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
has one value for the class. See [class constants](../handbook/compile-time/constants.md).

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
compiler reflection beyond the specified [description operations](LANGUAGE.md#names-of-the-language).
A reachable prohibited effect fails. Never execute arbitrary
implementation-language functions. Ordinary nonexecuted branches
must still type-check. No compile-time branch that removes ill-typed syntax.

When evaluation reaches a call through its declaration or a function value,
use its checked [comptimeBody](BOUNDARIES.md#paired-bodies) if present.
This also applies inside a condition in `where`. Steps, allocations, failure
and cleanup in the body count exactly as for an ordinary function. A native
call without such a body or a language-defined evaluation rule is prohibited.

Only finite, fully initialized, immutable-by-value data may cross back:
scalars, strings, absence, fixed arrays, lists, records, regular expressions,
closed alternatives and recursively materializable value classes without
loans, observable cleanup or required completion. No map, pointer, identity,
callback, lock or guard escapes (`CONST03`). Module
constants are read-only; taking ownership requires the ordinary copy rules.
A checked constant may be shared physically only where unobservable.

A cyclic value dependency, actual fault, unmaterializable result or exhausted
budget is a diagnostic at the request with the dependency chain. Never
silently emit runtime code.
