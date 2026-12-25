# Names of the language

These names can be used in every file without an import. They contain what the compiler has to know about. Everything else, such as files and time, comes from [external functions](../libraries/external.md).

A declaration or an import with the same name comes first, in the file that has it.

## Types and operations

| Name | Use |
| --- | --- |
| `int8` … `uint64`, `float32`, `float64` | [Number types](../basics/numbers.md), and conversion: `int32(x)` |
| `mut` `owned` `borrow` `origins` | [Passing values](../ownership/ownership.md) |
| `move(x)` | Gives a value away |
| `copy(x)` | [Copies](../ownership/copying.md) a value |
| `replace(x, value)` | Puts a value into a place and [gives back the old one](../ownership/ownership.md#putting-a-new-value-in-its-place) |
| `is<P>(x)` | [Tests](../types/unions.md) which member of a union a value is |
| `has<{ … }>(x)` | [Asks](../types/records.md#asking-for-fields) whether a value has these fields |
| `checked(x)` | Arithmetic that [throws on overflow](../basics/numbers.md) |
| `comptime(x)` | Evaluates [in the compiler](../compile-time/comptime.md). Also a bound. |
| `ast<T>()`, `ast<F>` | [The structure of a type](../compile-time/ast.md), and [of an expression](../compile-time/ast.md#expressions), for code that runs in the compiler. The page has the classes. |
| `code<F>({ text, types })` | Makes a [function from a text](../compile-time/code.md) |
| `unsafe(() => f(x))` | Acknowledges one [unsafe call](../libraries/external.md) |
| `typefn` | A bound for [type functions](../types/type-constructors.md) |
| `operators` | Names for [defining operators](../types/operators.md) |
| `@reference` | A class whose objects have [identity](../ownership/copying.md) |
| `@drop` | The method for [cleanup](../failure/cleanup.md) |
| `@finish` | A method that [finishes](../failure/finish.md) a value |
| `Movable` `Copyable` `ImplicitlyCopyable` `Sendable` `Shareable` | Bounds |

## Arrays and lists

| Name | Members |
| --- | --- |
| [`T[N]`](../collections/arrays.md) | `[a, b]` with `N` values, or `new T[N]()`; `a[i]`, `.exchange(i, j)` |
| [`T[]`](../collections/lists.md) | `[a, b]`, `[]`; `a[i]`, `.count`, `.add(value)`, `.insert(i, value)`, `.pop()`, `.remove(i)`, `.exchange(i, j)`, `.clear()`, `.reserve(n)`, `.resize(n, value)`, `.join(separator)` for a list of strings |
| [`Slice<T>`](../collections/slices.md) | `a.slice(start)`, `a.slice(start, end)` and `a.split(at)` of an array, a list or a slice; `part[i]`, `.count`, `.exchange(i, j)` |
| [`Index<N>`](../collections/arrays.md) | `Index.from<N>(i)` gives `Index<N> \| null` |
| [`Indexed<T>`](../types/interfaces.md#indexed) | An interface: `count(): uint32`, `at(position: uint32): borrow<T, this>` |

## Maps and sets

| Name | Members |
| --- | --- |
| [`Map<K, V>`](../collections/maps.md) | `new Map<K, V>()`; `m[k]`, `.count`, `.has(k)`, `.get(k)`, `.set(k, value)`, `.replace(k, value)`, `.remove(k)`, `.clear()`, `.reserve(n)` |
| [`Set<K>`](../collections/maps.md) | `new Set<K>()`; `.count`, `.has(k)`, `.add(k)`, `.remove(k)`, `.clear()`, `.reserve(n)` |

## Text

The [members of `string`](../basics/text.md#members) include `split`, `replaceAll` and `toBytes`. A [`Position`](../basics/text.md#positions) belongs to a text. For example, `text.start` and `text.end` give its first position and the one after its last character.

## Patterns for text

| Name | Members |
| --- | --- |
| [`RegExp`](../basics/regular-expressions.md) | `/pattern/flags`, `new RegExp(pattern, flags)`; `.test(text)`, `.find(text)`, `.find(text, from)`, `.findAll(text)` |
| [`Match`](../basics/regular-expressions.md#a-match) | `.text`, `.start`, `.end`, `.group(g)`, `.groupStart(g)`, `.groupEnd(g)` |

## Classes

| Name | Members |
| --- | --- |
| [`Shared<T>`](../concurrency/shared.md) | `new Shared<T>(value)`, `.value`, `.weak()`, `copy(shared)` |
| [`Weak<T>`](../concurrency/shared.md) | `.upgrade()` gives `Shared<T> \| null` |
| [`Atomic<T>`](../concurrency/locks.md) | `new Atomic<T>(value)`, `.load()`, `.store(value)` |
| [`Mutex<T>`](../concurrency/locks.md) | `new Mutex<T>(value)`, `using guard = mutex.lock()`, `guard.value` |
| [`Error`](../failure/errors-in-programs.md) | `new Error(text)`, `.message` |
| [`Unknown`](../libraries/external.md#values-without-a-known-type) | `.asString()`, `.asBoolean()`, `.asNumber<N>()`, each with `null` if it is something else; `.isAbsent()`, `Unknown.from(value)` |
| [`Task<T>`](../concurrency/async.md) | The result of an `async` function; `await` |
| [`Sequence<T>`](../concurrency/sequences.md) | The result of a `function*` |
| [`AsyncSequence<T>`](../concurrency/async.md#values-that-arrive-one-after-another) | The result of an `async function*`; `for await` |
