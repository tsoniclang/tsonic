# Source language

Tsonic is a strict language with TypeScript spelling. A reader should be
able to open a file as TypeScript and recognize its syntax. The meaning comes
from Tsonic. No stock TypeScript checker, JavaScript runtime model or code
rewriter stands between the author and these rules.

## Target support

Every target enforces the [condition](BOUNDARIES.md#provider-side-obligations) on a selected interface method,
including calls through a bounded type parameter. A direct call to an implementation
with no condition needs no acknowledgement. Each nested call has its own obligations.

[Unfilled storage and raw addresses](../../libs/packages/memory/design/LLD.md) require
a provider for the selected target. A missing provider is an import error.
See [target coverage](../handbook/reference/targets.md#which-features-can-i-use).

## One program

```ts
import { Pixel } from "./pixel.ts";
import { print } from "./output.ts";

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
   instances, dependency and alias mappings, and the descriptions of
   external packages. The platform adapter reads files and configuration.
   **Only the portable compiler resolves authored imports and re-exports.**
   Resolve a relative path from the importing module's logical directory,
   removing `.` and cancelling `..` within that package. `./b.ts`, `./b.js`
   and `./b` name the same module, the source `b.ts`. Resolve package names
   and configured aliases in the importing instance's declared inventory.
   Require one destination; no host-loader fallback or filesystem search.
   Identity is (package instance, module), not basename or text hash.
   Two paths to the same module share declarations; identical modules in
   independent package instances do not.
3. Named ESM imports, aliases, type-only imports, imports of a whole module
   (`import * as n`, `import type * as n`), direct exports and named
   re-exports are supported. A type-only edge cannot supply a runtime value
   or a decorator/operation value. It can supply a type constructor.
   Imports establish bindings, **never** application initialization. This
   includes the observable behavior of [external bindings](BOUNDARIES.md).
   A field has no initializer in its declaration (`SYN03`). The constructor
   gives every field its value.
4. Module scope permits imports/exports, type aliases, classes, interfaces,
   functions, declaration metadata directives, contracted external declarations and immutable constants whose
   initializer must evaluate at compile time. No mutable globals, executable
   statements, static blocks, dynamic imports or runtime module initialization.
   Import cycles through declarations are legal; unresolved cyclic aliases,
   infinite value layouts and circular constant demands are different errors.
5. Bind headers for a mutually dependent set of modules before bodies. Bind
   each lexical block's declarations; a local value cannot be read before
   initialization. Resolve lexical scopes from inside out. Reject duplicate
   bindings in the same namespace except a valid overload family. A class
   introduces linked type and construction identities. A type alias has no
   constructor of its own. A [checked scalar conversion](VALUES.md#named-scalar-types)
   uses the type denoted by a name. No declaration merging, monkey patching, global
   augmentations or implicit conversion between a type and a runtime object.
6. Compile and diagnose every body in every input module of the selected
   project closure, not just code the first backend will emit. Check generic
   templates against their declared requirements even with zero calls.
   Validate concrete obligations on instantiation. Emission reachability is
   not a language validity rule. Missing modules and invalid ordinary code
   cannot be hidden by an unused import.
7. When a target file replaces a common implementation, compare the public
   declarations and exported constant values of the two files. Follow the
   dependencies needed to establish those contracts, including private names
   used indirectly. A private field, member or implementation used only by
   the displaced code creates no import requirement for this comparison.
   Check each implementation in full on every target that selects it.

## Names of the language

Each named language feature has one declaration in a `lang:` module.
Use ordinary imports, including aliases and re-exports. The
[automatic imports](../guide/frontend.md#ambient-modules) of the
current package supply names after lexical scopes and declarations and
imports of the file. A local type called `uint32` does not gain arithmetic.
A local function called `unsafe` does not grant permission. A noncanonical
decorator is not executed.

For one [indexed access](../handbook/collections/unchecked.md), the author may acknowledge the bounds precondition with `unsafe(() => items[i])` or `unsafe(() => items[i] = value)`. Test builds keep the check.

A file can pass a name of the language on, also under another name. The
importer gets the **same** declaration. A direct import can also give it a local name.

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

This is the one list of these names, and it is closed. `test/architecture/language.test.mjs`
compares it with the compiler. Each compiler role is
bound once by declaration identity, valid positions, kind/arity and signature.
Re-export chains preserve identity. A source package cannot add a name to the
list or claim one of its roles.

| Kind and home module | Canonical spelling and meaning |
| --- | --- |
| `lang:numbers` | `int8`, `uint8`, `int16`, `uint16`, `int32`, `uint32`, `int64`, `uint64`, `int128`, `uint128`, `float16`, `bfloat16`, `float32`, `float64` |
| `lang:ownership` | `mut`, `owned`, `borrow`, `origins`, `move`, `clone`, `once` |
| `lang:basics` | `char`, `string`, `boolean`, `is`, `Task`, `Error` |
| `lang:collections` | `Slice` |
| `lang:capabilities` | `Clone`, `Copy`, `Send`, `Sync`, `ThreadBound`, `Plain`, `MustNotSuspend`, `NonNull` |
| `lang:classes` | `reference`, `drop`, `finish` |
| `lang:sequences` | `Sequence`, `AsyncSequence` |
| `lang:arithmetic` | `operators` with arithmetic and [public protocol keys](../../compilers/shared/design/lld/names/declarations/standard.ts), [`wrappingAdd`, `wrappingSubtract`, `wrappingMultiply`, `wrappingNegate`, `wrappingPower`](VALUES.md#explicit-integer-operations) |
| `lang:unsafe` | `unsafe`, `Unsafe` |
| [`lang:attributes`](../handbook/compile-time/attributes.md) | `attr`, `inline`, `align`, `packed`, `cname`, `deprecated`, `native` |
| `lang:comptime` | `comptime`, `typefn`, `condition`, `has`, `code`, `where`, [`base`](GENERICS.md#bounds-on-a-base) |
| [`lang:ast`](../handbook/compile-time/ast.md) | `ast`, `typeid` |
| `lang:storage` | `Block`, `allocate`, `capacity`, `put`, `read`, `edit`, `take`, `end`, `transfer`, `slide`, `free`, `replace` |
| `lang:cell` | `UnsafeCell`, `enclose`, `open`, `exclusive`, `access`, `inspect` |
| `lang:atomic` | `Word`, `init`, `load`, `store`, `exchange`, `compareExchange`, `fetchAdd` |

A file that uses `ast` or declares a type input to a [where check](GENERICS.md#where-checks)
must see the types `TypeAst`, `TypeReference` and
`FunctionAst` of one module, by an import or through `autoImport`. The compiler
names no library. `common:prelude` supplies the three.

The table lists the 90 declarations of the language.
`lang:capabilities` also exports the five ordinary [arithmetic interfaces](GENERICS.md#operator-bounds).
Each is defined using the public `operators` keys. Their names carry no compiler privilege.
`lang:defaults` re-exports numbers except `bfloat16`, ownership, basics
and collections. `lang:all` re-exports the whole catalog. Neither creates
an identity. Compiler exports exclude collection algorithms, pattern
types, graph records, synchronization and ownership libraries.
[Package settings](../handbook/modules/package-settings.md)
supply additional bindings. Examples assume the corresponding imports.
A name in the old surface which has no binding fails ordinary resolution.
Use ordinary movement under the rules of the ownership model. No capability filters a
generic argument solely by movability.

```ts
import { uint32 as Word } from "lang:numbers";
import { add } from "common:checked";
export function next(n: Word): Word { return add(n, 1); }
```

`Task<T>` represents an asynchronous result. Write an `async` function
and use `await` to read the result. A task has no public constructor or
static methods.

In type positions `boolean`, `string`, `void`, `never` and `null` are syntax.
The value names `boolean` and `string` in `lang:basics` can only head a
[read of the exact base](VALUES.md#construction-and-extraction) of a named scalar.
Use `null` for absence, both as a type and as a value. Use a named function such as `fromCode` for text construction.

`_` ignores a position in a type pattern, leaves one argument open in a
constructor application or admits any type in a constructor entry. A local
named `_` follows ordinary binding rules. Compiler-defined convention names
are lowercase with no separators. Ordinary class, trait and library type
names use PascalCase. Preserve user names and actual native import names;
do not normalize them to detect compiler meanings. The operations of a type
require its definition and contract, not spelling recognition.

The types `T[N]` and `T[]`, their literal and `new T[N]()` are syntax and lead to
their role directly. They do not depend on what a name in the file means.

Use only `@reference`, `@drop` and `@finish` in modern TypeScript decorator positions, one bare canonical value per
annotation. Aliasing the binding does not create a second decorator. No
order-dependent behavior, argument builders, arbitrary evaluation, class
replacement, runtime hooks, parameter decorators or emitted metadata. Reject
duplicates and incompatible placements. These annotations belong to the
**input language**, not to the TypeScript implementation of the compiler.

At module level, use [`attr`](../handbook/compile-time/attributes.md) immediately
before the declaration it describes. Consecutive directives share that subject.
The reader accepts a call at module level as a possible directive.
The checker refuses `f();` at the end of a module because it has no subject
(`ATTR01`). Before a declaration, an ordinary call such as `f(1);` is
refused because only `attr` can introduce the directive (`ATTR02`).
Put calls that run in a function body.
Only comments and whitespace can intervene. Write `attr(inline);`
before a function. A final object names class members, record fields or function parameters,
as in `attr(Table("users"), { name: Column("user_name") });`.
Use the object for class members since a class body cannot contain a
directive statement. Reject an absent or incompatible subject. A marker must apply to that
function, class, record or named member. No target currently offers a loop marker.
Import `attr`, `inline`, `align`, `packed`, `cname`, `deprecated` and `native` from `lang:attributes`
or include that module in `autoImport`. Write `deprecated("message")` with a text. Library markers use
ordinary target imports. A directive never runs. Reject a request whose
observable effect the target cannot supply. JavaScript accepts `inline`
and `align` without output, emits deprecation documentation and rejects
`cname`. Native targets require the requested alignment. A directive
cannot supply a language annotation or weaken a check. [`attr(packed(n));`](../../compilers/shared/design/lld/core/storage/packed.ts) applies only to a value class. It lays out Plain fields in written order with field alignment capped at n bytes. Use `packed(1)` for no gaps between fields. Access a misaligned field by value. Taking a loan requires proof of alignment.

Use [`native`](../handbook/modules/platform-bindings.md) on the declaration whose
contract you supply. The compiler checks that contract when it reads the
signature. Give each overload its own directive. A final map names the
parameters whose treatment the signature alone does not determine.

```ts
import { attr, native } from "lang:attributes";

attr(native({ thread: "any", requires: "nothing", fails: false,
    reenters: false }), { bytes: native({ escapes: "no" }) });
export declare function count(bytes: uint8[]): uint32;
```

A native declaration can supply a checked function for mandatory evaluation
with `comptimeBody: countHere`. A device method can supply its implementation
with `deviceBody: onDevice`. Write the function identifier in either case.
See [paired bodies](BOUNDARIES.md#paired-bodies).

## Syntax boundary

The language has the forms of this section and no others. Standard TypeScript
token boundaries, grouping, precedence, associativity, generic angle brackets,
comments and line-terminator restrictions apply. No TSX, new tokens or
source prepass. Semicolons are optional at valid automatic termination
boundaries, subject to the return rule below. A token that cannot continue
an expression does not turn adjacent expressions into a new operator.

### Every form

These files show the syntax. They are not programs: names can be missing, and
a form can have rules of its own, which the table below and the parts have.
`test/syntax/inventory.test.ts` compares this section with the reader. It
accepts every line here, and every kind of node that it can make is here. A
line marked `not built` has a form that the compiler does not accept yet.

```ts
// Modules
import { print, open as openFile, type Handle } from "./files.ts";
import type { Shape } from "shapes";
import * as paths from "node:path";
import type * as kinds from "./kinds.ts";
export { print, type Handle, openFile as open };
export { area } from "./area.ts";
export type { Shape } from "shapes";
export * from "./area.ts";
export type * from "./shapes.ts";
export const limit: uint32 = 1_000;
const { low, high: top } = bounds;
type Table<T> = Map<string, T[]>;
type Mobile = Shape & Send;
type Pairs<K, V = K, N extends comptime<uint32> = 4> = Map<K, V[N]>;
type Element<X> = X extends Box<infer T> ? T : X;
type Metre = Unit<"m">;
interface Source<out T> { next(): T; }
interface Zero { zero(this: void): this; }
interface Readable<T> { [operators.index](i: uint32): borrow<T, this>; }
type Only<F extends typefn<[X: Shape]>, X extends Shape> = F<X>;
type Ranks<F extends typefn<[Shape & Clone, _]>> = F<Row, int32>;
type Scales<F extends typefn<[int32 | float64]>> = F<int32>;
export type Row = { name: string, sizes: int32[2][], next: Row | null };
export declare function open(path: string): Handle;
declare class Handle { private constructor(); static make(): Handle; readonly id: int32; close(this: owned<Handle>): void; }
```

```ts
// Functions, classes and interfaces
export function first<T extends Shape & Named, N extends comptime<uint32>>(items: Slice<T>, { a, b: [c] }: Pair): borrow<T, items> { return items[0]; }
function sum<T extends int32 | float64>(values: Slice<T>): T { return values[0]; }
function shorter(n: int32) { return n; }
function longest(first: string, ...others: Slice<string>): uint32 { return first.byteCount() + total(...others); }
async function load(): Task<void> { }
function* numbers(): Sequence<int32> { yield 1; yield* more(); }
async function* lines(): AsyncSequence<string> { }

@reference
export class Box<T> implements Shape, Table<T> {
    item: T;
    private readonly count: uint32;
    constructor(item: owned<T>) { this.item = move(item); }
    private constructor(item: owned<T>, count: uint32) { this.item = move(item); this.count = count; }
    private static make(): int32 { return 1; }
    static readonly limit: uint32 = 16;
    public async wait(this: owned<Box<T>>): Task<void> { }
    *items(): Sequence<int32> { }
    static [operators.add](left: Box<int32>, right: Box<int32>): Box<int32> { return left; }
    @drop end(this: mut<Box<T>>): void { }
}

interface Shape<T> { area(this: mut<this>, scale: float64): T; }
interface Sized<T = float64> { size(): T; }
```

```ts
// Types
type Table = Map<string, files.Handle[]>;
type Matrix = float64[4][4];
type Entry = { name: string; inner: { size: int32 } };
type Maybe = | (never) | null;
type Change = (value: mut<int32>, other: borrow<string, value>) => void;
type Joined = origins<View, { left: a; right: { inner: b } }>;
type Fixed = Buffer<16, -1, true>;
type Flag = boolean;
```

```ts
// Statements
async function statements(x: Cat | Row | null): Task<void> {
    let later: int32;
    let n = 0;
    const [head, , ...tail] = list;
    const { name, size: { width = 1 }, ...others } = row;
    { n = 1; }
    if (n < 1) n = 2; else if (n > 2) { } else return;
    while (true) { if (ready) break; continue; }
    do { n = 2; } while (n < 1);
    rows: for (;;) { while (ready) { if (n < 1) break rows; continue rows; } }
    for (let i: uint32 = 0; i < 3; i += 1) { }
    for (;;) { }
    for (const { key, value } of map) print(key);
    for await (const line of lines()) { }
    try { let guard = lock.lock(); } catch (error) { throw move(error); } finally { }
    try { } catch { }
    switch (x) {
        case is<Cat>:
        case has<{ name: string }>: { }
        case null: return;
        default: return;
    }
    switch (n) { case 1: case -2: return; case limit: return; default: return; }
    n++; ++n; n--; --n; n **= 2; n >>>= 1;
    a.b[f()] ??= c; ready &&= f(); ready ||= f();
    n += 1; n -= 1; n *= 2; n /= 2; n %= 2; n &= 1; n |= 1; n ^= 1; n <<= 1; n >>= 1;
    [a, b.c] = [b.c, a];
    ({ name, size: b.c } = row);
}
```

```ts
// Expressions
const values = f(1, 0xff, 0b1, 0o7, 1.5, 1e3, "text", 'text', true, false, null, this);
const operators = (a + b - c) * d / e % f | g & ~h ^ -i << +j >> k;
const powers = (-a) ** b ** c >>> d;
const tests = !(a < b) && c <= d || e > f && g >= h || i === j && k !== l;
const choices = a ? b : c ?? d;
const places = a.b[c].d<int32, -1, true, false, _>(e)[f];
const objects = [new Box<int32>(1), new uint8[4](), new files.Handle(), []];
const records = { name, size: 1, inner: { name } };
const texts = `${name} has ${size}`;
const pattern = /a+[b-z]/ims;
const a = /b/g;
const whole = longest(name, ...names);
const joined = [first, ...names, ...move(others)];
const older = { ...person, age: 56 };
const arrows = [() => 1, x => x, (x: int32, y): int32 => { return x; }, async () => await f(), move(() => a)];
```

The reader recognizes `/b/g` as slash syntax. The configured slash provider
decides which flags it accepts.

### Forms that are not here

A form of TypeScript that is not above is refused where it stands. These are
the ones that a reader may look for. The message says what to write instead.

```ts refused
import a from "./a.ts";
export default a;
export * as a from "./a.ts";
import "./a.ts";
enum Color { Red }
namespace N { }
class A extends B { }
abstract class A { }
class A { size: int32 = 1; }
class A { static size: int32; }
class A { static size: int32 = 1; }
class A { static readonly size: int32; }
declare class A { static readonly size: int32 = 1; }
class A { get size(): int32 { return 1; } }
class A { size?: int32; }
class A { #size: int32; }
class A { protected size: int32; }
class A { constructor(private size: int32) { } }
class A { override f(): void { } }
@a() class A { }
interface A extends B { }
interface A { size: int32; }
function f(x?: int32): void { }
function f(x: int32 = 1): void { }
function f(...x: int32[], y: int32): void { }
function f(x): void { }
function f(x: A): x is B { }
type A = [int32, string];
type A = "a" | "b";
type A = keyof B;
type A = infer T;
type A = B & ;
type A = typeof b;
type A = readonly int32[];
type A = { };
type A = { f(): void };
type A = { readonly size: int32 };
type A = { [name: string]: int32 };
function f<T = int32>(): void { }
function f<F extends typefn<[T?: Shape]>>(): void { }
let a = 1;
function f(): void { var a = 1; }
function f(): void { let a = 1, b = 2; }
function f(): void { function g(): void { } }
function f(): void { for (const a in b) { } }
function f(): void { a: { break a; } }
function f(): void { for (let i = 0, j = 0; ; ) { } }
function f(): void { let a; }
function f(): void { ; }
const a = b == c;
const a = -b ** c;
const a = b++;
const a = b!;
const a = b as C;
const a = b satisfies C;
const a = b?.c;
const a = typeof b;
const a = b instanceof C;
const a = (b, c);
const a = f(...b, 1);
const a = f(...b, ...c);
const a = (...x: Slice<int32>): int32 => 0;
type F = (...x: Slice<int32>) => int32;
const a = [b, , c];
const a = { "b": c };
const a = { };
const a = b?.[c];
const a = b?.();
const a = <T>(x: T) => x;
const a = new A;
const a = 1n;
const a = void b;
const a = (b = c);
const a = tag`b`;
const a = import("./a.ts");
```

### Rules of the forms

| Position | Forms and restrictions |
| --- | --- |
| Files | The module forms above. Named exports only, and `export *` for [all names of a module](../handbook/modules/reexports.md). An exported value is a `const`. Declarations without a body, which are `declare function` and `declare class` ([external declarations](BOUNDARIES.md)), require a resolved contract, never an ambient assumption. |
| Names and literals | TypeScript identifiers with the letters of Unicode 15.1 (compare decoded names exactly, no case folding or Unicode normalization); boolean, string, numeric and absence literals, templates, and [regular expressions](../handbook/basics/regular-expressions.md) with the flags `i`, `m` and `s`. |
| Class | Named, possibly generic, explicit `implements`, declared fields, constructors, methods, static functions including the operator slots, and [constants of the class](../handbook/compile-time/constants.md) `static readonly`. Public by default; `private` is class-local. `readonly` fields are initialized once during construction and confer read-only access thereafter. A field has no value of its own: the constructor gives it. |
| Interface | Instance methods, [static requirements](GENERICS.md#static-requirements) with `this: void`, [determined outputs](GENERICS.md#determined-outputs) and canonical [operator slots](GENERICS.md#interfaces-of-slots). Only a representable [interface type](GENERICS.md#interface-values) permits dynamic dispatch. |
| Type | Named types, applications, aliases, [default types](GENERICS.md#default-types) of the last type parameters, closed unions, parenthesized types, function types, arrays `T[N]`, lists `T[]`, [record types](../handbook/types/patterns.md) `{ name: string }`, `Slice<T>` where a loan is, static arguments, ownership and origin positions. [Named scalar types](VALUES.md#named-scalar-types) use one `& where<…>` in an alias. [Conditions](GENERICS.md#conditions) admit `&` and `\|`. [Conditional aliases](GENERICS.md#conditional-aliases) can capture a position with `infer`. |
| Function | Named functions, class methods, typed arrows, function types, generic parameters, explicit receiver of a method where applicable; fixed positional arity, except that the last input can [take the remaining arguments](../handbook/functions/rest.md) as an array. An input of a function with a body can be a pattern. All parameters annotated except in contextually typed arrows. An arrow in the place of a function type may leave out the last parameters ([arrow inputs](../handbook/functions/arrows.md)). A result is written, or it is the union of the types that the reachable `return` expressions have. It has to be written for exported functions, public methods, requirements of interfaces, functions without a body, functions with several declarations, generators, `main`, and if it is a loan or holds one. |
| Expression | Literals, names, `this`, grouping, member/index selection, `new`, `new T[N]()`, array literals `[a, b]` and records `{ name, size: 1 }`, both also with [parts of another value](../handbook/collections/spread.md) after `...`, calls with optional type/static arguments, arrows, unary and binary operations below, conditional, `??`, `await` and `yield` at their defined boundaries. |
| Statement | Block, `let` and `const` with one name or with a pattern of names, fields and positions ([destructuring](../handbook/functions/destructuring.md)), assignment, also to several places by a pattern, compound assignment, `++` and `--`, expression, `if`/`else`, `while`, `do`, classic `for`, `for (const item of source)`, whose item can be a pattern, `for await`, `switch` over the members of a union with `is<T>`, `has<{…}>` and `null`, or over numbers and texts ([the pattern rules](../handbook/types/patterns.md)), `break` and `continue`, also with the label of a loop, `return`, `throw`, `try`/`catch`/`finally`. `async` and `*` before a function or a method, and `async` before an arrow, use the suspension contract. |
| Operators | Arithmetic `+ - * / % **`, unary `+ - ! ~`, bitwise `& \| ^ << >> >>>`, comparisons `=== !== < <= > >=`, short-circuit `&& \|\|`, conditional and coalescing. No coercive equality, truthiness, forced non-null, unchecked `as` conversions or custom precedence. |

Use a constructor with an explicit body for field initialization. A class with
no fields and no constructor has an empty constructor. A class can have
[several constructors](OVERLOADS.md#several-constructors) with different inputs,
and `new` chooses one, and
[several methods with one name](OVERLOADS.md#several-methods-with-one-name).
`new Point(...)` is
the one construction spelling for both value and identity-bearing classes.
In `new T[expression]()` each fixed extent is a value expression. An array
type and the arguments between `<` and `>` keep the type grammar. Use a
literal, name, qualified name or static call there, for example `T[page.width]` or `T[sum<A, B>]`.
A [static value argument or fixed extent](GENERICS.md#static-values-and-shapes)
requires evaluation even without `comptime`.

A class can give a size a name with `static readonly size: uint32 = N * 2;`.
Where the class application is known, `Ring.size` uses its static arguments,
including in an `implements` clause, a field or an instance method signature.
A static function has no current application. An outside caller supplies the
arguments on the class, as in `new Ring<4>()`. Its method signatures then
contain the resulting size. The name `Ring.size` alone supplies no arguments.

A literal in brackets makes a fixed array, or a list where the place asks for
one. It has no holes. With `...` it is always a list. `T[]` has the operations of
[Resources](RESOURCES.md#values-with-many-elements) and no others.
`{ name: value }` makes a record: a value with exactly these fields, whose type
is `{ name: string }`. The order of the fields is not a part of the type
([the pattern rules](../handbook/types/patterns.md)).

This is **not** a promise of every TypeScript form. Reject other forms at
their narrowest source position; do not forward them to a target as untyped
code. Richer libraries and syntax can be considered only with their own
semantics and study. No grammar-compliance service in the compiler.

### Generic syntax and findings

The [generic rules](GENERICS.md) give the checks behind each form.
`condition`, [`where`](GENERICS.md#where-checks) and
[`base`](GENERICS.md#bounds-on-a-base) come from `lang:comptime`.
As with every language name, an import alias keeps its meaning. An unrelated
declaration spelled `where` has no special meaning. `out` modifies an interface
parameter. `infer` binds within the pattern and successful result of a
conditional alias. Labels in `typefn` are lexical names. The first
parameter `this: void` on an interface requirement is a receiver marker.

| Accepted | Refused | Finding |
| --- | --- | --- |
| `type Head<X> = X extends Box<infer T> ? T : never` | `type Head<X> = infer T` | SYN03 at `infer` outside a pattern |
| `type Use<F extends typefn<[T: Shape]>, X extends Shape> = F<X>` | `typefn<[T?: Shape]>` | SYN03, optional entry |
| `class App<F extends typefn<1> = Box> {}` | `function f<F extends typefn<1> = Box>(): void {}` | SYN03, routine default |
| `interface Zero { zero(this: void): this; }` | `interface Zero { static zero(): this; }` | SYN03, class modifier |
| `has<Clone>(x)` for an unconstrained T | `has<Box<int32>>(x)` | SHAPE02, use `is` for identity |
| `Result<_, E>` where a unary constructor is expected | `let x: Result<_, E>` | KIND01, incomplete value type |

Use a local wrapper for an external class, a visitor for case-specific
result types and a generic interface method for operations at several
types. A retrospective implementation, refinement by a constructor
equation and a universally quantified value type are outside these rules.

### Quoted arrows

A function or method with a body may take an input of type `ast<F>`. A
single named `const` may also have that annotation at module or block
scope, including an exported module constant. Here `F` is a function type.

```ts
const twice: ast<(x: int32) => int32> = x => x ** 2;
```

The constant names the checked expression of the arrow. It has no storage
or run-time initializer. An arrow without the annotation keeps its usual
function type. The [quotation rules](GENERICS.md#quoted-arrows) govern
checking, forwarding and inspection during compilation.

### Thread capabilities on a class

Import `Send` and `Sync` from `lang:capabilities` and `Unsafe` from `lang:unsafe`.
`Send` covers moving ownership to another thread, including release there.
`Sync` covers simultaneous shared access. Ask for either or both independently.

A function value is normally repeatable. `once<() => T>` from
`lang:ownership` is a function that its owner may call at most once.
A literal supplied to an owned `once` input captures by value at creation.
Its body may consume the captures. A repeatable function can supply a
`once` input. The reverse would let a caller invoke a consumed function.
See [closures](OWNERSHIP.md#closures).

An interface or function value can carry either guarantee through erasure.
Write `const s: Shape & Send = new Square();` or
`const jobs: ((() => void) & Send)[] = [];`. Write both requirements
in either order when both are needed. The supplier has to prove each one
before the concrete type or the function environment becomes hidden.
`() => void & Send` would qualify the result. Parenthesize the function
to qualify the function itself. An unqualified interface or function does
not promise either capability. A bound on a generic parameter keeps its
existing meaning.

Import `ThreadBound` from `lang:capabilities`. A class that implements it
may move on the same thread but cannot be sent or shared across threads,
even if its representation consists only of numbers. It cannot also
claim either permission, checked or trusted. See the
[transfer rules](RESOURCES.md#transfer-sharing-and-suspension).

```ts
import { Send, Sync } from "lang:capabilities";
import { Unsafe } from "lang:unsafe";
import { owned, move } from "lang:ownership";
import { int32 } from "lang:numbers";

class Job implements Send, Sync {
    count: int32;
    constructor() { this.count = 7; }
}
class Packet<T extends Send> implements Send {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
}
```

A plain claim asks the compiler to check the class at its declaration, including
its methods, even when nobody uses it. Every legal application must qualify.
An omitted claim leaves the usual inference in place. For example, without
the bound and claim a packet can hold a local value and qualifies for transfer
only when its contents and operations allow it.

A `declare class` has no body the compiler can check. Its author must
use `Unsafe<Send>` or `Unsafe<Sync>` for each guarantee the
platform supplies. Without a guarantee, keep the object on its own thread.

`class State implements Unsafe<Send> { /* ... */ }` makes the author
responsible for the entire class, including aliases, hidden state and cleanup.
Use `Unsafe<Sync>` for the corresponding promise about shared access.
The compiler trusts that unconditional promise for every legal application, even with fields
it would otherwise reject for this capability. An incorrect promise can make
the program unsafe. The promise changes no other class or capability.
It extends no loan and supplies no worker transport. A target unable to
perform a requested transfer reports the use.

A trusted claim can depend on the class's type parameters.

```ts
class Wrapper<K, V> implements
    Unsafe<Send, Send<K>, Sync<V>>,
    Unsafe<Sync, Sync<K>, Sync<V>> {
    // The author is responsible for the representation and operations.
}
```

The first argument names the promised capability. Each following argument
requires `Send<T>` or `Sync<T>` for one ordinary type parameter of
this class. All the conditions of that claim must hold. They govern only
the capability. `Wrapper<Local, int32>` remains a legal type when `Local`
cannot be sent. Conditions are allowed only inside `Unsafe` in a class
claim. The compiler never infers a weaker condition from the fields.

### Scoped threads

Use `scope` from `common:threads` to lend data to a
thread that must finish before the call returns. The argument receives a
temporary capability to start work. Each `spawn` registers one job. The
caller can work on the other half while the job runs.

```ts
import { scope } from "common:threads";

function fill(data: mut<Slice<int32>>): void {
    if (data.len() > 0) { data[0] = 1; }
}
function both(data: mut<Slice<int32>>, n: uint32): void {
    let [left, right]: mut<Slice<int32>> = data.split(n);
    scope(s => {
        s.spawn(() => fill(left));
        fill(right);
    });
}
```

The same call with `fill(left)` on both paths is a conflicting loan.
Returning the scope token or capturing it in a worker is invalid. Every
started worker finishes before a failure leaves the scope. No handle can
be detached. Use an [owned job](../handbook/concurrency/threads.md) for independent work.

### Waiting for a predicate

Each `new Condvar()` creates a distinct wait set. The first wait binds it
to the mutex of the supplied guard. Hold the guard
when testing the predicate. A wait returns with that guard locked again,
possibly before the predicate is true. Use a loop.

```ts
import { Mutex, Condvar } from "common:mutex";

type State = { ready: boolean };
function receive(state: Mutex<State>, changed: Condvar): void {
    let g = state.lock();
    while (!g.value.ready) { changed.wait(g); }
}
function publish(state: Mutex<State>, changed: Condvar): void {
    let g = state.lock();
    g.value.ready = true;
    changed.notifyAll();
}
```

Create `const changed = new Condvar();` once for both participants.
`notifyOne()` wakes one current waiter. `notifyAll()` wakes all current waiters.
Neither stores a notification for a later wait. A guard from another mutex
fails before unlock. No loan into the protected value may span a wait.

### Atomic access

Import `Atomic` and its order tags from `common:atomic`. For instance,
`hits.fetchAdd(1, Relaxed)` returns the old integer. A compare and
exchange such as `state.compareExchange(0, 1, AcqRel, Acquire)` requires
a [valid pair](../handbook/concurrency/atomic.md).
Each argument has one fixed order type. Omission selects sequential
consistency for success and its read component for failure.

### Return boundaries

A return value must start on the same line as `return`. A line terminator
(LF, CR, CRLF, U+2028 or U+2029) in intervening whitespace or comments
followed by an expression starter is an error (`SYN12`) at that token.
The decision uses tokens alone, even in a `void` function.

Expression starters are names, string and numeric literals, templates, regular expressions, `true`, `false`,
`null`, `this`, `new`, `await`, `(`, `[`, `{`, `!`, `~`, `+` and `-`. The word `using` is an ordinary identifier.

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

A `char` is one Unicode scalar, held in 32 bits. Write `char("a")` or
`char("😀")` with a literal of exactly one scalar. Or pass a `uint32`
to `char(code)`. Reject a known surrogate or value above 0x10FFFF and
raise a conversion range error for a dynamic one. A character in a text
template or added to text contributes its scalar as text. A string literal on its
own always has type `string`. There is no conversion from a variable or
from a number. Compare two characters by scalar value or use character
cases in a `switch`. Read `c.code` for the `uint32` number. Read `c.code8`
or `c.code16` only if a single UTF-8 or UTF-16 unit can hold it. See
[characters and code units](../handbook/basics/characters.md). These three
properties require a `char`. For a single literal write `char("A").code`.
For text, `text.code(text.start())` gives the first character code or `null` for empty text.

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
  index. For an assignment resolve the destination up to the first user-defined
  projection and check built-in indexes in that prefix before the right side. For a compound update read the old value once, by
  the input mode of the selected operator, evaluate the right side, apply
  the operator and store only on success. From the read until the store the
  destination is held: it and everything in it can be read, but not changed,
  moved or lent for change. So `n += n` is legal and `n += change(n)` is an
  error (`ACCESS03`).
- For a user-defined place, evaluate the receiver and each key once and hold
  the receiver. A compound update reads through `deref` or `index`. Evaluate
  the right side and compute the new value before calling `derefMut` or
  `indexMut` to store it. Skip those calls when the update does not store,
  including when the right side fails. In a simple assignment, evaluate all
  keys in order before the right side. Resolve the path from the first
  user-defined projection onward only at the store. In `hs[i].value = f()`
  the list checks `i` before calling `f`. In `h.value[i] = f()` call `f`,
  then `derefMut` once, then check the list index. This store never calls
  `deref`. In `r[i] = f(r[j])`, a check in `indexMut` runs after `f`.
  An inferred binding of an implicitly copyable value from `r[i]` or
  `r.value` copies it as it would a field. A call returning a loan still
  lends the value.
- The same holds for the inputs of a call that are lent for change, the
  receiver included. The place is resolved in the order of the inputs, with
  its indexes and their checks, and is held while the later inputs are
  evaluated. When all inputs are there, the places are lent for change in
  their order, and the call begins. If a later input fails, nothing is lent.
  So `items.remove(items.len() - 1)` is legal and `items.push(items.pop() ?? 0)`
  is an error (`ACCESS03`). A loan of a held place that the call gets as well
  conflicts with the call, as in `set(x, x)` with a second input that is
  lent, not [copied](OWNERSHIP.md#inputs-that-are-copied), and
  in `swap(a[i], a[j])` (`ACCESS03`). An input that is lent for change and is
  no place, such as the result of a call, is a loan from the moment it is
  evaluated.
- A plain assignment evaluates the RHS before
  replacing initialized storage. Self-read for `n = n + 1` is legal; a held
  conflicting result loan at the write is not. A computed destination
  retains the necessary base storage until installation. Do not allow its
  owner to be moved or its location invalidated by evaluating an index or RHS.
- `n++` and `++n` are statements and mean `n += 1`, and `n--` and `--n` mean
  `n -= 1`. They give no value.
- `place ??= value` means `if (place === null) place = value;`, and for a
  `boolean` `&&=` means `if (place) place = value;` and `||=` means
  `if (!place) place = value;`. The place, with its receiver, its calls and its
  indexes, is evaluated once. The value is evaluated only if it is stored, under
  the rules of a plain assignment. ([Assignment](../handbook/functions/assignment.md))
- Assignment is a statement effect, not a new chained source of owners.
  Conditions require `boolean`. `&&`, `||`, `??` and `?:` evaluate only the
  selected continuation. Type check all arms, including statically unchosen
  ordinary branches. Join only by the common type, a declared closed union,
  or addition of absence. An abrupt arm of type `never` adds no result.
- `const` needs initialization. `let` can start uninitialized with a type.
  Every read requires initialization on **all** incoming paths. An owned
  value not moved remains subject to cleanup. `var` is illegal. No implicit
  mutable variable for a borrowed argument.
- `for (const item of source)` evaluates the source once. Lend an array,
  list, slice or text for reading. A text yields scalar characters. A
  user container, including a map or set, supplies [borrowed iteration](../handbook/collections/cursors.md).
  Select one public synchronous `[operators.iterate]` and `[operators.next]`
  pair. Keep the backing, make the cursor once, and advance it once per
  round until null. Its exclusive call ends before the body. Loans in
  the item refer to incoming source loans named by the loan field, never
  the cursor itself. End the item, then the cursor, then any backing.
  A map entry carries loans of key and value. Pass a `Slice<T>` to process
  arrays, lists and slices together. No common interface is synthesized
  for these and a user class. Use an overload or an explicit wrapper.
  A `Sequence<T>` gives owned items and closes on early departure.
  `yield*` forwards items of the same type. A suspension requires the
  proof of [waiting loops](../handbook/concurrency/async-sequences.md). Other sources
  give LOOP03.
- Import [Unknown](../handbook/modules/unknown.md)
  at an opaque native boundary and use an explicit projection.
- `for await (const item of source)` stands only in a function with `async`, else SUSPEND02.
  The source is an owned `AsyncSequence<T>`, which `for` without `await` does not take (LOOP03).
  Each round asks for one item, and each request is a suspension. In all else it is the loop over a
  `Sequence`. `yield*` in an async generator takes a `Sequence` or an `AsyncSequence`.
- Classic loops have initializer, boolean test (omitted means true), body,
  and step. `do` runs its body once before the first test. Continue goes to step, and in a
  `do` to the test. Break leaves the loop. Both mean the innermost loop, or the one with
  the label that they name. Block locals are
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
A library can expose device operations through the ordinary typed boundary.
[Functions on a device](GPU.md) defines the additional checks for a kernel.
A library cannot change them.

Continue with [Values](VALUES.md), [Generics](GENERICS.md),
[Ownership](OWNERSHIP.md), [Resources](RESOURCES.md) and
[Boundaries](BOUNDARIES.md).

## A task as a statement

A stand-alone call such as `saveReport();` that gives an owned task runs it in the background on every target. A plain read leaves the task with its owner. `move(task);` alone releases the moved value. Use `await` to receive the outcome or handle an error. Assigning a task keeps it with that owner until transfer, await or release.
