# 9. Source maps

How an error and a debugger show the lines of the `.ts` files. The output has a standard source map beside each module, and Node reads it.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| tree/mark | `Mark { line, column }`: a place in the source file of the module | which operation it belongs to |
| emit/frame/link, emit/body | the mark of the function, the constant or the operation that is being translated | where a mark is printed |
| printer/mapping | the field `mappings`: segments from the text of the output to marks, in the form of the standard | positions in the output: `printer/writer` |
| project/files | `JavaScriptFile { path, text, source, mappings }`. `source` is the module of the program, or null for `start.mjs`. | |
| project/start | `startModule` writes `start.mjs` and enables source maps before the first import | |
| command/maps | the text of `moduleN.mjs.map`, and the last line of the module that names it | |

## 2. Marks

One output module comes from one source module, so a mark needs no file. A `Tree` has a current mark. `emit/body` sets it at each operation from `program.site(operation.origin)`, and at each body and constant. `Tree` keeps for each statement and each expression the number of the mark that was current when the row was added. Nobody who adds a row has to know of marks. After the operations of a block the mark of the operation around it counts again. If the place of an operation is in another module, the mark before it stays.

The printer writes a segment in three places, because an engine reports no others:

| Place | Reported |
| --- | --- |
| the beginning of a statement | `throw`, a step of the debugger |
| the name of what an `Invoke` calls | a call in the stack |
| `new` of a `Create` | a call in the stack |

If what is called has no name, as in `values[0](x)`, the segment is at the parenthesis, because an engine reports that place.

A `Tail` has no mark: several exits share it, and the release belongs to none of them. The functions of `emit/adapters/helper`, such as those that copy or release a type, have none either. A segment without a source ends the range of the one before it. Node does not see such a segment if it is the last thing of a map, so the mappings then end with a `;`.

A segment that has the mark of the one before it is left out only within one line of the output. The standard gives a place without a segment before it in its line no source, and Node adds the distance of the lines. So each line that has something to report begins with a segment of its own.

- **Columns** count units of UTF-16 on both sides, as the standard says. The frontend supplies the original position with both the site and the line starts already converted. The writer counts the generated text with `length16` from the same platform module. Each printed newline starts a new row. An escaped line separator stays on the current row.
- **Scanning** a name or a quoted text uses the units of the compiler host. Advance by `unitWidth` per scalar, including when skipping an escaped character. A UTF-8 host needs three bytes to skip U+2028 or U+2029. The test in `test/printer/source-maps.test.mjs` compares both encodings for the same source, its mappings and a diagnostic on that line.
- **Shared text.** The printer keeps the text of a `Tail` that it prints often. Such a text has no segments, so it can be repeated.
- **A name** is not in the map. A function keeps the name that it has in the source, if that is free.
- **An operation in a text of `code`** has the place of the `code` that the program wrote ([part 23](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/23-code.md) of the specification).

## 3. Files of the output

`module3.mjs` ends with `//# sourceMappingURL=module3.mjs.map`. The map is

    { "version": 3, "sources": ["../../src/main.ts"], "names": [], "mappings": "…" }

- `sources` has the path from the folder of the output to the source file. A module of an installed library has the path into `node_modules`. The text of the source is not in the map: an archive that has no sources then shows the path and the line, and that is enough to find the place.
- There is no setting. A map costs nothing until something reads it.
- The manifest does not name the maps. The exchange of the output folder treats them like every other file.

## 4. Who switches them on

**A program.** `start.mjs` is a fixed text with the name of the module and of the function put in:

    #!/usr/bin/env node
    import { setSourceMapsSupport } from "node:module";
    setSourceMapsSupport(true, { nodeModules: true });
    const { main } = await import("./module0.mjs");
    main();

Node reads the comment of a module only when it compiles the module, so the call stands before the `import()`. If `main` gives a task, the last line is `await main();`. With `nodeModules` the modules of an installed library are included.

**A library.** It is a part of the program of somebody else, and does not change a setting of the process. The caller starts Node with `--enable-source-maps`, or calls the same function. The handbook says so.

**A worker** that a program starts has a setting of its own. The library that starts it switches the maps on in the file that it starts.

## 5. Cost

These ranges combine historical measurements across several Node releases, including 26.13.1.

| | |
| --- | --- |
| an error that is thrown and caught | the same as without maps, 2.2 to 2.7 µs |
| the first stack that is read | 2 to 9 ms |
| the start of a program with 600 modules | 10 to 40 ms and 8 to 11 MB more |
| a missing map | nothing happens, Node shows the output |

## 6. Tests

`test/printer/source-maps.test.mjs`:

1. The segments of random trees are read again by an independent reader of the format and by the one of Node. Each call and each `throw` has the mark that it was given, also in a statement over several lines, and what has no mark has no source, also as the last thing of a module.
2. An error of a check, one of a native file, and one that passes three functions and a closure show the lines of the source, on every supported Node line.
3. A text with characters outside of the first plane before the place, a program with `code`, and a release that several exits share.
4. A program that uses an installed library, and a library that a program in JavaScript calls with `--enable-source-maps`.
