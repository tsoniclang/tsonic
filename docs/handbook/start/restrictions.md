---
title: "Forms left out and what to write instead"
description: "Tsonic accepts a defined set of TypeScript forms. This chapter groups the other forms by the job they usually do."
spec: ["LANGUAGE.md", "VALUES.md", "GENERICS.md", "OWNERSHIP.md"]
---

## Start a program explicitly

A module supplies declarations. Importing a file never runs a sequence of statements. A call that starts work belongs in a function. A program names the file containing its [entry point](../modules/programs.md).

```ts {file="start.ts" refused="SYN06"}
function openShop(): void {}
openShop();
```

```errors
openShop();
^ SYN06 in Declaration found openShop This is not part of the language here. A module has only imports, functions, classes, interfaces, types and constants. Statements belong inside a function.
```

Call the function from `main` instead. A [module constant](../compile-time/constants.md) can calculate a fixed value when the compiler builds the program.

```ts {file="start.ts" prints=""}
function openShop(): void {}
export function main(): void { openShop(); }
```

Use [named imports and exports](../modules/imports.md) for the values each file needs. A namespace import gives a module a local name.

## Give data a known shape

A [record](../types/records.md) has a fixed set of fields. The program cannot add or delete them as it runs.

```ts {file="bag.ts" refused="SYN03"}
type Order = { [product: string]: int32 };
```

```errors
type Order = { [product: string]: int32 };
               ^ SYN03 expected BindingName found [ The next token does not match the required syntax. Only a written name can stand here. Use Map<K, V> for names that the program computes.
```

For a changing set of keys use a [map](../collections/maps.md).

```ts {file="bag.ts" call="quantity()" gives="3"}
export function quantity(): int32 {
    let order = new Map<string, int32>();
    order.set("Tea", 3);
    return order.get("Tea") ?? 0;
}
```

Write a [function type](../functions/arrows.md) for a field that contains a function.

## Share a behaviour

A [class](../types/classes.md) sets up its fields in its constructor. Store the object that supplies a behaviour in one of those fields. A [method](../types/methods.md) can call an operation on that field.

```ts {file="rate.ts" call="price()" gives="200"}
class Rate { cents(): int32 { return 100; } }

class Ticket {
    private rate: Rate;
    constructor() { this.rate = new Rate(); }
    price(people: int32): int32 { return this.rate.cents() * people; }
}

export function price(): int32 {
    return new Ticket().price(2);
}
```

For several implementations, declare an [interface](../types/interfaces.md) with the methods a caller needs.

## Express a choice of type

A type alias names a type. It does not change the value you give it. To use a value from a union, test it where you need it. A cast cannot supply a missing check.

```ts {file="items.ts" refused="SYN03"}
function title(item: string | int32): string {
    return item as string;
}
```

```errors
return item as string;
            ^ SYN03 expected Semicolon found as The next token does not match the required syntax. The type of a value is never claimed. Test it with is<T>(value) or === null, or convert a number as in int64(value).
```

Use [a type pattern](../types/patterns.md) to distinguish the alternatives. Each branch can use what the compiler has established.

```ts {file="items.ts" call='[title("Tea"), title(25)]' gives='["Tea", "Item 25"]'}
export function title(item: string | int32): string {
    if (is<string>(item)) { return item; }
    return `Item ${item}`;
}
```

Use [generic functions](../generics/functions.md) with explicit parameter types. A function's type parameters have no default. [Default type arguments](../generics/inference.md) belong to type declarations. For [type constructors](../generics/type-constructors.md), write the argument kinds and give any requirements in the supported bounds.

## Keep statements separate

Write one declaration per local name. A type is required when the initializer comes later. An assignment or increment changes a variable and yields no value. A comma cannot join two expressions to produce the second result. Separate the steps so it is clear which value each calculation reads.

```ts {file="serial.ts" refused="SYN03"}
export function ticket(): int32 {
    let number = 10;
    const old = number++;
    return old;
}
```

```errors
const old = number++;
                  ^ SYN03 expected Semicolon found ++ The next token does not match the required syntax. An assignment has no value. Write it as a statement of its own.
```

