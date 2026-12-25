# Async functions

An `async` function returns a `Task`. `await` waits for its result.

```ts run finished(example) = 22
async function half(n: int32): Task<int32> {
    return n / 2;
}

export async function example(): Task<int32> {
    const result = await half(42);
    return result + 1;
}
```

`Task<T>` is not a JavaScript promise.

- A call runs the function up to the first `await`. The rest runs when the task there has ended. Whether other tasks run before it depends on the target, so do not rely on their order.
- A task has one owner, and its result is taken once. `await` uses the task up.
- An error in the function appears at the `await`.
- A task that is dropped is stopped. Its variables are cleaned up and its `finally` blocks run.

To wait for a task that has a name, move it.

```ts run finished(example) = 3
async function get(n: int32): Task<int32> { return n; }

export async function example(): Task<int32> {
    const first = get(1);
    const second = get(2);    // both have started
    return await move(first) + await move(second);
}
```

## A program that waits

The `main` of a program can return a `Task<void>`.

```ts compiles
async function twice(n: int32): Task<int32> { return n * 2; }

export async function main(): Task<void> {
    const result = await twice(21);
    if (result !== 42) throw new Error("Wrong result");
}
```

- The program calls `main` once and waits until its task has ended. Then no task of the program is left.
- Whether a library keeps the program alive after that, for example with an open server, depends on the platform. On Node it does, and on other platforms the program ends. Wait in `main` for what has to go on.
- An error that `main` throws ends the program, before an `await` and after it. The program writes `Error: ` with the text to the error output, and its exit code is 1.
- No other result is possible, for example `Task<int32>`.

`numbers.add(await move(first))` is refused with `SUSPEND03`, because the call has the list for changing before the wait begins. Put the result into a `const` first: `const result = await move(first); numbers.add(result);`.

## Borrows end before `await`

While a function waits, its caller can go on and the value it lent may disappear. A loan from the caller cannot cross an `await`, even inside an object that the function owns.

```ts fails SUSPEND03
class Pixel {
    red: int32;
    constructor(red: int32) { this.red = red; }
}

async function wait(): Task<int32> { return 1; }

export async function example(pixel: Pixel): Task<int32> {
    const n = await wait();
    return n + pixel.red;
}
```

```errors
return n + pixel.red;
           ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits. Write owned<T> for this input. Then the function has the value itself while it waits.
```

There are two ways out. Read what you need before the `await`:

```ts compiles
class Pixel {
    red: int32;
    constructor(red: int32) { this.red = red; }
}

async function wait(): Task<int32> { return 1; }

// ---
export async function example(pixel: Pixel): Task<int32> {
    const red = pixel.red;
    const n = await wait();
    return n + red;
}
```

