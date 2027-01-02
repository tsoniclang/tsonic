# 1c. Generic classes

One C# declaration serves all applications of a generic class or function.
[Output](01-output.md) holds the tree, the printer and the names. [Answers for generic definitions](01d-generic-answers.md) says what C# expresses by itself and where it needs one more type parameter.

## One declaration for each generic class under rule 62

A generic class or generic record has one C# declaration with all its parameters, also if the program applies it once. No argument, end, copy, constructor or loading cycle splits it. Read the body to write from `groups.written` and every field, binding, call and result with its declared type. A parameter is known by its declaration, never by comparing closed types.

    internal struct Map<K, V, KItems, VItems>
        where KItems : struct, Items<K>, KeyWork<K>
        where VItems : struct, Items<V>

**Parameters.** They stand in the order of the source under the names of the source. A closed application writes the native type that the argument has in an ordinary slot: `int`, `string`, a struct, `Owner` for a shared object. A parameter that no field stores stays in the list.

**Policies.** A parameter has at most one policy parameter, named after it with `Items`. It is present if a method of the class ends, copies or compares values of that parameter, or hands the parameter to a declaration that needs a policy. Its constraints are the interfaces that these methods use. An argument supplies one struct that implements all of them: `PlainItems<T>`, `StoredItems<T>` or a generated one. A policy is a struct, so the .NET compilers resolve each call and remove an end without work. An end that fails throws, and the signature does not change.

**Work chosen by a type.** When the calls at one site of the written body go to different method bodies, the site calls a member of the policy. Shared supplies the site and the selected bodies. The generated policy of each argument forwards to its body:

    internal interface KeyWork<T> { uint Hash(in T key); }
    internal readonly struct TextKeys : Items<string>, KeyWork<string>
    {
        public static uint Hash(in string key) => Hashing.HashText(key);
    }

**Fields whose native type depends on the argument.** An atomic word that can be a pointer is an `int` for a number and an `object` for a reference, and C# has no associated types. Such a field gets a type parameter of its own after the policies, named after the field: `struct Atomic<T, TWord>`. Its operations are members of the policy. This also covers a field `F<T>` of a class with a type function as parameter. Such a field can have something to end, so it gets a policy as well: `struct Queue<F, FItems, TEntries, TEntriesItems>`.

**Loans of a type argument.** A declaration lends the value of its parameter as a whole: `Cell<T>.get(): borrow<T>` gives a `Loan<Maybe<WaitSet>>` for `T = WaitSet | null`, and a `Loan<Function<uint, bool>>` for a function value. Ordinary code lends `T | null` as a reference to the `T` or as no reference. So a caller goes one step further at the place where it takes the result, and that step gives no reference while the value is absent:

    Loan<Maybe<WaitSet>> held = gate.Deref();
    Loan<WaitSet> current = Loan.Field(held, static place => ref Maybe.Reach(ref place.Value));

**Inputs.** An ordinary read of a parameter type is an `in` parameter for every argument: `internal void Append(in K key, V value, Placement place)`. A fixed scalar in the same signature stays a value. Keep owned arguments, explicit copies, writable places, retained loans and the native return form. Use the open self type for the receiver and for each matching occurrence in the signature.

**One body for each method.** An extra type parameter carries what differs, under one of the rules of [part 1d](01d-generic-answers.md). Shared proves the body that is written. C# has no rule of its own that keeps closed types.

## How a generic definition gets its types

**One rule for every spelling.** The native type of a closed application equals the native type of the open form with its arguments put in:

    Spell(List<Row<string, uint32>>)  ==  Spell(List<Row<K, V>>) with K = string, V = uint
    ListBlock<Row<string, uint, PlainItems<string>, PlainItems<uint>>, StoredItems<Row<string, uint, …>>>

So one function spells both, and a generic body and its closed callers agree without a comparison. It asks for the scope of the parameters, the declared type and the closed type, and gives the `Type` with which a variable, an expression, a result or a field is created. Nothing renames a type afterwards. What would break the rule is decided once for each declaration:

