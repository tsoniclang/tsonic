# 1c. Generic classes

One C# declaration serves all applications of a generic class or function.
[Output](01-output.md) holds the tree, the printer and the names.

## One declaration for each generic class under rule 62

A generic class or generic record has one C# declaration with all its parameters, also if the program applies it once. No argument, end, copy, constructor or loading cycle splits it. Read the body to write from `groups.written` and every field, binding, call and result with its declared type. A parameter is known by its declaration, never by comparing closed types.

    internal struct Map<K, V, KItems, VItems>
        where KItems : struct, Items<K>, KeyWork<K>
        where VItems : struct, Items<V>

**Parameters.** They stand in the order of the source under the names of the source. A closed application writes the native type that the argument has in an ordinary slot: `int`, `string`, a struct, `Owner` for a shared object. A parameter that no field stores stays in the list.

**Policies.** A parameter has at most one policy parameter, named after it with `Items`. It is present if a method of the class ends, copies or compares values of that parameter, or hands the parameter to a declaration that needs a policy. Its constraints are the interfaces that these methods use. An argument supplies one struct that implements all of them: `PlainItems<T>`, `StoredItems<T>` or a generated one. A policy is a struct, so the .NET compilers resolve each call and remove an end without work. An end that fails throws, and the signature does not change.

**Work chosen by a type.** When the calls at one site of the written body go to different method bodies, the site calls a static member of the policy. Shared supplies the site and the selected bodies. The generated policy of each argument forwards to its body:

    internal interface KeyWork<T> { static abstract uint Hash(in T key); }
    internal readonly struct TextKeys : Items<string>, KeyWork<string>
    {
        public static uint Hash(in string key) => Hashing.HashText(key);
    }

**Fields whose native type depends on the argument.** An atomic word is an `int` for a number and an `object` for a reference, and C# has no associated types. Such a field gets a type parameter of its own after the policies, named after the field: `struct Atomic<T, TWord>`. Its operations are members of the policy. This also covers a field `F<T>` of a class with a type function as parameter. Such a field can have something to end, so it gets a policy as well: `struct Queue<F, FItems, TEntries, TEntriesItems>`.

**Loans of a type argument.** A declaration lends the value of its parameter as a whole: `Cell<T>.get(): borrow<T>` gives a `Loan<Maybe<WaitSet>>` for `T = WaitSet | null`, and a `Loan<Binding>` for a function value. Ordinary code lends `T | null` as a reference to the `T` or as no reference. So a caller goes one step further at the place where it takes the result, and that step gives no reference while the value is absent:

    Loan<Maybe<WaitSet>> held = gate.Deref();
    Loan<WaitSet> current = Loan.Field(held, static place => ref Maybe.Reach(ref place.Value));

**Inputs.** An ordinary read of a parameter type is an `in` parameter for every argument: `internal void Append(in K key, V value, Placement place)`. A fixed scalar in the same signature stays a value. Keep owned arguments, explicit copies, writable places, retained loans and the native return form. Use the open self type for the receiver and for each matching occurrence in the signature.

**Second bodies of one method.** They follow the five reasons of rule 62. A body that needs a fixed argument is a static method of the function container of the module whose first input names that application. A second constructor body is a static factory. One limit of C# has a key of its own: an end that waits, because `Items.Release` is synchronous.

## How a generic definition gets its types

**One rule for every spelling.** The native type of a closed application equals the native type of the open form with its arguments put in:

    Spell(List<Row<string, uint32>>)  ==  Spell(List<Row<K, V>>) with K = string, V = uint
    ListBlock<Row<string, uint, PlainItems<string>, PlainItems<uint>>, StoredItems<Row<string, uint, …>>>

So one function spells both, and a generic body and its closed callers agree without a comparison. It asks for the scope of the parameters, the declared type and the closed type, and gives the `Type` with which a variable, an expression, a result or a field is created. Nothing renames a type afterwards. What would break the rule is decided once for each declaration:

- A struct of a generic declaration implements `StoredValue` and is an element under `StoredItems`, also for arguments without an end. `Releases` is a constant made from the policies of its arguments, so a block of plain rows has no loop at its end.
- The placement behind a managed box, a loan cell, an interior word and the names of the storage operations hold for all applications if one of them needs them.
- Where the rule cannot hold, a field gets a parameter of its own, as above. A fixed array of a parameter type and an atomic word are such fields. A signature with such a type is a second body under the named limit "native form of a signature".

