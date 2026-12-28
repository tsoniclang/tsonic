# Source language

Tsonic is a strict language with TypeScript spelling. A reader should be
able to open a file as TypeScript and recognize its syntax. The meaning comes
from Tsonic. No stock TypeScript checker, JavaScript runtime model or code
rewriter stands between the author and these rules.

## Target support

Every target enforces the [condition](lld/14-descriptions.md#4-facts) on a selected interface method,
including calls through a bounded type parameter. A direct call to an implementation
with no condition needs no acknowledgement. Each nested call has its own obligations.

[Unfilled storage and raw addresses](lld/target-access/30-memory.md) require
a provider for the selected target. A missing provider is an import error.
See [target coverage](../../docs/handbook/reference/targets.md#which-features-can-i-use).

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
   and `./b` name the same module, the source `b.ts`
   ([part 13](lld/13-modules.md), rule N1). Resolve package names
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
   constructor of its own. No declaration merging, monkey patching, global
   augmentations or implicit conversion between a type and a runtime object.
6. Compile and diagnose every body in every input module of the selected
   project closure, not just code the first backend will emit. Check generic
   templates against their declared requirements even with zero calls.
   Validate concrete obligations on instantiation. Emission reachability is
   not a language validity rule. Missing modules and invalid ordinary code
   cannot be hidden by an unused import.

## Names of the language

Each named language feature has one declaration in a `lang:` module.
Use ordinary imports, including aliases and re-exports. The
[automatic imports](lld/16-our-libraries.md#3-ambient-modules) of the
current package supply names after lexical scopes and declarations and
imports of the file. A local type called `uint32` does not gain arithmetic.
A local function called `unsafe` does not grant permission. A noncanonical
decorator is not executed.

For one [indexed access](lld/target-access/28-access.md), the author may acknowledge the bounds precondition with `unsafe(() => items[i])` or `unsafe(() => items[i] = value)`. Test builds keep the check.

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
| `lang:ownership` | `mut`, `owned`, `borrow`, `origins`, `move`, `copy`, `replace`, `once` |
| `lang:basics` | `char`, `is`, `Task`, `Error` |
| `lang:collections` | `Slice`, `Map`, `Set` |
| `lang:sharing` | `Shared`, `Weak` |
| `lang:capabilities` | `Movable`, `Copyable`, `ImplicitlyCopyable`, `Sendable`, `Shareable`, `ThreadBound`, `Plain` |
| `lang:classes` | `reference`, `drop`, `finish` |
| `lang:sequences` | `Sequence`, `AsyncSequence`, `Index`, `Indexed` |
| `lang:text` | `RegExp`, `Match`, `Position` |
| `lang:arithmetic` | `checked`, `operators` with the members `add`, `subtract`, `multiply`, `divide`, `remainder` |
| `lang:threads` | `Mutex`, `Atomic`, `Guard` (only for a checked [guard input](lld/14-descriptions.md#bounded-native-inputs)) |
| `lang:unsafe` | `unsafe`, `Unsafe` |
| [`lang:attributes`](lld/target-access/27-attributes.md) | `attr`, `inline`, `align`, `packed`, `cname`, `deprecated`, `native` |
| `lang:comptime` | `comptime`, `typefn`, `has`, `code` |
| [`lang:ast`](lld/22-ast.md) | `ast`, `TypeReference`, `TypeAst`, `BasicType`, `ListType`, `ArrayType`, `MapType`, `UnionType`, `RecordType`, `ClassType`, `FieldAst`, `ConstructorAst`, `InputAst`, `FunctionAst`, `ExpressionAst`, `InputRead`, `FieldRead`, `WrittenValue`, `OperationAst` |
| `lang:interop` | `Unknown` |

`lang:defaults` re-exports the first five modules except `bfloat16`.
These names are in scope when the package leaves out `autoImport`.
Import other names where needed. `lang:all` re-exports every module listed above.
Both use ordinary exports and introduce no identities. Numeric names
also supply the conversion functions. Write `@reference`, `@drop` and
`@finish` with the imported decorators. The names in `lang:ast` describe
code during compilation. Examples of individual features assume their
named imports unless the example shows how names are resolved.

```ts
import { uint32 as Word, bfloat16 } from "lang:numbers";
import { checked } from "lang:arithmetic";
export function next(n: Word): Word { return checked(n + 1); }
```

`Task<T>` represents an asynchronous result. Write an `async` function
and use `await` to read the result. A task has no public constructor or
static methods.

`boolean`, `string`, `void`, `never` and `null` are syntax.
Use `null` for absence, both as a type and as a value. As a value,
`string` has only members, such as
`string.fromCode`.

`_` is syntax **only** in a type pattern at the selected intrinsic; it is
not a universal local discard convention. Compiler-defined convention names
are lowercase with no separators. Ordinary class, trait and library type
names use PascalCase. Preserve user names and actual native import names;
do not normalize them to detect compiler meanings. The operations of a type
require its definition and contract, not spelling recognition. The
type of a held lock has no name (`BIND02`): a guard is a local that `using`
introduces.

The types `T[N]` and `T[]`, their literal and `new T[N]()` are syntax and lead to
their role directly. They do not depend on what a name in the file means.

Use only `@reference`, `@drop` and `@finish` in modern TypeScript decorator positions, one bare canonical value per
annotation. Aliasing the binding does not create a second decorator. No
order-dependent behavior, argument builders, arbitrary evaluation, class
replacement, runtime hooks, parameter decorators or emitted metadata. Reject
duplicates and incompatible placements. These annotations belong to the
**input language**, not to the TypeScript implementation of the compiler.

At module level, use [`attr`](lld/target-access/27-attributes.md) immediately
before the declaration it describes. Consecutive directives share that subject.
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
cannot supply a language annotation or weaken a check. [`attr(packed(n));`](lld/details/01-wide-and-packed.md#3-packed-storage) applies only to a value class. It lays out Plain fields in written order with field alignment capped at n bytes. Use `packed(1)` for no gaps between fields. Access a misaligned field by value. Taking a loan requires proof of alignment.

Use [`native`](lld/14-descriptions.md#authored-contracts) on the declaration whose
contract you supply. The compiler checks that contract when it reads the
signature. Give each overload its own directive. A final map names the
parameters whose treatment the signature alone does not determine.

```ts
import { attr, native } from "lang:attributes";

attr(native({ thread: "any", requires: "nothing", fails: false,
    reenters: false }), { bytes: native({ escapes: "no" }) });
export declare function count(bytes: uint8[]): uint32;
```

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
type Mobile = Shape & Sendable;
type Pairs<K, V = K, N extends comptime<uint32> = 4> = Map<K, V[N]>;
type Ranks<F extends typefn<[Shape & Copyable, _]>> = F<Row, int32>;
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
function longest(first: string, ...others: Slice<string>): uint32 { return first.byteCount + total(...others); }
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
function statements(x: Cat | Row | null): void {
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
    try { using guard = lock.lock(); } catch (error) { throw move(error); } finally { }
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
const whole = longest(name, ...names);
const joined = [first, ...names, ...move(others)];
const older = { ...person, age: 56 };
const arrows = [() => 1, x => x, (x: int32, y): int32 => { return x; }, async () => await f(), move(() => a)];
```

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
type A = B extends C ? D : E;
type A = B & ;
type A = typeof b;
type A = readonly int32[];
type A = { };
type A = { f(): void };
type A = { readonly size: int32 };
type A = { [name: string]: int32 };
function f<T = int32>(): void { }
function f<F extends typefn<[T: Shape]>>(): void { }
let a = 1;
f();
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
const a = /b/g;
const a = 1n;
const a = void b;
const a = (b = c);
const a = tag`b`;
const a = import("./a.ts");
```

### Rules of the forms

| Position | Forms and restrictions |
| --- | --- |
| Files | The module forms above. Named exports only, and `export *` for [all names of a module](lld/13-modules.md#passing-on-all-names). An exported value is a `const`. Declarations without a body, which are `declare function` and `declare class` ([part 14](lld/14-descriptions.md), section 7), require a resolved contract, never an ambient assumption. |
| Names and literals | TypeScript identifiers with the letters of Unicode 15.1 (compare decoded names exactly, no case folding or Unicode normalization); boolean, string, numeric and absence literals, templates, and [regular expressions](lld/19-regular-expressions.md) with the flags `i`, `m` and `s`. |
| Class | Named, possibly generic, explicit `implements`, declared fields, constructors, methods, static functions including the operator slots, and [constants of the class](lld/13-modules.md#constants-of-a-class) `static readonly`. Public by default; `private` is class-local. `readonly` fields are initialized once during construction and confer read-only access thereafter. A field has no value of its own: the constructor gives it. |
| Interface | Named instance method requirements with receiver, parameter and result contracts. Use a bound for static requirements or the [interface type](GENERICS.md#interface-values) for runtime dispatch. No structural conformance. |
| Type | Named types, applications, aliases, [default types](GENERICS.md#default-types) of the last type parameters, closed unions, parenthesized types, function types, arrays `T[N]`, lists `T[]`, [record types](lld/20-records-and-patterns.md) `{ name: string }`, `Slice<T>` where a loan is, `Map<K, V>` and `Set<K>` whose keys are texts, whole numbers or `boolean` (MAP01), static arguments, ownership and origin positions. `&` only between the requirements of a type parameter, and `\|` in a requirement only between [numeric types](GENERICS.md#bounds-of-numeric-types). |
| Function | Named functions, class methods, typed arrows, function types, generic parameters, explicit receiver of a method where applicable; fixed positional arity, except that the last input can [take the remaining arguments](lld/17-arrays.md#10-an-input-for-the-remaining-arguments) as an array. An input of a function with a body can be a pattern. All parameters annotated except in contextually typed arrows. An arrow in the place of a function type may leave out the last parameters ([part 5](lld/05-generics.md#arrows-that-leave-out-inputs)). A result is written, or it is the union of the types that the reachable `return` expressions have. It has to be written for exported functions, public methods, requirements of interfaces, functions without a body, functions with several declarations, generators, `main`, and if it is a loan or holds one. |
| Expression | Literals, names, `this`, grouping, member/index selection, `new`, `new T[N]()`, array literals `[a, b]` and records `{ name, size: 1 }`, both also with [parts of another value](lld/17-arrays.md#11-elements-of-another-list) after `...`, calls with optional type/static arguments, arrows, unary and binary operations below, conditional, `??`, `await` and `yield` at their defined boundaries. |
| Statement | Block, `let` and `const` with one name or with a pattern of names, fields and positions ([part 20](lld/20-records-and-patterns.md#7-destructuring)), scoped `using` guard, assignment, also to several places by a pattern, compound assignment, `++` and `--`, expression, `if`/`else`, `while`, `do`, classic `for`, `for (const item of source)`, whose item can be a pattern, `for await`, `switch` over the members of a union with `is<T>`, `has<{…}>` and `null`, or over numbers and texts ([part 20](lld/20-records-and-patterns.md)), `break` and `continue`, also with the label of a loop, `return`, `throw`, `try`/`catch`/`finally`. `async` and `*` before a function or a method, and `async` before an arrow, use the suspension contract. |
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
literal, a name or a qualified name there, for example `T[page.width]`.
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
([part 20](lld/20-records-and-patterns.md)).

This is **not** a promise of every TypeScript form. Reject other forms at
their narrowest source position; do not forward them to a target as untyped
code. Richer libraries and syntax can be considered only with their own
semantics and study. No grammar-compliance service in the compiler.

### Thread capabilities on a class

Import `Sendable` and `Shareable` from `lang:capabilities` and `Unsafe` from `lang:unsafe`.
`Sendable` covers moving ownership to another thread, including release there.
`Shareable` covers simultaneous shared access. Ask for either or both independently.

A function value is normally repeatable. `once<() => T>` from
`lang:ownership` is a function that its owner may call at most once.
A literal supplied to an owned `once` input captures by value at creation.
Its body may consume the captures. A repeatable function can supply a
`once` input. The reverse would let a caller invoke a consumed function.
See [closures](OWNERSHIP.md#closures).

An interface or function value can carry either guarantee through erasure.
Write `const s: Shape & Sendable = new Square();` or
`const jobs: ((() => void) & Sendable)[] = [];`. Write both requirements
in either order when both are needed. The supplier has to prove each one
before the concrete type or the function environment becomes hidden.
`() => void & Sendable` would qualify the result. Parenthesize the function
to qualify the function itself. An unqualified interface or function does
not promise either capability. A bound on a generic parameter keeps its
existing meaning.

Import `ThreadBound` from `lang:capabilities`. A class that implements it
may move on the same thread but cannot be sent or shared across threads,
even if its representation consists only of numbers. It cannot also
claim either permission, checked or trusted. See the
[transfer rules](lld/09-concurrency.md#qualified-values).

```ts
import { Sendable, Shareable } from "lang:capabilities";
import { Unsafe } from "lang:unsafe";
import { owned, move } from "lang:ownership";
import { int32 } from "lang:numbers";

class Job implements Sendable, Shareable {
    count: int32;
    constructor() { this.count = 7; }
}
class Packet<T extends Sendable> implements Sendable {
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
use `Unsafe<Sendable>` or `Unsafe<Shareable>` for each guarantee the
platform supplies. Without a guarantee, keep the object on its own thread.

`class State implements Unsafe<Sendable> { /* ... */ }` makes the author
responsible for the entire class, including aliases, hidden state and cleanup.
Use `Unsafe<Shareable>` for the corresponding promise about shared access.
The compiler trusts that unconditional promise for every legal application, even with fields
it would otherwise reject for this capability. An incorrect promise can make
the program unsafe. The promise changes no other class or capability.
It extends no loan and supplies no worker transport. A target unable to
perform a requested transfer reports the use. See [part 9](lld/09-concurrency.md#class-claims).

A trusted claim can depend on the class's type parameters.

```ts
class Wrapper<K, V> implements
    Unsafe<Sendable, Sendable<K>, Shareable<V>>,
    Unsafe<Shareable, Shareable<K>, Shareable<V>> {
    // The author is responsible for the representation and operations.
}
```

The first argument names the promised capability. Each following argument
requires `Sendable<T>` or `Shareable<T>` for one ordinary type parameter of
this class. All the conditions of that claim must hold. They govern only
the capability. `Wrapper<Local, int32>` remains a legal type when `Local`
cannot be sent. Conditions are allowed only inside `Unsafe` in a class
claim. The compiler never infers a weaker condition from the fields.

### Scoped threads

Use [`scope`](lld/09-concurrency.md#scoped-threads) to lend data to a
thread that must finish before the call returns. The argument receives a
temporary capability to start work. Each `spawn` registers one job. The
caller can work on the other half while the job runs.

```ts
import { scope } from "common:threads";

function fill(data: mut<Slice<int32>>): void {
    if (data.count > 0) { data[0] = 1; }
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
be detached. Use an [owned job](lld/16-our-libraries.md) for independent work.

### Waiting for a predicate

A [condition](lld/09-concurrency.md#predicate-waits) belongs to one mutex.
Each call to `condition(state)` creates a distinct wait set. Hold the guard
when testing the predicate. A wait returns with that guard locked again,
possibly before the predicate is true. Use a loop.

```ts
import { Mutex } from "lang:threads";
import { Condition, condition } from "common:threads";

type State = { ready: boolean };
function receive(state: Mutex<State>, changed: Condition<State>): void {
    using g = state.lock();
    while (!g.value.ready) { changed.wait(g); }
}
function publish(state: Mutex<State>, changed: Condition<State>): void {
    using g = state.lock();
    g.value.ready = true;
    changed.signalAll();
}
```

Create `const changed = condition(state);` once for both participants.
`signal()` wakes one current waiter. `signalAll()` wakes all current waiters.
Neither stores a notification for a later wait. A guard from another mutex
fails before unlock. No loan into the protected value may span a wait.

### Atomic access

An `Atomic<T>` holds a boolean, an integer through 64 bits or a raw `Pointer<U>`.
Use `Mutex<int128>` or `Mutex<uint128>` for 128-bit integers. Each
operation acts on one cell. Omitting order arguments gives sequential
consistency. For [explicit ordering](lld/09-concurrency.md#ordered-atomic-access)
use ordinary constants. These examples declare them locally to show
their values. An imported constant of the same value works identically.

```ts
import { Atomic } from "lang:threads";

const Relaxed: uint8 = 0;
const Acquire: uint8 = 1;
const Release: uint8 = 2;
const AcqRel: uint8 = 3;
const SeqCst: uint8 = 4;

function claim(hits: Atomic<uint32>): uint32 {
    return hits.fetchAdd(1, Relaxed);
}
function publish(ready: Atomic<boolean>): void {
    ready.store(true, Release);
}
function observe(ready: Atomic<boolean>): boolean {
    return ready.load(Acquire);
}
function change(state: Atomic<int32>): boolean {
    return state.compareExchange(0, 1, AcqRel, Acquire) === 0;
}
```

`exchange`, `compareExchange` and `fetchAdd` return the old
value. A failed comparison leaves the cell alone. Integer addition wraps at
the width of T. Publishing an address cannot keep an allocation alive.
Access through it still requires the [raw address obligations](lld/target-access/30-memory.md#3-raw-addresses).

### Return boundaries

A return value must start on the same line as `return`. A line terminator
(LF, CR, CRLF, U+2028 or U+2029) in intervening whitespace or comments
followed by an expression starter is an error (`SYN12`) at that token.
The decision uses tokens alone, even in a `void` function.

Expression starters are names, string and numeric literals, templates, regular expressions, `true`, `false`,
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

A `char` is one Unicode scalar, held in 32 bits. Write `char("a")` or
`char("😀")` with a literal of exactly one scalar. A string literal on its
own always has type `string`. There is no conversion from a variable or
from a number. Compare two characters by scalar value or use character
cases in a `switch`. Read `c.code` for the `uint32` number. Read `c.code8`
or `c.code16` only if a single UTF-8 or UTF-16 unit can hold it. See
[characters and code units](lld/18-text-and-maps.md#1-text). These three
properties require a `char`. For a single literal write `char("A").code`.
For text, read the character at a position with `text.start.code`.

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
  before the right side. For a compound update read the old value once, by
  the input mode of the selected operator, evaluate the right side, apply
  the operator and store only on success. From the read until the store the
  destination is held: it and everything in it can be read, but not changed,
  moved or lent for change. So `n += n` is legal and `n += change(n)` is an
  error (`ACCESS03`).
- The same holds for the inputs of a call that are lent for change, the
  receiver included. The place is resolved in the order of the inputs, with
  its indexes and their checks, and is held while the later inputs are
  evaluated. When all inputs are there, the places are lent for change in
  their order, and the call begins. If a later input fails, nothing is lent.
  So `items.remove(items.count - 1)` is legal and `items.add(items.pop() ?? 0)`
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
  the rules of a plain assignment. ([Part 2](lld/02-functions.md#8-more-operators-and-loops))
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
  loop is left, so a change inside is LOAN02. An `await` or a `yield` inside
  requires proof for each live loan, with SUSPEND03 on failure
  ([part 9](lld/09-concurrency.md#loops-that-wait)). Each item is a loan of the element or of the key of a set, a
  character of a text as a `char`, or an entry of a map: `item.key` and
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
  `null`, and `isAbsent()`. Apply the [numeric projection rule](lld/program/checked-program.md#results).
  `Unknown.from(x)` makes one from a text, a truth value, a number, `null` or a handle
  whose class is `Shareable`; anything else is UNKNOWN01. Nothing becomes `Unknown` by itself. It
  is never `Sendable` or `Shareable`, is not compared (BODY03) and is no constant (CONST03).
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

A stand-alone call such as `saveReport();` that gives an owned task runs it [in the background](lld/09-concurrency.md#background-tasks) on every target. A plain read leaves the task with its owner. `move(task);` alone releases the moved value. Use `await` to receive the outcome or handle an error. Assigning a task keeps it with that owner until transfer, await or release.