- A struct of a generic declaration implements `StoredValue` and is an element under `StoredItems`, also for arguments without an end. `Releases` is a constant made from the policies of its arguments, so a block of plain rows has no loop at its end.
- The placement behind a managed box, a loan cell, an interior word and the names of the storage operations hold for all applications if one of them needs them.
- Where the rule cannot hold, a field gets a parameter of its own, as above. A fixed array of a parameter type and an atomic word are such fields. A function with such a type in its signature has the same parameter.

**Values of a parameter type.** They have three operations, and one function writes each: a transfer `Transfer.Take(ref value)`, a copy `default(KItems).Copy(value)` and an end `default(KItems).End(ref value)`. A body that only moves, lends, ends, copies or compares such values has the same text for every argument. An operator is a need of its own ([part 1d](01d-generic-answers.md#the-answers)). Shared finds the needs and carries them to the callers.

**One policy for each type.** A closed type has one policy struct in the whole program. It is `PlainItems<T>` or `StoredItems<T>` if the type needs nothing else, otherwise a generated struct that implements `Items` and every work that the program asks of this type. So `Map<string, int>` and a `Row<string, int>` inside it name the same policy, and the rule above holds for policies too. `Items` compares as well: `KItems.Same(left, right)` is the comparison of the type, with the operator `==` for a floating-point number, because `Equals` treats two NaN values as equal.

**A closed type without a C# name.** `Map<string, int32>` has the field `Row<string, int32>[]` after substitution, but the output only has `Row<K, V, …>` inside the class. Shared gives the suppliers for closed types that a body writes, and the layout asks no name for any other one. It follows their fields only to find the structs that the output needs. `onlyNamed` in `layout/shape.ts` is the one test.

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

## Calls in a generic definition

A call of a bound member uses the native bound if only own structs can answer it, and the policy of the parameter otherwise ([part 1d](01d-generic-answers.md#native-members)).

**A policy of a generic class.** A generic class that answers through a policy has one policy struct for all its applications. It has the parameters of the class and passes them on:

    internal readonly struct ItemsWrap<K, R, RItems> : Items<Wrap<K, R, RItems>>, TakeItems<Wrap<K, R, RItems>, K, uint>
        where RItems : struct, Items<R>, TakeItems<R, K, uint>

**Arrows.** Shared gives the written body of each arrow beside that of the function. An arrow is one C# method with the type parameters of the function around it. `(): uint32 => typeid<T>()` reads the number that the function got. An arrow in which nothing names a parameter has no type parameters.

**Native operations that only keep their inputs.** The constructor of `Allocation<H, T>` keeps its values and ends none of them, so its call has no executor. Its declaration says so: `keeps: true` for the inputs and `reenters: false` for the operation. Shared reads both for each operation (`needsExecutorExternal`). An operation that ends a value of the program before it returns, such as one that replaces a stored value, must not state `reenters: false`. Such an operation takes the executor as an optional last input, as a function does.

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

The cleanup of the author is a method of the struct. What it requires, such as `release` of an allocator, is a requirement of the class: `struct AllocatedList<T, A, TItems> where A : struct, Allocator<A, T>`.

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

A policy gets its caller with `Transfer.For<T, Policy>(executor)`: it makes the policy value and, if `default(Policy).Called` is true, hands the caller over with `Enter`. `Called` is a constant of each policy, so .NET removes the call for every other one. `StoredItems`, `OwnedItems` and `MaybeItems` pass the caller on to the value inside. A local list of jobs that wait for a task ends the same way: `jobs.End(Transfer.For<Job, CompilerServices.ReleaseJob>(executor))`. A generated policy keeps it with its own type and refuses an end without one.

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

## The result that is a loan

C# has two forms for a loan. A `ref` is an address and costs nothing, but .NET allows no `ref` in an object. A loan that an object keeps is a `Loan<T>`. A function that returns a loan has one body, and its caller says which form it needs ([part 1d](01d-generic-answers.md#a-loan-that-a-caller-uses-at-once-or-keeps)). Such a function lends the whole value for every argument, also where `T` is a union. The caller makes a loan of an alternative itself if it needs one.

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
        void OwnedValue.Release(ref Owner value) => Work<Node<T, TItems>>.Run(ref value);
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

A shared body cannot write `==` between two values of a parameter, and it cannot name a function that has one body for each type. Both become members of the policy of that parameter, called through `default(KItems)` ([why](01d-generic-answers.md#native-members)):

    internal interface HashItems<T> { uint Hash(in T key); }

    internal struct KeyIndex<K, KItems> where KItems : struct, Items<K>, EqualItems<K>, HashItems<K>
    {
        internal uint HashOf(in K key) => default(KItems).Hash(key);
    }

`EqualItems<T>` has `Same` and is part of the runtime. Each function that shared calls `chosen` has one interface of its own with one member. The name of a member is unique in the program, so two functions with the same signature stay two members. A parameter has an interface if a written body uses its member, or if it goes to a parameter that has it.

A closed type at such a parameter has one policy in the whole program, `CompilerServices.ItemsUint32`. It implements every interface asked of this type, and each member calls the function that the program selected for it. Every other container of the type names the same policy, so `List<uint>` stays one type. Copy and end come from the policy that the type has without these members. A type that only moves has no `Copy` there, and `Items<T>` answers for it.

## Physical dependencies and loading cycles

Complete the walk over the stored fields before selecting declarations that only type arguments mention. Traverse every emitted argument transitively, even when its layout has no other use.

.NET refuses a program in which two or more different structs reach each other through fields and type arguments, also if nothing is stored inline:

    struct Node { Arena<Edge> edges; }
    struct Edge { Arena<Node> nodes; }          TypeLoadException

`layout/generic/loading.ts` decides once for the program what to do, before any form. It follows these links:

| From | To | Kind |
|---|---|---|
| a struct | the struct of each field | inline |
| a struct | each struct that an argument of a field's struct names, at any depth | argument |
| `Maybe<T>`, `Fixed<T, …>`, `Interior<T>` | `T` | inline |
| a union | the struct of each alternative | as a field |

A class, an array, a function value and an interface value end the walk. So do their arguments. A struct does not link to its own arguments by naming them again as an argument: in `struct Arena<T> { ListBlock<T, TItems> rows; }` the type `Arena<Node>` has no link to `Node`. With `struct Arena<T> { T first; }` it has one. A union keeps its alternatives in a nested struct. It is therefore already two structs, and a union with a list of itself is refused. A struct with a list of itself is accepted: `struct Node { Arena<Node> children; }`.

A group of structs that reach each other is taken apart in two steps:

1. **A parameter that no field stores.** `Key<Row>` only says which table an index belongs to. If its argument is a link in such a group, the struct does not have the parameter:

       class Key<Row> { index: uint32; }
       class Edge { next: Key<Row>; }          struct Edge { Key next; }
       class Row { edge: Edge; }               struct Row { Edge edge; }

   The source has checked already that no index goes to another table. A field of another declaration that passes the parameter on loses it as well. A function that uses it elsewhere, such as `make<Row>(): Row[]`, has the parameter itself. All other parameters stay, also unused ones.

2. **A box.** In each group that remains, one struct keeps its fields in a `StrongBox<Storage>`, as a struct with a large payload does. `StrongBox` is a class, so the walk ends there. The struct is one that names another member of the group as an argument. Among these, take the one with the fewest type parameters, then the first in the program. So `ObjectValue` gets the box and not `Map`, whose other applications would pay for it:

       type Value = TextValue | ListValue | ObjectValue;
       class ObjectValue { fields: Map<string, Value>; }

Repeat this until no group is left. Every step removes a link, so it ends. A generic declaration has one placement for all its applications.

The box costs one allocation for each value of that struct. Handwritten C# makes such a type a class, with the same allocation. Structs outside of these groups keep their fields inline.

## Local transfers of a parameter type under rule 62

Carry the declared open type of a local into its temporary on a pending return. A transfer from a place of a parameter type takes and clears the home with the local transfer helper. A constructed type retains its own operation.