**Values of a parameter type.** They have three operations, and one function writes each: a transfer `Transfer.Take(ref value)`, a copy `KItems.Copy(value)` and an end `KItems.End(ref value)`. A body that only moves, lends, ends, copies or compares such values has the same text for every argument. A conversion, arithmetic, an order, a text built from the value, a type test or a branch on the type depends on the argument. Which parameter positions a body depends on is found once in shared for C# and Mojo, and a call carries the dependence of the callee to its caller.

**One policy for each type.** A closed type has one policy struct in the whole program. It is `PlainItems<T>` or `StoredItems<T>` if the type needs nothing else, otherwise a generated struct that implements `Items` and every work that the program asks of this type. So `Map<string, int>` and a `Row<string, int>` inside it name the same policy, and the rule above holds for policies too. `Items` compares as well: `KItems.Same(left, right)` is the comparison of the type, with the operator `==` for a floating-point number, because `Equals` treats two NaN values as equal.

**Open unions.** A union type with a parameter follows the record: `definitions.union` gives its pattern and arguments, and it has one generic struct. An arm of a parameter type has a named factory, because C# cannot convert implicitly if two arguments are the same type.

**One value or null.** `T | null` has the same form for every `T` that C# cannot make nullable itself: the runtime struct `Maybe<T>`. There is no generated struct for it, and a block of such values has the policy `MaybeItems<T, TItems>`. A number, a string and a handle keep `uint?` and `string?` in closed code. Only there a closed caller converts at the call: An end takes the value out with `Leave()` first. So it cannot end twice, also if its own end fails and the storage around it ends afterwards.

    uint? count = counts.Remove("a").Nullable();

A read loan of `T | null` is a read loan of `T` that can be absent. It is `ref readonly T` with a null reference for the absence, as in `CollectionsMarshal.GetValueRefOrNullRef`, and `Loan<T>` without a source if the loan is stored. So `Map.Get` returns the address of the value, copies nothing and allocates nothing, and an atomic word inside the value is the word itself:

    internal ref readonly V Get(in K key)                       ref readonly Row row = ref rows.Get(key);
    return ref Unsafe.NullRef<V>();                             if (!Absent.Is(in row)) { total += row.Count; }

Closed code reads a number, a string or a handle from such a result with `Absent.Read(in result)`, which gives `uint?` or `string?`. If the argument for `T` is itself a union or has a null of its own, the class keeps its form, and the closed caller removes the second level at the call, because source `null` is one state:

    Int32OrString old = table.Replace(1, 42).Item;      // Maybe<Int32OrString>: an absent one holds the union with tag zero

In the other direction, a union with tag zero becomes the absent `Maybe<T>` or the absent loan. `UnionLoan` is left for a loan of two or more alternatives that do not lie in one union.

**Order of the work.** Names and policies of every generic declaration, then the closed layouts, then the bodies. Policies are a fixpoint over the declarations: a parameter has one if a field stores the value in a block, if a written body ends, copies or compares a value of it, or if it is handed to a declaration that has one at that position. Every step reads the selected bodies and never the emitted text.

**An atomic value.** C# copies a struct before it calls a method on a read-only reference to it, unless the method is `readonly`. A copy of an atomic word is another word. So a place that holds an atomic value or an interior cell is passed and returned with `ref`. In a generic declaration one argument decides for the parameter: if any application has such a value for `T`, each input and result of type `T` in that declaration uses `ref`. The change is one of spelling only, since both forms pass an address:

    internal static ref T Deref<T, TItems>(in Arc<T, TItems> @this)       // Arc<Atomic<int32>> is in the program
    internal static ref readonly T Deref<T, TItems>(in Arc<T, TItems> @this)   // otherwise

## Records and containers in generic definitions under rule 62

A record type with a generic alias is a generic struct. The alias declares its parameters, and every closed record that applies the alias supplies the arguments:

    type Row<K, V> = { key: K; value: V };      internal struct Row<K, V>
                                                {
                                                    internal K _key;
                                                    internal V _value;
                                                }

Shared gives the alias and the arguments of a closed record. A record without an alias keeps the name of its fields. A `Block<T>` and an `UnsafeCell<T>` are native generic types, so the field `Block<Row<K, V>>` is written `Block<Row<K, V>>`. A nested application takes the parameters and policies of the enclosing declaration. An argument that is closed in the source stays closed.

