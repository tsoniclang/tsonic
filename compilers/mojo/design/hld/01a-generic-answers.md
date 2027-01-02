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
| `Call` of a function value | | native: [the trait of its form](#a-function-value) |
| `Operate`: `===` | | native: `sameany` |
| `Operate`: arithmetic, order | only numbers | native: [the trait `Number`](#numbers) |
| `Operate`: conversion, checked arithmetic | only numbers | native: one function for all types |
| `Copy`, `End` | | native: `copyany`, `end` |
| `Lend` | | native: `ReadOf[T, o]`, `Pointer[T, o]`, each with its own origin |
| `Lend` | a change through a loan whose struct can also have a read-only origin | native: [a place whose access is asserted](#a-change-beside-a-read-only-loan) |
| `Constant` | a number or a flag, also in a term such as `N / 2` or `N - 1` | native: a value parameter |
| `Constant` | `typeid<T>()` | native: one function for all types |
| `Shape` | `T \| null`, `T[N]`, a class with arguments | native |
| `Shape` | `F<T>` | native: [a trait with a generic member type](#a-type-function) |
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

**A class that answers an interface for several arguments.** A Mojo struct has one value for each member type of a trait, so `Keep<int32>` and `Keep<string>` cannot be two conformances (`twice`). The parameters of such an interface stand on the method, and the struct chooses among the answers that its class declares:

    trait Keep:
        def keep[T: Movable](self, item: ReadOf[T, _]) -> Int32: ...

The trait has this form if any class in the range declares several answers. Otherwise a parameter that the class fixes is a member type of the trait.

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

## A function value

A function value is a struct with the number of its function and its captures. The fields differ between two function types: one has no captures, another has a loan with an origin. An input of such a type names only the trait, and Mojo takes the struct from the argument:

    function map<T, U extends Copy>(items: T[], f: (item: T) => U): U[] { … out.push(f(item)); … }

    trait Calls_1:
        def call[E: Raised, T: Movable, U: Movable](self, item: ReadOf[T, _]) raises E -> U: ...

    def map[T: Movable, U: Movable](items: List[T], f: Some[Calls_1]) -> List[U]:

There is one trait for each form of inputs: their number, their modes and whether the executor is one of them. Each struct of a function type implements it with its own closed types and checks them with `comptime assert`. A caller hands `f` on as it is. A pointer to a function needs no struct, but Mojo refuses it where a recursive function makes a closure around a call of itself ([P31](../measurements.md)). Evidence: `calls_some`, with a struct without captures, one with a loan, one that can fail, and a second function that hands `f` on.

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

## What a caller supplies

Mojo infers the type of a function value, and a native answer needs nothing. An operation is handed on by its name. A number term is written as it stands: `count[N - 1]()`.
