# 9. Source maps

How an error and a debugger show the lines of the `.ts` files. The output has a standard source map beside each module, and Node reads it.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| tree/mark | `Mark { source, line, column }` for a real source path and its position. Zero mark id means no source. | resolving origins |
| emit/frame/link, emit/body | the mark of the function, the constant or the operation that is being translated | where a mark is printed |
| printer/mapping | the field `mappings`: segments from the text of the output to marks, in the form of the standard | positions in the output: `printer/writer` |
| project/files | `JavaScriptFile { path, text, sources, mappings }`. Ordered list of source paths for a mapped module, possibly empty. Null for declarations, start.mjs and unmapped language files. | |
| project/start | `startModule` writes `start.mjs` and enables source maps before the first import | |
| command/maps | the text of `<package>/<source>.mjs.map`, and the last line of the module that names it | |

## 2. Marks

Read the supplied `SourceSite.instance`, `source`, `start` and exclusive `end` for each statement, expression, check, delivery and end. Retain the range for faults and diagnostics. A compiler-generated operation keeps its requesting site. An origin never grants a transformation.

Use `siteOf` for program origins outside a body. At each reported mark use the path of its own module. A foreign mark never inherits the previous site. Keep only paths used by segments, home first when present, then the other paths in first segment order. Equal ranges do not identify an instance. Preserve the origin even on an unnamed slot.

End the preceding mapped range before an authored comment. Count its lines and columns in the generated output, then start the mark of the following statement at the code itself.

Keep the statement and expression mark on each row when built. Enter a child with its mark and restore the parent on exit, also after introducing a temporary or a block. For `return f(g(x),h());` the JS return statement, f, g and h retain their own sites. A check inserted for the second operand cannot reattribute the saved first call. A shared end has the site that shared supplies, which is the declaration of the value that it ends. A selector with no unique source ends the preceding mapped range.

The printer writes segments at these reportable positions. Never transfer a mark to an enclosing call merely because the child was nested.

| Place | Reported |
| --- | --- |
| the start of a statement, including the second if in `else if` | throw, debugger step |
| the name of what an `Invoke` calls | a call in the stack |
| `new` of a `Create` | a call in the stack |

If what is called has no name, as in `values[0](x)`, the segment is at the parenthesis, because an engine reports that place.

Generated helpers such as the copy and release functions of `emit/adapters/helper` have no mark. A segment without a source ends the range of the one before it. Node does not see such a segment if it is the last thing of a map, so the mappings then end with a `;`.

A segment that has the mark of the one before it is left out only within one line of the output. The standard gives a place without a segment before it in its line no source, and Node adds the distance of the lines. So each line that has something to report begins with a segment of its own.

- **Columns** count UTF-16 units. Read original coordinates with `position(module, offset)`. Count printed units on each new generated line from zero. An escaped line separator stays on that line.
- **Scanning** a name or a quoted text uses the units of the compiler host. Advance by `unitWidth` per scalar, including when skipping an escaped character. A UTF-8 host needs three bytes to skip U+2028 or U+2029. The test in `test/output/printer/source-maps.test.mjs` compares both encodings for the same source, its mappings and a diagnostic on that line.
- **Repeated statements.** Write every mark at its actual output position and close the range on generated text. Encode the source-index delta along with original line and column deltas on mapped segments. If a foreign path comes first, reserve zero for home. Only the first source delta depends on whether home ever occurs. Finish that delta with the path list. An unmapped segment changes only the generated position.
- **A name** is not in the map. A function keeps the name that it has in the source, if that is free.
- **Lowered syntax.** Map native loop tests to the corresponding Loop test or Traversal request and nested calls to their own origins. Retain the origin of a deferred prefix read or store on its emitted work. A synthetic helper has no invented origin. This includes the unnamed generated driver. Its diagnostic label identifies the launch registration. Only source files belong in the map. Keep real marks from the installed launch implementation.

## 3. Files of the output

`shop/orders/lines.mjs` ends with `//# sourceMappingURL=lines.mjs.map`. The map is

    { "version": 3, "sources": ["../../src/main.ts"], "names": [], "mappings": "…" }

- `sources` lists paths relative to the containing map directory, including paths into node_modules. Keep indices in mark order as above. No embedded source text.
- For every mapped module write the map even if no segment has a source. Count encoding, bytes, loading and stack translation as costs. A map adds no check at each call.
- The manifest does not name the maps. The exchange of the output folder treats them like every other file.

## 4. Who switches them on

**A program.** `start.mjs` is a fixed text with the name of the module and of the function put in:

    #!/usr/bin/env node
    import { setSourceMapsSupport } from "node:module";
    setSourceMapsSupport(true, { nodeModules: true });
    const { main } = await import("./project/main.mjs");
    main();

Node reads the comment of a module only when it compiles the module, so the call stands before the `import()`. For a [selected start](10-machine.md#application-entry), import its private binding instead and call it once in the same position. With `nodeModules` the modules of an installed library are included.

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

`test/output/printer/source-maps.test.mjs`:

1. Decode maps independently and with Node. Check every call including anonymous calls, every throw, flattened else-if, nested `f(g(x),h())` with and without a saved temporary, foreign origins before and after home and without home, repeated calls and generated unmapped ranges. Assert columns as well as lines.
2. An error of a check, one of a native file, and one that passes three functions and a closure show the lines of the source, on every supported Node line.
3. A text with characters outside of the first plane before the place, a program with `code`, and a release that several exits share.
4. A program that uses an installed library, and a library that a program in JavaScript calls with `--enable-source-maps`.
