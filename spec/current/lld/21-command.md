# 21. The command line

[Design index](README.md) · [Modules and targets](13-modules.md) · [Descriptions](14-descriptions.md) · [Interface](11-interface.md) · [Our libraries](16-our-libraries.md)

State: proposed on 2026-12-23, with Codex for review. Nothing is built. Section 11 lists what this part decides anew.

The command line of every backend: `tsonic-js`, `tsonic-cil`, `tsonic-mojo`, `tsonic-rust`. It is one Tsonic program part in the folder `command` of the repository `tsonic`. A backend adds a `Target` and a `main` of a few lines. The rules for packages, files and names are in part 13, and this part says how the command follows them.

## 1. Commands

    tsonic-<target> new   [--library NAME]
    tsonic-<target> check [--diagnostics COUNT]
    tsonic-<target> build [--diagnostics COUNT]
    tsonic-<target> --help | --version

The folder in which the command runs is the package. No other folder can be named, and no argument names a source.

| Command | Does | Writes |
| --- | --- | --- |
| `new` | makes a project, or adds the files of this target to one (section 8) | files that do not exist yet |
| `check` | everything that `build` does, without writing | nothing |
| `build` | checks the program and writes the output | the folder `output` |

- `check` and `build` find the same, because `check` also makes the output and does not write it.
- There is no `run`. The last lines of `build` say what to start next. They come from the target.
- `--diagnostics` is the greatest number of findings, 200 without it.
- **Everything that changes the result is in `tsonic.json`.** A target has settings there and no options of its own. **Reason:** the same package gives the same output for everybody, and all commands have the same arguments.

| The package has | Roots | `check` | `build` |
| --- | --- | --- | --- |
| `main` | the module `main` | yes | yes |
| no `main`, and functions for callers in the language of the platform, in the settings of the target | the modules of these functions | yes | yes |
| neither: a library for Tsonic | every module that exists for the target | yes | refused. Such a library is installed with its sources. |

## 2. Results

| Exit code | Meaning |
| ---: | --- |
| 0 | done |
| 1 | something in the package has to be corrected. Every finding has been printed. |
| 2 | the command was used in a wrong way: an unknown argument, no `tsonic.json`, `build` for a library |
| 3 | the computer refused something, for example a file cannot be read, or the compiler has a defect |

Findings and errors go to the error output. `Wrote out/js`, `Checked N modules` and what to start next go to the output. Nothing is printed twice, and there is no color.

    src/main.ts:3:5 BIND04 "x" No value with this name is visible here.
      related src/text.ts:1:1
    tsonic.json:4:17 SET03 output must be a folder inside of the package.
    src/words.js.ts FILE02 The library is made for several targets and has a file for one of them.

A line begins with the path from the folder of the command, then the line and the column if there is a place. Both count from 1, and a column is a unit of UTF-16 as in the frontend. Then come the code, the details of the finding and one sentence. The order is that of the frontend, or that of the places in a file of settings.

**Codes.** Those of the frontend have their sentences in `output/messages`. Those of a target come from the target with a sentence. The command has these:

| Code | Meaning |
| --- | --- |
| SET01 | the text of `tsonic.json` or of a rules file has not the form of section 4 |
| SET02 | a field that is not known, or one that is there twice |
| SET03 | a field that is missing or has a wrong value |
| FILE01 | the package is not made for this target |
| FILE02 | a library for several targets has a file, a rules file or a native file for one of them (P6) |
| FILE03 | all sources together have more than 64 MiB |
| FILE04 | the folder for the output exists and is not the output of a build |

A wrong `tsonic.json` of an installed library has the same codes, with the path of that file.

## 3. Files

    command/
        run.ts                  the commands, the order of the steps, the exit code
        arguments.ts            the arguments
        target.ts               the interface of a target
        settings/
            value.ts            the values of a file of settings
            read.ts             text to values
            fields.ts           the fields of an object, and which of them nobody has asked for
            paths.ts            paths inside of a package
            package.ts          tsonic.json
        package/
            sources.ts          reading files
            files.ts            the file of a module
            libraries.ts        finding a name
        project/
            collect.ts          the rounds
            question.ts         the names for the target
            answer.ts           an answer of the target
            rules.ts            <name>.rules.json
            plan.ts             what is built, and where
        output/
            place.ts            line and column of an offset
            finding.ts          a finding of the command
            messages.ts         a sentence for each code
            report.ts           lines for findings
            output.ts           the files that a target makes
            write.ts            the folder of the output
            create.ts           `new`
        contract/               programs with their expected files and output (section 10)

