# 21. The command line

[Compiler design](../../../compilers/shared/design/HLD.md#2-folders-of-compilerssharedsrc) · [Modules and targets](../../../docs/language/LANGUAGE.md#project-and-names) · [Descriptions](../../../docs/language/BOUNDARIES.md) · [Interface](../../../docs/guide/frontend.md) · [Our libraries](../../../libs/common/design/HLD.md)

See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use). [Section 11](#11-choices) lists the choices and what they were made against.

The [launcher](#command-selection) is the public command. The native backends
share one command implementation in the `command` folder of `tsonic`. A backend adds a `Target` and a `main` of a few lines. The command follows the [module rules](../../../docs/language/LANGUAGE.md#project-and-names).

## 1. Commands

    tsonic new   [target] [--library NAME]
    tsonic help  <target>
    tsonic check [target] [--test] [--diagnostics COUNT]
    tsonic build [target] [--test] [--diagnostics COUNT]
    tsonic --help | --version

The launcher removes the target word and starts the selected private
executable. Direct compiler tests can use the following native forms.

    tsonic-<target> new   [--library NAME]
    tsonic-<target> help
    tsonic-<target> check [--test] [--diagnostics COUNT]
    tsonic-<target> build [--test] [--diagnostics COUNT]
    tsonic-<target> --help | --version

The folder in which the command runs is the package. No other folder can be named, and no argument names a source.

| Command | Does | Writes |
| --- | --- | --- |
| `help` | prints the platform setup for this target | nothing |
| `new` | creates the Tsonic files, or adds missing editor settings (section 8) | files that do not exist yet |
| `check` | checks the same program as `build`. For a library without an entry, checks its modules. | only inspection products under B1 |
| `build` | checks the program and writes the output | the folder `output` |

- For a package that can be built, `check` and `build` find the same, because `check` also makes the output, and looks at the place where it would go. It leaves sources, project settings and generated output untouched. Only `build` replaces the output. Either command can encounter an error while writing inspection products (section 5).
- `N` in `Checked N modules` is the number of modules with a source, those of libraries included.
- There is no `run`: the tools of the platform do what comes after `build`, by the [second condition](../../../compilers/shared/design/HLD.md#second-condition-the-tools-of-the-platform-build) of the design. The last lines of `build` say what to start next. They come from the target.
- `--diagnostics` is the greatest number of findings, 200 without it.
- `--test` keeps [acknowledged access checks](../../../docs/handbook/collections/unchecked.md) in every module. Both options may appear once each, in either order. Pass the choice from `Request.test` to `Plan.test` and the backend's emission options.
- Target settings belong in `tsonic.json`. All targets have the same command options. The same package in the same mode gives the same output.

| The package has | Roots | `check` | `build` |
| --- | --- | --- | --- |
| `main` | the module `main` | yes | yes |
| no `main`, and functions for callers in the language of the platform, in the settings of the target | the modules of these functions | yes | yes |
| A Tsonic source library with neither setting | every [public module selected for the target](#6-collecting) | yes, with everything that the frontend and the descriptions can say. `emit` is not called, because there is nothing that starts. What only `emit` finds, such as an unavailable output representation, is found in an application that uses the library. | refused. Such a library is installed with its sources. |

A source library reports the public modules unavailable on the requested
target, grouped by the missing dependency with a chain for each module.
The command never removes an application root or a platform entry.

## 2. Results

| Exit code | Meaning |
| ---: | --- |
| 0 | done |
| 1 | something in the package has to be corrected. Every finding has been printed. |
| 2 | the command was used in a wrong way: an unknown argument, no `tsonic.json`, `build` for a library |
| 3 | the computer refused something, for example a file cannot be read, or the compiler has a defect |

Findings and errors go to the error output. `Wrote out/js`, `Checked N modules` and what to start next go to the output. Nothing is printed twice, and there is no color.

If `checkSource` throws or the target reports a compiler defect with `output.fail(message)`, leave the older output intact, write `The compiler failed. This is a compiler defect. Please report it at https://github.com/tsoniclang/tsonic/issues.` once before the message on the error stream and exit with 3. File errors keep their own text.

    src/main.ts:3:5 BIND04 "x" No value with this name is visible here.
      related src/text.ts:1:1
    tsonic.json:4:17 SET03 output must be a folder inside of the package.

A line begins with the path from the folder of the command, then the line and the column if there is a place. Both count from 1, and a column is a unit of UTF-16 as in the frontend. **Reason:** a message is the same on every platform, and the protocol between editors and compilers counts in UTF-16 by default. Then come the code, the details of the finding and one sentence. A type in the details is written as the source writes it, for example `expected Metres found Feet`, and a token as it stands there. If two types are written alike, a sentence says that they are two. The sentence belongs to the code. If the frontend knows more about the case, its reason follows as a second sentence, which says what to write there. The part that finds the mistake makes the reason from what it has decided, never from the spelling of a name. For the syntax it is the token at a place where the grammar asks for another one. The order is that of the frontend, or that of the places in a file of settings.

A limit that was reached has no code. Its first line has the limit, what was in use, what was asked for and what is allowed. The lines after it have the place, and then the places that led there. A recursion has the same place many times, which is one line with the count. A place in a text of `code` is shown as in a finding: the place of the `code`, and below it the text with a mark.

For CONST04 the reason after the sentence is the message of the error. Show an empty message as `""`. Show control characters as in an excerpt of a generated text, so that a message stays on one line. The frontend has already bounded the message and chosen the place.

Every other reason is written with its control characters shown in the same way. The condition of an unsafe operation comes from a library, and a finding stays on one line whatever that text contains.

**Codes.** Those of the frontend have their sentences in [the shared compiler](../../../compilers/shared/src/public/messages.ts). Those of a target come from the target with a sentence. The command has these:

| Code | Meaning |
| --- | --- |
| SET01 | the text of `tsonic.json` has not the form of section 4 |
| SET02 | a field that is not known, or one that is there twice |
| SET03 | a field that is missing or has a wrong value |
| FILE01 | the package is not made for this target |
| FILE03 | all sources together have more than 64 MiB |
| FILE04 | the output cannot be written to its place (section 7) |
| FILE05 | a private import required by the installed backend cannot be resolved (section 6) |
| FILE06 | a selected foreign definition cannot be linked from its package (section 6) |

A wrong `tsonic.json` of an installed library has the same codes, with the path of that file.

## 3. Files

When command records retain a string, their constructors take ownership of it.
A caller may still lend a string to a lookup. A source folder read through a
plan is a loan from that plan.

    cli/command/src/
        run.ts                  the commands, the order of the steps, the exit code
        arguments.ts            the arguments
        target.ts               the interface of a target
        settings/
            value.ts            the values of a file of settings
            read.ts             text to values
            fields.ts           the fields of an object, and which of them nobody has asked for
            exports.ts          functions named for callers on the target
            paths.ts            paths inside of a package
            package.ts          tsonic.json
        package/
            sources.ts          reading files
            archives.ts         package-local requests and selected inputs
            objects.ts          object headers and defined symbols
            files.ts            the file of a module
            libraries.ts        finding a name
            metadata.ts         JSON data from a package manager or platform
            npm.ts              direct dependencies in node_modules
        project/
            availability.ts     targets of a library source and reasons for a lost target
            collect.ts          the rounds
            question.ts         the kind of package and the names for the target
            answer.ts           an answer of the target
            plan.ts             what is built, and where
        store/
            bytes.ts            numbers and texts in the content of an entry
            place.ts            the folder of the store and the place of an entry
            store.ts            finding, recording and publishing an entry
        output/
            place.ts            line and column of an offset
            finding.ts          a finding of the command
            report.ts           lines for findings
            json.ts             strings and lists in a target manifest
            line.ts             shell commands after a build
            output.ts           the files that a target makes
            destination.ts      whether the output can go to its place
            write.ts            the folder of the output
            create.ts           `new`
        contract/               programs with their expected files and output (section 10)

| File in `cli/command/src` | Owns | Excludes |
| --- | --- | --- |
| `run` | the commands, the order of the steps, the exit code | how a step works |
| `arguments` | the form of the arguments and the text of `--help` | what they do |
| `target` | the interface `Target` | every single target |
| `settings/value` | texts, truth values, numbers, lists and objects with their places | reading, writing |
| `settings/read` | the form of the text, escapes, SET01 | which fields there are |
| `settings/fields` | asking for a field with its type, SET02, SET03 | the meaning of a field |
| `settings/exports` | `readExports` and the `Entries` interface for recording each selected function | names allowed by a target |
| `settings/paths` | paths with `/`, what stays inside of a folder | files on the disk |
| `settings/package` | the fields of `tsonic.json`, their defaults, their rules, P1 to P5 | reading files, fields of a target |
| `package/sources` | reading files, the limit for all sources, FILE03 | the order of the rounds |
| `package/archives` | selected package files, real paths, reuse of inspection and symbol ownership | choosing the requested system |
| `package/objects` | archive members, object format, machine, visibility and external definitions | package location and build inputs |
| `package/files` | which file a module has, which module a file is, all modules of a package | library names |
| `package/metadata` | JSON objects, arrays, strings and scalar text in installed metadata and tool output | settings and interpretation of fields |
| `package/npm` | direct dependencies, hoisted installations and package identities on every target | matching an import |
| `package/libraries` | the Tsonic libraries of a package, and what a name means there | how a platform installs them |
| `project/availability` | targets of each selected library source, one dependency question per source position, path and form, the import edges that remove a target and the resulting chains | typing a body or guessing from errors |
| `project/collect` | the rounds of questions and answers, each module once | where an answer comes from |
| `project/question` | the package's library status, open names, members, reached library folders and resolved source types | deciding whether the package has an entry, the answer |
| `project/answer` | the calls of the frontend for an answer of the target, the alternatives of an omission | reading a library |
| `project/plan` | the folders, the functions for other callers, private wrapper imports and the source root of each installation | resolving imports |
| `store/bytes` | the encoding of numbers and texts, a failure for a damaged or missing part | what the content means |
| `store/place` | `Place` with the names allowed in a path, the nearest `node_modules` of a project folder, removing versions that are not in use | what an entry holds |
| `store/store` | `Store`: `find` by place and question, `record` the inputs before a tool runs, `keep` its result. `Files` is what it asks of the computer. The one format of the head | starting a tool, the form of a document |
| `output/place` | the line and the column of an offset in a text | sources of the frontend, which knows them itself |
| `output/finding` | code, path, place and sentence of a finding | the findings of the frontend |
| `output/report` | the lines for a result of the frontend and for findings | what a code means |
| `output/output` | the files and links of a target, their paths, what a target refuses | writing |
| `output/destination` | whether the place of the output is free or can be replaced, FILE04, the text of the marker | changing anything |
| `output/write` | writing the output, replacing the older one, and what remains after an error | what is in it |
| `output/json` | `quoted` for a JSON string, `texts` for a list of strings and `listed` for a list of written objects | fields and order of the manifest |
| `output/line` | names that need no quoting and the shell command following a build | selecting a tool or its arguments |
| `output/create` | the files of `new` | files of the platform |

**The next command.** An application build prints the executable line
without an introductory phrase. Each target supplies the program and
arguments. `commandLine` separates them with one space. It quotes each
word outside `plainName` with single quotes for a POSIX shell, closing
and reopening them around an escaped apostrophe. A relative path starting
with a dash gets a leading `./` before quoting so it stays a path.
A library build prints no command.

**Imports.** `command` imports its own files with `./` and `../`, the frontend with `@folder/name` as the backends do, and `node:fs`, `node:path` and `node:process`. From the frontend these are `@index`, the rows in `@public/…`, the program and refusal rows in `@program/rows/program`, the types in `@project/project`, and `@platform/list`, `@platform/input`, `@platform/vocabulary` and `width16` of `@platform/text` for its lists, bytes, names and offsets. Nothing in `src` imports `command`. `settings` imports only `output/finding` from outside of its folder.

## 4. The reader for settings

`tsonic.json` has the form of JSON. JSON is absent from the language, `node:` and `js:`. The separate library [`@tsonic/json`](../../../libs/packages/json/design/LLD.md) serves programs. The command needs the place of every field and the exact digits of each number for diagnostics. Its private `settings/read` reads only the form below and has no writer.

| In the text | Value |
| --- | --- |
| `"…"` with the escapes of JSON | a text |
| `true`, `false` | a truth value |
| `[…]`, `{…}` | a list, an object whose fields keep their order |
| a number | Preserve the digits for reporting. No setting accepts a number. |
| `null` | SET01. No field takes it. |

- Every value has its start and its end as offsets in UTF-16 units. A field has the place of its name too.
- The first mistake in the form ends the reading of this file, because nothing after it is certain. The reader keeps this one finding. A failed read without it is an internal error. Of the fields all mistakes are found.
- Not accepted: comments, a comma at the end, a double name, half of a pair of surrogates, bytes that are no UTF-8, more than 64 levels, more than 1 MiB. These are SET01, and a double name is SET02 with the first one as related place.

**Fields.** Every reader of an object asks for its fields through `Fields`:

    let fields = new Fields(move(object), "");
    const main = fields.text("main");            // null if it is not there, SET03 if it is no text
    fields.finish();                             // SET02 for each field that nobody has asked for

So there is no second list of the known fields, and a target reads its settings in the same way as the command.

A target that offers `exports` calls `readExports(own, plan)`. When the field is absent the plan stays as it was. When present it must name at least one module, with a nonempty list of function names for each module. An empty object gives SET03 at `exports`, an empty list at the module name. The reader calls `plan.entry` once per function in source order through the `Entries` interface.

The target writes the fields of its manifest in order. The helpers in `output/json` escape quotes and backslashes with a backslash and write a control character below 32 as `\u00` and two lowercase hexadecimal digits. Other characters stay as written.

**`tsonic.json`** declares the [project settings](../../../docs/handbook/modules/settings.md). The command checks:

| Field | Rule |
| --- | --- |
| `targets` | required; names of small letters, digits and `-`, each once, at least one; as an object, a name has an object |
| `name` | required for an installed library, cannot begin like a path, and must have no `reservedLibraryReason` ([the frontend interface](../../../docs/guide/frontend.md)) |
| `main` | a path inside of the package that ends in `.ts` and lies in `source`. The path of the file for all targets is written, also if there is only one for the target. |
| `source`, `output` | a folder inside of the package. `output` is not the package itself, does not contain the sources and does not lie in them. If the package itself is the folder of the sources, `output` lies in it. |
| `files`, `output` | only the placeholders that the field allows, each once |
| `slash` | [Package literal factory](../../../docs/handbook/modules/package-settings.md). For the owning package call `useSlash(project, instance, specifier, exported, path, moduleSpan, nameSpan)` with a `settingsSpan(start, end)` for each value before discovery. Omit the call for an absent setting. |
| `autoImport` | an array of distinct module names. Omission means `["lang:defaults"]`. An empty array imports nothing automatically. Reject the old `ambient` setting. |
| `internal` | a list of modules of the package, each once: the path in `source` without `.ts`. Each of them has a file, for all targets or for one of `targets`. Only a package with a `name` has the field. |

`output` of the target comes before the general `output`. Fields of another target are not looked at (B7).

A finding of the frontend at a place in the settings has the path `tsonic.json` and no line. `output/place` computes it from the text that the command has read.

Keep the import list and slash factory together in the package settings. A slash factory is an object with exactly
two nonempty strings, as in `"slash": {"module": "common:pattern", "export": "literal"}`. A malformed field is
SET03 and a duplicate key follows the ordinary settings rule. Preserve each value's own span. When the first module
of this installation enters the project, give both settings to the frontend independently. An absent import list
does not suppress a factory. A dependency has its own settings even when its first use comes through a driver.
Use the logical settings name `tsonic.json` within each package, so that `./grammar` names `grammar.ts` in
that package's source root. Show the installed settings path in a diagnostic by looking up its package instance.

For an input issue caused by a finding, follow the registration and rule with
the inner site and any related site. Show the file, one-based line and column
and the value at each site. Label a generated driver as generated.

The compiler package supplies `common:prelude` through its automatic imports. Use its ordinary maps, sets and text
operations. Where a file joins text and paths, name the path import `joinPath` to leave the text extension visible.
Use positions belonging to the text being sliced. Keep the offsets of settings and reported places in UTF-16.
A module enters the project on the first successful insertion of its package and logical path.
Repeated entries in one module keep their individual export choices.

## 5. What a target gives

    export interface Target {
        name(): string;                                                 // "js"
        program(): string;                                              // "tsonic-js 0.3.0"
        sourceEnding(): string;
        slots(): NativeSlots | null;                                 // explicit source imports, e.g. ".js"
        input(content: owned<uint8[]>): InputBytes;                     // bytes for the frontend
        configure(this: mut<this>, own: mut<Fields>, plan: mut<Plan>): void;
        installed(folder: string, application: boolean): Installed[];
        describe(this: mut<this>, question: Question, answer: mut<Answer>): void;
        emit(this: mut<this>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void;
        setup(): string;
        handbook(): string;                                            // "javascript"
    }

    export function run<T extends Target>(target: mut<T>, words: Slice<string>): int32;      // the exit code

| Function | Called | Gives |
| --- | --- | --- |
| `configure` | once, after `tsonic.json` is read | It reads the settings of the target. With `plan.entry(module, name)` it names a function for callers in the language of the platform. |
| `installed` | once for each package that asks for a name | The target calls `package/npm` with the requesting folder and whether it is the project. Each `Installed` contains all paths encountered for the instance, its real folder, and its name and version followed by the project-relative real path when nonempty. The command looks for `tsonic.json`. |
| `describe` | exactly once, after the last round, also if no name is left. Not after a finding, or if a limit has stopped the compiler. | the rest of the names, section 6, and in the target itself what it has to read for `emit`. `tsonic-csharp` reads installed metadata and restored dependencies here. Read explicitly imported source declarations here as well (B8). |
| `emit` | once, if the check accepts and the package has an entry | files, findings, and the lines that say what to start next |
| `setup` | in `new` and `help` | platform commands and project settings, one line per step, without a final newline |
| `handbook` | in `new` and `help` | the folder of the target in the handbook |

The command reads the optional boolean `styleNames` from the selected target's
settings into `Plan.styleNames` before `configure`. It defaults to true even when
a caller constructs a plan directly. False keeps the spelling of authored names
subject to target legality and name conflicts. Writers do not read the setting again.

The command sets the read-only `Plan.build` once from the request before
`configure`. It is true for `build` and false for `check`. Every `Question.build`
carries this same value into `describe`. The target reads the plan in `emit`
and never parses command arguments again. Both modes still validate the entire
output and report the same refusals.

Pass the accepted check's original `Assembly` to `emit` in both modes. Every
target calls shared selection with that mutable assembly and its ordered
choices. Selection allocates fresh stamps from the project's counter. A target
borrows the immutable program from this assembly after selection, without
rebuilding the assembly or starting a new counter.

After `configure`, the command decides once whether the package has an entry (section 1). It passes the package's answer to `describe` as the read-only field `Question.library`. This is true exactly when the package has neither `main` nor a function named by the target for platform callers. Only `check` reaches `describe` in that case. Otherwise both commands require emission on success.

An application and a library can both have no open names. The target uses this field to tell whether it needs the prerequisites of emission, without reading the settings again. A library still needs the prerequisites of the names it asks the target to describe.

If a prerequisite for the entire question is missing, `describe` calls `answer.refuse(code, sentence)` once and returns. This works even when there are no imports. The command reports that one finding at `tsonic.json`, ends collection and returns 1. No individual replies are required and no missing names are reported. A missing module on a working platform still gets its own `missing` reply.

`Plan` records the package folder, output folder, entries with their logical modules and the source root of each installation for `output.link`. The collector gives the reader the checked `Use.source` during description. Emit from that answer. Never derive a native filename from a Tsonic module.

**Driver inputs.** Give `plan.driver(wrapper, slot, specifier, exported)` for
each selected launcher binding of the [writer interface](../../../compilers/shared/design/hld/writers.md).
The installation maps each slot to an ordinary module and exported
declaration under the same package rules as project code. Resolve from
the installed wrapper. Register each resolved identity once with
`addDriver(project, slot, instance, module, exported)`, even when two
slots use one file. Leave the application import map unchanged.
A replacement installation can supply all slots.
Do not collect an implicit list of symbols by service. Bind the application
entry as a checked function argument to the driver wrapper at construction
and specialize it for the application signature. No library root acquires
a main function. Demand only reached operations from the selected program.
A package that writes nothing, a library without main and without entries, gets no driver modules. It starts nothing, so
their native files are not asked for either.

**Native bindings.** Supply the target's location key convention once with `target.slots()`
when setting the native file ending. Return null for one slot per input and none for the result.
After `answer.module`, pass the native implementation shape with
`answer.binding(id, owner, name, form, arity)`. Use a unique id for each export or member and give the
class before its members. The owner is the exported class name for a member and null for a top-level
export. Forms are `function`, `class`, `constructor`, `method` and `static`. Follow
[Native export identity](../../../compilers/shared/design/hld/writers.md#native-export-identity)
for the slot count and contract. Shared checks the binding and limits it to authored `binds`.
An ordinary source reference requires a typed description.

**Source types for native readers.** In `configure` call `plan.sourceType(wrapper, key, specifier, exported)`.
The target chooses a distinct key for each request. Resolve the ordinary package import from the installed
wrapper. After adding its source, call `includeModule(project, instance, module)` before
the first question. Discover its imports and re-exports in that installation in the ordinary
source rounds, including dependencies in other packages. A missing wrapper or module gives
FILE05 before description. This request creates no driver, entry or application mapping.

In `describe`, `question.sourceType(key)` gives `instance`, `module` and `exported` for the requested binding.
Pass those fields to `answer.referSource(local, instance, module, exported)` in the native module's description.
The frontend resolves the export, including re-exports. Duplicate or unknown request keys are target defects.
The command includes these modules in the first round that asks for a native module, before `describe` answers it, and
goes through one more round for their own imports. A program without a native import never loads them. The wrappers of the
driver are included before the first round, because the driver is part of every program.

For example, a reader describing `Get(int*)` can use the wrapper's Pointer even if the application has no
such import or its dependency resolves to a different installation. Searching for a class or role is ambiguous.

`Output` takes the result: `text(path, content)`, `bytes(path, content)`, `copy(path, from)` for a file that belongs to the backend, `link(path, instance)`, `uses(path)` for a file that the target has read (section 7), `next(line)`, and for what cannot be built `refuse(code, sentence)` and `refuseAt(instance, module, start, code, sentence)`. Keep target refusals in their shared form. Each primary and related site has its own package instance, source and offset. Resolve each against the program modules and report the related path and place even when it belongs to another file. A refusal without a primary site belongs to the settings. A path is relative, with `/`, stays inside of the folder and comes once. Anything else is a defect of the target and ends with exit code 3. If the target refuses something, nothing is written, also if it has given files before.

A target gives check notices to `Output.notice(line)`. After a successful
check the command writes them in order after the module count. A refusal or
a failed output check prints no success notices. Build instructions use
`Output.next(line)` and appear only after writing the output.

**A link to native files.** `output.link(path, instance)` makes a relative link at `path` to the real source root of that installation. Resolve the root from the package selected during collection. A target names the instance and cannot choose a different folder. The path beneath the link is the native source's path from this root, including every subfolder. Changing the layout of a target's files never changes the root. Nothing can have a path below a link. The command compares where it leads before the output is replaced. Without links two packages with a module `views/render` could not be told apart by a compiler that looks for modules in folders, as the one for Mojo does: with an include path for each package both would be `views.render`. With the link, the first part of the name is the package, and the files stay in place (B2).

`tsonic build` writes the target files and stops. A target prints the next command as text through `next`. The user invokes the platform tools for setup, restore, compilation, publication and execution. No options are passed through. Keep platform settings in the platform manifest. Only imported type inspection can start `mojo doc`, `cargo metadata` or `rustdoc`.

A target supplies files, findings and next steps through `Output`. The command alone replaces output, prints and exits. Inspect dependencies in `installed` and all imported declarations in `describe`. Link reached implementations in `emit`. A library without entries skips `emit`. [The build rules](#7-writing-the-output) govern inspection in both commands. Both use the [shared rules for reusing native inspection documents](../../../compilers/shared/design/hld/writers.md#reusing-native-inspection-documents).

- C# reads restored metadata for imports. Local sources and generated sources belong to one user project. A missing or stale imported assembly gives a finding with `dotnet build <project> -c Release` under B8. Missing restore data requires `dotnet restore <project>`.
- Rust uses locked offline inputs. A missing crate or lockfile gives RUST_LINK with the remedy `cargo fetch`. Reuse current signatures from [the store](../../../compilers/shared/design/hld/writers.md#reusing-native-inspection-documents). On a miss run Rustdoc for the required crate. Direct inspection writes only to `target/tsonic/read`, and only the store keeps its result. Without Rust imports, installed crate dependencies to resolve or native files, start no tool.
- A type reader can execute package code ([the external declaration rules](../../../docs/language/BOUNDARIES.md)). Preserve the old output on failure. Pass a tool's original diagnostics through once, including file, line and column. If streams cannot be inherited, carry the diagnostics in a shared tool failure result. An invalid project gives exit 1. Failure to start the tool gives exit 3. Neither is a compiler defect.

## 6. Collecting

Identify a package by its index while opening it. Borrow the instance name from the opened
package for subsequent resolution. For coverage, keep the target name independent of the row
while recording importers and losses. A module can import itself.

**System selection.** In `configure`, call `plan.system("linux")` or `plan.system("macos")` for a fixed output system. A portable target leaves it unset. The command asks [the final source question](#6-collecting) for a fixed system after all Tsonic providers and sources have been found, even if no platform names remain. The platform reader receives only the surviving requests.

**Archive check.** For the [package archive table](../../../docs/handbook/modules/platform-bindings.md#bind-a-function-in-an-archive) resolve the declared key from the operation's owning instance. The shared command selects by the requested system and architecture, never by the build machine. Resolve and confine the real file inside that instance, protect it as a build input, and inspect each selected archive once. Check its members, object format, machine, exported definitions and linkage against the requested ABI. Reject external member references, missing or conflicting symbols, mismatched architectures and a reused identity with different contents. A name appearing in an undefined reference supplies no implementation. Give writers the verified archive identity and exact symbol, with the checked operation from [the foreign call rules](../../../docs/handbook/modules/platform-bindings.md). No writer searches for an archive or repeats its inspection. Each writer still verifies the operation's native representation and calling convention. The platform links it.

Register the table of each instance before emission. The writer requests `output.archive(instance, key, system, symbol)` only for an active foreign operation, for each system it builds. The system is `linux` for Linux x64 or `macos` for macOS arm64. Return the absolute real path of the checked input, or record FILE06 and return null. Protect both the selected and real paths. Cache inspection for this build by real file and machine. Distinct keys for the same file reuse its definitions. Resolve competing definitions per requested system. Do not open files for unused entries. Read `archiveUses()` from the checked program before selecting implementations. Compare each request against the declaring instance’s table. An undeclared key is SET03 at the `archive` field even on an unused declaration. Reject fields on the operation other than `archive` and `symbol` inside `foreign`.


**Source library roots.** For a library with neither `main` nor selected
platform entries, enumerate logical module paths with the package's
`files` pattern. Select the common file or the requested target's file
as for an import. Include each available path once unless the package
lists it in `internal`. A public module needs no import from an index
or application to be a root. Keep the diagnostic for an empty root set.
The other two rows of [section 1](#1-commands) keep their own roots.

**Library identity.** When the project checks a source library, an installed
dependency whose real folder is that library's root refers to the project
instance. Record its installation paths as usual. A different folder
remains a different instance even for the same package name and version.
Resolve each name through the requesting package's own direct dependencies.
Only the project can request its development dependencies. Reaching the
root through a dependency grants the importer no additional names.

**Availability.** The command owns one set of targets for each logical
module in each installation. Start with the declared targets on which
the file pattern selects a file. A replacement wins over the common file
only on its target. Resolve an import relative to the selected physical
file or by the direct dependencies of its package. The same library name
can have a different provider on each target. Keep each resolution tied
to its installation. A path in `internal` remains private on every target.
Check the setting against all declared targets even for an unreached path.

For a source library remove a target when an import or re-export of
the selected implementation needs a source module absent on that target
and present on another declared target. Repeat until no set changes.
Start with the full sets so a cycle alone loses nothing. Retain the
edge that explains each loss. Only the selected body contributes its
dependencies. For a displaced common form use only the imports needed
to establish its public contract and exported constant values. Use the frontend's source questions
and the ordinary resolver. A native operation or an omitted binding
is not a source module. Never infer absence from a diagnostic. An unknown
name, a missing file on every target, a private path, ambiguous owners,
a broken implementation and an invalid setting remain errors.

Check a public root on the requested target if it survives. Otherwise
print its chain, grouping roots by the dependency absent on this target.
A library module with no target left is an error with its chain. An
application retains the targets required by its settings and files.
Importing an unavailable module gives LINK09 with its spelling, the
targets on which it exists and the chain when an import caused the loss.
For example, `common:process/ports` needs `platform:io`, absent on `js`.
A source selected on one target does not require any other target.

Starting at the roots, follow the ordinary source questions, including
imports, re-exports, automatic imports and dependencies of required
declarations and constants. An internal module reached this way has
the same checks as any selected module. Check all selected bodies,
including unused functions. Do not read an unrelated private body or
request its platform bindings. A dependency missing on every target is still
an error. Keep this choice separate from demand for generated code.

The package under check or build owns comparison of its common and
target declarations. This includes application modules. For a library
check each declared target before distribution, even for exports that
no current application uses. Compare the exports, overloads, constants,
ownership, origins, effects and native promises of each pair (LINK08).
Start from the common exports and public members. Follow aliases,
re-exports, bounds, signature types, inferred contract facts and constant
dependencies transitively, even through a private declaration. Include
everything needed to prove a public representation or capability.
A name used solely in a private field or private method of the displaced
implementation needs no resolution on this target. A body displaced by a target implementation is never
executed or required to link its private runtime dependencies for that
target. Check that body on targets that select it.

Mark the public common declarations of multi-target libraries for the
[portability check](../../../compilers/shared/design/lld/signatures/relations/portable.ts).
Use the declared target count, library role and internal module list.
Mark the common form of a pair in the package under check and an
unreplaced common module wherever it is selected. An application does
not acquire library portability requirements.

An installed dependency supplies one implementation of each reached
module. This also applies to a dependency of a driver, a transitive
dependency and a linked installation. Resolve the logical module name
and target before collecting imports. Test for a common sibling to
distinguish a replacement from a target-only module. When a replacement
is selected, add only its source. Do not read the sibling as a form,
collect its imports or check its body in the consuming program. Check
the selected declarations, bodies, effects and native bindings as usual.
An installed library being checked as the root owns its comparisons
just like any other root library.

Test a library with a public common module, a public target file and an
internal helper imported only by the latter. A bad call in the helper
fails that target alone. A second public module with a bad unused body
fails every target on which it exists. Repeat with a re-export, a custom
`files` pattern and an internal path that has no file on any target.
Check that consumers still cannot import private paths.

Test a library whose replacement keeps the common signature and whose
displaced implementation depends on a different platform. An installed
consumer must succeed without that platform. With a private WaitSet in
the common Wake and a private Bell in its replacement, the replacing
target must not request the WaitSet provider. Expose that type through a
public result alias or an exported constant and require its resolution. The library check must
reject a changed public result or constant with LINK08. Check LINK09
for an import missing one of the importing file's targets in both roles.
Accept a common file in a single-target package importing a module for
that target. Also accept a common file importing one logical module
with a separate implementation for each required target. A missing
dependency of the selected implementation must still fail.

Resolve driver inputs with the same selected target and package
identities as ordinary imports. Protect the installation from replacement
by the output. Register each export with `addDriver` before the first
question and collect transitive ordinary imports once.

The package of the command is the instance `project`. One round answers every open row of `wantedModules` in order:

| Row | Found | Calls |
| --- | --- | --- |
| a path | only the file for all targets | `addModule`, `nameModule` |
| | only the file of the target | the same |
| | both | the file of the target as above, then `addForm` with the key `/` and the path of the module, and `nameModule` with the same logical path |
| | none | `answerMissing` |
| a name that a Tsonic library covers | its module | the module as above if it is new, then `mapModule` |
| | the library has no such module, has it in `internal`, or is not made for the target | `answerUnknown` with this reason |
| a name that several of them cover for this target | | `answerSeveral` with their names, so the frontend reports LINK02. No module is looked for. |
| another name | | none in this round |

- **Paths.** For each file, including an installed file or an inactive form, give `nameModule` the logical module, the file path relative to the source folder of its own package and the display path. Use the physical directory also for a hint about an incorrect relative import. A file and its form have the same logical path and each has its own physical path.
- **Automatic imports.** With the first module of each package, pass a written `autoImport` array to `beginAutoImports`, then `useAmbient` for each entry with its settings span. For an omitted list send neither. The compiler resolves `lang:` internally. Refuse any package claim on that prefix.
- **File selection.** Apply [the file selection rules](../../../docs/handbook/modules/targets.md) to every package. For example, on C# select `sort.csharp.ts` if present. Supply `sort.ts` as its form only for a pair in the package under check. Apply the coverage rule below to a target file without a common sibling. Resolve explicit native imports of the selected source during collection, before checking the program.
- **Target coverage (LINK09).** Give the frontend each selected file's required targets with `useTarget` and the targets of each resolved path or name with `offerTarget`. An address is local to its importing instance. Include separate providers for the same name on disjoint targets. A common application file requires its package's targets. A common library file requires the surviving targets on which it is used. A replacement requires only its selected target, also in an installed library. Compare the two sets on every import and re-export and at each use through an automatic import. An empty difference suffices. Availability establishes neither visibility nor agreement of signatures. A missing selected implementation with proved alternatives gets `answerUnavailable`. Other misses keep their ordinary resolution errors.
- **Coverage tests.** Check common and target bodies, two providers on disjoint targets, a re-export, an automatic import, a surviving cycle and one with a missing dependency. Check grouped omissions, a misspelling, a private dependency, an empty set and an application reaching an unavailable module through a library.
- **Source contracts.** Supply the selected module and any form required for this package intact. The frontend reads [native declarations](../../../docs/handbook/modules/external.md) from each and compares their checked promises. No source directive executes during collection.
- A round without an answer ends the rounds, and so do `complete` and `stopped`. Without a finding and without a limit, `describe` then gets all open rows at once, with the folder of the package that asks for each, and the list of `spelledMembers`. This sorted, unique list includes the names of members declared by source `declare class` contracts as well as names used after a dot. A reader must be able to supply every bound member even if no expression calls it. Discovery works before binding resolution, so this list is a set of candidate names, independent of import aliases. The question also gives `libraries`, an ordered list of the distinct installed Tsonic packages whose modules were reached, each with its `folder` and its `instance`. The instance is the identity under which the project has its modules, so a reader passes it to [`referSource`](../../../docs/guide/frontend.md#answer-requests-for-modules) and computes none. The target can check their native prerequisites together.
- Each package in the project records whether collection has opened its profile. Register that profile only on the first opening. `Question` takes the root from position zero and lists only opened installed packages in package order, once each. Merely locating a dependency does not open it.
- The compiler asks again about nothing that is described, so this happens once.
- `checkSource` follows, unless collecting has findings of its own. It is the only place that reports findings in sources.

**The source of a request.** Give the frontend `Target.sourceEnding()` before its first round. Require the extension of imported files in the target language, `.js`, `.cs`, `.rs` or `.mojo`. Each `Use` carries the importing installation and folder. For an ordinary library name `source` is null. For an explicit native file `source` is the absolute checked file path inside that installation's source root and `specifier` is the canonical `./` path from that root. Resolve active files after [system selection](#6-collecting). Never ask the installed package resolver about a relative native file. Retain the original span for a missing file or failed description. Include source files in output collision checks.

**The answer.** `Answer` has a function for each kind of description row, including `module`, `item`, `type`, `member`, `refer`, `pass`, `omit`, one for each kind of fact, and for each row of the question `found(row, instance, module)` or `missing(row, reason)`. It passes them on to the frontend at once and keeps no copy of the description. The target never sees the project. Unless the target refuses the whole question, a row that gets no answer, or two, is a defect of the target.

An input of an omission can be of several types. `Answer` makes one omission for each combination, up to 16. With more, the kinds of all types of an input stand for them, which can refuse a call but never lets a wrong one pass.

**A path that names the file of a target**, such as `./words.js.ts`, is `answerMissing`. The report adds what to write: `Write ./words.ts, which means the file for the target that is built.` For a path to a folder that has an `index.ts` it says: `A folder is no module. Write ./shapes/index.ts.`

## 7. Writing the output

**What is replaced.** Replace the entire target output folder. Keep platform project files, SDK intermediates, native sources, assemblies, published executables and caches outside it. No target writes a platform project file.

**When it can be replaced.** After `emit` both commands check the path to the parent and refuse a pre-existing `<output>.new`. Only `check` reads throughout. `build` first makes `<output>.new` exclusively, then checks the destination and `<output>.old` while it owns that folder. A refusal is FILE04. An I/O failure is exit code 3.

| Rule | |
| --- | --- |
| No part of the path below the package is a link | nothing is written or removed through one |
| The folder is not there, is empty, or has a marker | A marker is the ordinary file `.tsonic` with exactly two complete lines: the name of the target, and `tsonic-<target>` with a version. The target has to be the same, the version not. A part of a marker marks nothing. A version is three numbers with a point between them, and can have a `-` with a text behind it: one or more parts of letters, digits and `-`, with a point between them, as in `0.3.0-beta.1`. |
| No input of the build is in it | An input is a file that the build reads, or the folder of an installed package. The marker says that a build has made the folder. It says nothing about a file that somebody has put there later. |
| The folder of a link and the output do not contain each other | by their real paths |
| `<output>.new` and `<output>.old` are not there | Another build is running, or one has left them, or they have nothing to do with Tsonic. Wait for a running build. Inspect a leftover before moving it away. Only a known unfinished `<output>.new` can be discarded. `<output>.old` can be the last complete output. The command touches neither folder left by another build. |

**The inputs.** One ordered set records the paths used in this emission. Keep the first occurrence of each original path. Record each encountered npm installation path before resolving it. Use its real folder for package identity and record that folder too, even when several different installation paths identify the same package. Distinct spellings stay distinct even when links lead to the same file. When replacing an output, `output/destination` compares each path as it was used and resolves its real path once for the second comparison. So a file in the output is found through a link too, and so is a link in the output that leads to a file elsewhere. A package whose sources are in its root (`"source": "."`) can be built as long as no input is in the output.

| Input | Known from |
| --- | --- |
| sources, also the file for all targets that is not in force | `package/sources`, which reads them |
| explicitly imported native sources, at the original path and the checked real path | `project/collect`, when resolving an active request |
| `tsonic.json` of each package | `package/libraries` |
| the folder of each installed package of which the target has told, also if it is no library of Tsonic | `package/libraries` |
| a file that the output copies | `output/output` |
| a file that the target has read for itself, including the native project, assembly and all checked inputs (B8) | the target, with `output.uses(path)`. If a platform tool reads an import without reporting it, the command cannot check that path. An unreported import in the output can be lost when the command replaces the folder. |

What a native file loads when the program runs is not known to the command.

**A link that only leads through the output** is no input. If an input is found through a link that is in the output, its path as it was used is in the output, and FILE04 says so. But a link elsewhere can lead to a link in the output, and from there to a file outside of it. Both the path as it was used and the real path are outside then, and the build is accepted. The link in the output is lost with the older output, so the next build can fail although the file at the end is still there. Such links belong outside of the output.

**The steps of `build`,** and what is there if one of them fails:

| Step | If it fails |
| --- | --- |
| 1. Make the folder `<output>.new` exclusively. Check the destination, marker, links, inputs and `<output>.old`. | If creation fails, leave any existing folder alone. On a refusal or a later error, remove only the new folder this build made. The output is unchanged. |
| 2. Write all files into it | it is removed, the output is unchanged |
| 3. Move the older output to `<output>.old` | as 2 |
| 4. Look again whether the folder that was moved away can be replaced | it is moved back, as 5 |
| 5. Move the new one to its place | The older one is moved back. If that fails too, it stays complete in `<output>.old`, and the message names this place. |
| 6. Remove `<output>.old`. Links are removed as links. | The new output is complete and in its place, and the message says so. The older one can be there in part. |

Each of these ends with exit code 3, also the last. After a step that failed, the message says `is unchanged` only if that is so. If the computer stops the program between 3 and 5, the older output is complete in `<output>.old`.

## 8. `new`

Before creating a library, require a nonempty `plainName` for the command argument and apply the same name check as `settings/package` in section 4. A reserved or path-like name fails before any write. Report the reason and return 2 for a bad argument. An invalid name read from existing settings still gives SET03 and exit 1.

| Folder | Result |
| --- | --- |
| no `tsonic.json` | write `tsonic.json`, `src/main.ts` or for a library `src/index.ts`, and `tsconfig.json`. If the source already exists, write nothing. |
| a `tsonic.json` with this target | add only a missing `tsconfig.json`. Keep an existing one unchanged and report that it was kept. |
| a `tsonic.json` without this target | FILE01 at `targets`. The author adds the target there first. |

    {
        "main": "src/main.ts",
        "targets": ["js"],
        "autoImport": ["lang:defaults", "common:prelude"],
        "slash": { "module": "common:pattern", "export": "literal" }
    }

    export function main(): void {
    }

A library has `"name": "NAME"` in place of `main`. Both entries of the common
library stand in the settings, so that `Map`, `Set` and `/[0-9]+/` need no
import in a new package. The author removes an entry that is not wanted. The
two entries need `@tsonic/common` as a direct dependency. The setup text of
each target has the npm lines that install the compiler and this library, and
`new` prints that text. The command itself knows no name of a library package.

`new` never changes `package.json`.

The shared command writes all three files. The editor chooses files with
the target suffix before unsuffixed ones, e.g. `"moduleSuffixes": [".js", ""]`.
The suffix is a dot followed by `Target.name()`. Derive library paths from
the installed packages of the project. This setting has no effect on
compiler import resolution. Never replace existing
editor settings. The author sets up the platform project separately.
`new` invokes no platform tool and neither writes nor updates package
manifests, platform settings or tasks.

### Editor declarations

The launcher package supplies `types/index.d.ts`. Select only `tsonic` in
`compilerOptions.types`. Supply the fundamental TypeScript interfaces in
that file and omit the ambient browser and JavaScript libraries. In
particular a Tsonic Map has its own methods. Model numeric widths as
numbers and access modes as the underlying type. The editor cannot
verify moves, loans, widths or target capabilities. The shared compiler
remains the authority for those checks. Fixed extents and overloaded bodies
can give false editor errors. A Tsonic language server and editor extension
are later work. The current packages supply declarations.

Set `useUnknownInCatchVariables` to false so the editor permits access to
the caught error. The Tsonic checker enforces the error type.
Use no emit, modern module syntax and bundler resolution so source imports
may omit the suffix. Preserve the selected target suffix first. Ask `Target.installed` for the
project's direct dependencies. Use each library's name in `tsonic.json` and
its declared targets, following the same rules as module resolution. Map
a prefix such as `node:` to `node:*`. For an ordinary package map the name
to its index and `name/*` to its subpaths. Give the paths relative to the
project through the installation link when present, including hoisted
installations. Try `types` before `src`. Include only a unique compatible
provider for a name. Skip a package without usable library settings.
Keep the default index lookup for other packages. Never add an ambient wildcard module, guess a
runtime operation or change compiler lookup to make TypeScript accept a
program. Keep existing user settings unchanged.

At packaging time `tools/release/src/editor.mjs` reads the library's Tsonic files
under `src` and writes corresponding declarations under `types`. Preserve
the target suffix and relative module paths. Work on an in-memory copy.
Convert overload bodies to signatures before TypeScript selects an
implementation. TypeScript requires one visibility per overload set.
Where public and nonpublic members share a name, emit all and only
the public signatures. Treat constructors as a set and group static
and instance methods separately. Keep private-only constructors private
so the editor cannot invent a public default constructor. Preserve the
exported names, type parameters, optional and rest inputs, visibility
and re-exports. An origin names a
value in Tsonic. Omit that argument from the editor's identity type.
Ordinary declaration emission removes bodies and their private imports.
Do not write JavaScript, run a package or load a target. TypeScript is
a packaging dependency only. Include the generated directory in the
published files. Fail on missing output and malformed declarations.

Check the handbook with the installed TypeScript checker. Count standalone
examples separately from sketches and expected refusals. Record incompatible
syntax and type rules, including operators, overload bodies and fixed array
types. Report diagnostics in library implementations separately.

After listing the files, `tsonic new <target>` prints the same instructions as
`tsonic help <target>`. Help reads no project, runs no platform tool and writes
no files. The shared command tells the author to set up the platform project,
prints `Target.setup()`, shows the `targets` line for `tsonic.json` and prints
`https://tsonic.org/handbook/<folder>/build/`. The target gives the folder
through `Target.handbook()` (`javascript`, `mojo`, `csharp` or `rust`).

For a missing platform setting, `check` and `build` give the exact missing
line and the same address. For missing build products they give the command
and the address.

The shared backend cases compare the printed setup commands of both
`new` and `help` with the first two shell blocks of that handbook page.

## 9. How it is built

The command, the frontend and a backend are one program. Its `main` is in the backend:

    export function main(): void {
        let target = new JavaScript();
        const code = run(target, argv().slice(2));
        if (code !== 0) exit(code);
    }

- The backend's build puts the frontend, `command` and its own sources together and answers `@folder/name`. The libraries `node:` for its platform are ordinary dependencies of the backend.
- Compiler 0.2.0 does not compile `command`. It builds the frontend and the backend, and the result builds the whole program. The script for this step gives the compiler a fixed list of files. It has no settings, no patterns and no search. From the next release on, the released command does this step and the script is removed.
- This first build is a part of the build of the package, and its result is the command that is installed: for JavaScript `dist/start.mjs`. The program behind it is `dist/compiler`, which is also the programming interface of the package. Nothing of the first compiler stays in the package. It finds its own native files by their paths in the package and those of `@tsonic/node-js` by the name of that package (B9). There is no other command line, also not for the tests.
- The whole program then builds itself again, and the last two results must be equal. For this a script of the backend writes the program as one ordinary package: the sources in `src/frontend`, `src/command` and `src/backend`, a path in place of each name `@folder/name`, and explicit relative imports for its native sources. Use ordinary declarations of the platform for those files. The first result builds this package with `build`, and so does the program that it writes. The two folders have the same bytes in the same files.

## 10. Tests

| Test | Where |
| --- | --- |
| `command` imports only what section 3 allows, compares nothing with the name of a target or library, and has every file in the table | `test/architecture` of `tsonic` |
| `command/contract`: folders with a package, the words of the command, the expected output, exit code and files. The target is invented and written in Tsonic, and so are its libraries. One case for each row of the tables in this part. | run by each backend, because Tsonic code needs one to run |
| The invented target refuses the whole question with and without imports. Only its finding appears. The refusal identifies a library in both cases. With no imports, also check the other answer for `main` and for a platform entry alone. | `command/contract` |
| With no words or a wrong option, give the usage on the error stream and exit with 2. With `--help`, give the same usage on the output stream and exit with 0. | `cli/command/test/contract.mjs` |
| Compare short escapes and Unicode escapes of a setting. Refuse duplicate decoded keys. Report the first mistake in a number, word, escape, field or list at its own place. | `command/contract/settings.txt` |
| End the file inside either form of escape. Exercise the depth limit with both lists and objects. | `cli/command/test/contract.mjs` |
| `check` and `build` give the same findings | for every buildable case |
| a failure at every call that changes files, alone and with all later ones, and an end of the program there: the older or the new output is complete, and no source has changed | each backend, in a temporary folder |
| During a build, let two names lead to one file, a link lead elsewhere, another writer take the place of the older output, or the marker change. Check what the build leaves there and what a retry does. | `cli/command/test/contract.mjs`, with `faults.mjs` |
| the package of the command and a program with a library, both packed, installed without network in an empty folder, and started there | the backend |
| packages of the platform, native files, `new` followed by the tools of the platform, and the program that builds itself | the backend, as cases in the form of `command/contract` and with its own target |

The runner in `test/cases/command` uses the [shared adapter](../../../compilers/shared/test/cases/runner.mjs). The fixtures of `command/contract` have one invented target. Every backend builds that command and exercises the same steps. A second group runs `new`, `help`, `check` and `build` with the actual command on packages for the backend. The backend test prepares its platform files before the first command and supplies the invocation and how to run the application.

- Read each case once. Materialize its sources and links in a separate temporary folder. Compare the exit code, ordered output and diagnostics and every required or forbidden path at the indicated step. A comparison of folders includes contents and links.
- Compare the folder before and after `check` outside `node_modules/.cache/tsonic` and the work folder of the target. Check the store separately. Repeat with unchanged inputs to prove reuse. Test invalidation, native rejection and failure to start the tool. On an error compare the findings of `check` and `build`. Exercise competing builds, the limits on settings and sources, and a failure and interruption at each write. The harness can affect only the temporary folder. After a failure verify the sources, completeness of the output and the next build.
- Only the backend knows a platform's launcher, process controls, packages, native files and installation. Its tests of these details use the same case reader where the observations have the same form.

## 11. Choices

| Choice | Instead of |
| --- | --- |
| Target settings belong to the project. For example, `"js": { "worker": true }` requests a worker. The `js` settings also specify the exports for JavaScript callers. | target-specific command options that would give the same build two sources of settings |
| `check` makes the output and drops it | a `check` that finds less than `build` |
| `build` for a library of Tsonic is refused | a `build` that writes nothing |
| the file `.tsonic` marks an output and names its target | a manifest that only one target has |
| the whole folder of the output is replaced on every target | tools that keep something there |
| fixed names for the new and the older folder while writing, which also keep two builds apart | a lock beside folders with random names |

## 12. Installation with npm

The launcher dispatches to the backend commands of [the launcher](#command-selection). They keep their own target-specific project readers. Package preparation and local installation tests perform no publication.

### Packages

Run `npm install --save-dev tsonic` in the project. Its `package.json` declares `bin.tsonic` for a small Node script. Only `tsonic` is public. Backend packages provide
no additional command on PATH. The script starts each selected native compiler. Install one development dependency for each target the project builds. Installing the launcher alone never brings in a backend.

| Key in `targets` | Backend package |
| --- | --- |
| `js` | `@tsonic/javascript` |
| `mojo` | `@tsonic/mojo` |
| `csharp` | `@tsonic/csharp` |
| `rust` | `@tsonic/rust` |

Each backend has a small manifest and an entry that starts the compiler. Its `optionalDependencies` give an exact matching version for each binary package, for example `@tsonic/mojo-linux-x64`. Generate those fields for all four packages from the platform table below. The binary package has the backend name plus the suffix, `version`, `os`, `cpu`, `libc` where applicable, and `files` containing the executable, its permitted runtime files and notices. Export the executable as `./compiler`. The backend and binary have the same version. The package staging functions write those manifests in fresh release directories only. The development checkouts keep their bootstrap entry points. Preserve execute permission when packing.

| Package suffix | `os` | `cpu` | `libc` |
| --- | --- | --- | --- |
| `linux-x64` | `["linux"]` | `["x64"]` | `["glibc"]` |
| `darwin-arm64` | `["darwin"]` | `["arm64"]` | absent |

This table is the sole list of supported hosts. Use the same rows to pack, to select the executable and to report supported hosts. The selector keeps Linux ARM64 with glibc inactive until validated for both packing and selection. npm applies the [package filters](https://docs.npmjs.com/cli/configuring-npm/package-json/) at installation. No install script fetches a compiler. The host identifies the machine running the compiler, independently of the type of output it writes.

### Release archives

The frontend and all four backend development manifests set `"private": true`.
Their bootstrap commands and compiler APIs are for local builds and tests.
Only the separate launcher and the staged backend and binary manifests
define the compiler packages for publication.

`tools/release/src/archives.mjs` accepts a snapshot of the repositories and the four native installations.
Pass the JavaScript and Mojo installations, their runtime library and notice directories,
then the C# and Rust installations. Use a fresh folder under `.temp` for each run.

A full run prepares 24 archives per host at one version. The launcher, four backend
wrappers, four public provider packages, six private runtime packages and five
other shared libraries are identical on both hosts. Each host adds four native
command packages, giving 28 distinct packages across both hosts.
Use `@tsonic/node-js` and `@tsonic/globals-js` for JavaScript. C#, Rust and Mojo
use `@tsonic/node-native` and `@tsonic/globals-native` from the libraries repository.
Use `libs/<package>` for each library, where the folder name omits the npm scope. The common source is in `libs/common`. Include each package once even for several selected targets. Use the same names for
the editor paths of a new project. Include bindings for both hosts.
Pack JSON, SIMD, GPU, memory and pointers separately. GPU imports SIMD. A package can
supply different targets, as in [the storage contract](../../../libs/packages/memory/design/LLD.md).

Ship the source and settings of `@tsonic/common`. Keep its contract tables
in the repository. Common pins `@tsonic/platform-js`, `@tsonic/platform-csharp`,
`@tsonic/platform-rust` and `@tsonic/platform-mojo`. Each supplies `platform:`
for exactly one target. A platform package can depend on a finished library
for that target. Both `platform-csharp` and `platform-mojo` pin the same
`@tsonic/service`. The Rust and JavaScript suppliers have no such dependency.
Neither the suppliers nor the service may import common. Each backend wrapper
and the public providers depend directly on common. In common, import the required
system operations from `platform:`. Generated compiler calls
use [typed provisions](../../../docs/handbook/modules/platform-bindings.md#bind-a-runtime-operation).

Stage `libs/service` as one package with import name `service:` for C# and
Mojo. Its selected Rust exports are build inputs. Ship the generated sources
under `src`, the package settings and the system libraries under
`lib/linux` and `lib/macos`. Require both systems and check each shipped
path against the package inventory. Keep the selection and generator out of
the installed package. Include the Node declarations under `node-js/node-types`
and the compression notice `common/RFC7932-NOTICE.txt`. Enumerate the
contents of shipped directories when checking the npm archive. Use the
libraries repository's license when a package uses that license without
a local copy.

Pin each edge to the exact release. Install private packages transitively.
The application neither names nor imports them. Even for one target, install
all four platform packages through common and select just one for that target.
Share one real path per package. Refuse mismatched versions
or split instances before emission. In the installation trial check common
through every wrapper and provider, each platform through common and
the single service instance through both dependent suppliers.

The [build toolchain](../../../docs/guide/rebuild.md) determines the native
dependencies of a compiler. Both the JavaScript and Mojo commands are built
by Mojo and use its runtime. The C# command uses .NET NativeAOT and the Rust
command uses Cargo. Neither links the Mojo runtime.

Follow the [installed dependencies](../../../docs/handbook/modules/packages.md) when ordering
the release. Prepare both native packages before their wrapper. The Rust
libraries use the runtime crate in that wrapper. Release the service before its two consumers, all four platform bindings
before common, common before the backend wrappers and providers, and SIMD
before GPU.
Use the selected target's links and assets. No compiler package, test installation
or new project depends on external Node type declarations.
Release the launcher last so every documented target can be installed.

Use `launcher/README.md` for `tsonic` and the files in `launcher/readmes` for
each backend and its native commands. Each library supplies its own `README.md`.
For a partial trial, use `-` for each missing installation. Include the launcher,
the wrapper, native command, Node and globals libraries of each selected target,
all six private runtime packages and all five other shared libraries. For each selected target, run `tests/release/starter.mjs`
in a fresh project using `npm install` from the local archives. A partial
trial lacks the other host's optional binary and proves nothing about the
shared lock file.

Before publication, prepare all four installations on both hosts. Combine
only complete host inventories whose common archives are byte-identical.
Run `starter.mjs` with all 28 archives.
Generate one lock file from this set and use it with `npm ci` on both hosts.
For both partial and complete trials, disable network access and package
scripts, compare every installed Tsonic file with its archive, and verify
the selected native commands, launcher version, initial files, editor suffix
and setup instructions.

The C# command carries `share/tsonic-csharp` with its version and runtime,
including the generated pattern reader and the prepared SDK inspector
`inspection/Fields.dll` alongside `inspection/Fields.cs`. The Rust wrapper carries the runtime crate
with its versioned `Cargo.toml` and exact Rust sources. Each command
package includes the frontend licence, its own `LICENSE` and the corresponding
`NOTICE-dotnet.txt` or `NOTICE-rust.txt`. Verify the installed version.

Before staging a library, run `npm run prepack` if its package declares that
script. Use the library's declared archive inputs and verify the [shared
source](../../../libs/common/design/HLD.md) revision and hashes. Reject
unapproved native sources and dependencies, missing files and extra artifacts.

Pack only the native commands. The installation tree of each command
contains its executable and target files. No Node-hosted compiler,
checkout bootstrap or compiler API enters this distribution. The
JavaScript backend still needs the reader and runtime for generated
programs. Keep the build tool's runtime file list, licence, version and
notice rules in `tools/release/src/release.mjs`. A change of build tool can then
supply a different installation tree and remove those tool-specific files
without changing the launcher, the target layouts or the npm archive checks.

Keep the JavaScript reader's TypeScript package as an
npm bundled dependency of its binary so npm includes it and its notices.
The JavaScript and Mojo compilers carry a copy of Modular's terms and third-party notices,
the frontend licence and their own licences. Use `SEE LICENSE IN LICENSE`
for the two binary packages. The licence distinguishes Tsonic’s MIT code,
the four files in `lib` and linked Mojo runtime code under the terms in
`NOTICE-Modular-terms.txt`, and the third-party notices. Each binary README
names Modular Inc. and disclaims product affiliation and endorsement.
The launcher, backend wrappers and Tsonic libraries stay MIT.

For JavaScript and Mojo use the four shared libraries and both notices from the same installed
`mojo-compiler` release used for the build. Match the Pixi subdirectory
to the host (`linux-64` or `osx-arm64`). On Linux the four files have
the suffix `.so`. Set the executable's search path to `$ORIGIN/../lib`
and inspect the resolved paths with `ldd`.

For Darwin, compile these two commands with `MACOSX_DEPLOYMENT_TARGET=11.0`
and `--target-triple arm64-apple-macosx11.0`. Use the Apple M1 instruction
set. This floor comes from Mojo 1.3.0 and its four runtime libraries.
The launcher needs Node 26.13.1, whose own macOS minimum is 13.5.
User builds receive no deployment flags from Tsonic. On Darwin
`libAsyncRTRuntimeGlobals.so` retains its suffix. Use `.dylib` for
`libKGENCompilerRTShared`, `libMSupportGlobals` and `libLLVMSupport`.
Replace the executable's build-time search directory with
`@executable_path/../lib`. Restore the executable's ad hoc signature
after that change. Check the architecture, minimum system version,
signature, search path and actual library locations reported by `dyld`.
Verify the arm64 architecture and signature of every native command.
Record each command's minimum macOS from `LC_BUILD_VERSION`, including
the actual .NET 11 and Rust 1.98 deployment targets.

Never change the library objects. Compare
their SHA-256 hashes and the notices with that package at packing time
and after the clean installation. Reject unexpected files, including
Modular sources, packaged Mojo modules or platform tools. Only Tsonic’s
own runtime sources go into Mojo output. The JavaScript and Mojo Linux x64 binaries of
0.3.0 require glibc 2.38 or later. Check their versioned symbols again
when changing the build platform.

Compare each archive with its offline npm dry run, including file sizes,
modes and unpacked size. Reject machine paths, development files and
missing runtime dependencies. Check the bytes of every file, including
native executables and libraries, for paths from either build host.
Reject paths rooted in a user's home (`/home/NAME/` or `/Users/NAME/`),
temporary folders (`/tmp/` or `/var/folders/`, including their macOS
`/private` forms), the snapshot or a worktree. A component of a web URL
such as `https://example.org/en/home/tables/` is not a local path.
Check installation from these local archives
with scripts disabled in clean projects as part of the release trial.
No step publishes or signs in.

### Proposed compiler selection

Under this proposal a project could choose an installed compiler using an ordinary direct dependency and `{"targets":{"rust":{"compiler":"@example/rust"}}}`. Resolve the exact wrapper from that dependency. Check that its metadata declares the selected target and a compatible executable for the chosen host. Follow its declared runtime dependencies, verifying exact pins, shared instances and the absence of a dependency cycle. Obtain provider modules, exports and editor paths from the selected installation's metadata. No spelling confers a role. Reject ambiguous, missing or incompatible selections before starting a process. A project can replace the initial defaults. The wrapper and launcher must agree about the installation. This proposal does not change current settings acceptance.

### Installed runtime identity

Use the wrapper's `package.json` fields `tsonic.target`, `tsonic.runtime.package`
and `tsonic.runtime.platform` for both launcher and direct backend entry.
The first must match the selected target. Resolve the runtime from the wrapper
and the supplier from the runtime. Require npm package names, direct edges
pinned to the exact version of their owner, matching installed manifests and
one physical runtime across selected targets. Verify the supplier's library
settings name the selected target alone. Reject a dependency back to the
runtime. Check before invoking any binary. The staging code chooses the package
names for this distribution. The launcher derives no library identity from
a target key or an import prefix.

### Command selection

1. For `help <target>` pass `help` to the named backend without reading settings. Otherwise read `tsonic.json` in the working folder with the same rules as section 4. Preserve the order of `targets`, whether an array or the keys of an object. Resolve only the package names in the target table. An unknown key is a settings error with its position.
2. For `new` without settings, select the only installed backend or require `new <target>` when more than one is installed. With settings, use the sole configured target or require an explicitly selected member if there are several. Bare `--help` and `--version` belong to the launcher.
3. For `check [target]` and `build [target]` accept one optional target before the options. If the word is absent run every configured target. Otherwise report `SET03` at the offending command word with the configured names if the target is absent from settings. Remove the selected word and start only its backend. No other backend needs to be installed. Reject a second target word.
4. Resolve every selected entry before starting the first command. Resolve each relative to the project, then resolve its binary relative to that backend package, allowing npm to hoist dependencies. Never search the shell path or install a missing package. Reject a binary version that differs from the exact requirement.
5. Invoke the installed commands in order. Forward SIGINT, SIGTERM and SIGHUP to the active child. If it ends by signal, stop and terminate by that signal. Use an argument list, preserve the working folder, environment and standard streams, and stop at the first failure with its exit code. Replacement of output is per target as in section 7. A successful earlier target stays built if a later one reports a source error.
6. Installation of the target toolchain and libraries is separate. For example, the Mojo backend writes Mojo source. Building that source still requires Modular's compiler.

The launcher reads settings only to select targets. The backends validate the other project fields and each target's settings. Section 2 applies to the launcher too. A failed installation or operating system call gives exit code 3. A bad command or missing settings gives 2 and a settings finding gives 1.

### Messages and checks

| Condition | Message or action |
| --- | --- |
| Missing backend | `Target mojo requires @tsonic/mojo. Run npm install --save-dev @tsonic/mojo.` |
| Unsupported host | Name the observed system and CPU, and libc on Linux. Print the supported rows. |
| Supported host, absent binary | `Missing @tsonic/mojo-linux-x64. Run npm install --include=optional in this project.` Mention [`--omit=optional`](https://docs.npmjs.com/cli/v11/using-npm/config/) as a possible cause. |
| Version mismatch | Name the binary, installed and required versions, and ask for a fresh installation from the lock file. |
| Failed to start | Name the executable and the operating system's error. Retain the old output. |

Exercise the packed launcher with no backend, one backend and two. Check both settings forms, missing or duplicate targets, the order and arguments for each command, stopping on failure, and that a missing second backend leaves both outputs untouched. On each host install from the same lock file with scripts disabled. Verify the chosen files, a build and the first program. Repeat omitting optional dependencies and with a wrong binary version. Check an unsupported CPU and libc using the selector's inputs. A compiler on either system must start without an unrelated Mojo development environment on the host.

### Version compatibility

The launcher and all four backend packages use the same version for the 0.3.0 release.
The launcher checks each backend's exact binary dependency. Combinations
of separate launcher and backend releases remain untested.
