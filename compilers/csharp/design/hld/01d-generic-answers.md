# 1d. Answers for generic definitions

Shared says what a generic definition requires ([Generic definitions](../../../shared/design/hld/definitions.md)). This page says how C# expresses each requirement. `layout/generic/answers.ts` gives these answers, and `layout/generic/supplies.ts` says what a caller needs to supply one. [Generic classes](01c-generic-classes.md) describes the types that result.

## The answers

| Need | Range | Answer |
|---|---|---|
| `Call` of a bound member | only own structs (below) | native: a member of the bound |
| `Call` of a bound member | only numbers and own structs without parameters, each with a C# type of its own | native: [a static object for each type](#a-static-object-for-each-type) |
| `Call` of a bound member | anything else | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Call` of a declared function | | native: the arguments and the requirements go on |
| `Call` of a native operation | one C# declaration for all arguments | native |
| `Call` of a native operation | several C# declarations | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Call` of a function value | | native: [an abstract class for each form of function](#a-function-value) |
| `Operate`: `===`, order | only numbers and `char` | native: `IEqualityOperators`, `IComparisonOperators` |
| `Operate`: arithmetic | only numbers | native: `IAdditionOperators` and the others of .NET, in `checked` or `unchecked` as selected |
| `Operate`: conversion | from whole numbers, or between floating-point numbers | native: `CreateTruncating`, `CreateChecked` |
| `Operate`: conversion | from a range with a floating-point number to one with a whole number | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Operate`: `===`, order | a range that admits another type, such as `string`, `boolean`, a struct of the program, a union or a shared object | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Copy`, `End` | no type of the range has an end, and a copy is the plain copy of C# | native: nothing is called |
| `Copy`, `End` | anything else | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface) |
| `Copy` at `x.clone()` | a range with types that have no `clone` of their own, such as `string` | the two rows above: `default(TItems).Copy(x)`, or `x` itself |
| `Lend` | the loan is an input and no place keeps it | native: `in T`, `ref T` |
| `Lend` | a place keeps the loan | native: `Loan<T>` |
| `Lend` | the loan is the result | native: [the place that the body found](#a-returned-loan) |
| `Constant`, the identity of a type | the three properties of a static object for each type | native: [a static object for each type](#a-static-object-for-each-type) |
| `Constant` | anything else | parameter: [a value known at compile time](#a-value-known-at-compile-time) |
| `Shape` | `T \| null`, a class, record or union with arguments | native: `Maybe<T>`, `Box<T, TItems>`. The requirements of the class go on |
| `Shape` | a list, a task or a sequence | parameter: [a type that cannot answer an interface](#a-type-that-cannot-answer-an-interface). `ListBlock<T, TItems>` has the policy of its elements in its type |
| `Shape` | `T[N]`, `F<T>`, the operations of an atomic word | parameter: [a field whose type C# cannot write](#a-field-whose-type-c-cannot-write) |
| `Choice` | the test of `T \| null` for `null` | native: `Maybe<T>.HasValue` |
| `Choice` | a result that nobody uses, of a type with and without tasks | parameter: [a result that nobody uses](#a-result-that-nobody-uses) |
| `Choice` | the alternatives of a union whose types always differ, such as `One<T> \| Two<T> \| Bad` | native: `value.Tag is 7U`, [a choice at compile time](#a-choice-at-compile-time) |
| `Choice` | any other test | parameter: [a choice at compile time](#a-choice-at-compile-time) |

A call whose arguments are closed is no open need. It names the selected function directly.

**Own structs.** The range has only own structs if every type in it is a class of the program that C# stores as a struct, and if each of them answers the interface under no condition beside the bounds of its own declaration. A class that answers only for some arguments, such as `class Box<T> implements When<Clone, Clone<T>>`, is not such a struct, and neither is one that answers the interface twice. `ownStructs` in `layout/generic/answers.ts` tests this.

The range decides and not the program. `R extends Rule<int32>` gets a policy if a library has a number that answers `Rule`, also if no call passes one.

## Native members

An interface that only own structs answer is a C# interface for each of its members. Its first parameter is the type that answers, and the receiver is an ordinary input. These are the interfaces that a policy has as well, so a member has one C# declaration in the whole program:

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

**Why the call goes through `default(R)`.** .NET compiles one machine body for all reference types. In that body the call of a static member, `R.Keeps(…)`, looks the function up while the program runs as soon as the interface names a reference type, as in `Rule<Above, string>`. With `default(R)` the exact struct is known and the call is direct. 100 million calls with a text take 163 ms with a static member, 62 ms with `default(R)` and 61 ms without a generic body. The same holds for every policy: `default(KItems).Same(in a, in b)`. The interfaces of the runtime and of the program have instance members for this reason. A policy answers every member itself, because a default member of an interface would box it. This includes the members that do nothing: `Enter` of a policy without the executor, and `Copy` and `Duplicate` of a type that only moves, which throw. The checker refuses a copy of such a type, so no program reaches them. Three interfaces keep static members. `Extent` of a fixed list returns a span over its storage, and .NET does not remove `default(S)` there: 217 instead of 32 ms for four numbers. `OwnedValue.Release` and `PendingAction.Step`: their input is not a value of the struct that answers, their body is long, and they run once for each end of a shared object. The interfaces of .NET for operators keep their static form. They name only the operand type, which is a number or a struct there.

**The member is inlined.** `default(R)` exists only on paper if the member is inlined. `AggressiveInlining` is a request to .NET and no promise. The times of large receivers below are measurements and not a rule of .NET. Otherwise .NET clears a whole `R` at each call, 846 instead of 161 ms for a struct of 136 bytes. So each member is one call of the selected function and has `AggressiveInlining`. A policy struct has no fields, so the question does not arise there. A function that only forwards to another one keeps an explicit receiver, so that it stays a member of its class. A struct with three texts, with 64 texts and with 64 numbers all take the time of a body of their own. Evidence: `texts`, `receivers`, `large`, `extent`.

**An interface with parameters.** They follow the type that answers: `interface KeepsItems<TSelf, K, V>`. They are the parameters of its declaration and no policies. What one answer needs beside them is a parameter of the struct that answers. A bound can name any term of the function, also a composed one: `where R : struct, KeepsItems<R, K[], …>` is written with the C# form of `K[]`.

**A member that lends its receiver** has `[UnscopedRef]` on that input, in the interface and in every struct. A member with an answer that keeps the receiver takes `Loan<TSelf>`, and every answer and caller follows that form. The declared contract of the range says so (`keepsReceiver`), from every class that answers the interface, used or not. No use of the program enters.

**A member with an answer that needs the executor** has it as its first input, `caller`. The declared contract decides this too. An answer without need of it ignores the input, and a caller that has no executor passes `null!`: such a caller reaches only answers without need of it.

**Copy and end of own structs need a parameter.** The policy of the elements is part of the type of a list, and the types of one program have one C# name each:

    class Row implements Rule { … }                       // nothing to end
    class Node implements Rule { next: Node[]; … }        // recursive
    function keep<R extends Rule>(rule: owned<R>): R[] { return [move(rule)]; }

Closed code has `ListBlock<Row, PlainItems<Row>>` and `ListBlock<Node, ReleaseNode>`. C# cannot find a policy through `R`, so a body without a parameter could only write `ListBlock<R, StoredItems<R>>`, which is another type than the list of its caller. One policy for every own struct would print two more members in each struct and run a release loop over plain rows. A range in which nothing ends, and in which the copy is the plain copy of C#, needs no parameter.

**Two members of one name.** Members of different declarations with one name have interfaces with different names, such as `KeepsItems` and `KeepsItems_2`. C# then chooses by the bound.

**A generic class that answers.** `struct Wrap<K, R> : KeepsItems<Wrap<K, R>, K, uint> where R : struct, KeepsItems<R, K, uint>`. The bounds of the class are those that its members require.

## A static object for each type

.NET has `EqualityComparer<T>.Default`: one object for each `T`, found through the type alone. The program can have the same for its own interfaces:

    function ask<R extends Rule>(rule: R, n: int32): boolean { return rule.keeps(n); }      // int32 and Above answer Rule

    internal abstract class RuleOf<R>
    {
        internal static readonly RuleOf<R> Default = Select();
        internal abstract bool Keeps(in R rule, int n);
    }
    internal static bool Ask<R>(in R rule, int n) => RuleOf<R>.Default.Keeps(in rule, n);

`Select` tests `typeof(R)` once for each type of the range and returns the object of that type. The object holds the policy struct that the type would have as a parameter, so there is one answer for both forms:

    internal sealed class RuleObject<R, TAnswer> : RuleOf<R> where TAnswer : struct, KeepsItems<R>
    {
        internal override bool Keeps(in R rule, int n) => default(TAnswer).Keeps(in rule, n);
    }

It is the answer for an interface that numbers implement beside structs of the program, if every argument of the interface is the type itself or a scalar and the member has no type parameters of its own. Another argument would bring a second type into the object, which may be a reference type. `oneObject` in the same file tests it.

 The native compiler knows the class of the object, so the call is direct: 34 ms for a number and 28 ms for a struct, 31 and 33 ms with a parameter. `typeid<T>()` is a static number in the same way, 33 ms against 36.

This needs three properties of the range, and `staticTypes` in `layout/generic/answers.ts` tests them:

- No reference type and no struct with a type argument. .NET shares one machine body for all reference types, and one for the applications of a struct whose arguments are reference types. A shared body looks the object up at each call: 206 ms for a text, 31 ms with a parameter. The rule also excludes a struct whose arguments are all values. That is more than the measurement shows, and such a type keeps its parameter.
- No two types of the source that are one type in C#. `char` and `uint32` are both `uint`.
- A finite list. A parameter without a bound admits every type.

A test of `typeof(R)` in the body itself needs no object, but it copies the value through `object`: 105 ms for a change of a struct, 82 ms for a text. It also cannot return a loan. Evidence: `typetest`, `statics`.

## A type that cannot answer an interface

`int`, `string`, a function value, a shared object and a type of another assembly cannot implement an interface of ours. A runtime struct cannot answer under a condition on its argument, and one struct cannot answer `Keep<T>` and `Keep<U>`. `string` and `bool` have no `IEqualityOperators`. `IEquatable` and the default comparer exist for them, but they call NaN equal to NaN. `CreateTruncating` turns `300.7` into the byte 255, where the closed conversion of C# gives 0.

    static bool Ask<R>(R rule) where R : struct, KeepsItems<R> …      Ask(5)        CS0315
    static bool Same<K>(K a, K b) where K : IEqualityOperators<K, K, bool> …   Same("a", "a")   CS0311

The caller passes a struct with the operation:

    internal static bool Ask<R, RKeeps>(in R rule, int n) where RKeeps : struct, KeepsItems<R> => default(RKeeps).Keeps(in rule, n);

**One parameter for each member.** `KItems` copies and ends the values of `K` and does nothing else. Each other member that the definition requires of `K` has a parameter of its own: `Map<K, V, KItems, VItems, KHash, KSame>`. Copy and end stay together, because the type alone decides both, and a container has them in its name: `ListBlock<K, KItems>`. One struct with all members of a type would break with a composed term:

    function f<K extends Hash>(x: Wrap<K>) { h(x); }      // h asks Hash of Wrap<K>
    function g<K extends Take>(x: Wrap<K>) { k(x); }      // k asks Take of Wrap<K>

`ItemsWrap<K, KItems>` with both members would require both of `K`, and `f` has one of them. So each pair of a type and a member is one struct with exactly what this member requires:

    internal readonly struct HashWrap<K, KHash> : HashItems<Wrap<K>> where KHash : struct, HashItems<K>
    internal readonly struct HashRow : HashItems<Row>

Evidence: `member-int`, `member-string`, `member-function`, `member-conditional`, `two-bounds-unify`, `equal-string`, `equal-bool`, `copy-int`, and the rows `IEquatable` and `300.7 to byte` of the programs that run. Speed: equal to a closed function in the native build.

## A function value

    function map<T, U extends Copy>(items: T[], f: (item: T) => U): U[] { … out.push(f(item)); … }

    internal abstract class Function<T, U> : Callable
    {
        internal abstract U Invoke(in T a0);
    }
    internal static ListBlock<U, UItems> Map<T, U, TItems, UItems>(in ListBlock<T, TItems> items, Function<T, U> f) …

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

**An arrow in a generic function** has the parameters of that function, `Closure<T, TItems>(…) : Function<T, int>`, if its inputs, its result, its captures or its body mention one of them. An arrow that mentions none has no parameters, so all applications of the function share one class and one object of it.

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

C# has no type functions, no length of an array as a parameter, and no type chosen by another type. Such a field gets a type parameter of its own after the policies, named after the field, and a policy if it has something to end:

    struct Queue<F, FItems, TEntries, TEntriesItems>          Fixed<T, V4<T>>

A list of fixed length is a `Fixed<int, V4<int>>`, an `OwnedFixed` if its elements have an end, or a `ListBlock` if it is large. No bound of C# gives the elements of a type that only the caller knows, so the policy of such a list gives them. It always stands in the head:

    function at<N extends comptime<uint32>>(rows: int32[N], i: uint32): int32 { return i < N ? rows[i] : 0; }

    static int At<TRows, TRowsItems, N>(in TRows rows, uint i) where TRowsItems : struct, FixedItems<int, TRows> where N : struct, Number<uint>
        => i < default(N).Value ? default(TRowsItems).ReadPart(in rows)[(int)i] : 0;
    internal interface FixedItems<T, TRows> : Items<TRows> { Span<T> Part(ref TRows rows); ReadOnlySpan<T> ReadPart(in TRows rows); … }

The runtime has one struct for each of the three forms: `FixedPlain<T, S>`, `FixedOwned<T, S, P>` and `FixedBlock<T, P>`.

The type of an atomic word has a name, `Word<T>`, and the word holds the value itself. Its operations need a parameter. `Interlocked.CompareExchange<T>` takes numbers, `bool` and `char` and throws for a struct, and a pointer is a struct with one address. A word of numbers alone would need none for that, but for its additions. An addition has one instruction for each number type and none for `T`, and a loop of exchanges takes twice the time with four threads:

    class Atomic<T extends Copy> { private readonly word: Word<T>; … }

    internal struct Atomic<T, WordItems> where WordItems : struct, AtomicWord<T>
    {
        internal Word<T> _word;
        internal T Exchange(T v) => default(WordItems).Exchange(ref this._word, v);
    }

The runtime has the policies: `PlainWord<int, AddInt>` for a number, `PlainWord<bool, NoAdd<bool>>` for a type without an addition. Atomicity and order come from the specified operations, as for the closed words: `Interlocked` for every change, and for a read or a write in an open body a plain access with `Volatile.ReadBarrier` after it or `Volatile.WriteBarrier` before it. `Word<T>` contains only widths for which .NET gives this guarantee.

An atomic word of a pointer has the policy `PointerWord<T>`. It stands beside the pointer struct in the output, because that struct belongs to the output too, and it operates on the address in the word: `Interlocked.CompareExchange(ref word.Value.Address, …)`. The output has it only if the program has such a word.

Evidence: `type-function`, `constant-length`, `atomic`.

## A returned loan

A returned loan is a `ref`, which costs nothing, but .NET allows no `ref` in an object. A caller that keeps the loan needs a `Loan<T>`, an object with the way to the place. The body serves both, because it returns neither. It returns the place that it found:

    at(i: uint32): borrow<T, this> { return this.rows[i]; }

    internal readonly struct RowsAt<T, TItems>(uint i) : Place<Keep<T, TItems>, T>
    {
        public ref T Of(ref Keep<T, TItems> self) => ref self._rows.At(i);
    }
    internal readonly RowsAt<T, TItems> FindAt(uint i) { … the checks of the source …; return new(i); }
    internal ref T At(uint i) => ref this.FindAt(i).Of(ref this);

    ref int place = ref k.At(1U);                                        // used at once
    Loan<int> kept = Loan.Of(k, k.Value.FindAt(1U));                     // kept in an object

- The place has the positions and the objects that the body has found, and which alternative it chose where a function can lend from several. Each check, index, call and change of the source runs once, in `FindAt`. `Of` only reaches the place. A kept loan names the place that the call found, also after other changes of the owner.
- `At` is a wrapper without work. A function without a caller that keeps the loan still has both, because the form does not depend on the callers.
- A function that hands a loan on has the place of its callee inside its own place.
- A loan of `T | null` has a place that can be absent. `Of` then returns the absent place.
- A member of an interface or of a policy has both forms, because the place of each answer is a different struct: `ref V Get(…)` and `Loan<V> Keep(…)`.

Used at once the loan takes 177 ms, as a plain `ref` 189 ms. Free to inline it takes 188 against 156 ms, handed on through a second function 370 against 347 ms. Evidence: `step`.

## A choice at compile time

    function twin<T>(x: borrow<T>): T | null { if (has<Clone>(x)) { return deep(x); } return null; }      // deep<T extends Clone>

C# has a native test, `typeof(T).IsAssignableTo(…)`, but inside it `x` is still a `T` without the member (`choice-branch`, CS1061). The policy answers the test, and the body keeps both sides:

    internal interface HasCloneItems<T> { bool HasClone(in T x); }
    internal static Maybe<T> Twin<T, THasClone, TClone>(in T x) where THasClone : struct, HasCloneItems<T> where TClone : struct, CloneItems<T>
    {
        if (default(THasClone).HasClone(in x)) { return new(Deep<T, TClone>(in x)); }
        return default;
    }

- The answer for a type is a constant. Only a union whose alternatives answer differently tests its tag: `x.tag == 1`. Shared says which alternatives answer yes.
- A declared union has one struct with one tag for each alternative, whatever `T` is. A test for some of them reads the tag and needs no parameter, if no two alternatives can become one type: each has another class or another kind, and none is a bare parameter. In `T | Bad` the parameter can itself be `Bad`, and in `One<T> | One<uint8[]>` it can be `uint8[]`. There the type decides, so the test stays a parameter.
- A member that only one side uses is a requirement like any other. Shared proves for each type that reaches the other side only that no call is left. The struct for such a type is `NoClone<T>`, and its member throws.
- A test of the type of a value, `is<string>(key)`, reads the value as that type on its side: `(string)(object)key`. .NET removes the box if the type is the exact one, which the test has established.
- A test on two parameters, such as `has<Same>(pair)` for a `Pair<A, B>`, is one member for the pair.
- The same test at several places is one member.

The native compiler knows the constant and drops the other side. 100 million calls with a number take 41 ms and 39 ms in a closed function, not inlined 156 and 198 ms, with a text 219 and 339 ms. The function needs `AggressiveInlining` if a closed function of this size is inlined: the other side still counts for the size, and the same loop takes 158 ms without it. Evidence: `generic-policy-evidence-choice`.

## A result that nobody uses

    function run<U>(f: () => U): void { f(); }

If `U` is a task, it runs in the background and reports its failure itself. Every other value ends. This is one question about `U`, asked where the result is consumed, and the policy answers it with one member:

    internal interface DiscardItems<T> { void Discard(Executor caller, T value); }
    internal static void Run<U, UDiscard>(Executor executor, Function<U> f) where UDiscard : struct, DiscardItems<U>
    {
        default(UDiscard).Discard(executor, f.Invoke());
    }

- The member takes the value and consumes it once. The struct for a task starts it and reports a failure at the start. The struct for another type ends the value, and is empty if the type has no end.
- The executor is always the first input, because a range with tasks needs it.
- A type parameter whose range has no task ends its value as usual, and `Task<U>` always runs in the background. Neither needs the member.

## What a caller supplies

| The open term in the caller | Supply |
|---|---|
| a parameter with the same need | its requirement: `RItems`, or the bound |
| `T \| null` | copy and end: `MaybeItems<T, TItems>` from the policy of `T`. Comparison: `SameMaybe<T, TSame>`. Another member, and a term that is supplied whole: the requirement goes on for the whole term |
| a list, a class or a record with parameters | copy and end: `StoredItems<ListBlock<T, TItems>>`, `StoredItems<Box<T, TItems>>`. Another member: the struct of this member for the class, `KeepsWrap<K, R, RKeeps>` |
| a list, a task or a sequence, also in the head of a definition | the policy of its elements goes on as an argument of the class |
| a number term | the generic struct that computes it |

No caller gets a closed body because its argument is composed.
