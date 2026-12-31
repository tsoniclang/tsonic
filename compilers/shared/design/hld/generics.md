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

## Checks on applications

[Where checks](../../../../docs/language/GENERICS.md#where-checks) belong to
the application that incurs them. They have two distinct stages.

1. **Bind the call.** Keep the ordered checked calls with the declaration.
   Classify their inputs under its binders. Select the function using
   ordinary call typing. No predicate result enters the lexical evidence
   index, the domain of a constructor, inference or overload ranking.
2. **Require the answer.** Once an application commits, project the calls
   under its actual arguments and enclosing receiver. Retain this work
   even if normalization immediately replaces an alias with its result.
   An open request travels with the enclosing application. A closed
   request must succeed before the dependent result can be used.

There is one calculation table. Its key describes the selected call,
closed receiver, generic inputs, ordered converted operands and result
domain. A scalar operand uses the existing immutable value. A type operand
uses the identity of the described type. The request at a use says whether
the consumer needs a value or requires true. That distinction belongs to
the consumer. A cached false result is useful data for an ordinary request
and a failure for every use requiring true.

The evaluation driver resumes the waiting consumer when its prerequisites
are ready. For a type operand, schedule the same description as the
compiler's existing type query. Only referenced parts need further
descriptions. Execute the ordinary verified call in the existing private
group. All dependent static checks finish before publication. Neither
the predicate body nor a description needs a target instance solely
because a check used it.

For example, if a transparent alias discards N, its result can be identical
for two applications with different N. Looking for checks on the normalized
result would lose both sites. Conversely, two applications that call the
same predicate on the same inputs can have different chains of callers.
Keep those chains on the requests, separate from the calculation key.

## Named scalar types

The [named form](../../../../docs/language/VALUES.md#named-scalar-types)
uses call selection from the parameter form. The dependency goes one way.
Checks on parameters never require a representation or a run-time check.

**Identity.** Intern a value type from the base and the bound call pattern.
The pattern still has positions for the input value. Substitution closes
the other terms and the selection. The value is never part of the type.
An alias supplies a spelling and a diagnostic location. The base supplies
storage and ordinary copy behavior. Equal base types alone do not
establish type equality.

**Construction.** A new value of this identity requires one successful
checked conversion from the base. All other producers must carry that
identity from an existing value. Apply this rule to the type delivered by
an operation before choosing storage. It excludes literal introduction,
zero fill, unchecked external results and mutable views of the base for
the same reason. It permits exact transport through generic code and
typed containers. A constructor and a public field of a one-field class
would introduce two more ways to make or change the value. Reuse the
ordinary layout, transfer and cleanup paths for the scalar itself.

**Execution.** The usual scalar knowledge determines which use requires
a compile-time answer. Supply that exact scalar at each `_`, leave the
fixed inputs in place and schedule the same required call as for a
parameter. Publish the scalar
that passed. For a dynamic use demand one ordinary checked body for
the closed refinement. The caller evaluates the argument once. The body
lends its input to the selected call and branches on the result. Only
the true edge can deliver the named result. Use ordinary error construction
on false. The predicate's own failure already has an exceptional edge.
The same body serves private evaluation. This keeps a statement that
can throw inside a function even when the conversion is one argument
in a larger expression. No writer needs to know how predicates work.

**Representation.** A selected operation sees a storage type only after
its semantic types are fixed. Use the base for the payload and for the
already selected comparison or text operation. Keep the original type
for instance keys, union tags, requirements, names and graph references.
Extraction and the successful conversion need only the ordinary scalar
transfer. They need no wrapper, user field, revalidation or target cast.

## Bounds on a base

A [base condition](../../../../docs/language/GENERICS.md#bounds-on-a-base)
proves membership of the underlying scalar. An ordinary equality bound
continues to prove identity. These are different facts even for a single
member. For example, a body accepting either of two integer types can
return zero as its parameter. Admitting Month there would create an
unchecked value. An overload returning each possible input type could
do the same without a literal in the caller.

Keep the subject of a base condition opaque to primitive operations.
An explicit read projects the subject to the underlying scalar. Intern
that projection by the subject while it remains open. Only the projection
can supply the finite choices for scalar overload selection. Rebuilding
a result from a column of matching choices therefore recovers the
projection. It cannot recover the named type. Closing the subject
resolves the projection to its exact scalar. There is no stored union.

The [collection implementation](../../../../libs/common/design/LLD.md#ordered-map-index-and-row-storage)
uses the same condition and read as any user collection. Shared knows
neither a collection name nor a particular function for hashing. Equality
observes the original operands. Hashing reads their bases explicitly.
A submitted key and a retrieved key always have the original type.
All four targets keep the original id for the collection and use the
base for each payload.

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
