# 6. Libraries

**Before publication.** The JS package reader in sections 1–6 describes TypeScript declarations and provides candidate host bindings. It never runs a package. These reader rules apply before checking. Tsonic libraries, including `@tsonic/node-js`, use their own sources. TypeScript declarations in a Tsonic package serve editors.

**After publication.** Use P0 `External` and P24 selected applications. A checked condition adds no wrapper. Use the supplied callbacks, passing modes and origins.

Select a binding by rules id and validate the actual closed application. Use `mayFail` at entry, `executionMayFail` for later delivery and `closeMayFail` at disposal. Keep the declared return and thread behavior, including a nonreturning use. Never skip a needed observation because entry cannot throw.

Use the `normal` or `failure` write field on the corresponding exit. None needs no write back, Contents needs a live referent and Replace the writable location. Respect retained and plain passing. AboveMinimum and Residual name preconditions already checked. Text, Number and Truth allowed values add no JS dispatch. Read callback rules by receiver or argument and any numbered place. Keep a later callback alive. Validate overlapping use against the provider, respect a refusal and use the kernel rule below. An unstated rule grants nothing extra.

The JS SIMD provider uses typed arrays and separate rounded operations. Memory adapters use Uint8Array for bytes, Float16Array for fixed halves and Array otherwise. Required native addresses have no JS representation. Reject such a provider use at its site.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| libraries/package.mjs | package identity and isolated Node lookup for native files and npm imports | declaration lookup and TypeScript |
| libraries/find.mjs | from a checked source or an installed name to the library: folder, version, declaration, real executable and format, matching from the output | types |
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
| libraries/requests.mjs | matching a written declaration to one projected callable and retaining its conversions | file lookup policy |

