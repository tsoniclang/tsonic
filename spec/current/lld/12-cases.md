# 12. Cases of the language

[Design index](README.md) · [Interface of the compiler](11-interface.md) · [High-level design](../HLD.md)

A case is a program and what the language says about it: accepted, refused with these diagnostics, stopped by this limit, or not a valid project. A case is data. It does not use any object of a compiler, so the same case runs with the released compiler 0.2.0 and with the compiler of this repository.

The cases come from the tests of the frontend before the redesign. Those tests called functions that no longer exist.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `test/cases/corpus/<group>/<name>.json` | the cases about one subject | results that a compiler produced and nobody checked |
| `test/cases/read.mjs` | reading a file of cases, defaults, checking that a case is well formed | running |
| `test/cases/text.mjs` | text of a source from lines and repeated parts | |
| `test/cases/compare.mjs` | differences between an expectation and an outcome, as texts | |
| `test/cases/limits.mjs` | the check that every lower limit refuses | |
| `test/cases/judge.mjs` | one case with one compiler: agrees, differs, not written yet | |
| `test/cases/released.mjs` | the functions of 0.2.0: project, outcome, calls of the emitted module | |
| `test/cases/current.mjs` | the functions of `index.ts` of this repository: project, outcome | |
| `test/cases/intended.mjs` | cases for which 0.2.0 gives another outcome on purpose, with the entry of section 11 of the high-level design | differences that nobody decided |
| `test/cases/agreed.txt` | the names of all cases with which the current compiler agrees, one in each line, sorted | |
| `test/cases/run.mjs` | the command | |
| `test/cases/cases.test.mjs` | the test: every file is well formed, and every name in `agreed.txt` still agrees | |

`released.mjs` and `current.mjs` export the same two functions, `check(project)` and `call(project, calls)`. They are the only files that know a compiler. `released.mjs` and `intended.mjs` are removed when no comparison with 0.2.0 is needed any more.

### Groups

| Folder in `test/cases/corpus` | Subject |
| --- | --- |
| `syntax` | grammar, recovery after an error, positions |
| `modules` | projects, input errors, imports and exports, aliases, names, block scopes |
| `functions` | parameters, calls, overloads, inference, branches, loops, results |
| `numbers` | literals, domains, arithmetic, conversions, shifts, rounding |
| `classes` | fields, constructors, methods, hooks, operators |
| `unions` | narrowing, coalescing, type tests, `never` |
| `arrays` | indices, bounds, storage, grants for elements |
| `generics` | aliases, instances, bounds, kinds, static arguments, patterns, capabilities |
| `interfaces` | conformance, interface values, bounds |
| `closures` | arrows, callbacks, captures, retention |
| `constants` | module constants, `comptime`, evaluation |
| `loans` | mutable access, conflicts, origins, returned locations |
| `ownership` | moves, holes, restoration, owned inputs, finishing |
| `concurrency` | locks, shared values, tasks, sequences, external modules |
| `limits` | resource limits |

## 2. Format of a file

A file is a list of rules. A rule is a sentence of the language and the cases that show it.

```json
{
  "rules": [
    {
      "rule": "a writable grant does not widen storage",
      "cases": [
        {
          "name": "narrow-field-into-nullable-parameter",
          "source": "function clear(x:mut<int32|null>):void{x=null;}...",
          "refused": [
            { "code": "ACCESS02", "at": "x", "start": 98, "end": 99, "related": [{ "at": "x", "start": 84, "end": 85 }] }
          ]
        }
      ]
    }
  ]
}
```

The name of a case is unique in its file. Its full name is `group/file:name`.

### Input