Assignment replaces a value whose end has nothing to do. A value of a parameter type goes through the policy.

A union with parameters is one struct as well: `Result<T, TItems>` for `type Result<T> = Ok<T> | Bad`. An alternative has the name of its class, `ok` and `UnionTag.Ok`, unless the written unions contain two applications of that class. The tag is the one of the first application, so all applications read and write the same number. `UnionLoan.From` and `UnionLoan.Snapshot` have the parameters of the union.

**The number of an alternative.** It belongs to the class, not to the application: `One<uint>` and `One<string>` have the same `UnionTag.One`, since one struct and one function body stand for both. A union with two applications of one class, such as `One<int32> | One<string>`, gives each of the two its own number. A value is tested with the numbers of the struct or the loan that it is in, also where its type is narrower at that point. If a loan goes to a union that numbers an alternative in another way, `UnionLoan.Renumber` gives it the number of that union and keeps its place:

    function both(x: One<int32> | One<string> | Bad): uint32 { … }
    function lend(x: One<int32> | Bad): uint32 { return both(x); }

    return Both(x.Renumber(12U, 13U));

`layout/union.ts` decides the number (`armTag`, and `storedTag` for a value that exists already).

## Native requirement calls under rule 62

A shared body calls a function of an interface through the policy of the parameter, as it does for a chosen function ([below](#what-a-policy-adds-for-its-type)):

    interface Step { next(this: mut<this>, n: int32): int32; }
    function advance<R extends Step>(value: mut<R>, n: int32): int32 { return value.next(n); }

    internal interface NextItems<T> { static abstract int Next(ref T self, int n); }

    internal static int Advance<R, RItems>(ref R value, int n) where RItems : struct, Items<R>, NextItems<R>
    {
        return RItems.Next(ref value, n);
    }

    internal readonly struct ItemsFirst : Items<First>, NextItems<First>
    {
        public static int Next(ref First self, int n) => self.Next(n);
    }

This is the only form. A struct constraint such as `where R : struct, IStep` cannot serve a number, a text or a class of another assembly, so it would need a second form beside it. .NET compiles the body for each struct policy and calls the function directly. There is no interface object, no allocation and no dynamic lookup. `value` goes by `ref` if the function changes it and by `in` otherwise.

The member takes its inputs and its result from a function that answers. All types that answer have to agree on them. The own type can differ, where it stands alone: `merge(other: this)`, and the parameters of the interface can. A body keeps its closed types if they do not agree, if the function has type parameters of its own, if it needs the executor, or if the type is a class with one shared object.

**An interface with parameters.** The bound can name other parameters of the function, such as `R extends Rule<K, V>`. The interface of the member then has these parameters too, after the own type and with the policies that its signature needs:

    interface Rule<K, V> { take(this: mut<this>, facts: mut<Facts<K, V>>, n: uint32): boolean; }
    function run<K, V, R extends Rule<K, V>>(rule: mut<R>, facts: mut<Facts<K, V>>): boolean { return rule.take(facts, 1); }

    internal interface TakeItems<R, K, V, VItems> where VItems : struct, Items<V>
    {
        static abstract bool Take(ref R self, ref Facts<K, V, VItems> facts, uint n);
    }

    internal static bool Run<K, V, R, VItems, RItems>(ref R rule, ref Facts<K, V, VItems> facts)
        where VItems : struct, Items<V> where RItems : struct, Items<R>, TakeItems<R, K, V, VItems>
    {
        return RItems.Take(ref rule, ref facts, 1U);
    }

Shared supplies the open signature of every such call with its requirement. The names of the parameters are those of the first function that makes the call. Two calls share one member if their bounds are applications of the same interface and agree on each argument that is a closed type. Each other argument of the bound is one parameter of the calling function, and no parameter stands there twice.

A value of such a parameter goes to the member as `in V` for reading, as `ref V` for changing and as `V` for keeping it. The policy of a closed type writes its closed types at the same places and passes the input on.

A body keeps its closed types under the reason of a named limit in these cases: an argument of the bound is a composed type such as `K[]`, the signature contains `V | null` or a fixed array of a parameter, or the function returns a loan of a type with parameters.

**A generic class that answers for an interface.** All applications of the class share one policy. It has the parameters of the class and passes them on:

    class Wrap<K, R extends Rule<K, uint32>> implements Rule<K, uint32> { rule: R; take(key: K, value: uint32): uint32 { … } }
    function both<K, R extends Rule<K, uint32>>(rule: Wrap<K, R>, key: K): uint32 { return run(rule, key, 3); }

    internal readonly struct ItemsWrap<K, R, RItems> : Items<Wrap<K, R, RItems>>, TakeItems<Wrap<K, R, RItems>, K, uint>
        where RItems : struct, Items<R>, TakeItems<R, K>

So `both` has one body, which calls `Run<K, uint, Wrap<K, R, RItems>, ItemsWrap<K, R, RItems>>`. The parameters of the interface are read from the function of the class that answers. The class keeps one policy for each closed type if that function needs closed types itself, or if its signature gives a composed type for a parameter of the interface. Then a body that gives `Wrap<K, R>` to such a parameter also keeps its closed types. `layout/generic/applied.ts` collects these classes, and `layout/generic/asking.ts` the parameters whose policies have such a member. A function chosen for each closed type, such as `hash`, has no generic form: its callers keep closed types when they give it a composed type.

**Arrows.** An arrow in which no type, type identity, compile-time choice, call or requirement names a parameter is written once for all applications of the function around it. The environment, the dispatch and the calls then name the arrow of the body that is written (`layout/generic/arrows.ts`). The same holds for the arrows inside it. An arrow that names a parameter keeps the function around it closed: `(): uint32 => typeid<T>()` has one body for each `T`.

**Native operations that only keep their inputs.** The constructor of `Allocation<H, T>` keeps its values and ends none of them, so its call has no executor. Its declaration says so: `keeps: true` for the inputs and `reenters: false` for the operation. Shared reads both for each operation (`needsExecutorExternal`). An operation that ends a value of the program before it returns, such as one that replaces a stored value, must not state `reenters: false`. If the value of one application then ends with the executor, that application has a call of its own.

**Closed bodies.** A body with closed types asks for no policy of a parameter.

**A receiver that an answer keeps.** One class can keep a loan of itself where another one only uses it. All answers of a member take the receiver in one form. If at least one of them keeps it, the member takes a `Loan<R>`, and every caller supplies that loan:

    internal interface LeaveItems<R, K, V> { static abstract bool Leave(Loan<R> self, ref Facts<K, V> held, in Id scope); }
    public static bool Leave(Loan<Scan> self, ref Facts<Id, Mark> held, in Id scope) => ScanFunctions.Leave(ref self.Value, ref held, in scope);

If a caller keeps the result of a member, the member returns a `Loan<Body>`. All answers then do so, and a caller that only reads the result writes `.Value`.

`keptReceivers` in `emit/module.ts` collects these members before the first body is written. `keptReceiver` in `emit/types/signature.ts` answers for the call.

A C# signature has no failure mode. A selected failure keeps its local cleanup and handler. Where the written body has a continuation for an end that is total in one application, the same handler stands there and never runs.

## The end of a generic struct

A generic struct with anything to end in one of its applications has one method `End()`. It calls the cleanup of the author, then ends the fields in reverse order and clears the place:

    internal void End()
    {
        this.Close();
        Transfer.End<V, VItems>(ref this._value);
        this._rows.End();
        this = default;
    }

A field that a parameter writes ends through its policy, and a field with a struct of its own through the `End()` of that struct. An application without a duty has a policy whose end does nothing, so the same method costs nothing there. Each field ends also when an earlier one fails, and the first failure leaves at the end.

A declaration that contains itself, such as `class Tree<T> { value: T; kids: Tree<T>[]; }`, implements `PendingAction` itself. `End()` is `Work<Tree<T, TItems>>.Run(ref this)`, and its list goes to the stack of the pending ends as a `ListStep<Tree<T, TItems>, …>`. So the depth of a tree does not become the depth of the call stack. A cycle that only closes through an argument, such as a `Scope` in the `Map<string, Scope>` of a `Scope`, ends in nested calls. Its depth is the depth of the value.

The cleanup of the author can need a closed body, for example since it calls `allocator.release` or computes with a value of a parameter. Then there is one body for each application, and C# has no way to choose between them by the arguments alone. The struct gets one more type parameter for the end. It is an empty struct that forwards to the body of that application, so the call is direct and costs no field:

    internal struct AllocatedList<T, A, TEnd> where TEnd : struct, EndHook<AllocatedList<T, A, TEnd>>
    {
        internal void End() { TEnd.End(ref this); … }
    }
    internal readonly struct HookAllocatedListUint8Heap : EndHook<AllocatedList<byte, Heap<byte>, HookAllocatedListUint8Heap>>

A body that names such a type with parameters of its own is closed as well, as it is for every other extra parameter. A cleanup that has one body for all applications stays a method of the struct.

A cleanup can keep a loan of its receiver in an object, such as `let edit = new Edit(this.child)`. Such a cleanup takes a `Loan` of the struct. `End()` moves the struct into a cell for the call and puts it back before the fields end, also when the cleanup fails. So a field that the cleanup changed ends with its new value. A struct without parameters does the same.

**An end that needs the executor.** A function value, a cleanup of the author or a policy can need the executor of the caller for its end ([part 5a](05a-executor-boundary.md#release)). Shared says so for each application. If one application of a class needs it, the one `End` of the class has it as an input with a default, so the other applications and their callers stay as they are:

    internal struct Waiting<T, TItems> : StoredValue<Waiting<T, TItems>> where TItems : struct, Items<T>
    {
        internal void End(Executor executor = null!)
        {
            Transfer.End<T, TItems>(ref _value, executor);
            _rows.End(Transfer.For<Row<T, TItems>, StoredItems<Row<T, TItems>>>(executor));
            this = default;
        }
    }

A policy gets its caller with `Transfer.For<T, Policy>(executor)`: it makes the policy value and, if `Policy.Called` is true, hands the caller over with `Enter`. `Called` is a constant of each policy, so .NET removes the call for every other one. `StoredItems`, `OwnedItems` and `MaybeItems` pass the caller on to the value inside. A local list of jobs that wait for a task ends the same way: `jobs.End(Transfer.For<Job, CompilerServices.ReleaseJob>(executor))`. A generated policy keeps it with its own type and refuses an end without one.

A function with one body for several applications follows the same rule. Shared says for each application whether it needs the executor. If all of them do, or if the body has one application, the executor is the first input. If only some of them do, it is the last input and has a default:

    internal static void Retire<T, TItems>(in Allocation<Header, T> id, Executor executor = null!) where TItems : struct, Items<T>

A caller that has the executor passes it. A caller that has none belongs to an application whose end never asks for it, so it leaves the input out. `Routines.needsExecutor` and `Routines.optionalExecutor` decide this from the applications of the body, and the printer reads `Routine.optionalExecutor`.

A task and a sequence end themselves with what they got at their start. So their policy is `StoredItems<Job<T, TItems>>` and `StoredItems<Cursor<T>>` of the runtime everywhere, in closed and in generic code, and no caller is handed over. The name of a task contains the policy of its result, so a parameter that only a task holds has a policy too.

The class and the second method of a function that waits or yields have the type parameters of that function:

    internal static Cursor<T> Two<T, TItems>(T a, T b) where TItems : struct, Items<T>
    {
        return Cursor<T>.Import(Items39<T, TItems>(a, b));
    }
    private static IEnumerator<T> Items39<T, TItems>(T a, T b) where TItems : struct, Items<T>

A native call that serves all applications of a class, such as the constructor of `Allocation<H, T>`, only keeps its inputs. It ends none of them and has no executor.

## Two physical forms of one function

C# has two forms for a loan. A `ref` is an address and costs nothing, but .NET allows no `ref` in an object. A loan that an object keeps is a `Loan<T>`. Most functions need one of the two. `Rc.deref` needs both: one caller reads the result at once, another one stores it in a cursor.

    internal static ref T Deref<T, TItems>(this in Rc<T, TItems> @this) where TItems : struct, Items<T>
    internal static Loan<T> DerefLoan<T, TItems>(this Loan<Rc<T, TItems>> self) where TItems : struct, Items<T>

Such a function has a body for each physical form that the program uses. `layout/generic/stored.ts` finds the form of a body:

- It starts from two facts of shared for the result and for each declared binding: the loan is stored, or the loan goes to an interface.
- A caller names the form that it calls. So the forms of the called bodies belong to the form of the caller. Repeat this until no function gets another form. Each round starts at the forms of the round before, so two bodies that differ stay different. The forms are counted for each function: the same number in two functions counts twice. A call through a policy is left out, because the policy names the function.
- A type argument is never an input. Two applications with the same facts share one body.

The plain form keeps the name of the source. The name of the other one ends in `Loan`. A third form of a caller has the number 2 after it. The two names differ everywhere, because C# prefers a member of a struct to an extension method of the same name.

A cleanup hook has one caller, the `End` of its struct. If the hook has two physical forms, the class gets the parameter `TEnd`, as in "The end of a generic struct".

A function that returns its parameter as a loan, `at(i): borrow<T>`, lends the whole value for every argument. Its result is `ref readonly T` also where `T` is a union, and the caller makes a loan of an alternative itself if it needs one.

Each additional body counts under reason 5 of rule 62 with the name "stored reference". Without this split one stored use would turn every `Deref` into a `Loan<T>`, and a cleanup would need its receiver in a managed cell. Shared has no such split: Rust and Mojo write both uses with one lifetime parameter.

## Lists and native operations in generic definitions

**Lists.** A list is always `ListBlock<T, TItems>`, and its policy as an element or as an argument is the runtime struct `StoredItems<ListBlock<T, TItems>>`. A list in a local or in a field ends with `list.End()`. There is no generated policy for a list type, because such a struct could name only the closed type. A list inside a recursive group of types is the exception. Its end goes through the step that releases the group without recursion.

**Native operations.** An operation of a native class whose C# declaration is the same for all arguments has one key. `layout/generic/operation.ts` gives these operations to the shared definitions. Otherwise shared treats `Allocation<int, Header>.Count` and `Allocation<string, Header>.Count` as two different steps, and every method that calls one of them is written again for each argument.

A list that no operation grows is a C# array where its type is closed: `var xs = new int[2]`. A body for several applications knows the element only as `T` and ends it through the policy, so its list is `ListBlock<T, TItems>`. Every list that such a body takes over or changes in place belongs to the same storage group. So `size<int32>([1, 2])` with `size<T>(items: owned<T[]>)` builds a `ListBlock` at the caller. A list that is only lent for reading stays an array and is passed as a `Slice`.

A function that only reads its list takes a `Slice`, whatever the elements are: `static uint Size<T, TItems>(Slice<T> items)`. A reader ends no element, so it needs no policy for them, and one body serves a caller with an `int[]` and a caller with a `ListBlock<Job, …>`, which passes `jobs.Part()`. An input whose loan is stored keeps the `ListBlock`.

## No protection without need

A `try` statement with a `finally` is written only if both parts hold a statement. `Frame.protect` decides this after both are written. With an empty `finally` the statements of the block become part of the surrounding block. With an empty block only the ends are left, and they follow without a `try`.

A value has an end only if something happens there: a hook of the program runs, a native resource closes, or a part of it has such an end. A class that holds numbers, texts, lists and other such classes has none, because .NET reclaims it. `ShapeTable.released` holds this for each closed type, and `hasEnd` in `emit/types/declared.ts` answers for a value. Without an end there is no release in the cleanup, no `try` for it, and a move is a plain assignment:

    return new Plain(PartOf(a), new Use(PartOf(b), Point(b)));

In a body with parameters a value whose declared type names a parameter keeps its end, because another application can have something to do there.

## A generic class with one shared object

The handle of such an object is the `Owner` of every other shared object, and its struct holds the fields. A policy for the handle cannot be a `StoredItems`, since the handle does not know its struct. The struct ends the object through the handle, and `OwnedItems<Node<T, TItems>>` is the policy of a place that holds one:

    internal struct Node<T, TItems> : OwnedValue, PendingAction where TItems : struct, Items<T>
    {
        internal Maybe<Owner> _next;
        internal T _value;
        static void OwnedValue.Release(ref Owner value) => Work<Node<T, TItems>>.Run(ref value);
    }

A chain of such objects ends in steps, as a list of a recursive struct does. A field with the class itself goes to the stack of the pending ends with the struct as its action.

## One call for a native class with parameters

A native class that keeps the values of its parameters, such as `Allocation<H, T>`, has one bridge for each operation. The bridge has the parameters of the class:

    internal static ref T N5<H, T>(Allocation<H, T> a0)
    {
        return ref a0.value();
    }

So a body with parameters can call it, for example `N5(in this._claim._address)` in `Ticket<T>`. C# infers the parameters. The values cross as they lie in their slots, without a conversion. A bridge that converts a closed type, such as a text or a range, keeps one form for each application.

## What a policy adds for its type

A shared body cannot write `==` between two values of a parameter, and it cannot name a function that has one body for each type. Both become static members of the policy of that parameter:

    internal interface HashItems<T> { static abstract uint Hash(in T key); }

    internal struct KeyIndex<K, KItems> where KItems : struct, Items<K>, EqualItems<K>, HashItems<K>
    {
        internal uint HashOf(in K key) => KItems.Hash(key);
    }

`EqualItems<T>` has `Same` and is part of the runtime. Each function that shared calls `chosen` has one interface of its own with one member. The name of a member is unique in the program, so two functions with the same signature stay two members. A parameter has an interface if a written body uses its member, or if it goes to a parameter that has it.

A closed type at such a parameter has one policy in the whole program, `CompilerServices.ItemsUint32`. It implements every interface asked of this type, and each member calls the function that the program selected for it. Every other container of the type names the same policy, so `List<uint>` stays one type. Copy and end come from the policy that the type has without these members. A type that only moves has no `Copy` there, and `Items<T>` answers for it.

A body stays closed if it compares a parameter by order, computes with it, converts a number to it or from it, or passes a type that contains a parameter where a member is asked.

## Physical dependencies and loading cycles

Complete the walk over the stored fields before selecting declarations that only type arguments mention. Traverse every emitted argument transitively, even when its layout has no other use.

.NET refuses two structs that reach each other through the arguments of generic structs, also if nothing is stored inline:

    struct Node { Arena<Edge> edges; }
    struct Edge { Arena<Node> nodes; }          TypeLoadException

It accepts a struct that only reaches itself this way, such as `struct Node { Arena<Node> children; }`.

Often no value of the argument is stored at all. `Key<Row>` only says which table an index belongs to:

    class Key<Row> { index: uint32; }
    class Edge { next: Key<Row>; }          struct Edge { Key next; }
    class Row { edge: Edge; }               struct Row { Edge edge; }

If an argument for such a parameter closes a cycle in the program, the struct does not have the parameter: `struct Key { uint index; }`. The source has checked already that no index goes to another table. `layout/generic/loading.ts` decides this once for the declaration, before any form. A field of another declaration that passes the parameter on loses it as well. A body that uses the parameter in any other place, such as `make<Row>(): Row[]`, has one body for each application. All other parameters stay, also unused ones.

A cycle through a stored argument remains. Find the cycles through two or more declarations once, in the order of the program, and cut each at its first field whose class is generic and whose storage needs no parameter that lies on the cycle.

A class that is cut anywhere keeps its fields in one storage struct and nothing beside it. The storage struct has the references to values of a parameter type as `object`, and only the parameters that a field stores inline. A cycle that only consists of values stored inline would be a struct that contains itself, and the language refuses it. So every cycle has a field that can be cut. In `Node → Arena<Edge> → Edge → Maybe<Arena<Node>>` the last field stores its arena inline and stays as it is, and `Arena<Edge>` is cut.

    internal struct ArenaStorage { internal object _block; internal uint _count; }

    internal struct Arena<T, TItems> where TItems : struct, Items<T>
    {
        private ArenaStorage _storage;
        private ListBlock<T, TItems> Block => Unsafe.As<ListBlock<T, TItems>>(_storage._block);
    }

    internal struct Node
    {
        private ArenaStorage _edges;
        [UnscopedRef]
        internal ref Arena<Edge, PlainItems<Edge>> Edges => ref Unsafe.As<ArenaStorage, Arena<Edge, PlainItems<Edge>>>(ref _edges);
    }

Two facts carry this, and neither compares two layouts. A struct whose only field is another struct has that struct at offset zero, with the same size, alignment and reference map. And `_block` only ever receives a block of exactly this type, because the constructor and the methods of `Arena` are its only writers. The returned reference lives as long as the reference to the node, which `UnscopedRef` states to the compiler. A test for each cut class compares size and alignment, and runs a collection between a write through one form and a read through the other.

## Local transfers of a parameter type under rule 62

Carry the declared open type of a local into its temporary on a pending return. A transfer from a place of a parameter type takes and clears the home with the local transfer helper. A constructed type retains its own operation.
