# 15. Loops over values, async methods, async generators, errors, unknown values

[Design index](README.md) · [Tasks and sequences](09-concurrency.md) · [Resources](../RESOURCES.md) · [Ownership](../OWNERSHIP.md)

State: proposed. Nothing in this file is built. Sections 1 to 4 follow the design that was agreed with Codex on 2026-12-22 (A-64, B-51, B-52, B-54). Sections 5 to 7 are new.

## 1. `for…of`

    for (const item of source) { … }

| Source | Item | The source during the loop |
| --- | --- | --- |
| a class that implements `Indexed<T>`, and `FixedArray<T, N>` | a loan of the element, for reading | lent for reading. It cannot be changed, moved or lent for change. |
| `Sequence<T>` | an owned value | belongs to the loop |

    interface Indexed<T> {
        count(): uint32;
        at(position: uint32): borrow<T, this>;
    }

- `Indexed` is in `tsonic/collections`. A class takes part by `implements`, never by having the methods. `FixedArray` implements it. An interface value and a bound `T extends Indexed<U>` work as well.
- The source is evaluated once, and `count()` is called once before the first item. The result is the loop with an index that one would write by hand: no copy, no iterator, no closure.
- A sequence that has a name is moved: `of move(numbers)`. The result of a call needs nothing. There is no new rule of ownership.
- `item` is a new `const` for each round. Its value ends before the next one is asked for.
- `break`, `return` and `throw` end the current item first and then close the sequence, once.
- `await` and `yield` inside a loop over an `Indexed` are SUSPEND03, because the loan would cross them. The message names the loop with an index.
- `yield* other()` in a generator passes on all items of a sequence with the same item type.
- Not possible: `for…in`, a pattern in the head, a source of any other type.

## 2. Async methods and arrows

- Instance methods, static methods and arrows can be `async`. The result is `Task<T>`, and the rules are those of an async function.
- A receiver, a capture and an input that are lent can be used up to the first `await`. A use after it is SUSPEND03. Who needs them later takes them `owned` or copies what is needed.
- Each call of an async arrow leaves its captures whole, so two tasks of one arrow can run at the same time.
- A generator method `*items(this: owned<Bag>)` needs an owned receiver, like the inputs of every generator.
- Constructors and `@drop` cannot be `async`. Arrows cannot be generators.
- Whether a function is async and whether it is a generator are two facts in one place, for functions, methods and arrows alike.

## 3. Async generators

    export async function* rows(count: owned<uint32>): AsyncSequence<string> {
        for (let i: uint32 = 0; i < count; i += 1) yield await load(i);
    }

    for await (const row of rows(3)) print(row);

- `AsyncSequence<T>` is in `tsonic/resources`. It has one owner, can be closed and cannot be copied.
- Nothing runs before the first item is asked for. Inputs are owned.
- `for await` takes only an `AsyncSequence`, and only in an async function. For a `Sequence` the message names the plain loop.
- One item is asked for at a time. The next one is not prepared early.
- Every step of the loop is a suspension with all its rules: no loan, no lock and no value that must be finished lives across it.
- Items own what they contain. An item with a loan, or one that must be finished, is refused, also after type arguments are put in.
- Closing the loop stops a load that is waiting. The `finally` blocks run once and cannot `await` or `yield` (CLOSE01).
- `yield*` in an async generator takes a `Sequence` or an `AsyncSequence`.
- On JavaScript an exported `AsyncSequence` works with `for await` of Node. If a caller outside asks for a second item before the first has arrived, it gets the error `SequenceBusy`.

## 4. Proofs for ownership

Each with an accepted and a refused case, for a generic and for a closed item type, and with the recorded order of releases in the running program:

1. items that must be finished; 2. a loan of an item, moving it out; 3. the array during the loop, also through closures and methods; 4. `await` and `yield` in such a loop; 5. a view as an item, also inside other types; 6. receivers, also used by `finally`, `using` and hooks; 7. two tasks of one arrow; 8. a later input that fails; closing before the first item; 9. `Shared` and `Mutex`; 10. threads; 11. an error or a result that waits while a sequence closes.

And: 100,000 items that are ready at once need no growing stack and no growing memory.

## 5. The text of an error

    try { save(page); }
    catch (error) { print(error.message); }

- `error.message` is a `string`. It is a readonly field of `Error`. An error has no other field and no subclasses.
- An error of the program has the text that it was made with.
- The errors of the language have a fixed text, the same on every target. The table is in RESOURCES: index outside, division by zero, a conversion that does not fit, a shift that is too wide, `checked` arithmetic, a lock that is taken twice.
- An error of a library has the text of the library. It can differ between targets.
- A program should not decide by this text. Expected results are returned as a union.

## 6. Unknown values

`Unknown` in `tsonic/core` stands for a value of a library whose type the library does not say: `any` and `unknown` in npm, `object` in .NET.

    const value = settings.get("title");        // Unknown
    const title = asString(value);              // string | null

| Function | Result |
| --- | --- |
| `asString(v)`, `asBoolean(v)` | the value, or `null` if it is something else |
| `asNumber<N>(v)` | the value as the number type `N` if it fits exactly, or `null` |
| `isAbsent(v)` | whether it is no value |
| `unknown(x)` | an `Unknown` from a text, a truth value, a number, `null` or a handle |

- It can be held, copied and passed to a library. It has no fields, no methods and no operators, and `===` does not work on it.
- Nothing becomes `Unknown` without `unknown(x)`. An object of a class of the program cannot, because the library could keep and change it.
- It is a handle for all rules of [part 14](14-descriptions.md): it contains no loan and no duty, and it does not change threads.
- The checks ask only for the kinds of the table. There is no question for a class or for a field.
- A program that uses no such library contains nothing of this.

## 7. Two rules of generic code

1. **Values that can be given up.** A `T` that implements `Copyable` never has to be finished. The specification says so already, but the compiler refuses to drop or to overwrite it. It has to follow the specification. A `T | null` that is known to be `null` holds nothing, so leaving it is no FINISH02.
2. **Taking an object apart.** A field can be moved out of an owned object that is not used afterwards and has no `@drop` and no `@finish`: `return move(box.item)` with `box: owned<Box<T>>`. The other fields are released as usual. The rule for holes already allows this for locals; the design first finds out why it is refused for an input.

## 8. Changes to the files

| Area | Change |
| --- | --- |
| syntax | `of`, `for await`, `async` and `*` for methods and arrows, `yield*` |
| core | the loop stays the one loop. A loop over an `Indexed` is lowered to an index, one over a sequence to the advance that exists. |
| typing | one file for the sources of a loop; one answer to what kind of function a body is |
| verify | no new rule. The step of `for await` is a suspension like every other. |
| program | `AsyncSequence` beside `Task` and `Sequence` |
| each backend | the state of an async generator; the text of an error; the checks of an `Unknown` |

Estimate of Codex before the clean-up, for sections 1 to 3: 6,000 to 11,000 lines of source and 3,400 to 6,300 lines of tests. It has to be made again for the new compiler.
