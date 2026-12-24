# Source language

Tsonic is a strict language with TypeScript spelling. A reader should be
able to open a file as TypeScript and recognize its syntax. The meaning comes
from Tsonic. No stock TypeScript checker, JavaScript runtime model or code
rewriter stands between the author and these rules.

## One program

```ts
import { Pixel } from "./pixel.js";
import { print } from "./output.js";

function advance(value: mut<int32>): void {
    value += 1;
}

export function main(): void {
    let sample = new Pixel(41);
    advance(sample.red);
    print(sample.red);
}
```

`Pixel` is a value class with a mutable `red: int32` field. Here and in
fragments below, names such as `print` denote explicitly bound library
operations supplied by the example environment. In this example the call
changes the actual field to 42. No copy of the pixel, numeric type recovery
in a backend, or runtime search for a method named `advance` is permitted.
Changing `let` to `const` rejects the call.

Language pages specify decisions. The algorithm pages explain how to produce
them. Examples are independent fragments, not concatenated modules; a negative
case is grammatical but must be refused. Unless noted, omitted imports mean a
fixture with the named definitions in scope, not ambient globals.

## Project and names

1. An application names its entry module; that module exports exactly one
   nongeneric `main(): void` or `main(): Task<void>` with a body. A library lists exported root
   modules, without an implicit call. A host selects the root, never scans for
   a file which happens to define `main`. A library and a concrete application
   use the same declaration and body rules.
2. Project input supplies immutable sources, logical paths, selected package
   instances, dependency and alias mappings, core declarations and external
   binding contracts. The platform adapter reads files and configuration.
   **Only the portable compiler resolves authored imports and re-exports.**
   Resolve a relative `.js` specifier from the importing module's logical
   directory, removing `.` and cancelling `..` within that package. Use the
   declared source corresponding to that logical path. Resolve package names
   and configured aliases in the importing instance's declared inventory.
   Require one destination; no host-loader fallback or filesystem search.
   Identity is (package instance, module), not basename or text hash.
   Two paths to the same module share declarations; identical modules in
   independent package instances do not.
3. Named ESM imports, aliases, type-only imports, direct exports and named
   re-exports are supported. A type-only edge cannot supply a runtime value
   or a decorator/operation value. It can supply a type constructor.
   Imports establish bindings, **never** application initialization. This
   includes the observable behavior of [external bindings](BOUNDARIES.md).
   An instance field initializer is construction code, not import code.
   For the core use explicit field initialization in a constructor.
4. Module scope permits imports/exports, type aliases, classes, interfaces,
   functions, contracted external declarations and immutable constants whose
   initializer must evaluate at compile time. No mutable globals, executable
   statements, static blocks, dynamic imports or runtime module initialization.
   Import cycles through declarations are legal; unresolved cyclic aliases,
   infinite value layouts and circular constant demands are different errors.
5. Bind headers for a mutually dependent set of modules before bodies. Bind
   each lexical block's declarations; a local value cannot be read before
   initialization. Resolve lexical scopes from inside out. Reject duplicate
   bindings in the same namespace except a valid overload family. A class
   introduces linked type and construction identities. A type alias has no
   constructor of its own. No declaration merging, monkey patching, global
   augmentations or implicit conversion between a type and a runtime object.
6. Compile and diagnose every body in every input module of the selected
   project closure, not just code the first backend will emit. Check generic
   templates against their declared requirements even with zero calls.
   Validate concrete obligations on instantiation. Emission reachability is
   not a language validity rule. Missing modules and invalid ordinary code
   cannot be hidden by an unused import.

## Names of the language

The names in the table below, and the library types after it, belong to the
language. They need no import, no module declares them, and no option removes
them. A name is looked up in its lexical scopes and in the declarations and
imports of its file first, then among the names of the language. So a
declaration or an import with the same name shadows the name of the language
in that file and namespace, and nowhere else. A local type called `uint32`
does not gain arithmetic. A local function called `unsafe` does not grant
permission. A noncanonical decorator is not executed.

A file can pass a name of the language on, also under another name. The
importer gets the **same** declaration. This is the only way to rename one.

```ts
// words.ts
export { int32 as Word };

// main.ts
import { Word } from "./words.ts";

function take(value: owned<Word>): Word {
    return move(value);
}

function clear(value: mut<Word>): void {
    value = 0;
}
```

There is one list of these names, and it is closed. Each compiler role is
bound once by declaration identity, valid positions, kind/arity and signature.
Re-export chains preserve identity. A source package cannot add a name to the
list or claim one of its roles.