| File in `command` | Owns | Excludes |
| --- | --- | --- |
| `run` | the commands, the order of the steps, the exit code | how a step works |
| `arguments` | the form of the arguments and the text of `--help` | what they do |
| `target` | the interface `Target` | every single target |
| `settings/value` | texts, truth values, numbers, lists and objects with their places | reading, writing |
| `settings/read` | the form of the text, escapes, SET01 | which fields there are |
| `settings/fields` | asking for a field with its type, SET02, SET03 | the meaning of a field |
| `settings/paths` | paths with `/`, what stays inside of a folder | files on the disk |
| `settings/package` | the fields of `tsonic.json`, their defaults, their rules, P1 to P5 | reading files, fields of a target |
| `package/sources` | reading files, the limit for all sources, FILE03 | the order of the rounds |
| `package/files` | which file a module has, which module a file is, all modules of a package, FILE02 | library names |
| `package/libraries` | the Tsonic libraries of a package, and what a name means there | how a platform installs them |
| `project/collect` | the rounds of questions and answers, each module once | where an answer comes from |
| `project/question` | the names that no Tsonic library covers | the answer |
| `project/answer` | the calls of the frontend for an answer of the target, the alternatives of an omission | reading a library |
| `project/rules` | the fields of a rules file, and the calls of the frontend for them | whether a rule fits its declaration |
| `project/plan` | the folders, the functions for other callers, the place of a native file | whether that file is there |
| `output/place` | the line and the column of an offset in a text | sources of the frontend, which knows them itself |
| `output/finding` | code, path, place and sentence of a finding | the findings of the frontend |
| `output/messages` | the sentence for each code of the frontend | codes of the command and of targets |
| `output/report` | the lines for a result of the frontend and for findings | what a code means |
| `output/output` | the files of a target, their paths, what a target refuses | writing |
| `output/write` | writing the output completely or not at all | what is in it |
| `output/create` | the files of `new` | the files of the platform, which the target gives |

**Imports.** `command` imports its own files with `./` and `../`, the frontend with `@folder/name` as the backends do, and `node:fs`, `node:path` and `node:process`. From the frontend these are `@index`, the rows in `@public/…`, the types `@program/program` and `@project/project`, and `@platform/list`, `@platform/input` and `@platform/vocabulary` for its lists, bytes and names. Nothing in `src` imports `command`. `settings` imports only `output/finding` from outside of its folder.

## 4. The reader for settings

`tsonic.json` and `<name>.rules.json` have the form of JSON. The language and our libraries have no JSON ([part 16](16-our-libraries.md)). So `settings/read` reads this form for the command alone, and nobody can import it. It has no writer.

| In the text | Value |
| --- | --- |
| `"…"` with the escapes of JSON | a text |
| `true`, `false` | a truth value |
| `[…]`, `{…}` | a list, an object whose fields keep their order |
| a number | its digits as a text. Only `project/rules` makes a number of it: the position of an input, and the values that an input can have. In `tsonic.json` no field takes one. |
| `null` | SET01. No field takes it. |

- Every value has its start and its end as offsets in UTF-16 units. A field has the place of its name too.
- The first mistake in the form ends the reading of this file, because nothing after it is certain. Of the fields all mistakes are found.
- Not accepted: comments, a comma at the end, a double name, half of a pair of surrogates, bytes that are no UTF-8, more than 64 levels, more than 1 MiB. These are SET01, and a double name is SET02 with the first one as related place.

**Fields.** Every reader of an object asks for its fields through `Fields`:

    let fields = new Fields(move(object), "");
    const main = fields.text("main");            // null if it is not there, SET03 if it is no text
    fields.finish();                             // SET02 for each field that nobody has asked for

So there is no second list of the known fields, and a target reads its settings in the same way as the command.