| Field | Meaning | If absent |
| --- | --- | --- |
| `source` | the text of the only module: `app`, `entry`, with the paths `entry.ts` and `src/entry.ts` | `modules` is present |
| `modules` | a list of `{ instance, module, logical, path, text or bytes, contract }`. `bytes` is base64, for texts that are not UTF-8. | `source` is present |
| `roots` | a list of `[instance, module]` | `[["app", "entry"]]` |
| `library` | `true` for a library | an application |
| `maps` | a list of `[instance, specifier, [instance, module]]` | none |
| `prelude` | `false` without the prelude | with it |
| `limits` | the limits that matter, by dimension | each limit has its largest value, the depth is 512 |

A text is a string, a list of lines, or `{ "parts": [...] }`. A part is a string or `{ "repeat": text, "times": n }`; `{i}` in the repeated text is the position of the repetition, and `{i+1}` or `{i-1}` a neighbour. Large programs are written with parts.

A contract is `{ instance, module, revision, text, operations }`, with the words of section 3 of the interface design. `text` is absent if it is the text of the module.

### Expectation

A case has exactly one of these:

| Field | Meaning |
| --- | --- |
| `accepted` | `true`, or the list of exported names of the roots in the order of the program |
| `refused` | all diagnostics in their order |
| `limited` | `{ dimension }`, and `used` and `requested` for `modules`, `bytes` and `diagnostics` |
| `invalid` | `{ code, field, instance, module, path }` of the issue; absent fields are null |

A diagnostic has `code`, `start`, `end` and `related`. `module` is present if it is not the first root. `at` repeats the text between `start` and `end`, shortened with `…` after 40 characters, so that a reader does not have to count. The reader of the cases compares it with the source. `expected`, `actual`, `spelling` and `production` are present where the detail is part of the rule. A field that is absent is not compared, except `module` and `related`.

### Lower limits

`"cuts": ["work"]` in an accepted or refused case says: with any lower limit of this dimension the check stops with this dimension and gives neither a program nor diagnostics, and from the smallest sufficient limit on it gives the expectation. The runner finds the smallest sufficient limit. If it is at most 400, all lower limits are tried, otherwise 400 with equal distances and the last ones. The number itself is not part of a case, because each compiler counts its own steps.

### Calls

An accepted library can have `calls`. They run in their order in one instance of the module.

```json
"calls": [
  { "call": "divide", "with": [7, 2], "gives": 3 },
  { "call": "divide", "with": [7, 0], "throws": "ZeroDivisor" }
]
```

Numbers up to 32 bits and floats are JSON numbers. A 64-bit integer is `{ "integer": "9007199254740993" }`. A float that JSON has no number for is `{ "float": "NaN" }`, also `Infinity`, `-Infinity` and `-0`. A fixed array is a list. A `void` result is absent. An object cannot be an argument: the program makes it. A result that depends on order is best a number or text that the program builds step by step.

The calls need a backend. The current frontend has none, so its cases with calls agree in their check and the calls are counted as not run. The backends run them later with the same file.

## 3. Where the expectations come from

The old tests ran completely with the compiler that they were written for. While they ran, each project and each value that a test read was recorded. All assertions held, so the recorded values are what the tests demanded. A test that only asked for "refused" now has code and position from the same run.

The calls are new. The old tests asserted rows of the checked program, for example that an operator is `Subtract` or that a call selected the second declaration. A call with a result shows the same choice from outside.

A case for which 0.2.0 differs is a finding. The expectation is not changed for it.

## 4. The command

```sh
node test/cases/run.mjs current [NAME ...]
node test/cases/run.mjs released PACKAGE [NAME ...]
node test/cases/run.mjs agree
```

A name selects a case, a file or a group. The first two print each difference and a table by group: agree, differ, not written yet. `Unimplemented` of the current compiler is "not written yet". The command ends with status 1 if a case differs that `intended.mjs` does not list. `agree` adds the names of all cases that agree now to `agreed.txt`. It never removes a name: if one of them no longer agrees, it prints it and changes nothing.

`npm test` runs `cases.test.mjs`. Whoever finishes a part of the compiler runs `agree` and commits the longer list.

## 5. Tests that are no cases

| Old test | Reason |
| --- | --- |
