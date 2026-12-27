# 3. Loans and releases

Which form a loan has in Mojo, which rules this backend checks for it, and how the plan of releases in `Program` is written. Who may lend, and when something is released, is decided by the shared compiler.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan`, `layout/layout`, `emit/types/typing` | the form of a loan, the origin parameters and the input convention | whether a loan is allowed |
| `layout/release` | whether Mojo may release a type by itself | the order of releases, which is in `Program` |
| `emit/operations/transfer` | `Move`, `Copy`, `Borrow`, `Write` | |
| `emit/values/place` | a place as an expression: field, element, arm, referent, payload | |
| `emit/slots/moved` | whether Mojo follows a place, and moves out of it | |
| `@program/targets/releases`, `@program/targets/exits` of the shared compiler | the lists of releases of a body without those that do nothing; the exits of each operation, and which releases can fail | what this target adds: the types of `layout/release`, and the places of `emit/slots/space` |
| `emit/slots/plan` | builds both for a body, with everything else that is known about it before it is written | |
| `emit/slots/space`, `emit/slots/home` | which slots are in a `Space`, a `Keep` or a field of the frame | |
| `emit/slots/variable` | the block in which each variable is declared: the innermost one with every use. A release that runs behind a finalizer is a use there, outside of the `try`. | |
| `layout/step` | which types are released by steps ([section 9](#9-deep-structures)) | |
| `emit/control/scope` | which releases belong to each way out: the end of a scope, `return`, `break`, `continue`, an error | |
| `emit/releases/handler` | the `try` around statements that release the same when they fail. In JavaScript it is around a whole region with a number for its list; Mojo has to see at compile time what is there. | |
| `emit/releases/release`, `emit/releases/ending` | a list of releases and the calls that end each value | which edge supplies the list |
| `emit/types/struct`, `emit/types/dispatch` and `emit/releases/step` | release methods for records and classes, dispatch values and numbered steps | |
| `emit/releases/flags` | an owner that is there only on some ways | when the flag changes: `flags` in `Program` |
| `runtime/storage/place` | the functions that make a loan, and those that take from a place that Mojo does not follow | |

## 2. The forms of a loan

Let the result type perform a permitted origin conversion. A read view of a mutable span is the span itself with read access. A stored loan, erased block or partly moved object retains its existing ownership proof. State the lifetime, active arm or initialized range beside any operation that relies on it.

| Form | Mojo | Reads | Changes |
| --- | --- | --- | --- |
| value | the type itself | the value | no |
| reference | an input `x: T` | the place | no |
| reference for change | an input `mut x: T` | the place | yes |
| reference that keeps the address | an input `ref[ImmUnsafeAnyOrigin] x: T` | the place | no |
| pointer | `Pointer[T, ImmUnsafeAnyOrigin]` | `p[]` | no. Mojo refuses it: "expression must be mutable" (P18). |
| pointer for change | `Pointer[T, MutUnsafeAnyOrigin]` | `p[]` | yes |
| view of a slice | `Span[T, ImmUnsafeAnyOrigin]`, `Span[T, MutUnsafeAnyOrigin]` | elements | as its origin says |
| loan of a union | `Optional` of the loan of the arm, or a tag with the loan of the arm ([section 4](#4-loans-that-can-be-missing)) | after a test | no |

**Why a wildcard.** The exact origins of Mojo refuse programs that the shared compiler has proved, such as `swap(row[i], row[j])`. Within the scope of an automatic value the wildcard keeps it alive through the last use of the pointer. It cannot extend a branch or a call of `step`. Mojo otherwise frees a text after its last use, and with an untracked origin that is before the loan is read (P2).

**A place inside something** also gets a wildcard: `unionarm`, `Space.at`, `Box.at` and the places of a map give `ref[Around[…]]`. If a function gives a reference with the exact origin of the owner, Mojo refuses to move the owner afterwards as long as any loan with a wildcard is used later: "value cannot be consumed, because it is used later" (P31).

**What the wildcard does not do.** The manual of Mojo says so, and it was tried (P18). Mojo no longer checks that two inputs do not overlap: `f(p[], p[])` with one input for change is accepted. It does not stop a move of the owner, and it proves nothing about a value after its function has returned. So the wildcard is allowed only under the rules of [section 5](#5-rules-for-loans).

**Structs that contain loans.** Mojo refuses a wildcard in a field: "struct fields cannot expose AnyOrigin in their type". So such a struct has a parameter: `origin_r` if it contains loans for reading, `origin_m` if it contains loans for change, both if it has both. All its uses give the wildcards:

    struct Env[origin_r: ImmOrigin, origin_m: MutOrigin]:
        var view: View[Self.origin_r]
        var count: Pointer[Int32, Self.origin_m]

    def run(mut env: Env[ImmUnsafeAnyOrigin, MutUnsafeAnyOrigin]) -> …

All the read origins of the struct share one parameter. All the mutable origins share the other. `TypeContents` supplies the closed type facts. `Layout.reads` includes references to owners of function or interface values, since each such value carries a read pointer. A scalar loan passed by value needs no origin. A constant kept in the loop uses the same loan forms as other places ([part 2 §11](02-values.md)).

**Releasing a field.** A generated step takes a value with the wildcard origins of its parameter. A field carries the origins of its enclosing struct even when the release takes its value out of one or more mutexes. At the step call, `emit/releases/ending` gives the value those wildcards once, using the type after the takes. A direct method call keeps the field origins.

**Interior origins.** Since 1.3.0 what Mojo's own library lends from inside a value, such as `Span(list)` or `Optional.value()`, has an origin that a change of the value ends. A statement such as `s = "0" + s` is refused. So `emit/slots/operand` takes the new text into a name before it is stored, and loans that stay are made by `runtime/storage/place`.

## 3. Which form a loan gets

The closed type and access determine the form. Apply the first table to a variable, field, capture, result or collection element. The second table shows where a pointer can be omitted.

| Type | Loan for reading | Loan for change |
| --- | --- | --- |
| number, `boolean`, `Index<N>`, a union of only these and `null` | the value | pointer |
| other union | loan of a union ([section 4](#4-loans-that-can-be-missing)) | pointer to the whole union |
| `Slice<T>` | view | view |
| function, interface | the dispatch number, object pointer and any slice count ([part 4](04-functions.md#6-function-values)) | pointer to the variable with the value |
| a loan, such as the content of a variable of the type `borrow<T>` or `mut<T>` | the same loan, for reading | pointer to the variable |
| everything else | pointer | pointer |

| Where the loan is | A pointer of this table is there |
| --- | --- |
| input | a reference: `x: T`, `mut x: T` |
| input for reading of a type of a library, and of a type that owns a native class, an `Atomic` or a `Mutex` in place | a reference that keeps the address. The call is `f(lend(place)[])`. |
| slot that names a place whose way is fixed | nothing: every use is written as the place itself |
| any other slot, result of a function, field, capture, item of a list | a pointer |
| behind a function value or an interface value | the pointer in the environment or the object |
| input of a library | what the library declares ([part 6](06-libraries.md#5-forms)) |

**Why a loan of a number is its value.** Nobody can change the place while the loan for reading lives, and a number has no address that a program can see. So the value says the same as the place. Mojo passes numbers and `Optional[Int32]` by value also if an input is declared `x: T`. A pointer to such an input leads into a frame that is gone, and the address checker did not notice it (P18). Here no such pointer is made.

**Types of a library.** A struct of a library can be one that Mojo passes in registers. So an input for reading of such a type is always the reference that keeps the address. Structs of the output, texts, lists and arrays are passed by address (P26). An input `x: T` is `readonly` for the optimizer of Mojo, and `store` writes an `Atomic` behind a loan for reading. So a type that owns an `Atomic` or a `Mutex` in place has the reference that keeps the address too: this one has no such mark.

**A slot that names a place.** A temporary gets a loan and keeps it while it is there, so nothing can replace that place. If the way to the place has only fields and an input, the temporary has no variable. `x += 1` is such a loan in core, and `x += 1` in Mojo.

**Copies for reading inputs.** The shared verifier's `Facts.spare` proves
that the place stays unchanged through the call. Pass that place directly,
including through borrowed fields. If computing the address must happen
before another argument, bind a Mojo reference at the copy operation.
A widening that constructs an owned union still needs its payload.


**A local loan can have its own variable.** For example,

    export function go(a: mut<int32>): void { let p: mut<int32> = a; p = 5; }

    def go(mut a: Int32):
        var p = lendmut(a)
        p[] = 5

It never gets a stronger loan than its type has.

**A loan of a loan.** A place that holds a pointer is read through it, so a loan of `p` for the place that it refers to is the same pointer. Only a loan for change of the variable itself, such as `mut<borrow<T>>` inside an environment, is a pointer to a pointer.

**Function and interface values.** The pointer `Pointer[NoneType, ImmUnsafeAnyOrigin]` hides the concrete type. The caller must keep the object and its loans alive. The selected code recovers the environment or receiver with `known` in `runtime/storage/object`. It uses the capture access of `ClosureBuild` or the receiver access of the selected method. P27 checks two environment lifetimes.

## 4. Loans that can be missing

A loan for reading that can be missing is a loan of a union with `null`. Mojo needs a form for the loan of every union, so this section has them all.

**The loan for reading of a union is the union of the loans of its arms.** It has the tag and the loan of the arm that is there, and it does not refer to the stored union:

| Union | Loan for reading |
| --- | --- |
| `int32 \| null` | `Optional[Int32]`, the value |
| `V \| null` | `Optional[Pointer[V, wildcard]]`, 8 bytes |
| `Shape \| null` with an interface, or a function type | `Optional` of its loan |
| `A \| B`, `A \| B \| null`, `A \| int32` | `UnionLoan[wildcard]`: a word and the tag |
| the same with a function type, an interface or a slice as an arm | `WideLoan[wildcard]`: three words and the tag |

    struct UnionLoan[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
        var word: UInt64        # a pointer to the arm, or the bits of a number
        var tag: UInt32

- The tag is that of the arm in the whole program ([part 2](02-values.md#4-absence-and-unions)), and absence is 0 without a meaning of the word. The two structs in `runtime/storage/arm` serve all tagged union loans. Their parameter `r` keeps the owner alive, also if no field uses it (P26).
- **From a stored union**, read the tag and lend that arm in its own form. The tag cannot change while the read loan lives. A loan for change points at the whole union. Lending it for reading follows the same rule.
- **`Widen` of a loan** is nothing between two such unions, or adds words that nobody reads. From a single type or from `V | null` it adds the tag, which is a constant or 0. After a test the destination can be `V | null`: then it is the loan of the arm, or `None` for the tag 0. So the address of the arm stays: two loans of one object are equal, and `x.n.store(5)` on an `Atomic` behind `x: A | B` changes the object itself (P26).
- **After a test for scalar arms**, the destination may store the number and tag by value even though the source is a loan. Take the bits from the first word with the original tag. For a scalar or function beside `null`, take the optional loan of the arm. Only an owned union or a loan already represented by its value has an `open` method.
- **A test** compares the tag. The loan of the selected arm occupies one or more words.
- A field shared by several members belongs to the stored value in each member. The common compiler excludes fields that hold loans from shapes. The target selects the address by the tag and takes its access from the union.
- A record, an array or a slice with a union inside is lent as a whole and never widened. The loan of the union is made when the field or the element is lent.
- A read input of type `A | B` for two record types takes two words. [P26](../measurements.md) compares it with a reference to the stored union.

    function find(m: Map<string, Row>, k: string): borrow<Row | null, m> { return m.get(k); }

| Source of a `borrow<V \| null>` | Loan |
| --- | --- |
| a place of the type `V` | the pointer |
| a place of the type `V \| null` | the pointer to what is inside if there is something, else `None` |
| a written `null` | `None` |
| `m.get(k)` for a value that needs a loan | `Find` gives an entry number. On a hit, lend the value there. On a miss, give `None`. |

So `f(m.get("a"))` with an input `x: V | null` passes the loan on. After the test `=== null` it is a `borrow<V>`, which is the pointer itself.

`mut<V | null>` is something else: through it `null` can be stored. It is a pointer for change to the whole place, and cannot be widened. A loan for change that can be missing does not exist in the language.

## 5. Rules for loans

The shared compiler checks source loans. Mojo checks the types of the pointers and limits the scope of wildcards. It does not check separation or ownership across those pointers (P18). Each rule below has an owner. No pass infers these decisions again from the generated statements.

| | Rule | Owner | Shown by |
| --- | --- | --- | --- |
| G1 | A loan is made only by a `Borrow` of core or by an operation that lends, with the access that it states, through `lend`, `lendmut` and `lendstate` of the runtime. An input is a source only if it was passed by address. The runtime owns the casts of origins and mutability. | `emit/frame/frame`, `emit/slots/operand`, `emit/operations/call`, `emit/values/shared`. `emit/adapters/apply` checks the address argument. No name for a cast stands in `tree/intrinsic`. | structure |
| G2 | Pass on the same access or a weaker one. `lend` makes a read loan through a mutable pointer. Only the operations of `Atomic` and `Mutex` may use `lendstate`. `known` must respect the access checked when the value was built. | Mojo checks pointer conversions. The emitter and the runtime restrict calls to the two generic helpers. | builds and review of call sites |
| G3 | The order of core stays. An operation runs later than in core only as an operand of another one, and only if `lateNesting` allows it. A release stands at the edge that `Program` names, and in its order. | `emit/frame/source` asks `lateNesting`, `emit/slots/plan` and `emit/frame/frame` write what it says | cases |
| G4 | The loans of one call stay loans of this one call. The proof that they do not overlap holds for the call and not for two operations whose order changes. So an operation that changes something is never written inside the inputs of another one that has a loan of it. | `lateNesting` | cases |
| G5 | When inputs share a variable and one is for change, lend each changed projection separately. Trace the base through fields, subscripts and method calls. Core can prove two elements distinct where Mojo sees the whole array. Emit `swap(lendmut(row[0])[], lendmut(row[1])[])`. | `emit/operations/call`; Mojo refuses the call without it | every build |
| G6 | A suspension breaks a loan except for a retained loan inside an owned input or the checked temporary of a call. Apply [the shared suspension rules](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md). [Part 5](05-tasks-and-threads.md#2-the-frame) describes frame storage. | the shared compiler, with the live places of each suspension; `emit/slots/home`, which chooses the slots of the frame from them | cases |
| G7 | Function and interface values carry a read pointer. Only the runtime recovers the object of the selected type. | `emit/types/dispatch` selects the case and `runtime/storage/object` recovers its environment. | structure and programs, `foreign` |

**What replaces each check that Mojo cannot make.** A source error stops verification. A contradiction in a checked program or in an address argument stops emission. Runtime primitives below are trusted implementations of the indicated operations. Their tests exercise the contract on Mojo. A test alone does not establish it.

| Property | Check and owner | Evidence |
| --- | --- | --- |
| Two inputs cannot overlap when one changes the other | `verify/checks/loans` checks access at the call. `verify/obligations/blame` reports the conflict. G4 and G5 preserve the call boundary and access order. | `loans/access/exclusive-access`, `loans/access/argument-order`, `lists/exchange` |
| A move cannot invalidate a live loan | The same verifier checks moves, writes and releases against loans with later uses. G3 preserves the order even when an input can fail. | `loans/access/exclusive-access` and `programs/holes` |
| A loan cannot outlive its place | `verify/releases/retention` rejects an origin that cannot be handed over. `LoanFlow` carries origins through widening. Part 2 §11 gives a lent constant a place for this lifetime. `emit/adapters/apply` rejects a temporary at an address operation and mismatched loan types. A native call is a place only for a declared reference result. | `loans/choices/constant-choices`, `programs/lent` and P32 |
| A value cannot be used after its end | `verify/checks/ownership` and `verify/releases/release` require a present value and check what remains at each exit. The release plan controls transfers and cleanup. | `programs/holes`, `closing` and `fault` |
| A slot in `Space` or `Keep` has a live value on every read | These slots implement the same checked transfers. `emit/slots/home` selects storage from liveness and scope. `emit/slots/store` fills it. `verify/checks/loans` and `verify/releases/suspension` check the loan at suspension. Only a filled slot can be taken. | `runtime/values.mojo`, `runtime/async/frame.mojo`, `programs/tasks` and `closing` |
| Untracked memory has an owner until its last use | The verifier checks a move or a fill before `runtime/storage/place` takes or writes the pointee. The pointer is used within that operation. Runtime blocks belong to an owner, a frame, the loop, a release step or a counted share. The last release frees the block. The platform supplies the lifetime of its own addresses. | `runtime/values.mojo`, `frame.mojo`, `shared.mojo` and `loop.mojo`, with the allocation counts of part 8 |
| An inline environment lives through the last call | `emit/operations/closure` fills a `Keep` before taking its address. In an ordinary function the declaration is at entry. The read pointer in the function value has the wildcard origin, so P2 covers its uses in every branch. In a suspending body the place is a field of the frame that survives all steps. Each emission checks the place against its declaration. Part 4 §6 gives the proof for reuse. | P2, `concurrency/threads` and `concurrency/inputs/closure-frames` |
| Passing a function cannot leave a dangling capture | `verify/releases/retention` checks captures at handover. An owned environment follows the function release plan. A library function used as a value has an empty environment. Part 6 §5 excludes function inputs from automatically described library calls. | `programs/foreign` and the closure cases of the corpus |

The bounds of these guarantees matter. Mojo cannot validate an arbitrary unsafe implementation of a native declaration. Nor does the shared compiler prove the implementation of the runtime primitives. The declaration and the runtime must obey the contracts above. A failure of any row blocks a release.

**Order in G3.** The shared compiler proves that a live loan survives each access in core order. In `let p: mut<A> = a; p = new A(5); return p.n;`, replacement through the mutable loan is valid.

The shared applications `lent` and `holes` run with `-O0`, `-O3` and the [host memory check](08-tests.md#memory-checks). Each run must match its expected output.

## 6. Moves, stores and exchange

| Operation | Output |
| --- | --- |
| `Move` of an owned variable | `x^`, or `x` for a scalar, scalar union, absence, function or interface value. A module constant and a loan cannot supply an owner. |
| `Move` out of a field, an element or a block | `x.field^` if Mojo follows it, else `takefrom(place)` of the runtime |
| `Write`, first | `x = v` |
| `Write`, replacement of an automatic value | `x = v`. Mojo frees the old value. |
| `Write`, replacement of a planned value | the new value into a name, release of the old one, `x = v`. If the release can fail, the store is in a `finally`, so the new value is written and then the error goes on (P21). |
| `Write` into a place that is empty | `x = v` for a variable, and for a field in a constructor. Behind a pointer, including a moved capture in its environment, `fillplace(place, v)`, because `=` would free what is not there. |
| `replace(place, value)` | `exchangeplace` of the runtime: the old value is the result |
| `exchange(i, j)` | [part 2](02-values.md#6-lists-and-slices) |

A place that was moved out and is filled again is followed by Mojo for variables and fields. For a place behind a pointer, `Program` proves that it is filled again before anybody reads it.

## 7. Releases

For fixed arrays release element count minus one minus j for j from zero up to but excluding count. Continue after a failing release and keep the last error.

**What Mojo releases and what we do.**

| Group | Types | In Mojo |
| --- | --- | --- |
| nothing to do | numbers, `boolean`, loans, arrays and classes of these | a plain struct |
| automatic | text, lists, maps and other `Shared` of values without a hook; classes, records, unions and arrays of these | `Movable`, with the destructor of Mojo |
| of a library | structs of a Mojo package that have no form of the language, such as a file | the struct as it is. Its destructor is right, but the plan says when: `endvalue(file^)` stands where the release is due (P28). |
| watched | `Shared<T>` without a planned part, if the program has a `Weak<T>`, which sees when the last owner ends | the struct of the runtime, ended by `endvalue` where the plan says |
| planned | everything whose release runs a function of the program, can fail, or releases a part that is planned, watched or of a library; every type that can contain itself ([section 9](#9-deep-structures)); tasks, sequences, guards; interfaces, because an owned value has its object in a block; function types with a block for an environment | a release method, a runtime call or numbered steps | |

Mojo destroys a value after its last use and not at the end of the scope (P1). For the planned group the moment and the order are part of the language, so a destructor of Mojo would run too early. It would also run too late: a loan with a wildcard that is used later in the same scope keeps its automatic values alive, also one that was assigned to `_`. `endvalue(x^)` of the runtime is a function that takes the value, so it ends there. Nobody can see when the memory of a text is freed, so the automatic group is left to Mojo, which does it at the earliest moment.

**A type is planned as a whole.** If one closure needs a block, all values of its function type have a release path. A proved nonthrowing environment can end directly. Otherwise the number in the value selects the release ([part 4](04-functions.md#6-function-values)). An owned interface owns its object. A loan copies the dispatch fields and carries no obligation to release the object.

Mojo checks consumption of generated structs marked `not Deinitable` on every path (P1). The diagnostic says `a defect of the compiler: a value that is not released`. Dispatch values copy their fields and do not carry this mark. Their releases and those of untracked storage depend on the checked plan.

**Owners in inputs.** Until every input has succeeded, the earlier owners remain where the release list for a failed input names them. Only then does the operation take them. [Part 4](04-functions.md#4-order-of-reading) gives the order at emission.

**Lists.** The plan comes from `Program`. A list of releases is written at each way out of its scope: the end of the block, before `return`, `break` and `continue`, and in the handler of a failure. Omit releases that Mojo already performs for automatic values.

    def save(items: List[Int32]) raises Failure -> Int32:
        var tx = Tx(1)
        var count: Int32
        try:
            count = write(tx, items)
        except failure:
            tx^.release()
            raise failure^
        tx^.release()
        return count

- Operations one after the other that have the same list on failure share one `try`. The list of a failure has the releases of all scopes up to the next `try` of the program, the inner scope first. A variable that is declared in such a group is declared before its `try`. A statement with blocks of its own is not part of a group: its blocks have groups of their own, and its test gets a name before if it can fail.
- The number of a group combines only nonempty lists. Zero stands for no list. Select the edge once before the operation. If the release of a previous value can fail, or a shortening operation releases elements that can fail, use `released`. For failure of the operation itself use `failed`. An open group has a statement after its pending expressions have been computed.
- Two operations with different lists are never in one statement: the first one gets a name. An owner that a list names always has a variable.
- The list at the end of several ways is written once for each way.
- **A way through a finalizer of the program.** A list ends at the next finalizer around the operation. The rest of it is written behind the finalizer ([part 4](04-functions.md#11-errors)).
- A list belongs to an edge of an operation: `completed`, `failed`, `closed`, `left`, `released`, and `yes`, `no`, `ended` for those that branch. `emit/control/scope` takes the list from the edge. `emit/releases/release` writes it.
- **A result that nobody gets.** If a release fails on the way of a `return`, the caller gets the error, and the result that is already stored has to be released. The exit `(return, released)` has a list of its own for this. It is written in the `except` around the releases of the scopes that are left: first the rest of these releases, then this list, then the error goes on. A flag that can be read again is cleared before the release. The result is a planned value or lies in `MaybeUninit` storage, so Mojo does not end it earlier.

The shared `ReleaseFlags` in `program/targets/flags` lists which flags are needed per scope, which changes occur at an operation and which guards can be read again after a release. Mojo includes all steps of the filtered release lists. The backend chooses the names, local variables and fields and writes their assignments.

**Flags.** An owner that is there only on some ways is kept in a `Space` beside a `Bool`. The facts `flags` say when the `Bool` changes. A release reads it. For automatic values no flag is needed, because Mojo frees them on each way.

**Construction.** `emit/slots/space` also follows the plan for the object of a constructor. Write directly to `out self` unless the release of a field depends on a flag or on the order of arrival. In that case one `Space` holds the object. A first write and a refill after release initialize storage through the address of the field. Only initialized fields can be read or released. The plan permits a method call on the object only when it is whole. On failure the flags and the plan end the fields. If a flag selects between the whole object and no initialized field that needs a release, only the true arm has a statement. On success one move transfers the object to `out self`.

**A part that is moved out.** Mojo lets a field leave a variable only if the field gets a new value before the variable ends ("destroyed out of the middle of a value"). So a variable from which a part is moved out is a `Space`: `takefrom(x.at().a)` moves the part out, and the plan names the other parts, also those without a hook. A union whose arm is moved out is empty as a whole and stays a variable.

**Jumps across loops.** For a break or continue to an outer loop Mojo
tests a flag after each intervening loop. Mojo cannot correlate that
flag with the state of an owner on the ordinary path behind the loop.
For each intervening loop the verified exits identify the surrounding
scopes the jump leaves. Use `Space` for each owner of those scopes
released on this jump, moved or written inside the intervening loop.
This covers transfers of a whole or a field, including a move followed
by a refill. A direct exit needs no such storage. Keep the release lists
and their order unchanged.

**A failing release on a jump.** Finish the lists of the scopes that the
jump leaves. On failure, follow `released` for the scopes surrounding
its destination. On a return the corresponding list discards the
undelivered result. Stop at the next finalizer and resume with the
remaining lists after it. Do not release any exited scope twice.

**Inputs in a `Space`.** At entry, `emit/slots/store` transfers each such parameter to its slot.

**A call that never ends.** Mojo wants an owner with a planned release to end also on the way into such a call. Nothing can release it there, so in a body with such a call these owners are in a `Space`.

**The store after a release.** Use `fillplace(a, b)` behind a loan or in an empty field whose lifetime Mojo does not track. Assignment there would try to end the previous value again. Mojo can follow a local variable or a direct field of `out self`. Use assignment there after the previous value has been consumed.

**Release methods.** A generated `release(deinit self)` of a record or class calls its hook with a loan of the whole value. It then ends the planned fields in reverse order. For a union, select the arm by its tag. [Section 8](#8-releases-that-fail) gives the error rule. `Layout.releaseLooped` adds the loop input when the release needs it, including through other calls.

**Storage that Mojo cannot follow.** The plan marks releases with no user action `plain`. Keep them when the storage or the type requires an explicit end. A frame can instead leave an automatic value such as a text in a `Keep` that destroys it with the frame ([part 5](05-tasks-and-threads.md#2-the-frame)).

## 8. Releases that fail

**One run of releases.** `Endings` in `emit/releases/ending` writes the steps for a scope, several scopes on the same exit, fields or captures in plan order. Each step occurs once. A step known to succeed needs no handler. If only the last step can fail, that failure propagates directly. Otherwise each fallible step has its own `try` and `except`. Each handler replaces the pending failure, and control continues with the next step. An error from the body is the initial failure. On an ordinary exit, a return or a close with no incoming error, the initial value is an empty `Optional[Failure]`. At the end raise the pending failure if present. A failed release takes precedence over the incoming error and all earlier failures.

    except failure:
        var pending: Failure = failure^
        try:
            b^.release()
        except next:
            pending = next^
        a^.release()                   # cannot fail
        raise pending^

Mojo generates the body of a native `finally` for both outcomes. No planned run nests its tail there. A single fixed action such as filling a place or freeing a block can still use `finally`. A source finalizer is emitted once with the waiting exits of [part 4](04-functions.md). Frame dispatch selects a single close function. The loop over release steps and the runtime loops over elements keep the last failure in the same way.

## 9. Deep structures

A shared block breaks the cycle in the size of its owner. A recursive payload in this block has exactly the layout of [part 2](02-values.md#9-shared-weak-atomic-and-mutex). Its release still belongs to the group of the recursive type. A weak handle releases only its count.

The release of recursive data uses a list of continuations instead of a native call stack that grows with depth. Memory limits still apply. The order, number of releases and errors are those of nested calls.

**Which types.** `Releasing.group` of `Program`: a release of `A` releases a `B`, through a field, an arm, an element, an owned capture, the class behind an interface value, or the value of a `Shared`. Types that lead back to each other are one group. **Every type of a group is planned**, also without a hook, because the destructors of Mojo would call each other. The plan of `Program` lists these releases too and marks them `plain`. Space and type requirements in section 7 also apply outside a group.

**The form.** `layout/step` gives each type of a group a number. `emit/releases/step` writes for each used type a step function into `tsonic_types`, and one function that calls the step with a number. The current address, step and part are fields of `Releases`. Ordinarily a release starts with the address of its value, its step number and part zero. The list of continuations starts empty and needs storage only when a step adds work. The same loop runs the initial step and every continuation. After success or failure, `advance` frees any pending blocks at the top and loads the next step if there is one. It does the work of one part. If this part is of the same group, it puts an entry into the list instead of calling:

**Entry from outside the traversal.** An empty unboxed optional ends immediately. A full one passes its value to the inner release after emptying the optional. A container whose payload already has a direct release uses the same runtime call as its step. For a `Shared` with a stepped payload, `startshared` consumes the owner and decrements the strong count once. With atomic counts, the old value of the acquire-release subtraction decides whether this is the last owner. Otherwise use the local decrement. Only the last owner constructs `Releases`, starting at the payload and its step with the weak-count decrement underneath. The runner finishes the payload even on failure before giving up that weak count. Inside an existing traversal the steps keep using its continuations.

    def step_1(mut releases: Releases) raises Failure:           # Node
        ref place = placeat[Node](releases.at)
        if releases.part == 0:
            releases.again(1)                      # what comes after the hook, also if the hook fails
            close(place)
        else:
            _ = takefrom(place.name)
            releases.into(addressof(place.next), 2)  # 2 is the number of `Node | null`

    def runsteps(mut releases: Releases) raises Failure:
        while True:
            try:
                if releases.step == 1:
                    step_1(releases)
                else:
                    step_2(releases)
            except failure:
                releases.fail(failure^)
            if not releases.advance():
                break
        releases.finish()                          # the last error goes on

    def release_1(var value: Node) raises Failure:
        var releases = Releases(addressof(value), 1)
        try:
            runsteps(releases)
        finally:
            forget(value^)

- **Order.** The entry for the rest of a value is under the entries of the part that is being released. So a part is complete before the next one begins, and a block is freed after what is in it. That is the order of nested calls.
- Lists and maps use part zero for the first visit. A continuation stores one plus the remaining prefix length. Release the last live entry first. Arrays queue all elements in order for reverse release. A union selects one arm. A `Shared` releases its payload only at the last strong owner.
- A continuation on a 64-bit target contains an address and two `UInt32` fields, 16 bytes in all. The peak count depends on the remaining fields and blocks.
- **A part with no step number** is released by a call, as everywhere else. A release that a hook starts comes from outside of the group and has a list of its own.
- **A container in a container**, such as a list of lists of values with a hook, has numbers and steps too, also outside of a group. A container whose element can end by a direct call to `release` uses the runtime helper unless it needs steps.
- **A container of values whose release needs the loop**, such as a list of tasks, has numbers and steps in the same way, so the runtime has no second form of its functions. The step of a type that needs the loop has it as a second input: `step_3(mut releases: Releases, mut loop: Loop)`. `runsteps(releases)` calls the steps without it, and `runlooped(releases, loop)` calls all of them. The step of a task is `takefrom(place).release(loop)`.
- **A task or sequence** has the same release call with the loop whether taken from a step or directly. The generated step and a direct call both require the loop.
- **An environment** that has a value with steps and another planned value gives the type of the other one a number as well. All of them are entries of the list then, so the last capture ends first.
- **A type with a number gives one to every container of it**, because the functions of the runtime call `release`, which it does not have. This rule and the one for environments can each lead to the other, so `layout/step` repeats both until nothing changes.
- **An operation that takes elements out** of a list or a map gives them back if their type has steps, and the generated code releases them: `release_4(resizecut(xs, n, value), loop)`, and for a map the old value of `replace`.
- **Numbers and not addresses.** Mojo 1.3.0 refuses a function whose address is needed to build the function itself, on any way through other functions ("function instantiation in parameter domain that recursively requires itself", P31). Direct calls in a circle are allowed. So a step is named by a number, like a function value of the program ([part 4](04-functions.md#6-function-values)).
- **Closing a chain of tasks** is not a release of this kind. It runs bodies of the program, and each body is a call ([part 5](05-tasks-and-threads.md#6-closing)).

## 10. What the platform releases by itself

- Texts, lists of automatic values and other types with a form of the language: by their destructors, after the last use. Types of a library and a watched `Shared` are released by their destructors too, but at the moment of the plan.
- Structs of the automatic group: by the destructor that Mojo makes for their fields.
- Everything else is released by the plan. Mojo has no collector and no finalizer that could do more.

## 11. Tests

| Proof | Group |
| --- | --- |
| only the five files in G1 refer to `runtimeLend`, `runtimeLendmut` or `runtimeLendstate`. `tree/intrinsic` has no name for a cast or an untracked origin | structure |
| called cases for loans in locals, results, fields and unions (sections 2 to 6), closures made in a round of a loop, the order of releases on every way out, errors of releases. Apply the [host memory check](08-tests.md#memory-checks) and require zero live blocks | cases: `loans`, `closures`, `failure`, `unions` |
| a loan of a temporary that leaves its block, and a field that gets a value after its value was moved out | programs: `lent`, `holes` |
| owners of a library in a local, a list and a class, whose last use is before the end of their scope | command |
| a weak owner that sees the end of the last owner, while loans of other values are in use | programs: `weak` |
| 300,000 values inside each other: through the last part and the first, a list, a map, a union, an interface value, an environment and a `Shared` | programs: `deep` |
