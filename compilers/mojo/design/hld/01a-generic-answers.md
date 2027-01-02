# 1a. Answers for generic definitions

Shared says what a generic definition requires ([Generic definitions](../../../shared/design/hld/definitions.md)). This page says how Mojo expresses each requirement. [Native generic declarations](01-output.md#native-generic-declarations) describes the structs and functions that result.

## The answers

| Need | Range | Answer |
|---|---|---|
| `Call` of a bound member | only own classes | native: [a trait](#a-member-that-own-classes-answer) |
| `Call` of a bound member | a number, a text, a list, a native type or a function value is in it | native: [one function for all types](#an-operation-that-every-type-answers) |
| `Call` of a declared function | one body | native: the arguments and the requirements go on |
| `Call` of a declared function | several bodies | native: [one function for all types](#an-operation-that-every-type-answers) |
| `Call` of a native operation | | native: the operation, or one function for all types if the operations differ |
| `Call` of a function value | | native: [the trait of its form](#a-type-whose-struct-belongs-to-one-closed-type) |
| `Operate`: `===` | | native: `sameany` |
| `Operate`: arithmetic, order | only numbers | native: [the trait `Number`](#numbers) |
| `Operate`: conversion, checked arithmetic | only numbers | native: one function for all types |
| `Copy` | | native: `copyany` |
| `End` | | native: [`end`](#the-end-of-a-value-of-a-parameter-type) |
| `Lend` | | native: `ReadOf[T, o]`, `Pointer[T, o]`, each with its own origin |
| `Lend` | a change through a loan whose struct can also have a read-only origin | native: [a place whose access is asserted](#a-change-beside-a-read-only-loan) |
| `Constant` | a number or a flag, also in a term such as `N / 2` or `N - 1` | native: a value parameter |
| `Constant` | `typeid<T>()` | native: one function for all types |
| `Shape` | `T \| null`, `T[N]`, a class with arguments | native |
| `Shape` | a function type, an interface value, a union without a family | native: [an alias that chooses the struct](#a-type-whose-struct-belongs-to-one-closed-type) |
| `Shape` | `F<T>` | native: [a trait with a generic member type](#a-type-function) |
| `Shape`, `Lend` | `T` stands for a union with a view | native: [the trait `Lent`](#a-parameter-that-stands-for-a-union) |
| `Choice` | | native: [one function for the test and one for the value behind it](#a-test-of-a-type-parameter) |

The range decides and not the program. An interface that a number of any library answers takes the second row also if no call passes a number.

## A member that own classes answer

    interface Rule { keeps(n: int32): boolean; raise(this: mut<this>): void; }
    function ask<R extends Rule>(rule: mut<R>, n: int32): boolean { rule.raise(); return rule.keeps(n); }

    trait Rule:
        def keeps(self, n: Int32) -> Bool: ...
        def raise_(mut self): ...

    def ask[R: Rule](mut rule: R, n: Int32) -> Bool:
        rule.raise_()
        return rule.keeps(n)

**An interface with parameters.** The parameters of the interface stand on the method of its trait, whatever the classes are. A Mojo struct has one value for each member type of a trait, so `Keep<int32>` and `Keep<string>` of one class could not be two conformances with member types (`twice`). The struct has the method of the trait beside the one of its class, under the same name, and chooses among the answers that its class declares:

    interface Rule<K, V> { keep(item: K): V; }
    class Wrap<T> implements Rule<T, int32> { keep(item: T): int32 { … } }

    trait Rule:
        def keep[K: Movable, V: Movable, o: ImmOrigin = ImmStaticOrigin](self, item: ReadOf[K, o]) -> V: ...

    struct Wrap[T: Movable & Deinitable](Movable, Rule):
        def keep[o: ImmOrigin = ImmStaticOrigin](self, item: ReadOf[Self.T, o]) -> Int32: ...
        def keep[K: Movable, V: Movable, o: ImmOrigin = ImmStaticOrigin](self, item: ReadOf[K, o]) -> V:
            comptime assert K == Self.T and V == Int32, "Wrap answers Rule<T, int32>"
            return rebind_var[V](self.keep[o](rebind[ReadOf[Self.T, o]](item)))

A class with several answers has one branch for each of them. Mojo decides all of it while it compiles. A closed caller finds the method of the class, because that one has no parameters to choose. A body with parameters names them: `rule.keep[Self.K, Self.V](key)`. Evidence: `trait_parameters`.

## An operation that every type answers

`Int32` is a name for `SIMD[DType.int32, 1]`, so all numbers would share one extension, and a text is lent as a `StringSpan`. So a range with such types has one native function for the member. It chooses by the type while Mojo compiles:

    def keeps[E: Raised, R: Movable, o: ImmOrigin = ImmStaticOrigin](rule: ReadOf[R, o], n: Int32) raises E -> Bool:
        comptime if conforms_to(R, Rule):
            return rebind[downcast[R, Rule]](rule).keeps[E](n)
        elif R == String:
            comptime assert E == Failure, "keeps of a text can fail"
            try:
                return keeps_string(rebind[StringSpan[o]](rule), n)
            except error:
                raise raised[E](error^)
        elif R == Int32:
            return keeps_int32(rebind[Int32](rule), n)
        else:
            comptime assert False, "keeps has no answer for this type"

- Own classes answer through the trait, in the first branch. This includes a generic class and one with loans, whose origins no comparison could name.
- Every other combination of types that the program asks for has one branch, in the order of the types. A branch tests each parameter of the signature, so `merge<R, K>` tests `R` and `K`. An interface that no such type is asked for has no function.
- The last branch is tested like the others. Behind it stands a check that refuses the build. No type falls through to a wrong answer.
- A branch whose function can fail converts its error. It states that with a check of `E`. If shared had called such an edge total, Mojo would refuse the build there. A total branch serves every `E`.
- A native view with an origin of its own, as an argument, gets the trait by an extension in the runtime.

The generic bodies stay as they are when a type is added. Only this function gets a branch. It is one function for each member, and it holds no work of the program beside the call. A closed caller calls the selected function directly.

Evidence: `chooser_total`, `chooser_result`, `chooser_pair`, `identity_choice`, and the two refused builds `chooser_gap` and `chooser_unproved`.

## Numbers

    trait Number(ImplicitlyCopyable, Deinitable):
        def __add__(self, other: Self) -> Self: ...
        def __lt__(self, other: Self) -> Bool: ...
    __extension SIMD(Number):
        pass

The runtime declares this once. Where the parameter has no such bound, as the `K` of a class, the body uses `downcast[K, Number]`. The operators of `SIMD` wrap, as the source asks of `wrapping`. A checked operation has a result with a failure and is a function for all types. Evidence: `arithmetic`.

## A type function

    class Tag<F extends typefn<1>> { readonly item: F<int32>; }

    trait Family:
        comptime Of[T: Copyable & Deinitable]: Movable & Deinitable
    struct ListFamily(Family):
        comptime Of[T: Copyable & Deinitable] = List[T]
    struct Tag[F: Family](Movable):
        var item: Self.F.Of[Int32]

The parameter is that of the source, so nothing is added. The bounds are those that the declaration of `F` and its uses require. An atomic word and another type chosen by a type are member types in the same way. Evidence: `family`. The direct form `F: def[T: …] thin -> Movable` is refused (`family_param`).

## A type whose struct belongs to one closed type

Mojo writes one struct for each closed function type, for each closed interface value, for each synchronous sequence and for each union whose alternatives do not decide the parameters. `(item: int32) => string` can be a number, and `(item: string) => int32` a number with an object for its captures. A body with parameters names such a type by an alias that chooses the struct:

    function map<T, U extends Copy>(items: T[], f: (item: T) => U): U[] { … out.push(f(item)); … }
    class Jobs<T, U> { readonly f: (item: T) => U; }

    trait Calls_1(Movable):
        def callany[E: Raised, T: Movable, U: Movable, o: ImmOrigin = ImmStaticOrigin](self, item: ReadOf[T, o]) raises E -> U: ...

    comptime ItemToResult[T: Movable, U: Movable, o: ImmOrigin]: Calls_1 = Int32ToString if T == Int32 and U == String else StringToInt32[o]

    def map[E: Raised, T: Movable, U: Movable, o: ImmOrigin](items: List[T], f: ItemToResult[T, U, o]) raises E -> List[U]:
        … out.append(f.callany[E, T, U](lendany(items[i])))

    struct Jobs[T: Movable, U: Movable, origin_r: ImmOrigin](Movable, not Deinitable):
        var f: ItemToResult[Self.T, Self.U, Self.origin_r]

- The alias has one branch for each closed type that an application gives, in the order of the types, and the last one has no test. Its parameters are those of the term, then the origins that any of the structs has. Two terms that differ only in the names of their parameters have one alias, if the parameters have the same bounds. [The executor of a body](#the-executor-of-a-body-that-only-some-applications-need) says why the bounds count. Where the type of a closed argument has a loan inside an application, its caller writes `rebind_var[ItemToResult[…]](f)`.
- Mojo folds the alias before it checks a call or the fields of a struct. A closed caller hands on its struct, and the same body works with a number and with a loan. An input, a field, a binding and a result have this one form.
- **Calls.** The bound of the alias is the trait of the form of inputs: their number, their modes and whether the executor is one of them. Every struct of a function type that such an alias can choose implements `callany`. It checks its own types with `comptime assert` and calls its ordinary `call`. A call of a closed function value is unchanged.
- **Interface values.** The bound is the trait of the interface, as for a [member that own classes answer](#a-member-that-own-classes-answer).
- **Unions.** A test and the value behind it go through [the functions for a test](#a-test-of-a-type-parameter), and a loan is `ReadOf`.
- An end goes through `end`, as for any type that the application gives.
- `layout/generic/terms.ts` collects these types. It reads each term with parameters in the written bodies and heads, and for each application the closed type that shared supplies for it. `emit/types/terms.ts` writes the aliases, the traits and `callany` into the module of the shared types.

Nothing is passed beside the parameters of the source, and no function stands twice. Evidence: `function_alias`, with a function without captures, one with a loan that can fail, and one in a field of a class. An input that names only the trait (`calls_some`) would work for a function alone and not for a field.

## A change beside a read-only loan

A struct can have a loan whose access is open: one application changes through it, another one only reads. Mojo checks the member before it knows the access, so it refuses a write through this loan, also under a `where` or a `comptime if` (`pair_conforms`, `pair_guard`). The member states at compile time that the access allows a change, and takes the place with it:

    def update(mut self):
        comptime assert Self.a.mut, "update changes through the first loan"
        mark(rebind[Pointer[Count, HookOrigin[Self.a].value]](self.to)[], self.by[])

A struct whose loan only reads cannot be built with a call of this member, and all its other members stay usable. The assertion stands in the member itself, before the place. Without it Mojo accepts a loan that only reads: `rebind` does not compare the access (`pair_rebind_wrong`), and `HookOrigin[Self.a]().value` inside a type does not run the check of its constructor (`wrong`). What counts is the access of the place that the member writes. Another loan of the same struct that is only read changes nothing, and two loans that both change each have their own origin. Evidence: `pair_member`, `ok_assert` and the refused builds `pair_member_wrong` and `wrong_assert`.

## A test of a type parameter

    function size<T extends string | int32 | TextOrRow>(value: T): uint32 { return is<string>(value) ? value.byteCount() : 0; }

The body is one. It asks a function for the test, and another one for the value behind a test that holds. Both choose by the type while Mojo compiles:

    def is_text[T: AnyType, //](value: T) -> Bool:
        comptime if T == String:
            return True
        elif T == TextOrRow:
            return rebind[TextOrRow](value).tag == 1
        elif T == Int32:
            return False
        else:
            comptime assert False, "no test for this type"

    def as_text[T: AnyType, //](ref value: T) -> ref [value] String:
        comptime if T == String:
            return rebind[String](value)
        elif T == TextOrRow:
            return unionarm[String](rebind[TextOrRow](value).words)
        else:
            abort()

- A union of the program that can hold the tested type reads its tag. Every other type answers with a constant, and the native compiler drops a side.
- Every type that the program gives for `T` has one branch. A type without one stops the build (`choice_gap`).
- On the host a union is a `Variant`. Its test is `payload.isa[String]()`. Mojo gives the content of a `Variant` an origin of its own, and the result of `as_text` has the origin of the whole value. Therefore `as_text` itself casts the place to the origin and the access of its own input, as `unionarm` does for the words of a device. There is no general helper for the cast. It is sound because the loan covers the whole union: nothing can replace the content while the loan lives.
- `as_text` is called only behind the test. Its last branch belongs to types for which the test is always `False`.
- A test for an ability of the type, such as `T implements Copy`, needs no function: `comptime if conforms_to(T, Copyable)`, and inside it `rebind[downcast[T, Copyable]](x)`.

Evidence: `choice_union`, `choice_variant` with the two layouts of the runtime, `choice_readonly`, `choice_gap`, and `choice` in the evidence of the shared design.

## One body for a declaration

A declaration has one body in Mojo, with the parameters of its source. Its text follows the declared types alone. The application from which the body is read decides nothing: no closed type, no count of applications and no order enters. Every place of a body has one form:

| Place | Declared type | Form |
|---|---|---|
| owned binding, field, temporary, saved value | `T`, `T \| null`, `T[]`, `Row<T>` | `T`, `Maybe[T]`, `List[T]`, `Row[T]` |
| read loan | `T` | `ReadOf[T, o]` |
| read loan | `T \| null` | `ReadOf[Maybe[T], o]`, with a default for `o` at an input |
| read loan | a class, a list, a record with a parameter inside | `Pointer[Row[T], o]` |
| read loan | a union of a declaration, such as `Result<T>` | its view `ResultRead[T, o]`, or the whole union where every supplier has one |
| mutable loan | any | `Pointer[…, m]` |
| value parameter | `N`, `N - 1` | `N`, `N - 1`; `T[N]` is `Array[T, N]` |
| type function | `F<T>` | `F.Of[T]` |

### A parameter that stands for a union

`T` can stand for `string | Row`. A loan of it can come from a place of type `Row` alone, where no union exists, so an address of the union cannot be the form. The union has a view for this case already. `ReadOf` gives that view, and the union says which one it is by a member type:

    trait Lent(Movable):
        comptime Read[o: ImmOrigin]: ImplicitlyCopyable & Deinitable
        @staticmethod
        def lend[o: ImmOrigin](ref[o] value: Self) -> Self.Read[o]: ...

    comptime ShownOf[T: Movable, o: ImmOrigin] = StringSpan[o] if T == String else (
        downcast[T, Lent].Read[o] if conforms_to(T, Lent) else (
            the value if conforms_to(T, TrivialRegisterPassable) else Pointer[T, o]))

The declared view comes before the value, because a union of numbers can be both. `ReadOf` is `ShownOf` with the rule of the next section for a nullable type. The runtime declares the trait, and each union struct with a view implements it. `lendany` has the same branch. `copyany` and `sameany` read the view through it. Evidence: `lent_view`, where one function takes the union, a text, a number and a row that lies outside any union.

### A parameter that is already nullable

`T | null` has one absence, also where `T` is `string | null`. `Optional[Optional[String]]` would have two, and a closed caller would hold another type than the generic body. So the type of `T | null` is `T` itself where `T` is an `Optional`:

    comptime ItemOf[T: Movable] = the element of T's iterator if conforms_to(T, Iterable) else T
    comptime nullable[T: Movable]: Bool = T == Optional[ItemOf[T]]
    comptime Maybe[T: Movable] = T if nullable[T] else Optional[T]
    comptime ReadOf[T: Movable, o: ImmOrigin] = Optional[ShownOf[ItemOf[T], o]] if nullable[T] else ShownOf[T, o]

The test is an identity of types: `T` is the `Optional` of its own element. A list has an iterator as well, and it is not the `Optional` of its element. Mojo folds the aliases before it checks a call, so `Maybe[String]` is `Optional[String]` and `Maybe[Optional[String]]` is `Optional[String]`, in closed code as in generic code. `some(value^)`, `none[T]()` and `missing[T](value)` of the runtime build and test such a value. Closed code keeps the plain operations of `Optional`.

A read loan of `T | null` is `ReadOf[Maybe[T], o]`. `somelent[T, o](loan)` and `nonelent[T, o]()` make it from the loan of a value and from nothing, `missinglent[T, o](loan)` tests it, and `insomelent[T, o](loan)` is the loan of the value behind the test. Where `T` is nullable itself, the loan of the value is the whole loan. The loan of a box is the loan of the value in it, so `Box` implements `Lent`.

A conformance that an extension adds cannot decide this: Mojo ignores it while it folds an alias (`maybe_extension`). Evidence: `maybe`, with `T` as `String`, `Optional[String]` and `Int32`. No class has an extra parameter for such a field.

### A parameter that stands for a type that contains itself

    class Node { value: int32; next: Node | null; }
    function first<T>(item: T | null): T { … }

`node.next` is `Optional[Box[Node]]`, because Mojo refuses a struct that lies in itself. Every alternative of such a type is in a block, in each union of the program. A body with `T | null` has to hold the same type, so the runtime decides the form of an alternative by the type:

    trait Boxed(Movable): ...
    comptime ArmOf[T: Movable]: Movable = Box[T] if conforms_to(T, Boxed) else T
    comptime Maybe[T: Movable]: Movable = T if nullable[T] else Optional[ArmOf[T]]

- The declared fields decide, and never the applications that a program reaches. A class is `Boxed` if its fields lead back to it in place: through its own fields, and through an argument that the class of a field stores in place. `Node` is such a class.
- A class that stores a parameter in place is `Boxed where conforms_to(T, Boxed)`. So for `class Holder<T> { value: T }`, an alternative `Holder<int32>` lies in place and an alternative `Holder<Node>` is in a block, also where the program has only one of them.
- The payload of a generic union stores `ArmOf[Self.T]`. `storearm(value^)` makes it, `takestored[T](arm^)` gives the value back, and `instored[T](arm)` is its place.
- The struct itself writes `Optional[Box[Node]]`. An alias that asks `Node` for its traits would need `Node` to be complete.

Mojo folds `Maybe[Node]` to `Optional[Box[Node]]`, so a caller hands on `node.next` as it stands. Evidence: `boxed`, with a node and a number.

### The layout of a type with parameters

A question about the layout of a type has one answer for the generic body and for each caller. So the declaration decides it, and a closed type asks its declaration too:

- **Fields.** A class with parameters has its fields as they are declared, in the parameters of the class. A record of a declared type has those of its pattern.
- **The loan of a union.** Its form follows the declared pattern. `int32 | boolean` alone is passed by its bits, and as an application of `type Or<T> = T | boolean` it is lent by its view, because another application can hold a text.
- **Loans inside, planned ends, failures and the executor.** A parameter answers by its declared range, a class by its fields, and every other type by its parts. `layout/generic/open.ts` finds these as one fixed point over all types.
- **Blocks.** See the section above.

### A suspended body

The frame is one struct with the parameters of the function. Its fields have the declared types, and it is never `Deinitable`, because its close is planned:

    struct LaterFrame[T: Movable](Movable, not Deinitable):
        var state: Int
        var a: Optional[Self.T]
        def step(mut self, mut result: Optional[Self.T]) raises Failure -> Bool: ...

A caller that waits for a closed type names `LaterFrame[File]`. Evidence: `frame_generic`.

### A function value in a body with parameters

The struct of the function value takes the parameters of the function around it and of its class, then the origins of its captures: `Pick[K, origin_of(key)]`. It has one `call`, as every function value. Evidence: `frame_generic`.

An arrow in a body with parameters can leave the body as a value. Its function type then names a parameter, so the struct is the one that [the alias](#a-type-whose-struct-belongs-to-one-closed-type) chooses, and the number of the arrow differs for each application:

    function constant<T extends Copy>(value: T): () => T { return () => value; }

    trait Calls_1(Movable):
        @staticmethod
        def made(code: UInt32, object: Address) -> Self: ...

    def number_constant[T: AnyType]() -> UInt32:
        comptime if T == Int32:
            return 3
        elif T == String:
            return 7
        else:
            comptime assert False, "constant has no number for this type"

    def constant[T: Copyable & Deinitable](value: T) -> ToResult[T]:
        var captures = makeblock(Captures[T](value.copy()))
        return ToResult[T].made(number_constant[T](), addressof(captures[]))

- Every struct that such an alias can choose implements `made`. It builds the value from the number of the arrow and the block with its captures. A struct without room for captures leaves the block out, and the body then makes none.
- One function for each arrow gives the number. It has one branch for each application, which tests every parameter that tells two numbers apart, and refuses every other type while Mojo compiles. Shared names the closed arrow of an application (`requirements.events().path`). Where all applications have one number, the body writes the number itself and the function is absent.
- `call` of the closed struct keeps one branch for each closed arrow. The branch names the captures with the arguments of its application: `placeat[Captures[String]](self.object)`.
- Mojo decides the struct and the number while it compiles, so the value costs what a closed function value costs.

Evidence: `open_arrow`.

### An object that loses its fields

An owned object that the body takes apart has one slot for each field, with the declared type of the field. `move(pair.a)` of `Pair<T, U>` gives a slot of type `T`. Each slot ends through `end`, also after a call between two moves has failed: a slot that is still full then ends, in the reverse order of the fields, and a slot that was moved out does not. A receiver that is saved over a wait is a field of the frame like any other value, so a call of a bound member reads it there as `R` and not as `ReadOf[R, o]`.

### The end of a value of a parameter type

`T` can stand for a text, for a file whose end can fail, for a value whose end needs the executor, and for a node of a tree of any depth. One body ends all of them with one call:

    end[E](value^, caller)

`caller` is the executor of the body, or `NoneType()` where it has none. Its type is a parameter of `end`, so nothing is erased. A struct that needs the executor names it with `rebind[Executor](caller)`, and Mojo refuses the build if another type arrives there. `end` chooses by the type while Mojo compiles:

| The type | What `end` does |
|---|---|
| is `Deinitable` | Mojo ends it |
| conforms to `Planned` | `value^.release[E]()` |
| conforms to `Called`, because its end can need the executor | `value^.release[E](caller)` |
| can have any depth | one traversal with a stack of pending parts |

**Which trait.** The declaration decides. A struct conforms to `Called` if the declared range of the end of one of its parts can need the executor, and otherwise to `Planned`. A struct of a recursive group conforms to `Steps` alone. A generic struct that owns a parameter has both forms, because `Pair<T, U>` with a node for `T` is part of a chain. The step of a generic struct is written only if a recursive type of the program owns an application of it.

    trait Deep:
        comptime isdeep: Bool
    trait Steps(Movable):
        @staticmethod
        def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure: ...

    struct Pair[T: Movable, U: Movable](Movable, not Deinitable, Called, Steps, Deep):
        comptime isdeep: Bool = deep[Self.T]() or deep[Self.U]()
        @staticmethod
        def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
            ref pair = placeat[Self](releases.at)
            if releases.part == 0:
                releases.again(1)
                releases.end(pair.b, caller)
            else:
                releases.end(pair.a, caller)

- `releases.end(place, caller)` puts a part that can be deep on the stack, and ends every other part at once. Each planned part is a step of its own, so the order is that of nested calls.
- The stack takes the exact type of a part from its place, with all origins. So no step needs a number, and no function exists only to bind origins.
- `List`, `Optional` and `Array` get their step from the runtime. Their depth is that of their element, which the function `deep` finds.
- A hook that writes through its receiver asserts the access in the step itself, as [a change beside a read-only loan](#a-change-beside-a-read-only-loan) does.
- A failure does not stop the traversal. The last one goes on, and `E` is `Never` where no part can fail.
- A task and an asynchronous sequence can be the argument of `T` as well. Their end needs the function that closes a frame by its number, and only the program has that function. So their type names it: `Task[T, Frames]`. `Frames` is one struct in the module of the shared types, with the static member `close[C](at, caller)`. The runtime finds the end of a task through its type, also inside a list or an optional. An extension in the module of the program does not work: a generic function of the runtime does not see it. Evidence: `task_end`, and the refused build `task_extension`.

Evidence: `steps`, with a file whose end needs the executor and can fail, a pair, a chain of 1,000,000 nodes, a chain inside a pair, and a pair inside a chain.

### What goes

With one body these decisions have no question left, and their files and members are removed in the same change: which argument a body needs in its closed form (`exposure.ts`), the keys by which applications form groups, their refinement by copies and failures, the choice of a first member by its ends, the release function that a caller passes for a generic end (`step-input.ts`), the numbers of the steps and their binding functions, extra parameters for a field that the declaration can write, and `chooser.ts` for the first argument alone.

### The executor of a body that only some applications need

An application of `keep<T>` with a task needs the executor of its caller, and one with a number does not. Shared says so for each application (`routines.optionalExecutor`). The input has one form, and an alias of the function decides its type:

    comptime Caller_keep[T: AnyType]: AnyType = Executor if T == Job[Int32] else NoneType

    def keep[T: Movable](var value: T, caller: Caller_keep[T]):
        end(value^, caller)

- The alias has one branch for each application that needs the executor. Every other application has `NoneType`. Applications that answer alike share the last branch.
- The parameters of the alias have the bounds of the function. Mojo compares two applications of one struct with a loan inside, such as `Job[View[o]]` and `Job[Int32]`, only when it builds the body. Until then it takes the type of the argument and of the input for the same one only if both are written with the same bounds.
- Such a comparison ignores the origin of the loan, so a branch names `Job[View[ImmStaticOrigin]]` and the alias has no origin of its own.
- A part of the body that needs the executor stands behind `comptime if Caller_keep[T] == Executor` and names it with `rebind[Executor](caller)`.
- A caller can have an executor for a reason of its own, while the function that it calls needs none for these arguments. So it gives `callerfor[Caller_other[T]](caller)`. That function of the runtime hands on the executor or `NoneType()`, and Mojo refuses the build if the called function needs an executor and its caller has none. Where the types at the call have no parameter and no loan, the writer knows the answer and writes the executor or `NoneType()` itself.
- A function that always needs the executor has the input `caller: Executor`, and one that never needs it has none.
- A method names the parameters of its class: `caller: Caller_give[Self.A, B]`.

The function has no parameter beside those of the source. Evidence: `caller_alias`, `caller_loans` with a loan, a method and two parameters, and `caller_fixed` with a caller that always has an executor, two calls of one function with different arguments, and loans on both sides.

## What a caller supplies

Mojo infers the type of a function value, and a native answer needs nothing. An operation is handed on by its name. A number term is written as it stands: `count[N - 1]()`.
