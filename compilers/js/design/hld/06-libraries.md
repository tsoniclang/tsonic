# 6. Libraries

**Before publication.** The JS package reader in sections 1–6 describes TypeScript declarations and provides candidate host bindings. It never runs a package. These reader rules apply before checking. Tsonic libraries, including `@tsonic/node-js`, use their own sources. TypeScript declarations in a Tsonic package serve editors.

**After publication.** Use P0 `External` and P24 selected applications. A checked condition adds no wrapper. Use the supplied callbacks, passing modes and origins.

Read `program.external(id).rules` by the selected `ExternalId`. Validate the single binding for its closed application, delivery and system. Use `mayFail` at entry, `executionMayFail` for later delivery and `closeMayFail` at disposal. Keep the declared return and thread behavior, including a nonreturning use. Never skip a needed observation because entry cannot throw.

Use the `normal` or `failure` write field on the corresponding exit. None needs no write back, Contents needs a live referent and Replace the writable location. Respect retained and plain passing. AboveMinimum and Residual name preconditions already checked. Text, Number and Truth allowed values add no JS dispatch. Read callback rules by receiver or argument and any numbered place. Keep a later callback alive. Validate overlapping use against the provider, respect a refusal and use the kernel rule below. An unstated rule grants nothing extra.

JavaScript uses ordinary lists and typed arrays for memory and SIMD.
The scalar operations and their rounding belong to the library.
Required native addresses have no JS representation. Reject such a
provider use at its site.

Report a reached job or provider failure as `JS_PROVIDER` at the
operation in the requesting package that first led to it. Follow the
selected demand, including calls through libraries. Keep the failing
operation as a related location when it lies outside the package.
A missing provider for a fresh foreign callback cannot run the job on
another thread. An unknown supplier alone does not establish that cause.
Only a choice of export carries an index into the requested entries.

## 1. Files

| File | Responsibility |
| --- | --- |
| reader/package.mjs, find.mjs | Resolve names, declaration paths, executable files and formats. |
| reader/program.mjs | Bind names and exports across declaration files. |
| reader/homes.mjs | Identify packages, modules and declared types. |
| reader/forms.mjs, inputs.mjs | Read a written type and the arguments of a single signature. |
| reader/origins.mjs | Give origins and ownership to callable values. |
| reader/describe.mjs | Produce the requested declarations, facts, omissions and links. |

