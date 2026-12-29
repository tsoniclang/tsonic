# 5. Generics, interfaces, instances, overloads and operators

[Design index](README.md) · [Core and program](program/checked-program.md) · [Headers](01-source-to-signatures.md) · [Functions](02-functions.md) · [Ownership](03-ownership.md) · [Unions](04-unions.md)

A body chooses each operation once, in the environment of its declaration. For example, if a call on `T` selects `show<T>(x: T)`, an instance with `T = int32` keeps that call even if there is a `show(x: int32)` in the same family. A call through a requirement keeps its slot until the implementation is known.

## 1. Files

Existing files keep the responsibilities in parts 0 to 4. In particular, `types/relations/substitution` is the one operation for substitution, `signatures/contracts/interfaces` proves conformance and `program/applications/demand` owns the queue.

| File | Owns | Excludes |
| --- | --- | --- |
| signatures/headers/specialize | Bind owner and callable arguments and project a published header | Choosing the actuals |
| typing/rows/targets | Selected declaration with its applied header and optional bound, or a requirement with its signature | Instance numbers |
| typing/inputs/callee | Bind written arguments to a declaration, check its restrictions on the completed solution and read the single argument of a unary operation | Storing a body |
| typing/inference/overloads | The candidate declarations of a call. For an operator these are the families of the classes of both operands, with a shared family once | Comparing candidates |
| typing/calls/candidates | Compare the applicable candidates and explain a failure | Checking a body |
| typing/calls/scalars | Every choice of the finite parameters of an open call, and the one common signature of the winners | Ranking within one choice |
| typing/calls/scalar-inputs | Whether a call can need a separate choice for each scalar type | Making the choices |
| typing/calls/scalar-externals | One careful contract from the native contracts of all winners | The contract of the winner that an instance calls |
| typing/calls/waiting | When a written number, an array literal or an arrow waits for its siblings | Its type |
| typing/collections/brackets | An array literal that waits: its elements, what they say about a type parameter, whether they fit a parameter, and their grades | Making the array |
| typing/inference/alternatives | Whether a parameter takes the arms of a choice, and the choice as the parameter holds it | The type that the arms have in common |
| typing/branches/endings | Whether the end of a body can be avoided by an outcome of its open tests | Values, facts of places |
| typing/context/trials | Whether the types in the body of an arrow fit a signature, what a body gives, and the answers that can be used again | Permissions, captures, choosing the candidate |
| typing/statements/updates | A compound write through an arithmetic operation or a declared operator | A plain assignment |
| typing/context/attempt | Marks and rollback of rows, findings and facts for trials and loop rounds | Ranking |
| typing/inference/equations | Equations between two types, and the solution so far with the source of each | Choosing the member of a union |
| typing/inference/claims | What the claims of an argument, or of a type that was found for a bounded parameter, say about open parameters | Whether a claim is right, in which choice it is asked |
| typing/inference/unions | What the members of a union in a parameter say about those of the argument, and what they leave | Binding a parameter to what is left |
| typing/inference/inference | The solution of one call: functions that wait, unions and defaults, in their order | Checking a contextual body |
| typing/inputs/static | Read an ordinary, constructor or static argument in the current context | Evaluating a fragment |
| typing/calls/solutions | Assemble a call from its written prefix, structural evidence and numeric defaults | Enumerating candidates |
| typing/context/dependencies | The open and settled choices of an outermost loop, and which run comes next | What a candidate does |
| typing/calls/effects | What the candidates of a choice do to its receiver and arguments, and the effect of a run | Selecting a candidate |
| instances/witnesses | Project the chosen bound and method arguments and select its recorded implementation | Searching members by name |
| typing/inference/interfaces | Select a required member or an interface conversion | Building a delivery table |
| typing/collections/spread | A list from elements and the parts of other lists, `[first, ...names]` | What the elements say about a type parameter |
| typing/values/slices | An array, a list or a part as the slice that a place asks for, and whether it can change | Checking the loan |
| lowering/calls/interfaces | Install the chosen conversion in core | Conformance |
| instances/keys | Intern a declaration, owner, ordered arguments and the place of an `ast` argument by value | Reachability |
| instances/template | The verified bodies of a group with their `Ways`, and its ranges of constants, closures and conversions | Checking syntax |
| instances/part | The bodies of a group that an instance has, and what they refer to: types, selected targets, constants, arrows | Which blocks run |
| instances/active | Walk the blocks of a template with the closed types: which operations can run | Asking about a type, writing rows, joining paths |
| instances/answers | A truth value without a name with what holds for each of its answers, and the sides of an open choice | Which side runs |
| instances/kept | The operations of a body that are left, and what each block then contains | Deciding what is kept |
| instances/question | What the walk asks about the closed types: the answer of a test, a constant, the name of a field, the union of two entries | Answering it |
| instances/members | The members that are left at a place, as facts of `flow`, how they join, and which operation ends them | The edges of a body, which other places a change reaches |
| instances/uses | The slots, places, constants and arrows that the kept operations of a body name | Deciding what is kept |
| instances/tidy | Write a body with the kept rows only, in their old order and with new numbers | Types, targets |
| instances/renumber | The rows of a body with the numbers that they get once the unused ones are gone | Which rows are used |
| instances/relocate | Translate operand and target ids between a template and its instance | Forming types |
| instances/substitute | Substitute a verified body, its places, slots, operations, constants and targets | Choosing calls |
| instances/normalize | Restore canonical tests, steps and conversions for closed unions | Ownership decisions |
| instances/numbers | Recover numeric results of closed scalar operations and prove absence of faults | Evaluating user functions or mutable reads |
| instances/checks | Repartition the tests that are left and discharge delayed checks on actual inputs | Running a verifier rule |
| program/projection/applications | Bind selected keys and project the owner and actuals of nested applications | Source selection |
| program/applications/translation | Check a source once and lower it for a given table of targets | Choosing the roots |
| program/applications/pending | Keep an applied group with the selected Ways of each retained body, align bodies with effects and constants, solve the call graph | Selecting an instance |
| program/applications/requirements | Publish interface requirements with closed signatures in declaration order | Choosing implementations |
| program/projection/decisions | Divide the members that are left at a test with the types of one application | Demanding a layout or an instance |
| program/applications/clones | The one answer to an explicit copy of a closed type: representation, instance of the hook, or a made body that is reserved once ([part 26](26-public-contracts.md#3-explicit-copy)) | The steps of the made body |
| program/applications/instantiate | Reserve the projected calls of a template, and in a second step materialize its closed rows | Typing its syntax |
| program/templates/templates | Schedule open bodies and their proofs by declaration, including recursive groups | Forming a substitution |
| program/projection/deliveries | Pairs of a class and an interface, the order of the members and their implementations | Looking up a member by spelling |

## 2. Bindings and identity

* The actual arguments form a `TypeRange` of interned types in order. A constructor keeps its kind, a static value keeps its exact domain and bits. Keep the range of the substitution. Equality uses its interned sequence domain, so two ranges at different offsets can be equal.
* `InstanceKey { declaration, owner, actuals, quotes }` has the site of the first arrow supplied to an `ast` parameter as its last field, or null ([part 23](23-code.md)). It uses the applied owning type for an instance method, constructor or hook. A free function and a static method have no receiver. For example, a call to `Q.show()` from `V<U>` does not supply `Q` with an argument. The actuals are those of the callable itself. Thus `Box<int32>.get` differs from `Box<string>.get` even when neither method declares a binder.
* `Application.bind` binds the receiver first, then the callable arguments in declaration order. `Specialization.signature` projects the signature, receiver mode and body result. Carry forward the published requirements on value positions, kinds, capabilities, origins and interface claims. Use the header's implementation evidence. Project member types, including fields, in that same environment. A constructor has a void source result. The binding of the constructed value names the field paths in the applied owner. Recompute those paths when forming its core signature, so `Box<int32>` has no loan for a field of type `int32` even if `Box<T>` could carry a loan there. Keep a mutable view of the type interner only during formation.
* `origins<R, sources>` describes the loans that the result carries. It creates no loan and imposes no value requirement on `R`. If a type argument makes this result `void`, its origin map is empty and the call gives no value, just as for a plain result `R`. Writing `origins<void, sources>` directly is SIG01. A real loan such as `borrow<R, a>` or `mut<R, a>`, or an input that needs a value, still rules out `void` and gives SIG01 at the argument.
* A direct target in typing holds this application and its signature. Other targets are a requirement on a type with its actuals, a slot of an interface or a previously evaluated callable. Each has just the data of that case. In `typing/rows/expressions`, `ValueCall` names its callee by expression id. `DirectCall` and `FunctionReference` carry the same form of `Selected`. The ordered runtime inputs include the receiver first when present.

Header tasks own the position up to which written type applications have been checked. Check the bounds of newly formed applications, including the requirements for a value. Later annotations and the next text of `code` continue at that position. A refused application supplies no type for a body, a member, a hook or a question of `ast`.

A static parameter needs a domain before its default can be formed. If the domain is refused, leave that default unformed and check the other parameters.

A direct literal in a call has no default type. Decode it under the selected static binder's domain with the same rules as a signature. Diagnose an invalid literal at its own span and relate the binder. A value read of a static binder has the domain as its expression type. Keep the term in a `StaticRead` and lower it into the same `StaticConstant` used for a symbolic length. Each closed instance supplies a scalar.

An origin subtree may come from a field of type `F<T>`. Its field type is the result of applying the supplied constructor. No single binder slot supplies that result. The origin layout owns the table of projected field types keyed by receiver and field. It has the fields of a class without type parameters as well, because `F<T>` can stand in the type of such a field. Walk this table for a subtree both when projecting an output binding and when enumerating its loan positions. During formation a direct binder slot can also give a projection. So can the slots of the parameters below a list, an array, a map or a union, which the layout keeps for its opaque path. Complete all newly reachable field layouts before expanding their loan paths. Demand expands the registered types in order, including the types reached from fields. Before it asks for the promises of a platform operation or an interface member, it registers the whole signature and completes this same expansion. Reading one field in a caller cannot establish the layouts of the others. A missing projection stays unresolved. Only an actual type with no loan leaves gives an empty path set. A path that syntax treats as shared can end at a field whose type has reduced to one member. When the complete field type is available, project it in place of the provisional path. The projection schedules the children of that type in field order and charges for them before expanding them. This applies to known loans as well as to type parameters. Finish the binding of a closed result whenever it contains a subtree or a shared path. Even an ordinary function that names the final type in source can acquire concrete field types after its signature forms.

For a closed class whose fields depend on a type constructor, enter the shapes of all its fields before finishing their result bindings. A callable field contributes its own loan position. Do not descend into its signature to discover more fields. The initial storage walk and a later request for a field use the same completion. An image that still depends on these positions can serve the current substitution, but cannot answer a later one from the cache.

A function type used as a value has the same rule as a declaration. Once the fields of its input and result types are complete, finish its result binding by the same projection in `types/relations/origin-projection`. Use the finished signature to number the promises. Keep the original function type as the key for a call through a value. For a selected external operation or interface requirement, complete the fields of its signature before projecting its result binding. Number its promises with that completed signature. Intern the completed external once per selected key. Keep the original requirement target from typing as the lookup key. For example, if the field `F<T>` becomes a list of integers it contributes no loan, and if it becomes a function it contributes the position of that function.

## 3. Select a call

**Methods with a restricted receiver.** A method inside a generic class
can name its class with fresh method parameters in the explicit receiver,
for example `get<U extends Copy>(this: Cell<U>): U`. Match the receiver
against the actual instantiation of the enclosing class before inferring
other inputs. Bind U to that exact argument, with no conversion, widening
or second choice from the expected result. Check the normal receiver
rights and the method bounds in the trial. The body sees the specialized
fields through that receiver. Keep the class bounds. An explicit argument
must agree. A failed bound on the only matching method gives BOUND01 at
use and does not restrict construction or other methods.

`NonNull` from `lang:capabilities` excludes absence as a possible value,
including an absent alternative of a union. Check a closed argument by
its alternatives. Require evidence from the bounds of an open argument
and check again after substitution. List operations that use null for a
missing item and ordinary methods with that requirement use the same
bound. A return of `U | null` alone imposes no such restriction.

`Invocation.select` finds the callee. For an open call, `Apply.solving` collects the inputs and uses `choose` for a family or `only` for a partial call. Use the same path for a single declaration, an overload, a constructor and a declared operator. A built-in with its own grammar still uses the same operand checks. The expression spine schedules nested trials.

1. Form the visible family. A private member belongs to it only inside of its class (`typing/collections/members`, `usable`). Look on both owners for a declared binary operator, visiting a shared declaration once. Reject a wrong runtime count first. Match explicit arguments to the binder count and sorts of each remaining candidate. A name can be a type for one candidate and a known value for another.
2. An `Attempt` marks the visible prefix of rows, annotations, substitutions, claims and findings. A `Probe` also marks flow facts and detaches the enclosing exits. A nested attempt reads its parent's overlay. Its ids follow the visible prefix. Keep deltas using the existing marks for facts, locals and expression rows. An attempt spends work even on failure. A limit stops selection. A trial cannot register a failure in `context.exits`, append to the write log of `Narrowing` or set a bit in `rows.failing`. Read possible failure, writes and noncompletion from the committed rows once, in evaluation order, so a discarded candidate contributes no edge to a handler. No speculative instance, evaluation result, layout, capture or loan enters the program.
3. A solution entry is a type and its evidence site. Bind explicit inputs, then collect equations from typed operands and written components of arrows. Match applications structurally through nested arguments, extents, callable modes and constructor applications. Equal evidence coalesces. A contradiction points to both inputs. A union with an open member waits ([Unions in a parameter](#unions-in-a-parameter)). Retry waiting equations when a slot is filled.
4. Supply the defaults of numbers, also of those in array literals, after the typed evidence and retry pending equations. A written part of an arrow is evidence. A desired outer result cannot solve a missing input. The body of an arrow can, if the arrow has no written result and the types of its inputs are found ([the order of a call with arrows](20-records-and-patterns.md#the-order-of-a-call-with-arrows)). If the candidates that fit so far want different signatures of a waiting arrow, its body decides which of them stay ([Arrows that wait](#arrows-that-wait)). Part 6 owns the body and captures.
5. Reject outstanding holes and recheck static domains and all restrictions on the complete vector. Check arguments in source order with their instantiated expectations. Preserve exclusive effects inside the trial for later arguments. Grade each argument as exact or inclusion. A deferred choice that succeeds counts as inclusion. One candidate wins if it is no worse everywhere and better somewhere than every other candidate. Equal or incomparable best candidates are ambiguous. Ownership cannot break a tie.
6. Roll back each trial. Check the winning application once in the caller and commit its facts and grants. On failure keep the applicable reason and related declaration or parameter sites in source order. For a compound operator take the original place and indices once, check the chosen result against the destination and write it back.

A declared operator is found from the types of its operands and has no way of its own through selection. The binary expression or the compound write becomes an invocation with two inputs and no type arguments, and takes the path of a call. The invocation records which operands already have a typed expression. Consume each of those exactly once. Only an operand left pending can ask for a parameter type. In particular, the destination of a compound write has already been checked, even if it was a number instead of a place. A written number in a pending position waits for the choice. A tree of literals such as `(1 + 2)` is typed on its own first. It gets the type of the parameter only if there is exactly one candidate and that one has no type parameters. If neither class declares the operator, the arithmetic operation applies.

A compound write lends its target for change before it reads the old value and holds it until the new value is installed. The old value is the first input. The loan [waits](details/03-loans.md#a-loan-that-waits), so `cell += cell` is accepted, and an operator or a right side that changes `cell` is ACCESS03. The result is checked against the target. A mismatch is BODY02 at the write with the target as related place, and a result that is only a loan is LOAN01.

**Writable places.** In an overload trial, after substitution and before comparing grades, test eligibility for a mutable receiver and each mutable argument. Use the same place rights, source view and exact type as the eventual grant. For a mutable slice input check the writable source of the whole view or the written chain of parts under [part 17](17-arrays.md), without taking the loan or evaluating an index in the trial. A read loan stays read only. An owned expression is not by itself a writable place. Keep the direct arrow provision of part 6. A pending number or array literal supplies no writable place. Compare all eligible candidates by the ordinary rules, including the two exact forms that still tie for a writable local. Do not test loan conflicts, moves, safety or later uses here. Commit the actual grant and its diagnostics only for the selected declaration. Never retry after a failed grant.

Arguments independent of context are a common prefix of the candidates' work. Schedule them once in source order. Keep pure numeric literals pending. For each declaration, mark the rows, annotation answers, requirements and findings before attempting to form a signature and fit those literals. Roll back these changes after comparing the types. Preserve all charges. Apply the winner to the common inputs and fit its literals once in the committed rows. On a numeric argument prefer the literal's default domain before comparing exact match with union inclusion. On other arguments prefer exact match to inclusion. Compare these grades pointwise. For a name written between angle brackets in an overloaded call, each candidate uses the meaning its parameter requires. A value alone cannot fill a type parameter (KIND03). A type and a value with the same name can each make a different candidate applicable. A candidate must beat every other applicable candidate. A grant never settles a tie.

### Types from claims

The rules are in [Overloads](../../../../../docs/language/OVERLOADS.md#types-from-claims). `typing/calls/candidates` makes up to four choices, in [the order below](#the-order-of-the-choices): for each family first without claims and then with them. A mark on the partial call allows inference to ask `typing/inference/claims`. For overloads only the second choice of a family sets it. The second choice is made only if it can differ: a candidate has an interface with open arguments in an input or in a bound, or the first choice refused the body of an arrow because the body needs a claim. With one generic candidate that can ask, try it without claims first and allow them if it fails. If the candidate itself has no question, allow claims straight away so that an inner call can ask. CALL06 has the possible claims as further places.

- **Trials.** A call inside of the body that a trial checks goes through all its choices in order, whatever the choice of the call around it is. So it selects in the trial what it selects in the final check. If it was selected with claims, the answer of the trial says that the body needs a claim. A choice without claims takes this answer as no fit, and one with claims as a fit. Without this rule another overload of the outer call would fit through an inner claim, and a call that is accepted today would become ambiguous. The answer does not depend on the choice of the outer call, so its key in `typing/context/trials` has nothing about it.
- **Rounds.** All questions of a round see the solution from before the round. After a round with a new type the parts of the parameters that are known are put in, and the arguments are compared again. So `F<A>` says what `A` is as soon as `F` is found. Two answers of one round that disagree rule the candidate out. A round without a new type is the last one, so there is at most one round more than there are open parameters. Each claim that is looked at is charged.
- **Order.** The equations of typed arguments and of written parts of arrows come first, then the claims, then the defaults of numbers. A type from a claim gives the inputs of a waiting arrow. The body of an arrow gives no type to a claim.
- **Restrictions.** A type from a claim is checked against all bounds like any other one, also against a [numeric bound](details/05-numeric-bounds.md#9-bounds-of-numeric-types).
- **Grades** are those of the first choice.

### The order of the choices

| Choice | Functions | Claims |
| --- | --- | --- |
| 1 | without an [input for the remaining arguments](17-arrays.md#10-an-input-for-the-remaining-arguments) | no |
| 2 | the same | yes |
| 3 | with such an input | no |
| 4 | the same | yes |

The next one begins only if no candidate of the one before was applicable. A tie, a later finding or a limit ends the selection. A call with `...list` begins with the third. The number of arguments is counted before those for `ast` parameters are taken away. If nothing fits, the finding is that of the first family that had a candidate with a possible number of arguments. It is taken from the last choice that was made for this family, where the most types are known.

```ts
interface Source<T> { next(): T; }
class One implements Source<int32> { next(): int32 { return 1; } }
function outer<T>(s: Source<T>, f: () => int32): int32 { return f(); }
function inner<T>(s: Source<T>): int32 { return 1; }
function inner(...s: Slice<One>): int32 { return 2; }
outer(new One(), () => inner(new One()));      // 1
```

`inner(new One())` is decided by its second choice, everywhere and also in a trial of the arrow. It never comes to the third.

### Unions in a parameter

```ts
type Result<T, E> = Ok<T> | Err<E>;
function first<T>(a: T | null): boolean
function read<T, E>(result: Result<T, E>): boolean
declare const a: int32 | null; declare const b: string | int32 | null; declare const c: Result<int32, string>;
first(a);                               // T = int32
first(b);                               // T = string | int32
first(7);                               // T = int32
read(c);                                // T = int32, E = string
```

An equation between a union with an open member and a type waits until the other typed arguments have given theirs. This is so for the type of an argument and at any depth inside of one, as in `Box<T | null>`. An alias is expanded before. An argument that is not a union counts as a union with one member. Then:

1. A member of the parameter without type parameters takes away the same member of the argument. A type parameter that has its type already does the same with that type and, if that is a union, with its members. So does a member with a constructor if all type parameters in it have their types.
2. A member with a constructor, such as `Ok<T>`, a list, a record or a function, is compared with the members of the argument that are left. One fits if all its fixed parts are the same and no parameter gets two types. If exactly one fits, and it fits no other member of the parameter, it gives its equations and is taken away. Repeat this, because a solved parameter can decide another member.
3. If nothing more is found so in any argument, and no member is undecided in the second step, exactly one bare parameter without a type gets the rest. Several members are a union. If nothing is left, the argument says nothing about it, so `first(null)` is CALL06.

With two bare parameters without a type, as in `T | U`, the rest says nothing. If two arguments leave different rests for one parameter, neither counts. In both cases the call is CALL06 unless something else gives the types. So the order of the arguments does not matter.

A written number goes to a member that is a number type and can take it with its value and its sign: with `x: T | uint8`, `f(255)` goes to `uint8` and leaves `T` open (CALL06), and `f(256)` and `f(-1)` give `T = int32`. If there is none, the one bare parameter without a type gets the default of the number, at the time of the other defaults. An array literal goes to the array in the union, and if there is none, to the bare parameter.

A function value and an arrow that waits have the rule of [arrows that wait](#arrows-that-wait), because a bare parameter can still become a function type there. If the bare parameter is the only member that fits a function value, it gets the type of the value.

These equations only find the types. Whether the argument fits is checked afterwards with the types that were found, as for every argument.

### Array literals that wait

An array literal is a fixed array or a list, and the place decides ([part 17](17-arrays.md)). In a call whose parameter is not known yet, it waits, also in parentheses. This is so for a parameter with an open type and for every call with overloads. An operand of a declared operator does not wait: it is a fixed array.

A record literal does not wait either. In a call whose parameter is not known yet, each of its values has the type that it has alone. So `f({ xs: [1] })` with `r: { xs: T[] }` is CALL06, and `f({ a: 1 })` fits no overload with `r: { a: int64 }`.

```ts
function each<T>(xs: T[], use: (value: T, index: uint32) => int32): int32
each([1, 2, 3], (x, i) => x * 2);       // T = int32
each(["a", "b"], (x, i) => 1);          // T = string
function put<T extends Copy>(xs: T[], x: T): void
put([1, 2], int64(3));                  // T = int64
```

**The elements** are typed once, at the position of the argument and from left to right. Nested array literals and numeric literal trees as defined in [part 2](02-functions.md) wait with it. An element that is a value gets the type of the first value at the same depth as its expectation, as in a literal without a place.

**Equations.** The literal goes down into the parameter as long as the parameter asks for an array, a list or a slice. A union asks for the one array in it, as for every literal. At each depth:

1. The first element that is a value gives an equation with the element type of the parameter, together with the typed arguments. Later elements give none. If one of them has another type, it is BODY02 at the element.
2. For `T[N]` the number of elements gives `N`.
3. If the parameter is a type parameter there and the elements are literals, it stands for the type that the first of them has alone, a fixed array.
4. Numbers give their default at the time of the other defaults: `float64` if one of them has a point, otherwise `int32`.

`[]` gives nothing. If nothing else gives `T`, the call is CALL06.

**The array** is made when the parameter is known, by the way of every other literal, with the elements that were typed before. So it is made once, as a list or as a fixed array, and never copied from one to the other.

**Overloads.** A candidate fits if each element fits the elements of its parameter, by types alone. The number of elements has to be right for a fixed array. The grades are those of the elements, and one more for each literal: 0 for its natural form and 2 for another permitted form, plus 1 for a surrounding union. The natural form is a fixed array without spread and a list with spread ([part 17](17-arrays.md)).

```ts
function show(xs: int32[]): void
function show(text: string): void
show([1, 2]);                           // the first one
```

### Arrows that wait

An arrow with a part that is not written waits like a number, also in parentheses and in `move(…)`. If the parameter is known without the siblings, the arrow is an ordinary argument with that expectation. Otherwise it stays at its position until the other arguments are typed.

**Equations.** The written parts of a waiting arrow are equations with the same parts of the parameter, after the typed arguments. The written inputs must fit the prefix of the signature and each written access must agree. See [trailing inputs](#arrows-that-leave-out-inputs). If the parameter is a union with an open arm, a function value or a waiting arrow is a **site** that is solved later. For each arm a copy of the solution so far is extended by the equations of the site. The arm fits if every fixed type is the same, every slot gets one type and the results give loans in the same way. A slot alone as an arm can still become a function type, so it fits and gives nothing. If exactly one arm fits, its extended solution is kept. Repeat over the sites while a slot is solved, then use the literal defaults, then repeat again. A site that stays undecided gives nothing, and a slot without a solution is CALL06.

```ts
function f<T, U>(g: ((x: T) => int32) | ((x: boolean) => U), seed: T): void
f((x: boolean): int32 => 1, int8(2));   // T = int8 from the second argument, so only the second arm fits, U = int32
```

**Trial of a body.** First every candidate is compared by types alone: the types of the typed arguments, the domains of the numbers and the signatures that the arrows would get. For each waiting arrow whose signatures differ between the candidates that fit, `typing/context/trials` checks the body once for each signature, in an `Attempt` of its own. A candidate stays if the types in the body fit. If none stays, the finding is CALL03 at the arrow with the parameter of the first of them. With one candidate, or with equal signatures, there is no trial, so a wrong body gives its own findings.

A trial asks only about types. These findings are no reason against a candidate, because they depend on what is allowed and not on the type: LOCAL01, LOCAL02, LOCAL03, MOVE01, MOVE02, ACCESS01 to ACCESS03, FIELD02, FIELD03, FIELD06, LOAN01, LOAN02, ARROW02, UNSAFE01 to UNSAFE03, EXTERNAL01 and EXTERNAL02. BODY01 is no reason either if an outcome of the open tests avoids the end of the body; the answer of a `comptime(…)` never decides a trial (part 7, "Requests in arrows, and trials"). The body of the winner is checked again as an ordinary argument, with all its findings, captures and requests. A trial leaves no row, no capture and no change of a fact.

**Repeated trials.** `choose(x => choose(y => choose(z => …)))` would check the innermost body once for each combination of the outer signatures. The answer depends only on the signature, on the types of the names from outside and on what is known about their values. `Trials` belongs to one function and keeps the answer with the arrow, the signature, and the types and known values of the captured names. What a body gives is kept in the same way, with the types and accesses of its inputs. An answer is used again if all of them are the same. So a body that uses only the arrow next to it is checked a fixed number of times, whatever the depth.

A partial application keeps the original callee, receiver, written count and the signature after substituting the owner and supplied prefix. For example, `read<Box>(box)` where the parameter is `F<T>` first expands `Box<T>` and then matches the argument. A nominal argument alone cannot identify an unwritten `F`. Only a claim that names the constructor can, in the [second choice](#types-from-claims). A parameter that the call has to find is a type of its own (`Variable.asked`) and never the parameter of the declaration. In the body of `two<T, U>` a call `two<U>(y, 5)` has the known type `U` of the caller in the place of `T`, and asks for another `U`. The types found so far go into the pattern through an environment that replaces only what is asked for. Share a work list of pairs of types for one input. Visit a pair at most once and charge before expanding the children. A typed solution fixes the domain of every sibling literal. With only literal evidence, repeated binders must agree on the default domain. Once all equations are solved, form the signature from the original declaration and the complete vector. Fit the literals at their original argument positions.

### Computed static inputs

An array extent and a static argument ask [evaluation](07-evaluation.md#values-required-by-types) for a typed value. A literal and a parameter in their own domain can supply a term directly. For a known integer, check mathematical membership in the requested integer domain before interning the value. Never wrap, truncate, change an ordinary argument or let the conversion influence ordinary overload ranking. The domain of a written static argument is the type of its expression before fitting. A literal by itself has no preferred domain. When the other grades agree, an exact domain wins over fitting the integer to a different domain. An unsuccessful trial leaves no finding or obligation on a different candidate.

A static use never supplies an expected type to the initializer of a named constant. A local keeps the identity of its initializer on the root of its storage. A move ends it. Join by agreement on every incoming path, including loop entries. The check is on the name used at the static place, including inside an arrow. A constant initialized before the move keeps its own value. A missing value after a move gives LOCAL01 related to the declaration. It rules out that interpretation alone. Body annotations, constructor heads, calls and patterns use the same environment.

At the instance limit, report the call that needs the next instance and the chain of calls that requested it, from the outermost to that call. Reuse the request links from instance selection.

For an open calculation use the defining site and the required domain. A reference to a named constant has the identity of the declaration. A direct expression in a construction has the identity of that expression. Projecting a field retains its path. A use of the same parameter without a conversion keeps that parameter. An open conversion has to wait for the value. Do no algebra, comparison of expression trees or inversion during inference. Distinct opaque terms do not unify. `Index<size>` works on `T[size]` with the same term.

The term is local to the declaring body. Nested arrows can use it within that body. Check the completed result including inferred arrows, aggregates and their components at the boundary of the declaring body. Refuse a term that would escape, naming the declaration and the escaping use. A written field or signature has no access to that local.

Before projecting dependent types in a closed application, supply the answers for its terms. Cache by the application and request, including the owning type and the ordered actuals. Replace each term with a canonical static value. Only then form subsidiary instance keys, revisit index and shift checks and determine layouts. `f<size>()` inside `f<N>` uses the ordinary recursion and growth rules. No local term reaches a published body.

### Class sizes

An associated constant is an input identified by its declaration and the arguments of its [class](13-modules.md#constants-of-a-class). Its initializer is checked in its declared or inferred domain. Fitting at a use does not change that domain. Repeated reads in different members of the same open application have one identity. For a projection such as `Packet.dimensions.shape.width`, include the selected field path in that identity. Distinct declarations do not compare by spelling or arithmetic.

- Project the owner arguments along with the field or signature. `Ring<M>` keeps the projected dependency while `M` is open. A generic function can construct it, pass it on and call its methods. The function has no implicit binding for `Ring.size`.
- For a closed owner, use the [evaluated value](07-evaluation.md#values-required-by-types) before testing assignability, selecting a method, comparing interface requirements or computing layout. With `size = N * 2`, the method input `int32[Ring.size]` on `Ring<4>` accepts `int32[8]` and rejects `int32[7]`. A caller can name the closed size directly or use a constant of its own.
- An interface can require a method with matching parameter and result types. A requirement valid for only one value of an open parameter cannot prove a generic implementation. Interfaces have no associated storage and introduce no class constant. Class inheritance remains outside the grammar.
- In an open method the owner and a method parameter have separate identities. Specialize the owner first. A declaration outside the class must already have a name for a size it writes into a signature. This rule adds no computed expression to the type grammar.

A switch label must satisfy the ordinary case-label rule at the definition. An open class constant cannot stand there, just as a static parameter cannot.

### Arrows that leave out inputs

An arrow in the place of a function type may write fewer inputs than the type has. The inputs that it leaves out are the last ones.

```ts
// map<U>(call: (item: T, index: uint32, list: T[]) => U): U[]
list.map(x => x * 2);
list.map((x, i) => x + int32(i));
const f: (a: int32, b: int32) => int32 = a => a;
```

**The type.** The value has the expected type with all its inputs. An input that is left out is an input without a name: `list.map(x => x * 2)` means `list.map((x, _1, _2) => x * 2)` with two names that nobody can write. So the core gets one `ClosureBuild` whose body has all input slots, the last ones with a null name. No second function and no wrapper is made, and there is no allocation that the longer form would not have. Verify, instances and evaluation see an ordinary body.

**What happens to such an input:**

| Input | Rule |
| --- | --- |
| lent for reading or for change | Nothing in the body uses the loan. At the caller it is a loan as before: what may be lent, changed or passed twice does not depend on what the arrow writes. |
| owned | the call owns it and releases it at its end, in the same order as an input with a name that is not used: the inputs from the last one to the first, after the locals |
| owned, and it must be finished | FINISH02 where the body ends, as for a named input that is not used, and with the same text. It is related to the inputs that the arrow writes, or to the whole arrow if it writes none. A function type has no place in the source, so the finding cannot point to the input in it. For an open type the instance decides, as for a named input. |
| in an async arrow | the same, also when the task fails, waits or is closed. It lives in the frame until the body ends, as a named one that is not used does. |

A release at the start of the call would be earlier, but then giving the input a name would change when a hook runs.

**Only an arrow that stands there.** That is an arrow at the place of the expected type, also in parentheses, in `move(…)` and in the branches of a conditional. A name of a function, a method or a value of a function type needs a type with the same inputs. A function pointer with fewer inputs has another call on .NET and Mojo, so a value would need a wrapper that owns the first one, and nobody would see that. It would also make `texts.map(parse)` change its meaning when `parse` gets a second input. `texts.map(x => parse(x))` says it.

An arrow without an expected type has the inputs that it writes. An arrow with more inputs than the type is an error. Only the last inputs can be left out; for one in the middle a name is written.

**Selection.**

- The equations of an arrow come from the inputs that it writes and from its result. An input that is left out gives none, and its type has to be found elsewhere, else CALL06.
- In a union with several function types, an arm with exactly the inputs of the arrow comes first. Only if there is none that fits, the arms with more inputs are asked. An arm with the exact number whose trial of the body fails does not count as one that fits, so it does not hide a longer one. If more than one longer arm fits, the site stays undecided.
- **Overloads.** Every candidate that can take the arrow takes part. The grade of an argument gets a third step: exact, inclusion, then inputs left out. Between two that leave out inputs, the one that leaves out fewer is better. One candidate wins if it is no worse everywhere and better somewhere. So `on(call: () => void)` wins against `on(call: (event: Event) => void)` for `on(() => { })`. For `on(x => { })` with `(a: int32) => void` and `(a: int32, b: int32) => void` the first one wins. If two candidates differ only in the types of inputs that are left out, they are ambiguous (CALL04), and the arrow has to name the input.
- A candidate with all inputs that does not fit by its body loses to one that does, because the trial of the body comes before the grades.
- **Rounds** (part 20, step 4 of a call): an arrow is ready if the types of the inputs that it writes are found. The types of the others can come from a later round.
- What a trial has found about the body is kept by what it depends on: the types and the access of the inputs that are written, and the expected result. Two candidates that differ only behind them need one check of the body. Everything else is checked for each candidate: the whole signature with all inputs, the result, access, origins and what has to be finished.

**Targets.** The body has all inputs, so each target can write them all.

| Target | What it emits |
| --- | --- |
| JavaScript | the parameters that the arrow writes, and the ones left out up to the last one that the body releases. There is no wrapper function. The caller gives all of them, and the engine ignores the rest. |
| .NET | a method with all parameters. The ones without a name get a generated name. No cost beyond passing them, which the caller does anyway. |
| Mojo, later Rust | a function with all parameters, the same |

- `typing/closures/arrows`: forms the signature from the written inputs and the rest of the expected type
- `typing/inference/equations`, `typing/inference/inference`, `typing/calls/solutions`: equations of a prefix, arms with more inputs
- `typing/calls/waiting`: an arrow whose parts are all written waits too if the type can have more inputs
- `typing/calls/candidates`: the third grade
- `typing/context/trials`: the key of a kept answer
- `typing/rows/locals`, `typing/closures/captures`, `typing/closures/enclosing`: a local without a name for each input that is left out
- lowering of closures: input slots without a name. The input slot gives the position. Its origin is the arrow with `roleOmitted`, so FINISH02 can point to the written inputs.

**Cases:** each row of the first table, in a function, in a generic function and in an async arrow; the order of releases, equal to the arrow with the name; a name, a method value and a local with a function type refused; both overload examples, the ambiguity, a candidate that only the body removes; a union of two function types; a type parameter that only an input left out could give (CALL06); an arrow inside an arrow, with the number of checks counted.

## 4. Loops

A loop is checked in rounds until the facts at its header stay the same. A header fact only gets weaker, so the rounds end. For most loops that is all.

A choice between overloads can need such a fact and also decide whether the fact holds. In

```ts
for (let i: uint32 = 0; i < n; i += 1) { step(a.value, b); step(b.value, a); }
```

with `step(value: int32, dst: mut<Cell>)` and `step(value: int32 | null, dst: Cell)`, the first choice changes `b` only if `a.value` is present, and the second changes `a` only if `b.value` is present. Two answers fit, and the order of the source must not decide between them. That is LOOP02.

A choice **varies** if its applicable candidates differ in what they do to the receiver or an argument, or if some of them never return. If the rounds of an outermost loop have met no such choice, nothing follows. Otherwise the same loop is checked again under two bounds. Every choice is open at first.

1. **High**: an open choice does only what all its applicable candidates do. If one of them never returns, the path ends. This gives the strongest facts that can hold.
2. **Low**: an open choice does everything that one of its candidates does, in this run or under the high bound, and the path goes on if one of them returns. This gives the weakest facts.
3. A choice that selects the same candidate in both runs is settled: the same declaration, and for a bound the same projected signature. From then on it does what this candidate does. If a run has settled something and open choices are left, start again at 1.
4. If all are settled, check the loop once more in the ordinary way and publish that round. If nothing was settled, the open choices depend on each other.

For the finding, take the first open choice and run again with the low bound for the open choices in source order, one more each time and the high bound for the others. The choice at which the selection changes is its cause. Go on from the cause until a choice comes back. Each choice of that cycle is LOOP02, related to its cause and to the test that gave the fact before the loop. The fact is that of the first argument whose type has changed, followed through `const` locals to their initializer.

Example: `while (flag) { gate(value); value = null; }` with `gate(item: int32): never` and `gate(item: int32 | null): boolean`. High ends the path at the call and `value` stays present. Low goes on, and `value` can be null at the header. The selection differs, and the choice is its own cause. With `if (flag) gate(value); value = null;` the write reaches the header in both runs, so the second overload is selected in both.

All these runs use the rows, marks and work account of ordinary rounds, and their findings are discarded. Loops inside the outermost one take part in its runs. The body of an arrow has facts of its own and is not affected.

## 5. From a template to an instance

Revalidate affected obligations after substitution, including destination cardinality, transfer mode, effects and reachable continuations. Share an admitted template fact only if its premises still hold. Recheck newly generated operations before use.

`program/templates/templates` checks every source definition once, including unused templates. Check and lower against symbolic inputs. Templates in a proof group share a table of selected keys, constants and deliveries. Each body records its own constant range and the ids it references. An `InstanceId` inside it indexes the group table. For example, a recursive call can name the key of `f<T>` without demanding a second body. The table records exactly one application per distinct symbolic key. An unresolved requirement uses `RequirementTarget`. An open fragment uses `EvaluationTarget`.

A definition without binders of its own or of its owner is already closed. Verify it once. For an open definition use the same effect scan and solver over declarations, with recursive groups together. The template evidence makes only claims that hold independently of the instance.

- For a value of an open binder no cleanup method has been selected yet, so the open proof names none and adds no hidden loan. That does not say that the value owes nothing. Somebody might have to finish it, and its release can change where control goes: [open ownership](#open-ownership) has the duties, and [what an instance takes](#what-an-instance-takes-from-its-template) the ways. The bounds determine copy and transfer permission. Explicit loans and declared origins still apply.
- A completed evaluation supplies a value without a runtime call. A required method can fail or depend on its thread. Keep both possibilities in the proof and use the selected implementation's effects in the closed body. A handler around a required call must be checked even if one implementation cannot fail.
- A check that depends on a missing value keeps the operation and its origin. When the information is absent from core, the template keeps the delayed check with its type, inputs and site.

### What a definition lets out

That a cleanup method lets out no error that the source makes is a property of its definition ([RESOURCES](../../../../../docs/language/RESOURCES.md)). An error that comes only from a release does not count, for a definition as for an instance ([part 9](09-concurrency.md#4-closing-and-failing-releases)). So the class `Box<T>` there is DROP03 without an object, like the same class without `T`. Most rules need nothing for this, because the walk of the body has their findings. This one needs the effects of other bodies, so the proof asks for it after `solve`.

The effects of a template are no answer: they count what only some types do. So if they say of a cleanup method that an error of the source leaves it, the proof solves the same bodies once more, for what happens with every type:

| What fails | In the second solution |
| --- | --- |
| a `throw`, a call of a known body that fails for every type, an external function, a function value, an interface value, `await`, a step of a sequence | counts |
| the call of a required method, or of a function that is an argument | does not count. The instance knows which function it is. It leads to the handler around it, because every call of a function does. |
| the release of a value of an open type | does not count |
| a number or a position, in a function in which nothing depends on a static argument, on `comptime`, on a test of an open type or on a calculation with a number of an open type | counts |
| in any other function: a number, a position, and everything behind the first branch | does not count. The closed types can take another branch, or prove the operation: `this.x / 2` never fails, and `this.x + this.x` does not fail with `float64`. |

What counts is right for every choice of the types. The rest, also what the last row leaves out although no type can avoid it, is found in the instance, with the request. So a definition can be accepted of which every instance is refused, but no definition is refused that has a right instance. If no cleanup method lets an error out, not even for some type, there is no second solution.

The other rules that wait for all bodies ask definitions as well: what a callee does to an input (LOAN02, DROP03, FINISH03, ORIGIN02), a class behind an interface that has to be finished (FINISH02), and what ties a method to its thread (SEND01).

**Tests.** `generics/instances/cleanup-methods`.

### What an instance uses

Only a verified body can supply an instance. Use the body and discard the open proof's decisions about flags, releases and continuations. What an instance may use besides the body is listed [below](#what-an-instance-takes-from-its-template).

**Every type gets its closed one.** `References` in `instances/part` collects the types that the bodies of a part have: those of slots, steps, places and operations, and the type of the old value of a `Write`. They get a layout, because release and duty are read from it. The types that a `Test` asks about, and the views of a `Test` and a `Borrow`, need none: their members are those of a place that has one. An instance is verified by itself, so a view that kept the type of the template would be compared with closed types and fit none of them. A type that is missing in this list, or whose duty is asked for without a layout, is an internal error. `test/evaluate/instances.test.mjs` goes over all operations that have a type.

**What an instance contains.** The closed types can answer a test: `has<{ age: int32 }>(x)` is false for `x: int32`. Then only one side of the branch can ever run. The body of an instance contains only what can run and what that needs. All else follows from this body: the instances that it requests, the layouts, the cleanups, the constants, the values for `comptime` and the checks that waited for the closed types. No one asks a second time what can run.

- **The rule for the answer.** An instance leaves out every member that typing leaves out for the same body with the closed types written out, and never one that the value can have. So a test has the same answer, and the same edges can run. The findings can differ. `has` with a known answer is SHAPE01 in a body with written types and right in an instance. What the author wrote in a branch that cannot run is still checked in the template.
- `instances/active` walks the blocks of the template with the closed types. For each place that a test has asked about it keeps the members that are left, as a closed type. No entry means all members of the type of the place, and in doubt there is no entry. On the edge where a test is met the members that fit stay, on the other edge the rest. An edge on which no member is left is not taken. So for `A | B | C` nothing is left behind `(has<A>(x) || has<B>(x)) && has<C>(x)`, and with a fourth member `{ a, c }` that one is.
- The walk has no way of its own to join. Entries are `Facts` of `flow`, two edges meet in `Paths`, and `Routes` has the edges out of loops, to a handler and through a finalizer, as in typing. Two entries join to the union of their members. The rounds of a loop go on until its head does not change. Only the operations of the last round are kept. A handler that no error can reach is left out, and with it the `Protect` if it has no finalizer. An error comes from an operation that can fail, a `throw`, or a release that can end with an error: of a scope on its way out, of a previous value or of an element. `Ways` says so for each operation, see [below](#what-an-instance-takes-from-its-template). The error from the release of a previous value leaves behind the store, because the new value is stored all the same.
- A place is a region of `flow/regions`, as in typing. A field has its name, so it is one place as a common field and as a field of the member that is left. A step to an arm is no part of the place. An element with an index that is not known gets no entry, and a change there reaches every element that it can be.
- **What ends an entry.** A `Write` ends the old entries of its place, a `Move` those of its source, and a loan for change those of the place that it lends, where the loan [begins](details/03-loans.md#a-loan-that-waits): at its `Borrow`, also for a capture, or for a loan that waits at the operation that takes it or writes through it. The entries of before hold for the inputs in between. So do the slots that an operation takes or fills, which `core/bodies/inputs` lists for every operation: results, the parts of `Unpack` and `UnpackList`, the delivered output of an `Advance`, the inputs of a call or a `Start`. A slot in a loop thus starts without an entry in each round. All that lies in the changed place ends with it. A change of the contents of a member does not end the entry of the union around it. A move out of a member does, because it empties the union.
- An operation takes its inputs before it can fail, and fills its results only on the normal edge. The error edge, and the edge of an operation that is closed while it waits, have the entries in between.
- **Nothing else can change such a place.** Other code gets a place of this body only through a loan for change. The entries ended when this loan began, and from then on a test of the place ends the loan: a later use of it is LOAN02, in the template, or in the instance if an open type hides the loan. So an answer never leaves out what shows that it is wrong. This holds for a call of any kind, the producer that an Advance with Produce takes, an `await`, a `yield`, a closure that was made earlier, and for a hook that a release calls on any edge. A loan that the walk meets in a slot is a place of its own, and it starts without an entry. A test through this loan gives it one, which the next test through the same slot and path sees. The place that was lent and the place behind a loan with a name never share an entry, as in typing. A temporary that only one `Borrow` fills is different, because the source has only the place that was lent, as `x[0]` in `x[0] += 1`. It has no entries behind it and stands for this place.
- A temporary with a truth value has two states, one for true and one for false, as a condition in typing has. `!` exchanges them, and `&&`, `||` and a conditional value collect the states of their sides. So their answers need no rule of their own. A name that keeps an answer has no such states, because typing takes no fact from it either. The two states belong to `flow`, and typing and instances use the same ones.
- **A new value brings its own members.** The old entry ends, and what is known about the value begins, as in typing after `x = y`. A `Copy` or a `Move` gives the slot that it fills the entry of its source, a `Widen` that of its value, or else all members of the smaller type, and a `Write` gives the place the entry of the value. So `const z = y`, a field or an element that is assigned, a moved value and `p ? y : z` need nothing of their own: the sides of a choice meet like all paths. The result of a call has no entry. What a guard protects gets none either, because the next holder of the lock can store another member.
- **Where an instance knows more than typing.** A value can bring members of which typing no longer knows, and an instance can then leave out more. This is right, because no other member can arrive, and a known answer in an instance is no finding. What comes before the edge that is left out, and its cleanup, stays. The ways are:
  - a first value with a written type, `const z: T = y`. Typing starts with all members of the written type. Core does not tell a first value from a later one, and `z = y` brings the members of `y`;
  - a choice that has its type from its context, `x = flag ? y : z`. Typing gives it the type of `x`. Lowering writes both values into one slot, as `if` and `else` with two writes would;
  - what a later write takes from one of these.
- Skip the second walk if the template has neither a test with an open answer nor a static Boolean operand.
- A choice with an answer is replaced by the operations of its side. What only carried the answer is left out if nothing reads it any more.
- **A test stays, also if its answer is known.** It is a read of its place. The verification of the instance has to see that the place has a value there, and that the read ends a loan for change that has [begun](details/03-loans.md#a-loan-that-waits), as in the same body with the written types. A loan inside an open type is visible only in the instance. A backend writes nothing for a test whose result nobody reads, because a test cannot fail and has no effect: in `has<S>(list[i])` the position is checked by a `Bound` before it, which is an operation of its own. The operations that make the operand stay too, so `has<S>(make())` calls `make` and releases its result.
- A block ends behind an operation that does not complete: a `Leave`, an operation that the template already knows not to complete, or one whose sides all end that way. The step of a loop is empty if neither the body completes nor a `continue` can run.
- Answering a test forms the types that it asks about. It demands nothing: no layout, no instance, and nothing of the budget for instances. So `grow<T>` that calls `grow<T[]>` behind `has<{ v: int32 }>(x)` ends at `int32`.
- `instances/tidy` writes the rows that are left. A slot is left if it is an input or a capture, or if an operation that is left names it. Places, taken values, captures, scopes and loops are left if an operation names them. An arrow is left if an operation builds it, and a constant if something names it. The rows of each kind keep their relative order and get new numbers without gaps, so there is no row that nothing uses. Closing a union can replace the list of members of a place, so the closed body is written once more if a row of it lost its last use.
- The same holds for a function without type parameters, where typing has answered the tests. Only a slot can be left over there: a declared name that nothing uses, as in `let z: Big;`, reserves nothing and needs no layout.
- What the author wrote is checked in the template, in all branches. For example `1 << 32` is refused there, also in a branch that no instance runs. A check that needs the closed types runs on the instance, so only where that instance can get.
- After the tests are answered, each member that a common field is read from has the field. If one has not, that is a fault of the compiler and not of the program.

### What an instance takes from its template

**The rule.** An instance takes from the template only facts that hold for every type. That a way is not possible (an operation does not fail, does not end, is not reached) is such a fact only if it was shown without an open type. In every other case the template keeps the way, and the instance decides with its closed effects, or keeps it too. A way that is cut wrongly gives a wrong program. A way that is kept without need gives a larger one.

**What is kept is checked.** All that an instance has counts, also a handler that this instance never enters: it can request a further instance, use up a limit, and have a finding that comes only with the closed types. For example `try { x.clear(); } catch (e) { return v << N; }` with `N` = 32 is refused, also if the elements have nothing to release. The same body with written types is refused there too, because typing checks what cannot run.

**`Ways`.** The verification of a template asks what is certain without the open types: a finding must hold for the source, so the release of a `T` is no error there. That answer must not cut anything. So `verify/checks/ways` walks each accepted body of a template once more, with a `Course` that asks for what is *possible*. It is the same walk with the same rule for ownership and the same `outcome`. Only these answers differ:

- the release of a value whose type is open, or has an open part, can fail;
- a call of a body, or of a cleanup method, can fail if the body is in **doubt**;
- a value of an open type that somebody would have to finish counts as one that is released. The template must refuse to lose it, but in an instance the type can be `int32` or a class with a `@drop`;
- the release of an object that has lost a part counts as one that can fail. An object cannot end with a hole, but the way that leads there may exist only for some types.

**What this walk covers.** For every choice of types that the bounds allow and for every operation: each state in which the instance gets there is covered by a state of this walk, and each way out of the operation in the instance (it ends, fails, is closed, has an element or the end, or jumps) is a way here. A state says for each place that it surely has no value, or that it can have one. Only "surely none" lets a release or a way go. So a state covers another one if each place that surely has no value in it surely has none in the other one either. This holds step by step:

- Both start with the same inputs. The closed types take away release errors and answer tests. At a Background only a definite task always transfers. For an open result keep the possible owner until the end of the expression too. Substitution may remove the transfer and leave that owner to end there.
- An operation keeps this order between two states. Where ways meet, a place surely has no value only if it has none on each of them. So a way that only this walk takes can take away a "surely none" and never makes one.
- A loop is walked until the state at its head no longer changes. So all rounds of the instance are covered, also a value that a later round finds in a place outside.
- A finalizer is entered from each way that waits for it, and each one goes on from there by itself. The instance has the same ways or fewer.
- A finding is thrown away, but nothing is concluded from it. An operation that is refused here can be right in an instance that takes fewer ways. So a store that is refused still counts as one that can replace a value, and its place can have a value afterwards. A move that is refused leaves the place as it was. And a release that is refused still counts as one that can fail, so the handler around it is reached.

Ways records which operations may be reached, complete or fail and which structural departures may have failing ends, including disposal of an undelivered result. For each possible point include every context allowed by the bounds. A finding in this extra walk cannot decide the template or an instance. Each instance is verified in full.

**First failing end.** For each scope, `verify/checks/ownership` gives `verify/obligations/fallible` the earliest operation whose departure can run a failing end. Include departure on an existing failure. A cleanup error can replace that error under [part 8](08-failure.md). Keep this bound separate from the point at which cleanup introduces a failure on a previously non-failing path. Replacing a pending error creates no additional transfer. For example, a failing call inside a loop can end a temporary list before the loop completes. The template bound must cover that earlier departure.

Every removal renumbers the retained operations and their `Ways` together. This includes the second selection during substitution, when an idle transfer of a void or never result or a Background of a non-task disappears. Use the same retained positions for the body and the proof, including skipped positions. If the first possible failing exit disappears, bound it by the preceding retained position, or the first position if none precedes it. Removing the tail of a scope can move normal departure back that far. Compare every surviving closed operation against its corresponding template row. A count mismatch is an internal error.

**What may be omitted.** Keep a handler if any operation or cleanup in any applicable context can reach it. A scope-wide approximation may include extra failing ways. It must cover every actual way, including Empty and the resumption of a waiting exit. Only an exclusion proved for every permitted substitution can remove a way before specialization. For `try { const x=make<T>(); } catch { recover(); }` the end of x can be the sole reason to retain recover. Select the actual failing action and handler only on the closed body.

"Reached" is a fact of its own, and does not follow from the ways. A call of a function that neither fails nor returns is reached, and no way leads on from it. What stands behind it is not reached.

**Doubt.** `Effects` keeps it beside `fails`, and `solve` gives it from callee to caller along the same links. A body is in doubt if it can release a value of an open type, if it calls a body in doubt, or if it has a value whose cleanup method is in doubt. Which way leads to the call or to the release does not count, and neither does a handler around it. So it passes any number of generic functions, also in a circle. It stops at a task or sequence. Their errors stay inside until an `await`, a step or a close. For a body the possible walk always allows failure there, even when the template shows none. An external contract still gives its own answer.

    function clear<U>(x: mut<U[]>): void { x.clear(); }                       // in doubt: an element of U can fail
    function f<T>(x: mut<T[]>): int32 { try { clear(x); return 1; } catch (e) { return 2; } }    // the handler stays

| Fact | Who says it | Does it hold for every type? | If it is not known |
| --- | --- | --- | --- |
| An operation fails by itself: numbers, `Bound`, `Split` | its field `fails`, which typing gives from closed constants and closed domains, or its kind. For a domain that is open it is true if the operation can fail for one [member of the bound](details/05-numeric-bounds.md#9-bounds-of-numeric-types). | yes. A parameter that is a static value is not known, and `fails` stays true. | it can fail. `instances/checks` clears the field in the instance after the closed value has proved it. |
| An operation of a type of the library fails | the constant of the operation in `types/builtins/operations`, for this number of inputs | yes, it does not depend on a type | |
| An external function fails, or never returns | its contract | yes. A contract that leaves the end to an open result says nothing. | it can fail, and it returns |
| Await and producer requests can fail. Start, Yield, Await and a waiting Produce can close. Check failure of each applicable end separately. | The selected item, actual external contract or conservative body effect and the type and supplier of the duty | yes | |
| A call of a body with a known declaration fails | `Effects`: it fails for certain, or it is in doubt | "neither" does | it can fail |
| A call through a function value, an interface or a requirement fails | nobody. Another target can come with the closed types. | | it always can |
| A release fails: at the end of a scope or an exit, of a previous value, of elements | the type: a task, a sequence, a function or an interface fails, a cleanup method by its effect. An open type or part is in doubt. A function value that is known fails as what it has captured. | "neither" does | it can fail |
| A call does not return, an `await` has no value | only the declared result `never`, or `Task<never>` at the `await`, also of a requirement. It takes away the return and not the error. The call of an `async` function gives a task all the same. | yes. An open result says nothing, even if the closed one is `never`. | it may return |
| Which operations are reached | the walk for `Ways` | only that an operation is not reached. If an instance gets there, the compiler stops with an error of its own. | all its ways stay |
| What a place holds there: a value, none, perhaps one | the walk for `Ways`, and only for the question whether a store or an exit releases something | only that there is nothing to release. If the release at a `Write` fails, the new value is already stored. Other operations that fail have given nothing. | the release counts |
| The value of a condition or an index | a scalar constant. For a static parameter the instance asks for the closed value. | a scalar does | both sides stay in the template, and in the instance if its value is not known |
| The answer of a test that asks about an open type | nobody in the template. Typing has answered the others. | | the instance answers it with its closed types |
| The members that are left at a place, and the states of a truth value | nobody in the template. The walk of the instance finds them. | | no entry: all members of the type |
| Nothing but this body changes a tested place | the check of loans (LOAN02) in the template and again in the instance | no, an open type can hide a loan. So it is no reason to leave something out: the test stays as a read. | the instance refuses the later use of the loan |
| What a temporary loan of `x[0]` refers to | the one `Borrow` that fills the slot, in the body | yes. The entry ends if the slot is taken or filled again. | a place of its own, without an entry |
| A slot is read | the operations that the instance keeps | not taken from the template | it is read |
| An operation can be left out because nobody reads its result | the kind of the operation: `Not`, or a transfer of a decided truth value from a constant or a slot without a name to a slot without a name. A slot that is lent for change, a name, a field and an element never have a decided value. So no read of a place of the source and no move of a value goes with it. A `Test` reads a place, and stays. | yes | the operation stays |
| A `Choose` can be left out | the same: its condition is a constant or a slot without a name | yes | it stays with both sides |
| A row of a slot, a place, a scope, an arrow or a constant can be left out | `instances/uses`: no operation that is left names it. No operation goes because of a row. | not taken from the template | it stays |
| Flags, starts, actions, routes, waiting and closing contexts, live places, loans, threads, duties to finish | the verification of the instance | not taken from the template | |
| Layouts, copies, cleanup methods, deliveries, requirements | the closed types of the instance | not taken from the template | |

**Truth values and members are different facts.** After `const known = x === null; x = other();` the name `known` has its old value, and nothing is known about `x`. A name never passes its answer on to a place, and a write to the place does not change the name.

**New numbers.** An instance is written from the rows that are left. Map a surviving operation to its own new position. A removed operation never lends its identity to a neighbour. Recompute boundaries, including the ordinary completion of a newly empty block. Retain possible effects conservatively when a previous exclusion no longer applies. All else is computed from the new body: which slots, places, constants and arrows are used, the types and targets that it names, and everything that verification finds. When recovering the value of a borrowed capture, read the identity of its single step from the pool of the body. The position in the pool is not the identity of the step.

### Requests

1. `Demand.request(key, site, reports)` interns a **closed** key, charges a new key once and puts it on the demand queue before any descendant. Repeated requests, including recursion, see the same id. A growing family of distinct applications consumes the instance budget with the request trail. Checking an ordinary private definition or an open template consumes no instance. New concrete applications count even when a private body requests them. Only the published prefix reaches the backend.
2. The blocks that can run are selected first, as above, from the template and the closed types. `substitute(fields, body, map, ways, selected)` then produces a core body from what is left and the keys that this needs. Traverse the flat tables and regions with explicit work lists. Project all types including nested callable signatures, capture types, implicit receivers, fields, built-ins, static values and callable constants. Translate ids of targets and constants into the new environment. Request a concrete implementation for a requirement and an answer for an evaluation site. When a result becomes `void` or `never`, keep the call or wait and all its effects. Give it no result slot, as for that type written in source. Omit transfers of this absent result and give the body and any return of it no result slot either. A type in a position that requires a value is still checked when forming the application. A closed body cannot keep an open target. No syntax or selection is needed here.
3. Normalize unions with the type interner. Compare projected arms before removing duplicates, including when an argument itself becomes a union. Repartition tests and presence, remove redundant arm steps and identity conversions, and keep the original order, storage access and origins. For `T | U` with both arguments `A`, a test for `T` succeeds for the whole value. A test that becomes constant still evaluates the operand.
4. Revisit extents including zero, construction, fixed indices and shift counts using actual static inputs. Keep the comparison of each `Bound` (part 0, Checks). The length itself is a valid insertion point and an invalid element index. Project storage, layouts, loan positions, declared origins, replacement contracts, hooks and child duties on the actual owner. Feed closed targets to the existing effect solver. When a previously unknown operand becomes constant, recompute a possible numeric fault with `types/builtins/faults`. An operation already proved safe stays safe. Verify the normalized body in full even when all union arms stay distinct. Report a finding with the same code, primary site and related sites once across instances of a declaration. A template error prevents instantiation.
5. Drain requests in stable source and input order. Only executable roots and their dependencies reach the program. Publish each verified closed body with its signature, origins and effects. A library export of an open definition alone produces no executable specialization. Keep private checks and their constants separate.

### Explicit evaluation

A selected `comptime` operand belongs to its checked body. The template keeps each request with its original source site and operand. Each instance answers each request once in the applied environment, using the private verified evaluation in part 7. A closed body follows the same path with an empty substitution. Typing checks the operand and its expected type once. No candidate trial or scalar query runs the operand. Resolve nested requests before the containing request, even when ordinary evaluation would skip them.

In a proof, represent the use of a required value as a zero-input call with an `EvaluationTarget` naming the written node. The call stands for a read of the answer. Reserve a temporary for that read even when the operand has type `void` or `never`. There is then no value to pass on, but a private evaluation can still reach the read and find a cycle. In all other cases the transfer into the surrounding expression follows the ordinary rules for a result. The answer has no runtime effect. Failure to produce one is a compile-time finding. Keep each operand as its own private body with its own range of closures and constants. Verify these bodies against the symbolic inputs even when their owner has no concrete application.

Use the selected application key and the node together to identify an answer. Include the applied receiver and all actual arguments, even when the signature omits them. A private instance can read its reserved result while the machine resolves dependencies. An executable instance gets the completed value. Consume the open target during substitution and keep caller and operand locations for failures. Neither application selects an overload again.

### Open ownership

An owned input or local of type `T` or `F<T>` can have an end whose duty depends on the type arguments. Carry that duty through the template and discharge it at each closed application under [part 3](03-ownership.md). Preserve every edge where the owner might still be live, including exits through failure and cancellation. A known finish duty is checked in the template. A duty that becomes known only in an instance gives FINISH02 at the requesting application, related to the end in the body. Forwarding through another open application carries the same obligation until the type is closed.

A class that may be copied never has to be finished. So with `T extends Clone` a template can drop and overwrite a value of `T`. It still counts as a value that has to be released. A shared handle can be copied and each owner has to release its handle. A class with a cleanup hook cannot be copied ([ownership](../../../../../docs/language/OWNERSHIP.md#capabilities)). With `T extends Copy` there is no release either. The loans and the rules for threads stay as they are for every `T`. An arm of a union without a value owes nothing for any `T` ([part 3](03-ownership.md), section 2).

A [reader-proven native value](14-descriptions.md#native-value-storage) may implement `Plain`. Check each field under the same storage requirement as an ordinary claim. In that native layout a raw address, including a nullable address, occupies plain storage. This exception neither makes arbitrary handles plain nor grants transfer to another thread. For a fixed array, check its element once, independent of length.

A bound of `Plain` excludes loans and cleanup hooks, including in the fields of a value. A template can discard or overwrite an owned `T extends Plain` without a finish or a release. An ordinary move still consumes the old value. The bound grants no copy.

**Where the duty goes.** A value has to be finished if its class has a `@finish` method, or if it owns a value that has to be finished. In some places nobody can finish a value any more. Putting it there is refused. For a value of an unknown type the instance decides that.

| The value is in | Its class has to be finished | Its type is unknown |
| --- | --- | --- |
| a field, an arm of a union, an element of an array that can have elements | the whole has to be finished | the whole carries the conditional duty until the instance decides |
| a task or a sequence | the task or the sequence has to be finished | the instance decides |
| shared storage: `Arc`, `Mutex`, `Atomic`, an object of a `@reference` class | FINISH02 at the `new`, with the class that has to be finished | the instance decides |
| an object behind an interface | FINISH02 at the value | the instance decides |
| a list element or map value | FINISH02 at list construction or the call that stores it | the instance decides |
| a background task or an owned item that an asynchronous sequence can leave undelivered | FINISH02 at the transfer | the instance decides |
| a closure | ARROW02 at the first use in the arrow, with the declaration | the instance decides |

A loan carries no end duty for its referent. `program/types/layouts` follows these edges, one set for the known classes and one for the unknown types. `duty` in `Evidence` is the answer for both. `obliged` names the known class, and null means that there is none. For a conditional duty at the end of an owner, the first request of the closed instance is the primary site. Other findings of `verify` in an instance also name its first request. `verify/obligations/unfinished` checks shared storage, closures, list and map elements, background tasks and undelivered items. It asks `stores(target)` whether a call makes shared storage.

### Lengths and indices

In `a[0]` on `int32[N]`, the open body compares an ordinary index with a `StaticConstant(uint32, N)`. The same length operand serves `Index.from<N>(i)`. Neither test can assume the length. Resolve the operand against the applied environment, then check the known index and the size of every explicit initializer. For `N = 0`, the first example gives INDEX01 on `0` with `a` and the call that supplied the length as the related sites, in that order. For `N = 1` the index is in range. A runtime index still needs a check. Only a scalar constant can enter the program for this term.

For a count mismatch that depends on specialization, CALL02 points at the construction and relates the first call that requested that closed key. Carry this site across forwarding in a template. It has no part in key equality. A count already known in the source has no related place.

### Calculated operands

An instance has one map from the ids of the template to its own. What the walk below proves is kept under the number of the operation, and what a type test decides under the number of the slot. A function and each of its arrows count both from zero, so these two parts of the map are empty again before every body: a proof about operation 3 of the function says nothing about operation 3 of an arrow. The other parts have ids of the template or of the program, and stay for all bodies.

For each body, walk the original operations in their stored order. A scalar operand, a closed static term or the unprojected result of a numeric calculation can give exact bits. Keep these facts for fresh numeric temporaries and for a `const` of the body, as section 9 says under "What an instance knows about a number". A conversion or arithmetic fault gives no value. Read an unknown place as unknown even if a nearby store wrote a literal. Use the same numeric domain operations as typing. A closed shift outside its width gives NUM04 at the count with the left operand and first requesting call as related sites. A computed index such as `N - 1` retains its source span. Keep the original operations and all operand evaluations. Clear an existing failure flag only when the shared fault rules or the checked bounds prove it safe.

## 6. Interface calls

An implementation is the one proved for a particular claim and requirement by part 1. Bind the owner and actuals before projecting the implementation signature. A forwarded bound must entail the requested bound. If the class has several methods with this name, `signatures/contracts/interfaces` has recorded the one with the inputs of the requirement. Nothing searches again later.

For conversion to an interface, record the concrete type, applied interface and chosen access. A `DeliveryKey` is the pair of types. Its delivery contains implementations in interface slot order. Reserve each implementation with the concrete receiver. Lower to `InterfaceBuild` with the granted value or loan. A call through the interface has a `SlotTarget` and the interface value at input zero. A call on a constrained binder retains the requirement and its arguments until substitution supplies the witness. An owned receiver consumes the object. A read or mutable receiver keeps the same backing and restrictions through the conversion.

### Interface values

A value reaches an interface at a destination: an argument, a return, an initialization or a replacement. It fits in this order.

1. The types are equal, or the value is included in the union of the destination. Nothing is converted.
2. The destination is an interface, or a union with interfaces, and the value has a class or a binder as its type. Each interface arm fits if the class has a claim, or the binder has a bound, for exactly this applied interface. Several proofs of one arm count once, and the first is kept. Exactly one arm must fit. The result enters the union afterwards by the ordinary widening.

A conversion is no equation for inference and gives an overload no exact position. An argument of a class says nothing about a parameter that is an interface, or a union in which the class fits an interface. It has the same grade as an inclusion. A stored union such as `Tile | null` does not fit `Shape | null`, because no expression of an arm can be converted. In `flag ? new Tile() : new UnitSquare()` with an expected `Shape`, each arm converts by itself. The conversion belongs to the arm that supplies the value, so only the arm that runs is converted. If both arms have the same class, the choice is converted as a whole.

An argument without a known parameter has no expected type. If its arms have no common type, the choice waits (`Undecided`) and the parameter decides. A parameter takes the choice if it takes each arm by itself, included or converted. That has the grade of an inclusion. An undecided choice is no evidence for a type parameter. A choice with a common type is asked for its arms too if the parameter does not take this type. For example, `show(flag ? new Tile() : new UnitSquare())` with `show(s: Shape)` and `show<T>(x: T)` selects the first one, because the second one gets no `T`. After selection `typing/inference/alternatives` installs the choice again with the type of the parameter and its converted arms. If a parameter refuses an undecided choice, CALL03 names the first arm that does not fit.

| Access of the destination | What the interface value holds |
| --- | --- |
| owned | The object. It is moved or copied by the rule for the class. |
| read | A loan of the object. |
| mutable | Not possible. A callee could replace a `Shape` by an object of another class. The storage has to be an interface value already. An argument is ACCESS02 at the value, related to the call. At any other destination the value does not fit. |

An owned conversion hides the class, so nobody could finish the object any more. A class that has to be finished is FINISH02 at the value, related to the interface that the class writes in its claim, or to the class if only something in it has to be finished. The access is known after lowering, so `program/templates/groups` asks this for each owned `InterfaceBuild` before verification. It asks only if a pair of the program has such a class. An unknown type, or a class that owns one, is no such class ([open ownership](#open-ownership)). The instance asks again for the projected class. Loans in the object stay: the interface value has one loan position, and `verify/places/supply` puts all loans of the object there.

`typing/inference/interfaces` records a `Shown` row with the source and the head of the proof. The type of the row is the applied interface. A grant looks at the source of the row. `lowering/calls/interfaces` evaluates the source with the access of the destination and installs it with `InterfaceBuild`.

**Deliveries.** `program/projection/deliveries` interns the pair of the class and the applied interface. For each member of the interface in the order of its declaration it takes the implementation from the evidence of the claim and reserves it with the class as its owner. The position of a member is therefore the same in every delivery of that interface. In a template with a binder as the source, the pair is open and has no functions. The template lists it like an open requirement. The instance projects both types. If they have become equal, as in `measure<Shape>(…)`, the interface value is there already and the operation becomes a plain transfer of its input. Otherwise the instance interns the closed pair. A bound may have generic methods or methods with `this` in their parameters. An interface with such a method cannot be the type of a value (CAP01), so no delivery needs an implementation for unknown arguments.

**Calls.** A call on a value with an interface type selects the member in its declaration and gets a `SlotTarget` with the position of the member. Its receiver is input zero. The call can fail and promises only what the signature of the interface says. Expand the component layouts of the substituted inputs and result before finishing the slot signature. `program/loans/promises` keeps this signature and its promises by interface and position. Publish the same contract on the requirement. A delivery supplies implementations only. If a requirement of a binder closes over an interface, its witness is that position and not a function. A closed body therefore has a function or a position for each requirement.

Example: `function pick(large: boolean): Shape { if (large) return new Tile(); return new UnitSquare(); }` builds two interface values with the deliveries (`Tile`, `Shape`) and (`UnitSquare`, `Shape`). `read(pick(true))` calls position 0 of `Shape`, which is `Tile.area`.

### Bound receivers

| Row | Contents |
| --- | --- |
| `RequirementTarget` | Head of the selected bound, owner, requirement, method arguments and projected signature. This target exists only inside a proof. |
| `EvaluationTarget` | Fragment and whether the answer is a function made by `code`. See [closed requests](#finding-closed-evaluation-requests). |

A closed body published to a target must contain neither open target. Check this while publishing each closed body. An unresolved target is a compiler error.

Keep the claim index alongside the recorded member evidence in the view supplied to body checking. The receiver's binder identifies a group of claims. For each claim, use its declared interface to look up the requested member. The projected signature already includes the binder as self and the arguments of that claim. The caller supplies only method arguments. A candidate retains the exact claim head and requirement declaration. Record the candidates as a range in the body rows, and discard the range on rollback. Each overload trial keeps its receiver and the head of its claim. Check the method arguments in each environment before comparing successes. Even equal projections of a member can impose different bounds on its method arguments.

Two successes count once if the declaration and projected signature before applying method arguments agree. Keep the first successful head. Distinct projections remain separate even when applying a type function makes their final inputs equal. A distinct declaration with an equally good parameter list remains a competing choice. Reading a required method as a value gives BODY05 at the member name with the requirement as the related site.

Store the requirement row with the other call targets. Member lookup takes the receiver including its expression and type. The body holds a range of these rows independently of the context that selected them.

Collect the origin promises of the projected signature with its receiver at input zero. Lower the selected method to a requirement target, without reserving a function for a declaration that has no body. In an instance, project the receiver and bound arguments through the enclosing and callable environments. Match the exact applied claim and ask the recorded evidence for its implementation. Reserve that method with the applied receiver and the projected method arguments. Retain the result slot and all supplied inputs. The closed effect solver sees an ordinary direct call.

## 7. Tests

- Wrong kind, shape, count, visibility, constructor and bound. Check KIND02–03, SIG03, BOUND01, FIELD02, BODY05 and CALL01–05 with primary and related sites.
- Exact, inclusion, tie, tradeoff, mixed kinds, static domain, moved constant, nested trials and delayed callable equations. Reverse declarations. Check CALL03, CALL04, CALL06, LOCAL01 and ARROW01.
- Operator on either side, repeated dimensions, a shared candidate and a compound place evaluated once. Check BODY02 on the result.
- Independent writes, refreshed facts, exiting paths, two dependent calls and a nonreturning choice. Assert all LOOP02 sites in order.
- The answers of an instance against typing: each program of the group once with a type parameter and once with the closed types written out. Compare the members at each test, the answers, the edges that run, and the results. They are equal, except in the programs with a way of a value that is listed above: these are marked, and run with each member to show that nothing takes the edge that is left out. Changes by a call with a loan, a captured place, a sequence, a hook, a wait, a slot in the next round and a new value after a move.
- An instance and the release of an open type (`failure/releases/open-releases`): every kind of operation in a handler that only such an error reaches, and the error through calls in both orders, over several functions, in a circle, through a bound, an interface value, an arrow and a task. Each runs with elements whose release throws and with numbers. `generics/instances/reads` has what the verification of an instance finds because nothing was left out before it.
- The same by results: a backend runs each generic function of the cases with chosen types, one of which has a release that throws, and the same function with these types written into its body. The comparison of the answers alone is not enough: it does not run anything, and none of its programs has a release that fails.
- Repeated and recursive instances, distinct owners, an unused invalid template, an expanding family at the limit, collapsed arms, newly known INDEX01, NUM04 and FIELD04 (an operation that the closed type does not have), CALL02 for a wrong length, ORIGIN02 and FINISH02.
- The closed program, and emitted JavaScript for distinct specializations, a constrained call, an interface loan and an owned receiver: results, effects, hooks and order.

## 8. Requests and claims

### Finding closed evaluation requests

| Owner | Responsibility |
| --- | --- |
| program/search/activations | Collect once, in an instance set of its own, what the group and the program will need, to find the closed keys that request a value |

The search runs if a generic function of the project has a request of its own. It is the ordinary collection of a program with a separate `Demand` that nobody keeps. The constants, the question and the ordinary definitions of the group are its roots, including unused definitions. It lowers each of them as usual, takes from each application only what it needs, and answers the claims of threads if the program will. So the calls, function values, requirements, deliveries and layouts come from the same code as in the program, and with the layouts the cleanup methods that only a release calls. A list of its own that follows calls would have to be kept equal to the collection, and each difference would be an internal error. For example, the hook of a `Box<3>` has a request with `N`, and no expression names the hook:

```ts
class Box<N extends comptime<int32>> { @drop end(this: mut<Box<N>>): void { this.note(comptime(N + 1)); } }
function use(): void { const box = new Box<3>(); }
```

A request has no answer yet, so a lowered body has an `EvaluationTarget` there, as in a proof. For each application the search takes the requests that its part of the template contains, then those inside of their operands, and reserves them in the order of the source, an inner request before the one around it. A request in a branch that the instance does not have is not asked. A proof alone cannot start a closed evaluation.

The instances of the search count from zero against the limit, so a family without an end stops it. They are not added to those of the group and the program, which pay for the same instances themselves. The ordinary definitions that are roots of the search do not count in it: there is a fixed number of them, and the program does not pay for those that nothing uses. Every other instance of the search is one of the group or of the program, so no project reaches the limit earlier. The ids of the search are not executable. It publishes nothing, and its bodies are dropped at once.

Reserve the projected result types in operand order. Expand each operand from its verified template and its own range, with the owner's applied key. A private reader copies the module value from its reserved position. A public reader installs the completed constant in the original result slot. Neither reader contains a call after substitution. An evaluation result promises no origin from inputs.

The instance walk receives an interface to projection, the argument ranges of the bound and the lookup of a proved implementation. Program supplies these from the completed headers and the current application. Only instances decides which target must be closed and in what order. A proof must not depend on the construction of a header table.

### Claim availability

A header input may call a constrained function before all declarations can be published. Ask the conformance pass to prove available claims when it can first see their signatures. It retains each answer. A failed claim stops the dependent request. The final pass covers any remaining claims.

At a completed call, project each bound of the callable in the receiver and callable environments. Match it against the supplied type's exact claims. If a claim is missing, report BOUND01 on the written type argument or the expression that inferred it and relate the head of the bound. A partial call still waiting for evidence cannot decide a bound that mentions the missing arguments.

## [9. Bounds of numeric types](details/05-numeric-bounds.md#9-bounds-of-numeric-types)

Use [finite coverage](details/05-numeric-bounds.md#coverage-of-an-open-call)
for ordinary overloads over scalar alternatives. Numeric operators and
literal conversion still require their normal domains.

### Closed aliases of a library

After the headers are complete, publish an exported type alias of a library root when its target is a closed type. An alias that [leads to an AST](22-ast.md#7-where-an-ast-can-be) stays available to Tsonic imports only. Use the resolved export, including a renamed or forwarded export. Keep the root, exported spelling, closed type and written origin. A type parameter still awaiting substitution gives no closed alias. An alias neither creates a new type nor causes an instance to be reached. The same closed type can have several names. Selection and native spelling follow [part 24](24-native-targets.md#15-public-type-names).

After the executable bodies and the private checks, complete the layouts of the aliases in `program/applications/entries`. Follow the ordinary field and interface member walk. Stop at a type with published evidence. Private checks publish none. Give each missing type, including each union arm, its layout and copy evidence once. An alias alone requests no cleanup plan, hook or callee. Only a use that needs the cleanup can bring the hook into the program ([part 3](03-ownership.md#publication-and-evidence)). For a class `Box<T>` with a drop hook, `export type A = Box<int32>` alone costs zero instances. An exported function that returns a new box still needs the hook, whether written before or after the alias.

## Required results

- A class can implement a generic requirement whose result becomes nullable after substitution, for example `next(): T | null` with `T = int32`.
- What a definition does only for some types is decided in the instance. With `const one = this.n / N` in the hook of `Box<N extends comptime<int32>>`, `Box<2>` is accepted and `Box<0>` is DROP03. The same holds for a method that a bound promises, for a test that the type answers and for the release of a `T`.
- A generic method can have a result such as `F<B>`, where `F` is a type parameter of its interface for a type constructor: `Box<B>` satisfies it with `F = Box`.
- A generic body is refused for an origin only where an application has one. In `next(step(value))` with `step: (x: T) => U` and `next: (y: owned<U>) => int32`, the body is valid. An application whose `U` is a view of `value` is ORIGIN02 at `step(value)`, related to `value` and to the application.
- A finding that depends on the type arguments is related to the application that names them, also if a generic function passes them on: with `g<N>` calling `f<N>`, it is `g<32>(1)`.
