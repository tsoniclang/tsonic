# 1d. Answers for generic definitions

Shared says what a generic definition requires ([Generic definitions](../../../shared/design/hld/definitions.md)). This page says how C# expresses each requirement. `layout/generic/answers.ts` gives these answers, and `layout/generic/supplies.ts` says what a caller needs to supply one. [Generic classes](01c-generic-classes.md) describes the types that result.

## The answers

| Need | Range | Answer |
|---|---|---|
| `Call` of a bound member | only own structs (below) | native: a member of the bound |
| `Call` of a bound member | anything else | native: [the type answers](#the-type-answers) |
| `Call` of a declared function | | native: the arguments and the requirements go on |
| `Call` of a native operation | one C# declaration for all arguments | native |
| `Call` of a native operation or of an overloaded function | several C# declarations | native: [the type answers](#the-type-answers) |
| `Call` of a function value | | native: [an abstract class for each form of function](#a-function-value) |
| `Operate`: order | only numbers | native: `IComparisonOperators` |
| `Operate`: `===` | | native: `Ask.Same`, [the type answers](#the-type-answers) |
| `Operate`: arithmetic | only numbers | native: `IAdditionOperators` and the others of .NET, in `checked` or `unchecked` as selected |
| `Operate`: conversion | from whole numbers, or between floating-point numbers | native: `CreateTruncating`, `CreateChecked` |
| `Operate`: conversion | from a range with a floating-point number to one with a whole number | native: [the type answers](#the-type-answers) |
| `Operate`: order | a range that admits another type, such as `string`, `boolean`, a struct of the program, a union or a shared object | native: [the type answers](#the-type-answers) |
| `Copy`, `End` | no type of the range has an end, and a copy is the plain copy of C# | native: nothing is called |
| `Copy`, `End` | anything else | native: [the type answers](#the-type-answers) |
| `Copy` at `x.clone()` | | native: a need of its own beside the implicit copy. The clone that the compiler makes is `Ask.Copy(x)`, and a `clone` that the author wrote is a member of the bound |
| `Lend` | the loan is an input and no place keeps it | native: `in T`, `ref T` |
| `Lend` | a place keeps the loan | native: `Loan<T>` |
| `Lend` | the loan is the result | native: [the place that the body found](#a-returned-loan) |
| `Constant`, the identity of a type | no two types of the range are one type in C# | native: [the type answers](#the-type-answers) |
| `Constant` | a number or a flag | native: the parameter of the source is [a type that holds the value](#a-value-known-at-compile-time) |
| `Shape` | `T \| null`, a class, record or union with arguments | native: `Maybe<T>`, `Box<T>` |
| `Shape` | a list, a task or a sequence | native: `ListBlock<T>` |
| `Shape` | an atomic word | native: [the type answers](#the-type-answers) |
| `Shape` | `T[N]` as an input that no place keeps | native: a span, `ReadOnlySpan<T>` |
| `Shape` | `T[N]` in a field, a local or a result, and `F<T>` | native: the storage stands [in the place of `N` or `F`](#a-field-whose-type-c-cannot-write) |
| `Shape` | the same, if the class also stores a value whose type names `N` or `F` itself | parameter: one more argument for the storage, [the only one in C#](#a-field-whose-type-c-cannot-write) |
| `Choice` | the test of `T \| null` for `null` | native: `Maybe<T>.HasValue` |
| `Choice` | a result that nobody uses, of a type with and without tasks | native: [a result that nobody uses](#a-result-that-nobody-uses) |
| `Choice` | the alternatives of a union whose types always differ, such as `One<T> \| Two<T> \| Bad` | native: `value.Tag is 7U`, [a choice at compile time](#a-choice-at-compile-time) |
| `Choice` | any other test, if no two types of the range are one type in C# | native: [the type answers](#the-type-answers) |
| `Choice`, `Constant` | two types of the range would be one type in C#, such as `char` and `uint32` | native: `char` is `System.Text.Rune`, [two types of the source with one type in C#](#two-types-of-the-source-with-one-type-in-c) |

A call whose arguments are closed is no open need. It names the selected function directly.

**Own structs.** The range has only own structs if every type in it is a class of the program that C# stores as a struct, and if each of them answers the interface under no condition beside the bounds of its own declaration. One that answers the interface twice is one, as `Rule<int32>` and as `Rule<string>`: it has both interfaces in C#. C# refuses a class that answers `Rule<A>` and `Rule<B>` for two parameters that can be equal (CS0695), and then the class is no such struct. `ownStructs` in `layout/generic/answers.ts` tests this.

The range decides and not the program. `R extends Rule<int32>` has no bound in C# if a library has a number that answers `Rule`, also if no call passes one.

## Native members

An interface that only own structs answer is a C# interface for each of its members. Its first parameter is the type that answers, and the receiver is an ordinary input. Each member has one C# declaration in the whole program:

    interface Rule { keeps(n: int32): boolean; raise(this: mut<this>): void; }
    class Above implements Rule { … }
    function ask<R extends Rule>(rule: mut<R>, n: int32): boolean { rule.raise(); return rule.keeps(n); }

    internal interface KeepsItems<TSelf> { bool Keeps(in TSelf self, int n); }
    internal interface RaiseItems<TSelf> { void Raise(ref TSelf self); }
    internal struct Above : KeepsItems<Above>, RaiseItems<Above>
    {
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        bool KeepsItems<Above>.Keeps(in Above self, int n) => self.Keeps(n);
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        void RaiseItems<Above>.Raise(ref Above self) => self.Raise();
    }
    internal static bool Ask<R>(ref R rule, int n) where R : struct, KeepsItems<R>, RaiseItems<R>
    {
        default(R).Raise(ref rule);
        return default(R).Keeps(in rule, n);
    }

The bound names the members that the function requires, and nothing else of the interface.

**Why the receiver is an input.** C# copies a value that it may only read before it calls an instance member on it through a bound. The program would then lose a change inside it, for example to a counter in a `Cell`. An input copies nothing. The member never reads its own `this`.

**A type with a place that a read changes.** A method of such a class is no `readonly` member in C#, because it changes a field of its struct. Through an `in` input C# would call it on a copy, and the change would be lost. So the receiver has `ref` if some type that answers the member has such a place, in the interface, in every answer and in every caller:

    class Above implements Rule { readonly hits: Cell<int32>; keeps(n: int32): boolean { this.hits.set(this.hits.get() + 1); … } }

    internal interface KeepsItems<TSelf> { bool Keeps(ref TSelf self, int n); }
    internal static bool Ask<R>(ref R rule, int n) where R : struct, KeepsItems<R> => default(R).Keeps(ref rule, n);

The same holds for an input of the member whose type is a parameter of the interface, such as `K` in `take(key: K)`. A function that hands its `T` on to a parameter with `ref` has `ref` for its own `T` too. `spreadInteriors` in `layout/shape.ts` follows both relations until nothing changes.

**Why the call goes through `default(R)`.** .NET compiles one machine body for all reference types. In that body the call of a static member, `R.Keeps(…)`, looks the function up while the program runs as soon as the interface names a reference type, as in `Rule<Above, string>`. With `default(R)` the exact struct is known and the call is direct. 100 million calls with a text take 163 ms with a static member, 62 ms with `default(R)` and 61 ms without a generic body. The interfaces of the runtime and of the program have instance members for this reason. A struct answers every member itself, because a default member of an interface would box it. This includes the members that do nothing, such as `Copy` of a type that only moves, which throws. The checker refuses a copy of such a type, so no program reaches it. Two interfaces keep static members. `Extent` of a fixed list returns a span over its storage, and .NET does not remove `default(S)` there: 217 instead of 32 ms for four numbers. `PendingAction.Step` is called on a type argument that is always a struct, its body is long, and it runs once for each end in steps. The interfaces of .NET for operators keep their static form. They name only the operand type, which is a number or a struct there.

**The member is inlined.** `default(R)` exists only on paper if the member is inlined. `AggressiveInlining` is a request to .NET and no promise. The times of large receivers below are measurements and not a rule of .NET. Otherwise .NET clears a whole `R` at each call, 846 instead of 161 ms for a struct of 136 bytes. So each member is one call of the selected function and has `AggressiveInlining`. A function that only forwards to another one keeps an explicit receiver, so that it stays a member of its class. A struct with three texts, with 64 texts and with 64 numbers all take the time of a body of their own. Evidence: `texts`, `receivers`, `large`, `extent`.

**An interface with parameters.** They follow the type that answers: `interface KeepsItems<TSelf, K, V>`. They are the parameters of its declaration. A bound can name any term of the function, also a composed one: `where R : struct, KeepsItems<R, K[], …>` is written with the C# form of `K[]`.

**A member that lends its receiver** has `[UnscopedRef]` on that input, in the interface and in every struct. A member with an answer that keeps the receiver takes `Loan<TSelf>`, and every answer and caller follows that form. The declared contract of the range says so (`keepsReceiver`), from every class that answers the interface, used or not. No use of the program enters.

**A member with an answer that needs the executor** has it as its first input, `caller`. The declared contract decides this too. An answer without need of it ignores the input, and a caller that has no executor passes `null!`: such a caller reaches only answers without need of it.

**Two members of one name.** Members of different declarations with one name have interfaces with different names, such as `KeepsItems` and `KeepsItems_2`. C# then chooses by the bound.

**A generic class that answers.** `struct Wrap<K, R> : KeepsItems<Wrap<K, R>, K, uint> where R : struct, KeepsItems<R, K, uint>`. The bounds of the class are those that its members require.

## The type answers

.NET finds the operation of a type through the type alone: `EqualityComparer<T>.Default`, or `value is IDisposable`. A body of the program does the same. It asks `T`, and no caller passes anything.

    function keep<R extends Rule>(rule: owned<R>): R[] { return [move(rule)]; }

    internal static ListBlock<R> Keep<R>(R rule) where R : struct, KeepsItems<R>

**Copy and end.** Each C# type with an end or with a copy of its own implements one interface of the runtime: the structs of the program, `ListBlock<T>`, `Maybe<T>`, the fixed lists and the handles. A function value has a base class with its end. Every other type is a number, a `string` or an object of .NET: its copy is the plain copy, and it has no end.

    internal interface IStored<T> { void Release(ref T value, object? caller); T Copy(in T value); }

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal static void End<T>(ref T value, object? caller = null)
    {
        if (default(T) is IStored<T>) ((IStored<T>)default(T)!).Release(ref value, caller);
        else if (!typeof(T).IsValueType && typeof(T) != typeof(string)) EndObject(ref value, caller);
    }

Every struct of the program ends and copies itself, generic or not. There is no second struct that knows the end of a type, and no function of its own for it ([chapter 1c](01c-generic-classes.md#the-end-of-a-struct)). The interface only forwards: `void IStored<Row>.Release(ref Row value, object? caller) => value.End();`.

.NET compiles one body for each struct, knows the test there and calls the member directly. It makes no object. For a text it compares the type once. The executor is an input of the end. An object answers for itself, since `default(T)` is no object there: a function value ends its captures once, also after a failure and if nobody has called it.

A function writes an end for its local `x: T`, `T | null` or `T[]` if its own body has one there, or if a function that it calls asks it for one. `Maybe<T>` and `ListBlock<T>` end their own values, so they ask nothing of a caller, and the body still has to call them:

    function first<T>(items: owned<T[]>): void { let rest = move(items); const x = rest.pop(); }

    finally { x.End(); }

It writes none if `T` can only be a number, a `boolean` or a `char`.

**A condition.** `Box<T>` can be cloned if `T` can. The struct always implements the member and asks `T` inside. The checker has refused every call for which the condition does not hold.

**Another member.** A struct of the program answers by its interface, as in [native members](#native-members). A number, a `string` and a type of another assembly cannot implement it. One function for each member names them:

    internal static uint Size<T>(in T value)
    {
        if (typeof(T) == typeof(int)) return Main.SizeOfInt((int)(object)value!);
        if (value is string text) return Main.SizeOfString(text);
        return ((SizeItems<T>)default(T)!).Size(in value);
    }

Its type arguments are those of the interface, and the caller writes them: `CompilerServices.Size<T>(in value)`. The test compares all of them, so a type that answers `Rule<int32>` and `Rule<string>` has two lines. The function exists only if some type of the range is no struct of the program. It names every type outside the program that the declarations admit, used or not. A new caller can add a line to it, and never a second signature, a type argument or a second body. A composed type such as `T[]` answers by its own constructor: `ListBlock<T>` implements the interface and asks `T` inside. If neither is possible, the compiler refuses the program with a diagnostic. .NET keeps one line of it for a number and for a struct, and removes the conversion through `object`.

**Equality.** A body for several types writes `Ask.Same(in left, in right)` for every `===` between two values of a parameter, also if the range has only numbers. The table above gives the bound of .NET for the order, where a number has an operator that `Ask` has not. `Ask.Same` uses `EqualityComparer<T>.Default`, and a struct of the program implements `IEquatable<T>`. Two types stand before it: `float` and `double`, because the comparer calls NaN equal to NaN, and `string`, because its comparison is then direct. A composed value compares its parts with `Ask.Same` too, so NaN inside a record or a `Maybe<double>` is not equal to itself. An operator that the source declares for a class is a member of that class and is never replaced by `Equals`.

**A word.** `Interlocked.Exchange<T>` and `CompareExchange<T>` take numbers and `bool`. A pointer is a struct and answers itself with its address. An addition has one instruction for each number: `typeof(T) == typeof(int)` and then `Interlocked.Add` on the same place, seen as `int` through `MemoryMarshal.Cast`. A loop of exchanges takes 254 to 302 ms with four threads, this form 96 and a closed body 92 to 107.

**Times.** 100 million operations, native build. The last column has the operation in a body for the closed type, or through a type argument where marked with P.

| Operation | `T` answers | other form |
|---|---|---|
| end: number, text, struct | 21, 124, 58 ms | P 22, 247, 59 ms |
| copy: number, text, struct | 22, 332, 69 ms | P 22, 464, 70 ms |
| end with the executor: struct | 211 ms | 187 ms |
| equality: number, struct | 45, 45 ms | P 44, 44 ms |
| equality: text | 190 ms | 163 ms |
| a member: struct, text | 25, 78 ms | 26, 53 ms |
| addition to a word, 12 million, four threads | 96 ms | 92 to 107 ms |

No form allocates. Evidence: `generic-ask-type`, programs `one`, `two` and `three`.

**One C# type has one answer.** This is the premise of the whole section. Two source types that are one type in C# must have the same copy, end and equality. The handle of a shared object names its object for this reason:

    internal struct Node<T> : OwnedValue<Node<T>>
    {
        internal Maybe<Owner<Cell<Node<T>>>> _next;
        internal T _value;
    }

`Cell<Node<T>>` is the object, a class. `Owner<Node<T>>` is shorter and does not load: .NET refuses two structs that refer to each other through a struct with their own names as its arguments (`TypeLoadException`). An argument that is a class does not have to be loaded with the struct. The object knows its type, so the end of a handle is a virtual call on it. Evidence: programs `ownerload`, `ownerload2` and `ownerload3` of `generic-ask-type`, each run by the runtime compiler and as a native program.

## Two types of the source with one type in C#

`char` and `uint32` were both `uint` in C#. Copy, end and equality are the same for them, but `typeid<T>()`, `is<char>(x)` and a member that both answer can differ. So a `char` is `System.Text.Rune`, the type of .NET for one Unicode scalar. It has four bytes, compares with `==` and `<`, and can be a key. A loop over the characters of a text takes 49 ms with `Rune` and 114 ms with the number, because `Rune.TryCreate` reads a character without a pair directly.

    case char("A"): return 1;        switch (c.Value) { case 65: return 1; }
    c.code                           (uint)c.Value
    char(code)                       Scalar.FromCode(code)        // fails for a surrogate and above 0x10FFFF

`Rune` has no interface for its operators. A body that compares values of a `T` with `char` in its range therefore asks a function of the output for the order.

In `T | Bad` the parameter can itself be `Bad`. The body that makes the union from a `T` asks for it and stores the alternative that the closed type has:

    Tag = typeof(T) == typeof(Bad) ? 2U : 1U

## A function value

    function map<T, U extends Copy>(items: T[], f: (item: T) => U): U[] { … out.push(f(item)); … }

    internal abstract class Function<T, U> : Callable
    {
        internal abstract U Invoke(in T a0);
    }
    internal static ListBlock<U> Map<T, U>(in ListBlock<T> items, Function<T, U> f) …

Each arrow and each named function that becomes a value is a class that derives from it. The same holds for a function type without parameters, so C# has one form of function value. [Chapter 4](04-functions.md#6-function-values) has the class, its captures and its end.

**The name comes from the declared type alone.** A caller that knows only `T` must arrive at the same name as the arrow over `uint`. So the name has the number of inputs, their modes, and whether the result is a loan:

| Type | C# |
|---|---|
| `(item: T) => U` | `Function<T, U>` |
| `(item: T) => void` | `Function<T, Unit>` |
| `(item: mut<T>, n: int32) => void` | `FunctionRefIn<T, int, Unit>` |
| `(item: owned<T>) => U` | `FunctionValue<T, U>` |
| `(item: T) => borrow<U, item>` | `LendingFunction<T, U>`, `ref readonly U Invoke(in T a0)` |

**A function without a result gives `Unit`.** C# has no `void` as a type argument. `class Work<T> { run: () => T; }` has one field `Function<T>`, and `Work<void>` is `Work<Unit>`. A value of the type `() => void` goes into this field, so its class is `Function<Unit>` too. Two classes, one with `void` and one with `Unit`, would need a conversion at each such field. `Invoke` ends with `return default;`, which costs nothing because `Unit` has no fields. A caller writes `run.Invoke();`.

**A function that runs once ends with its call.** `once<() => void>` is taken by its call, and its body ends the captures. A delegate around such a function therefore owns it, also for a callback that .NET uses only during the call: `new Entry7(Transfer.Take(ref body), true)`. If .NET never calls it, the end of the delegate ends it.

**One form for each input.**

- A read input is `in T`, also for a number. Each type argument has the form of an element of a container, so `string | null` is `Maybe<string>`.
- A changed input is `ref T`. If a function of this name has to keep the place, the input is `Loan<T>` for the whole name.
- An input that is taken is `T`.
- If the result carries a loan of an input, as a task does that still reads it, the input is `Loan<T>`. The declared origins of the type say so.
- A read input is `ref T` for the whole name if a function of this name reads a type with a changeable cell there, as in [chapter 1c](01c-generic-classes.md). A caller with only a read-only place of a type without a cell passes a local copy, if no loan of this input leaves the call. If the result keeps one, the input is a `Loan<T>` anyway. A read-only place of a type with a cell is an error of the compiler, which makes no copy of it.
- A body that needs an object for a read input during the call makes it from the value: `Loan.Snapshot(in a0)`. Nobody can change the value during the call, so the body sees the same contents, and no other function pays. A type with a changeable cell is refused here with a diagnostic.
- The executor follows [chapter 1c](01c-generic-classes.md): the first input if all functions of the name need it, otherwise the last input with the default `null!`.

**An arrow in a generic function** has the parameters of that function, `Closure<T>(…) : Function<T, int>`, if its inputs, its result, its captures or its body mention one of them. An arrow that mentions none has no parameters, so all applications of the function share one class and one object of it. The class derives from the function type as the generic function writes it, `Function<T, Maybe<U>>`, and not from that of one application.

**A lent result** is a place, `ref readonly U Invoke(…)`, or `ref U` if the type lends it for changes. Two properties of the functions behind the name change it for the whole name. If one of them returns a loan that it keeps in an object, `Invoke` returns `Loan<U>`. If a lent type has a changeable cell, the place is `ref U`, because C# copies a value behind `ref readonly` before a call on it. A result `borrow<U, item> | null` has the name `FindingFunction`, and a result that is lent for changes `ChangingFunction`. A lent union keeps its `UnionLoan`.

The call is a virtual call of C#. 100 million calls take 102 ms for numbers, 83 ms with a capture and 138 ms for texts. With a list of functions behind a passed type they take 207, 262 and 170 ms. A delegate takes 132, 129 and 169 ms, and it has no end. Evidence: `function`.

## A value known at compile time

C# accepts only types as arguments. A number, a flag and the number of a type are passed as a struct that holds the value:

    function half<N extends comptime<uint32>>(): uint32 { return N / 2; }

    internal interface Number<T> { T Value { get; } }
    internal readonly struct Number4 : Number<uint> { public uint Value => 4U; }
    internal static uint Half<N>() where N : struct, Number<uint> => default(N).Value / 2U;

An ordinary input would need no type argument, but then `/` and `%` by 7 take 276 instead of 106 ms and by 8 277 instead of 50 ms, and a length in a type needs a type. The struct is named after its value. All equal values of a type have one struct in the program. A term such as `N - 1` in an argument is a generic struct that computes it: `struct Less1<N> : Number<uint>`. C# expands every call that it sees. A function that calls itself with such a term would not come to an end, so the number is an ordinary input there, `F(n - 1U)`. Shared says where (`expands`). `typeid<T>()` is a `Number<uint>` for each type that asks for it, and all types of a list share one interface. An ordinary `if (N > 4)` stays an `if` on `default(N).Value`, and the native compiler drops a side.

The result of a calculation with such a number is written the same way at every place of a body: as an operand, as the bound of a check, as the index of a place and as the value of a cleared home.

A literal of type `T` is a number of .NET and needs no struct: `T.CreateTruncating(1)` with the bound `where T : INumberBase<T>`. C# rounds a fraction to the nearest `float` and to the nearest `double` by itself, and a `float` made from a `double` is rounded twice. A fraction therefore names both: `typeof(T) == typeof(float) ? T.CreateTruncating(0.1F) : T.CreateTruncating(0.1)`. The native compiler keeps one side.

Evidence: `constant-parameter`, `constant-argument`, `constant-length`, `statics`.

## A field whose type C# cannot write

C# has no type functions, no length of an array as a parameter, and no type chosen by another type. Three types of the source have no name in C# for that reason: `T[N]`, `F<T>`, and a union whose alternatives do not say which application of its alias it is. Their storage is an argument. The parameter `N` or `F` that only chose the storage is not written, so the number of arguments stays that of the source for the first such field:

    class Queue<F> { entries: F<int32>; }          struct Queue<TEntries> { internal TEntries _entries; }
    class Grid<T, N> { rows: T[N]; }               struct Grid<T, TRows> { internal TRows _rows; }
    class Pair<T, U, N> { a: T[N]; b: U[N]; }      struct Pair<T, U, TA, TB>

**A length that is written as a number** needs no argument. `T[4]` is `Fixed<T, V4<T>>` for every `T`: a list of up to 256 elements lies in its owner, whatever its elements are, and a longer one is a `ListBlock<T>`. So the declaration gives the form, and a new caller does not change it. The list asks `T` for the copy and the end of its elements, as every other container does.

One thing overrides this: a list that cannot lie in its owner, because it would contain itself, has a slice that outlives the owner's place, or takes more than 64 KB there. `T[256]` of a `T` that is again a list of 256 lists of 256 numbers would take 128 MiB. Such a list is a `ListBlock<T>`, and so are all lists of that length in the program if a generic definition names `T[256]`. The program keeps one body and one type for it, and no program is refused.

**A length that is a parameter.** `TRows` is `Fixed<int, V4<int>>`. The body makes the list with `TRows.Create([…])` and asks it for its span with `TRows.Part(ref rows)`, both from `where TRows : struct, IRows<TRows, T>`. A body that only reads the number `N` reads the length of the storage:

    while (i < N)                  while (i < TRows.Length)

A function with the type of the list does the same, so it has as many arguments as its source:

    function last<T, N extends comptime<uint32>>(rows: T[N]): borrow<T> { return rows[N - 1]; }

    static ref readonly T Last<T, TFixed>(in TFixed rows) where TFixed : struct, IRows<TFixed, T>      // TFixed.Length - 1U

A list that is too large for its owner is `LongList<T, Length1000>`, a `ListBlock<T>` whose type has the length too. `Length1000` is a struct like `Number4`.

A call that only computes with the number passes it as a type: `half<N>()` is `Half<Length<TRows, T>>()`. Whether a class or a function keeps the name `N` follows from the declarations alone. It keeps `N` if `N` is an argument of a generic type, as in `Box<N>`, if its `typeid` is asked, or if it goes on to a parameter of which one of these is true. `layout/generic/lengths.ts` finds these in one pass over the types and calls of the program, followed by a fixed point over the calls.

**Several such fields.** Each storage that C# cannot name is an argument: `Pair<T, U, TA, TB>` for `a: T[N]` and `b: U[N]`. Two fields `T[N]` share one argument, and `T[N]` and `U[N]` have two, also where every caller has `U = T`. One argument for both lists would be a struct that holds them, and then no C# text names the type of one field. A result `owned<T[N]>`, a local that takes the field, and the argument of `draw<T, N>(this.a)` need that name. The constructor and every call give both lists the same length, and a body that computes with `N` reads it from the first one.

**A union without a family.** `type Pair<A, B> = One<A> | One<B> | Bad`: the union `One<int32> | One<string> | Bad` belongs to `Pair<int32, string>` and to `Pair<string, int32>`, and the language has one type for both. So C# has one struct for it, `OneOfIntOrOneOfStringOrBad`, and a generic definition that holds a `Pair<A, B>` takes that struct as its argument. The struct answers for each of its alternatives:

    internal struct OneOfIntOrOneOfStringOrBad : IVariant<…>, IArm<…, One<int>>, IArm<…, One<string>>, IArm<…, Bad>

    internal struct Holder<A, B, TPair>
        where TPair : struct, IVariant<TPair>, IArm<TPair, One<A>>, IArm<TPair, One<B>>, IArm<TPair, Bad>

    if (Variant.Is<TPair, One<A>>(in pair)) { ref One<A> one = ref Variant.Item<TPair, One<A>>(ref pair); … }
    TPair next = Variant.Of<TPair, Bad>(bad);

These are static members of an interface on a struct, so the native compiler binds them and no test of a type runs. For `A = B` both bounds name one interface, and the struct has one alternative. A union that is only read is a `UnionLoan` in every function, which needs no struct and no argument:

    function first<A, B>(x: Pair<A, B>): boolean { return is<One<A>>(x); }

    static bool First<A, B>(UnionLoan x) => x.Holds<One<A>>();

Such a loan, and a value of `TPair`, tells its alternatives apart by their type and never by a tag. The tag belongs to the struct of one caller: `One<int>` has the number of its class in `One<int> | Bad` and a number of its own in `One<int> | One<string>`, and for swapped arguments one tag means the other alternative. `Holds<T>` is the native test of the object behind the loan. A test that names several alternatives asks each of them, and absence is still tag zero. A loan that goes on to a union with a family takes the numbers of that family: `x.Renumber<One<A>>(7U)`. A test that no alternative names, such as `is<Clone>(x)`, asks the struct, so a function with such a test takes the struct as its argument.

For `T = U = Bad` the union `T | U | Bad` is the type `Bad`, which is no union. The caller then gives `Only<Bad>`, a struct of the runtime with this one alternative. It makes the struct from its `Bad` and takes the `Bad` out of a result.

**An argument that is itself a union.** `type Result<T, E> = T | E` with `E = Lost | Torn` is the type `string | Lost | Torn`. The language has one flat union there, so C# has one flat struct, and no struct lies in another one. The written body still names one alternative `E`, which is the struct `LostOrTorn` in this application. The flat struct answers for that alternative too, and its test accepts the tags of both parts:

    static bool IArm<LostOrTornOrString, LostOrTorn>.Has(in LostOrTornOrString union) => union.Tag is 5U or 6U;

- `Of` makes the flat value from a `LostOrTorn`, and `Take` moves the part out. Each is a `switch` on the tag that moves one alternative.
- A read has no place of type `LostOrTorn` in the flat struct. It makes the view from the alternative that is there, in an object that the collector frees: one allocation for a read of such a part, and none for every other alternative. The view owns nothing and nothing ends it.
- A `UnionLoan` is asked by type, and its object is a `Lost` or a `Torn`. The struct `LostOrTorn` implements `IAlternatives<LostOrTorn>`, through which `x.Holds<E>()` asks for each of its alternatives and `x.As<E>()` makes the same view. A parameter that is lent as such a union gives its alternatives: `UnionLoan.Any(place)`.
- `T = string | null` is `Maybe<string>`, which answers in the same way, with absence as one of its alternatives.
- A change through the part, `change<E>(x)` after `is<E>(x)`, has no place to write to, as in every target. Shared refuses it in the body, for every application (`ACCESS02`): `T | E` and `E` are not stored in the same way.

`layout/generic/parts.ts` finds these pairs from the applications of the program: the flat union and the argument that is a part of it. A part that the struct of a family cannot name, because its alternatives have the parameters of that family, stops the compiler with an internal error.

**An argument that is itself a union, in a union with a family.** `type Opt<T> = T | Bad` with `T = Lost | Torn` is the flat type `Lost | Torn | Bad`. The one generic body has the struct `Opt<LostOrTorn>`, and closed code has the flat struct `LostOrTornOrBad`. Both hold the same value, and the caller converts where it passes an argument or takes a result:

- From the generic struct: its `Bad` becomes the `Bad` of the flat struct, and its `T` becomes the alternative that the `LostOrTorn` holds.
- Into the generic struct: an alternative that the declaration names itself goes there. Every other one goes into the `T`.
- A field of the type `Opt<T>` keeps the generic struct. Closed code that tests it for `Lost` tests the number of `T` and then the number inside.
- One value has one place. For `T = Lost | Bad` a `Bad` is always the `Bad` of the declaration and never the one inside `T`, so that `is<Bad>(x)` in the generic body stays one comparison. `FromT` has a branch for each such argument of the program, and .NET compiles at most one of them.

`layout/generic/flat.ts` says whether a struct is such a case. The conversion copies the value and allocates nothing. A `mut` input of this kind is refused with ACCESS02, as for a union without a family.

A union whose alternatives name each parameter in a place of its own, such as `One<T> | Two<T> | Bad`, has a family and keeps its own arguments.

**Two type functions with the same result.** With `F<int32>` and `G<int32>` equal, `Queue<F>` and `Queue<G>` are both `Queue<TEntries>` with one `TEntries`. The language has two types there, and the program can tell them apart only by their identity: a `typeid`, a test, a union with both, two selected answers, or the signature of an exported function. `F` is written beside its storage where its identity counts, directly or through further calls and fields: `Queue<F, TEntries>`, with an empty struct for each type function. This is the rule that `N` has. A wrapper around the storage of the second type is no substitute, because a caller passes `ref` to a plain `ListBlock<int>`, and there is no `ref` from that value to a wrapper.

**The identity of `N`.** One argument more goes to a class that stores `T[N]` and gives `N` on to another generic definition:

    class Grid<T, N extends comptime<uint32>> { rows: T[N]; box: Box<N>; }
    function touch<N extends comptime<uint32>>(one: mut<Box<N>>, other: mut<Box<N>>): void { … }
    touch<N>(grid.box, other);                     // `other` came from outside of the class

    struct Grid<T, N, TRows>

`grid.box` must be exactly the `Box<N>` that `touch` gets for `other`. A struct that reads the length of `TRows` would make another type of it. So the class needs `N`. It does not need it for a function that only computes with the number: `half<N>()` is `Half<Length<TRows, T>>()`. What counts is whether the parameter of the called function reaches an argument of a generic type or a `typeid`, directly or through further calls. C# cannot compute `T[N]` from `T` and `N`: the length of an `InlineArray` is a constant (CS0182), and a type parameter has no member types (CS0704). So the storage is an argument of its own.

An input that no place keeps is a span and has no extra argument. What decides is the one written body, not its applications:

    function at<N extends comptime<uint32>>(rows: int32[N], i: uint32): int32 { return i < N ? rows[i] : 0; }

    static int At(ReadOnlySpan<int> rows, uint i) => i < (uint)rows.Length ? rows[(int)i] : 0;

A span cannot wait, so a list that is read after an `await` or a `yield`, that is taken, or whose loan is kept or returned is no such input. A field, a local and a result need the type of the list itself, `TRows`. It needs no argument for the end, because the list answers that itself.

Evidence: `type-function`, `constant-length`.

## A returned loan

A returned loan is a `ref`, which costs nothing, but .NET allows no `ref` in an object. A caller that keeps the loan needs a `Loan<T>`, an object with the way to the place. The body serves both, because it returns neither. It returns the place that it found:

    at(i: uint32): borrow<T, this> { return this.rows[i]; }

    internal readonly struct RowsAt<T>(uint i) : Place<Keep<T>, T>
    {
        public ref T Of(ref Keep<T> self) => ref self._rows.At(i);
    }
    internal readonly RowsAt<T> FindAt(uint i) { … the checks of the source …; return new(i); }
    internal ref T At(uint i) => ref this.FindAt(i).Of(ref this);

    ref int place = ref k.At(1U);                                        // used at once
    Loan<int> kept = Loan.Of(k, k.Value.FindAt(1U));                     // kept in an object

- The place has the positions and the objects that the body has found, and which alternative it chose where a function can lend from several. Each check, index, call and change of the source runs once, in `FindAt`. `Of` only reaches the place. A kept loan names the place that the call found, also after other changes of the owner.
- `At` is a wrapper without work. A function without a caller that keeps the loan still has both, because the form does not depend on the callers.
- A function that hands a loan on has the place of its callee inside its own place.
- A loan of `T | null` has a place that can be absent. `Of` then returns the absent place.
- A member of an interface has both forms, because the place of each answer is a different struct: `ref V Get(…)` and `Loan<V> Keep(…)`.

Used at once the loan takes 177 ms, as a plain `ref` 189 ms. Free to inline it takes 188 against 156 ms, handed on through a second function 370 against 347 ms. Evidence: `step`.

## A choice at compile time

    function twin<T>(x: borrow<T>): T | null { if (has<Clone>(x)) { return deep(x); } return null; }      // deep<T extends Clone>

    internal static Maybe<T> Twin<T>(in T x)
    {
        if (CompilerServices.HasClone<T>()) { return new(Deep<T>(in x)); }
        return default;
    }

- The number behind `typeid<T>()` is the number of the program that shared gives, and never a hash of .NET.
- The answer for a type is a constant. Shared gives the types that answer yes. `HasClone` tests each of them with `typeof(T) == typeof(…)` and answers no for the rest.
- A value that the compiler computes, `comptime(size<T>())`, can differ for each `T`. Shared gives the value for every application, and the body has one expression: `typeof(T) == typeof(int) ? 4U : 8U`. A number is compared by its value, `default(N).Value == 4U`. If all applications have one value, that constant stands there. A branch on such a value is a branch of the one body, and .NET drops the other side.
- `is<string>(x)` is `typeof(T) == typeof(string)`, and its side reads the value as `(string)(object)x`.
- Only a union whose alternatives answer differently tests its tag: `x.Tag is 1U`. Shared says which alternatives answer yes.
- A declared union has one struct with one tag for each alternative, whatever `T` is. A test reads the tag if every value of a tested alternative has one of the tested tags. `is<Bad>(x)` for `T | Bad` reads it, because a `T` that is a `Bad` is stored as `Bad`. `is<T>(x)` does not, and a function of the output answers it from the tag. Two alternatives that both name a parameter and can be one type also go to that function.
- `T | Bad` with `T = Bad` is the type `Bad`. The struct of the declaration keeps both alternatives, and its constructor for `T` takes the alternative `Bad` if `typeof(T) == typeof(Bad)`. That constructor is a named function, `Opt<T>.FromT(value)`, and no conversion: for `T = Bad` C# would find two conversions from `Bad` and refuse both (CS0457). A caller with a plain `Bad` makes the struct from it, and takes the `Bad` out of a result.
- A read input that gets such a struct with an alternative that names a parameter stays a `UnionLoan`. The closed form of the input could have other alternatives, and then the tags of the two structs differ.
- A member that only one side uses is asked inside that side. No type without the member reaches it.
- A test on two parameters, such as `has<Same>(pair)` for a `Pair<A, B>`, asks the type `Pair<A, B>`.

.NET knows the constant and drops the other side. Evidence: `asktype`, `generic-policy-evidence-choice`.

## A result that nobody uses

    function run<U>(f: () => U): void { f(); }

If `U` is a task, it runs in the background and reports its failure itself. Every other value ends. The body asks `U` once, where the result is consumed:

    internal static void Run<U>(Executor executor, Function<U> f) => CompilerServices.Discard<U>(executor, f.Invoke());

`Discard` is one function of the output, since it reports a failure to the program. It starts a task and ends another value. A struct with a task inside is another value. Each task of the runtime answers one interface for this, `ITask<T>`. The executor is an input because a range with tasks needs it. A type parameter whose range has no task ends its value with `Ask.End`, and `Task<U>` always runs in the background.

## What a caller supplies

Nothing beside the arguments of the source. The open term in the caller is itself a type of C#, `T`, `Maybe<T>`, `ListBlock<T>` or `Wrap<K, R>`, and the body that receives it asks this type. Two terms are not written as they stand: a field whose type C# cannot write has its storage as the argument, and a number that is computed is the generic struct that computes it, `Less1<N>`.

No caller gets a closed body because its argument is composed.
