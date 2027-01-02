# Generated code

The [shared program](writers.md) selects the meaning of each operation. Each writer expresses that choice in the usual form of its target. Preserve the checked result, evaluation order, identity, lifetime, ownership, failure and performance. A shorter spelling is useful only when it preserves all of them.

Either of two usual forms in the target language is acceptable when both are equally correct and equally clear. Name both forms before closing a finding on that basis. Correct any inferior, needlessly long or exceptional form, and treat doubtful cases as faults.

Correctness, safety, the 2× performance limit and all 81 rules below remain mandatory.

Read the examples across a row. They show the part that matters, with surrounding declarations, imports and bodies omitted. A name such as `at` or `close` stands for the selected operation. Descriptions in plain text give the required behavior where syntax depends on a provider or on the enclosing program.

## Names and files

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 1. Plan each name once by declaration and module before resolving conflicts. Use target style by default for authored and generated names, including import aliases in their local role. The per-target project setting `styleNames` defaults to true. False retains authored spelling subject to legality and conflicts. Generated words still follow target style. The command supplies that choice once. Other callers get the same default. Apply the fixed table for forbidden words after styling. | method `wrapperImport` | `wrapperImport` | `WrapperImport` | `wrapper_import` | `wrapper_import` |
| 2. Split words in shared code at separators, from lowercase or digit to uppercase, and before the last capital of an initialism followed by lowercase. Keep leading underscores. In snake case join a lone capital prefix to its adjacent word. Use the [shared case rules](writers.md#output-files-and-names). Each target supplies the style by role. Apply its prefixes, legality and reservation rules in the name plan, never in a pass over finished code. | `HTTPServer`, `BTreeMap`, `utf8Text` as functions | `HTTPServer`, `BTreeMap`, `utf8Text` | `HttpServer`, `BTreeMap`, `Utf8Text` | `http_server`, `btree_map`, `utf8_text` | `http_server`, `btree_map`, `utf8_text` |
| 3. Keep fixed external symbols, native file names and link names. Preserve the original spelling whenever a name is data, including field inspection at compile time, serialized keys, text and messages. | external `getID`, key `"userID"` | `getID`, `"userID"` | `getID`, `"userID"` | `getID`, `"userID"` | `getID`, `"userID"` |
| 4. Reserve authored names already in target form first. Add a distinguishing source word for a local collision. Diagnose both declarations only if styling collapses distinct authored public names in the same final scope. That error excludes invented names, file classes and local aliases. | exported functions `userId` and `user_id` in one file | both names kept | both would be `UserId`, report both | both would be `user_id`, report both | both would be `user_id`, report both |
| 5. Use the same name plan for public paths and internal references. Start with the library package, then its directories and the file and declaration where applicable. Keep distinct instances separate. | `@acme/my-lib` | `@acme/my-lib` | `Acme.MyLib` | `acme_my_lib` | `acme_my_lib` |
| 6. Preserve directory structure. Equal names in different directories need no suffix. | `emit/frame/Frame` | `emit/frame/Frame` | `Emit.Frame.Frame` | `emit::frame::Frame` | `emit.frame.Frame` |
| 7. Give each file a module. In C# put its free functions and constants in a static class named for the file. Omit that class for a file of types alone. | `text/parse.ts` | `text/parse.mjs` | `namespace Text`, `static class Parse` | `text::parse` | `text.parse` |
| 8. Use forbidden path characters as word boundaries or replace them with `_` when styling is off. Never encode a path as character numbers. | `pair-index.ts` | `pair-index.mjs` | `PairIndex.cs`, style off `pair_index.cs` | `pair_index.rs` | `pair_index.mojo` |
| 9. Reserve directories and authored types before naming a file host. Add `Module` in the target style for a file beside a like-named directory in C# and Mojo, or a C# host beside a like-named type. Resolve remaining conflicts with the shortest distinguishing source words. | `ast.ts` beside `ast/tree.ts` | `ast.mjs` and `ast/tree.mjs` | `AstModule` and `Ast.Tree`. If `WantedModule` is occupied under `Project`, use `ProjectWantedModule` | `ast.rs` with `mod tree` | `ast_module` and `ast.tree` |
| 10. In C# keep the authored type directly in its namespace. Use a file word to distinguish duplicate type names there. Append `Namespace` to a sibling namespace conflicting with the type. | type `Compression`, file `compression.ts` with functions and directory `compression` | `class Compression` | `Compression`, `CompressionModule`, `CompressionNamespace` | `struct Compression` | `struct Compression` |
| 11. Only when a member still conflicts with its C# enclosing type, add `Func` for a function or method, `Value` for a constant or field. Choose the next free spelling if occupied. | `parse` in `parse.ts`, `pi` in `pi.ts` | `parse`, `pi` | `Parse.ParseFunc`, `Pi.PiValue`. Likewise `Line.LineValue` for a field and `Merge.MergeFunc` for a method | `parse::parse`, `pi::PI` | `parse.parse`, `pi.pi` |
| 12. Group imports once per module before declarations. Sort C# directives inside the file namespace. Imports never run source initializers. | import `a` and `b` from `tools` | `import { a, b } from "./tools.mjs"` | `using static App.Tools;` | `use tools::{a, b};` | `from tools import a, b` |
| 13. Use one local spelling per imported declaration. Prefer the author's explicit rename, then source order. It never changes the export. C# aliases types and namespaces only. Keep other members under their exported names without wrappers. | `import { size as measureCount } from "./tools"` | `measureCount(x)` | `Size(x)` | `measure_count(x)` | `measure_count(x)` |
| 14. If a file uses two declarations of the same name, take a distinguishing directory or file word for the local alias. | two types named `Frame`, one from `state` | `Frame as StateFrame` | `using StateFrame = State.Frame;` | `Frame as StateFrame` | `Frame as StateFrame` |
| 15. Qualify only to preserve lookup, including shadowing, a hidden receiver or a different overload. In C# use `global::` only where needed in the directive. A parent namespace hiding a type needs a local word alias. | `Frame` from `lowering/frame` in `lowering/values` | `Frame` | `namespace Lowering.Values;` then `using Lowering.Frame;` then `Frame` | `Frame` | `Frame` |
| 16. Shared supplies ordered nouns for every unnamed value, including a call result, field, element, case, receiver, loop position and branch result. Prefer a distinguishing role, destination or source word to a number. Each writer decides whether to introduce a local, applies native style and keyword rules, and tries each candidate in scope before numbering. Never derive a word or number from a path or position. Name generated types after the function and their purpose. | `parse` suspends with a pending result | `parseState`, `result` | `ParseState`, `result` | `ParseState`, `result` | `ParseState`, `result` |
| 17. Use Pascal case for types, type aliases, interfaces, traits and type parameters in C#, Rust and Mojo. In C# prefix interfaces with `I` and type parameters with `T` unless already prefixed. | interface `Reader<Key>` | type erased | `IReader<TKey>` | `Reader<Key>` | `Reader[Key]` |
| 18. Use Pascal case for C# public fields and properties, underscore and camel case for private and internal fields, and camel case for parameters and locals. Rust and Mojo use snake case for these names. Use short lowercase Rust lifetimes and snake case for Mojo origins. | public `lineCount`, private `rowCount`, parameter `userID` | `lineCount`, `rowCount`, `userID` | `LineCount`, `_rowCount` also for internal fields, `userId` | `line_count`, `row_count`, `user_id` | `line_count`, `row_count`, `user_id` |

## Declarations

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 19. Keep each type together. Rust groups inherent methods under one compatible header and keeps separate trait implementations. | `class Frame` with two methods | one `class Frame` | one `struct Frame` or `class Frame` | `struct Frame` and one `impl Frame` | one `struct Frame` |
| 20. A free function remains a function. Import the file class statically in C# so the call can stay direct. | `function read()` | `function read()` | `static void Read()` | `fn read()` | `def read():` |
| 21. Declare methods on their type and call them on their receiver. Use the actual place when the method replaces its receiver. | `this.writer.text(x)` | `this.writer.text(x)` | `Writer.Text(x)` | `self.writer.text(x)` | `self.writer.text(x)` |
| 22. Construct directly in source order. Do not fill placeholders and overwrite them. Retain partially initialized owners through failure and end only initialized fields. | `new Point(x, y)` | `new Point(x, y)` with `constructor` | `new Point(x, y)` with `Point` constructor | `Point::new(x, y)` returns `Self { x, y }` | `Point(x, y)` with `__init__` |
| 23. Name a file constant for its declaration. Rust statics use the same style as constants. Isolate materialization if eager initialization would be observable. | `const settingsName = "app"` | `const settingsName = "app"` | `const string SettingsName = "app"` or `static readonly` | `const SETTINGS_NAME: &str = "app";` or `static` | `comptime settings_name = "app"` or stable storage |
| 24. Keep an interface bound as a constraint where types survive. | `T extends Readable` | erased | `where T : IReadable` | `T: Readable` | `T: Readable` |
| 25. Show the author's type alias wherever the type can be named, even at an expanded spelling. For a closed nominal application use its sole alias if visible from the consuming module, otherwise write the application itself. For other types prefer the selected public name, then defining module and declaration order among equivalent aliases. Keep modules distinct. Expand an unrepresentable open alias in C#. Aliases add no constructor, case, boxing or identity. | `type SlotId = Id<Slot>` | erased | `using SlotId = Id<Slot>;` | `type SlotId = Id<Slot>;` | `comptime SlotId = Id[Slot]` |
| 26. Preserve the selected interface call. Use closed dispatch when open dispatch changes rights, representation or cost. | `shape.area()` | direct call or selected dispatch | `shape.Area()` through an interface only if rights and cost are preserved | `shape.area()` through a valid trait object or closed dispatch | closed dispatch to `area` |
| 27. Preserve the selected overload, static requirement or operator method. Use a target overload only when it selects that operation unambiguously. | `sum(a, b)` on points | selected `sum(a, b)` | `Sum(a, b)` | selected function, method or trait | selected `sum(a, b)` |
| 28. Expose only the public API. Give private declarations the narrowest visibility that allows their required uses. | exported `Point` and private `step` | `export class Point`, local `step` | `public`, `private` or `internal` | `pub`, private or `pub(crate)` | public `Point`, no private marker or extra prefix in Mojo |
| 29. Preserve the entry and named exports and re-exports. Erase type-only edges at runtime. In JavaScript put `export` on the declaration and use an export list only for a rename or re-export. | `export function mapPath()`, re-export `x` as `y` | `export function mapPath()`, `export { x as y } from "./m.mjs"` | public static `MapPath`, public API for `y` | `pub fn map_path()`, `pub use m::x as y;` | public `map_path`, `from m import x as y` |
| 30. Express readonly storage in the target's own terms. Give a local mutable storage only when needed. | `const count = n` | `const count = n` | `readonly` for a readonly field | `let count = n;` | immutable binding where available |

## Conditions, loops and tests

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 31. Keep short circuits and choices lazy. A condition stays a condition. Evaluate a fallback only on absence. | `a && b()`, `ok ? x() : y()`, `p ?? f()` | `a && b()`, `ok ? x() : y()`, `p ?? f()` | `a && B()`, `ok ? X() : Y()`, `p ?? F()` | `a && b()`, `if ok { x() } else { y() }`, `match p` | `a and b()`, `x() if ok else y()`, conditional on presence |
| 32. Use Boolean values and their negation directly. Remove comparisons with Boolean constants and identities that just produce true or false. | `ready ? true : false`, `!empty` | `ready`, `!empty` | `ready`, `!empty` | `ready`, `!empty` | `ready`, `not empty` |
| 33. Keep early exits. Continue the surviving path without a flag or an unnecessary else. Keep the scope of every cleanup. | `if (!ok) return; run()` | `if (!ok) { return; }` then `run()` | `if (!ok) { return; }` then `Run()` | `if !ok { return; }` then `run()` | `if not ok:` return, then `run()` outside |
| 34. Use a range only when start, bound, test, step and overflow agree on every iteration. Keep the source test otherwise. | `for (let i = 0; i < 3; i++)` | `for (let i = 0; i < 3; i++)` | `for (var i = 0; i < 3; i++)` | `for i in 0..3` | `for i in range(3):` |
| 35. Preserve pre-test and post-test loops. A continue reaches the selected step and test exactly once, even in a lowered post-test loop. Use a label or structured control only for an outer transfer or a step that needs statements. No C# goto. | `do { work(); } while (more())` | `do { work(); } while (more());` | `do { Work(); } while (More());` | `loop { work(); if !more() { break; } }` | `while True:` work, then break if `not more()` |
| 36. Switch on the subject once. Select the proven alternatives for type and shape patterns. Bind the selected case where needed. | `case is<Cat>` or `case has<{ name: string }>` | `switch` or exact case tests | `switch` or type patterns | `match` with case bindings | named case tests |
| 37. Compare literal cases with their source values. Do not invent an enumeration or an ordinal for them. | `case "read"`, `case 3` | `case "read":`, `case 3:` | `case "read":`, `case 3:` | `"read" =>`, `3 =>` | `mode == "read"`, `n == 3` |

## Unions and null

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 38. Name cases and payloads for their types. Use Pascal case for C# and Rust cases, snake case for Mojo. For equal case heads use distinct closed aliases or argument words. Names never select cases. Construct only the active payload without arguments for inactive alternatives. Distinguish overlapping representations exactly, including erased arguments, JavaScript numbers and indistinguishable records. | `Cat \| Dog` | value when distinguishable, otherwise named case and payload | type patterns when valid, otherwise named tag and payload | `enum Pet { Cat(Cat), Dog(Dog) }` | cases `cat` and `dog`, one active payload |
| 39. Use native absence when it represents the whole type, otherwise an explicit option. Pass absence directly without allocating a cell or copying an empty payload. | `Point \| null`, `draw(null)` | `draw(null)` | `Point?`, `Draw(null)` | `Option<Point>`, `draw(None)` | `Optional[Point]`, `draw(None)` |
| 40. Use the success of a test throughout its proven extent, including after a failing arm exits. Bind a payload or borrowed view once on the proven edge. Borrow when a move is not selected. Rebind only after invalidation. Keep the declaration and consumer together inside a protected extent when the loan ends there. | `if (p === null) return; draw(p); save(p)` | `if (p === null) { return; }` then use `p` | `if (p is not Point point) { return; }` then use `point` | `let Some(p) = p.as_ref() else { return; };` then use `p`, or `if let` or `match` | guard absence, bind `p.value()` once, use the binding |

## Variables, arguments and copies

A source `string` has the platform string type in signatures, fields,
locals, results and type arguments. Use JavaScript `string`, C# `string`,
Rust `str` behind a read reference and a standard owning string for an
owner, and Mojo `String`. A writer cannot change the type because it
sees repeated append, slicing, a retained value or a copy. Preserve
the selected borrow, move and copy operations and the order in which
each part is evaluated. Check the validity of foreign text on entry.

An author can use a library builder explicitly. Its implementation
and any measured target-specific alternative belong to the library.
No writer recognizes a builder class, substitutes it for a string or
inserts a builder in a loop.

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 41. Keep the author's used locals. Introduce a binding in the smallest possible scope only to avoid repetition or to preserve observable order, failure, an address, lifetime, join, suspension or cleanup. Never give a place a second name without such a need. | `const frame = make(); visit(frame)` | `const frame = make(); visit(frame)` | `Frame frame = Make(); Visit(in frame);` | `let frame = make(); visit(&frame);` | `var frame = make()` then `visit(frame)` |
| 42. Infer a local's type where possible in Rust and Mojo. In C# use `var` when the right side shows the type and spell it out otherwise. | `const p = new Point(x, y)` | `const p = new Point(x, y)` | `var p = new Point(x, y);` | `let p = Point::new(x, y);` | `var p = Point(x, y)` |
| 43. Put arguments in the call. Evaluate each selected operand once, in order. Apply rule 41 if the target changes that order. | `send(first(), last())` | `send(first(), last())` | `Send(First(), Last())` | `send(first(), last())` | `send(first(), last())` |
| 44. Show the author's type in the parameter. Lend a read directly, or pass a small value where copying it is equivalent. No object just for the loan. | `target: Target` | `read(target)` | `in Target target` | `target: &Target` or small `Copy` value | `target: Target` borrowed |
| 45. Preserve mutable places, escaping loans and reborrows. Keep a stable owner and path when a direct reference cannot escape. | lend `box.item` for change | location or `box` and key `"item"` | `ref box.Item`, `ref readonly` for a read | `&mut box.item` or `&box.item` with its lifetime | `mut item: Item` or a read with its origin |
| 46. Transfer only on the shared program's decision. A final read alone grants no right to move. Hand an owned input to its receiver by value. | `send(move(item))` | `send(item)` | `Send(item)` with selected rights | `send(item)` by move | `send(item^)` |
| 47. Honor explicit copies. Copy for value semantics, including owned delivery from a borrow or a loan that cannot be proved. Do not copy a transfer or duplicate an unchanged borrow. | an independent copy of `item` | direct value or selected copy | value copy or selected copy | `Copy` or `item.clone()` | `item.copy()` when needed |
| 48. Keep one stable object where identity matters. Shared handles refer to the same object. | share `account` | same object | same reference | selected shared handle | selected shared handle |
| 49. Construct a record as one expression when order and partial cleanup agree. Select value or typed storage for records and fixed arrays. Use a list for growth and a view for a slice, with stable backing when it escapes. | `{ x, y }`, `T[4]`, list, slice | `{ x, y }`, array or typed storage, view | `new Point(x, y)`, fixed storage, list, span or view | `Point { x, y }`, `[T; 4]`, `Vec<T>`, `&[T]` | `Point(x, y)`, fixed storage, `List[T]`, view |
| 50. Destructure, spread and gather rest elements in source order without evaluating the input twice. | `const { x, y } = point` | `const { x, y } = point` | ordered bindings of `point.X` and `point.Y` | `let Point { x, y } = point;` or ordered bindings | ordered bindings of `point.x` and `point.y` |
| 51. Perform one checked element access. Keep the selected location for subsequent use. Keep acknowledged unchecked access only under the build rules. | `packages[0]` | `at(packages, 0)` | `packages[0]` checked | `at(&packages, 0)?` on direct propagation | checked `packages[0]` |
| 52. Select and check the destination before the right side. Retain that place through an assignment, compound update or increment. Use a native update only if its arithmetic agrees. | `out[i] += next()` | checked location, then `+= next()` | checked indexer, then `+= Next()` | checked place, then `+= next()` or selected operation | checked place, then selected update |
| 53. Keep exact numeric literals. In every expression use parentheses, suffixes, casts and rounding only where required by syntax, precedence, overload, precision, conversion or bits. | `65` in a 32-bit unsigned context | `65` | `65` | `65` | `65` |
| 54. Carry the named scalar's precision, overflow, conversion and operator semantics through the operation. | wrapping unsigned 32-bit sum | `(a + b) >>> 0`, use `BigInt` where required | `unchecked(a + b)` where required | `a.wrapping_add(b)` | typed wrapping sum |
| 55. Write a plain text literal where its type permits it. Keep characters as scalars, text in the selected encoding and slash literals with their selected regex provider. | `"café"`, `/a+/` | `"café"`, native regex if equivalent | `"café"`, selected regex | `"café"`, selected regex | `"café"`, selected regex |
| 56. Build text with parts in one expression when conversions, effects and resulting text agree. | `"in " + folder` | `"in " + folder` or template | `$"in {folder}"` or one `Concat` | `format!("in {folder}")` or one join | one `String` expression |

## Errors and ends

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 57. Preserve the selected handler. Propagate directly only across equivalent cleanup. Handle a failure once at the selected boundary. | `throw move(error)`, caller handles `read()` | `throw error`, `try` and `catch` | `throw error;`, `try` and `catch` | `Err(error)`, `read()?` for propagation, `match` for handling | `raise error`, `try` and `except` |
| 58. Add no source place by default, including to checks and support tables. Keep an existing native origin on rethrow and a place supplied explicitly by the host. | `items[i]` | `at(items, i)` | `items[i]` without `#line` | `at(&items, i)?` | `items[i]` |
| 59. End owners in reverse binding order, temporaries in reverse acquisition order and fields in their specified reverse order. Honor explicit finish and partial moves. | acquire `a` then `b`, both ordinary ends | `try/finally` per extent, end `b` then `a` | `using var` or `try/finally` | `Drop` at the selected ends with explicit reverse field release where necessary | destructors at the selected ends |
| 60. Keep finally blocks, failing ends and awaited ends explicit. Preserve the pending transfer, last escaping failure and release of an abandoned result. Do not hide a failure or wait in an ordinary destructor. | `try { return make(); } finally { await close(); }` | `try/finally` with `await close()` | `try/finally` with `await Close()` | pending result, await cleanup, settle outcome | pending result, resume cleanup, settle outcome |
| 61. Use the bound native entry and its exact ABI. Apply rights, conversions and error translation once. Define one adapter per distinct set of obligations. | call native `read` | bound import | bound member | bound item | bound symbol |

## Generics, async and closures

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 62. Emit one native class per generic class. No automatic exceptions. A second class requires unanimous agreement from the compiler maintainers on that particular case. Share methods through static requirements for cleanup, copying, hashing and comparison. Record and count every extra body by reason. | `class Box<T>` | `class Box` | `class Box<T>` | `struct Box<T>` | `struct Box[T: Movable]:` when movability is required |
| 63. Evaluate `where`, conditional types, type functions, quotations and compile-time functions at compile time. Keep only the chosen constant or residual operation. No runtime type interpreter. | `where<isPowerOfTwo, N>` for `N = 8` | check erased | check erased | check erased | check erased |
| 64. Preserve eager start, suspension and delivery. Use a frame if a native async function starts or resumes at a different time. | `async function read()` with work before `await` | `async function read()` with `await` | `async` method with `await` | eager prefix, then future | task with explicit continuation |
| 65. Keep the function value, capture mode, escape, at-most-once contract and backing of returned loans. | `x => add(x, n)` | `x => add(x, n)` | delegate `x => Add(x, n)` or method group for a direct function | `\|x\| add(x, n)` with the selected call trait, `fn` only without captures | function or captured environment with `n` |
| 66. Preserve first advance, yield, delegation and completion. Retain unstarted owners. Use explicit state when a native iterator changes these events. | `yield* rows`, `for (const x of rows)` | `yield* rows`, `for...of` | iterator with `yield return`, `foreach` | `Iterator`, `for x in rows` | iterator, `for x in rows:` |
| 67. Preserve cancellation and close during async iteration. Use explicit state if native iteration changes either. Close the child before outer cleanup. Never wait on a forbidden path. | `for await (const x of rows)` with early exit | async iterator and explicit close where needed | async iterator and disposal | poll and close on owned state | resumable owner with close |
| 68. Enforce thread capabilities, scoped join, lock guards and atomic memory order through the selected provider. | `account.lock()` inside a scoped job | selected provider where supported | scoped job with guard | scoped thread with guard | scoped job with guard |
| 69. Use the selected kernel provider. Report an unsupported provider instead of silently emulating it. | kernel writing at `at.index` | bound provider if supported | bound provider if supported | bound provider if supported | bound provider if supported |

## Form of the code

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 70. Preserve the order of authored types, functions and members within their blocks. In C# place the file class at its first free function, or its first constant if it holds only constants. | function `f`, type `T`, function `g` | `f`, `T`, `g` | file class with `F` then `G`, then `T` | `f`, `T`, `g` | `f`, `T`, `g` |
| 71. Leave one blank line between members and functions. Inside a body keep the author's breaks once supplied by the shared program. Insert none in their absence. | `read` then `write` | one blank line | one blank line | one blank line | one blank line |
| 72. Attach source comments to surviving constructs. Do not create directives, attributes, doc tests or a change in return syntax. Add no writer comments except one explanatory line at a surprising departure. | `// retry once` before a call | `// retry once` | `// retry once` | `// retry once` | `# retry once` |
| 73. Keep lines within 120 columns except where an authored name, literal or comment alone is longer. Break long calls, imports, conditions and matches as the target formatter does. | long `send(a, b, c)` | wrap arguments inside `( )` | wrap arguments inside `( )` | wrap arguments inside `( )` | wrap arguments inside `( )` |
| 74. Follow the target formatter for indentation and braces. Use braces even for a single statement where the target has them. | `if (ready) run()` | `if (ready) { run(); }` | `if (ready) { Run(); }` | `if ready { run(); }` | `if ready:` then indented `run()` |
| 75. Keep nesting purposeful. When an earlier pattern already binds a value, pass it directly without a block, match or conditional around the argument. | `openPath(path)` after a guard | `openPath(path)` | `OpenPath(path);` | `open_path(path);` | `open_path(path)` |
| 76. Name runtime helpers for their operations. Use a method where the target allows it. | close an iterator | `rows.close()` | `rows.Dispose()` | `rows.close()` | `rows.close()` |
| 77. Include only support used by this program. Give each support file a word for its single subject. Do not generate a separate table or list for each site. Keep one definition of a required copy or release operation with its owner instead of repeating it in each consumer. | support for slicing | `slice.mjs` | `Slice.cs` | `slice.rs` | `slice.mojo` |
| 78. Emit no unused import, variable, parameter copy, type or helper. Discard an unused result directly while preserving effects and its selected end. Discard immediately only if its end belongs there. | `pop(rows)` for effect | `pop(rows);` | `Pop(rows);` | `pop(rows);` or `let _ = pop(rows);` if required | `pop(rows)` or direct discard |
| 79. Produce no compiler warnings. Never hide a defect. Only a warning entailed solely by policy may be disabled once by identifier at project level in C# or Rust. Limit it to authored code where possible. | keep lowercase type `parse` when style conversion is off | no suppression | `CS8981` if needed | `non_camel_case_types` if needed, likewise `non_snake_case` or `non_upper_case_globals` for their respective names | no suppression |
| 80. Keep project files short and limited to necessary settings and dependencies. Use descriptive project names without invented numbers. | project `reader` | `package.json` for `reader` | `Reader.csproj` | `Cargo.toml` for `reader` | package `reader` |

## Generic definitions (rule 62)

Close, verify and select every application. Only the written definition can be shared. Retain the type before
substitution at each position. In `pair<A, B>(a: A, b: B)`, both actuals can be text. Looking up a closed type
cannot tell the writer which parameter to put on `b`. Keep the open origin of a field, slot, result and
expression alongside its closed selection. Never reinterpret a checked type or restore a discarded branch.

The written routine covers the failure routes of every retained requirement call in its group.
Prefer a member with all those routes. Where different witnesses can fail at different calls,
verify the missing routes with the joined end duties. Preserve the handler and cleanup of each call.
A closed caller keeps its own failure convention, including a total call to a shared fallible routine.

One native class represents every application of a generic class. The compiler cannot grant an
exception. To propose one, present the source, actual output and evidence that the target cannot
express one class. All compiler maintainers must agree on that case before implementation.
No exception is approved in advance. First check whether a parameter can be omitted at run time or
whether its application can be passed as an ordinary type. Keep source identity and all static checks.
A different end, failure, recursive queue, equality or hash never splits storage.
A fixed entry wrapper does not split the implementation. The stored loan positions of a class have
the same count and declaration order in every application, including loans through parameters.

Start with the ordered sites of one checked template. Each selected application has its own verification
and keeps its own closed operands, moves, conversions, loans, effects, indices, releases and continuations.
At each decision record the difference from plain substitution against that site. A removed subtree needs
one choice at its root. An expansion names the range of steps already selected there. A surviving step
has an origin and missing work must have an explanation. Reject missing evidence. No comparison of two
completed bodies can establish this correspondence.

For each group, select one body under its choices and joined static requirements. Its declared
types, homes, calls, uses and verified exits are the source for emission. Writers never repair a
closed member by adding the work of another. A closed witness supplies a no-op at a static end
that has no work for its argument. A branch or departure in a split reason names a site in the
written body. A nonzero layout key is valid only for records and unions.

Use the selected library declaration and its open signature to identify a native operation.
The writer must establish that the same native link covers the arguments before sharing it. What an argument alone decides, such as whether the work or the end of a returned `T` can fail, does not separate two applications of one declaration.
Keep the selected applications separate when their modes, stated effects, failure, suspension or
execution domain differ. Preserve every closed signature for checking and diagnostics.
An operation that does not call back into the program (`reenters: false`) and that keeps an owned input
(`keeps`) neither runs nor ends that input during the call. Such an input gives the call no need for the
executor, so two applications that differ only in the end of the input make the same native call. The
constructor of `Allocation<H, T>` is such an operation. Unstated, an operation can call back.

An arrow belongs to the body around it. Its compile-time choices, type identities and calls therefore count
as decisions of that body, at any depth: in `readKey<T>` with `const read = () => typeid<T>()`, two
applications with different `typeid<T>()` have different bodies. Compare the arrow itself by its place in
the source and by the group of the body that contains it. Two applications of `least<T>` that both pass `(left, right) => keys[left] < keys[right]`
pass the same function. Two arrows at different places stay different, as do arrows whose owners are in
different groups.

A call of a function value is the same call in two applications if the function value has the same closed
type and the same suppliers. A call through an interface value is the same if it uses the same slot with the
same suppliers. If the type of the function value contains a parameter, as in `map<T, U>(items, f)`, the
applications stay separate here.

There are five reasons for an additional method body.

1. A compile-time choice selects different statements, including a collapsed union alternative.
2. The target cannot express a type function or constant argument as a parameter.
3. Execution domains differ, as with host and device.
4. Verified exits require different order or handlers that no static operation at that site can express.
5. A specific native limitation documented with a program in that target's design.

Charge the first distinguishing site in declaration order once per additional group. Report storage and
bodies separately by reason for the whole compiler. List named limits separately. Close requirements over
fields, calls and recursive groups until stable. Propagate a split only where a caller cannot forward the
difference statically. Keep every actual argument and runtime type identity.

A retained `typeid<X>()` with a parameter in `X` selects a constant for the closed application.
When two applications need different constants, separate their bodies under reason 2. Carry that
distinction through direct calls, even when the open call supplies the type arguments. A closed
subject, an unreachable read or a change of type argument that preserves the key adds no distinction.
Keep the class shared.

For a machine call, an input's callback suppliers constrain sharing when the operation projects a
loan into its result or retains the input. Use the selected projection and stored input facts of
both calls. Preserve all operand modes, operations, outcomes and executor requirements. A real
callback invocation or a call returning a loan cannot discard its supplier obligations.

An open field can contain a union. Match its alternatives by identity or unique nominal declaration,
including the arguments of each applied arm. A closed type number orders one union only. Never assume
that two such orders agree. A field can also contain a function type. Match its inputs and its result by
position when qualifiers, access and origins are equal: `{ finish: () => T }` is one record for every `T`.
Record a collapsed arm at the affected site. A different selection may
separate methods. It never grants permission to split the owning class.

A call through a static interface constraint retains the open receiver, bound, member, signature and
arguments at the call site. Its closed witnesses may be different methods. A writer can use one bound
when each witness supplies that contract with the selected effects and calling convention. An indirect
call, a missing signature or an unrepresentable result does not grant that permission. A type parameter
alone says nothing about the work done on exit. Preserve the selected actions and their order. A writer may use its native destructor or a static release bound when it preserves that work.

Shared computes these groups once without a target. The groups describe equivalent instances under
substitution. A writer can refine a method or a structural representation by supplying keys indexed by
closed layout and routine. A layout key cannot separate applications of one generic class.
Equal keys can never join distinct groups. Refinement returns a separate result for that writer and
preserves dependencies through field types and calls. A call to a separate g<T> can stay in one f<T> if
a static requirement supplies the chosen operation.

For JavaScript preserve residual operations and constructor identity under erasure. C# distinguishes
value, reference, byref-like and null forms and required constraints. Rust includes bounds, moves and
lifetime relations. Mojo includes origins and required capabilities. A documented limit on a method
can separate its bodies. No representation choice enters the program.

### Storage and operations

Read fields from their declaring parameters. A field depends on the
storage of its type. A method depends on the operations it uses and the calls it makes. A change
in a method cannot by itself change the enclosing storage. Preserve each selected operation,
its effects and its order. A method that differs only in the end, copy, hash or comparison of a value
is also written once, with that operation as a static requirement. A second method needs a genuine
native difference that type parameters cannot express.

Shared therefore does not compare the cleanup of two bodies of one definition. Both come from the
same source, so their cleanup can differ only by the types at the same places. For example,
`replace(key, value)` of a map ends the old value first. With `Map<string, File>` this closes a
file, with `Map<string, uint32>` nothing happens. Both are one method with the line `End(old)`, and
the type selects what `End` does. The common body includes the failure continuation. With two fields,
Pair<File, int32> and Pair<int32, File> need different end sites. Include both sites, with a no-op
for each absent end. Preserve the actual order, the selected error after unwinding, and the correct
handler even if an earlier end failed. A static error type such as Infallible can express a total end.
Keep infallible public signatures total. No test, allocation or artificial error belongs in the no-work
case. Different fallibility alone never separates bodies.

For every routine, shared identifies the selected ends and the sites of copies, comparisons
and calls. Read the open position and the closed witness at the same site. A library hash is
a call to a selected function, including its selected overload. Its name carries no special
meaning. These sites determine requirements. They never prescribe an execution order or
replace the cleanup plan.

For example, a map stores keys and values. Only a lookup needs its key comparison and only an
end that releases a value needs that release. JavaScript can erase the arguments when the same
operations apply. C# can call a constrained key operation without boxing. Rust can put a release
bound on the implementation that ends the values. Mojo can constrain the key of the lookup to
supply its hash. None needs a second map just because those operations differ. An argument used
only as a type marker entails no operation on a value.

## Departures

| Rule | Source | JavaScript | C# | Rust | Mojo |
|---|---|---|---|---|---|
| 81. Use the native form first. Record each required departure in the target HLD by rule number, reason and measured count. Obtain a design decision before adopting any other departure. | one overlapping pair of numeric cases under rule 38 | one explicit discriminator because both values are numbers | zero if types distinguish them | zero with ordinary enum variants | zero with ordinary named cases |

The examples illustrate general rules. Never key a rule on the example name. Verify the rules against complete generated programs. For each target inspect whole files, count the documented departures, build the generated compiler and confirm that it reproduces the same output.