| Kind | Canonical spelling and meaning |
| --- | --- |
| Built-in source types | `boolean`, `string`, `void`, `never`, single absence using `null` or `undefined` |
| Core scalar types and their explicit conversion functions | `int8`, `uint8`, `int16`, `uint16`, `int32`, `uint32`, `int64`, `uint64`, `float32`, `float64` |
| Access and origins | `mut`, `owned`, `borrow`, `origins`, `move`, `copy` |
| Selection and evaluation | `typefn`, `comptime`, `checked`, `is`, `_` in a type pattern, `unsafe`, `operators.add`, `operators.subtract`, `operators.multiply`, `operators.divide`, `operators.remainder` |
| Compiler decorators | `@reference` on a class; `@drop` or `@finish` on a method as specified in Resources |
| Fundamental capabilities | `Movable`, `Copyable`, `ImplicitlyCopyable`, `Sendable`, `Shareable` |

`_` is syntax **only** in a type pattern at the selected intrinsic; it is
not a universal local discard convention. Compiler-defined convention names
are lowercase with no separators. Ordinary class, trait and library type
names use PascalCase. Preserve user names and actual native import names;
do not normalize them to detect compiler meanings. Examples of ordinary
library types: `Index`, `Shared`, `Weak`, `Mutex`, `Atomic`,
`Error`, `Task`, `Sequence`, `AsyncSequence`, `Indexed`, `Unknown`. Their operations require the corresponding
definitions and contracts of the language, not spelling recognition. The
type of a held lock has no name (`BIND02`): a guard is a local that `using`
introduces.

The types `T[N]` and `T[]`, their literal and `new T[N]()` are syntax and lead to
their role directly. They do not depend on what a name in the file means.

Use modern TypeScript decorator positions only, one bare canonical value per
annotation. Aliasing the binding does not create a second decorator. No
order-dependent behavior, argument builders, arbitrary evaluation, class
replacement, runtime hooks, parameter decorators or emitted metadata. Reject
duplicates and incompatible placements. These annotations belong to the
**input language**, not to the TypeScript implementation of the compiler.

## Syntax boundary

The following is the positive syntax inventory. Standard TypeScript token
boundaries, grouping, precedence, associativity, generic angle brackets,
comments and line-terminator restrictions apply. No TSX, new tokens or
source prepass. Semicolons are optional at valid automatic termination
boundaries, subject to the return rule below. A token that cannot continue
an expression does not turn adjacent expressions into a new operator.