Save the old value first, then increment the counter.

```ts {file="serial.ts" call="ticket()" gives="10"}
export function ticket(): int32 {
    let number = 10;
    const old = number;
    number++;
    return old;
}
```

## Choose a replacement

Use [overloads](../functions/overloads.md) or a missing value for an optional input. A parameter that gathers [remaining arguments](../functions/rest.md) comes last. Pass a completed [template](../basics/strings.md) to a function instead of using a tag.

Use [Unknown](../modules/unknown.md) at a library boundary that supplies unclassified data. There is no unrestricted `any` or lowercase `unknown`. Read [JSON](../libraries/json.md) through its package and check the expected structure before using a field.

For equality, text, missing values, loops and lists see the [translation tables](from-typescript.md). The [syntax reference](../reference/syntax.md) lists the forms a source file can contain.

## Call a function from the entry point

A call at module level can introduce an [attribute](../compile-time/attributes.md).
The checker reports `ATTR01` for `f();` at the end of a module because
there is no declaration to describe. Before a declaration, an ordinary
call such as `f(1);` gives `ATTR02`. Put the call inside the
[entry function](../modules/programs.md) to run it.

## Look up a refused form

The tables follow the order in the [language specification](https://github.com/tsoniclang/tsonic/blob/main/docs/language/LANGUAGE.md#forms-that-are-not-here). Each line is a separate example of syntax the compiler refuses. Names such as `a` and `b` stand for declarations in a program. The code is the first [diagnostic](../reference/errors.md) for the line.

### Modules

| Refused form | Code | What to write instead | Chapter |
| --- | --- | --- | --- |
| `import a from "./a.ts";` | `SYN06` | Import a named export in braces. | [Files, imports and exports](../modules/imports.md) |
| `export default a;` | `SYN06` | Put a name on the export. | [Files, imports and exports](../modules/imports.md) |
| `export * as a from "./a.ts";` | `SYN06` | Pass on named exports individually or with a star. | [Passing names on](../modules/reexports.md) |
| `import "./a.ts";` | `SYN06` | Import and call a named function to do the work. | [Files, imports and exports](../modules/imports.md) |
| `enum Color { Red }` | `SYN06` | Name each constant and choose a common type. | [Constants](../compile-time/constants.md) |
| `namespace N { }` | `SYN06` | Export the names from their own module. | [Files, imports and exports](../modules/imports.md) |

### Classes and interfaces

| Refused form | Code | What to write instead | Chapter |
| --- | --- | --- | --- |
| `class A extends B { }` | `SYN03` | Store an instance of the other class in a field. | [Classes and constructors](../types/classes.md) |
| `abstract class A { }` | `SYN06` | Declare the common operations in an interface. | [Interfaces](../types/interfaces.md) |
| `class A { size: int32 = 1; }` | `SYN03` | Give the field a value in the constructor. | [Several constructors](../types/constructors.md) |
| `class A { static size: int32; }` | `SYN03` | Keep changing state in an instance. | [Private members, read-only fields and class constants](../types/members.md) |
| `class A { static size: int32 = 1; }` | `SYN03` | Use an instance field and set it in the constructor. | [Private members, read-only fields and class constants](../types/members.md) |
| `class A { static readonly size: int32; }` | `SYN03` | Supply the value of a static constant. | [Private members, read-only fields and class constants](../types/members.md) |
| `declare class A { static readonly size: int32 = 1; }` | `SYN06` | Declare the external operation that reads the value. | [Classes from outside the program](../modules/external-classes.md) |
| `class A { get size(): int32 { return 1; } }` | `SYN03` | Write an ordinary method and call it with parentheses. | [Methods and static functions](../types/methods.md) |
| `class A { size?: int32; }` | `SYN03` | Give the field a type that includes null. | [Missing values](../basics/absence.md) |
| `class A { #size: int32; }` | `SYN06` | Write a private field. | [Private members, read-only fields and class constants](../types/members.md) |
| `class A { protected size: int32; }` | `SYN03` | Use a private field with a public method for callers. | [Private members, read-only fields and class constants](../types/members.md) |
| `class A { constructor(private size: int32) { } }` | `SYN05` | Declare a field separately and assign the input to it. | [Several constructors](../types/constructors.md) |
| `class A { override f(): void { } }` | `SYN03` | Implement the method required by an interface. | [Interfaces](../types/interfaces.md) |
| `@a() class A { }` | `SYN06` | Use a supported bare decorator without arguments. | [Names of the language](../reference/names.md) |
| `interface A extends B { }` | `SYN03` | List the methods the interface requires. | [Interfaces](../types/interfaces.md) |
| `interface A { size: int32; }` | `SYN03` | Ask for a public field in a generic bound. | [Public fields as a bound](../generics/fields.md) |

### Functions

| Refused form | Code | What to write instead | Chapter |
| --- | --- | --- | --- |
| `function f(x?: int32): void { }` | `SYN03` | Pass a value or an explicit null. | [Missing values](../basics/absence.md) |
| `function f(x: int32 = 1): void { }` | `SYN03` | Provide another signature with fewer inputs. | [Overloads](../functions/overloads.md) |
| `function f(...x: int32[], y: int32): void { }` | `SYN03` | Put the remaining arguments last. | [Remaining arguments](../functions/rest.md) |
| `function f(x): void { }` | `SYN03` | Give the parameter its type. | [Functions and results](../functions/functions.md) |
| `function f(x: A): x is B { }` | `SYN03` | Test the value at the point of use. | [Type patterns and public fields](../types/patterns.md) |

### Types

| Refused form | Code | What to write instead | Chapter |
| --- | --- | --- | --- |
| `type A = [int32, string];` | `SYN03` | Give the two parts names in a record. | [Records](../types/records.md) |
| `type A = "a" \| "b";` | `SYN03` | Use a string and compare the allowed values. | [Booleans and comparisons](../basics/comparisons.md) |
| `type A = keyof B;` | `SYN03` | Read field names during compilation. | [Classes and records as data](../compile-time/fields.md) |
| `type A = B extends C ? D : E;` | `SYN03` | Use overloads or inspect a type during compilation. | [Generic functions](../generics/functions.md) |
| `type A = B & ;` | `SYN03` | Give the capability after `&`, for example `Shape & Send`. | [Threads](../concurrency/threads.md) |
| `type A = typeof b;` | `SYN06` | Name the type and use it in both places. | [Type aliases](../types/aliases.md) |
| `type A = readonly int32[];` | `SYN03` | Pass a slice for reading. | [Slices](../collections/slices.md) |
| `type A = { };` | `SYN03` | Give the record at least one field. | [Records](../types/records.md) |
| `type A = { f(): void };` | `SYN03` | Give the field a function type. | [Arrow functions and function types](../functions/arrows.md) |
| `type A = { readonly size: int32 };` | `SYN03` | Use a class with a read-only field. | [Private members, read-only fields and class constants](../types/members.md) |
| `type A = { [name: string]: int32 };` | `SYN03` | Use a map with text keys. | [Maps](../collections/maps.md) |
| `function f<T = int32>(): void { }` | `SYN03` | Infer the type from an input or supply it at the call. | [Inference and default types](../generics/inference.md) |
| `function f<F extends typefn<[T: Shape]>>(): void { }` | `SYN03` | Write the bounds in order without slot names. | [Bounds for type constructors](../generics/constructor-bounds.md) |

### Statements

| Refused form | Code | What to write instead | Chapter |
| --- | --- | --- | --- |
| `let a = 1;` | `SYN06` | Put changing state inside a function. | [Variables and constants](../basics/variables.md) |
| `function f(): void { var a = 1; }` | `SYN06` | Use a block-scoped variable. | [Variables and constants](../basics/variables.md) |
| `function f(): void { let a = 1, b = 2; }` | `SYN03` | Declare each name in its own statement. | [Variables and constants](../basics/variables.md) |
| `function f(): void { function g(): void { } }` | `SYN06` | Bind an arrow to a local name. | [Arrow functions and function types](../functions/arrows.md) |
| `function f(): void { for (const a in b) { } }` | `SYN03` | Loop over values or map entries. | [Looping over values](../functions/for-of.md) |
| `function f(): void { a: { break a; } }` | `LOOP04` | Attach the label to a loop. | [Break, continue and loop labels](../functions/labels.md) |
| `function f(): void { for (let i = 0, j = 0; ; ) { } }` | `SYN03` | Declare one counter before the loop. | [While, do and for loops](../functions/loops.md) |
| `function f(): void { let a; }` | `SYN03` | Give the uninitialised variable a type. | [Scope and later assignment](../basics/scope.md) |
| `function f(): void { ; }` | `SYN06` | Use an empty block where a statement is required. | [Comments, semicolons and names](../basics/names.md) |

### Expressions

| Refused form | Code | What to write instead | Chapter |
| --- | --- | --- | --- |
| `const a = b == c;` | `SYN06` | Compare values of the same type with strict equality. | [Booleans and comparisons](../basics/comparisons.md) |
| `const a = -b ** c;` | `SYN06` | Put parentheses around the base or the power. | [Arithmetic, overflow and division](../basics/arithmetic.md) |
| `const a = b++;` | `SYN03` | Save the old value, then increment separately. | [Assignment and evaluation order](../functions/assignment.md) |
| `const a = b!;` | `SYN03` | Check for null or give a fallback. | [Missing values](../basics/absence.md) |
| `const a = b as C;` | `SYN03` | Test the type before using the value. | [Type patterns and public fields](../types/patterns.md) |
| `const a = b satisfies C;` | `SYN03` | Write the required type on the declaration. | [Type aliases](../types/aliases.md) |
| `const a = b?.c;` | `SYN03` | Test the receiver for null before reading its field. | [Missing values](../basics/absence.md) |
| `const a = typeof b;` | `SYN06` | Test for the type you need. | [Type patterns and public fields](../types/patterns.md) |
| `const a = b instanceof C;` | `SYN03` | Use a type pattern on the alternatives. | [Type patterns and public fields](../types/patterns.md) |
| `const a = (b, c);` | `SYN03` | Evaluate the first expression separately. | [Assignment and evaluation order](../functions/assignment.md) |
| `const a = f(...b, 1);` | `SYN03` | Pass the one spread as the last argument. | [Remaining arguments](../functions/rest.md) |
| `const a = f(...b, ...c);` | `SYN03` | Join the collections and pass one spread. | [Make a list from other collections](../collections/spread.md) |
| `const a = (...x: Slice<int32>): int32 => 0;` | `SYN03` | Take one slice as the arrow's input. | [Remaining arguments](../functions/rest.md) |
| `type F = (...x: Slice<int32>) => int32;` | `SYN03` | Give the function type one slice input. | [Remaining arguments](../functions/rest.md) |
| `const a = [b, , c];` | `SYN03` | Supply every value, using null where its type permits. | [Fixed arrays](../collections/arrays.md) |
| `const a = { "b": c };` | `SYN03` | Use an ordinary name for the key. | [Records](../types/records.md) |
| `const a = { };` | `SYN03` | Supply at least one field. | [Records](../types/records.md) |
| `const a = b?.[c];` | `SYN03` | Test for null before indexing. | [Missing values](../basics/absence.md) |
| `const a = b?.();` | `SYN03` | Test for null before calling. | [Missing values](../basics/absence.md) |
| `const a = <T>(x: T) => x;` | `SYN03` | Write a named generic function. | [Generic functions](../generics/functions.md) |
| `const a = new A;` | `SYN03` | Put parentheses after the class name. | [Classes and constructors](../types/classes.md) |
| `const a = 1n;` | `SYN08` | Choose the width with a type annotation. | [Number types and literals](../basics/numbers.md) |
| `const a = void b;` | `SYN06` | Call the function as a separate statement. | [Functions and results](../functions/functions.md) |
| `const a = (b = c);` | `SYN03` | Assign the value in a statement of its own. | [Assignment and evaluation order](../functions/assignment.md) |
| ``const a = tag`b`;`` | `SYN03` | Pass the completed template as an argument. | [Strings and templates](../basics/strings.md) |
| `const a = import("./a.ts");` | `SYN06` | Write the import at module scope. | [Files, imports and exports](../modules/imports.md) |
