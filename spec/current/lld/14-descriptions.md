# 14. What a target tells the checker

[Design index](README.md) · [Modules and targets](13-modules.md) · [External declarations](../BOUNDARIES.md) · [Ownership](../OWNERSHIP.md)

State: proposed. Nothing in this file is built. Section 10 lists what the compiler needs for it, and section 11 what is open.

A program uses a library of a platform that has no Tsonic source. The target reads the library and tells the checker everything that the checker needs. This part says what that is, for .NET, Rust, Mojo and npm, in one form.

## 1. Two principles

**Complete.** The list of what a target has to tell does not come from the platforms. It comes from the checker: every question that a stage asks about a declaration has a place in the answer (section 3). If a new rule of the language asks a new question, this table gets a row first.

**Careful.** If the platform does not say something, the answer is the one that forbids more (section 5). A target never fills a gap with what it knows about a certain library. There is no list of library names with better facts.

From both follows the rule that a program can rely on: **what the check accepts, the compiler of the platform accepts too, and it is safe.** If a target cannot promise that for a declaration, it leaves the declaration out and gives the reason.

## 2. The interface

    find(name, from)      -> Found(library) | Missing(reason)
    describe(request)     -> answer

    request
        uses       list of (library, exports)       everything that the program imports from this target
        members    list of names                    every name that stands behind a point in the sources

    answer
        modules    list of described modules, also those that only a type refers to
            identity       library, version, and the native module
            declarations   Tsonic text
            facts          rows for what the text cannot say (section 4)
            links          key -> native identity. The checker passes it on and does not read it.
            omitted        (key, reason)

A **key** is (export, member or null, position among the overloads). Facts, links and omissions use the same key. Every key must exist in the text, except those of `omitted`.

One question for the whole program: a type that two libraries mention is described once and has one identity. The reader of the platform starts once.

**One home for a type.** A type belongs to the module of the library that defines it, in the version that is used. Another name for it is a re-export. So `Stream` from `"System.IO"` and the `Stream` in a signature of `"System.Net.Http"` are the same type. Two versions of a library are two libraries, and their types differ.

**Only what is used.** The answer contains the exports in `uses`, their members whose names are in `members`, and the types in the signatures of these, again with only such members. Interfaces that a program can implement, and the members that the language itself uses (section 6), are always complete. So the size of an answer follows the size of the program and not that of the library.

## 3. Every question of the checker

| Stage | Question | Where the answer is |
| --- | --- | --- |
| names | which names exist; type or value | text |
| names | same type under another name | text: re-export |
| types | type parameters, static parameters, their bounds | text |
| types | fields that can be seen, exact numeric type, absence | text |
| types | capability: `ImplicitlyCopyable`, `Copyable`, only movable | text: `implements` |
| types | which interfaces a type satisfies, also for `int32` or `string`, also only for certain type arguments | text for its own types, fact `satisfies` for others |
| types | value of a constant | text |
| signatures | receiver and access of each input: read, `mut`, `owned` | text |
| signatures | what a result or a stored view depends on | text: origins |
| signatures | overloads, and that they can be told apart | text |
| typing | which places have changed after success and after an error | fact `writes` |
| typing | whether a call returns at all | text: result `never`, or fact `ends` |
| verify | can it fail | fact `fails` |
| verify | is an input kept after the call | fact `keeps` |
| verify | does a type contain a loan | text: private fields (section 6) |
| verify | cleanup: is there one, can it fail, does it use loans, must the value be finished | text: `@drop`, `@finish`, private fields; fact `fails` of the hook |
| verify | what the library does with a value of an open type `T`: copy, release, keep | text: bounds; fact `releases` |
| verify | when a function is called: during the call or later, on which thread, at the same time as itself | fact `calls` |
| verify | may the function that is passed fail | fact `accepts` |
| verify | may a value or a call change thread | facts `sendable`, `shareable`, `thread` |
| verify | a condition that the caller has to promise | fact `requires` |
| verify | asynchronous: when does it start, what does closing it do | fact `starts`, `closes` |
| evaluate | can it run in the compiler | always no; constants only |
| instances | the same questions for closed types | the same rows, with the arguments put in |
| messages | the name that the programmer knows, documentation, replaced by | `links`, fact `note` |

The test of this table goes through the calls that the stages make on an external declaration. A question without a row is a failing test.

## 4. Facts

Each row has a key and one fact. A fact that is not given has the careful value.

