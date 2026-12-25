# Errors

`throw` stops a function and goes to the nearest `catch`.

```ts run [example(8), example(0)] = [2, -1]
function divide(a: int32, b: int32): int32 {
    if (b === 0) throw new Error("division by zero");
    return a / b;
}

export function example(n: int32): int32 {
    try {
        return divide(16, n);
    } catch (error) {
        return -1;
    }
}
```

Only an `Error` can be thrown. `error.message` is its text.

These operations of the language also throw an `Error`:

| Operation | Text |
| --- | --- |
| an index outside an array | `The index is out of range` |
| an integer division by zero | `Division by zero` |
| a conversion of a float that does not fit | `The value does not fit the type` |
| a shift that is too wide | `The shift count is out of range` |
| `checked` arithmetic that overflows | `The result does not fit the type` |
| locking a `Mutex` that is locked | `The lock is already held` |

```ts run [example(2), example(0)] = ["fine", "Division by zero"]
export function example(n: int32): string {
    try {
        return 16 / n > 1 ? "fine" : "small";
    } catch (error) {
        return error.message;
    }
}
```

## What happens on the way

Every object that belongs to a scope is [cleaned up](cleanup.md) before the `catch` begins. A half-made object is cleaned up as far as it got: the fields that were set are, the others do not exist.

A `mut` parameter must hold a complete value when the function throws. Changes that were already made stay. Nothing is rolled back.

The release itself can fail for a few types: a task, a sequence, a function, an interface value, and everything that owns one of them. So the end of a block, or a `clear()` of a list of tasks, can also lead to the `catch`. What the compiler knows there is what holds at that point.

```ts fails BODY01
export function example(work: mut<Task<void>[]>): int32 {
    try {
        work.clear();
        return 1;
    } catch (error) {}
}
```

```errors
}
^ BODY01 expected int32 found Fallthrough A reachable path ends without returning a value.
```

## finally

`finally` runs after the body and the handler, however they end.

```ts run example() = 111
function note(log: mut<int32>, n: int32): void { log += n; }

function run(log: mut<int32>): void {
    try {
        note(log, 1);
        throw new Error("stop");
    } catch (error) {
        note(log, 10);
    } finally {
        note(log, 100);
    }
}

export function example(): int32 {
    let log = 0;
    run(log);
    return log;
}
```

A `return` or `throw` in a `finally` replaces what was going on before, as in JavaScript. Most uses of `finally` in other languages are for cleanup. In Tsonic, `@drop` does that without extra code.

## Errors that are expected

An error has a text for people, and there are no subclasses of `Error`. It is meant for failures that the caller does not handle case by case.

If the caller should react to what happened, return it. A [union](../types/unions.md) lists the possible results, and the compiler checks that the caller deals with them.

```ts run [example(0), example(3), example(30)] = ["enter a number", "too young", "welcome"]
class Missing {}
class TooYoung {}
class Accepted {
    readonly age: uint32;
    constructor(age: uint32) { this.age = age; }
}

function check(age: uint32): Missing | TooYoung | Accepted {
    if (age === 0) return new Missing();
    if (age < 18) return new TooYoung();
    return new Accepted(age);
}

export function example(age: uint32): string {
    const result = check(age);
    if (is<Missing>(result)) return "enter a number";
    if (is<TooYoung>(result)) return "too young";
    return "welcome";
}
```

For a result that is simply not there, `T | null` is enough.

## Which functions can throw

The type of a function does not say whether it can throw. The compiler works it out and uses it where it matters: for values that [must be finished](finish.md), for [holes](../ownership/partial.md) and for [`@drop`](cleanup.md).

## Restrictions

- Only `Error` can be thrown, with a text.
- The text of an error cannot be changed. If the error leaves the program, the text is shown.
- `catch` does not need a name: `catch { … }`.
- Running out of memory or of stack is not an error that can be caught reliably.
