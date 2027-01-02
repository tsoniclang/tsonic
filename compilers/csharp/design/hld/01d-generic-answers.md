# 1d. Answers for generic definitions

Shared says what a generic definition requires ([Generic definitions](../../../shared/design/hld/definitions.md)). This page says how C# expresses each requirement. `layout/generic/answers.ts` gives these answers, and `layout/generic/supplies.ts` says what a caller needs to supply one. [Generic classes](01c-generic-classes.md) describes the types that result.

## The answers

| Need | Range | Answer |
|---|---|---|
| `Call` of a bound member | only own structs (below) | native: a member of the bound |
| `Call` of a bound member | anything else | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Call` of a declared function | one body | native: the arguments and the requirements go on |
| `Call` of a declared function | several bodies, because of a `Choice` in it | parameter: [a function with several bodies](#a-function-with-several-bodies) |
| `Call` of a native operation | one C# declaration for all arguments | native |
| `Call` of a native operation | several C# declarations | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Call` of a function value | | parameter: [a function value with a parameter in its type](#a-function-value-with-a-parameter-in-its-type) |
| `Operate`: `===`, order | only numbers, `char` and own structs | native: `IEqualityOperators`, `IComparisonOperators` |
| `Operate`: arithmetic | only numbers | native: `IAdditionOperators` and the others of .NET, in `checked` or `unchecked` as selected |
| `Operate`: conversion | from whole numbers, or between floating-point numbers | native: `CreateTruncating`, `CreateChecked` |
| `Operate`: conversion | from a range with a floating-point number to one with a whole number | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Operate`: `===`, order | a range that admits `string`, `boolean`, a `Rune`, a union or a shared object | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Copy`, `End` | only own structs | native: a member of the struct |
| `Copy`, `End` | anything else | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Lend` | the loan is an input and no place keeps it | native: `in T`, `ref T` |
| `Lend` | a place keeps the loan | native: `Loan<T>` |
| `Lend` | the loan is the result | parameter: [a loan that a caller uses at once or keeps](#a-loan-that-a-caller-uses-at-once-or-keeps) |
| `Constant` | | parameter: [a value known at compile time](#a-value-known-at-compile-time) |
| `Shape` | `T \| null`, a list, a class with arguments | native: `Maybe<T>`, `ListBlock<T, TItems>`, `Box<T>` |
| `Shape` | `T[N]`, `F<T>`, an atomic word | parameter: [a field whose type C# cannot write](#a-field-whose-type-c-cannot-write) |
| `Choice` | | open: [a choice at compile time](#a-choice-at-compile-time) |

A call whose arguments are closed is no open need. It names the selected function directly.

**Own structs.** The range has only own structs if every type in it is a class of the program that C# stores as a struct, and if each of them answers the interface under no condition beside the bounds of its own declaration. A class that answers only for some arguments, such as `class Box<T> implements When<Clone, Clone<T>>`, is not such a struct, and neither is one that answers the interface twice. `ownStructs` in `layout/generic/answers.ts` tests this.

The range decides and not the program. `R extends Rule<int32>` gets a policy if a library has a number that answers `Rule`, also if no call passes one.

## Native members

An interface that only own structs answer is a C# interface. Its first parameter is the type that answers, and the receiver is an ordinary input:

    interface Rule { keeps(n: int32): boolean; raise(this: mut<this>): void; }
    class Above implements Rule { … }
    function ask<R extends Rule>(rule: mut<R>, n: int32): boolean { rule.raise(); return rule.keeps(n); }

    internal interface Rule<TSelf> where TSelf : struct, Rule<TSelf>
    {
        bool Keeps(in TSelf self, int n);
        void Raise(ref TSelf self);
    }
    internal struct Above : Rule<Above>
    {
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        bool Rule<Above>.Keeps(in Above self, int n) => self.Keeps(n);
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        void Rule<Above>.Raise(ref Above self) => self.Raise();
    }
    internal static bool Ask<R>(ref R rule, int n) where R : struct, Rule<R>
    {
        default(R).Raise(ref rule);
        return default(R).Keeps(in rule, n);
    }

**Why the receiver is an input.** C# copies a value that it may only read before it calls an instance member on it through a bound. The program would then lose a change inside it, for example to a counter in a `Cell`. An input copies nothing. The member never reads its own `this`.

**Why the call goes through `default(R)`.** .NET compiles one machine body for all reference types. In that body the call of a static member, `R.Keeps(…)`, looks the function up while the program runs as soon as the interface names a reference type, as in `Rule<Above, string>`. With `default(R)` the exact struct is known and the call is direct. 100 million calls with a text take 163 ms with a static member, 62 ms with `default(R)` and 61 ms without a generic body. The same holds for every policy: `default(KItems).Same(in a, in b)`. All interfaces of the runtime and of the program have instance members for this reason. The interfaces of .NET for operators keep their static form. They name only the operand type, which is a number or a struct there.

**The member is inlined.** `default(R)` exists only on paper if the member is inlined. Otherwise .NET clears a whole `R` at each call, 846 instead of 161 ms for a struct of 136 bytes. So each member is one call of the selected function and has `AggressiveInlining`. A policy struct has no fields, so the question does not arise there. Evidence: `texts`, `receivers`.

**An interface with parameters.** They follow the type that answers, with the policies that the signature needs: `interface Rule<TSelf, K, V, VItems>`. A bound can name any term of the function, also a composed one: `where R : struct, Rule<R, K[], …>` is written with the C# form of `K[]`.

**A member that lends its receiver** has `[UnscopedRef]` on that input, in the interface and in every struct. A member with an answer that keeps the receiver takes `Loan<TSelf>`, and every answer and caller follows that form. The declared origins say so. No use of the program enters.

**Two members of one name.** C# cannot choose between two bounds with a member of the same name. If a declaration has such bounds, the members are named after their interfaces as well, such as `RuleKeeps`. The name plan decides this from the declarations.

**A generic class that answers.** `struct Wrap<K, R> : Rule<Wrap<K, R>, K, uint> where R : struct, Rule<R, K, uint>`. The bounds of the class are those that its members require.

## A type that cannot answer an interface

`int`, `string`, a function value, a shared object and a type of another assembly cannot implement an interface of ours. A runtime struct cannot answer under a condition on its argument, and one struct cannot answer `Keep<T>` and `Keep<U>`. `string` and `bool` have no `IEqualityOperators`. `IEquatable` and the default comparer exist for them, but they call NaN equal to NaN. `CreateTruncating` turns `300.7` into the byte 255, where the closed conversion of C# gives 0.

    static bool Ask<R>(R rule) where R : struct, Rule<R> …      Ask(5)        CS0315
    static bool Same<K>(K a, K b) where K : IEqualityOperators<K, K, bool> …   Same("a", "a")   CS0311

The caller passes a struct with the operations, the policy of the parameter. [What a policy adds for its type](01c-generic-classes.md#what-a-policy-adds-for-its-type) describes it:

    internal static bool Ask<R, RItems>(in R rule, int n) where RItems : struct, Items<R>, KeepsItems<R> => default(RItems).Keeps(in rule, n);

Evidence: `member-int`, `member-string`, `member-function`, `member-conditional`, `two-bounds-unify`, `equal-string`, `equal-bool`, `copy-int`, and the rows `IEquatable` and `300.7 to byte` of the programs that run. Speed: equal to a closed function in the native build.

## A function with several bodies

    function twin<T>(x: borrow<T>): T | null { if (has<Clone>(x)) { return x.clone(); } return null; }
    function pair<T>(a: borrow<T>, b: borrow<T>): Pair<T> { return new Pair(twin(a), twin(b)); }

`twin` has one body for each answer of `has`. C# cannot choose between two methods by a type parameter. Two overloads that differ only in a `where` are one signature (CS0111). The caller `pair` stays one body and gets the selected function in a struct:

    internal interface TwinOf<T> { Maybe<T> Run(in T x); }
    internal static Pair<T, TItems> Pair<T, TItems, TTwin>(in T a, in T b) where TTwin : struct, TwinOf<T>

A call of `pair` with a closed type passes `TwinOfRow`, and a generic caller passes its own `TTwin` on.

## A function value with a parameter in its type

This is about an input whose type is a function type, `f: (item: T) => U`. An input with a parameter of its own, `f: F` with `F extends (item: T) => U`, is a call of a bound member. Its range has function values, so the policy of `F` answers.

A function value is a `Binding`. Which functions it can be, and how each is called, follows from its type: a `Binding` of `(x: int32) => int32` and one of `(x: string) => uint32` have different lists. A body that knows only `(x: T) => U` cannot name the list. The caller passes it:

    function map<T, U extends Copy>(items: T[], f: (item: T) => U): U[] { … out.push(f(item)); … }

    internal interface Calls<T, U> { U Invoke(in Binding function, in T item); }

    internal static ListBlock<U, UItems> Map<T, U, TItems, UItems, FCalls>(in ListBlock<T, TItems> items, Binding f)
        where TItems : struct, Items<T> where UItems : struct, Items<U> where FCalls : struct, Calls<T, U>

A native delegate would need no parameter. It cannot end what the function owns, and it cannot take the executor only where a function needs it, so it breaks the order of the ends. The interface has the inputs of the function type and the executor if a function of the list needs it. The call is `default(FCalls).Invoke(in f, in item)`. One body takes 131 ms for 100 million numbers and 63 ms for 100 million texts, as the two separate bodies do (`calls`, `receivers`).

## A value known at compile time

C# accepts only types as arguments. A number, a flag and the number of a type are passed as a struct that holds the value:

    function half<N extends comptime<uint32>>(): uint32 { return N / 2; }

    internal interface Number<T> { T Value { get; } }
    internal readonly struct Number4 : Number<uint> { public uint Value => 4U; }
    internal static uint Half<N>() where N : struct, Number<uint> => default(N).Value / 2U;

The struct is named after its value. All equal values of a type have one struct in the program. A term such as `N - 1` in an argument is a generic struct that computes it: `struct Less1<N> : Number<uint>`. C# expands every call that it sees. A function that calls itself with such a term would not come to an end, so the number is an ordinary input there, `F(n - 1U)`. Shared says where (`expands`). `typeid<T>()` is a `Number<uint>` for each type that asks for it, and all types of a list share one interface. An ordinary `if (N > 4)` stays an `if` on `default(N).Value`, and the native compiler drops a side.

Evidence: `constant-parameter`, `constant-argument`, `constant-length`.

## A field whose type C# cannot write

C# has no type functions, no length of an array as a parameter, and no type chosen by another type. Such a field gets a type parameter of its own after the policies, named after the field, and a policy if it has something to end:

    struct Atomic<T, TWord>          struct Queue<F, FItems, TEntries, TEntriesItems>          Fixed<T, V4<T>>

Evidence: `type-function`, `constant-length`.

## A loan that a caller uses at once or keeps

A returned loan is a `ref`, which costs nothing. .NET allows no `ref` in an object. A caller that keeps the loan in an object needs a `Loan<T>`, which is an object with the way to the place. The caller passes which of the two it needs:

    at(i: uint32): borrow<T, this> { return this.rows[i]; }

    internal static TOut At<T, TItems, TIn, TOut, TWay>(TIn self, uint i)
        where TIn : allows ref struct where TOut : allows ref struct
        where TWay : Way<Keep<T, TItems>, T, TIn, TOut>

    Ref<int> place = …At<…, Ref<Keep<…>>, Ref<int>, Direct<…>>(new(ref k), 1U);
    Loan<int> kept = …At<…, Loan<Keep<…>>, Loan<int>, Kept<…>>(k, 1U);

The body does its checks once and gives the last step to `default(TWay).Go(self, step)`. `step` is a struct with the positions that are found already. `Direct` runs it and returns the `ref`. `Kept` stores it. So a lookup runs once, and the kept loan names the place that the call found, also after other changes of the owner.

The way is no property of a parameter, so a caller with two calls can use one result at once and keep the other. Each call names its way by what happens to its own result. The published storage of the written body says it (`storedLoan`, `interfaceLoan`). A result that the caller itself returns takes the way of the caller. `Heads.arguments` is the only reader of this.

A function needs this form if it returns a loan with a parameter in its type. A caller that passes the result on has the same parameters. Returning `Loan<T>` always would allocate an object at each use. Repeating the call at each use of a kept loan would repeat the lookup, and it could find another place than the first time.

Evidence: `loan/Program.cs`, with equal speed in the native build.

## A choice at compile time

`if (has<Clone>(x)) { return x.clone(); } return null;` has different statements for two types. C# has a native test, `typeof(T).IsAssignableTo(…)`, but inside it `x` is still a `T` without the member (`choice-branch`, CS1061). A policy with one member for each side has not been tried on all forms. Until that is settled there is one body for each answer, as the shared design provides. Each of these bodies is counted and named in the report.

## What a caller supplies

| The open term in the caller | Supply |
|---|---|
| a parameter with the same need | its requirement: `RItems`, or the bound |
| `T \| null` | `MaybeItems<T, TItems>` from the policy of `T` |
| a list, a class or a record with parameters | `StoredItems<ListBlock<T, TItems>>`, `StoredItems<Box<T, TItems>>`. A member of a bound: the policy struct of the class with its parameters, `ItemsWrap<K, R, RItems>` |
| a function of the program for each type, such as `hash`, on a composed term | the policy struct of that form, `ItemsBox<T, TItems>`, which calls the function with the policies of its parts |
| a number term | the generic struct that computes it |
| a returned loan | the way of this call: `Direct`, `Kept` or that of the caller |

No caller gets a closed body because its argument is composed.