| Fact | For | Values | Careful value |
| --- | --- | --- | --- |
| `fails` | operation, hook | `no`, `yes` | yes |
| `ends` | operation | `no`, `yes`: it never returns | no |
| `writes` | `mut` input | after success and after an error: `none`, `contents`, `replace` | replace, replace |
| `keeps` | input | `no`, `yes` | yes for `owned` and for an implicitly copyable value, no for a loan |
| `calls` | input of a function type | when: `never`, `during`, `later`; thread: `same`, `any`; at the same time: `no`, `yes` | during a call for a loan; later, any thread, at the same time for `owned` |
| `accepts` | input of a function type | the function may fail: `no`, `yes` | no |
| `reenters` | operation | can call functions of the program other than its inputs | yes |
| `thread` | operation | `any`, `caller`: only on the thread that created the value | caller |
| `sendable`, `shareable` | type | `no`, `yes`, `if` with a list of type parameters | no |
| `releases` | type parameter | the library can release a `T` by itself | yes |
| `satisfies` | interface | a type of the language or of another library, with conditions on its parameters | none |
| `provided` | member of an interface | a class that implements the interface can leave it out | no |
| `open` | interface | a class of the program can implement it | no |
| `requires` | operation, input | a condition: by its name, or as text | none |
| `starts` | asynchronous operation | `call`, `await` | await |
| `closes` | asynchronous operation | `stops`, `waits`, `no`: cannot be closed | no |
| `note` | anything | documentation, deprecated and why | none |

**Facts must agree with the text.** `writes` other than `none` needs a `mut` input, `keeps` needs an `owned` input or a value that is copied when it is passed, and `calls` needs a function type. A contradiction is IN10.

**A careful value is not always a safe value.** That a loan is *not* kept is a claim. A target may leave it to the standard only if the platform guarantees it. .NET and npm do not, so a target for them passes objects only as handles (section 6), as values that are copied, or as `owned`. Rust and Mojo do guarantee it by their types.

Who can write facts: the target, from what the platform says; and the author of a native file, in `<name>.rules.json` beside the declaration, for this file only. No one else.

## 5. What each platform says

Checked with a small library in each language and the platform's own tool: `System.Reflection`, `rustdoc` with JSON, `mojo doc` with JSON.

| Question | .NET | Rust | Mojo | npm (`.d.ts`) |
| --- | --- | --- | --- | --- |
| types, generics, bounds | yes | yes | yes, bounds and conditions as text | yes, also types that Tsonic does not have |
| exact numbers | yes | yes | yes | no, `number` is `float64` |
| absence | yes, as an attribute | yes, `Option` | yes, `Optional` | yes, if the package was written strictly |
| access of an input | `ref`, `out`, `in`; not for objects | yes | yes, one word per input | no |
| what a result depends on | only for references and `Span`, by the rules of C# | yes, lifetimes | yes, origins | no |
| copy, move | struct or class | yes, `Copy`, `Clone` | yes, traits | no |
| cleanup | `IDisposable`, but not who has to call it | yes, `Drop` | yes, `Deinitable` | partly |
| can fail | no | yes, `Result` | yes, `raises` | no |
| threads | no | yes, `Send` and `Sync`, also derived ones | no | one thread |
| conditions | `unsafe` | `unsafe`, with text | names with `unsafe` | no |
| works in the output | attributes for NativeAOT | cargo features | - | `exports` for Node |
| how it is read | the metadata of the assembly | `cargo rustdoc`; the format is not stable and needs `RUSTC_BOOTSTRAP=1` | `mojo doc`, also for a compiled package | the compiler of TypeScript |

Where a platform says no, the careful value holds. The effect is acceptable, because on .NET and npm the objects are handles, and handles need no answer about loans.

## 6. One form for each kind of thing

