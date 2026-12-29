# [5. Generics, interfaces, instances, overloads and operators](../05-generics.md)

## 9. Bounds of numeric types

[GENERICS.md](../../../../../../docs/language/GENERICS.md#bounds-of-numeric-types) has the rules. This section says who keeps which fact.

**The set.** `types/builtins/open-numbers` has `ScalarSet`, one bit for each of the fourteen numeric types in catalog order, then boolean and string. Use one bit set throughout, taking the numeric subset for arithmetic. `types/formation/bounds` keeps one for a parameter, beside its claims and its shape. A set contains another one if it has all its bits. The first bit that is set is the first member that a finding names.

**Forming it.** In the bound of a type parameter, and in an entry of [`typefn<[…]>`](../../../../../../docs/language/GENERICS.md#bounds-for-the-arguments-of-a-type-constructor), the parser takes `|` after a type. `signatures/inputs/kinds` lets a union and an alias pass. `signatures/inputs/numeric-bounds` reads the sets before any type is formed: a union of at least two permitted scalar types that is the only bound of its parameter. The layouts come later and have to know that such a parameter has no loan inside (`signatures/inputs/loan-contents`, `signatures/inputs/origins`), and no type can be formed without the layouts. So it expands the aliases itself, over the written types. For each alias it has a frame with the node of the arguments and the frame in which they stand. A type parameter for a type constructor, as in `F<X>`, is followed to the name that was given for it. The order of the aliases (`names/resolution/type-order`) shows one that names itself, and nothing is expanded there. `signatures/contracts/contracts` collects the claims later. It leaves a parameter with a set alone, takes a record as a shape and an interface as a claim, and reports every other union as KIND01, also one of numeric types that stands beside another bound.

**Checking an application.** A written application, a call and a construction ask the same question: is the argument a member, or a parameter whose set is contained? Otherwise it is BOUND01 at the argument, related to the bound. `signatures/contracts/interfaces` compares the set of a method with the one of its requirement, and `signatures/relations/form` compares two forms of a module.

**What else follows from the set.** A parameter with a set can be copied implicitly, has no cleanup, can be sent and shared, and has no loan inside. These answers come from the same functions that give them for other types, so no caller asks for a set to find them out.

**Operations.** Typing asks each member whether it has the operator, and stores one `OpenOperation { form, type }`. `form` is the operator, the relation, or the numeric type that a conversion goes to. `type` is the parameter. Core has one operation for all of them, `OpenCompute`. Substitution replaces it with the ordinary operation of the closed type, through the one function `OpenOperation.close`. A union of two parameters or of a parameter and a closed type never gets there, because both operands need the same type.

**Failure.** `fails` in a definition is the answer for unknown operands, joined over all members. Only a known count of a shift is used. `instances/checks` asks again with the closed operation and with what the instance knows about its operands, and clears the field if it cannot fail. It never sets it.

**What an instance knows about a number.** `instances/numbers` follows a closed value from a constant through the operations with numbers, and through a `const` of the body, which core marks as `constantSlot`. So a wrong index is INDEX01 in the instance also if a name stands between, as it is in a function that has no type parameter:

```ts
function pick<T extends int8 | int32>(x: T, xs: int32[4]): int32 { const b: T = 64; return xs[uint32(b * 4)]; }
pick(int8(1), [5, 6, 7, 8]);   // 5, because 64 * 4 is 0 in an int8
pick(int32(1), [5, 6, 7, 8]);  // INDEX01: 256 in an array of 4
```

The same holds for `const at: uint32 = N;` with `N extends comptime<uint32>`. The value of a constant of a module and of a `comptime` operand is known in the same way. A `let`, an input and the result of a call are not known.

The place of a split and the ends of a slice of a fixed array are checked in the same way as an index: `x.slice(N)` with `x: int32[4]` and `N = 5` is INDEX01.

An arrow knows what the function around it knows about a `const` that it uses. The bodies of an instance are in the order of the template: the function first, and every arrow behind the body that makes it. Where the walk meets the operation that makes an arrow, it keeps the values of the captures for the body of the arrow.

```ts
function f<N extends comptime<uint32>>(x: int32): int32 { const a = N * 8; const h: (v: int32) => int32 = v => v << a; return h(x); }
f<3>(1);
f<4>(1);   // NUM04 at a, as with 32 in the place of N * 8
```

**Written numbers.** The literal takes the type `T` where a closed numeric type would be taken: from the place, from the other operand, and from the parameter `T` of a call. It has to fit every member (NUM01 with the first one that it does not fit). It is one `OpenNumber` with the bits for all members, so nothing is rounded twice. `typing/rows/known` says that it is fixed and has no value. A shift count is not affected.

```ts
function half<T extends float32 | float64>(x: T): T { return x / 2; }   // 2 is a T
half(float32(3));                                                       // Arithmetic(divide, float32), constant 2 as float32
```

**In a `switch`.** The members of the set are the arms of `T` ([part 20](../20-records-and-patterns.md#a-switch)).

**No target sees it.** `OpenCompute` and `OpenNumber` are closed before an instance is verified. One that is left is an error of the compiler.

### Coverage of an open call

An overload use can be proved by a finite scalar domain. Resolve the
lexical family and rank ordinary candidates on the open arguments first.
Keep an applicable open winner for all substitutions. Report an open
tie without retrying. Only when none applies, check the finite product.
Use the same rule for a method on a known receiver. Keep the receiver
and its mode, argument origins, result binding and suspension contract
when all winners agree. An external winner closes to its actual external
declaration and contract. A written argument and the same inferred
argument give the same substitution. For each remaining
finite parameter in declaration order, use its distinct members in
catalog order, followed by boolean and string. A written bound with
fewer than two distinct scalars after alias expansion is KIND01. A path
can restrict an admitted bound to a single member. Repeated occurrences share a choice. Independent parameters range
over the product of their sets. Preserve all equalities established by
inference and intersect with facts on the current path. In particular
`f(x, x)` for a single K never requires a mixed pair.

For each reachable combination apply normal applicability and specificity.
Demand one winner. Reject a gap or tie at the open call even in an unused
template. Report the first failing substitution and related candidates.
Require one expressible open result. For example, when K ranges over
string and boolean, overloads returning their input type give result K.
If no single type expression gives all results, reject the call. Require
agreement on passing mode, receiver
rights, argument transfers, origins and outstanding duties. Join possible
failure, retention, callback and thread effects under the ordinary open
call rules. Reject incompatible transfers or origins. A function with a
weaker bound cannot borrow a stronger assumption from a caller.

Reuse identical candidate sets and existing trial results. Partition by
the discriminating arguments only, count trials under the ordinary limit
and diagnose exhaustion. At closure specialize exactly the recorded
winner, recheck the closed signature and retain its actual effects. No
dispatch table, dynamic type test or boxing is emitted.

Test `describe(x: string)` and `describe(x: boolean)` returning the same
type with `T extends string | boolean`. A call on T selects just one body
in each instance. Remove one overload, introduce a tie, vary the mode or
substitute an actual union to obtain refusals. Repeat with an alias and
an unrelated user package. There is no distinguished hash operation.
