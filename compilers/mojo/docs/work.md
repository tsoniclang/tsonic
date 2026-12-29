# Work

What is open, in which order it is written, and how it is checked. The design does not depend on this page, which goes away when the work ends.

## 1. Checks and historical plan

The original implementation plan is complete. Follow the [current design](../design/HLD.md) for target-specific checks and refusals. For example, an attribute accepted by the shared compiler can require a Mojo refusal at its declaration.

| Command | What it does |
| --- | --- |
| `npm run build` | type-checks `src` and writes `dist` |
| `node test/support/cases.mjs` | compiles all shared cases without Mojo, says why one has no output, and counts those without an entry |
| `node test/support/cases.mjs lists/parts` | prints the output of the cases whose names begin so |
| `node --test test/programs/cases/cases.test.mjs` | runs every shared case with a call with Mojo and compares the results. It emits all other accepted cases that have an entry, and builds those that need no library. It builds the libraries of `support/signatures`. |
| `node --test test/runtime/runtime.test.mjs` | each file of the runtime, optimized and with the address checker. `--test-name-pattern=text` takes one of them. |
| `node --test test/command/command.test.mjs` | type-checks and builds `command` and `libraries` with `tsonic-js`, and builds a package with the result |
| `TSONIC_SELF=1 node --test test/self/self.test.mjs` | builds the finished command, lets it compile itself and compares the output |
| `node build/unicode.mjs` | writes `runtime/text/unicode.mojo` |
| `npm test` | the suite without the two self tests. Use `TSONIC_SELF=1 npm test` to include them. |

For a self build set `TSONIC_JS_ROOT` to the absolute path of the built
JavaScript target. Set `TSONIC_SELF_REVISIONS` to a file listing each
source directory name and its full Git commit, separated by a space,
one per line. Include `tsonic`, `tsonic-js`, `tsonic-mojo`, `node-mojo`
and `globals-mojo` from the build.