**`tsonic.json`** has the fields of part 13, section 3. The command checks:

| Field | Rule |
| --- | --- |
| `targets` | required; names of small letters, digits and `-`, each once, at least one; as an object, a name has an object |
| `name` | does not begin like a path; not `tsonic`, `tsonic/…`, `tsonic:…`; required for an installed library |
| `main` | a path inside of the package that ends in `.ts` and lies in `source`. The path of the file for all targets is written, also if there is only one for the target. |
| `source`, `output` | a folder inside of the package. `output` does not contain the sources or the package itself. |
| `files`, `native`, `output` | only the placeholders that the field allows, each once |
| `ambient` | a list of names of modules, each once |

`output` of the target comes before the general `output`. Fields of another target are not looked at (B7).

A finding of the frontend at a place in the settings has the path `tsonic.json` and no line. `output/place` computes it from the text that the command has read.

## 5. What a target gives

    export interface Target {
        name(): string;                                                 // "js"
        program(): string;                                              // "tsonic-js 0.3.0"
        ending(): string;                                               // of native files: ".mjs"
        input(content: owned<uint8[]>): InputBytes;                     // bytes for the frontend
        configure(this: mut<this>, own: mut<Fields>, plan: mut<Plan>): void;
        installed(folder: string, application: boolean): Installed[];
        describe(this: mut<this>, question: Question, answer: mut<Answer>): void;
        emit(this: mut<this>, program: Program, plan: Plan, output: mut<Output>): void;
        created(folder: string, library: boolean): NewFile[];
    }

    export function run<T extends Target>(target: mut<T>, words: Slice<string>): int32;      // the exit code

| Function | Called | Gives |
| --- | --- | --- |
| `configure` | once, after `tsonic.json` is read | It reads the settings of the target. With `plan.entry(module, name)` it names a function for callers in the language of the platform. |
| `installed` | once for each package that asks for a name | the direct dependencies as rows `Installed`: the text that identifies the installed instance, and its folder. The target reads the file of the platform for this, for example `package.json`. It does not say which of them are Tsonic libraries: the command finds a `tsonic.json` or none. |
| `describe` | at most once, after the last round | the rest of the names, section 6 |
| `emit` | once, if the check accepts | files, findings, and the lines that say what to start next |
| `created` | in `new` | the files of the platform |

`Plan` has the folder of the package, the folder of the output, the entries, and where the native file of a module is: `plan.native(instance, module)`. The pattern `native` belongs to the command and the ending to the target. Whether the file is there and has the function is a question for `emit`, because only the target can read it.

`Output` takes the result: `text(path, content)`, `bytes(path, content)`, `copy(path, from)` for a file that belongs to the backend, `next(line)`, and for what cannot be built `refuse(code, sentence)` and `refuseAt(instance, module, start, code, sentence)`. A path is relative, with `/`, stays inside of the folder and comes once. Anything else is a defect of the target and ends with exit code 3. If the target refuses something, nothing is written.

A target does not write, print or end the program. It starts a tool of the platform only in `describe` and `installed` (B1).

## 6. Collecting

The package of the command is the instance `project`. One round answers every open row of `wantedModules` in order:

| Row | Found | Calls |
| --- | --- | --- |
| a path | only the file for all targets | `addModule`, `nameModule` |
| | only the file of the target | the same, and `restrictModule` |
| | both | the file of the target as above without `restrictModule`, then `addForm` with the key `/` and the path of the module, and `nameModule` with the same logical path |
| | none | `answerMissing` |
| a name that a Tsonic library covers | its module | the module as above if it is new, then `mapModule` |
| | the library has no such module or is not made for the target | `answerUnknown` with this reason |
| | several libraries have it | `mapModule` for each, so the frontend reports LINK02 |
| another name | | none in this round |

- **Ambient modules.** With the first module of a package comes `useAmbient` for each entry of `ambient` in its settings, with the place of the entry.
- **A module with a rules file** gets `nameItems` and what the file states, directly after its module. For a module that has only the file of the target, the rules are those of that file: `render.js.rules.json`.
- A round without an answer ends the rounds, and so do `complete` and `stopped`. Then `describe` gets all open rows at once, with the folder of the package that asks for each, and the list of `spelledMembers`.
- The compiler asks again about nothing that is described, so this happens once.
- `checkSource` follows in every case. It is the only place that reports findings in sources.

