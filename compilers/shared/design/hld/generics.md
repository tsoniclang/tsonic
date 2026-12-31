# Generic types and conditions

An answer about an open type is usable when it holds for **every legal completion**
of its arguments. For example, `F<X>` and `F<Y>` can coincide even if X and Y
differ. A constructor that always returns `int32` is enough to show why.

## Origins of a generic result

Resolve the source of each part of an owned result at its declaration.
This rule concerns a body checked with an arbitrary type parameter.
A function type may describe a concrete implementation after substitution.
A native contract can also name the backing for a new view. Neither
boundary proves that an implementation transfers an unknown value.
A part supplied by a type parameter can carry the input's stored loans.
It cannot take a new loan of the input's storage. In
`remove(this: mut<Map<K, U>>): origins<U | null, this>`, removing a
`View` keeps its backing alive independently of the loan of the map.
A concrete part with a loan field can also borrow the input itself.
In a pair containing both parts, the two rules apply separately.
Substitution expands the positions of each part and preserves its sources.

## Six decisions

1. **Classify each argument at its declaration.** A parameter accepts a type,
   constructor, static value or condition. `Result<_, E>` fixes E and accepts
   one type. The same argument rules apply inside a constructor signature.
2. **Ask one question.** Does this subject satisfy this condition, and what
   bindings and supplier does that determine? `X extends Source<infer T>`
   consults the same claims as a bound or a call on X. Evidence belongs to the
   declaration or flow edge that states it and its descendants.
3. **Keep four outcomes.** A proof carries the determined answer. Impossibility
   selects the next alternative. Missing input suspends the decision. Invalid
   applications, incompatible answers, cycles and exhausted work report an
   error. Only impossibility selects the false arm of a conditional alias.
   In `typefn<1, A | B>` each admitted argument must yield a result satisfying
   A or B, and the successful alternative may vary with the argument.
4. **Identify the term independently of its proof.** Normalize arguments in
   order and substitute by binder identity. `two(N)` at two sites can denote
   one calculation. Each request keeps its own location, effects and failures.
5. **Prove universal requirements with arbitrary inputs.** Check a constructor
   with fresh arguments satisfying precisely the promised domain, together.
   `typefn<1, Clone>` requires cloning at every argument, even when the only
   call in this program uses `int32`.
6. **Close before output.** Resolve required types, values and suppliers before
   layout. `V.zero()` becomes the selected ordinary call. A test on a stored
   union can still branch on its existing tag. No proof, dictionary or lookup
   of a condition at run time is needed.
   All four writers receive closed instances, ordinary calls and existing
   tag tests. Rust, C# and Mojo must check the static domain before reading
   a native integer argument, while JavaScript needs no new operation.

## Equality inside a declaration

A written equality is one obligation on the parameter that declares it.
Within that declaration and its nested scopes it is evidence in both
directions. Keep the reverse premise local, even when the other side is
an enclosing parameter or a concrete type. It gives no rights to a sibling
or a caller. It adds no second obligation to the argument list.

```ts
function need<V extends Send>(x: V): void {}
function relay<U, T extends U & Send>(x: U): void { need<U>(x); }
function outside<U>(x: U): void { need<U>(x); }
```

Accept relay. Every permitted T is U and has Send, so U has Send.
Refuse the call inside outside. Its U has no such premise.

## Consequences

| Part | Application of the rules | Work specific to the form |
| --- | --- | --- |
| A. Conditions | 1–4. A conjunction, disjunction, equality, interface claim, field or derived capability uses one lexical index. | Intersection of the facts guaranteed by alternatives. An `out` promise permits a unique projection. An equality can fill an omitted ordinary argument. |
| B. Constructors | 1, 2, 4, 5. A signature can take another signature, a static value or a predicate. | Bind holes in order. Prove the result over the full domain. A full nominal class head can supply missing evidence after ordinary inference. |
| C. Computation | 1–4, 6. An ordered conditional asks A. Type-level calls use the existing verified evaluator. | Capture only determined arguments. Wait at the first undecided row. Reduce only the chosen result. Intern an exact typed value before layout. |
| D. Members | 2, 5, 6. A static requirement, computed slot or ordinary method uses the same supplier check. | Omit the receiver of `this: void`. A call on an unapplied constructor must have one supplier independent of its missing entries. |

Nine consequences for existing source follow directly. Arithmetic interfaces use
ordinary defaults and slot resolution (1). `|` joins alternatives in any condition
(2). Constructors admit checked defaults (3), transparent forwarders have their
target's identity (4), and equal calculations denote one size (5). Static `char`
and `string` have exact identities (6). `has` asks A for the observed value (7).
Entries may reference an enclosing argument fixed during proof (8). Access slots
are requirements, and a nonempty interface of slots alone needs no named claim
(9). Named requirements still need a declared implementation. These rules do
not change the set of operations on a number or a class.

## One closed application

```ts
interface Mappable<F extends typefn<1>, T> {
    map<U>(f: (x: T) => origins<U, never>): origins<F<U>, never>;
}
interface Source<out T> { tag(): int32; }
interface Zero { zero(this: void): this; }
interface Width<N extends comptime<uint32>> { length(): uint32; }

class Result<T, E> implements Mappable<Result<_, E>, T>, Source<T> {
    item: origins<T, item>;
    constructor(item: owned<T>) { this.item = move(item); }
    tag(): int32 { return 1; }
    map<U>(f: (x: T) => origins<U, never>): origins<Result<U, E>, never> {
        return new Result<U, E>(f(this.item));
    }
}
class Money implements Zero, Width<5> {
    static zero(): Money { return new Money(); }
    length(): uint32 { return 5; }
}

type ItemOf<X> = X extends Source<infer T> ? T : never;
type Apply<F extends typefn<1>, X> = F<X>;
type Through<H extends typefn<[F: typefn<1>, X: _]>, G extends typefn<1>, X> = H<G, X>;

function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 {
    return A + B;
}
function initial<C, A extends comptime<uint32>, B extends comptime<uint32>,
    V extends Through<Apply, ItemOf, C> & Zero & Width<sum<A, B>>>(): origins<V, never> {
    return V.zero();
}
function sizes<F extends typefn<[T: _], Mappable<F, T>>>(xs: F<Money>): origins<F<uint32>, never> {
    return xs.map<uint32>((x: Money): uint32 => x.length());
}
export function run(): uint32 {
    const x = initial<Result<Money, string>, 2, 3>();
    const cells = new float32[sum<2, 3>]();
    const ys = sizes<Result<_, string>>(new Result<Money, string>(move(x)));
    return ys.item;
}
```
`Through` applies the constructor `ItemOf` to `Result<Money, string>`.
`Source` determines `Money`. The equality supplies the omitted V. The
ordinary evaluator gives 5 for the width in the condition and in the array.
Checking `Money` against `Zero` and `Width<5>` authorizes the call of
`Money.zero()`. The fixed error argument survives the map to `uint32`.
The program returns 5. Changing the claim to `Width<6>` fails the bound.
Changing the implementation of zero to an instance method fails the claim
even when no application is requested.

The [language rules](../../../../docs/language/GENERICS.md) define each form.
The [selection rules](../../../../docs/language/OVERLOADS.md) define how an
application gets its arguments.
