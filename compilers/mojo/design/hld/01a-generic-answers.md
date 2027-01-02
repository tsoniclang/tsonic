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
| `Call` of a function value | | parameter: [a function value with a parameter in its type](#a-function-value-with-a-parameter-in-its-type) |
| `Operate`: `===` | | native: `sameany` |
| `Operate`: arithmetic, order | only numbers | native: [the trait `Number`](#numbers) |
| `Operate`: conversion, checked arithmetic | only numbers | native: one function for all types |
| `Copy`, `End` | | native: `copyany`, `end` |
| `Lend` | | native: `ReadOf[T, o]`, `Pointer[T, o]`, each with its own origin |
| `Lend` | a change through a loan whose struct can also have a read-only origin | parameter: [a change beside a read-only loan](#a-change-beside-a-read-only-loan) |
| `Constant` | a number or a flag, also in a term such as `N / 2` or `N - 1` | native: a value parameter |
| `Constant` | `typeid<T>()` | native: one function for all types |
| `Shape` | `T \| null`, `T[N]`, a class with arguments | native |
| `Shape` | `F<T>` | native: [a trait with a generic member type](#a-type-function) |
| `Choice` | | open, as the shared design provides |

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
            return keeps_string(rebind[StringSpan[o]](rule), n)
        else:
            return keeps_int32(rebind[Int32](rule), n)

- Own classes answer through the trait, in the first branch. This includes a generic class and one with loans, whose origins no comparison could name.
- Every other type of the program that is asked has one branch, in the order of the types. The last branch has no test, and `rebind` refuses a type that does not fit when the program is built.
- A branch that can fail converts its error with `raised[E]`. With `E = Never` no failing branch is compiled, since shared proved that the type of this call cannot fail.
- A native view with an origin of its own, as an argument, gets the trait by an extension in the runtime.

The generic bodies stay as they are when a type is added. Only this function gets a branch. It is one function for each member, and it holds no work of the program beside the call. A closed caller calls the selected function directly.

Evidence: `chooser`, `chooser_result`, `chooser_pair`, `identity_choice`.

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

## A function value with a parameter in its type

A function value is a struct with the number of its function and its captures. The fields differ between two function types: one has no captures, another has a loan with an origin. Mojo has no single struct for `(item: T) => U` with such fields. The caller passes the type of the function value, and Mojo infers it from the argument:

    function map<T, U extends Copy>(items: T[], f: (item: T) => U): U[] { … out.push(f(item)); … }

    trait Calls_1:
        def call[E: Raised, T: Movable, U: Movable](self, item: ReadOf[T, _]) raises E -> U: ...

    def map[T: Movable, U: Movable, F: Calls_1](items: List[T], f: F) -> List[U]:

There is one trait for each form of inputs: their number, their modes and whether the executor is one of them. Each struct of a function type implements it with its own closed types. A pointer to a function would need no such parameter. Mojo refuses it where a recursive function makes a closure around a call of itself ([P31](../measurements.md)). Evidence: `callable`, where the fields are passed as the parameter.

## A change beside a read-only loan

A struct with a loan that one application changes and another one only reads has an origin whose access is open. Mojo does not accept a member that changes through it, also under a condition (`pair_conforms`, `pair_guard`). The caller then passes the operation, a function that exists for that type ([Static operations](01-output.md#native-generic-declarations)). Two loans that both change need no such parameter: each has its own origin (`pair_two`).

## What a caller supplies

Mojo infers the type of a function value, and a native answer needs nothing. An operation is handed on by its name. A number term is written as it stands: `count[N - 1]()`.
