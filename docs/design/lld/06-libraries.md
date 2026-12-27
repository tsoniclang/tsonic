# 6. Libraries

How the backend answers `find` and `describe` of the frontend ([part 14 of its design](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md)). The reader takes the types from the `.d.ts` files with the compiler of TypeScript. It never loads or runs the package. A direct import can use each declaration with a Tsonic form. Where the reader leaves one out, a use gives `LINK10` with the reason. The program can expose the operation through a native wrapper. There is no guarantee that any particular package works or that its behavior on loading or calling is safe. The boundary is defined in [part 14, section 12](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md#12-loading-errors-and-measurements).

The command makes the inputs of `describe` and turns its answer into calls of the frontend and of the backend ([section 3](#3-reading)). What the frontend cannot take, such as plain data with a list in a field, it leaves out.

[Tsonic libraries](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md), such as `@tsonic/node-js`, are source and need no reader. Node performs the transfer of a message port and its queued state. The [descriptor receipt](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/16-our-libraries.md#2-node-and-js) is internal to the native providers.

The declarations under `types` in a Tsonic package are for editors.
[Part 21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md)
describes how to generate them. The compiler reads that package's Tsonic
sources and rules. The TypeScript reader above handles external JavaScript
packages.

A `requires` rule can apply to a function, constructor or method with
a Tsonic body, including a call through an interface or type bound.
[Part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md)
specifies the check at the call and the restriction on adding a condition
in an implementation. Acknowledgement introduces no JavaScript wrapper.

For [CPU vectors](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md),
`@tsonic/simd` uses typed arrays selected by a numeric kind. A load copies
the requested lanes. Stores respect the offset of the caller's slice.
The JavaScript implementation rounds the product to lane width before
adding. The shared code handles bfloat16 rounding.

[Storage and addresses](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md)
gives the caller's obligation to initialize `@tsonic/memory` storage before
reading it. Bytes use `Uint8Array`, fixed float16 arrays use `Float16Array`
and the other forms use `Array`. JavaScript has no native address type
for the allocator contract. The installed `@tsonic/pointers` package
declares only Mojo and package resolution rejects the import on JavaScript.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| libraries/package.mjs | the package that a file belongs to, and the identity of an installed package. It needs no TypeScript, because the command uses it for Tsonic libraries too. | names of modules |
| libraries/find.mjs | from a name and a folder to the installed package: folder, version, file with the types, format of the file that Node loads; and whether Node finds a given file by a name | types |
| libraries/program.mjs | the TypeScript program for the packages that are asked for, their exports and how each one is reached | Tsonic text |
| libraries/homes.mjs | the module that a type belongs to, the names of types, ids | forms |
| libraries/types.mjs | structural queries on TypeScript types, including whether a type mentions a parameter, substitution and whether a value can fit it for any choice of parameters | forms |
| libraries/generics.mjs | the environment that assigns meanings to the parameters of a declaration, using the structural queries in types.mjs | inspecting the structure of a type |
| libraries/choices.mjs | the types that a class with type parameters is described for: which choices are the same one, the name of each, and the one of the bare name | forms |
| libraries/forms.mjs | the form of one type in each direction: text, conversion, values, or what is known about a type without a form | which signature is taken |
| libraries/origins.mjs | which inputs a result can come from, and which inputs are owned for that reason | facts |
| libraries/inputs.mjs | the places of the inputs of one signature, and whether it can be called with the object that the output calls with | forms |
| libraries/signatures.mjs | the calls of a function with several signatures | text of a module |
| libraries/describe.mjs | the answer: modules, declarations, facts, links, omissions | the rules of the checker |

| File | Owns | Excludes |
| --- | --- | --- |
| command/reader.mjs, steps.mjs, support.mjs | [part 7](07-command.md#1-files) | |
| selection/library, selection/conversion | the links and conversions as the backend stores them ([part 1](01-output.md#8-selection)) | reading types |
| selection/native | the conversions of a native file, from the types of the program ([section 8](#values-of-a-native-file)) | what a conversion does |
| emit/adapters/library | the function of a module for a function of a library: conversions, the call, the error ([section 7](#7-links-and-calls)) | which link a function has |
| emit/adapters/convert | a value on its way into a library or out of it ([section 7](#7-links-and-calls)) | the call: `emit/adapters/library` |
| emit/values/unknown | the operations of an `Unknown` ([section 7](#7-links-and-calls)) | |
| runtime/library.mjs | a text and an error of a library, and the methods of `Unknown` | |

`libraries` imports nothing from `src`, and `src` nothing from it. `command/reader.mjs` is the only file of the command that uses the reader. It loads it when a program has a name for npm, because loading TypeScript takes about 0.2 seconds.

## 2. Finding

1. A name without `node:` that Node itself has, such as `fs`, is Node's module. Its types come from `@types/node` in the project. If that is missing, the answer says so and names the package. A name with `node:`, such as `node:fs`, is never Node's module: it belongs to the library that declares it, which is ours, `@tsonic/node-js`, on every target. Without an installed library that provides it, the answer is that of rule 2.
2. Any other name is looked up as Node does for an `import`, from the folder of the package that asks: once for the file with the types, and once for the file that Node loads. `exports` can name different types for `import` and `require`, and `typesVersions` other ones for a version of TypeScript. The source that asks is a module, so the types for `import` count. The second file is not run. Its format is that of its ending, else the `type` of its package, else whether it has the syntax of a module.
    If nothing is found, the answer says that no installed package provides the name, and which name a package has to declare for it: the part up to the first `:`, else the name of the package on npm. The text is the same for every name. The reader knows no library in Tsonic, also none of ours, because anybody can provide a name such as `js:globals` ([part 13 of the design of the language](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md), section 6). The handbook says which package to install.
3. **Identity:** the name, the version, and the place of the package relative to the folder of the application. Resolve both folders to real paths before computing the relative path. So two copies of one version are two libraries, and the ids do not contain a path of the computer.
4. **The types of Node in a package.** A package can use `Buffer`, `NodeJS` or a module of Node in its types and not say so with a reference. The same holds for `URL`, `Response` and the other names that Node has in common with a browser. So the types of Node are always there: those of a used module of Node, else those that a package finds, else those of the project. If there are none, the reason for a type that was not found says so.
5. **Content:** a digest of `package.json` and of all files with types of this package that were read. `contentOf(origin)` computes it again from the disk, so that the command sees whether a package was changed after it was described.

The shared command in `tsonic/command/package/npm.ts` finds installed
Tsonic packages on both hosts. It reads `dependencies`,
`optionalDependencies` and `peerDependencies` through `package/metadata.ts`
and includes `devDependencies` only for the project. For each name it uses
the first `node_modules/<name>` at the requesting package or an ancestor.
It resolves the real path and deduplicates by installed name, version
and slash-separated location relative to the project. A hoisted dependency
is visible only to requesters that declare it. JavaScript still owns
TypeScript declarations, Node imports, package exports and the check
that a generated runtime import resolves to the intended file.

## 3. Reading

The reader for npm needs the compiler of TypeScript, so it is a native file. Its answer has many small rows of different forms, and a description of such objects is not possible yet. So it gives them one after the other: `next()` goes to the next step, `word()` is its name and `text(i)`, `number(i)`, `truth(i)` are its values. A step is one call of `Answer` or of the backend and has its name. `describe.ts` and `links.ts` make the call. A word that they do not know is a defect and ends the command.

| Steps for | Words |
| --- | --- |
| the description | `module`, `item`, `type`, `member`, `refer`, `pass`, `fact`, `calls`, `requires`, `thread`, `allow`, `omit`, then `call`, `input`, `kind`, `alternative`, `value` and `end` for an omission with inputs, and `found`, `missing` for each name |
| the links | `function`, `static`, `value`, `object`, `field`, `fixed`, and `refuse` |

TypeScript is loaded at the first question and not at the start. A program without a library of npm and without native files does not pay for it.

An export that the library does not have is not an omission. Neither declared nor omitted, it is LINK03 at its import.

### The answer

`describe(folder, uses, members)` takes all uses of a program at once. `folder` is the folder of the application. A use is `{ library, names }`: what `find` returned for the name in the folder of the package that asks, and `names` of the row of `wantedModules`. `members` is the list of `spelledMembers`. It gives one row for each module, also for those that only a type refers to.

| Field | Contents |
| --- | --- |
| instance, module, native, content | for `describeModule` |
| origin | the folder of the package and the paths of the files that `content` covers, or `null` for the types of JavaScript itself, whose content is the version of TypeScript |
| libraries | the uses whose exports are in this module, as they came in. So the caller knows what a name of a program means. |
| items | the declarations in their order, each with its id, its name in the text, its name in the library (`Outer.Inner` for `Outer_Inner`), and its text. A function also has its inputs, each with its text, what kind of value it is, and its values if there is a list, and its open type parameters. A class has its members. |
| refers | names in this module for types of another one, for `referTo` |
| passes | exports that are declared in another module, for `passOn` |
| facts | one row for each fact: the name of the function of the interface, the id and the inputs, in the order of [part 11](https://github.com/tsoniclang/tsonic/tree/main/spec/current/lld) |
| absent | the names that a program imports and the package does not have. If the package has no types for the module, as `@types/node` for `sys`, each name is left out with that reason. |
| omitted | what was left out: its id, the id of its class or `null`, its name, what is known about its inputs, its reason. The inputs are `null` for something that is no function. |
| links | for the backend: one row for each function, and for each class of plain data and its constructor, with the id |

## 4. Names

- **Home.** A type is declared in the module where the package declares it: the module `fs` for `Stats`, a file for a type of a package, `global` for a type without a module. `fs/promises` refers to the same `Stats`.
- **Names.** A type inside a namespace is `Outer_Inner`. A type without a name is called after its place: `readFileSync_options` for the input `options` of `readFileSync`, `f_result` for a result. A second one with the same name gets `_2`, in the order of the signatures. A program can import these names too, if something that it imports needs them: `import { readFileSync, readFileSync_options_2 } from "node:fs"`.
- **An export without a name.** Tsonic has no `import a from "…"`. So what a module exports with `export default` or `export =` gets the first of these names that no other export of the module has:
    1. the name of its declaration: `import { MarkdownIt } from "markdown-it"`, also for `export default function greet()` and `export { greet as default }`. A name with `_` in front is no such name: TypeScript writes `_default` for an expression, and packages use `_instance` for something that nobody imports.
    2. the last part of the name in the import, with `_` for each character that a name cannot have: `import { cool_words } from "@scope/cool-words"`.

    A name that only a type has is free for a value. So `export = Database`, a constructor beside the type `Database.Database` of its objects, gives one class `Database` with a constructor.

    If both are taken, it is left out. If a program imports the second name and the export has the first one, the finding says so: `its default export is called e here`. A type of a class without a name is `Default`.
- **A reserved word as a name.** A package can export `enum` or `delete`, and Tsonic can import them: `import * as z from "zod"` and `z.enum(…)`, or `import { enum as choice } from "zod"`. But no declaration can have such a name. So it is described as `_enum` and passed on as `enum`. An input with such a name gets the `_` too.
- **How an export is reached** is part of the link. There are two ways: `named`, an export of the module with its name, and `member`, a member of the default export. The default export of a module is its export with the name `default`, and Node gives a CommonJS module exactly one: the object `module.exports`. The format of the file that Node loads decides, not only that of the file with the types, because many packages have one file with types for both formats:

    | Types | File of Node | A name `a` | `export default` | `export =` |
    | --- | --- | --- | --- | --- |
    | CommonJS | CommonJS | member `a` | member `default` | named `default` |
    | module | CommonJS | member `a` | named `default` | |
    | both | module | named `a` | named `default` | named `default` |

    So `export =` is always the default export, for a function with properties, a class and an object. Its properties are members of the same object. The values of Node's modules are always read as members, because the import of a name only copies the value at the start.
- **A package that has only types** has nothing to load. Its types can be used, and its functions and values are left out with this reason.

## 5. Forms

| TypeScript | As an input | As a result |
| --- | --- | --- |
| `number`, `string`, `boolean` | `float64`, `string`, `boolean` | the same. A text with half of a surrogate pair is refused. |
| `"a" \| "b"`, `1 \| 2`, `true` | `string`, `float64`, `boolean` with a list of values | without the list |
| `T \| null`, `T \| undefined`, also for a type parameter | `T \| null` | `T \| null` |
| input that can be left out | one form without it and one with a value | |
| `void`, `never` | the result of a function of the program: `never` stays `never`, so a function that returns does not fit | `void`, `never` with the fact that the call does not end |
| `any`, `unknown` | `Unknown` | `Unknown` |
| `Uint8Array` and what extends it, such as `Buffer` | `Slice<uint8>`, if a plain `Uint8Array` is accepted | `uint8[]` |
| `T[]`, `readonly T[]` | `Slice<T>`. A slice cannot be `null` in Tsonic, so `null` is left out with its reason if no other part of the union can take it. | `T[]` |
| `ArrayLike<T>`, `Iterable<T>` | `Slice<T>`, and also `string` if a text fits, as for `Iterable<string>` | a handle |
| `"a" \| (string & {})`, `"a" \| Record<never, never>` | `string`. That is how packages write that other texts are possible. | `string` |
| `Promise<T>` | `owned<Task<T>>` | `Task<T>` |
| `T \| Promise<T>`, `void \| Promise<void>` | one signature for each part | `Task<T>`. The program waits for it, as `await` in JavaScript takes both. |
| `Error` | `Error` | `Error` |
| class, interface with methods | a handle | a handle |
| object that has only fields, also with an index signature for others | a class of the category `value` with the named fields | a handle with a function to read each field |
| `A & B` of objects | as one object with the members of both | the same |
| function with one signature | `owned<(x: string) => void>` | a function |
| union | one signature for each part | a union, if the parts can be told apart: text, number, truth value, bytes, list, function, one kind of object without a constructor signature. Bytes and a list of a type parameter cannot, because the parameter can be `uint8`. |
| type parameter without a bound, or with `{}` | the type parameter | the type parameter |
| type parameter of a function with another bound | the bound | the bound |
| type parameter of a class, if all parameters of the class have another bound | left out | the bound |
| a type that TypeScript computes, such as `T extends true ? A : B` or `T[K]`, if it depends on a type parameter of a class or on an open one | left out | the smallest type that TypeScript knows for all cases: `A \| B` |
| tuple, `bigint`, `symbol`, object with any keys, function with several signatures | left out | left out |

**Listed numbers.** The reader keeps numbers distinct from strings through the steps, including the values of omitted inputs. The frontend writes the decimal digits of each number for `stateNumber` as in [part 11 of the compiler](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/11-interface.md). The first command and the test of all Node declarations give their rows directly to `state` in the compiler's `bootstrap/statements.mjs`, which writes the digits for them. The compiler accepts an optional decimal exponent for a floating input.

**Objects that have only fields.** As an input, the program makes them: a class with the name of the type, whose constructor takes the required fields. A field that can be left out is `T | null` and is only passed if it is not `null`. A required field whose type is a single literal, such as `withFileTypes: true` or `no: null`, has no input in the class. The output passes its fixed value, using `linkNothing` for `null`. If a required field accepts only `undefined`, `void` or either combined with `null`, it also has no input and the output leaves it out. Reading the field gives `undefined`, which the declaration permits. A package that depends on the presence of such a key (`"no" in options`) needs a native wrapper. **As a result** they are a handle, called `Name_Object`. **Reason:** the library can keep and change the object, it can contain itself, and copying a large tree to read one field is work that nobody asked for. If a program gets such an object, the inputs with the type `Name` accept it too.

**Objects as inputs.** An input accepts a handle only if the program can have one: a described function, field or callback gives it, or the program imports its type. **Reason:** `writeFileSync` also takes twelve kinds of typed arrays and a `URL`. Without this rule it had 45 signatures, and 42 of them could not be called. What is left out is listed with its reason, like every other omission. A new result can make a handle available and with it more results, so the description is repeated until no handle is added.

**Copies.** Lists and bytes are copied in both directions, because `.d.ts` files do not say whether a library keeps or changes them. What a library writes into bytes that it got as an input does not reach the program. The value classes are made new for each call. A handle, a text and a number are passed as they are.

**Functions as inputs.** They are `owned`, because a library can keep them. `owned` is around the whole type, so an input that can also be `null` is `owned<(() => void) | null>`. The contract says that they can be called during the call and later, often, and again before they have returned, on the same thread. The library can handle their errors. A list of functions and an object with a function in a field are `owned` too, and say the same about the functions in them. All inputs of the function are passed. If one of them has no form, it and those behind it are not passed. `...args` is one list. Where the library ignores the result (`void`, `any`, `unknown`), the result is `void`. A result with several parts, such as `boolean | void`, gives one signature for each part. In a field or a list there can only be one form, so there it is `boolean | null`.

**Functions as results** have only the inputs that are required. A function whose number of inputs is not known, or that needs an object as `this`, is left out.

**Classes.** Constructors, static methods, methods, fields and accessors. A field is read with a function without inputs, and written with one that takes the value if it is not `readonly`. `asBase()` gives the same object as its base class, and an object that is a promise and has members of its own, `Promise<T> & { … }`, as a `Task<T>`. A class whose name is not imported has no constructor in the description. `this` as a result is the class itself.

**Classes and interfaces with type parameters.** The program cannot choose the types of such a class. So it is described for the types that the package names, as a class of its own without type parameters: `Box<string>` is `Box_string`. TypeScript puts the types into the members, and their forms follow from that.

- **When.** If one of the type parameters has no bound. If all of them have one, as in `Moment<Valid extends boolean>`, there is one class for all choices, because every result fits the bounds. A result `List<Valid>` of such a class is a `List_boolean`, and its constructor makes the object for the bounds.
- **The bare name.** `import { Request }` and `new Store()` mean the choice where each type parameter is its default, else its bound, else `unknown`. This class has the name of the declaration, also where the package writes the same types out.
- **Other choices.** The name gets the short name of each type behind it, up to the last one that is not that of the bare name: `Store_string_float64` for `Store<string, number>`, `Answer_User` for `Answer<User>`, `Box_string_list` for `Box<string[]>`. A type without a name is `object`, `function`, `tuple` or `union`: `Request_object_Body` for `Request<{ id: string }, Body>`. If this part is longer than 60 characters, it is `other`. A name that is taken gets a number, as every other one. A program can import it, if something that it uses needs it. In a finding the class has this name, and the name in the library is the type of TypeScript: `Request<{ id: string; }, Body>`.
- **The same class.** Two choices with the same types are one class, through whatever import, function or alias they come. Two types without a name are the same if they have the same fields with the same types and each one fits the other. `any` is `unknown` here, because both are an `Unknown` in the program: a `Box<any>` is a `Box`.
- **Different choices** are two classes, and nothing converts one to the other. TypeScript lets a `Box<string>` be a `Box<unknown>`, and a `Box<any>` be a `Box<string>`. Here an input with one of them does not take the other. It is refused, and never read with the wrong types.
- **Classes that contain themselves.** `next(): Node<T>` is the class itself. `next(): Node<Node<T>>` is a new class each time, without an end. So a type with more than five types inside of each other is left out with the reason `types inside of each other without an end`.
- **Base classes.** `asBase()` gives the base class with the types of this choice: for `class Names extends List<string>` it is `List_string`.
- **Constructors and static methods.** Only the class of the bare name has a constructor and static methods, because the program imports them by this name. A `new Store()` has `unknown` where nothing else is known, so its `set` takes an `Unknown`. A static method that names a type parameter of its own, `of<T>(value: T): Box<T>`, is left out, like every function whose result is a class for a type that the caller chooses. The program cannot say `Box<T>`, and `new Box<string>()` is SIG03. A function without such an input, `make<T>(): Box<T>`, gives the choice for the default.

**Absence and type parameters.** `get(key: K): V | undefined` gives `V | null`. If `V` is itself `string | null`, both kinds of absence are one. That is so in TypeScript too, where `V | undefined` is then one union, so the description loses nothing. `Unknown` can be empty itself, so `{} | undefined` is `Unknown`. If `V` is `Unknown`, the backend keeps the outer absence apart ([section 7](#7-links-and-calls)).

**Type parameters.** A class whose only parameter is `K extends string` can be a `Store<"a" | "b">` of the library. Its type here has no place for `"a" | "b"`, so a method cannot take a `K`. A parameter that no used input mentions stands for its default, else for its bound, else for `unknown`. So `setTimeout<T = void>(delay)` gives `Task<void>`. What a parameter of a function stands for is put into the types of the inputs and the result before their forms are asked for, so TypeScript computes them: `addDays<D extends Date>(date: D | string)` takes a `Date`, and a result `Answer<T>` with `T = null` is an `Answer<null>`. `instantiate` in types.mjs does it.

### The inputs of a signature

**Places.** An ordinary input has one place. `...rest` has places by its type:

| Type of `...rest` | Places |
| --- | --- |
| `T[]`, `any` | any number, each with `T` or `any` |
| a tuple `[A, B?, ...C[]]` | one with `A`, one with `B` that can be left out, and any number with `C` |
| a union of these | those of each part, one after the other, as if they were signatures of their own |
| a type parameter with one of these as its bound | those of the bound |
| `[...A[], B]`, another type parameter and everything else | not known |

**One input for any number of values.** If the last place takes any number of values, the declaration has [an input for the remaining arguments](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/17-arrays.md#10-an-input-for-the-remaining-arguments): `join(...paths: string[])` is `join(...paths: Slice<string>)`. So a program gives single values, none, or a list or a part of one with `...`. The type of one value is the form of `T` inside of another type. A union stays a union there, so the values of one call can have different types. If the values can hold functions, the input is `owned<T[]>`.

- The numbers of inputs up to the last one with a fixed place are compared with the other signatures as before, and one more number stands for all longer calls. What an earlier signature takes is left out with its reason for that number.
- The call without any of these values is a declaration of its own beside it if several signatures of the function end in this way, because it would fit all of them, or if only these values say what a type parameter is.
- `T` can have no form of its own inside of another type, for example a union of two classes of the library. Then each number of values up to 8 is a declaration of its own, with one form for each value and at most 64 choices of them. `setMaxListeners` and `pipeline` of Node are such functions.

A signature whose places are not known is left out without its inputs, so it rules nothing out. A later signature with a call that it could take is left out too, for the inputs in front of `...rest` are known. The fewest inputs of a call go up to the last place that is required. An input in front of it that can be left out is then given as `T | null`.

**`this`.** The output calls an exported function without an object, a method with its object and a static function with its class. An input named `this` is no input of the description. Its type has to accept that object, and for an exported function and a function as a value the value `undefined`, as `void` and `unknown` do. Otherwise the signature is left out with this reason and its inputs, so that no other signature passes over it. A function of the program never uses `this`, so it can be given for every such type. A method that an object can lack (`close?(): void`) is not read as a value, because a call of the value would have no object.

### Several signatures

In `libraries/describe.mjs`, `Description` passes the access path, source
site and omission handler together to `#type`. It groups the kind of call
and receiver with the site in `#calls`. In `libraries/signatures.mjs`,
`calls` visits each signature through `describeSignature`. For each
argument count, `describeCount` uses `addCandidate` and `narrowInput`
to account for the choices left by earlier signatures. `leaveCall`
records an omission.

TypeScript takes the first signature that accepts the arguments. Its order is not always the written one: signatures with an input whose type is written as one literal (`"end"`, `1`, `true` or `null`, not a union or an alias) come first. `ordered` in signatures.mjs does the same as `reorderCandidates` of TypeScript 6. The link keeps the number of the signature as it is written. For each signature in this order, each number of inputs and each choice of parts of the unions there is one candidate:

1. An earlier signature that accepts the same inputs is the one that TypeScript takes. Then this candidate is never called and is dropped. Values of a fixed list are tested one by one, and only those that are left stay.
2. Two candidates with the same inputs in Tsonic, where the names of the inputs of a function do not count: the first one stays, with its values. The second one is left out with the reason `another signature has the same inputs in Tsonic` and with those of its values that the first one does not have. So `f(x: "a"): string` and `f(x: "b"): number` give `f` for `"a"`, and the call with `"b"` is refused with that reason. If the result of a candidate has no form, that is its reason, also if its inputs are the same as those of another one. If the second one has no such values, nothing is said about it: an omission would also refuse the calls of the first one, and TypeScript takes the first one for every argument that both accept. After `on(event: "end", …)`, `on(event: string, …)` is such a case. A call with another text is refused, because the texts of the first one are known.
3. `null` is a value of its own in these tests. If an earlier signature receives it, and all other inputs fit there too, the candidate loses `null` and keeps the rest. So `f(x: null): [number, number]` and `f(x: string | null): string` give `f` for a text, and `f(null)` is refused with the reason of the first one.
4. If an earlier signature would accept some of the inputs and it cannot be said which, the candidate is left out with this reason. An open type parameter is such a case, unless the input fits for no type at all: a text is no `T extends Stream` and no function `(x: T) => void`. That is tested with `any` for every type parameter. An earlier signature with a field that can be left out is another one, if the type of the candidate has no such field: TypeScript first looks for a signature for whose inputs the arguments are subtypes, and there such a field is required.
5. If an earlier signature takes some fixed values of a text or a number where the candidate takes any, the candidate stays. The calls with these values belong to the earlier one. If its result does not fit the result of the candidate, the values are left out of the candidate with the reason `an earlier signature takes these values`. So after `f(x: string): string` and `f(x: "end"): [number]` a call `f("end")` is refused, `f("start")` is a text, and a text that is not known is refused. In TypeScript such a text gives the result of the first one, which can be wrong when the program runs.

## 6. Facts

**`escapes`** is stated for every input that is lent and is not a text, a number, a truth value or one of these or `null`. It is `no`: a list is copied, and an object of the library is passed as another name for it, which is no loan. For an input that the result names as its origin it is `result`.

**The origin of a result.** The frontend asks which inputs a result can come from if it is a function or has an open type, because such a value can hold a loan. JavaScript holds its values itself, and the library gets no loan: texts and numbers are values, a list is copied, and an object of the library is another name for it. So every answer is true, and `libraries/origins` takes the one that restricts a program least:

| Input | Text for such a result |
| --- | --- |
| a value that is copied when it is given: a text, a number, a truth value, an `Unknown`, an object of the library, `null` | `owned<…>`. A program gives it in the same way, and the result does not depend on its variable. |
| the object of a method | `this: owned<C>`, for the same reason. So `open().reader()` works, and the function can outlive the variable. |
| a task that the library gets | as always. It holds no loan. |
| a function of the program | It is `owned` already and holds no loan, because the library can keep it. It is the origin if there is one. |
| a list, bytes, an error, a `T` | If there is no function, the first one is the origin, and one with a type parameter goes before the others. Then the result cannot outlive this variable. |

So `log(name: string): (text: string) => void` becomes `log(name: owned<string>): (text: string) => void`, and `map<T, U>(list: T[], call: (x: T) => U): U[]` becomes `map<T, U>(list: T[], call: owned<(x: T) => U>): origins<U[], call>`. A `Task<T>` needs no origin.

**Functions as inputs of functions.** An input that contains a function is `owned` on both sides: where the library calls a function of the program, and where the program calls a function of the library. So `cors(): (url: string, next: owned<() => void>) => void` fits `use(layer: owned<(url: string, next: owned<() => void>) => void>)`, the library can keep `next`, and a function of the program can use its `next` after an `await`. The reader counts the inputs of the functions in a result in the order of the text that it writes (part 14, section 9 of the specification), and states `calls` and `accepts` for each one that contains a function.

A function that the library gives has its text from the same rules. For a function of the program that the library calls, the result names all inputs, `(a: T, b: T) => origins<T, a | b>`, because the program decides which one it gives back.

### What is known about something left out

An omitted signature has one entry for each input. Each entry is a list of what the input can be. If no row of the list can be the argument of a call, the signature is ruled out. A type in a row has no `owned` around it, because who owns the value does not matter for a call that is refused.

| Row | Meaning |
| --- | --- |
| `{ text, kind, values }` | a type of Tsonic, what kind of value it is, and the values if there is a list |
| `{ kinds, native }` | a type without a form. `kinds` says which arguments could be meant: `text`, `number`, `truth`, `list`, `function`, `object`, `null`. An empty list means none. |

The kinds are those whose values TypeScript accepts for some choice of the type parameters: a text is no `object`. If that is not known, the first six are in the list. If one input has only empty lists, no call of a program can mean this signature. It is then only stated, without its inputs, if nothing else has its name ([section 6](#the-limits-of-the-reader)). `null` is there if the input can be `null` and no other row has a type with it. An input that can only be `null` or left empty (`null`, `undefined`, `void`) has no type in Tsonic, so its one row is `null`: the candidate is left out, and a later signature that takes `null` does not pass over it. [section 8](#8-native-files), says which calls these rows become. An example is `f(x: string): string` and `f(call: SomeFunctionWithTwoSignatures): string`: the second one is left out with the kind `function`, so `f("a")` is not affected and `f(() => …)` is refused with the reason.

**A type without a form beside one with a form.** An input of one signature can be `string | Iterable<…>`. A text is passed as a text, whatever other part of the union it also fits, so `text` is no kind of the other parts then. The same holds for `number` and `truth`. It holds for `list` only if no later signature takes this number of inputs: the program can have a list that only the part without a form takes, and it must not reach a later signature. **Example:** `writeFile` of `fs/promises` takes `string | Uint8Array | Iterable<string | Uint8Array>`. Without this rule every call with a text would be refused.

### The limits of the reader

The declarations of a library can need more than the frontend takes. What it takes is in one place, `support.mjs`:

| Field | Value | Meaning |
| --- | --- | --- |
| `data` | no | plain data with parts that are not copied or that can be of any type (`Unknown`), and a list of values for a field. The frontend copies a value of a library field by field, so it takes only fields that it can copy, and no statement about a field ([part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md), section 5). |
| `names` | `string`, `float64`, `boolean`, `void`, `never`, `null`, `owned`, `Slice`, `uint8`, `[]`, `Error`, `Task`, `Unknown` | the names that the text of a declaration can use, besides the types that the answer declares |

A declaration that needs more is left out with the reason `not supported yet` and what is missing, for example `not supported yet: plain data that is not copied`. Its inputs are known, so it rules calls out like any other omission. An input whose type cannot be written is given by its kinds. An omission with an input that no value of Tsonic can be, such as a `symbol`, rules nothing out, so it is dropped if something with its name is declared, and else stated without its inputs. The frontend takes an input without kinds for one of which nothing is known. A class that is left out covers its members. Another name for it is left out with the same reason. An export with a reserved word names a function by a declaration id. After filtering, this id must belong to a surviving signature of the same function. If the reader leaves out every signature, the exported name carries the reason of the original declaration. An omission of a member refers to the retained class in the same module. So everything in the answer of the reader is either passed on or omitted with a reason, and a test counts both.

**Type parameters of functions** are declared as they are. A program chooses the types, and each choice is checked like a declaration with the types written out. The frontend refuses a type with a loan or with something to release. A function as a `T` is refused too: an input with the type `T` is lent, and a library could keep the function that it gets there. An input that contains a function by its type is `owned` and says how it is called.

**Classes.** The answer has no class with type parameters ([section 5](#5-forms)). The compiler copies plain data field by field, so each field has to be a value that it can copy. From this follows:

- An optional field that cannot be declared is left out alone, and the output never passes it.
- A required field that cannot be declared leaves the whole class out, because no object can be made without it. What uses the class is left out then too, and this is repeated until nothing changes.
- A field with a list of values has no place for the list. If it is required, it becomes `readonly`: the constructor has the list, and nothing can change the field later. If it is optional, it is left out.

`node-types.test.mjs` gives the frontend everything in Node with these limits.

## 7. Links and calls

A link says how the output reaches a function of a library. The frontend never sees it. The reader makes one for each declaration, with the id that the frontend got.

After the check the command asks the backend for the functions without a body that the program can reach, `externals(program)`. For each one with a link of the reader it gives the link to the backend: `linkFunction` with the import and the form of the call, then `linkValue` for each conversion ([part 1](01-output.md#8-selection)). Links that the program does not reach are not passed on. The classes of plain data are passed with `linkObject` and `linkField`, without the fields that `support.mjs` left out.

**One owner for each comparison.** Each one is made where both sides are known, before anything is written.

| Finding | When | Who |
| --- | --- | --- |
| no link, two links, a link that does not fit | the number of rows with this id is not one, or the conversions do not fit the inputs | backend |
| another state | the files of the library are not those that were described | command |
| cannot be loaded | the output is in a place from which the name of the import leads to another copy of the package | command |

For the second one the reader gives the folder of each described package and the files that it has read, and `contentOf` computes the state again when the links are made. For Node itself this is the package `@types/node`. All findings of the command are printed, and nothing is written then. The code is `JS_PROVIDER` for all of them.

A link has the native module, how the export is reached, the kind (`function`, `method`, `static`, `new`, `read`, `write`, `base`, `data`, and `make` for the constructor of plain data), the types of TypeScript for its inputs, and one conversion for each input and the result:

| Conversion | To the library | From the library |
| --- | --- | --- |
| same | the value | the value |
| text | the value | checked |
| nullable (of, empty) | `null` as `null` or `undefined`, as the type says | both become `null` |
| bytes | the part, copied | copied |
| list (of) | a new array | a new list |
| spread (of) | the elements as inputs of their own. The array of the program is spread itself if it has only these elements and none of them changes. | |
| data (id) | a new object with the fields that are not `null`, and the fixed ones | |
| function (inputs, result, rest) | a function that converts its inputs from the library and its result to it | the opposite |
| promise (of) | native promise, convert only a changed payload | |
| task (of) | | native promise, convert only a changed payload |
| sequence (of) | the sequence itself, which `for await` of JavaScript takes | an async sequence |
| view | bytes without a copy ([section 8](#values-of-a-native-file)) | the same |
| record (type) | a new object, made by a function of the module | the same |
| slice (of) | a new part of a new array | the same |
| error | the error | any thrown value as an error with a text |
| unknown | the value | `undefined` as `null` |
| type (index) | that of the type argument | the same |
| union (of) | by the part of the union | the first part whose test fits |

`Unknown | null` has two empty states, and JavaScript has two empty values. If the type of the library says `undefined` for "nothing", only `undefined` is the absence, and `null` is an `Unknown` that holds nothing. If it says `null`, or both, each of them is the absence.

The conversion of a type argument follows from the type that the program has there: text for `string`, bytes for `uint8[]`, and so on. It is the same for every read and call of that object.

### Values

- A handle is the object itself. A copy of it is the same object, two handles are compared with `===`, and it never goes to another thread. In `layout/model/shape` it has a form of its own and not that of a class, because the program sees no field in it.
- Options and other plain data are a class of the category `value`. In the program such a value is an object with all fields of the class, like any other class. For the library it is a new object with the fields that are not `null` and with the fixed ones. A result of this kind is a handle, and its fields are read when the program asks.
- An array that a library returns is copied into a list, because the library may keep it. The other direction is copied too ([section 5](#5-forms)). For bytes, the visible part is copied into a new plain `Uint8Array`. The `slice` of a `Buffer` would share the memory, and that of `Uint8Array` would give a `Buffer` again, so the list would have two kinds of storage.
- A task is a native promise on both sides. Selection still checks transfers of ownership. An identity conversion does not add a turn. For a library input to the program that can be a value or a promise, use `Promise.resolve` to give both the same representation. It preserves an ordinary promise. Normalize a foreign rejection at a source handler or at the conversion of a changed result. A native promise passed through unchanged retains its reason for a native caller.

**Conversions and types.** A conversion is applied together with the type that the program has at this place. The type says what the conversion does not say again: whether the value is a list or a slice of one, whether a union has tags and which number each of its types has, and which class plain data has. So a link has no second description of these forms that could differ from the first.

| Value | From the library | To the library |
| --- | --- | --- |
| list | `value.slice()`, or `value.map(item => …)` if the elements change | the same, for a slice `v.data.slice(v.start, v.start + v.count)` |
| list of `T`, if `T` is `uint8` | `bytesOfNumbers(value)`. The library has an array of numbers and the program the storage of bytes. | `copyNumbers(v.data, 0, v.count)`, for a slice with its start and end |
| value of type `T` | the value itself, in both directions. The library got it from the program and knows nothing about it. | |
| bytes | `bytesFrom(value)`, a list of `uint8` with a copy | `copyPart(v.data, 0, v.count)`, for a slice `copyPart(v.data, v.start, v.start + v.count)` |
| plain data | does not occur | a function of the module for each class, below |
| task | the promise, or `value.then(receive)` | the promise, or `value.then(give)` |
| async sequence | the iterable, mapping only a changed item | the same in the other direction |
| plain sequence, if its items change | `itemsOf(value, receive)` | `itemsOf(value, give)` |
| bytes of a native file | `takeBytes(value)`, for a slice `partOf(plainBytes(value))` | `viewOf(value.data, 0, value.count)`, for a slice with its start and end |
| error | `errorFrom(value)` | the error |

**Plain data.** The module has one function for each class of plain data that it gives to a library:

    function give(value) {
        const made = { path: value.path, withFileTypes: true };
        if (value.recursive !== null) made.recursive = value.recursive;
        return made;
    }

The constructor of such a class is no function of the library either. The module writes it: `function MakeDirectoryOptions() { return { recursive: null, mode: null }; }`. Its inputs are the required fields in their order.

### Calls

**Members.** A method gets its object as the first input: `function isFile(self) { try { return self.isFile(); } … }`. A constructor is called with `new`, and a static function is a member of what the import gives. A field of a handle is read by one function and written by another. `asBase` returns its input.

**A call.** For each function of a library that an output module uses, the module has one function of its own. It converts the inputs, calls, converts the result, and turns whatever is thrown into an `Error`:

    import { readFileSync } from "fs";
    import { errorFrom, textFrom } from "./runtime/library.mjs";
    function readFileSync_1(path, options) {
        try {
            return textFrom(readFileSync(path, options));
        } catch (error) {
            throw errorFrom(error);
        }
    }

It is used for every call and wherever the program uses the function as a value. The conversions are written into it, so nothing is looked up when the program runs. An import is written once in each module, also if several functions come from the same object.

- **Reason for a function of its own:** an expression at the call has no place for the `try`, and a handler around the call would catch the errors of other code too.
- An error of the program that passes through a library on its way back is the same object afterwards, because `errorFrom` keeps an `Error` with a text.
- **A function of the program** that a library gets is passed itself if nothing has to be converted, for example `(index: float64) => void`. Else it is an arrow that converts, a new one each time it is passed. So a library cannot find it again by its identity then. If the last input is `...args`, the arrow takes the rest in the same way, and the program gets one list.
- **A function of a library** that the program gets is an arrow in every case, because what it throws has to be converted.
- `null` and `undefined` from a library become `null` with `??`. For the other direction the link says which of the two the library expects.
- **A union** from a library is converted by the part whose test fits: `typeof` tells a text, a number, a truth value and a function apart. `Array.isArray` tells a list, and `instanceof` bytes and an error. An object of the library is what is left. If the union of the program has no tags, only parts with a conversion are tested. If it has tags, because two of its types are objects for JavaScript, the value gets its tag here and loses it on the way out. A type that has a constructor signature is not in a union: `typeof` calls such an object a function.

## 8. Native files

For `render.ts` the native file is `render.mjs` beside it, or in the place that `native` in `tsonic.json` names. Each function has the export with its name. Overloads share one export. The rules are in `render.rules.json` ([part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md), section 4).

**The exports.** For each function that the program can reach, `exported` reads the native file as text and takes the names that it exports from the parser of TypeScript. It does not run the file. If the file or the export is missing, the command ends with `JS_PROVIDER` at the declaration. A file with `export *` can have more names than its text shows, so a missing name is left to Node there.

**The import** (B9 in part 13). The output refers to the file in place. `pathTo` and `named` in `reader.mjs` make the text, and `planned` for the file of this package that its own first build has not put in its place yet:

| File | Import |
| --- | --- |
| of the package itself | the path from the folder of the output |
| of an installed library, and Node finds it by the name of the npm package and its path there from the folder of the output | this name: `@tsonic/node-js/src/process.mjs` |
| of another installed library: one inside of another library, or one whose `exports` leave the file out | the path from the folder of the output. Such an output works where it was built, and not when it is installed elsewhere. |

`named` gets the files of all libraries at once and asks Node: one new process in the folder of the output, or in the first folder above it that is there, calls `import.meta.resolve` with each name. This function asks from its own module, and a text that Node evaluates is a module of the current folder. The process starts without `NODE_OPTIONS` and without the options of the one that builds, so only the default conditions count. The real path of what it finds has to be the file. `require.resolve` has other conditions, and the lookup of TypeScript, which the reader uses for described packages ([section 7](#7-links-and-calls)), prefers types.

A path or a name has the form of a URL. A native file is loaded when the output is loaded. It must do nothing then that can be noticed, also not through what it imports: it may prepare private data, and it may not print, open or write something, start a thread or register a function. Its author guarantees this ([boundaries](https://github.com/tsoniclang/tsonic/blob/main/spec/current/BOUNDARIES.md)); the compiler does not test it.

**Classes.** The native file exports the class with its name. Read the class and the constructor decision from the shared external operation. The link id is opaque. `Box.constructor` is `new Box(…)`, a method is called on its object, and a static function on the class. An object of a class with the category `handle` is what the file made, and the program only passes it on. A class with the category `value` has its fields in the object. The program reads them there and copies an object with exactly these fields, so the file must not expect the prototype in a value that it gets back. A method of such a class is therefore a static function in the file, which gets the value as its first input:

    export declare class Point implements ImplicitlyCopyable { x: float64; y: float64; constructor(x: float64, y: float64); sum(): float64; }

    export class Point { constructor(x, y) { this.x = x; this.y = y; } static sum(point) { return point.x + point.y; } }

`point.sum()` is `Point.sum(point)` in the output. If the file has only an ordinary method, the class has no such function, and the command ends with `JS_PROVIDER` at the declaration. Resolve a local export such as `export { Local as Point }` to its declaration before indexing methods. Check the methods of `Local` under the exported name `Point`, even if the declaration follows its export. An unrelated unexported class contributes no methods. A re-export from another module supplies no local declaration.

**Owners.** An object of a class with the category `owner` is what the file made as well, with one owner in the program. The private fields in the text say what the object contains, and the output never reads them. The rules state `release`:

| `release` | In JavaScript |
| --- | --- |
| `platform` | nothing is written. The garbage collector frees the object. |
| `finish` | the program calls the method that finishes the object, as every method |

JavaScript has no release that a library could run for the values it holds, and no copy of an object that knows the types of the program. So `selection/owners` answers `JS_PROVIDER` at the class in two cases:

- A type in the program puts a value with a release into the class, such as `Deque<File>` where `File` has a `@drop` method. The library holds the value, and nobody would release it.
- The class `implements Copyable`. Its author writes a method that makes the second object.

**Example:** `Deque<T>` with `private items: T[]` can hold a `Camera` of the program without a release, and `move(deque)` can be an interface value if the class implements the interface.

### Values of a native file

A native file is ordinary JavaScript. It knows nothing of the runtime of the output, imports nothing from it, and its authors work by this table. It is not the table for a caller in JavaScript that uses an exported function of the program. Such a caller gets the values as the program has them ([embedding](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/javascript/embedding.md)).

| Type | On the side of JavaScript |
| --- | --- |
| integers up to 32 bits, floats | `number` |
| `int64`, `uint64` | `bigint` |
| `string`, `boolean` | the same |
| absence | `null`, never `undefined` |
| nothing, as the result `void` | whatever the function gives is ignored |
| `uint8[]`, a fixed array of `uint8` | `Uint8Array`. A `Buffer` is one too. |
| `Slice<uint8>` | a `Uint8Array` on the bytes of the part |
| another list, another fixed array | an ordinary array |
| another slice | `{ data, start, count }`: the elements of the array `data` from `start` on |
| a record type | an object with these fields |
| a function | a function |
| `Task<T>` | a `Promise` |
| `Sequence<T>` | a generator: an iterator with `next` and `return` |
| `AsyncSequence<T>` | an async iterable: what `for await` takes, such as an async generator or a readable stream of Node. Releasing an unread iterable never opens an iterator and calls `return` only if present. |
| a class without a body, of the category `handle` or `owner` | the object that the file made |
| a class without a body, of the category `value` | an object with the declared fields |
| an error | an `Error` |
| a union whose members have different results of `typeof` | the value of its member |
| `T` of a generic function | the row of the type that it stands for |
| an input `mut<Slice<uint8>>` | a `Uint8Array` on exactly these bytes. What the file writes there is in the list. |
| an input `mut<Slice<T>>` of other elements | `{ data, start, count }`. The file may write `data[start + i]`. |
| every other place, `mut<T>`, also `mut<uint8[]>` | two arguments: an object, and the name or the index of the place in it. In it is the value as the program has it. |
| everything else: a class of the program, a map, a `Shared`, a position, a union of two types with the same `typeof` | the object of the program. A native file only passes it on. |

**A class of the program is passed on as it is,** also if it contains bytes or a task. Its form is not promised. So a function of the library that wants to give such an object to its native file gives it the fields as inputs, or a record type.

**Native fields.** A JavaScript wrapper supplies the fields in its declaration. Checking never runs the wrapper to inspect a returned object. The native layout checks of the statically typed targets require metadata that a JavaScript object does not supply.

**What is converted.** Convert bytes and other differing values, including inside a promised result, iterator item or function signature. They are converted where they stand by themselves, behind `| null`, as a member of another union, as an element of a list, a field of a record type, the result of a task or an item of a sequence. A place is never converted, because it is the storage itself. A slice for change is no place, also not in a function type: its elements can be written, but nothing puts another slice there ([part 3](03-loans-and-releases.md#3-which-form-a-loan-gets)). The type decides everything, so the rules of a native file say nothing about it. A function without such a type is called directly, as before, and costs nothing.

`selection/native` finds the types that change and makes the conversion of each one, in the form of [section 7](#7-links-and-calls). `emit/adapters/library` writes the function of the module with them, as for a described library. A record type with something to convert has one function of the module for each direction, like plain data, so it can contain itself. Each record field goes through its own conversion. A loan can be a field of a class, never of a record (compiler part 20). A slice can be passed directly, never as an arm of a union (compiler part 17). There are two differences from a described library:

- **Errors.** What the function throws is not changed. The reason of a `Promise` becomes an error with a text, because it can be anything.
- **Bytes are not copied.** The declared type says who owns them, which a `.d.ts` file does not:

| Bytes | Form | What the native file can do |
| --- | --- | --- |
| an `owned` input | the array of the list, or a view of it if the list has room behind its end | keep and change them |
| a lent input, a slice | a view on the storage | read them until the call has ended |
| a slice for change | the same. It ends where the part ends, also if the list has room behind it. | read and write them until the call has ended |
| a result, an input of a function of the program | The list takes the array over. A `Buffer`, which can be a part of a larger array, becomes a plain view of its own bytes. | nothing more: it has given them away |

A function that returns a task has ended its call when it returns the `Promise`. So if it needs bytes afterwards, it takes them `owned` and gives them back in its result.

Reading a file or a socket makes one small object for each piece, whatever its length. The author answers for the last row:

- A buffer that the file fills again, such as one buffer for every `read`, is given as a copy of the part that was read: `new Uint8Array(buffer.subarray(0, count))`.
- A small `Buffer` from `Buffer.from` or `Buffer.allocUnsafe` lies in the common pool of Node. Node gives a part of the pool to nobody else, so it can be given away without a copy. It keeps the whole pool in memory as long as it lives. For small pieces that live long, `Buffer.allocUnsafeSlow` or a `new Uint8Array` has memory of its own.

**Tasks on either side.** A native function that gives a promise needs no protocol adapter. Keep rejection handling at the consumer in [part 5](05-tasks-and-threads.md#4-await). Convert a rejection to a language error where the program receives it. A function can only hand over a task it owns. Lending a task, also through a containing value, remains JS_PROVIDER at the declaration. The check is independent of payload conversion.

**An async sequence from a native file.** Use the iterable's own iterator. Request one piece at a time. A premature loop exit awaits its return when present. An outstanding request can delay it. Before the first request a generator has no active cleanup. If the library must stop a stream that nobody reads, keep an independently owned handle with an explicit operation to stop it.

    // body.ts
    export declare function pieces(head: Head): AsyncSequence<uint8[]>;

    // body.mjs
    export const pieces = head => head.body;

    // in a program
    for await (const piece of pieces(head)) size += piece.count;

**A function.** One that has something to convert is an arrow of the module, and what it owns can still be released through it. The program calls such a function of a native file like one of a described library, so what it throws becomes an error with a text.

**A callback kept by a native file.** The file owns the function. On the program thread call `callback.release?.()` exactly once after the last invocation or detachment, including cancellation, removal of a listener and the final event or release of its source. Detach first. If the function is running, finish its call before release, also on failure. A release error follows the same path as a callback error. Preserve the declared effects of the operation that detaches it. JavaScript does not guarantee release of a listener still attached at process exit. See [part 14 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md#7-one-form-for-each-kind-of-thing).

**Stopping the work.** Dropping a promise cannot abort the underlying operation. A library can expose a stop handle independently. A value owned by the running body is released when that body actually unwinds. A response that can outlive its function keeps its handle while the caller reads it.

    // fetch.ts, in a library
    declare class Head implements ImplicitlyCopyable {}
    declare class Stop implements ImplicitlyCopyable { constructor(); now(): void; }
    declare function get(address: string, stop: Stop): Task<Head>;
    declare function pieces(head: Head): AsyncSequence<uint8[]>;

    class Open {
        private readonly stop: Stop;
        constructor(stop: Stop) { this.stop = stop; }
        @drop end(this: mut<Open>): void { this.stop.now(); }
    }

    export class Response {
        private readonly head: Head;
        private readonly open: Open;
        constructor(head: Head, open: owned<Open>) { this.head = head; this.open = move(open); }

        async size(this: owned<Response>): Task<uint32> {
            let sum: uint32 = 0;
            for await (const piece of pieces(this.head)) sum += piece.count;
            return sum;
        }
    }

    export async function fetch(address: owned<string>): Task<Response> {
        const stop = new Stop();
        const open = new Open(stop);
        const head = await get(address, stop);
        return new Response(head, move(open));
    }

    // fetch.mjs
    export class Stop {
        #controller = new AbortController();
        get signal() { return this.#controller.signal; }
        now() { this.#controller.abort(); }
    }
    export const get = (address, stop) => fetch(address, { signal: stop.signal });
    export const pieces = head => head.body;

| Stage | What happens |
| --- | --- |
| before the head has arrived | the running function still owns the handle. Aborting now requires a separate operation. |
| while a piece is awaited | the response remains live until the request finishes or the library aborts it |
| after the last piece | `now` is called too, and `abort` does nothing for a request that is over |

The library makes the `AbortSignal` and decides what stopping means. If `open` stayed in `fetch`, its release at the `return` would stop the answer that is still to come.

## 9. Loops over a library

The reader describes no loop. A list that a library returns is copied, so the loop over it is that of a list ([part 4](04-functions.md#9-loops-over-values)). Any other type that JavaScript could loop over, such as `Iterable<T>` or an iterator, is a handle with the functions that its package gives it.

## 10. Unknown

- `Unknown` is the value itself. `undefined` becomes `null` where it comes in, because the language has one state for both and `void 0` marks empty storage here.
- A union with `Unknown` always has tags, also after type arguments are put in. Absence of the union stays `null`, and an `Unknown` that holds nothing is `{ tag, value: null }`. An object of a library that itself has the fields `tag` and `value` is inside such an object and is never read as one.

What comes back to a library is in [section 7](#7-links-and-calls). The operations of an `Unknown` are a test and a reading for each type (emit/values/unknown).

## 11. Functions of the interface

The words of [section 3](#3-reading) are the calls of `Answer`, and `command/describe` makes them in the order of the reader:

| Question of the shared command | Answered by |
| --- | --- |
| which packages can a package see | `command/target` delegates to the shared `command/package/npm.ts` |
| what does a library contain | `describe` of `libraries/describe`, through `command/describe` |
| how is a function of a library reached | `command/links`, for the functions of `externals(program)` |
| has the library changed since it was described | `contentOf` of `libraries/homes` |

`command/target` says which file answers which question ([part 7](07-command.md#1-files)).

## 12. Tests

Three proofs: TypeScript takes for each described call the signature that its link names. The described calls give on Node what a direct call gives. The text of each module has no error of syntax, and each name in it is declared there or comes from `refers`.

Call a function from a native file and let the file call one from the program. Check that changing a place uses the original base and the right key, including a returned place, and that a loan for reading receives the value. Include a function inside another value and one that receives a function. Convert bytes in the same call to check the position of the next argument.

Use both public links for absence with `Unknown | null` and lists. Check the result in both directions, including a present `Unknown` that holds `null`. In packages check the arguments of a rest callback and distinguish an error, a list and bytes in a result. In native files check the shape and contents of bytes in a sequence, a slice, a fixed array, a record and a function in a union.

The stand-in in `describe.test.mjs` keeps the rules of part 11 that the reader can break: an id is used once and declared before a fact names it, no kind comes twice, a member follows its class, every operation has `requires` and `thread`. It runs with these limits and with everything switched on.

The files are in [part 8](08-tests.md#1-files).

## Kernels

A native operation may take a kernel as described in shared part 25. Host reach excludes its device-only body. The JavaScript output supplies no executable device function and never simulates a launch. Check the same refusals as the native command, the empty device list and ordinary CPU uses of the same helpers.

Use `Program.kernels.deviceOnly` for both named functions and arrows. An arrow keeps its host capture evaluation and cleanup. Its value is an inert scalar, or an object with a release method if the captures need one. Skip the device body in the output depth check too. Evaluate every argument once in order. In a native call replace only the argument marked `accepts: kernel` by `null` after evaluation, even when the function also has a host use. Input rules exclude the receiver. The package handles unavailable devices.

For a program with launches the pre-emission site list tests device operations against host reach from the application or all library entries. A device-only native function has no JavaScript provider. Ordinary native declarations and a device operation also reached on the host keep their existing checks.
