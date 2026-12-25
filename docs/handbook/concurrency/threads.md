# Threads

The language has no way to start a thread. This is done by the platform. The language decides what may go from one thread to another.

Two properties of a type matter.

| Property | Meaning |
| --- | --- |
| `Sendable` | A value can be given to another thread, which then owns it and cleans it up. |
| `Shareable` | Several threads can read the same value at the same time. |

The compiler checks the fields and the methods needed on the other thread. A class cannot claim these properties.

```ts fails CAP01
export class Job implements Sendable {}
export function example(): void { const job = new Job(); }
```

```errors
export class Job implements Sendable {}
                            ^ CAP01 This capability cannot be used or claimed here.
```

They are used as bounds. An operation that sends something to a thread is written like `post` here.

```ts run example() = true
class Job {
    readonly number: int32;
    constructor(number: int32) { this.number = number; }
}

function post<T extends Sendable>(value: T): boolean { return true; }

export function example(): boolean {
    return post(new Job(1));
}
```

## What has them

| Type | Can be sent | Can be shared |
| --- | --- | --- |
| Numbers, booleans, strings | yes | yes |
| A class | if its fields can be sent and its methods and cleanup can run on another thread | if its fields can be shared and its read methods can run on another thread |
| `Shared<T>`, `Weak<T>` | if `T` can be sent and shared | the same |
| `Atomic<T>` | yes | yes |
| `Mutex<T>` | if `T` can be sent | if `T` can be sent |
| A lock that is held | no | no |
| A [view](../ownership/views.md) | no | no |
| A function, a value of an interface, `Unknown` | no | no |
| A task, a sequence | no | no |
| An external type | if its description says so | the same |

Even a class without fields can fail this check. For example, a cleanup method that calls a function tied to the thread of the program rules out `Sendable`.

`Shared<T>` needs both. The thread that lets go last cleans the object up, and until then both threads read it.

## No data races

A race needs two threads that use one place at the same time, of which at least one writes. To write, you need `mut` access, which nobody else can have at the same time. Data that is shared between threads can only be read, or it is inside an `Atomic` or a `Mutex`. So a program that compiles has no data races, except through [unsafe](../libraries/external.md) external code.

## Threads in Node

A Node worker has its own memory. Most values cannot be used by two workers at all. With the JavaScript target, an `Atomic`, a `Mutex` with a value of a fixed size and the count of a `Shared` are kept in shared memory if another worker can get them, and can be posted to a worker. [Calling Tsonic from JavaScript](../libraries/embedding.md) says how.