| In the library | In the description |
| --- | --- |
| function, static method, extension method | function, static method, function with the receiver as first input |
| **object of a garbage-collected platform** | a **handle**: `declare class` that is `ImplicitlyCopyable`. A copy is the same object. Reading and changing go through methods. |
| value type, all fields public | a class with these fields |
| value type with hidden fields | `declare class` with the capability that the platform gives |
| **object of Rust or Mojo** | an **owner**: `declare class`, only movable unless the platform says `Copy`. `&T` is a read input, `&mut T` and `mut` are `mut<T>`, `T` and `var` are `owned<T>`. |
| reference as a result, lifetime, origin | `borrow<T, a \| b>` or `mut<T, a \| b>` with the names of the inputs |
| object that contains a reference (`Iter<'a>`, `Span<T>`) | a view: a private field with a loan. The field says that the loan is there. No one can read it. |
| object that contains values of type `T` | a private field `T`, so storage, completion and threads follow by the rules that exist |
| constructor; several constructors | constructor, with overloads |
| property, indexer | a method that reads and an overload that writes; `get(index)`, `set(index, value)`; a loan if the library returns a reference |
| event | two methods: one adds an `owned` function, the other removes it |
| optional input, default value | overloads |
| variable number of inputs | overloads up to a fixed number, and one with a list if the library has it |
| `ref`, `in` | `mut<T>`, `T` |
| `out` | part of the result: a small class if there are several |
| value that can be missing: `null`, `Option`, `Optional` | `T \| null` |
| `Result<T, E>`, `raises`, exception | the result `T`; the operation fails with an `Error` that has the text |
| enum without data, flags | a class with constants, compared with `same` |
| enum with data | a union of one class for each case |
| tuple | a small class with the fields `first`, `second` or the names that the library gives |
| delegate, closure, function pointer | a function type |
| interface, trait | interface |
| associated type | a further type parameter of the interface |
| base class | the class has the inherited members, and `asBase()` gives the same handle as its base class. There is no hidden conversion. |
| static parameter: `[N: Int]`, `const N: usize` | static parameter |
| numbers of the size of the machine: `usize`, `nint`, `Int` | `uint64`, `int64`; the link knows the native type |
| operator `+ - * / %`; other operators | the same operator; a method with a name |
| iteration | the interface that `for…of` uses |
| asynchronous result | `Task<T>`; its inputs are kept |
| text | `string`. If the library wants another form, the backend converts at the call, and the description says so in `note`. |

**A library that copies and releases without telling.** .NET and JavaScript copy a value whenever they like and never call its cleanup. So on these platforms every type parameter of a library gets the bound `ImplicitlyCopyable`, and a value with a loan is refused as an argument. A `List<T>` of .NET can hold numbers, texts, handles and plain values, but not a Tsonic owner with `@drop`. For owners there are the lists of Tsonic.

**Members that the language uses** are described even if no name is written: the interface for `for…of`, cleanup, conversion to a base class, operators.

**Left out, with this reason:**

| Reason | Example |
| --- | --- |
| needs a subclass; write a native file | `DelegatingHandler` |
| the type is only known when the program runs | `object`, `dynamic`, `any`, reflection |
| not possible with NativeAOT | methods with `RequiresDynamicCode` |
| the platform does not say how long a reference is valid | a `ref` result without a rule |
| absence inside absence would be lost | `Option<Option<T>>` |
| two overloads have the same form in Tsonic | `f(int)` and `f(nint)` on a 32-bit form; the exact one stays |
| a bound has no form in Tsonic | `where T: 'static + Fn(&U)` with a loan of any length |
| a macro | `println!` |

**Names.** The spelling of the library stays. If Tsonic cannot have it, one rule makes the name, on every platform: a nested type is `Outer_Inner`; if one name stands for several types with a different number of type parameters, those with parameters get the number, as in `Comparer_1`. If that name exists too, the type is left out. A message always shows the native name as well.

## 7. Examples

**.NET**, `StreamWriter`. The program uses `Write` and `Flush`:

    export declare class Stream implements ImplicitlyCopyable { private constructor(); }
    export declare class StreamWriter implements ImplicitlyCopyable {
        constructor(stream: owned<Stream>);
        constructor(path: string);
        Write(value: string): void;
        Write(value: int32): void;
        Flush(): void;
    }
    omitted: StreamWriter.Write(object): the type is only known when the program runs

**Rust**, `fn longer<'a>(a: &'a str, b: &'a str) -> &'a str` and a buffer:

    export declare function longer(a: string, b: string): borrow<string, a | b>;
    export declare class Buffer {
        constructor();
        first(): borrow<uint8> | null;
        slot(this: mut<Buffer>, i: uint64): mut<uint8>;
        finish(this: owned<Buffer>): List<uint8>;
    }
    facts: longer fails no; Buffer sendable yes, shareable yes; finish fails yes

**Mojo**, `def each[T: Copyable, //, N: Int](items: List[T], mut count: Int, var last: T)`:

    export declare function each<T extends Copyable, const N: int64>(items: List<T>, count: mut<int64>, last: owned<T>): void;
    facts: each fails no; count writes contents, contents

**npm**, `markdown-it`:

    export declare class MarkdownIt implements ImplicitlyCopyable {
        constructor();
        render(text: string): string;
    }

## 8. Use of the answer

1. `project/descriptions` takes the answer and makes sources of the texts and rows of the facts.
2. The texts go through the same parser, names and signatures as a file. A finding in one is IN10 with the module, the key and the rule. The program gets no finding for it.
3. `signatures/external` puts the careful values and the facts together to one rule for each operation. The later stages read only this and do not know where a value came from.
4. An import of an omitted export and the use of an omitted member is LINK10 at the use, with the reason. If the name does not exist at all, it is LINK03 or the finding for an unknown member.
5. `Program` has for each external declaration that is used: package, module, key, link and closed type arguments. The backend needs nothing else, and makes a direct native call.