`TSONIC_MOJO` names the program `mojo` if it is not in the path. The [README](../README.md#requirements) names the repositories that have to be beside this one. `test/support/platform` has what the command itself needs of `node:` on Mojo; it is no library for programs.

The files of `src` are written in the language that the released compiler knows: lists are `List<T>` with `appendRow` and `rowAt`, and imports of this repository end with `.js`. The files of `libraries` and `command` are written in the language of today: `T[]`, `for…of`, imports without an ending.

**The state.** Section 3 records the earlier build. Recheck the whole shared corpus and self-compilation on the current revisions. Both the JavaScript and Mojo compilers must produce the same output on the two hosts over two generations.

## 2. Open files

No file is open.

## 3. Slices

A slice ends when nothing of it waits. Slices 2 to 7 are written broadly, one after the other, then all shared cases and programs run once, the failures are collected, and they are corrected by their cause.

| | Contents | Done when |
| --- | --- | --- |
| 1 | Numbers, truth values, texts with `+` and templates, functions, branches, loops, failures, modules, constants of these, external functions. **Done.** | |
| 2 | The shared compiler of today, options of a user, refusals with a place. **Done.** | |
| 3 | Loans in local variables, results and fields. **Done.** | the programs of [part 3](../design/lld/03-loans-and-releases.md#11-tests) for loans |
| 4 | Classes, records, releases with flags, constructors, copies, errors. **Done.** | the order of releases is the one that the shared programs state, and no block is left |
| 5 | Unions, absence, fixed arrays, destructuring, constants of them. **Done.** | the shared cases about them |
| 6 | Lists, slices, positions, floats as text, maps and sets, loops over all of these. **Done.** | the shared cases about them, and the cost against programs by hand |
| 7 | Function values, interface values, `Shared`, `Weak`, `Atomic`, `Mutex`. **Done.** | a program with threads from a native file runs under both checkers |
| 8 | Tasks, sequences, async generators, `for await`, `Pending`, the entry that waits. **Done**. | the proofs of [part 5](../design/lld/05-tasks-and-threads.md#12-tests) |
| 9 | The engine for patterns. **Done.** | the proofs of [part 4](../design/lld/04-functions.md#14-tests) for patterns |
| 10 | The reader of packages, native files, `Unknown`, the command. **Done.** | `tsonic-mojo build` builds a program that uses `std` and a small package from pixi |
| 11 | The compiler compiles itself with this backend; the native command. The output is equal. **Done.** | the two proofs at the end of [part 7](../design/lld/07-command.md#7-tests) |

## 4. The shared compiler

**Generics of this version.** `Program` has closed instances only, so most of it needs nothing here.

| Part of the language | What Mojo needs | Cases |
| --- | --- | --- |
| inputs that are copied before the call (`T` with `Copy`), `Verified.spare` | `emit/transfer`: no copy if the call only reads it, else a copy | `generics/transfer-bounds`, `functions/parameters` |
| several constructors | `selection/names` gives each a number, `emit/struct` writes `__init__` with `Which[n]`, `emit/call` passes it | `classes/several-constructors` |
| several methods and static functions with one name | nothing beside a number in the name (`selection/names`) | `classes/several-methods`, `generics/static-signatures` |
| default types | nothing | `generics/defaults` |
| types from claims | nothing | `generics/claims` |
| `...xs` as a list of types | nothing: the instance has one input for each | `functions/remaining-arguments`, `generics/matrix-selection` |
| bounds in `typefn`, for a union and for types of numbers | nothing: the instance has the operation of the type that was chosen | `generics/numeric-operators`, `generics/numeric-values`, `code/bounds` |
| `F<_>` | nothing: `F<int32>` is the struct of that type | `generics/kinds`, `generics/type-constructors` |
| `switch` over numbers and texts | nothing: comparisons and branches | `unions/value-cases` |
| `{ ...person, age: 56 }` | nothing: `Unpack` and a literal | `records/literals` |
| `insert`, `...` in a list, `replaceAll` | `emit/list`, `emit/text` | `lists/insert`, `lists/spread` |

## 5. Mistakes in Mojo 1.3.0 and the right form

| Wrong | Right | Why |
| --- | --- | --- |
| `String.with_capacity(n)`, `InlineArray` | `String(capacity_bytes=n)`, `Array[T, N](fill=…)` | names of older versions |
| passing a field of `self` to a `mut self` method of `self` | copy the field to a variable first | two loans of `self` overlap |
| a struct field with `AnyOrigin` | `MutUntrackedOrigin`, or a parameter of the struct | a wildcard origin cannot stand in a field |
| `Copyable & Movable` | `Copyable` | `Copyable` contains `Movable`, and `TrivialRegisterPassable` contains `ImplicitlyCopyable`. Mojo warns, and a warning fails the build of a test. |
| `ImplicitlyCopyable` with an `Array` field and no constructor | `def __init__(out self, *, copy: Self)` by hand | Mojo makes no copy for it |
| `try:` with only a `finally:` whose body leaves, in a function that does not raise | an empty `except` between them (`emit/body`) | Mojo refuses it |
| `_ = x^` for the end of a value that somebody can see | `endvalue(x^)` of `runtime/place` | a loan with a wildcard that is used later keeps `x` alive to that place, also after an assignment to `_` |
| `x^` for a value that Mojo copies like a number | `x` | Mojo warns, and a warning fails the build of a test |
| a call that never returns inside of a `finally` | refuse it (`emit/body`) | the compiler of Mojo ends with a crash |
| a function as a value inside of the functions that it calls | a number, and one function that calls each function directly (`emit/dispatch`, `emit/step`) | Mojo 1.3.0 refuses an address in a circle of functions (P31) |
| a function of the runtime that gives `ref[self]` or `ref[place]` | `ref[Around[origin_of(place).mut]]` | with the exact origin Mojo refuses to move the owner later while a loan with a wildcard lives (P31) |
| `finally` in a function with `deinit self` that uses fields of `self` | a `try` for each step, which keeps the error in `pending` (`emit/ending`) | the fields count as gone there (P31) |
| `_: Which[1]` as an input, `union` as the name of a file | `which: Which[1]`, `arm` | `_` is no name of an input, and `union` is a word of Mojo |
| `lendmut(x) = value` | `lendmut(x)[] = value` | the function gives a pointer |
| moving a slot a second time in one expression, `f(x^, x^)` | a variable for each value (`emit/plan`) | the second read is of a value that is gone |
| `names.find(text) + 1` | `names.find(text).value() + 1` | the result is an `Optional` |
| `MaybeUninit[T]` as a field of a struct that is moved | a move constructor by hand (`runtime/place`) | it is not `Movable` when only `T: Movable` is known |
| `pointer.unsafe_origin_cast[Read]()` from a pointer for change | `unsafe_mut_cast[False]()` before it | the mutability is a part of the type |
| `2 if atomic else 1` as an input of type `UInt32` | `UInt32(2) if atomic else UInt32(1)` | the literals get their type before the input is known. The same holds for `a if x else "text"`. |
| `p[i]` with a pointer | `p[unsafe_offset=i]` | deprecated, and a warning fails the build of a test |
| `match` as a name | `find` | a word of Mojo |
| `groups = search.groups^` when `search` is used later | `swap(a, b)` | a part cannot leave a struct that lives on |
| a value that cannot be copied as `comptime` | a function that makes it, called once (`loop.keep`) | it cannot be used at run time |
| `fs.mojo` beside a folder `fs` | `fs/__init__.mojo` | Mojo finds only one of them |
| `mojo doc` for a single file with `from .other import` | `mojo doc` for the folder with `__init__.mojo`, with `-I` for what it imports | the relative import has no package |
| `-> ref[values] T` for an element of a `List` | `-> ref[values[0]] T` | the elements have an origin of their own |
| `T.MAX`, `StringSpan(text)` as a result with `origin_of(text)` | `T.max`; take `StringSpan[o]` and give it | the bytes of a text have an origin of their own |
| a `with` block that returns inside | a `return` after it as well | Mojo does not see that the block always leaves |
| `Optional` from a `StaticString` constant | `Optional[String](x)` | the type is not found otherwise |
| one C function with two signatures of `external_call` | one signature for the whole program ([part 6](../design/lld/06-libraries.md)) | the second one is refused |
| the address of a buffer given to C as an `Int` | `_ = buffer^` behind the last read | a value ends after its last use, and an `Int` is none |
| `list[i]` in a function that is written out in many places | `unsafe_ptr()[unsafe_offset=i]` after a check | the subscript is about 1,350 lines of LLVM at `-O0`, and this one about 10 |
| `x.at().a = b` after `takefrom(x.at().a)` | `fillplace(x.at().a, b)` | the assignment releases what was moved out |
| a loan of a variable of an inner block that is used behind the block | declare the variable outside, as a `Keep` | Mojo ends a variable with its block, also under a wildcard |
| a name that begins with `__`, except `__init__` and `__deinit__` | the documented name | it changes without notice |

`mojo doc FILE` prints everything that Mojo knows about a module of its library.

## 6. Risks

| Risk | What limits it |
| --- | --- |
| Names of Mojo's library change. Between 1.0.0 and 1.3.0 `alloc`, `InlineArray` and several pointer functions did. | every such name stands in one place: `tree/intrinsic` or the runtime |
| Mojo tightens the rules for wildcard origins. 1.3.0 already warns about closures that capture one. | loans are made only in `runtime/place`, and closures for a library only in `emit/library` |
| The optimizer uses "no overlap" of `mut` inputs in a way that the proof does not cover | rule G4; programs with loans run with `-O0`, `-O3` and the address checker and must give the same output. The address checker alone is not enough (P18, P25). |
| A release or a move gets between a loan and its use, because an operation is written later than in core | rule G3 compares the finished statements with the order of core |
| Mojo's own compiler fails on unusual output, as `mojo doc` did once | output stays plain: no parameters except origins, no nested functions except closures for libraries |
| Compile time: 41,000 lines need 28 to 33 s, and 12 s after a change of one function (P13). The compiler itself, 14 MB of Mojo, needs 232 to 274 s and 8.1 to 9.1 GB with `-O3`. | tests join many cases into one program; `-O3` needs less time and memory than `-O0`, and `--num-threads` limits the memory |
| A finished program needs four shared libraries of Mojo | Whether they can be linked into the program, and what their license allows, has to be read before a release. It does not change the design. |
| `pthread` layout differs on Linux x64 and macOS on Apple silicon | Select the [native mutex and condition layout](../design/lld/05-tasks-and-threads.md) at compile time and exercise both hosts |

## 7. Points for every target

These decisions involve the shared compiler or the libraries.

| Point | Where it is written |
| --- | --- |
| A chain of any length can be released. The release of a type that can contain itself uses no native stack that grows with the depth; order, exactly once and errors are those of nested releases. | here part 3, section 9 |
| `Releasing.group` counts every type, also without a hook. A target leaves out what its platform releases by itself. | part 24 of the specification, section 8 |
| A value that is copied by itself has no release in the plan. In a frame it is a field that is valid from the beginning. | part 24, section 6 |
| Closing a chain of tasks in which each one has the next uses the native stack, because each close runs a body. At a great depth the program ends. | here part 5, section 6; `tsonic-js` has the same case |
| The `owner` of a class constant in `Program.constants()` gives `selection/names` the class for names such as `Math_PI`. | part 0 of the specification, and here part 1, section 6 |
| `fs.ts` and `fs/promises.ts` can each have a native file. The one of `fs.ts` is then `fs/__init__.mojo`. | here part 6, section 8 |
| In phase A the native files of `node-mojo` and `globals-mojo` form packages of Mojo with `__init__.mojo` and relative imports. A state implements `Defaultable`. | here part 6, section 8 |