Or let the function own the value, with `owned<Pixel>`. A parameter whose type is [copied implicitly](../ownership/copying.md#implicit-copies), such as a number or a text, needs nothing: the function has its own copy.

```ts run finished(example) = "Hello, Ada"
async function wait(): Task<void> {}

async function greet(name: string): Task<string> {
    await wait();
    return `Hello, ${name}`;
}

export async function example(): Task<string> {
    return await greet("Ada");
}
```

A loop over an array, a list, a string, a map or a set can wait if the function owns the source. The source can be a local value, an input that is `owned<T>`, or the result of a call. The loop’s loan can stay in use after an `await`.

Another exception is a temporary that the function owns while preparing a call. In `use(new Pixel(1), await step())` the first argument can stay lent if it contains no loan. In `use(pixel, await step())` a loan of the named variable `pixel` cannot stay. Both exceptions apply to `yield` too.

```ts run finished(example) = 3
async function send(name: string): Task<uint32> { return name.byteCount; }

export async function example(): Task<uint32> {
    const names: string[] = ["a", "bc"];
    let sum: uint32 = 0;
    for (const name of names) {
        const sent = await send(name);
        sum += sent;
    }
    return sum;
}
```

If the caller has lent the source, the loop cannot wait. Take the source as `owned<T>`.

```ts fails SUSPEND03
async function send(name: string): Task<uint32> { return name.byteCount; }

export async function all(names: string[]): Task<void> {
    for (const name of names) await send(name);
}
```

```errors
for (const name of names) await send(name);
                          ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits. Only a loop over a value that this function owns can wait. Take the source as owned<T>.
```

If the values are objects that the other function has to own, [take them out](../collections/lists.md#taking-the-values-out) with `pop`.

The same is true of a lock. A `Mutex` that is locked during an `await` would stop everyone else for an unknown time.

```ts fails SUSPEND03
async function wait(): Task<int32> { return 1; }

export async function update(total: owned<Mutex<int32>>): Task<int32> {
    using guard = total.lock();
    await wait();
    return 0;
}
```

```errors
await wait();
^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits.
```

## Cleanup

Objects that the function owns stay alive while it waits. They are cleaned up when it ends, or when the task is dropped. A `@drop` method cannot use `await`. A value that [must be finished](../failure/finish.md) cannot be alive during an `await`, because the task could be dropped there.

## Methods and arrow functions

A method, a static function and an arrow function can be `async` too.

```ts run finished(example) = 9
async function wait(): Task<void> {}

class Counter {
    n: int32;
    constructor() { this.n = 1; }

    async next(this: mut<Counter>, step: int32): Task<int32> {
        this.n += step;
        const now = this.n;
        await wait();
        return now;
    }
}

export async function example(): Task<int32> {
    let counter = new Counter();
    const first = await counter.next(2);
    const double = async (n: int32): Task<int32> => {
        const result = n * 2;
        await wait();
        return result;
    };
    const task = double(first);
    return await move(task) + first;
}
```

The object of a method is borrowed like any parameter, so `this` ends at the first `await`. A method with `this: owned<Counter>` keeps it.

What an arrow function has captured belongs to the function and not to the task. It can be used only before the first `await`, also if the function owns it. Two tasks of one function can then run at the same time.

```ts fails SUSPEND03
async function wait(): Task<void> {}

export async function example(): Task<int32> {
    const n: int32 = 4;
    const f = move(async (): Task<int32> => {
        await wait();
        return n;
    });
    return await f();
}
```

```errors
return n;
       ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits.
```

With `const own = n;` before the `await` and `return own;` it is correct.

## Values that arrive one after another

A function with `async` and `*` can wait between the values that it produces. Its result is an `AsyncSequence`, and `for await` reads it.

```ts run finished(example) = 6
async function load(n: int32): Task<int32> { return n; }

async function* rows(count: owned<int32>): AsyncSequence<int32> {
    for (let i: int32 = 1; i <= count; i += 1) yield await load(i);
}

export async function example(): Task<int32> {
    let sum: int32 = 0;
    for await (const row of rows(3)) sum += row;
    return sum;
}
```

- The function runs only while somebody waits for the next value. No value is prepared early.
- Each round waits, with the same [borrowing rules](#borrows-end-before-await) as an `await`.
- After a `break`, a `return` or a `throw` in the loop, the sequence is closed and its cleanup runs.
- `yield*` in such a function takes a `Sequence` or an `AsyncSequence`.
- `for await` does not take a plain [sequence](sequences.md) or a list. `for` reads a sequence, and its body can use `await`. `for` over a list that the function owns [can wait too](#borrows-end-before-await).

## Restrictions

- `await` and `for await` work only in an `async` function.
- A task runs on the thread that started it and cannot be sent to another. Its result may be a type without [`Sendable`](threads.md), such as a function.
- Constructors and the methods with `@drop` and `@finish` cannot be `async`.
- A value that must be finished cannot be yielded by an `async` function, because nobody may take it.
- There is no built-in way to wait for several tasks at once, and no timer. These come from the [platform](../libraries/external.md).

```ts run finished(example) = 7
async function maker(): Task<() => int32> { return () => 7; }

export async function example(): Task<int32> {
    const read = await maker();
    return read();
}
```
