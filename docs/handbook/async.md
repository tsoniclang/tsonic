# Async functions

An `async` function returns a `Task`. `await` waits for its result.

```ts run finished(example) = 22
import { Task } from "tsonic/resources";

async function half(n: owned<int32>): Task<int32> {
    return n / 2;
}

export async function example(): Task<int32> {
    const result = await half(42);
    return result + 1;
}
```

`Task<T>` comes from `tsonic/resources`. It is not a JavaScript promise.

- A call runs the function up to the first `await`. The rest runs later.
- A task has one owner, and its result is taken once. `await` uses the task up.
- An error in the function appears at the `await`.
- A task that is dropped is stopped. Its variables are cleaned up and its `finally` blocks run.

To wait for a task that has a name, move it.

```ts run finished(example) = 3
import { Task } from "tsonic/resources";

async function get(n: owned<int32>): Task<int32> { return n; }

export async function example(): Task<int32> {
    const first = get(1);
    const second = get(2);    // both have started
    return await move(first) + await move(second);
}
```

## Borrows end before `await`

While a function waits, other code runs. The caller of the function has gone on, and the value it lent may no longer exist. So nothing borrowed can be used after an `await`.

```ts fails SUSPEND03
import { Task } from "tsonic/resources";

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
           ^ SUSPEND03 A live loan or guard cannot cross this suspension point.
```

There are two ways out. Read what you need before the `await`:

```ts compiles
import { Task } from "tsonic/resources";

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

Or let the function own the value, with `owned<Pixel>`.

The same is true of a lock. A `Mutex` that is locked during an `await` would stop everyone else for an unknown time.

```ts fails SUSPEND03
import { Mutex, Task } from "tsonic/resources";

async function wait(): Task<int32> { return 1; }

export async function update(total: owned<Mutex<int32>>): Task<int32> {
    using guard = total.lock();
    await wait();
    return 0;
}
```

```errors
await wait();
^ SUSPEND03 A live loan or guard cannot cross this suspension point.
```

## Cleanup

Objects that the function owns stay alive while it waits. They are cleaned up when it ends, or when the task is dropped. A `@drop` method cannot use `await`. A value that [must be finished](finish.md) cannot be alive during an `await`, because the task could be dropped there.

## Restrictions

- Only functions of a module can be `async`, not methods or arrow functions.
- `await` works only in an `async` function.
- There are no async generators and there is no `for await`.
- There is no built-in way to wait for several tasks at once, and no timer. These come from the [platform](external.md).
