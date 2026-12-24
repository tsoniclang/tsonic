# Names of the language

These names can be used in every file without an import. They contain what the compiler has to know about. Everything else, such as files and time, comes from [external functions](external.md).

A declaration or an import with the same name comes first, in the file that has it.

## Types and operations

| Name | Use |
| --- | --- |
| `int8` … `uint64`, `float32`, `float64` | [Number types](numbers.md), and conversion: `int32(x)` |
| `mut` `owned` `borrow` `origins` | [Passing values](ownership.md) |
| `move(x)` | Gives a value away |
| `copy(x)` | [Copies](copying.md) a value |
| `replace(x, value)` | Puts a value into a place and [gives back the old one](ownership.md#putting-a-new-value-in-its-place) |
| `is<P>(x)` | [Tests](unions.md) which member of a union a value is |
| `has<{ … }>(x)` | [Asks](records.md#asking-for-fields) whether a value has these fields |
| `checked(x)` | Arithmetic that [throws on overflow](numbers.md) |
| `comptime(x)` | Evaluates [in the compiler](comptime.md). Also a bound. |
| `ast<T>()`, `ast<F>` | [The structure of a type](ast.md), and [of an expression](ast.md#expressions), for code that runs in the compiler. The page has the classes. |
| `code<F>({ text, types })` | Makes a [function from a text](code.md) |
| `unsafe(() => f(x))` | Acknowledges one [unsafe call](external.md) |
| `typefn` | A bound for [type functions](hkt.md) |
| `operators` | Names for [defining operators](operators.md) |
| `@reference` | A class whose objects have [identity](copying.md) |
| `@drop` | The method for [cleanup](cleanup.md) |
| `@finish` | A method that [finishes](finish.md) a value |
| `Movable` `Copyable` `ImplicitlyCopyable` `Sendable` `Shareable` | Bounds |

## Arrays and lists

| Name | Members |
| --- | --- |
| [`T[N]`](arrays.md) | `[a, b]` with `N` values, or `new T[N]()`; `a[i]`, `.exchange(i, j)` |
| [`T[]`](lists.md) | `[a, b]`, `[]`; `a[i]`, `.count`, `.add(value)`, `.pop()`, `.remove(i)`, `.exchange(i, j)`, `.clear()`, `.reserve(n)`, `.resize(n, value)` |
| [`Slice<T>`](slices.md) | `a.slice(start)`, `a.slice(start, end)` and `a.split(at)` of an array, a list or a slice; `part[i]`, `.count`, `.exchange(i, j)` |
| [`Index<N>`](arrays.md) | `Index.from<N>(i)` gives `Index<N> \| null` |
| [`Indexed<T>`](interfaces.md#indexed) | An interface: `count(): uint32`, `at(position: uint32): borrow<T, this>` |

## Maps and sets

| Name | Members |
| --- | --- |
| [`Map<K, V>`](maps.md) | `new Map<K, V>()`; `m[k]`, `.count`, `.has(k)`, `.get(k)`, `.set(k, value)`, `.replace(k, value)`, `.remove(k)`, `.clear()`, `.reserve(n)` |
| [`Set<K>`](maps.md) | `new Set<K>()`; `.count`, `.has(k)`, `.add(k)`, `.remove(k)`, `.clear()`, `.reserve(n)` |

## Patterns for text

| Name | Members |
| --- | --- |
| [`RegExp`](regular-expressions.md) | `/pattern/flags`, `new RegExp(pattern, flags)`; `.test(text)`, `.find(text)`, `.find(text, from)`, `.findAll(text)` |
| [`Match`](regular-expressions.md#a-match) | `.text`, `.start`, `.end`, `.group(g)`, `.groupStart(g)`, `.groupEnd(g)` |

## Classes

| Name | Members |
| --- | --- |
| [`Shared<T>`](shared.md) | `new Shared<T>(value)`, `.value`, `.weak()`, `copy(shared)` |
| [`Weak<T>`](shared.md) | `.upgrade()` gives `Shared<T> \| null` |
| [`Atomic<T>`](locks.md) | `new Atomic<T>(value)`, `.load()`, `.store(value)` |
| [`Mutex<T>`](locks.md) | `new Mutex<T>(value)`, `using guard = mutex.lock()`, `guard.value` |
| [`Error`](failure.md) | `new Error(text)`, `.message` |
| [`Unknown`](external.md#values-without-a-known-type) | `.asString()`, `.asBoolean()`, `.asNumber<N>()`, each with `null` if it is something else; `.isAbsent()`, `Unknown.from(value)` |
| [`Task<T>`](async.md) | The result of an `async` function; `await` |
| [`Sequence<T>`](sequences.md) | The result of a `function*` |
| [`AsyncSequence<T>`](async.md#values-that-arrive-one-after-another) | The result of an `async function*`; `for await` |
