# Everything Tsonic leaves out

This page lists what TypeScript or JavaScript has and Tsonic does not. Each restriction is one of three kinds: the feature conflicts with the way Tsonic works, or something else does its job, or it has not been designed yet.

## Not possible in Tsonic

These depend on the object model of JavaScript, where anything can change while the program runs.

| Feature | Reason |
| --- | --- |
| `any` and `unknown` | Every operation is chosen by the compiler from the type |
| `as` and `!` | A type is never claimed without proof. Test with `is<T>` or compare with `null`. |
| Prototypes, adding or removing fields | A class has exactly the fields it declares |
| `Object.freeze`, property descriptors, `Proxy` | As above |
| `typeof`, `instanceof`, `in`, reflection | Use `is<T>` on a union |
| `==`, `!=` and truth values of other types | There are no implicit conversions |
| `var` | `let` and `const` |
| `eval`, `with`, dynamic `import()` | The whole program is known when it is compiled |
| Statements at the top of a module | Importing a module does nothing |
| Declaration merging, global augmentation | A name is declared once |
| `arguments`, `call`, `apply`, `bind` | Use a closure |
| Reading a missing element or field as `undefined` | A wrong index is an error |

## Done in another way

| Feature | Use |
| --- | --- |
| `number` | `int32`, `float64` and the other [number types](numbers.md) |
| `bigint` | `int64` and `uint64`. There are no larger integers. |
| `null` and `undefined` as two values | Both words mean [no value](absence.md) |
| Object literals | A class and its constructor |
| Structural typing | Two classes are different types. A class names the [interfaces](interfaces.md) it implements. |
| Class inheritance, `abstract`, `protected` | Interfaces, and fields that hold other objects |
| Parameters that declare fields, as in `constructor(private x: T)` | Declare the field and set it |
| Object types and tuples | A class |
| Lists that grow, `T[]` | An [array](arrays.md) with a size, `T[N]` |
| Getters and setters | Methods, or a function that [returns a place](places.md) |
| Optional and default parameters | [Overloads](overloads.md) |
| Union of literal types, such as `"left" \| "right"` | A union of small classes |
| Enums | A union of classes, or named constants |
| Conditional and mapped types | Generics, overloads, [type functions](hkt.md) and [`comptime`](comptime.md) |
| Assigning an object to share it | [`Shared<T>`](shared.md) |

## Not there yet

| Feature | For now |
| --- | --- |
| `for...of` | A `for` loop with an index, or `next` on a sequence |
| `switch` and `do` | `if` and `while` |
| Destructuring, spread and rest | Name the fields one by one |
| `++` and `--` | `i += 1` |
| Exponent `**`, unsigned shift `>>>`, `??=`, `&&=`, `\|\|=` | Write the operation in full |
| Template strings, `+` on strings, regular expressions | Functions of the platform |
| Lists that grow, maps, sets | External types of the platform |
| Default exports, `export *`, `import * as` | Named exports and imports |
| Static fields | Constants of the module |
| Async methods, async generators | Functions |
| Reading the message of an `Error` | Unions that say what went wrong |
| Defining `===`, `<` and other operators | `+ - * / %` can be [defined](operators.md) |

## Limits on ownership

These are the rules that need getting used to. Each one is explained in its chapter.

- A value that is not copied implicitly must be moved or copied by name. See [Copying and identity](copying.md).
- Two parts of a program cannot change the same place at the same time. See [Owning, reading and changing](ownership.md).
- A borrow cannot outlive the thing it borrows. See [Origins](origins.md).
- A borrow cannot be held across `await` or `yield`. See [Async functions](async.md).
- An object cannot refer to itself. Use positions in a list, or [`Shared` and `Weak`](shared.md).
