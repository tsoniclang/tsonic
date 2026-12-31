# [Generic contracts, selection and compile-time work](GENERICS.md)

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
   inversion of arbitrary static computations or guessing a partial application.
   Fill uniquely determined omissions by [equality](GENERICS.md#conditions).
   If no candidate fits, a second choice also reads
   [claims and full class heads](#types-from-claims).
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
   A candidate that requires a writable place for an argument or receiver
   is eligible only if that expression can supply the exact writable place.
   A constant binding or a computed integer cannot do so. A writable local
   can, as can its writable field and a mutable result loan. For a mutable
   slice, apply [the rules for arrays](../handbook/collections/arrays.md) to the source of a whole
   array, list or written slice chain. Preserve the ordinary rules for
   directly supplied arrows. Being writable gives no better grade. For example, with
   `f(x: int32)` and `f<T extends Plain>(x: mut<T>)`, `f(n | 1)` selects
   the first. With `let n: int32 = 0`, `f(n)` remains ambiguous.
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
   of an [input for the remaining arguments](../handbook/functions/rest.md)
   are compared one by one, and the form of its array does not count: the call
   has no literal. So `f(1, 2)` is ambiguous between `int32[2]` and
   `Slice<int32>` there.
   If none of the functions fits, those with an
   [input for the remaining arguments](../handbook/functions/rest.md)
   are asked in the same way. One surviving nondominated
   candidate is required. A generic does not lose merely for being generic.
5. Only then enforce the actual selection's move, conflicting access, loan, safety and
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
   For an [operator bound](GENERICS.md#operator-bounds), wait until the
   left and right types are known. Use the ordinary operator choice for
   those inputs, or the matching requirement of an open parameter. Match
   the unique result against the result argument of the bound. This can
   infer an output parameter or check one found elsewhere. Never choose
   an operator by its result, infer an operand backwards from the result,
   or use a claim to decide a tie. If a round gives no further information,
   apply the usual rules for missing type arguments.
4. A supplied constructor or a written claim such as `implements Functor<Box>`
   fixes the constructor before considering any head suggested by an actual
   value. When no such evidence determines F, compare `F<X>` to a known
   class application of exactly the promised arity and kinds. Propose its
   **entire nominal head** and compare its arguments in order. Two proposed
   heads must agree. Verify all original equations, bounds, domains, origin
   relations and pending operands. This step belongs only to the second choice.
   A tie in the first choice stays CALL04.
5. At each round normalize substituted subjects and merge equal claims.
   A determined output needs a complete key and one answer. Never infer
   an input by inverting a conditional alias, an unknown predicate or a
   calculation. Reject a conflicting or missing solution with CALL06 and
   show its competing sources. An explicit argument contradicting a
   condition fails BOUND01. A failed trial leaves no evidence.

```ts
class Box<T> {}
class Other<T> {}
class Pair<A, B> {}
type Boxes<T> = Box<T>;
function see<F extends typefn<1>, X>(x: F<X>): boolean { return true; }
function both<F extends typefn<1>, X>(x: F<X>, y: F<X>): boolean { return true; }
function same<X, V extends X>(x: X): boolean { return true; }
```

`see(new Box<int32>())` gives F = Box and X = int32. Spelling
`see<Boxes, int32>` selects the same instance. `see(new Pair<int32, string>())`
fails CALL06. Either position could have been abstracted. Writing
`see<Pair<_, string>, int32>` resolves it.
`both(new Box<int32>(), new Other<int32>())` fails CALL06 for the two heads.
`same<int32>(1)` and `same<int32, int32>(1)` agree. `same<int32, string>(1)`
fails BOUND01. In `function swap<V extends Box<T>, T>(v: V): void {}`,
`swap<Box<int32>, int32>(new Box<int32>())` fixes V first. Never move a
later input into the position of an earlier determined parameter.

A result condition applies to the supplied constructor at the actual
arguments. It cannot participate in ordering two otherwise applicable
overloads. `Multiply<int32>` uses the ordinary default. A matching
`Multiply<int32, infer R>` in a type computation projects the unique R.
A named static call on `F` also requires an
[independent supplier](GENERICS.md#static-requirements). Forward that
obligation through a call which only passes F on.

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
  [defaults](GENERICS.md#default-types) fix the class, and no argument of `new` changes
  it. A constructor has no type parameters of its own. So nothing has to be
  found, and a claim is never needed for the choice itself. An
  [input for the remaining arguments](../handbook/functions/rest.md)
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
    add(this: mut<Lines>, text: string): void { this.items.push(text); }
    add(this: mut<Lines>, number: int32): void { this.items.push(`${number}`); }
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

Exclude [`where` checks](GENERICS.md#where-checks) from candidate comparison.
In a generic definition, bind ordinary calls and operators once under the
declared bounds. An operator on a value of a [bounded numeric
type](GENERICS.md#bounds-of-numeric-types) is chosen once as well: the operation is the
same in every instance, and its numeric type comes with the instance.
Specialization substitutes the selected declaration's arguments.
For an operator bound keep its operation and ordered types. Fill it
with the proved calculation or static call, preserving the effects of
that operation. Fill a selected interface requirement with its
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