| Position | Forms and restrictions |
| --- | --- |
| Files | The module forms above. Named exports only. External declarations, which are functions without a body and `declare class` ([part 14](lld/14-descriptions.md), section 7), require a resolved contract, never an ambient assumption. |
| Names and literals | TypeScript identifiers (compare decoded names exactly, no case folding or Unicode normalization); boolean, string, numeric, absence and array literals, templates, and [regular expressions](lld/19-regular-expressions.md). No tagged templates or raw JS values. |
| Class | Named, possibly generic, explicit `implements`, declared fields, a single constructor, methods and static functions including the operator slots. Public by default; `private` is class-local. `readonly` fields are initialized once during construction and confer read-only access thereafter. No prototype, class inheritance, dynamic extension, getters exposing fake storage or property decorators. |
| Interface | Named instance method requirements with receiver, parameter and result contracts. Use a bound for static requirements or the [interface type](GENERICS.md#interface-values) for runtime dispatch. No structural conformance or class inheritance. |
| Type | Named types, applications, qualified constraints, aliases, closed unions, parenthesized types, function types, arrays `T[N]`, lists `T[]`, `Slice<T>` where a loan is, `Map<K, V>` and `Set<K>` whose keys are texts, whole numbers or `boolean` (MAP01), static arguments, ownership and origin positions. Intersection only for requirements. A union as a bound only of [numeric types](GENERICS.md#bounds-of-numeric-types). Object type notation only for field-origin maps. |
| Function | Named functions, class methods, typed arrows, function types, generic parameters, explicit receiver where applicable; fixed positional arity. An input of a function with a body can be a pattern. All parameters annotated except in contextually typed arrows. An arrow in the place of a function type may leave out the last parameters ([part 5](lld/05-generics.md#arrows-that-leave-out-inputs)). A result is written, or it is the union of the types that the reachable `return` expressions have. It has to be written for exported functions, public methods, requirements of interfaces, functions without a body, functions with several declarations, generators, `main`, and if it is a loan or holds one. No optional/rest/default arguments or implicit `this` binding to a detached method. |
| Expression | Literals, names, `this`, grouping, member/index selection, `new`, `new T[N]()`, array literals `[a, b]`, calls with optional type/static arguments, arrows, assignment, also to several places by a pattern, compound assignment, unary and binary operations below, conditional, `??`, `await` and `yield` at their defined boundaries. |
| Statement | Block, `let` and `const` with one name or with a pattern of names, fields and positions ([part 20](lld/20-records-and-patterns.md#7-destructuring)), scoped `using` guard, expression, `if`/`else`, `while`, classic `for`, `for (const item of source)`, whose item can be a pattern, `break`, `continue`, `return`, `throw`, `try`/`catch`/`finally`. `for await (const item of source)`. `async` and `*` before a function or a method, and `async` before an arrow, use the suspension contract. |
| Operators | Arithmetic `+ - * / %`, unary `+ - ! ~`, bitwise `& \| ^ << >>`, comparisons `=== !== < <= > >=`, short-circuit `&& \|\|`, conditional and coalescing. No coercive equality, truthiness, forced non-null, unchecked `as` conversions or custom precedence. |

Use a constructor with an explicit body for field initialization. A class with
no fields and no constructor has an empty constructor. `new Point(...)` is
the one construction spelling for both value and identity-bearing classes.
A literal in brackets makes a fixed array, or a list where the place asks for
one. It has no holes and no spread. `T[]` has the operations of
[Resources](RESOURCES.md#values-with-many-elements) and no others.
`{ name: value }` makes a record: a value with exactly these fields, whose type
is `{ name: string }`. The order of the fields is not a part of the type
([part 20](lld/20-records-and-patterns.md)). `switch` chooses by the member of a
union with `is<T>`, `has<{…}>` and `null`. No initializer lists and no object
spread. A declaration-only example of an operation presupposes a typed
contract or is a signature excerpt, not an additional ambient feature.

This is **not** a promise of every TypeScript form. Reject other forms at
their narrowest source position; do not forward them to a target as untyped
code. Richer libraries and syntax can be considered only with their own
semantics and study. No grammar-compliance service in the compiler.

### Return boundaries

A return value must start on the same line as `return`. A line terminator
(LF, CR, CRLF, U+2028 or U+2029) in intervening whitespace or comments
followed by an expression starter is an error (`SYN12`) at that token.
The decision uses tokens alone, even in a `void` function.

Expression starters are names, string and numeric literals, templates, `true`, `false`,
`null`, `this`, `new`, `await`, `(`, `[`, `{`, `!`, `~`, `+` and `-`. Apply the usual
contextual declaration rule first. Plain `using` followed on the same line
by a binding name begins a declaration, while `using(` starts an expression.

A bare `return` may end before `}` or on a line break before another
statement such as `const` or `if`. An explicit `return;` ends the statement
even if an expression follows. Once a value starts, normal expression
continuation applies, so `return (` may introduce a multiline value.

### Quoted strings

Single- and double-quoted strings, including module specifiers, accept
only the escapes below. Each `H` is one hexadecimal digit.

| Source after a backslash | Meaning |
| --- | --- |
| `'`, `"`, `\` | The indicated quote or backslash |
| `b`, `f`, `n`, `r`, `t`, `v` | Backspace, form feed, line feed, carriage return, horizontal tab, vertical tab |
| `0` without a following decimal digit | U+0000 |
| `xHH` | Character with the given two-digit value |
| `uHHHH` | One UTF-16 code unit |
| `u{H…}` | One or more hexadecimal digits with value at most U+10FFFF |
| Physical LF, CR, CRLF, U+2028 or U+2029 | Line continuation contributing no character |

Decoded text consists of Unicode scalars. A pair such as `\uD83D\uDE00`
produces 😀. Unpaired surrogates, malformed hex or Unicode escapes,
decimal escapes other than the allowed zero, and octal escapes are errors
(`SYN10`). An unknown escape such as `\q`, `\z` or `\/` is an error
(`SYN11`) spanning the backslash and the following character.
Use `/` directly or `\\` for a literal backslash.

A template is written between backquotes. It accepts the same escapes, and
also `` \` `` and `\$`. `${` begins an expression and `}` ends it.
A line break belongs to the text and is one line feed, whatever the
file has.

## Execution

- Evaluate in source order, once, including receiver, each argument and each
  index. For an assignment resolve the destination and validate the index
  before the right side. For compound update read the old value once before
  the right side, apply the selected operator and store only on success.
  Reserve exclusive access from the old-value read through installation
  for a compound update. Read of a separate place is legal; an overlapping
  access through another path during that operation is not. A plain
  assignment evaluates the RHS before
  replacing initialized storage. Self-read for `n = n + 1` is legal; a held
  conflicting result loan at the write is not. A computed destination
  retains the necessary base storage until installation. Do not allow its
  owner to be moved or its location invalidated by evaluating an index or RHS.
- Assignment is a statement effect, not a new chained source of owners.
  Conditions require `boolean`. `&&`, `||`, `??` and `?:` evaluate only the
  selected continuation. Type check all arms, including statically unchosen
  ordinary branches. Join only by the common type, a declared closed union,
  or addition of absence. An abrupt arm of type `never` adds no result.
- `const` needs initialization. `let` can start uninitialized with a type.
  Every read requires initialization on **all** incoming paths. An owned
  value not moved remains subject to cleanup. `var` is illegal. No implicit
  mutable variable for a borrowed argument.
- `for (const item of source)` evaluates the source once. It is an array, a
  list, a slice, a `string`, a `Map`, a `Set`, an owned `Sequence<T>`, or a
  value of a class, an interface type or a type parameter with exactly one
  `Indexed<T>`; anything else is LOOP03. All but a sequence are lent for reading until the
  loop is left, so a change inside is LOAN02 and an `await` or `yield` inside
  is SUSPEND03. Each item is a loan of the element or of the key of a set, a
  character of a text as a `uint32`, or an entry of a map: `item.key` and
  `item.value` are loans, and `item` alone is no value (MAP02). A map and a
  set give their entries in the order in which the keys were added. The items
  of a sequence are owned, and leaving the loop early closes the sequence once. The item is a new `const` in each
  round. For `Indexed<T>` the loop calls `count()` once before the first
  round and `at(position)` in each round, for the positions from 0. Both can
  fail like every call. `yield* source` passes on every item of a sequence with the same
  item type.
- `interface Indexed<T> { count(): uint32; at(position: uint32): borrow<T, this>; }`
  is an interface of the language. Arrays, lists and slices implement it for
  their element type, and a class does with `implements`. As a name it has the
  low rank of every name of the language. The members of an array, a list and
  a slice stay what they are: `count()` and `at` are found only through the
  interface or a bound.
- `Unknown` is a value of a library whose type the library does not say. It is held, copied and
  passed, and has only `asString()`, `asBoolean()`, `asNumber<N>()`, which give the value or
  `null`, and `isAbsent()`. `asNumber` does not convert and gives only a number that `N` has
  exactly. `Unknown.from(x)` makes one from a text, a truth value, a number, `null` or a handle
  whose class is `Shareable`; anything else is UNKNOWN01. Nothing becomes `Unknown` by itself. It
  is never `Sendable` or `Shareable`, is not compared (BODY03) and is no constant (CONST03).
- `for await (const item of source)` stands only in a function with `async`, else SUSPEND02.
  The source is an owned `AsyncSequence<T>`, which `for` without `await` does not take (LOOP03).
  Each round asks for one item, and each request is a suspension. In all else it is the loop over a
  `Sequence`. `yield*` in an async generator takes a `Sequence` or an `AsyncSequence`.
- Classic loops have initializer, boolean test (omitted means true), body,
  and step. Continue goes to step, break leaves the loop. Block locals are
  fresh per entry. A return first prepares the result, then leaves scopes;
  a function returning a value cannot fall off the end. `void` is no value,
  not absence. Discarding a completed ordinary owned expression runs cleanup;
  discarding an outstanding explicit obligation is not allowed.
- Errors, exceptional exits, cancellation and constructor failure are
  defined in [Resources](RESOURCES.md). An unrelated exception is never
  translated to a successful absent value. No implicit module execution
  even if the target environment normally executes imports.

## Outside this language

No JS object model, prototype mutation, dynamically discovered member,
`any`, reflective generic fallback, speculative backend typing, per-function
GC flag, GPU kernel keyword or machine-level ABI in the source language.
A library binding may expose a device operation under the same typed boundary
as any other external operation. It cannot change checking rules.

Continue with [Values](VALUES.md), [Generics](GENERICS.md),
[Ownership](OWNERSHIP.md), [Resources](RESOURCES.md) and
[Boundaries](BOUNDARIES.md).