| File | Owns | Excludes |
| --- | --- | --- |
| command/reader.mjs, steps.mjs, support.mjs | [part 7](07-command.md#1-files) | |
| selection/library, selection/conversion | the links and conversions as the backend stores them ([part 1](01-output.md#8-selection)) | reading types |
| selection/native | the conversions of a native file, from the types of the program ([section 8](#values-of-a-native-file)) | what a conversion does |
| emit/adapters/library | the function of a module for a function of a library: conversions, the call, the error ([section 7](#7-links-and-calls)) | which link a function has |
| emit/adapters/convert | a value on its way into a library or out of it ([section 7](#7-links-and-calls)) | the call: `emit/adapters/library` |
| emit/values/unknown | the operations of an `Unknown` ([section 7](#7-links-and-calls)) | |
| src/runtime/async/library.mjs | a text and an error of a library, and the methods of `Unknown` | |

`libraries` imports nothing from `src`, and `src` nothing from it. `command/reader.mjs` is the only file of the command that uses the reader. It loads it when a program has a name for npm, because loading TypeScript takes about 0.2 seconds.

## 2. Finding

1. A short built-in name such as `fs` denotes Node itself. Read the importing package's [local declarations](#local-node-declarations). The name `node:fs` belongs to the library with the prefix `node:`. Look it up by rule 2.
2. Any other installed name is looked up as Node does for an `import`, from the folder of the package that asks: once for the file with the types, and once for the file that Node loads. `exports` can name different types for `import` and `require`, and `typesVersions` other ones for a version of TypeScript. The source that asks is a module, so the types for `import` count. The second file is not run. Its format is that of its ending, else the `type` of its package, else whether it has the syntax of a module.
    If nothing is found, the answer says that no installed package provides the name, and which name a package has to declare for it: the part up to the first `:`, else the name of the package on npm. The text is the same for every name. The reader knows no library in Tsonic, also none of ours, because anybody can provide a name such as `js:globals` ([part 13 of the design of the language](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md), section 6). The handbook says which package to install.
3. **Identity:** the name, the version, and the place of the package relative to the folder of the application. Resolve both folders to real paths before computing the relative path. So two copies of one version are two libraries, and the ids do not contain a path of the computer.
4. **The types of Node in a package.** A package must supply the names used by its declarations. Resolve host imports within the declaring package. A missing global type remains unresolved. Never inject all Node names into the project.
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

### Explicit JavaScript source imports

Part 13 N1 selects the source. The target gives the collector `.js` as
its source ending. Attached providers keep the separate `.mjs` ending
of section 8. The command passes the same nullable `Use.source` through
both reader transports. Only null requests installed lookup. The shared
command owns aliasing, ambiguity, system choice and containment.

For `import {draw} from "./art/pen.js"`, take the exact supplied file
and its adjacent `pen.d.ts`. Require both to be readable files. Report a
missing declaration or invalid unit at the import. Do not probe other
extensions or run the source. Use the actual Node format. Bind this
request in the TypeScript program to the declaration even if the source
folder differs from the package folder. Resolve its dependencies in that
declaration's own context. Use the same exports, omissions, conversions,
facts and calls as for installed modules (part 14, Native source imports).

Keep the declaring file's real home for types across re-exports. A project
needs no npm name or manifest. Distinguish two installations and two
directories containing `pen.js`. Include the consulted declarations, the
source and its format evidence in the state checked at link. Emit the
selected file in place. Use the escaped path from the output for the
application. For a dependency use the package name and subpath only
when the isolated Node lookup reaches that exact real file (part 13 B9).
Otherwise use its escaped path. Retain the installed resolution checks
for ordinary package names.

Part 21 §7 protects the reader's inputs even for an unused import. Keep
the spelling used before resolving a link. Register the declaration,
its consulted type dependencies, source and package metadata through
`output.uses` when supplying links. Preserve the selected order of calls.
Check a declaration re-exported from the output folder. The writer must
refuse replacement with FILE04 and keep that declaration intact.

Exercise both transports, changed inputs, missing and invalid files, two
equal basenames, a re-export, a class and a call. Check the emitted import
from a nested output. A module that throws on load must be safe to inspect.

## 3. Reading

The reader for npm needs the compiler of TypeScript, so it is a native file. Its answer has many small rows of different forms, and a description of such objects is not possible yet. So it gives them one after the other: `next()` goes to the next step, `word()` is its name and `text(i)`, `number(i)`, `truth(i)` are its values. A step is one call of `Answer` or of the backend and has its name. `describe.ts` and `links.ts` make the call. Validate each word in every position including separators and end. An unknown word inside a call ends the command with a protocol error. Never translate it into a separator.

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
| absent | the names that a program imports and the package does not have. If the package has no types for the module, for example an empty file for `sys`, each name is left out with that reason. |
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

Preserve all parameters of a callback including inputs after a promise. For `(t:Task<int32>, n:int32)=>void` the JS adapter passes `f(t,n)` with both conversions. Observe a stored t as in part 5. A first input does not describe the rest.

**Functions as results** have only the inputs that are required. A function whose number of inputs is not known, or that needs an object as `this`, is left out.

**Classes.** Constructors, static methods, methods, fields and accessors. A field is read with a function without inputs, and written with one that takes the value if it is not `readonly`. Inherit the real members with the chosen type arguments. For `Names extends List<string>`, call `names.at(0)` on the same object. Do not add a member for changing its type. An object with its own methods and a promise component remains a handle. A declared function returning the promise can expose the task. A class whose name is not imported has no constructor in the description. `this` as a result is the class itself.

**Classes and interfaces with type parameters.** The program cannot choose the types of such a class. So it is described for the types that the package names, as a class of its own without type parameters: `Box<string>` is `Box_string`. TypeScript puts the types into the members, and their forms follow from that.

- **When.** If one of the type parameters has no bound. If all of them have one, as in `Moment<Valid extends boolean>`, there is one class for all choices, because every result fits the bounds. A result `List<Valid>` of such a class is a `List_boolean`, and its constructor makes the object for the bounds.
- **The bare name.** `import { Request }` and `new Store()` mean the choice where each type parameter is its default, else its bound, else `unknown`. This class has the name of the declaration, also where the package writes the same types out.
- **Other choices.** The name gets the short name of each type behind it, up to the last one that is not that of the bare name: `Store_string_float64` for `Store<string, number>`, `Answer_User` for `Answer<User>`, `Box_string_list` for `Box<string[]>`. A type without a name is `object`, `function`, `tuple` or `union`: `Request_object_Body` for `Request<{ id: string }, Body>`. If this part is longer than 60 characters, it is `other`. A name that is taken gets a number, as every other one. A program can import it, if something that it uses needs it. In a finding the class has this name, and the name in the library is the type of TypeScript: `Request<{ id: string; }, Body>`.
- **The same class.** Two choices with the same types are one class, through whatever import, function or alias they come. Two types without a name are the same if they have the same fields with the same types and each one fits the other. `any` is `unknown` here, because both are an `Unknown` in the program: a `Box<any>` is a `Box`.
- **Different choices** are two classes, and nothing converts one to the other. TypeScript lets a `Box<string>` be a `Box<unknown>`, and a `Box<any>` be a `Box<string>`. Here an input with one of them does not take the other. It is refused, and never read with the wrong types.
- **Classes that contain themselves.** `next(): Node<T>` is the class itself. `next(): Node<Node<T>>` is a new class each time, without an end. So a type with more than five types inside of each other is left out with the reason `types inside of each other without an end`.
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

`node-types.test.mjs` gives the frontend every declaration used by the Node provider with these limits.

## 7. Links and calls

A link says how the output reaches a function of a library. The frontend never sees it. The reader makes one for each declaration, with the id that the frontend got.

Pass [part 1](01-output.md#8-selection) requests to the reader in application order. Use P24 `Supply` for link positions. Validate conversions and accessible fields for each application before sharing the emitted binding.

**One owner for each comparison.** Each one is made where both sides are known, before anything is written.

**Trust.** For `import {f} from "p"` read existing metadata, declarations and native export syntax as data. Never run `import("p")` to discover its exports. The emitted import runs package code. Install scripts or tools that generate descriptions can also run third-party code. Use them only with trusted inputs. Checking an existing description does not authorize running its generator.
| Finding | When | Who |
| --- | --- | --- |
| absent, repeated or incompatible link | Supply reports missing or repeated at a used position, or JS conversions fail to fit that application | shared matching, JS validation |
| another state | the files of the library are not those that were described | command |
| cannot be loaded | the output is in a place from which the name of the import leads to another copy of the package | command |

For the second one the reader gives the folder of each described package and the files that it has read, and `contentOf` computes the state again when the links are made. For Node itself this is the package that supplied the local declarations. The command reports native file validation errors at their declarations before emission. It can report several missing exports. For a failed reader link return one `refuse` step with its reason and provider id, in selected order. Use the first demanding application of that id and its generic instance, just as for an incompatible binding in the backend. Stop at that refusal. All these failures use `JS_PROVIDER` and write no output.

Resolve the exact import, including its subpath, with the isolated Node lookup of section 8. Save the real executable file at description time. Use that file for the format. For each requested name keep the files of all its requesters, even where one declaration is shared. At description time batch distinct imports in one isolated Node query per requesting folder. At link time use one fresh batch for the output directory. Keep neither answer between commands. Require the same real declaration and the same real executable for every requester of that name. A missing file or a different copy is a located JS_PROVIDER refusal. Built-ins keep their canonical Node identity. Do not load package code.

In `test/libraries/describe.test.mjs` install p at the root and another p below a dependency. Give them one hoisted @types/p. Exercise the same export from either and both requesters, a subpath, and a link to the same real file. Only matching executable identities pass.

A link has the native module, how the export is reached, the kind (`function`, `method`, `static`, `new`, `read`, `write`, `data`, and `make` for the constructor of plain data), the types of TypeScript for its inputs, and one conversion for each input and the result:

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
| unknown | unwrap the native payload | keep a tagged payload, with foreign undefined mapped to absence |
| type (index) | that of the type argument | the same |
| union (of) | by the part of the union | the first part whose test fits |

`Unknown | null` has two empty states, and JavaScript has two empty values. If the type of the library says `undefined` for "nothing", only `undefined` is the absence, and `null` is an `Unknown` that holds nothing. If it says `null`, or both, each of them is the absence.

The conversion of a type argument follows from the type that the program has there: text for `string`, bytes for `uint8[]`, and so on. It is the same for every read and call of that object.

### Values

- A handle of a known object is the object itself. Give `identity: yes` with category `handle` for a TypeScript object or an intersection of object types. A copy names the same object. Compare two handles with `===`. Do not grant identity to plain data, a scalar brand or an uncertain type. A handle never goes to another thread. In `layout/model/shape` it has a form of its own because the program sees no field in it.
- Options and other plain data are a class of the category `value`. In the program such a value is an object with all fields of the class, like any other class. For the library it is a new object with the fields that are not `null` and with the fixed ones. A result of this kind is a handle, and its fields are read when the program asks.
- An array that a library returns is copied into a list, because the library may keep it. The other direction is copied too ([section 5](#5-forms)). For bytes, the visible part is copied into a new plain `Uint8Array`. The `slice` of a `Buffer` would share the memory, and that of `Uint8Array` would give a `Buffer` again, so the list would have two kinds of storage.
- A task uses a native promise on both sides. An identity conversion adds no turn. For an input described as a value or promise use `Promise.resolve` at that boundary only. Keep the original rejection available for delivery. Apply part 5 to known thenable conflicts.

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

**Members.** A method gets its object as the first input: `function isFile(self) { try { return self.isFile(); } … }`. A constructor is called with `new`, and a static function is a member of what the import gives. A field of a handle is read by one function and written by another.

**A call.** Per using module, adapt each imported function. Read Node built-ins from the default object at call time. Convert arguments and result. Capture synchronous failure here.

    import fs from "fs";
    import { errorFrom, textFrom } from "./runtime/library.mjs";
    function readFileSync_1(path, options) {
        try {
            return textFrom(fs.readFileSync(path, options));
        } catch (error) {
            throw errorFrom(error);
        }
    }

It is used for every call and wherever the program uses the function as a value. The conversions are written into it, so nothing is looked up when the program runs. An import is written once in each module, also if several functions come from the same object.

- **Reason for a function of its own:** an expression at the call has no place for the `try`, and a handler around the call would catch the errors of other code too.
- Apply part 4 at synchronous receipt or delivering await. Forward rejection unchanged through fulfillment conversions. An observer never snapshots a message.
- **A function of the program** that a library gets is passed itself if nothing has to be converted, for example `(index: float64) => void`. Else it is an arrow that converts, a new one each time it is passed. So a library cannot find it again by its identity then. If the last input is `...args`, the arrow takes the rest in the same way, and the program gets one list.
- **A function of a library** that the program gets is an arrow in every case, because what it throws has to be converted.
- For an ordinary nullable result map both null and undefined to null. For Unknown use the distinct absent tag and outer absence above. For the other direction use the declared empty value.
- **A union** from a library is converted by the part whose test fits: `typeof` tells a text, a number, a truth value and a function apart. `Array.isArray` tells a list, and `instanceof` bytes and an error. An object of the library is what is left. If the union of the program has no tags, only parts with a conversion are tested. If it has tags, because two of its types are objects for JavaScript, the value gets its tag here and loses it on the way out. A type that has a constructor signature is not in a union: `typeof` calls such an object a function.

## 8. Native files

For a provider attached to `render.ts` the native file is `render.mjs` beside it, or in the place that `native` in `tsonic.json` names. Each function has the export with its name. Overloads share one export. The rules are in `render.rules.json` ([part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md), section 4).

**The exports.** For selected native files resolve the requested binding statically from parsed modules. Follow explicit re-exports first, then star exports excluding default. Track module and name to terminate cycles. Merge identical defining bindings. Report missing files, ambiguity and missing exports with `JS_PROVIDER` at the declaration before output. An opaque provider still has its declared contract. Never execute a provider, a project file or a package to inspect its exports.

For a re-export of a built-in such as `export { Agent as NativeAgent } from "http"`, the host owns the bindings. Use Node's isolated lookup process without hooks to ask for the export names of the resolved built-in only. Require both the `node:` scheme and Node's built-in check before loading it there. Read the callable own data properties of a class without calling getters. Use the same binding for a given canonical built-in URL and export name, whether written with or without the prefix. Apply the ordinary explicit, star, default and ambiguity rules. Reject an unknown built-in or missing name. No import of a file or package is allowed in that process.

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

`point.sum()` becomes `Point.sum(point)`. Report a missing static method on a known closed provider with `JS_PROVIDER` at the declaration. An inherited or dynamically installed static method satisfies the same contract. Resolve aliases and re-exports before indexing methods, including `export { Local as Point }` before Local’s declaration. Ignore unrelated unexported classes.

**Owners.** A native Owner is the provider's resource. Use P0 layouts and `cleanup` for fields, completion and end. A private field describes internal storage. Do not synthesize a field access. Validate public fields at the declaration. A plain storage end uses GC. Invoke the supplied hook and cleanup for a visible end. Explicit finish uses its selected call.

Report JS_PROVIDER at a native class when its provider cannot support a required independent copy or the specified end of an opaque held owner. For example a native queue holding a File with a hook needs a provider capable of that end. Read `copies` and `cleanup`. Do not infer an end from the referent of a loan.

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
| another list, another fixed array | an ordinary array. Convert a fixed Float16Array too. Use the stated byte exception only for bytes. |
| another slice | `{ data, start, count }`: the elements of the array `data` from `start` on |
| a record type | an object with these fields |
| a function | a function |
| `Task<T>` | a `Promise` |
| `Sequence<T>` | a generator with `next` and `return`. Declare `globalThis.Omit<globalThis.Generator<T, void, undefined>, "throw">`. Check a native generator as input and `for…of` as consumer. |
| `AsyncSequence<T>` | an async iterable. Preserve identity for unchanged items. For changed items forward unread return and all opened requests as in [part 5](05-tasks-and-threads.md#8-async-sequences). |
| a class without a body, of the category `handle` or `owner` | the object that the file made |
| a class without a body, of the category `value` | an object with the declared fields |
| an error | an `Error` |
| a union whose members have different results of `typeof` | the value of its member |
| `T` of a generic function | the row of the type that it stands for |
| `mut<Slice<uint8>>`, contents only | a Uint8Array on exactly these bytes when the adapter promises no replacement |
| `mut<Slice<T>>` of other elements, contents only | `{ data, start, count }` within the declared range. A Replace effect always needs an address. |
| every other place, `mut<T>`, also `mut<uint8[]>` | two arguments: an object, and the name or the index of the place in it. In it is the value as the program has it. |
| everything else: a class of the program, a map, a `Shared`, a position, a union of two types with the same `typeof` | the object of the program. A native file only passes it on. |

**A class of the program is passed on as it is,** also if it contains bytes or a task. Its form is not promised. So a function of the library that wants to give such an object to its native file gives it the fields as inputs, or a record type.

**Native fields.** The native declaration describes spelling, type and write access, including frozen fields. Check any supplied field links against it. Report a missing required link or a mismatch at the field declaration with JS_PROVIDER. A constructor may create fields directly. Never run a wrapper to inspect a sample value.

**Backing and lifetime.** Pass an authorized changing view of `xs.slice(a,b)` as exactly the selected bytes or `{data,start,count}`. No access to spare capacity. Never substitute a copied value where the declaration promises retained identity or visible writes. Require a suitable handle or a compatible binding for such a promise. For an opaque npm input with no such promise keep the declared copy boundary. Never infer retention from the returned JS object. Keep each retained callback in the registering thread's native registration until detach and last invocation.

**What is converted.** Convert bytes and other differing payloads inside promised results, iterator items, lists, records, union arms and callback signatures. Preserve a supplied address. For a contents-only slice the native view can point directly at the selected range. On a Replace effect pass the original location. No temporary copy can stand in for observable writes.

`selection/native` prepares conversions for `emit/adapters/library`. Assign a helper binding before converting recursive component types. A native call with matching representations needs no value conversion.

- **Errors.** Use parts 4 and 5. Preserve delivered program errors.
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

**Tasks on either side.** Use [part 5](05-tasks-and-threads.md#4-await). Preserve the declared access through the adapter. A promise alone cannot represent a change to the owner's variable. Use the address convention or refuse an incompatible binding at that use.

**Async sequence from a native file.** Use its own iterator. Request one item at a time. Await return on early loop exit. An outstanding request can delay it. Forward unread return if present. A foreign producer must honor its ownership contract before opening. Never rely on a dormant native finally to stop a stream. Preserve Tsonic input guards through conversion (part 5).

    // body.ts
    export declare function pieces(head: Head): AsyncSequence<uint8[]>;

    // body.mjs
    export const pieces = head => head.body;

    // in a program
    for await (const piece of pieces(head)) size += piece.count;

**A function.** One that has something to convert is an arrow of the module, and what it owns can still be released through it. The program calls such a function of a native file like one of a described library, so what it throws becomes an error with a text.

**Retained callbacks.** A provider that receives an owned function ends it once after its last use. Call `callback.release?.()` on the owning thread at that point, including detachment or cancellation. A loan does not transfer this duty. Preserve the checked callback timing and overlap rule.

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

For `builtUnknown` keep the closed type with its payload. Distinguish inner absence from an absent wrapper and foreign fields. Apply P0 “Results” for all projections including `AsNumber`. Never coerce. Use section 7 at the boundary.

## 11. Functions of the interface

The words of [section 3](#3-reading) are the calls of `Answer`, and `command/describe` makes them in the order of the reader:

| Question of the shared command | Answered by |
| --- | --- |
| which packages can a package see | `command/target` delegates to the shared `command/package/npm.ts` |
| what does a library contain | `describe` of `libraries/describe`, through `command/describe` |
| how the output reaches a host function | command/links reads the selected host providers and their native forms |
| has the library changed since it was described | `contentOf` of `libraries/homes` |

`command/target` says which file answers which question ([part 7](07-command.md#1-files)).

## 12. Tests

Three proofs: TypeScript takes for each described call the signature that its link names. The described calls give on Node what a direct call gives. The text of each module has no error of syntax, and each name in it is declared there or comes from `refers`.

Call a function from a native file and let the file call one from the program. Check that changing a place uses the original base and the right key, including a returned place, and that a loan for reading receives the value. Include a function inside another value and one that receives a function. Convert bytes in the same call to check the position of the next argument.

Use both public links for absence with `Unknown | null` and lists. Check the result in both directions, including a present `Unknown` that holds `null`. In packages check the arguments of a rest callback and distinguish an error, a list and bytes in a result. In native files check the shape and contents of bytes in a sequence, a slice, a fixed array, a record and a function in a union.

The stand-in in `describe.test.mjs` keeps the rules of part 11 that the reader can break: an id is used once and declared before a fact names it, no kind comes twice, a member follows its class, every operation has `requires` and `thread`. It runs with these limits and with everything switched on.

In `test/libraries/foreign.test.mjs` give an opaque `Deque<T>` numbered values with a traced hook. Pop one before exit. Try a retained sequence whose close fails. Require `JS_PROVIDER` at the native class and no output in both cases. A plain `Camera` must still work.

The files are in [part 8](08-tests.md#1-files).

## Kernels

Use P24 `kernels`. Host and device bodies keep distinct identities. Read kernel inputs at receiver-inclusive positions. Device-exclusive bodies have no JS function. Preserve ordinary host uses, actual capture evaluations, releases, checks and argument order. As in shared part 25, emit the host even with launches. Pass null for the kernel argument. The JS provider returns null from `await Gpu.first()` and an empty list from `await Gpu.all()`. A device launch needs a device the provider never gives. Never run the kernel on the CPU.

## Local Node declarations

Resolve a bare built-in with the nearest package.json of its requester. Use one external declaration module per short name under that root. For example `fs/promises` reads `node-types/fs/promises.d.ts` and runs `node:fs/promises`. Accept only a built-in name and the corresponding file inside the package. The package can be an application without a published name or version. Keep distinct package roots distinct. If the file is missing, report the name and the relative path the requester can supply. Never borrow private declarations from a sibling, a parent package or the compiler.

Resolve the synthetic import and imports inside declaration files with the same TypeScript host. Resolve a cross-reference such as `import type { Stats } from "./fs.js"` as an ordinary relative import. Keep normal package resolution for non-built-ins. Do not install global module declarations. Use the actual file for symbol identity and the built-in module for its home and live bindings. Keep all the consulted files in the package content check at link time. Type descriptions never replace the runtime lookup of native exports.

Use package-local fixtures in reader tests. Keep tests for overloads, missing types, the same module name from distinct packages, path submodules, member selection, link-time changes and the complete set of declarations shipped with the provider. A test of a larger surface can supply its own declarations.

The declaration tree of a package has its own instance. Use the real `node-types` directory as its place and the owning package's manifest as its version and content source. For example the public Tsonic module `path` in node-js and the host binding `node:path` in node-js/node-types have different instance ids. Only the former can request a companion file from src. Reexports of a host declaration keep the host identity.

## Runtime keys and native failure

Consume the checked runtime and foreign facts on reached operations
before looking for a native companion. A foreign archive has no call
ABI in JavaScript. Refuse it at its first demand with JS_PROVIDER.
Identify a supplied runtime operation by its checked key. Refuse an
unavailable operation by that key. Never call a like-named export.
Use the language failure.detail key for the total borrowed error read.

Convert builtNativeError once where the operation occurs. Reuse the
same error adapter for a Node failure and preserve an existing Failure.
Capture the native code before formatting the message. Keep the place
and common report with the error through task settlement, catching and
rethrow. The kind comes from the checked kind order. An absent detail
stays absent. A detail read returns an owned value and leaves the error
live. Keep the text constructor separate from native conversion. Both
use the original throw route and the original cleanup order. Guard
against throwing getters and malformed text at the JavaScript boundary.

### Place of an error

Take the place from the writer's current source mark, with the file,
one-based line and column. In a generated adapter without a mark, use
its module path. Pass this string when converting a native throw,
catching a library failure or receiving an Error from a library.
Use it also when constructing a new program Error. Conversion of an
existing program error preserves its original place. Checked operations
which already supply a span retain that span. No stack parsing.

Use the TypeScript reader's existing Error result conversion for Node
declarations. JavaScript does not grant nominal nativeError identity
based on a structural type. A checked native throw, when supplied, uses
the same conversion. Exercise code, message and detail ownership on a
real Node failure and on an object with throwing getters.

### Pattern test and runtime inventory

The emitter saves the receiver and text before resetting lastIndex
and calling RegExp.test. Remove the superseded runtime test function
and catalog entry. Exercise consecutive successes on the same compiled
expression, then a miss and a success. In the runtime comparison use
the remaining search operation at offset zero to check the boolean
answer for every existing pattern and text. Keep the exact inventory
of requested runtime functions and their imports.

### Claiming a failure on JavaScript

A reached failure.claim needs the same checked report factory as a
constructed error, including when the only source is an index fault.
Install the factory once before the operation. An unused declaration
adds no report to a program. Bind the checked key in the runtime catalog.
Use the ordinary base and key of a mutable argument. Read the original
report once from that location. Return false if
already offered. Otherwise set offered and return true. No allocation,
callback, replacement or change to place or detail. Returning to a
catch or crossing an await keeps that same mark. An unrelated error
has its own mark. Check both results, the original origin and detail,
a second error and a program with no reached provider.

### Written functions in platform modules

For each Program.moduleRequest, including a declaration with no call,
give the reader the declaring package folder, the two names, the rules
id and the original signature. Use the same request on both command
hosts. Only the shared compiler can omit an inactive system arm.
Keep archive rejection separate. A module request never asks for a
companion file. An unused request checks its target but adds no import.

Use the ordinary installed module lookup and TypeScript projection.
Preserve the reader identity of each class before names are rendered.
Compare ordered input access, result access and loan sources, callback
signatures, array or slice, task, alternatives and numeric width.
Compare a class by its checked external id and actuals. Never ask for
a layout of an unused type. A fixed set of permitted arguments cannot
be widened by writing a broader declaration.

A reader parameter can bind once to a concrete type. Subsequent uses
must agree. For open declarations require the same arity and match
the declared parameter positions for the entire domain. Only the
ordinary reader can open a native type parameter. Reject any unproved
bound, access change, native conversion or ambiguity. The author's
effect promises apply only to that declaration.

Store the one selected operation and conversion tree under the written
rules id. A reached application uses this binding through the ordinary
provider path. Verify package content and the copy importable by the
output as for any other import. Report a missing module, missing
function, disagreement or ambiguity at the declaration. Never execute
an installed package during selection. Check an unused bad request,
aliases, wrong access, two installed copies, a concrete specialization,
inconsistent generic arguments, normal imports beside requests,
conversion and execution, and both reader transports.