| File | Owns | Excludes |
| --- | --- | --- |
| command/reader.mjs, steps.mjs, support.mjs | [part 7](07-command.md#1-files) | |
| selection/library, selection/conversion | the links and conversions as the backend stores them ([part 1](01-output.md#8-selection)) | reading types |
| selection/native | the conversions of a native file, from the types of the program ([section 8](#values-of-a-native-file)) | what a conversion does |
| emit/adapters/library | the function of a module for a function of a library: conversions, the call, the error ([section 7](#7-links-and-calls)) | which link a function has |
| emit/adapters/convert | a value on its way into a library or out of it ([section 7](#7-links-and-calls)) | the call: `emit/adapters/library` |
| runtime/async/library.mjs | foreign text and failure capture, promise and iterator adapters | package data layout |

`libraries` imports nothing from `src`, and `src` nothing from it. `command/reader.mjs` is the only file of the command that uses the reader. It loads it when a program has a name for npm, because loading TypeScript takes about 0.2 seconds.

## 2. Finding

1. A short built-in name such as `fs` denotes Node itself. Read the importing package's [local declarations](#local-node-declarations). The name `node:fs` belongs to the library with the prefix `node:`. Look it up by rule 2.
2. Any other installed name is looked up as Node does for an `import`, from the folder of the package that asks: once for the file with the types, and once for the file that Node loads. `exports` can name different types for `import` and `require`, and `typesVersions` other ones for a version of TypeScript. The source that asks is a module, so the types for `import` count. The second file is not run. Its format is that of its ending, else the `type` of its package, else whether it has the syntax of a module.
    If nothing is found, the answer says that no installed package provides the name, and which name a package has to declare for it: the part up to the first `:`, else the name of the package on npm. The text is the same for every name. The reader knows no library in Tsonic, also none of ours, because anybody can provide a name such as `sample:clock` ([the module rules](../../../../docs/language/LANGUAGE.md#project-and-names)). The handbook says which package to install.
3. **Identity:** the name, the version, and the place of the package relative to the folder of the application. Resolve both folders to real paths before computing the relative path. So two copies of one version are two libraries, and the ids do not contain a path of the computer.
4. **The types of Node in a package.** A package must supply the names used by its declarations. Resolve host imports within the declaring package. A missing global type remains unresolved. Never inject all Node names into the project.
5. **Content:** a digest of `package.json` and of all files with types of this package that were read. `contentOf(origin)` computes it again from the disk, so that the command sees whether a package was changed after it was described.

The shared command in `cli/command/src/package/npm.ts` finds installed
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

The module contract selects the source. The target gives the collector `.js` as
its source ending. The command passes the same nullable `Use.source` through
both reader transports. Only null requests installed lookup. The shared
command owns aliasing, ambiguity, system choice and containment.

For a direct use of `import {draw} from "./art/pen.js"`, take the exact supplied file
and its adjacent `pen.d.ts`. Require both to be readable files. Report a
missing declaration or invalid unit at the import. Do not probe other
extensions or run the source. Use the actual Node format. Bind this
request in the TypeScript program to the declaration even if the source
folder differs from the package folder. Resolve its dependencies in that
declaration's own context. Use the same exports, omissions, conversions,
facts and calls as for installed modules (the native source import rules).

Keep the declaring file's real home for types across re-exports. A project
needs no npm name or manifest. Distinguish two installations and two
directories containing `pen.js`. Include the consulted declarations, the
source and its format evidence in the state checked at link. Emit the
selected file in place. Use the escaped path from the output for the
application. For a dependency use the package name and subpath only
when the isolated Node lookup reaches that exact real file (the native module rule).
Otherwise use its escaped path. Retain the installed resolution checks
for ordinary package names.

A package can have both Tsonic sources and its own JavaScript declarations.
Resolve selected ids in the ordinary reader first. A demanded id without a binding fails selection.
Never infer the kind of declaration from the package identity. For
`pkg/src/util/codec.js` the function of `codec.d.ts` is already supplied.
Test an installed Tsonic package importing this file with no companion.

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

Read only the requested exports and the declarations needed to use
them. Use TypeScript's NodeNext resolution and symbol binding for named
imports, aliases and re-exports. A parser alone cannot identify those
declarations. Load no standard library, invent no probe types and
perform no TypeScript inference. Read each written type before any
reduction. A computed type stays unsupported even if evaluating it
would yield a number. Missing or ambiguous names give diagnostics.
Never execute the package.

Use one declaration per function, method or constructor. Reject an
unsupported form at the requested name. Identify the name, explain the
form and suggest a small .js file with simple declarations. One bad
export does not remove an independent one. A declaration must not lose
an input or a required field to become acceptable.

## 4. Names

Keep a named type in the module where it was declared. A reference from
a different module uses its id. Rename only conflicting local references.
Preserve authored export and member spellings for the call. Use the
enclosing name and position for an inline record. Keep distinct package
instances separate even when the versions match.

## 5. Forms

Read string, number and boolean as string, float64 and boolean. Read void
and never in result position. Read T[] as a list, Promise<T> as a task,
and typed arrays as lists of their numeric element type. Selection owns one literal conversion form for each typed array.
Each form carries its numeric element type for validation. Emission reads
the selected form without interpreting the label again. At the boundary
copy exactly the visible range. Give JavaScript its declared array kind
and give Tsonic its own list storage. Treat a union with only null or
undefined beside one value type as nullable. Preserve the required empty
value on the way out. Map both absences to null on the way in.

A class instance is a handle. Keep public constructors, ordinary methods,
static methods and named fields. Respect visibility and readonly. A method
may return its own receiver type. A declared record passed to JavaScript
gets fields in declaration order and a constructor for required fields.
Leave missing optional fields absent. A record received from JavaScript
is a handle with the declared members. Use the same rules for inline
fields. Do not recursively expand a handle.

Read one written parameter list in order. Trailing optional parameters
allow shorter calls. A final rest list supplies the remaining elements.
Keep the [executor loan](05-tasks-and-threads.md#10-threads) of a callback
through argument conversion and release. A callback whose invocation
or release uses this loan needs conversion even for an identity payload.
Read callbacks in the opposite direction at each parameter and the
original direction at the result. Use the declared result of a promise.
Promise is the only supported generic name. Refuse type parameters,
overloads, computed or indexed types, tuples, intersections, choices
between nonempty types, unrestricted values and other unsupported forms.

## 6. Facts

Emit one id per declaration and usable arity. Supply the normal thread
and requirement facts, nonreturning facts for never, callback places
and escape facts for borrowed inputs. Preserve origins for function
results. An omitted name has one reason and no candidate call. Copy no
capability or lifetime guarantee from an unsupported form.

## 7. Links and calls

The JavaScript caller supplies only the declared arguments. A selected
library entry or callable with a hidden executor argument obtains its
missing executor from the loaded program's entry module. Preserve a passed
argument. Keep the public declaration and manifest free of executor
parameters. Calling a library never runs an application launcher. The owner
and its lifetime follow [part 5](05-tasks-and-threads.md#library-entries).

A link says how the output reaches a function of a library. The frontend never sees it. The reader makes one for each declaration, with the id that the frontend got.

Pass [part 1](01-output.md#8-selection) requests to the reader in application order. Use P24 `Supply` for link positions. Validate conversions and accessible fields for each application before sharing the emitted binding.

Use `libraryExport(specifier, access, name)` to validate the reader’s export descriptor and `linkFunction(options, id, form, binding)` to associate it with an application. The command and build callers use this same four-input link. Preserve the receiver, original formal indices, per-formal suppliers and callback obligations.
**One owner for each comparison.** Each one is made where both sides are known, before anything is written.

**Trust.** For `import {f} from "p"` read existing metadata, declarations and native export syntax as data. Never run `import("p")` to discover its exports. The emitted import runs package code. Install scripts or tools that generate descriptions can also run third-party code. Use them only with trusted inputs. Checking an existing description does not authorize running its generator.
| Finding | When | Who |
| --- | --- | --- |
| absent, repeated or incompatible link | Supply reports missing or repeated at a used position, or JS conversions fail to fit that application | shared matching, JS validation |
| another state | the files of the library are not those that were described | command |
| cannot be loaded | the output is in a place from which the name of the import leads to another copy of the package | command |

For the second one the reader gives the folder of each described package and the files that it has read, and `contentOf` computes the state again when the links are made. For Node itself this is the package that supplied the local declarations. The command reports native file validation errors at their declarations before emission. It can report several missing exports. For a failed reader link return one `refuse` step with its reason and provider id, in selected order. Use the first demanding application of that id and its generic instance, just as for an incompatible binding in the backend. Stop at that refusal. All these failures use `JS_PROVIDER` and write no output.

Resolve the exact import, including its subpath, with the isolated Node lookup of section 8. Save the real executable file at description time. Use that file for the format. For each requested name keep the files of all its requesters, even where one declaration is shared. At description time batch distinct imports in one isolated Node query per requesting folder. At link time use one fresh batch for the output directory. Keep neither answer between commands. Require the same real declaration and the same real executable for every requester of that name. A missing file or a different copy is a located JS_PROVIDER refusal. Built-ins keep their canonical Node identity. Do not load package code.

In `test/reader/describe.test.mjs` install p at the root and another p below a dependency. Give them one hoisted @types/p. Exercise the same export from either and both requesters, a subpath, and a link to the same real file. Only matching executable identities pass.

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
| typed array | copy the selected elements into the declared typed array | copy its elements into list storage |

### Values

- A declared handle has category handle and identity. A copy names the same object.
- Options and other plain data are a class of the category `value`. In the program such a value is an object with all fields of the class, like any other class. For the library it is a new object with the fields that are not `null` and with the fixed ones. A result of this kind is a handle, and its fields are read when the program asks.
- An array that a library returns is copied into a list, because the library may keep it. The other direction is copied too ([section 5](#5-forms)). For bytes, the visible part is copied into a new plain `Uint8Array`. The `slice` of a `Buffer` would share the memory, and that of `Uint8Array` would give a `Buffer` again, so the list would have two kinds of storage.
- A task uses a native promise on both sides. An identity conversion adds no turn.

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

**A call.** In each importing module, adapt each imported function. Read Node built-ins from the default object at call time. Convert arguments and result. Capture synchronous failure here.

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
- Convert null and undefined to absence for the declared nullable result. A nested payload follows its own descriptor. The public
  `unknown` conversion applies to an opaque handle. It does not introduce
  another absence state. Resolve a declared class named `Unknown` through
  the same declaration lookup as any other class.
- The backend still checks conversion descriptions supplied directly through its public interface. The declaration reader only supplies nullable choices.

## 8. Native files

A selected Tsonic source imports a JavaScript file by relative path with its `.js` extension. A direct import uses the ordinary reader and its adjacent `.d.ts`. For an import used only by `attr(native({ binds: X }))`, the authored declaration alone supplies the signature, generic constraints, numeric widths and effects. Require no TypeScript declaration for that binding. Check the actual export, class or function form, named members, static or instance placement, and parameter counts. Count a Tsonic receiver only when the JavaScript function takes it explicitly. Reject a direct use without a typed description. Keep the same rules for application and installed files. See [part 7 §8.6](07-command.md#86-shared-language-inputs-and-character-values).

Supply `javaScriptSlots()` to the frontend for both command and bootstrap checks. Count one formal per explicit input. For every input that uses a location, add its key. For a result that uses a location, add the output key. Use the same location data as the call writer’s `replaceable` query, including the exceptions for slices and read loans of inline cells and words. A method on plain data binds a static function and contributes the receiver as its first input, including its key if required. Other methods use an implicit receiver. Shared counts the caller's executor separately.

When the adjacent declaration exists, report its typed exports and the actual JavaScript shapes in the same module. Give each description its own id. Include every file used to resolve a shape in the package content check. Shared selects the shape at an authored binding and the typed declaration at a direct use. The reader never scans importing source to make this choice.

**The exports.** For selected native files resolve the requested binding statically from parsed modules. Follow explicit re-exports first, then star exports excluding default. Track module and name to terminate cycles. Merge identical defining bindings. Report missing files, ambiguity and missing exports with `JS_PROVIDER` at the declaration before output. An opaque provider still has its declared contract. Never execute a provider, a project file or a package to inspect its exports.

For a re-export of a built-in such as `export { Agent as NativeAgent } from "http"`, the host owns the bindings. Use Node's isolated lookup process without hooks to ask for the export names of the resolved built-in only. Require both the `node:` scheme and Node's built-in check before loading it there. Read the callable own data properties of a class without calling getters. Use the same binding for a given canonical built-in URL and export name, whether written with or without the prefix. Apply the ordinary explicit, star, default and ambiguity rules. Reject an unknown built-in or missing name. No import of a file or package is allowed in that process.

**The import** (direct native import). The output refers to the file in place. `pathTo` and `named` in `reader.mjs` make the text, and `planned` for the file of this package that its own first build has not put in its place yet:

| File | Import |
| --- | --- |
| of the package itself | the path from the folder of the output |
| of an installed library, and Node finds it by the name of the npm package and its path there from the folder of the output | this name: `@tsonic/node-js/src/process/host.js` |
| of another installed library: one inside of another library, or one whose `exports` leave the file out | the path from the folder of the output. Such an output works where it was built, and not when it is installed elsewhere. |

`named` gets the files of all libraries at once and asks Node: one new process in the folder of the output, or in the first folder above it that is there, calls `import.meta.resolve` with each name. This function asks from its own module, and a text that Node evaluates is a module of the current folder. The process starts without `NODE_OPTIONS` and without the options of the one that builds, so only the default conditions count. The real path of what it finds has to be the file. `require.resolve` has other conditions, and the lookup of TypeScript, which the reader uses for described packages ([section 7](#7-links-and-calls)), prefers types.

A path or a name has the form of a URL. A native file is loaded when the output is loaded. It must do nothing then that can be noticed, also not through what it imports: it may prepare private data, and it may not print, open or write something, start a thread or register a function. Its author guarantees this ([boundaries](../../../../docs/language/BOUNDARIES.md)); the compiler does not test it.

**Classes.** The native file exports the class with its name. Read the class and the constructor decision from the shared external operation. The link id is opaque. `Box.constructor` is `new Box(…)`, a method is called on its object, and a static function on the class. An object of a class with the category `handle` is what the file made, and the program only passes it on. A class with the category `value` has its fields in the object. The program reads them there and copies an object with exactly these fields, so the file must not expect the prototype in a value that it gets back. A method of such a class is therefore a static function in the file, which gets the value as its first input:

    export declare class Point implements Copy { x: float64; y: float64; constructor(x: float64, y: float64); sum(): float64; }

    export class Point { constructor(x, y) { this.x = x; this.y = y; } static sum(point) { return point.x + point.y; } }

`point.sum()` becomes `Point.sum(point)`. An authored binding to a known shape without that static method fails the shared member check with `EXTERNAL02`. Report a missing static method discovered during linking with `JS_PROVIDER`. An inherited or dynamically installed static method satisfies the same contract. Resolve aliases and re-exports before indexing methods, including `export { Local as Point }` before Local’s declaration. Ignore unrelated unexported classes.

**Owners.** A native Owner is the provider's resource. Use P0 layouts and `cleanup` for fields, completion and end. A private field describes internal storage. Do not synthesize a field access. Validate public fields at the declaration. A plain storage end uses GC. Invoke the supplied hook and cleanup for a visible end. Explicit finish uses its selected call.

Shared checks the capability claim of a native owner. An explicit clone calls the declared `[operators.clone]` provider method once. It must return an independent owner. The JavaScript writer neither synthesizes a field copy for opaque storage nor refuses a checked operation on account of the capability alone.

Report JS_PROVIDER at a native class when its provider cannot support the specified end of an opaque held owner. For example a native queue holding a File with a hook needs a provider capable of that end. Read `cleanup` for field ends. A native owner can also hold a type argument in hidden storage without a field. For a `stored` argument use the same release check as for a private field. A value that needs explicit finish cannot be put into either kind of private storage. Finishing the native owner itself gives the caller no access to finish its hidden values. An exposed type or pending delivery does not describe a private stored field. Do not infer an end from the referent of a loan.

**Example:** `Deque<T>` with `private items: T[]` can hold a `Camera` of the program without a release, and `move(deque)` can be an interface value if the class implements the interface.

A named native function with unchanged arguments and result uses its import
directly when the call has no failure translation. Keep the failure boundary
when the provider can throw. Within one module, calls of the same declaration
may share that boundary across type applications when all arguments and the
result pass unchanged, with no location or executor arguments. Function values
retain their own identity for each closed application. Name adapter parameters
from the checked declaration, with generated names for receivers, keys, output
locations and the executor, through the ordinary binding plan.

### Values of a native file

A native file is ordinary JavaScript. It knows nothing of the runtime of the output, imports nothing from it, and its authors work by this table. It is not the table for a caller in JavaScript that uses an exported function of the program. Such a caller gets the values as the program has them ([embedding](../../../../docs/handbook/javascript/embedding.md)).

| Type | On the side of JavaScript |
| --- | --- |
| integers up to 32 bits, floats | `number` |
| `int64`, `uint64`, `int128`, `uint128` | `bigint` |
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
| everything else: a class of the program or a union of two types with the same `typeof` | the object of the program. A native file only passes it on. |

**A class of the program is passed on as it is,** also if it contains bytes or a task. Its form is not promised. So a function of the library that wants to give such an object to its native file gives it the fields as inputs, or a record type.

**A result that is owned.** A native file gives up an object that it returns as an owned value. The program may change it or give it to somebody else, and the output makes no copy for protection. A file that keeps the object and changes it later breaks its declaration. If it has to keep the object, it returns a copy or declares the result as a loan.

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
    declare class Head implements Copy {}
    declare class Stop implements Copy { constructor(); now(): void; }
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

## 10. Source references

For a referenced source type use `referSource` with the instance and module selected by the shared command. Use the declared class, record or union identity, including a distinct alias in another package. Only a checked external handle can give an opaque JS payload. Never add a tag or operation by spelling a type name.

## 11. Functions of the interface

The words of [section 3](#3-reading) are the calls of `Answer`, and `command/describe` makes them in the order of the reader:

| Question of the shared command | Answered by |
| --- | --- |
| which packages can a package see | `command/target` delegates to the shared `cli/command/src/package/npm.ts` |
| what does a library contain | `describe` of `reader/describe`, through `command/describe` |
| how the output reaches a host function | command/links reads the selected host providers and their native forms |
| has the library changed since it was described | `contentOf` of `reader/homes` |

`command/target` says which file answers which question ([part 7](07-command.md#1-files)).

## 12. Tests

Exercise the supported forms and each refusal through the command.
Check that an independent simple export still works and the refusal
names the import and gives the small JavaScript adapter remedy.

Call a function from a native file and let the file call one from the program. Check that changing a place uses the original base and the right key, including a returned place, and that a loan for reading receives the value. Include a function inside another value and one that receives a function. Convert bytes in the same call to check the position of the next argument.

Check both directions for a nullable list and a present object with an absent field. Compare the native payload and the declared conversion independently.

The stand-in in `describe.test.mjs` keeps the rules of part 11 that the reader can break: an id is used once and declared before a fact names it, no kind comes twice, a member follows its class, every operation has `requires` and `thread`. It runs with these limits and with everything switched on.

In `test/reader/foreign.test.mjs` give an opaque `Deque<T>` numbered values with a traced hook. Pop one before exit. Try a retained sequence whose close fails. Require `JS_PROVIDER` at the native class and no output in both cases. A plain `Camera` must still work.

The files are in [part 8](08-tests.md#1-files).

### Dependencies and library calls

Use Node built-ins and our own code for the compiler, runtime, generated projects and libraries. The compiler uses Microsoft TypeScript to read declarations and join its build. No other third-party implementation may enter directly or through another dependency. A user can choose packages for their own program. Those choices add no dependencies to the target.

Use a native Node operation first. Write a missing pure calculation once in ets and compile it for each target. If the target cannot perform the operation, use a single common library written in ets, compiled to Rust by Tsonic and delivered for Linux x64 and Apple silicon. Each fixed entry name and its boundary conditions need individual review by core, including any Node addon. Report any required handwritten Rust as a gap in ets. No C.

Check the manifest and every package and dependency edge in the lock, including local links and transitive packages. List every name. Refuse unknown packages, aliases to outside packages and missing dependency information. Check local project links and the locked Microsoft package separately. Reject third-party declaration packages as well. Use [package-local Node declarations](06-libraries.md#local-node-declarations).

## Kernels

Use `Expression.kernel` for a Forward or a submission per formal. Read `Facts.kernels.hostNumber`, `Facts.kernels.deviceNumber` and `Invocation.device` in their own domains. Keep the fixed device capture supplier from `Binding.supplier`. Host and device bodies keep distinct identities. Read kernel inputs at receiver-inclusive positions. Before module emission `selection/failure.checkDevice` reports JS_PROVIDER at the original demand site if a provider requires actual device output or a raw address. Device-exclusive bodies have no JS function. A host launch with ordinary unavailable-device behavior requires no such code. Preserve ordinary host uses, actual capture evaluations, releases, checks and argument order. As in the device contract, emit the host even with launches. Pass null for the kernel argument. The JS provider returns null from `await Gpu.first()` and an empty list from `await Gpu.all()`. A device launch needs a device the provider never gives. Never run the kernel on the CPU.

## Local Node declarations

Resolve a bare built-in with the nearest package.json of its requester. Use one external declaration module per short name under that root. For example `fs/promises` reads `node-types/fs/promises.d.ts` and runs `node:fs/promises`. Accept only a built-in name and the corresponding file inside the package. The package can be an application without a published name or version. Keep distinct package roots distinct. If the file is missing, report the name and the relative path the requester can supply. Never borrow private declarations from a sibling, a parent package or the compiler.

Use the same resolution rules inside declaration files. Resolve a cross-reference such as `import type { Stats } from "./fs.js"` as an ordinary relative import. Keep normal package resolution for non-built-ins. Do not install global module declarations. Use the actual file for symbol identity and the built-in module for its home and live bindings. Keep all the consulted files in the package content check at link time. Type descriptions never replace the runtime lookup of native exports.

Use package-local fixtures for missing types, separate installations,
submodules, members, rejected overloads, changes at link time and the
declarations of installed providers.

The declaration tree of a package has its own instance. Use the real `node-types` directory as its place and the owning package's manifest as its version and content source. For example the public Tsonic module `path` in node-js and the host binding `node:path` in `libs/modules/node/js/node-types` have different instance ids. Only the former can request a companion file from src. Reexports of a host declaration keep the host identity.

## Runtime keys and native failure

Use the closed [writer boundaries](../../../shared/design/hld/writers.md). Only device, vector, unfilled memory, raw pointer, task suspension and reporting, native error transfer and system selection have representation-specific treatment. Use the checked system branch for `target.linux`. Call package services such as timers and thread creation through their selected bodies and links.

Use the same closed shapes for memory.list and memory.array as for
ordinary list or array construction. A byte list has data and count.
Fixed byte and half arrays use Uint8Array and Float16Array. Other
elements use Array. Do not read an unfilled element. The length comes
from the argument or the closed result. A failure when allocating a
list follows the declared failure path.

simd.pack and simd.lanes copy the fixed array. simd.load and simd.gather
fill a fresh array of the result shape. simd.store writes the requested
lanes into the destination. Every position is relative to the start
of the slice. An empty vector touches no element. Use the checked
runtime key for both selection and emission, including function values.
There is no separate vector representation or arithmetic in the writer.

Consume the checked runtime and foreign facts on reached operations
before looking for a native companion. A foreign archive has no call
ABI in JavaScript. Refuse it at its first demand with JS_PROVIDER.
Identify a supplied runtime operation by its checked key. Refuse an
unavailable operation by that key. Never call a like-named export.
Use an ordinary selected declaration to read a detail. Use the Message machine action for the immutable text.

Convert NativeError once at the operation. Reuse the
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
its module name. The file is the name of the module in its package, so an
installed package and its source tree give the same text. A source map keeps
the path of the file. Pass this string when converting a native throw,
catching a library failure or receiving an Error from a library.
Use it also when constructing a new program Error. Conversion of an
existing program error preserves its original place. Checked operations
which already supply a span retain that span. No stack parsing.

Use the TypeScript reader's existing Error result conversion for Node
declarations. JavaScript does not grant nominal nativeError identity
based on a structural type. A checked native throw, when supplied, uses
the same conversion. Exercise code, message and detail ownership on a
real Node failure and on an object with throwing getters.

### Claiming a failure on JavaScript

Bind `driver.claim` to the selected exclusive claim operation.
Keep its identity distinct from `driver.host`, which carries the native
payload. A declaration outside the selection adds no import.
Read the error once through the mutable base and key. Return false if
already offered. Otherwise set offered and return true. No allocation,
callback, replacement or change to place or detail. Returning to a
catch or crossing an await keeps that same mark. An unrelated error
has its own mark. Check both results, the original origin and detail,
a second error and a program with no reached provider.

### Ordinary platform imports

Resolve a function at the ordinary import that uses it under shared
the module, external and library contracts. The installed TypeScript declarations or the
explicit source's declarations supply its signatures and facts. Select
by item id. Use section 7 for conversions, current content and links.
JavaScript has no foreign archive ABI. Refuse such a reached request at the selected call.
