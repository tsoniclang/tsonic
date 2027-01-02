# Generic definitions

[Output rule 62](output.md#generic-definitions-rule-62) · [Typed bodies](bodies.md) · [The LLD](../lld/program/targets/needs)

One generic function or class of the source is one generic function or class of the output. This page says how the compiler finds out what such a definition requires, how each target answers that, and which applications share a body.

## Order of the three levels

A target uses the first level that keeps the meaning.

| Level | Form                                                                          | Example for `R extends Rule`             |
| ----- | ----------------------------------------------------------------------------- | ---------------------------------------- |
| 1     | the generic form of the target language alone                                 | a bound: `where R : Rule<R>`, `R: Rule`  |
| 2     | one more compile-time parameter that carries a number, a type or an operation | a policy, a witness, `const HALF: usize` |
| 3     | one more body                                                                 | `outer_b` beside `outer`                 |

Use a native form whenever it preserves the language guarantees and meets the agreed performance limits. Before adding a parameter, both reviewers must examine the native alternatives and agree on evidence that none meets those conditions. Their agreement authorizes level 2. Level 3 also requires the project owner's explicit approval for each case. That level 1 fails is no evidence for level 3. Level 3 also needs the proof that a parameter fails and that a caller cannot pass it on. The evidence is a native program that the compiler of the target refuses, or one that it accepts and that breaks an obligation: the comparison of NaN, the lifetime of a loan, the handler of a failure, the order of ends. A difference in the value or the type of an argument alone is carried by a parameter.

The number of calls never changes a form. `f<T>` has the same head if the program applies it once or a hundred times.

Each generic class has one native class. Each function, method and arrow has one written body. No level 3 case has been approved. A future exception requires a design decision and evidence for that exact definition before implementation.

## Four steps with one owner each

| Step     | Owner  | Question                                                       |
| -------- | ------ | -------------------------------------------------------------- |
| Needs    | shared | What does this definition require of its parameters, and where |
| Answers  | target | On which level does the language express that                  |
| Carrying | shared | What does each caller supply, through all calls and recursion  |
| Groups   | shared | Which applications share one body, and what proves that body   |

Writers print the result. They do not ask again.

## Needs

A need is a fact about the source. It says what a definition does with its type parameters. There are eight facts.

| Fact       | The definition                                                                                                               | Example                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `Call`     | calls something with a parameter in it: a member of a bound, a function of the program, a native operation, a function value | `rule.keeps(n)`, `inner<R>(rule)`, `new Allocation<H, T>()`, `step(value)` |
| `Operate`  | applies an operator or a conversion to a value of a parameter                                                                | `a === b`, `a < b`, `a + b`, `float64(a)`                                  |
| `Copy` | asks for an implicit copy or an explicit clone, independently | `const b = a;` with a checked copy, or `a.clone()` |
| `End`      | ends such a value                                                                                                            | the old value in `map.set(key, value)`                                     |
| `Lend`     | takes, keeps or returns a loan of such a value, for reading or for changing                                                  | `get(key: K): borrow<V \| null>`                                           |
| `Constant` | uses a value known at compile time that depends on a parameter                                                               | `typeid<T>()`, `N / 2`                                                     |
| `Shape`    | writes a type with a parameter in it, also in a field, a head or a local                                                     | `F<T>`, `T[N]`, `T \| null`                                                |
| `Choice`   | keeps or drops statements by a compile-time test on a parameter                                                              | `if (has<Clone>(x))`                                                       |

An operation that can end an element has an `End` need on the open element type at its invocation, even when the collection is borrowed or the operation only ends elements on one path. This includes ending a block slot, clearing a list and reducing its length. Taking a value transfers it. It does not end the value. The invocation and the cleanup of the elements retain their separate failure and executor facts.

    function put<K, V>(rows: mut<Map<K, V>>, key: K, value: owned<V>): boolean {
        if (rows.last === key) { return false; }      // Operate, K
        rows.old = move(value);                       // End, V
        return true;
    }

A need has one identity: the definition, the fact and the subject. The subject is the type, number or target as the source writes it, with the parameters of this definition. Each need holds its sites in the order of the source. A site is an expression, a statement, a slot, a field or the head, and the arrow in which it stands. A site refers to what the checked body already records there: target, suppliers, origins, executor, waiting, failure and run-time checks. Nothing is inferred a second time.

A lexical overload preserves the ordered distinct scalar parameters from its checked call. Each input of the open signature, and its result, identifies the selector it repeats or is independent of those selectors. A selector can occur after a fixed input or at several positions. Read those positions before substitution. A call such as `choose(base(k), flag, base(k))` has one selector, even though it occurs twice. A call with distinct parameters `K` and `L` keeps both, including at `K = L = int32`. A loan changes how an argument is passed and leaves its selector unchanged.

For `Operate` the fact names the operator as checked in the source. An unsigned right shift can become an ordinary right shift for an unsigned type. That does not change the need. Wrapping addition and ordinary addition are different needs even where they use the same instruction.

The needs are read from the whole checked template. Calls do not change them. The order of extra parameters follows from the order of the needs, so the order of the input files has no influence.

Three more rules:

- `Copy` stands only where the checker selected a copy. That a value is owned is no evidence of one. At an explicit clone of an open subject the requirement belongs to the invocation. Its application can use a checked method or a direct copy of the same input. A converting operation remains separate. A class publishes the declaration of its checked clone operator independently of any open need. An explicit clone of that class, including a field of a structural clone, uses the same operator as a direct call. Publishing the declaration neither selects an application nor makes its body reachable.
- An end that has no work in any application needs no statement. The writer leaves it out. The head keeps its form.
- A need on a composed type is replaced by needs on its parts only if a supplier does the outer work as well. `Box<V>` can have a hook of its own. The end of `V[]` is the end of `V` and the walk over the elements in their order.

Three other questions have no fact of their own, because shared knows the answer already. That two parameters have the same type follows from the arguments of the call. Which body a call selects follows from the groups. Processor or graphics device stands with each application.

## Declared range

With a need, shared gives the range of its subject: everything that the declarations admit, not what the program passes today.

For `R extends Rule<int32>` the range has every implementation of `Rule` in the program and its libraries, used or not, native ones and conditional ones included. For a parameter without a bound it is every type. Unions, lists, function types and parameters that repeat keep their own shape.

A bounded range is `uniform` when it contains at least one admitted type and every such type answers every bound exactly once under its own declared bounds alone. An unrestricted range, a range with no proved answer, a further condition on an implementation or several possible answers make it nonuniform. Uniformity and the effects of the member are independent.

For a required member, `memberProved` says that at least one compatible implementation exists and each possible answer has a declared method for this slot. Count an implementation that can match after substitution, even with an open argument. A primitive, a missing method or an implementation with an undischarged condition gives no such proof. Two disjoint answers for `Rule<string>` and `Rule<int32>` can both supply the member of `Rule<T>`. This proves neither that a given receiver answers for arbitrary `T` nor that the target can express both implementations together.

For a call of a member the range also has the contract of all its implementations together:

- From the declarations: the mode of the receiver and of each input, and whether the result borrows from the receiver or an input keeps it. Every implementation has to agree with the declared signature, so these are the same for all.
- From what the checker proved about each implementation as it is declared, before any application: failure, waiting and the executor. Each is `never`, `always` or `differs`. Whether a call uses an implementation has no influence, so one more call never changes the contract. An effect that depends on a type argument `differs`. The exact effects of each application stay with its calls.

An `End` has one owned input, no result loan and no wait. Its failure and executor requirements belong to the declared subject at its owner. A parameter with no proof excluding an effect says `differs` even if every selected argument is a number. An end proved free of the effect says `never`. Include every admitted alternative even when it is unused. An aggregate joins the ends of its owned parts and its own hook. Substitute a class's declared arguments in its fields. A loan does not end its referent. Recursion or a missing proof cannot by itself establish absence of an effect.

The range names declarations of the source and no ability of a target.

## Answers

The target answers each pair of need and range once:

    type Answer = Native | Parameter;

- `Native`: level 1.
- `Parameter(rule)`: level 2. The rule says why level 1 fails.

A rule is the name of a heading in the design of the target. Under the heading stand the reason, the native program, what the compiler says to it, and the agreement. Each target has one table of its rules. The architecture test compares the table with the headings in both directions. The compiler itself contains no list of permitted exceptions.

The final architecture check accounts for the output of each target by source definition. Count a method or a nested arrow at its own definition. Follow source work into helpers and wrappers. Two different definitions can happen to produce identical code.

- For every extra compile-time parameter, including one carried through a caller, trace the requirement to a level 2 row in the target's table. The row names the rule, the evidence program, the result that rules out a native solution and both reviewers' agreement.
- Match the written definitions and emitted source bodies in both directions. Each group has exactly one body implementing its source work. Each division requires evidence for both rules, both reviews and an approval in the target design naming the exact definition and the two differing answers, the date and Jeswin's words. A change to that definition invalidates the approval. An approval for one case cannot justify another.
- Fail on a missing or stale record, an extra parameter without a rule, a missing body or an extra body, including one inside a wrapper. Test each failure by introducing it deliberately. There are currently no approved level 3 cases.

An answer depends on the need and its range and on nothing else. It never depends on a name, on a library, on a count or on the applications that the program has.

A target can need the same mechanism as another target for its own reason. Each answers for itself, and shared compares nothing between targets.

## Carrying needs to the callers

A field or union arm may require an operation to implement a conditional copy or end of its owner.
Keep that requirement even when a body only names the owner. Mark a copy or end as `fieldOnly` while
all its paths come from such fields or arms. Using a type or passing a loan leaves this fact intact.
Performing the operation, including through a callee or an implementation selected for a member,
makes the corresponding field requirements actual uses. A body that needs an operation on a type
parameter also needs its parts when a caller supplies a composite type. One actual use suffices.
Keep implicit copying distinct from an explicit clone. Keep the same head positions, ranges and
suppliers when the fact changes and revisit the callers. This distinction says nothing about whether
the representation itself needs a bound. A target must still meet its type and destruction rules.

An answer `Native` or `Parameter` leaves a requirement on the definition: a bound or an extra parameter. A caller with an open argument has to have the requirement too.

    function inner<R extends Rule<int32>>(rule: R, n: int32): boolean { return rule.keeps(n); }
    function outer<R extends Rule<int32>>(rule: R, n: int32): boolean { return inner<R>(rule, n); }
    outer<Above>(above, 1);

`inner` requires `keeps` of `R`. The call in `outer` passes the open `R` of `outer`, so `outer` requires `keeps` too. The last line passes `Above`, which is closed. It supplies the member and nobody requires anything further.

1. Every definition starts with the requirements of its own needs. A native type with no declaration of its own can still require a bound on an argument. Ask the target what it takes to supply that shape. An empty answer adds no requirements. An application with a declaration carries the requirements of that declaration through its arguments, including when nested inside another shape.
2. For each call, take the requirements of the called definition and the arguments of this call.
3. A closed argument ends the work. The call records the supplier.
4. A bare parameter of the caller passes the same requirement directly. For a composed argument shared resolves the declared implementation of a member or an author-written copy or end. It substitutes the requirements of that definition in head order. The target names the form and any parts its own work adds. Put those additional parts last. Keep the first occurrence of each equal part after substitution.
5. A definition with a new requirement puts all its callers on the list of work again.

An implementation can itself require another implementation. For example, `Wrap<K, R>.keeps` can call `R.keeps`. Supplying `keeps` for `Wrap<K, Wrap<K, R>>` builds two wrappers around the requirement on `R`. The target receives the identity of the original need so that it can refer to it in a part. It never searches for that identity or reads a method body to reconstruct requirements.

A language identifies a part by position in the outer term. Shared substitutes the arguments and interns the part. A whole-term request passes the subject itself to the caller and is invalid on a growing chain. A language can prefer to place a requirement on the class. Shared does so only when the class supplies all the parameters it needs. A method whose own parameters are needed keeps its requirement.

A supplier that names a class carries the requirements of writing that class even when no other use names it. Order these requirements before those of its member or hook. In `Box<V>[]` the supplier of the list uses the supplier of its element at position zero. Shared forms `Box<V>` with the actual argument for `V`.

**Writing a type.** A `Shape` that uses a class, named record or union carries the requirements placed on that declaration. Substitute the arguments of the written type and record each supplier at the site in the same way as for a call. Follow nested applications as well. Identify a call by its written body, its need and its site. Identify a written type by its enclosing definition and term, with no enclosing definition for a closed term. Keep the subject of each constructed supplier together with its parts, even when it is a remapped term. If the need does not occur there, report an internal error. An empty supplier list is valid for a use with no requirements. A requirement of a method stays with the method. The answer to `Shape` itself can be native.

    class Box<T> { value: T; }
    function show<T>(box: borrow<Box<T>>): void {}

If writing `Box<T>` requires an operation on `T`, the input of `show` needs that operation even though its body never reads `value`. A runtime type with no such declaration has only the needs of its own use.

**Writing a shape.** A type use has suppliers just as a call does. For a parameterized shape begin with the term at the definition, even when it is nested. A part that names the entire term is a direct requirement. Descend into a part that names an argument. For `T[][]` one target can require only the storage policy of `T`. A native shape still carries the requirements of its named declaration.

**Equal requirements.** An equal subject, bound and operation occupy one place in the head. If either use requires an explicit parameter, keep the parameter and its justification. Revisit every reader of a strengthened head. Preserve distinct positions at a call even when they name the same argument.

**Reading substitutions.** Intern the parts of each published remapping before the writer reads it. A nested type and its enclosing declaration identify its suppliers just as for a direct term. Reading the substituted parts never extends the table.

**Repeated parameters.** Requirements belong to subjects and supplies belong to individual uses. If `outer<A, B>` calls `inner<A>(a)` and `inner<B>(b)`, the one requirement of `inner` gives `outer` two. If both calls pass `A`, `outer` has one requirement and both calls name it as their supplier. Each call keeps its own record of suppliers in the order of the source.

**No growing types.** Carrying forms no new type. The subject in the caller is a term that the caller writes itself, or a remapped term: the term of the called definition and, for each parameter in it, what stands there in the caller. Two remapped terms are the same if the term and the arguments are the same. A function `swap<N, M>` that needs `N / 2` and calls `swap<M, N>` has two requirements, for `N / 2` and for `M / 2`. The next call leads back to the first, so the work ends.

`f<T>` may call `f<List<T>>`. The end of `List<T>` is supplied from the end of `T`, which `f` has already, so nothing new arises. A length has no such supplier in a language that cannot calculate with numbers in a type. In the following function `(N - 1) / 2` cannot be made from `N / 2`:

    function f<N extends comptime<uint32>>(): uint32 {
        if (N > 0) { const half = new uint32[N / 2](); return half.len() + f<N - 1>(); }
        return 0;
    }

First replace the terms and bring equal ones together. Only then a subject can grow: the same argument of the same call stands inside itself, as in `(N - 1) - 1`. Carrying stops there and asks the target for a supply that names only terms of the caller. That this chain stops is no proof that a parameter fails. The number of requirements is bounded by the needs and the calls of the program, and the work ends.

**A call that one application does not reach.** With `N = 0` the call above never runs, and the program has no application of `f` for the number below zero. Carrying follows only calls that an application reaches. The written call still has all its suppliers, formed from the terms of the caller alone, because its text is the same for every application and an ordinary `if` of the target checks both sides. That holds also for a call that no application reaches. If the target cannot form a supplier there, it has to answer that need in another way. It never prints an argument of another call or a made-up one. Some languages expand each call that they see and would never come to an end here. The range says so (`expands`), and the target answers for it like for any other need.

**Carried contracts.** When a requirement names a member of a bound, carry its contract together with its subject. Apply the same simultaneous substitution to both. The pair and the member identify the obligation. For example, substituting `S, V` for `R, K` in `R extends Rule<K>` carries `S` with `Rule<V>`. A contract may itself need a remapping. Neither the closed receiver nor the member name identifies that contract.

**Receiver modes.** The declared callable stores the receiver mode separately from the function type. A declared call reads that mode for the receiver and reads ordinary arguments starting at zero in the signature. This also applies to a call through an interface requirement.

**Receiver names.** An own parameter occurring directly as a single argument of the enclosing class in the method receiver renames the corresponding class parameter. Use that identity in the body, contract and head. A repeated parameter constrains two arguments and a compound argument constrains the shape. Neither is a simple renaming. Place a requirement on the class only if the entire subject and contract fit there.

**Declared fields.** A checked class supplies field declarations in source order independently of closed layouts. A side retained only by the written proof can require such a class. Use the open types, access and names of those fields. Structural records supply their own names, types and access. Reading a declaration never requests an application.

**Place.** Each requirement has its own place, the definition or its class. What the fields, the native end and the written type of a class need belongs to the class. What one method uses belongs to the method where the language allows it. The place follows from the declaration, never from the number of uses.

**New parts.** A target can name the copy or the end of an argument when explaining its implementation of a composed operation. If this introduces a new fact, assign its identity after the declared needs. Preserve the source site that asked for it. Each such fact has a declared range and a language answer like any other. A writer reads the fact by its id in the completed requirements.

**Generic members.** A requirement on the method's own parameters belongs on the method. Express each implementation's requirements on these parameters in terms of the declared member's parameters. Carry their union in declaration order. Requirements on the receiver alone belong to its supplier.

A closed function may have no written caller. Exports, function values, driver callbacks and interface dispatch still require its suppliers. Associate one ordered list with the selected application. Use the same substitution and construction rules as for a closed type. Keep requirements of the enclosing class on that type. A generated call must never have to infer the substitution from the closed signature.

## Groups

One group contains every application of a definition. Its first member names the group. Identify an arrow by the path within its enclosing definition. The group never chooses the body of a convenient application.

A `Choice` is one question on the observed value. Equal predicates or equal lists of nominal alternatives on the same subject share a question. Keep every site. Evaluate the operand once. The answer for a particular application may be a constant or a tag test with the exact alternatives selected by verification. Only the tested place gains the right, on its true edge, until invalidated. A second value of the same type gains no right. The two sides keep their own loans, moves and ends.

**Members shared by questions.** The target states which needs use a member and which of those use a bound. Shared numbers the distinct questions in order of first occurrence. The identity of a question comes from the declared interface member, the operation and the role of its second operand, the complete test, the lexical overload and its signature, or the request for type identity. A name is only a spelling suggestion. Keep every need, its range and its sites. A bound and a function can both use one question.

For each question, list the distinct reached answers in their original supply order. Retain the subject and the full substituted contract, including a varying test pattern on a fixed subject. Point to the checked supply. List the declared implementations of a bound separately in declaration order, including unused and library declarations. The target chooses native spelling and grouping of its declarations. It cannot select an implementation or infer coverage from the list of callers.

**Answers for a type and a place.** The supplier of a `Choice` answers the question on the entire closed type. An earlier test can narrow one occurrence without changing this answer. When the place has already been narrowed, selection keeps the partition before narrowing alongside the local answer. Equal closed keys have the same Boolean answer or the same ordered alternatives, independently of the order of callers. The site reader uses the local proof. The supplier reader uses the full partition. An excluded occurrence supplies neither, and a reached occurrence takes precedence over exclusions.

A supplier may be `Unreachable` only where the application's checked path excludes the site. Identify that site and keep the substituted subject and bound in the caller’s terms. A closed supplier can rely on exclusion only if every use of that same term, need and contract is excluded. Absence of a supplier or failure to find a correspondence proves nothing.

All else must agree without a division. At each site compare the target, its suppliers, its modes, its waiting, its domain and the order of the ends. A site with a need may differ in what the need carries: the implementation, the value, the type, whether the end has work or can fail. A difference in another property of the same site is not covered. A witness for a member does not explain a different order of ends.

The success edge of each end and both successors of each guard determine the order within a cleanup plan. Row numbers have no execution semantics. Compare these edges and their common continuation after projecting out work absent from the application. A failed end must reach the corresponding residual departure.

If two applications differ at a site and nothing covers the difference, the compiler stops with an internal error that names the definition, both applications and the site. It neither adds a body nor picks one. This is a gap in the list of facts and never a rule about the source.

Two calls of a native operation are the same native link if they use the same declaration, overload, open signature, modes, origins, effects and safety contract. Shared proposes one representative for each such class and for each answer to the question whether the call takes the executor. The target says for which operations its own declaration is one and the same for all arguments. Compare each application with every class that exists, never only with the first application. What an argument alone decides, such as whether the end of a returned `T` can fail, separates nothing. An operation that does not call back (`reenters: false`) and that keeps an owned input neither runs nor ends this input.

A call of a function value is the same call if the suppliers and the position of its type are the same. A parameter inside the type of the function value is a need `Shape`, and a call of it is a need `Call`.

A loan that a native operation projects into its result or retains keeps the obligations of its suppliers. They are part of the site.

## The proof of a shared body

Check the whole open definition under the evidence of each feasible edge. Retain this proof for writing. Verify each selected application with its own decisions and use that evidence for coverage. An application gains no new operation, supplier or demand by sharing a written body.

**Which proof supplies the evidence.** The final assembly owns two tables of applications until verification ends. One holds the applications of the program. The other holds every generic definition after evaluation, including the definitions with no closed application. Read an open body only with this second table and the effects and constants of its own proof. A position in one table has no meaning in the other. Neither table is part of a written definition. Seal the final group when the definitions have been checked. An auxiliary proof requested while collecting the program has its own demand. It cannot provide a root or change the group used to publish a definition.

**What the joined body keeps.** Keep both feasible alternatives in the whole checked template. An ordinary condition on a number stays, with both sides:

    function side<N extends comptime<uint32>>(): uint32 { if (N > 4) { return 1; } return 2; }

[The language](../../../../docs/language/GENERICS.md) checks both sides of `if (N > 4)` for every `N`, so both can stand in the joined body. A side excluded by a choice stays excluded in that application. The closed body of `side<8>` keeps one side as before. It remains the evidence for what this application calls, how it can fail and what the program has to contain. A call in the side that `side<8>` does not reach requests no application.

**Application indices.** Index selected bodies once by the identity of the common proof. The same index supplies the body membership, the joined demands and the application evidence. The first member names a group. It supplies no default facts at positions removed from its body. Join the executor and failure demand over the members. Carry the exact callback obligations of all reached applications at their original call.

**Evaluated values.** A written `comptime` value has one identity at its evaluation site, an open result type and the free parameters of its verified operand. Type and number parameters both count. Follow the operand's tests, static values, types, callees' actual arguments and nested evaluations. An empty list means one fixed value. Reads of a stored result keep the original evaluation.

For each selected application give those parameters' closed arguments in the same order and the checked constant with its closed type, or the specific site that verification excluded. Equal tuples must give equal typed constants. Missing evidence for a reachable value is an error. A branch using this result remains in the one body and tests the supplied value. No target infers inputs from variation among examples.

Carry the evaluation site and its ordered arguments together wherever a definition requires that evaluation. Apply the same mapping as for the individual inputs, including the receiver's parameters. Keep repeated arguments and fixed positions. A definition has one such requirement for each distinct site and tuple with an open argument. A closed tuple uses its checked value. The individual input needs remain available independently. The same limits on growing substitutions apply to both forms.

**Source operations.** A written calculation retains its own operator, ordered operands and computation point. Its numeric domain belongs to the supplied operation. A call through a bound or a declaration without a selected callee keeps its checked declaration key and signature. A symbolic id is local to its proof. It cannot index the application's routines, slots, operations or constants. Match every application through the same path and original occurrence before reading its effects. A side with no selected occurrence uses the declaration proof.

**What is joined.** For each property take what the most demanding member needs:

| Property                   | States, the last one demands most           |
| -------------------------- | ------------------------------------------- |
| end of an open slot        | no work, an end, an end that can fail       |
| invocation, including a direct generic call | cannot fail, can fail. The same for waiting |
| end of elements removed by a call | cannot fail, can fail, independently of failure of the invocation |
| run-time check             | proven, only in tests, always               |
| condition on a number      | known, open                                 |

`rows[i]` in `read<N>(rows: int32[N], i: uint32)` is checked for every `N`. `rows[5]` is proven for `N = 8`, and `read<4>` is an error of the source. So a check differs only where a number proves it for one application and not for another. The state does not depend on the profile of the build.

A side that no member reaches stays in the written body, so its calls and arrows need a proof as well. For such a call use what the checker proved about the called definition before any application. This requests no application of it.

The body with these marks is then verified as a whole by the ordinary checker, and so is every arrow in it. The marks are the question and not the proof. An arrow is named by its path in the template, because its number changes when a side is removed. Each application maps the path to its own arrow, if it has one.

**What each application shows.** Shared keeps a table for each application: for every site and every property of the joined body, what this application does there. An end without work is supplied by an operation that does nothing. A side is recorded as not reached only if the number or the choice of this application dropped it. A need covers a difference only together with the supplier that the callers pass for it. The order of the ends, the continuation after a failure and the modes must be those of the application. Only an application with a complete table may use the body. Sites are named by their place in the source and the step at that place, because the numbers of operations change when a template is filled in.

If the closed body of one application has every site, and its checks, effects and mapping agree with the joined ones, it is the proof and nothing is verified twice. That holds for most functions without a number and without an end.

**Borrowed unions.** The written union keeps its open alternatives. For a binding or result combine the possible origins of its tag and the escape obligation across the applications that reach it. A missing source cannot establish that a whole union was supplied. Keep distinct narrower source types as evidence for storage bounds only. They do not replace an open alternative.

**One body for the writer.** A writer reads this body for a function and for each of its arrows. It cannot reach the closed body of one application through the definition. A caller outside the group keeps the effects of the application that it calls: a call that cannot fail stays one that cannot fail, also if the shared body has a handler for another application.

For one need at one site the writer can ask for the bound policy, the selected fault and whether a failure is possible. Shared reads this from the coverage table. A site dropped by this application has no answer. A present site with no check has an answer. A missing row, an application outside the group or a need absent at this site is an internal error.

The application is the enclosing function instance, even for an arrow. Without an application the answer is the strictest one required by the checked declaration, including domains for which there is no caller. A writer can use one check where the answers agree. The continuation always comes from the written event. These facts never take part in the target's answer to a need.

For a range of removed elements, keep the verified failure route separate from the selected failure
of the range. A written body has the union of the release effects of the closed members at this source
phase. A failing member retains the route even when the first member is total. If all are total, omit
the route. Keep a growth clone's invocation failure independent of the end of the removed elements.
A selected failure requires a possible failure in the proof. A written range with selected applications
must have a corresponding checked range. Missing correspondence is an internal error.
Verification without a selection retains its conservative answer.

The invocation graph already connects each released element to its caller. Selection propagates
executor demand over those edges and the written head joins that demand across its members.
An element end does not suspend the caller. Waiting is determined by the selected routine form and
its suspension sites. Starting a task in a hook can require an executor without adding a wait.

## What a writer reads

The publication owns the ordered requirements and end effects of each written group. Reading a definition pairs these rows with the selected body for the lifetime of the publication. The body and its proof have one owner.

Read the same declared range that supplied the answer. Shared also lists each distinct combination of outer term, supplied need and substituted contract, in order of first use, with its construction form if any. For a need excluded at every use retain the checked exclusion. A reached use takes precedence. A supplied member names its selected written method or external link. No call identity is manufactured for a site that no application reaches. A writer can name a complete supplier before the first use of its type without rescanning bodies.

| Read                          | Content                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `definition.requirements`     | the requirements in order, each with need, answer and place                                                                                |
| `definition.body`             | the joined body, and that of each arrow                                                                                                    |
| `definition.form(need, site)` | how this need is written at this site: as the language writes it, through a requirement or as a fixed value. A site can have several needs |
| `definition.supply(ref)`      | for a call: the supplier of each requirement of the called definition, in the order of its requirements                                    |

A supplier is a requirement of the caller, a closed argument, or a form that the target builds from several suppliers. The value is fixed if all applications of this body agree on it. An end without work in an application needs no test, no allocation and no failure route at its caller. A static error type such as `Infallible` can say so.

## Types of the written definition

Keep the type before substitution at each position. In `pair<A, B>(a: A, b: B)` both arguments can be text, and looking up the closed type cannot tell which parameter stands on `b`. A written field, slot, result or expression has its open type. A selected application records its corresponding closed type only at a reached position. Read the need for cleanup, failure and the executor by binding in the written body. Two bindings of the same open type can have different ends.

An open field can contain a union. Compare the complete unions. Pair identical alternatives first, then pair nominal declarations unique on both remaining sides. A single remaining pair is determined by elimination, including the payload in `T | Bad` as well as `T | null`. Check every pair structurally with the same variable bindings. Never infer a permutation between indistinguishable alternatives from their positions. The number of a closed type orders one union only, and two such orders need not agree. Match the inputs and the result of a function type by position when qualifiers, access and origins are equal: `{ finish: () => T }` is one record for every `T`. Where two alternatives become one for some argument, record it at the site. It is a need `Shape` and divides no class.

The stored loan positions that a class declares have the same count and order in every application. A loan inside a type argument travels with that argument and adds no position to the class. A wrapper at an entry is no second body if it only adapts the inputs and the result and calls the definition once.

## Cost

Needs are read once for each definition. Carrying revisits a call or a written type when its declaration gains a requirement. Its work is proportional to the requirements passed at those uses. Verification does one more pass over the sites of each joined body and its arrows, once for each definition, never for each caller. Fewer bodies then pass through selection, writing and the native compiler.
