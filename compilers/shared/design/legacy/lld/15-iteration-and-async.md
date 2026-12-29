# 15. Loops over values, async methods, async generators, errors, unknown values

[Design index](README.md) · [Tasks and sequences](09-concurrency.md) · [Resources](../../../../../docs/language/RESOURCES.md) · [Ownership](../../../../../docs/language/OWNERSHIP.md)

Iteration, asynchronous functions and generators share the rules below. See [target coverage](../../../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. `for…of`

[Part 26](26-public-contracts.md#5-borrowed-iteration) owns the public
cursor protocol. Arrays, lists, slices, text and sequences use the
[checked traversal forms](program/checked-program.md#traversal).
Evaluate the source once. Check fresh per-round bindings, source
liveness and exit order. Require an owned producer for a sequence.
For a user class bind one cursor maker and one advance method. Refuse
an ambiguous or missing pair at the source with LOOP03. Carry selected
methods, substitutions and result origins into ordinary call lowering.
Do not generate interface witnesses for primitive types.

## 2. Async methods and arrows

- Instance methods, static methods and arrows can be `async`. The result is `Task<T>`, and the rules are those of an async function.
- A receiver, a capture and an input that are lent can be used up to the first `await`. A use after it is SUSPEND03. An input that is [copied](../../../../../docs/language/OWNERSHIP.md#inputs-that-are-copied) can be used after it too. A method can take its receiver `owned`. What an arrow has captured belongs to the arrow and not to the task, also after a move. So an arrow makes a copy of its own before the first `await`, also for what only cleanup needs. A copy containing loans needs proof for each carried grant.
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
        const own = name.clone();         // before the first await
        await pause();
        return own;                     // `return name.clone()` is SUSPEND03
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

**Work held at suspension.** Use the outstanding and ready homes of the [checked frame](program/checked-program.md#6-verified-bodies). Neither is a second owner in the live list. An item with a duty still held at Yield is ended only under IfReady. Claiming it first clears that occupancy. These operations alone do not change threads or require Send.

**Items that must be finished.** The item between a `yield` and the one who takes it has no owner who could finish it. FINISH02 is at the `yield` of an async generator whose close can abandon such an item, and at each step that requests an item from an `AsyncSequence` in a function that waits, also through `yield*`. The obligation exists only while a request is open. A sequence with no open request holds no item, so owning, returning or releasing one is no finding, also at the closing brace or at a wait elsewhere. An item that the step has delivered is an ordinary value of the body. If the body can lose it, for example at the end of the round or because closing the sequence fails during `return move(item)`, this is a finding of its own beside the one at the step. For an item type that is not known yet the instance decides, as for a value in `Arc` ([part 5](05-generics.md#open-ownership)). With `yield* other()` this is one finding, at the statement and with the class. The other sequence is not reported as well, because it is lost for the same reason. In a loop that does `yield move(t)` both are reported: the loop over `plain()` can be closed at every `yield`, whatever is yielded there.

**Release of an item.** An `AsyncSequence` can release an item that nobody took. So the hooks of the item type belong to the body that yields it, as those of the result belong to the body of a task.

## 4. Proofs for ownership

Each with an accepted and a refused case, for a generic and for a closed item type, and with the recorded order of releases in the running program:

1. items that must be finished; 2. a loan of an item, moving it out; 3. the array during the loop, also through closures and methods; 4. `await` and `yield` in such a loop; 5. a view as an item, also inside other types; 6. receivers, also used by `finally` and hooks; 7. two tasks of one arrow; 8. a later input that fails; closing before the first item; 9. `Arc` and `Mutex`; 10. threads; 11. an error or a result that waits while a sequence closes.

And: 100,000 items that are ready at once need no growing stack and no growing memory, also through `yield*`. What is kept grows only with the depth of `yield*`.

## 5. The text of an error

Read `error.message` as the built-in [error text operation](08-failure.md).
The original text survives rethrow and cleanup.

## 6. Unknown values

The [interop package](details/library-surface.md#7-failure-unknown-values-and-reflection)
supplies a checked opaque value with explicit projections. Native readers
resolve the actual package identity at the boundary. A missing projection
cannot be supplied by a writer guessing the payload from its host type.

## 7. Generic code

1. **An arm without a value owes nothing.** After `if (row === null)` nothing is left to finish on that way, for every `T`. The place stays readable and is not treated as moved. The other way still owes the value.
2. **A copyable value never has to be finished.** This is already true for every class that may be copied, and generic code can rely on it: with `T extends Clone` or `Copy`, a value can be dropped and overwritten. Its release, its loans and its rules for threads stay. Another `T` has to be finished if its type argument has to.

The details of the first are in [part 3](03-ownership.md), section 2, those of the second in [part 5](05-generics.md#open-ownership). The first one holds for every arm that owes nothing, not only for `null`. An arm that only has a release is released.

Not supported: moving a field out of an owned object without putting something back (`return move(box.item)`). It is refused on purpose. Allowing it needs a design for the order in which the other fields are released, conditions, errors in between, `@drop` and `@finish`.

## 8. What each area does

| Area | Part |
| --- | --- |
| syntax | `of`, `for await`, `async` for methods and arrows, `*` for methods, `yield*` |
| core | One `Loop` with cursor calls or the selected Advance form. |
| typing | one file for the sources of a loop; one answer to what kind of function a body is |
| verify | the ordinary rules, which look at the step too: inputs, results, failure, close, threads. For threads also the task that is waiting, the inner sequence and an item that is not taken yet. |
| program | `AsyncSequence` beside `Task` and `Sequence` |
| each backend | the state of an async generator; the text of an error; the checks of an `Unknown` |