**Reading does not run the library.** `find` and `describe` read metadata and declarations. For Rust the tool of the platform can run a build script of a crate, as every `cargo build` does.

**The same answer every time.** The same libraries, versions and request give the same text. A cache can keep an answer under these three. It lies outside the sources, and nothing depends on it.

## 9. Files and tests

| File in tsonic/src | Owns | Excludes |
| --- | --- | --- |
| source/facts | `Fact` as a union, one class for each row of section 4 | the careful values |
| project/descriptions | an answer: modules, facts, links, omissions, and that the keys exist | meaning of a fact |
| signatures/external | the rule of an operation: careful values and facts, and that both fit the signature | where a fact came from |
| signatures/satisfies | which types satisfy an interface of a library | conformance of a class of the program, which exists |

| Test | Shows |
| --- | --- |
| three invented libraries in the form of .NET, Rust and Mojo, each with every row of section 6 | that one form is enough for all, before any of these backends exists. They run on JavaScript with an invented target. |
| for every fact: a program that is accepted with it and refused with the careful value | that each fact is used and that the careful value forbids more |
| for every reason of section 6: LINK10 with the reason | nothing disappears silently |
| every contradiction between a fact and a text | IN10 |
| the questions of section 3 | completeness |
| in each backend: a small library of its platform with every row, compared with the expected description, compiled and run | rule B5 of part 13 |

## 10. What the compiler needs

Tried with the compiler of today: external functions with loans in the result, handles and interface values as inputs work. The rest is new:

| Needed | Today |
| --- | --- |
| `declare class`: constructors, methods and static methods without a body, private fields that only describe | SYN06; a class around external functions is needed |
| external functions with type parameters and static parameters, whose closed arguments reach the backend | the contract and the backend do not carry them |
| a value that is copied when it is passed can be kept without `owned` | EXTERNAL02 |
| `accepts`, and the thread in `calls` | one value for when a function is called, nothing about failure or thread |
| `sendable` and `shareable` of an external type | only from its fields |
| `releases` | checked for bodies of generic functions, not for external ones |
| `satisfies` for types of the language | only classes that say `implements` |
| `provided` | every requirement must be written |
| rows by key instead of an offset and a copy of the text | offsets |

These are general features. None of them mentions a platform.

## 11. Open

1. An error of a library becomes an `Error` with a text. A program cannot ask which kind it was. For a file that does not exist, a library must offer a function that returns `null`. A union as result would keep the kind but would make every call longer.
2. The conversion to a base class is written, `file.asStream()`. A hidden conversion would be a new rule in typing.
3. Whether type parameters that stand for an associated type can be inferred from the interface that a class implements.
4. `starts` and `closes` are fixed together with the design of async methods and async generators.
5. Mojo gives bounds and conditions as text. The reader has to parse this text completely and leaves out what it does not know.

**Measured** (2026-12-23, prototypes outside the repository):

Size of an answer for .NET, for a program that uses files, `HttpClient` and `System.Text.Json`, with 53 spelled names:

| Description | Types | Members | Text |
| --- | --- | --- | --- |
| everything that can be reached | 299 | 5146 | 336 KB |
| only members that are spelled | 61 | 224 | 18 KB |

Finding them took less than 0.1 s. The time of the check itself is not measured, because `declare class` does not exist yet.

Functions and methods in the types of ten npm packages whose inputs and result have a form:

| Package | Share | Package | Share |
| --- | --- | --- | --- |
| semver | 100% | uuid | 62% |
| date-fns | 98% | pino | 50% |
| markdown-it | 89% | yaml | 33% |
| commander | 86% | zod | 28% |
| chokidar | 72% | express | 13% |

Together 5794 of 9835. This is an upper bound: the survey looks at the types of inputs and results, but not into the fields of an object that is passed. The reasons for the others are, in this order: `any` or `unknown`, function types with overloads, intersections, computed types, objects with any keys. Libraries whose interface is made of computed types, such as zod, cannot be used directly. A native file with a small interface can use them.

## 12. Changes to the specification

- BOUNDARIES, input: the declaration gives the careful rules, facts say more, and a description of a target counts as a contract. A declaration without an implementer is still refused.
- LANGUAGE: `declare class`.
- Handbook, external functions: `<name>.rules.json` instead of `contracts.json` and `providers.json`.