**The answer.** `Answer` has a function for each row of part 14, section 2: `module`, `item`, `type`, `member`, `refer`, `pass`, `omit`, one for each kind of fact, and for each row of the question `found(row, instance, module)` or `missing(row, reason)`. It passes them on to the frontend at once and keeps no copy of the description. The target never sees the project. A row that gets no answer, or two, is a defect of the target.

An input of an omission can be of several types. `Answer` makes one omission for each combination, up to 16. With more, the kinds of all types of an input stand for them, which can refuse a call but never lets a wrong one pass.

**A path that names the file of a target**, such as `./words.js.ts`, is `answerMissing`. The report adds what to write: `Write ./words.ts, which means the file for the target that is built.`

## 7. Writing the output

1. The new output is written to a folder beside the old one, `<output>.tmp-…`.
2. If all files are written, the old folder is moved away, the new one gets its place, and the old one is removed. If the second step fails, the old one is moved back.
3. After an error the new folder is removed, and the old output is unchanged.

The command puts a file `.tsonic` with the text of `program()` into the output. A folder that exists without this file, and that is not empty, is not touched (FILE04). The whole folder is replaced, so the tools of the platform put what they want to keep elsewhere.

## 8. `new`

| Folder | Result |
| --- | --- |
| no `tsonic.json` | writes `tsonic.json`, `src/main.ts` or for a library `src/index.ts`, and the files of the target. If one of them exists, nothing is written, and the command names it. |
| a `tsonic.json` with this target | writes the files of the target that do not exist, and names those that it leaves alone |
| a `tsonic.json` without this target | FILE01 at `targets`. The author adds the target there first. |

    { "main": "src/main.ts", "targets": ["js"] }

    export function main(): void {
    }

The files of the target are the project file of the platform and the settings for an editor (part 13, section 4). They belong to the project from then on, and no command changes them.

## 9. How it is built

The command, the frontend and a backend are one program. Its `main` is in the backend:

    export function main(): void {
        let target = new JavaScript();
        const code = run(target, argv().slice(2));
        if (code !== 0) exit(code);
    }

- The backend's build puts the frontend, `command` and its own sources together and answers `@folder/name` (part 13, section 9). The libraries `node:` for its platform are ordinary dependencies of the backend.
- Compiler 0.2.0 does not compile `command`. It builds the frontend and the backend, and the result builds the whole program (part 13, section 12). The script for this step gives the compiler a fixed list of files. It has no settings, no patterns and no search. From the next release on, the released command does this step and the script is removed.
- The whole program then builds itself again, and the last two results must be equal.

## 10. Tests

| Test | Where |
| --- | --- |
| `command` imports only what section 3 allows, compares nothing with the name of a target or library, and has every file in the table | `test/architecture` of `tsonic` |
| `command/contract`: folders with a package, the words of the command, the expected output, exit code and files. The target is invented and written in Tsonic, and so are its libraries. One case for each row of the tables in this part. | run by each backend, because Tsonic code needs one to run |
| one with a library `node:` that only records: what is read, in which order, and that nothing else is asked for | the same |
| `check` and `build` give the same findings | for every case |
| packages of the platform, native files, `new` followed by the tools of the platform | the backend |

## 11. Decided here, and open

| Decision | Instead of |
| --- | --- |
| A target has settings and no options. `--worker` of `tsonic-js` becomes `"js": { "worker": true }`, and exports for callers in JavaScript a field of `js` too. | the form `tsonic-js --out DIR --app FILE`, `--library FILE --export NAME`, which is removed. There is one way to build. |
| `check` makes the output and drops it | a `check` that finds less than `build` |
| `build` for a library of Tsonic is refused | a `build` that writes nothing |
| the file `.tsonic` marks an output | a manifest that only one target has |
| numbers are read, because the rules file has them (part 14, section 4) | a rules file with another form |

Open, for the review: whether `out/<target>` can be replaced as a whole on .NET, or whether the folders of `dotnet` have to survive a build.
