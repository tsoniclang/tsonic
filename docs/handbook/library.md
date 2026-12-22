# Standard modules

There are three. They contain what the compiler has to know about. Everything else, such as text, lists, files and time, comes from [external functions](external.md).

## tsonic/core

These names can be used without an import.

| Name | Use |
| --- | --- |
| `int8` … `uint64`, `float32`, `float64` | [Number types](numbers.md), and conversion: `int32(x)` |
| `mut` `owned` `borrow` `origins` | [Passing values](ownership.md) |
| `move(x)` | Gives a value away |
| `copy(x)` | [Copies](copying.md) a value |
| `is<P>(x)` | [Tests](unions.md) which member of a union a value is |
| `checked(x)` | Arithmetic that [throws on overflow](numbers.md) |
| `comptime(x)` | Evaluates [in the compiler](comptime.md). Also a bound. |
| `unsafe(() => f(x))` | Acknowledges one [unsafe call](external.md) |
| `typefn` | A bound for [type functions](hkt.md) |
| `operators` | Names for [defining operators](operators.md) |
| `@reference` | A class whose objects have [identity](copying.md) |
| `@drop` | The method for [cleanup](cleanup.md) |
| `@finish` | A method that [finishes](finish.md) a value |
| `Movable` `Copyable` `ImplicitlyCopyable` `Sendable` `Shareable` | Bounds |

## tsonic/collections

| Name | Members |
| --- | --- |
| [`FixedArray<T, N>`](arrays.md) | `new FixedArray<T, N>(…)` with `N` values or none; `a[i]` |
| [`Fin<N>`](arrays.md) | `Fin.from<N>(i)` gives `Fin<N> \| null` |

## tsonic/resources

| Name | Members |
| --- | --- |
| [`Shared<T>`](shared.md) | `new Shared<T>(value)`, `.value`, `.weak()`, `copy(shared)` |
| [`Weak<T>`](shared.md) | `.upgrade()` gives `Shared<T> \| null` |
| [`Atomic<T>`](locks.md) | `new Atomic<T>(value)`, `.load()`, `.store(value)` |
| [`Mutex<T>`](locks.md) | `new Mutex<T>(value)`, `using guard = mutex.lock()`, `guard.value` |
| [`Error`](failure.md) | `new Error(text)` |
| [`Task<T>`](async.md) | The result of an `async` function; `await` |
| [`Sequence<T>`](sequences.md) | The result of a `function*` |
