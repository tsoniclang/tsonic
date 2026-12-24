# Everything Tsonic leaves out

This page lists what TypeScript or JavaScript has and Tsonic does not. Each restriction is one of three kinds: the feature conflicts with the way Tsonic works, or something else does its job, or it has not been designed yet.

## Not possible in Tsonic

These depend on the object model of JavaScript, where anything can change while the program runs.

| Feature | Reason |
| --- | --- |
| `any` and `unknown` | Every operation is chosen by the compiler from the type |
| `as`, `!`, and a function with the result `x is T` | A type is never claimed without proof. Test with `is<T>` or compare with `null`. |
| Prototypes, adding fields, `delete` | A class has exactly the fields it declares |
| `Object.freeze`, property descriptors, `Symbol`, `Proxy` | As above |
| `JSON` | It looks for fields while the program runs |
| `typeof`, `instanceof`, `in`, `for...in`, reflection | Use `is<T>` on a union |
| `==`, `!=` and truth values of other types | There are no implicit conversions |
| `var` | `let` and `const` |
| `eval`, `with`, dynamic `import()` | The whole program is known when it is compiled |
| Statements at the top of a module | Importing a module does nothing |
| Declaration merging, `namespace`, global augmentation | A name is declared once, in a module |
| `arguments`, `call`, `apply`, `bind` | Use a closure |
| Reading a missing element or field as `undefined` | A wrong index is an error |

## Done in another way

| Feature | Use |
| --- | --- |
| `number` | `int32`, `float64` and the other [number types](numbers.md) |
| `bigint` | `int64` and `uint64`. There are no larger integers. |
| `null` and `undefined` as two values | Both words mean [no value](absence.md) |
| `a?.b` | [Compare with `null`](absence.md) |
| Structural typing | Two classes are different types, and a class names the [interfaces](interfaces.md) it implements. [`has`](records.md#asking-for-fields) asks for fields, and so does a [bound](records.md#fields-as-a-bound). |
| `keyof`, `A & B`, `satisfies` | Name the type. A [bound](records.md#fields-as-a-bound) asks for fields. |
| Index signatures, as in `{ [name: string]: T }` | [`Map<string, T>`](maps.md) |
| Class inheritance, `abstract`, `protected` | Interfaces, and fields that hold other objects |
| `#name` | `private` |
| Parameters that declare fields, as in `constructor(private x: T)` | Declare the field and set it |
| Tuples | An [object without a class](records.md) |
| Optional fields | A field with a type that has `null` |
| Getters and setters | Methods, or a function that [returns a place](places.md) |
| Optional, default and rest parameters | [Overloads](overloads.md) |
| Union of literal types, such as `"left" \| "right"` | A union of small classes, tested with [`switch`](unions.md#all-cases) |
| Enums | A union of classes, or named constants |
| Conditional and mapped types | Generics, overloads, [type functions](hkt.md) and [`comptime`](comptime.md) |
| `push`, `map` and other methods of arrays | The [operations of a list](lists.md#operations), and loops |
| Function expressions, functions and classes inside a function | [Arrow functions](functions.md#arrow-functions), and declarations of the module |
| `throw` with something that is not an error | `throw new Error(text)`. See [Errors](failure.md). |
| Assigning an object to share it | [`Shared<T>`](shared.md) |

## Not there yet

| Feature | For now |
| --- | --- |
| `do` | `while` |
| Labels | A function with `return` |
| `switch` over numbers and texts | `if` |
| Spread, as in `[...a]`, `{ ...a }` and `f(...a)` | Name the parts one by one. [Patterns](variables.md#several-names-from-one-value) have `...others`. |
| Computed names and methods in an object literal | Written names, and fields that hold a function |
| `++` and `--` | `i += 1` |
| An assignment as a value, the comma operator, `void` | Statements of their own |
| Exponent `**`, unsigned shift `>>>`, `??=`, `&&=`, `\|\|=` | Write the operation in full |
| `export default` and `import a from` | Exports with a name. The default export of an npm package [has a name](packages.md#the-default-export) too. |
| `export *` | `export { a, b } from` |
| `import "./setup.ts"`, an import that only runs a module | A function that is called |
| Static fields | Constants of the module |
| Arrow functions with type parameters | Functions and methods |
| A function passed by its name with fewer inputs than its place asks for | An arrow function that calls it |
| Defaults for the type parameters of a function | A call finds the types. Classes, interfaces and aliases [can have defaults](generics.md#default-types). |
| Tagged templates, decorators of your own | Functions |
| Defining `===`, `<` and other operators | `+ - * / %` can be [defined](operators.md) |

## Limits on ownership

These are the rules that need getting used to. Each one is explained in its chapter.

- A value that is not copied implicitly must be moved or copied by name. See [Copying and identity](copying.md).
- Two parts of a program cannot change the same place at the same time. See [Owning, reading and changing](ownership.md).
- A borrow cannot outlive the thing it borrows. See [Origins](origins.md).
- A borrow cannot be held across `await` or `yield`. See [Async functions](async.md).
- An object cannot refer to itself. Use positions in a list, or [`Shared` and `Weak`](shared.md).
