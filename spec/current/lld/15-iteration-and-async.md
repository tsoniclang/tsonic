# 15. Loops over values, async methods, async generators, errors, unknown values

[Design index](README.md) · [Tasks and sequences](09-concurrency.md) · [Resources](../RESOURCES.md) · [Ownership](../OWNERSHIP.md)

Iteration, asynchronous functions and generators share the rules below. See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. `for…of`

    for (const item of source) { … }

| Source | Item | The source during the loop |
| --- | --- | --- |
| an array `T[N]`, a list `T[]`, a `Slice<T>`, and a class that implements `Indexed<T>` | a loan of the element, for reading | lent for reading. It cannot be changed, moved or lent for change. |
| `Sequence<T>` | an owned value | belongs to the loop |
| `string` | each character as a `char`, built ([part 18](18-text-and-maps.md#5-how-the-frontend-does-it)) | lent for reading |
| `Map`, `Set` | loans of the key and the value, or of the key ([part 18](18-text-and-maps.md#5-how-the-frontend-does-it)) | lent for reading |

    interface Indexed<T> {
        count(): uint32;
        at(position: uint32): borrow<T, this>;
    }

- A class takes part by `implements`, never by having the methods. Arrays, lists and slices implement it. An interface value and a bound `T extends Indexed<U>` work as well.
- Evaluate the source once. For Indexed, ask for the count once before the first item and use an index. For a built-in traversal the [Advance item](program/checked-program.md#traversal) fixes the request and position.
- `at` stays an ordinary call that can fail. The number from `count()` says how often the loop asks, and not that every place exists: a list of a library can become shorter during the loop, because others hold it too. Then `at` fails, and nothing invalid is read. Arrays, lists and slices of the language need no check, because they cannot change during the loop.
- After type arguments are put in, a type must have exactly one `Indexed<T>`. Two are an error at the source.
- The loan of the source lasts until the loop is left on every way, also if `item` is not used. If the source is a temporary, it lives as long, and no item can leave the loop.
- A sequence that has a name is moved: `of move(numbers)`. The result of a call needs nothing. There is no new rule of ownership.
- `item` is a new `const` for each round. Its value ends before the next one is asked for.
- `break`, `return` and `throw` end the current item first and then close the sequence, once. `continue` ends the item and asks for the next one. A sequence that has ended or failed by itself is not closed again.
- One step of a sequence has three results: an item, the end, an error. An item can be `null`, and that is not the end.
- Inside a loop, `await` and `yield` require the [crossing proof](09-concurrency.md#loops-that-wait) for each live source and item loan. An unsupported loan of a caller gives SUSPEND03.
- `yield* other()` in a generator passes on all items of a sequence with the same item type.
- The item can be a pattern, which begins each round ([part 20](20-records-and-patterns.md#7-destructuring)).
- Not possible: `for…in`, a source of any other type.

### How the frontend does it

**Syntax.** `ForEach(item, source, body, waits)`. The item is a `Parameter` with the role `LoopItem`, as the name in a `catch`. It must be `const` and has no type: the source gives it. After `for (const name` the word `of` decides. A name of the loop is visible in the whole loop, also in the source, where it has no value yet (LOCAL01).

**Typing.** `typing/statements/iteration` checks the source and declares the item. The source is checked once, before the first round. An array or a list is lent for reading. A sequence is an owned value, so a name needs `move` (BODY04). A type that the table above does not have is LOOP03 at the source. The typed statement is `Iteration { source, item, bound, body, holds }`. The item of a map is the name of the key, and `typing/rows/locals` knows the name of the value that belongs to it. For the facts about places the head of each round can end the loop, and for a sequence it can also fail. The loop shares its rounds with `for` and `while`.

`yield* source` is `Relaying { source, element }`. The operand has the type of the sequence of the body: another type is BODY02.

**Lowering.** Evaluate the source once. Use the [checked traversal](program/checked-program.md#traversal) for arrays, lists, slices, maps, sets, text and producers. The loop owns a source slot. Each round owns the request output, any projections, the binding and its body. The source loan lasts for the loop, including the supporting temporaries. A change that would invalidate it is LOAN02. For an owned producer end unrelated preparation temporaries before requesting the first item.

For example a map loop uses Entry. After Advance succeeds lend the key and value at the same position. A continue runs the round’s finalizers and ends its loans before the next request. Never prefetch an item. For `yield*` pass a delivered item to Yield. Preserve the outer producer’s cleanup on failure and close.

A user implementation of Indexed still has ordinary calls. Save the count once and call the implementation’s `at` at every reached index. The count proves neither the implementation’s access nor its effect. Keep an unused item’s call and end.

### Where `Indexed` is declared, and who implements it

`Indexed` is the first name of the language with methods. The other names of the language have no declaration in Tsonic, and an interface without one would need a second way through claims, bounds, witnesses, slots and deliveries.

1. **One source text inside of the compiler**, in `src/names/declarations/language.ts`, contains the interface and the functions of point 3. It is parsed and checked like every source and has a module key that no package can have. It cannot be imported. The list of names of the language points to its declaration, so the name keeps its low rank and there is still one list.
2. **The `Indexed` part belongs to a program when a name resolves to the language interface, or when point 6 includes it.** The resolved name decides, never the text: a class, an import, a type parameter or a local with this name does not bring it in. So the names of the program are resolved first, and the inner source comes after all other modules. For a program that does not use the language interface or require it under point 6, a test compares the runs with and without this source. The ordered modules, identities and budget charges must agree byte for byte.
3. **Arrays, lists and slices** implement it with six small functions in that text, `count` and `at` for each of the three, for example

        function countOfList<T>(source: T[]): uint32 { return source.count; }
        function atOfList<T>(source: T[], position: uint32): borrow<T, source> { return source[position]; }

   The search for an implementation gives these for the three kinds of type, and a method for a class. A witness and a delivery are then an instance as always. A backend sees an ordinary module with an interface and functions.
4. **A loop** over an array, a list or a slice never uses them: it keeps its own way without a check. A loop over a class, an interface value or a type parameter calls `count` once and `at` in each round, through the same targets as a written call.
5. **Nobody sees the inner source.** The names of the six functions and the key of the module stand in no message and in nothing that a program or a caller of the compiler can ask for. A finding never points into this source. It points to the claim or to the call in the program.
6. **The same source has a second part, with the classes of `ast` ([part 22](22-ast.md)).** A word naming either part includes that part in the candidate text. The word `code` includes both because a generated text can be their first use ([part 23](23-code.md)). Keep the entire candidate if a name resolves to the inner source or the language operation `code`. Otherwise withdraw it. There is no other part, no option, and no way for a target or a library to add one.

No program sees it ([part 13, section 6](13-modules.md)). The alternative is a kind `Indexed` without a declaration. It needs a second case in conformance, in the search for witnesses, in slots, in deliveries and in the text of a type, and each backend has to make the methods of the three kinds itself.

### How `Indexed` is built

**The source.** `names/declarations/language` has its text: the part for `ast` from `names/declarations/ast-source`, then the interface, and behind it two functions for each of the three kinds, in the order of the functions of the interface. The kind of a pair is the type of its first input. So the compiler knows no name of this part except `Indexed`.

**The module.** Its key is `ModuleKey("", "", 0)`. The input refuses an empty name, so no other module can have it, and `ModuleKey.compare` puts it behind all others. It is also behind the files for all targets that are not in force, and `Syntax.formEnd` is the end of these. In the program it is the last module. Therefore every file, node, name and declaration of a program has the same number with it and without it.

1. `Discovery.close` parses it if `Indexed`, a name of `ast` or `code` stands in a file as a word. The word alone decides nothing. It only saves the work for programs that cannot use the name. The size of this source is fixed, so it is not charged to the limits for modules, bytes and nodes.
2. `Heads.language(name)` supplies the two facets for the private source and the language export lists. Only explicit and automatic imports introduce those declarations in ordinary files. The value member syntax of `string` needs no import. A request through a language module can lead to the private source. A list that only supplies the catalog does not by itself make a private definition live.
3. The resolver notes the first place whose name leads there, and `Links` notes a list that passes it on. If there is none, `Syntax.withdraw` and `Declarations.withdraw` take the last file away again before anything else has read it. The program then has the same rows, the same work and the same result as without the word.

**Who implements it.** `signatures/relations/provided` makes one claim for each pair: the receiver is the type of the first input, such as `T[]`, the interface is applied to its first argument, and the evidence for each function of the interface is one of the two functions. It compares their inputs and results with the interface: input 0 of the function is the receiver, the others are the inputs, and `borrow<T, source>` stands for `borrow<T, this>`. A difference is a defect of the compiler and throws.

**Delivery.** The function in the language module keeps its explicit first input and its own result binding. The interface keeps a receiver. At publication `program/assembly/validation` checks the same correspondence as the claim. Only a language implementation of a language requirement uses this mapping. Compare the mode and the concrete type at input zero, every subsequent input, and the full result. Use one comparison in `types/rows/origins` for both checks. The receiver maps to parameter zero and parameter i to i + 1. Compare every path, access, extent, carried status and input depth. An ordinary method must still declare its receiver.

`ClaimSearch.matching` is the only search for the implementation of a specified interface application. For a class it looks into the group of the class. For an array, a list or a slice it takes the claim of that kind, and puts the arguments of the type, so also a constant length, in for the parameters of the function. All questions go through it: a bound, an interface value, and the implementation in an instance. `supplier` in `program/projection/deliveries` makes the key of the instance: a method belongs to the class, and a function of the source has the arguments of the type as its own. A target does not take part in this.

**A loop.** `typing/collections/indexed` finds the one `Indexed<T>` that a class, an interface value or a type parameter has, and selects `count` and `at` in the way of a written call. The two calls are rows like others, so everything that follows calls sees them. `Iteration.bound` holds them. The head of each round can fail, because `at` can. A direct loop over an array, a list or a slice does not ask for the interface and needs no declaration.

**What is not shown.** A finding at a place of this source is a defect and throws. A related place in it is left out. If a limit is reached in it, the first place of the program that uses the interface is reported, and an evaluation shows only the calls of the program. `programModules` leaves the module out. A target sees it in the rows of the program as the last module.

## 2. Async methods and arrows

- Instance methods, static methods and arrows can be `async`. The result is `Task<T>`, and the rules are those of an async function.
- A receiver, a capture and an input that are lent can be used up to the first `await`. A use after it is SUSPEND03. An input that is [copied](../OWNERSHIP.md#inputs-that-are-copied) can be used after it too. A method can take its receiver `owned`. What an arrow has captured belongs to the arrow and not to the task, also after a move. So an arrow makes a copy of its own before the first `await`, also for what only cleanup needs. A copy containing loans needs proof for each carried grant.
- Each call of an async arrow leaves its captures whole, so two tasks of one arrow can run at the same time.
- A generator method `*items(this: owned<Bag>)` needs an owned receiver, like the inputs of every generator.
- Constructors, `@drop` and `@finish` cannot be `async`. Arrows cannot be generators.
- Whether a function is async and whether it is a generator are two facts in one place, for functions, methods and arrows alike. `await` and `yield` depend on these and not on the type of the result: a function that is not `async` can return a `Task`.

### Calls as statements

A call that gives an owned task and stands alone starts [background work](09-concurrency.md#background-tasks). The thread owns that task until completion, including when its caller returns. This rule is the same for an async method or arrow and an ordinary function that gives a task. `move(t);` alone releases the moved task. Parentheses and each arm of a conditional inherit the statement context. In `yes() ? save() : other();` only the selected call runs and transfers its task. No sequence acquires this behaviour.

### A `main` that waits

A program that waits for something begins with a `main` that gives a task:

    export async function main(): Task<void> {
        const text = await readFile("notes.txt", "utf8");
        console.log(text);
    }

- `main` has no inputs and no type parameters, and its result is `void` or exactly `Task<void>`, after names for types are resolved. Every other result is ENTRY02, also `Task<int32>`, `Task<never>`, a task of a task and a task that can be `null`. The type decides, as for every call: a `main` that is not `async` and returns a `Task<void>` is the same for the program.
- **The start owns the task.** The entry waits under [part 0](program/checked-program.md#where-targets-may-differ). Release the task and its owned values before the program ends.
- An error from `main` before or after an await follows the same [uncaught error rule](program/checked-program.md#results) as an error from an ordinary function.
- Leaving `main` ends ownership of its locals. Distinguish their [task disposal](program/checked-program.md#where-targets-may-differ) from the lifetime of background work. Wait in `main` for required work, as in `await server.closed()`.
- **A wait that nothing can end.** A target reports it as an error if it can establish, while `main` has not ended, that there is no work to run, no result on its way and nothing registered that could bring one. An empty list of ready tasks alone does not show that. As long as something outside is registered, such as a timer or another thread, the program waits, and no target has to find out whether it will ever answer. There is no time limit. The clean-up of the program is not promised then.
- The task goes on as every other one of the target does (part 9). There is no second way to run it, and a target needs no mark in the program: the result type of the entry says it.

| Layer | What changes |
| --- | --- |
| `program/applications/entries` | accepts the two results. The text of ENTRY02 becomes "The application entry must return void or Task<void>." |
| core, `verify` | nothing. `main` is a function like every other. |
| start file of a target | reads the result of the entry from its signature, which has the declared one. The `result` slot of an `async` body is the one of its value and does not say it. For `Task<void>` it takes the task once in the ordinary way and waits for it. |

### How the frontend does it

**Syntax.** `FunctionModifier { word, star }` has the places of `async` and of `*`, each or null. Functions, methods and arrows have the same field for it, and `suspensionOf` in `syntax/nodes/production` reads it from any of them. The result type alone does not determine those marks.

- The order in a class is `private`, `static`, `async`, `*`, the name. `async` is a modifier if a name or `*` follows in the same line. Otherwise it is the name of the member.
- `async (x: int32): Task<int32> => …` and `async x => …` are arrows. `async` is one if `(` or a name follows in the same line and the arrow follows after it. `async(x)` stays a call of a function with this name.
- `async` or `*` before a constructor, an operator, a field, a requirement of an interface, a declaration without a body or after `@drop` and `@finish` is a syntax error.

**Signatures.** SUSPEND01 is at the result type if it is not the type that the two marks ask for, and at an input or a receiver of a generator that is not owned. A method without a written receiver lends it, so the finding is at its name. For an arrow the result can come from the place where it stands. Then the finding is at the arrow.

**Bodies.** The result of a body that waits and gives no sequence is the argument of its `Task`. This is the same for an arrow. `BodyForm` in core has the two facts `waits` and `yields`. The rules ask `Evidence.form()`.

**Captures.** An arrow owns or borrows what it has captured. A borrowed capture is a loan, which ends at the first suspension. An owned one stays in the arrow, and the task does not have it. So `verify/releases/suspension` follows each capture as it follows an input. A use after a suspension is SUSPEND03 at the use with the declaration. A write is a use too. At the first suspension every capture is whole again, which is the rule for each way out of an arrow (ARROW02). So a second call finds all of them.

    const greet = move(async (): Task<string> => {
        const own = copy(name);         // before the first await
        await pause();
        return own;                     // `return copy(name)` is SUSPEND03
    });

## 3. Async generators

Expose the before-first-step disposition, yielded ownership and each resume or close destination, including failure during cleanup after an early break. Use part 9 for eligibility of handlers.

    export async function* rows(count: owned<uint32>): AsyncSequence<string> {
        for (let i: uint32 = 0; i < count; i += 1) yield await load(i);
    }

    for await (const row of rows(3)) print(row);

- `AsyncSequence<T>` has one owner, can be closed and cannot be copied.
- Nothing runs before the first item is asked for. Inputs are owned.
- `for await` takes only an `AsyncSequence`, and only in an async function. For a `Sequence` the message names the plain loop.
- One item is asked for at a time. The next one is not prepared early.
- Every step of the loop is a suspension with all its rules: prove every live loan and exclude synchronous guards and values that must be finished.
- Items own what they contain. An item with a loan, or one that must be finished, is refused, also after type arguments are put in. For a plain `Sequence` of items that must be finished, the rule is: the loop has to finish each item, and leaving the loop early is refused, because the items that are left could not be finished.
- The loop ends the current item before giving up the sequence. On early exit it requests close once. The target determines whether this waits. The `finally` blocks reached through a close cannot suspend again (CLOSE01). The [common safety checks](09-concurrency.md#ending-ownership-of-a-task) also apply to an advance that waits.
- `yield*` in an async generator takes a `Sequence` or an `AsyncSequence`.
- The following table describes immediate close on Mojo, C# and Rust.

| State | Close does |
| --- | --- |
| not started | releases the inputs in reverse order and runs no code of the program |
| waiting for a task | ends the waiting, closes the task, then runs the cleanup of the body. A result that comes later is ignored. |
| an item is ready and not yet taken | releases the item, then runs the cleanup |
| waits at a `yield` | runs the cleanup. The item belongs to the one who took it. |
| ended | nothing, also when repeated |

- A request that is open while the sequence closes gets the end and no item. An error while closing goes to the one who closes, and the sequence has ended.
- On JavaScript the sequence is a native async iterator. A loop requests one item at a time. An early exit from `for await` waits for `return()`. If the loop body and that close both throw, the body error wins. A caller outside the language can issue further requests. JavaScript queues them behind a pending request, including a return, so a close can wait indefinitely.
- Before first request the producer owns the inputs. An end runs Start.closed, including the remaining suffix after a failing end. Repeated close is inert. For JavaScript, guard the unopened producer only when the checked input duties require language work. On first request hand them to the native generator and keep its queue. With no such work the emitted text must be identical to the ordinary native form.
- Native promise resolution also acts on the result of an async function and the item of an async generator. JavaScript refuses a known task or a value with callable `then` where resolution would change the value or its type. The check runs after substitution, including at an await. External values with unknown shape follow the platform's promise rules.

### How the frontend does it

**The loop.** `ForEach` has the field `waits`. `for await` outside of a function that waits is SUSPEND02 at the loop. A source of another type is LOOP03: after `for await` only an `AsyncSequence` can stand, and after `for` everything else. The loop is the one of a `Sequence` in section 1.

**The step.** Only Produce carries waits. With waits set, the request can suspend and close. Apply the suspension rules to every live loan. The request holds the producer until delivery. It restores the source before delivering the item on success. Failure, exhaustion and close leave the body slot vacant. A failed end of the outstanding work uses FailedEnd in the closing context.

**`yield*`** in an async generator takes both kinds of sequence with the same item type. The operand has no expected type then, because two are possible. An operand of any other type is BODY02 with the type of the body's own sequence.

**Work held at suspension.** Use the outstanding and ready homes of the [checked frame](program/checked-program.md#6-verified-bodies). Neither is a second owner in the live list. An item with a duty still held at Yield is ended only under IfReady. Claiming it first clears that occupancy. These operations alone do not change threads or require Sendable.

**Items that must be finished.** The item between a `yield` and the one who takes it has no owner who could finish it. FINISH02 is at the `yield` of an async generator, and at the step of a loop over an `AsyncSequence` from a library. For an item type that is not known yet the instance decides, as for a value in `Shared` ([part 5](05-generics.md#open-ownership)). With `yield* other()` this is one finding, at the statement and with the class. The other sequence is not reported as well, because it is lost for the same reason. In a loop that does `yield move(t)` both are reported: the loop over `plain()` can be closed at every `yield`, whatever is yielded there.

**Release of an item.** An `AsyncSequence` can release an item that nobody took. So the hooks of the item type belong to the body that yields it, as those of the result belong to the body of a task.

## 4. Proofs for ownership

Each with an accepted and a refused case, for a generic and for a closed item type, and with the recorded order of releases in the running program:

1. items that must be finished; 2. a loan of an item, moving it out; 3. the array during the loop, also through closures and methods; 4. `await` and `yield` in such a loop; 5. a view as an item, also inside other types; 6. receivers, also used by `finally`, `using` and hooks; 7. two tasks of one arrow; 8. a later input that fails; closing before the first item; 9. `Shared` and `Mutex`; 10. threads; 11. an error or a result that waits while a sequence closes.

And: 100,000 items that are ready at once need no growing stack and no growing memory, also through `yield*`. What is kept grows only with the depth of `yield*`.

## 5. The text of an error

    try { save(page); }
    catch (error) { print(error.message); }

- `error.message` is a `string`. It is a text of its own: reading it gives no loan of the error and runs no code of a library. An error has no other field and no subclasses.
- An error of the program has the text that it was made with.
- The errors of the language have a fixed text, the same on every target. The table is in RESOURCES: index outside, division by zero, a conversion that does not fit, a shift that is too wide, `checked` arithmetic, a lock that is taken twice.
- An error of a library gets its text at the moment when it arrives. It can differ between targets.
- The text stays the same through `catch`, a new `throw`, `finally` and an evaluation in the compiler, which gives the same texts as the program. An `Error` itself cannot be a constant.
- A program should not decide by this text. Expected results are returned as a union.

## 6. Unknown values

`Unknown` stands for a value of a library whose type the library does not say: `any` and `unknown` in npm, `object` in .NET.

    const value = settings.get("title");        // Unknown
    const title = value.asString();             // string | null

| Method | Result |
| --- | --- |
| `v.asString()`, `v.asBoolean()` | the value, or `null` if it is something else |
| `v.asNumber<N>()` | `N` or `null` under the [numeric projection rule](program/checked-program.md#results) |
| `v.isAbsent()` | whether it is no value |
| `Unknown.from(x)` | an `Unknown` from a text, a truth value, a number, `null` or a handle |

- It can be held, copied and passed to a library. It has no fields and no operators. `===`, `is` and a type argument do not show what is inside. Only the methods of the table do.
- `Unknown` has its own type. In `Unknown | string` a text inside the wrapper remains distinct from the outer string alternative. See the [results in part 0](program/checked-program.md#results) for the two levels of absence. `Unknown.from(null)` passes null to a library.

- An argument of type `never` is allowed under [the rule for abrupt evaluation](02-functions.md#5-verification). In `Unknown.from(fail())` the argument ends control before the call, so there is no value to wrap.
- Nothing becomes `Unknown` without `Unknown.from(x)`. An object of a class of the program cannot, because the library could keep and change it.
- It contains no loan and no duty. It has neither thread capability. A containing type cannot derive either through this field. A [trusted class promise](09-concurrency.md#class-claims) covers only the containing class. A handle can become an `Unknown` only if its class is `Shareable`. Ask the same thread proof and retain its method demands, including conditions on the class arguments. This is required because the library could use it on another thread while the program holds it. It cannot be a constant.
- The checks ask only for the kinds of the table. There is no question for a class or for a field.
- A program that never uses `Unknown` needs no operations for it.

**What the text above leaves open**, and how it is built:

- `from` takes a value of exactly one type. A `string | null` or another union is UNKNOWN01: the program tests it first. So every call has one conversion that the backend knows, and no test of a member is hidden in it. An `Unknown`, an array, a list, a function, an error, a value of a type parameter and an object of a class of the program are UNKNOWN01 too.
- Of the classes of a library only a handle goes in, not a class with the category `value`: the table names handles only.
- A number that is written without a type has the type that it has alone: `Unknown.from(3)` is an `int32`, `Unknown.from(2.5)` a `float64`.
- `asNumber` needs exactly one argument between the angle brackets (SIG03). Ask for a written type as in any call with a type parameter. A value there gives KIND03. The type has to be a number type (RESOURCE01), as in `Atomic<T>`. The ordinary check of a written type argument first rejects `void` with SIG01. A type parameter is refused as there.
- `Unknown` has the low rank of every name of the language. `new Unknown()` is CALL05, any other member FIELD04.

**What a backend does.** Every operation is a `Call` with a `BuiltInTarget` of the family `unknown`. None can fail. The `Unknown` in front of the member is lent for reading. See the [results in part 0](program/checked-program.md#results) for the exact tests on the value.

| Constant | Input | Type of the target | Result |
| --- | --- | --- | --- |
| `builtUnknown` | the value, given | the type of the value: a text, a truth value, a number type, the absent value or a class | `Unknown` |
| `builtAsText`, `builtAsTruth` | `Unknown` | `Unknown` | a text or a truth value, or `null` |
| `builtAsNumber` | `Unknown` | the number type | the number, or `null` |
| `builtIsAbsent` | `Unknown` | `Unknown` | `boolean` |

- The kind of the slots is `kindUnknown`. It is copied implicitly and has no release. A platform that counts its references counts them inside of the value.
- A backend that has two forms of a number, such as `number` and `bigint` in JavaScript, asks both.
- The compiler evaluates none of these operations (CONST03).

| File | Part |
| --- | --- |
| typing/resources/unknowns | `Unknown.from` and the number type of `asNumber`. The members themselves are in `typing/rows/offers`, as those of every type of the language. |

## 7. Generic code

1. **An arm without a value owes nothing.** After `if (row === null)` nothing is left to finish on that way, for every `T`. The place stays readable and is not treated as moved. The other way still owes the value.
2. **A copyable value never has to be finished.** This is already true for every class that may be copied, and generic code can rely on it: with `T extends Copyable` or `ImplicitlyCopyable`, a value can be dropped and overwritten. Its release, its loans and its rules for threads stay. Another `T` has to be finished if its type argument has to.

The details of the first are in [part 3](03-ownership.md), section 2, those of the second in [part 5](05-generics.md#open-ownership). The first one holds for every arm that owes nothing, not only for `null`. An arm that only has a release is released.

Not supported: moving a field out of an owned object without putting something back (`return move(box.item)`). It is refused on purpose. Allowing it needs a design for the order in which the other fields are released, conditions, errors in between, `@drop` and `@finish`.

## 8. What each area does

| Area | Part |
| --- | --- |
| syntax | `of`, `for await`, `async` for methods and arrows, `*` for methods, `yield*` |
| core | One `Loop`. Lower `Indexed` with an explicit index and calls. [`Advance`](program/checked-program.md#traversal) supplies the next element position, entry position, scalar or produced item. Both `for await` and `yield*` use `Produce`. |
| typing | one file for the sources of a loop; one answer to what kind of function a body is |
| verify | the ordinary rules, which look at the step too: inputs, results, failure, close, threads. For threads also the task that is waiting, the inner sequence and an item that is not taken yet. |
| program | `AsyncSequence` beside `Task` and `Sequence` |
| each backend | the state of an async generator; the text of an error; the checks of an `Unknown` |
