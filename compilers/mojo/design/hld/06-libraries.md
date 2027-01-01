# 6. Libraries

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

Discovery (§§1–6) supplies declarations before checking. Emission uses the selected rows of the checked program and writer interface and native bindings.

See [part 6A](06a-boundaries.md) for archives, paths, native handles, foreign calls, scalar operations and address rights.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `reader/tool` | command and Mojo versions, runtime path, package search, `mojo doc` and file digests | reading the answer |
| `reader/installation`, `reader/digest` | finding the installed command and hashing files in Mojo | reading declarations |
| `reader/bytes` | file bytes as a compiler input | package discovery |
| Shared `cli/command/src/package/metadata` | JSON rows from `mojo doc` and Pixi | field meanings |
| `reader/requirements` | native version ranges and a combined `pixi add` remedy for reached Tsonic packages | npm resolution |
| `reader/find` | from a name to a package or a compiled package on the disk | types |
| `reader/document` | what `mojo doc` gives, as rows | meaning |
| `reader/signatures` | the text of a type as a tree | forms |
| `reader/homes` | the names and the ids of the declarations | |
| `reader/native` | the functions and structs of the native files of a package against their declarations | which of them are used |
| `reader/forms` | the form of a type in Tsonic, for inputs and results | which function is chosen |
| `reader/overloads` | what one overload of Mojo is in Tsonic, for each number of inputs and each type of numbers, or why nothing | names, modules |
| `reader/describe` | modules, declarations, facts and omissions | the rules of the checker |
| `reader/standard` | the functions of Mojo's own library that need nothing, for the pinned version | everything about other packages |
| `reader/links` | for each id the function, the conversions and what the call needs | |
| `command/describe`, `command/links` | answer to the shared command, checks against native files and links supplied to the backend | call emission |
| `src/selection/native`, `src/selection/links` | closed signatures and link checking | package discovery |
| `src/emit/adapters/library`, `src/emit/adapters/foreign` | arguments, conversions, wrappers, call and error handler | choosing the overload |

The bootstrap command uses `tool.mjs` and `bytes.mjs`. The native command uses `tool.mojo` and `host/backend/bytes.ts`.
Use ordinary, checked imports for the command's own native services.
For example, the version read on the native host uses this entry.

```mojo
def program() raises -> String:
    return versionof("tsonic-mojo")
```

`host/backend/tool.ts` binds these functions from `./tool.mojo` in the
native package. Each declaration gives its own name, effect and borrowed
inputs. The bootstrap declarations have a JavaScript host and no Mojo
imports. Both native generations use the installed node library, its
globals dependency and the common prelude, as ordinary clients do.

## 2. Finding

Use the target's single `.mojo` source suffix. Shared resolves the source, installation and package identity. Keep each exact Question.uses source, or null for an installed module. Inspect Question.libraries in discovery order. Each Library supplies its installed folder and instance. Check the native requirements of precisely those packages that supplied a module, including two installations with different versions. Keep consumer paths, installation paths and native roots distinct. Never reconstruct this set by parsing a module prefix.

The package's `pixi.toml` lists its native needs under `[dependencies]`.
Use one assignment per line and a quoted version. The supported values
are `*`, an exact dotted numeric version with `==` or `=`, or a comma-separated
list of numeric comparisons with `>=`, `>`, `<=` or `<`. Compare each component
numerically with absent components zero. Unsupported declarations give
a finding naming the package file and line. Never silently disregard them.

After checking the Mojo version, compare the requirements of packages
with a reached Tsonic module against the project's `conda-meta` records.
Inspect each installed version once. Keep unsatisfied requirements in
package and file order, merging bounds for the same name. Report one
MOJO_DEPENDENCY at `tsonic.json`. Give the address of the
[build instructions](https://tsonic.org/handbook/mojo/build/) and finish with the command, for example
`Run pixi add "openssl>=3.5,<4" "icu>=74,<100"`. Run no installer.
A library without `pixi.toml` has no additional native requirements.

Pixi also installs native packages imported directly from Mojo.

- For `acme.text`, search the project’s `.pixi/envs/default/lib/mojo` for `acme/__init__.mojo`, then `acme.mojoc`. Apply the same rule to `std.math`.
- Identify a package by its name, version and a digest of the names and contents of its files in sorted order. Use the checked Mojo version for `std` and the installed `conda-meta` record for another package. Without a record, the version is empty and the instance name has no `@version` suffix. Convert the 64 digest digits with the checked UTF-8 constructor. Propagate conversion failure through the file reader.
- **One version for each name.** An environment of pixi has one version of each package, and every package of a build uses the environment of the application.
- Report a missing environment separately from a missing package. In the second case name the search folder.

### 2.1. Explicit Mojo imports

Follow the module, external and command contracts. For a non-null `Use.source`
group requests by installation and canonical `Use.specifier`. Unite
the requested names before description. Keep a null source on the
installed package path. Never try a package lookup for a file.
Report a missing description at the original use.

Read the checked absolute file in its original directory context
with `mojo doc`, in the project's Mojo environment. Include the
runtime search path just as for a native provider. Keep the input
path and its content identity. Preserve the module's original
directory structure for its own imports. An installed package
and an explicit file both produce the same `DocModule`, overloads,
omissions, argument and failure facts and native links. For direct use of a local file, require the program thread and explicit acknowledgement of the native preconditions. Never inspect
unrelated source files to find a declaration in a named file.

Name the description by the source installation and the canonical
relative file path. The native import path is a different name.
Assign a distinct package root under `tsonic_sources` to each
installation in first-use order and keep its relative Mojo module
path, removing the suffix and a terminal `__init__`. Reject two
different files claiming the same Mojo module. A declaration has
one owner through aliases and re-exports. Keep the input file in
place. Link the source root once for each participating installation,
using the shared output writer and its collision checks. Verify the
root against the checked file. Never substitute a provider folder
or a different file during the change of interfaces.

Exercise two files of the same name in distinct folders, repeated
imports, re-export, calls with and without acknowledgement, an
unsupported overload, and a malformed file. Verify the selected
Mojo imports and run the resulting program.

## 3. Reading

`reader/document` reads the tool’s output for imports and native files. Keep the tool’s message for a failed import. If the tool cannot locate `std`, stop description and give one MOJO_LINK with the instruction to use `pixi run` for the whole project. Keep the application’s search path unchanged.

Run `mojo doc` once per package path, and not at all while the store of the command has the document. The rules of the store are in [Reusing native inspection documents](../../../shared/design/hld/writers.md#reusing-native-inspection-documents). `reader` asks for a document through `Documents`, and `command/inspection` supplies it. Every document depends on the version, the program and the installed packages of the environment, on each Mojo file that an import can find in `lib/mojo`, in the runtime and in the folder of the project, on the files `modular.cfg`, and on the variables whose names start with `MODULAR` or `MOJO`. A compiled package adds itself. A source file adds every Mojo file of its package, and a file outside a package those of its folder. The names of these files are a part of the question, so a file that appears makes another question. The contents alone decide. Without `mojo` in the environment of the project nothing is stored.

The tool gives JSON for a source package and for a compiled `.mojoc` without source. Reading existing JSON is data processing. Asking a tool to create or refresh it can execute third-party code. Use trusted packages and tools. The command does not initialize, restore, build or run the user application. On the small `shapes` package of P16, the runs took about 0.6 s each. The rows give input conventions, parameter bounds, `raises`, conditions, result origins and deprecation information. Resolve the packages for the shared question once, before looking up their members. All its imports share one snapshot of each installed package, including its first read failure. A new question starts with fresh search paths, versions and contents. Never carry names, failures or links from another snapshot. For parent and child imports check one invocation on failure and the same first cause at both uses. A wildcard adds no constraint to the other version bounds in §2.

What it does not have, and what follows:

| Missing | Consequence |
| --- | --- |
| fields and functions whose name begins with `_` | nobody can see whether a struct is only plain data. So a struct of a library is never `value`. |
| the type of an error (`raises Bad` is shown only as `raises`) | the fact is `fails yes`. The text of the error is read when it arrives. |
| a structure for types | `signatures` parses types such as `Span[UInt8, origin_of(self.data)]`. `native` checks loans and `overloads` reads numeric conditions from signatures. Give a reason for omitting a function without a form. |
| whether a function is unsafe | [section 6](#6-facts) |

Read the defining package directly. Section 7 describes how the reader resolves a name imported through its parent.

## 4. Names

- A module of the description is a module of the package: `std.math`.
- Preserve spelling. Escape a reserved Mojo identifier with an underscore.
- Identity includes the installed package instance, defining module, definition and overload. Group descriptions by defining module before giving the answer. Declare the overloads, facts and links there once. A parent exporting the same name passes the group on once by its first declared id. Keep omissions at the requested spelling with distinct ids. Both import orders give the same definition. Distinct definitions remain distinct even with identical displayed signatures. Normalize CRLF and CR when reading condition text.

## 5. Forms

Describe module functions and the owned handles of [§14](06a-boundaries.md#14-path-arguments-and-owned-handles). Leave out other library structs and calls requiring them. A native class with its own rules uses [§8](#8-native-files).

| Mojo | Tsonic |
| --- | --- |
| `Int`, `UInt` | `int64`, `uint64`, as an input for reading, an owned input or a result. They are other types than `Int64` and `UInt64`, so the value is converted, which costs nothing. Behind `mut` and inside another type, such as `List[Int]`, there is no conversion, and the function is left out. |
| `Int8` … `UInt64`, `Float16`, `BFloat16`, `Float32`, `Float64`, `Bool` | the same types |
| `SIMD[dtype, width]` with inferred `DType` and `SIMDLength` | specialize width one to the corresponding scalar. With `dtype.is_floating_point()` use all four floating types, with `dtype.is_integral()` the eight integer types, and without a condition all twelve. For example, `std.math.exp` gives one overload for each floating type. The result has the type of the input. |
| `String` | `string`, without a copy |
| `StringSpan` | `string` as an input for reading: a view of our text. As a result the text is copied at once, so nothing is lent. |
| `Failure` from `tsonic_runtime.fault` in a native file | `Error`. A read input takes `failure: Failure`, an owner takes `var failure: Failure`, and a result gives `Failure`. Keep the text, source place and whether a listener was offered the failure. A nullable owner or result uses `Optional[Failure]`. A nullable read uses `Optional[Pointer[Failure, _]]`. The pointer takes the origin of the failure in the caller as in part 3. No conversion or implicit copy. |
| `Optional[T]` | `T \| null` for a non-nullable `T`. As an input for reading only if `T` is a number or a truth value. For other arms use `owned<T \| null>`: the optional itself may have no address. A native file can take the read loan directly as `Optional[Pointer[T, ImmUnsafeAnyOrigin]]` when the arm is lent by address. |
| `List[T]`, `Array[T, N]` | `T[]`, `T[N]`, without a copy |
| `Span[T, o]` or `ImmSpan[T, o]` for reading, with `o` inferred by `_`, an inferred parameter of type `ImmOrigin`, or `ImmUnsafeAnyOrigin` | `Slice<T>`. A fixed static origin outlives an ordinary loan. A mutable origin would allow writes through a read input. Neither has this form. |
| input without a word, `mut`, `var` | read, `mut<T>`, `owned<T>`. A `var` number or Boolean takes the plain type. The optional and span rules above apply. |
| default value | give each arity from the last required positional input to the full positional list. Skip defaulted keyword-only inputs and omit functions with required keyword-only inputs. |
| `raises` | can fail |
| everything else: other parameters, a loan or a tuple as a result, a function as an input, `*args`, `async`, a condition that is not in this table | left out, with this reason |

For a generic operation outside these forms, a native file selects the type, width, traits and origins for Mojo.

**What a call can mean.** If an input of a function has a type without a form, no value of a program fits it. Its omission says so, and a call that fits another overload is not in doubt: `exp` for complex numbers does not touch `exp(x: float64)`. Every other omission stands in the way of each call of the name.

**Conversions.** Apart from `Int`, `UInt` and `StringSpan` both sides have the same types, so an input is lent or moved, and no code of a library runs for it.

**Asynchronous functions** of Mojo cannot be described: the type of a coroutine is private. Expose typed synchronous operations and register their completion through the common task subscription.

## 6. Facts

| Fact | From |
| --- | --- |
| `fails` | `raises` |
| `writes` | `mut`: `replace` after success, and after an error if the function can fail. Otherwise nothing. |
| `keeps`, `escapes` | the origins in the signature. A loan can go only where its origin stands. The types of section 5 have an origin only in an input, so nothing is kept and nothing escapes. |
| `requires` | below |
| `thread` | Installed libraries use `program` unless pinned evidence establishes `any`. A source file supplies no thread fact from its signature. A binding states its own guarantee. |
| `ends`, `reenters` | not stated, so they have their careful values |

Read the selected external rules under §7.

**Guarantee.** "A loan goes only where its origin stands" is the guarantee of Mojo for code without unsafe parts. Mojo does not mark unsafe code in a signature unless its name says so. A library that breaks its own signature is outside of what can be proved, as with every description. The guarantee is about where a loan goes. It says nothing about `requires`, about threads, or about whether two inputs may overlap.

**Thread of a scalar computation.** The Mojo signature alone gives
no thread guarantee. In `reader/standard.ts` record the pure
numeric functions of the pinned `std.math` by defining module and
complete documented signature. Use the source of the matching
version to establish that only the arguments, local values, constants
and thread-independent arithmetic helpers or intrinsics take part.
Share a signature pattern only within a closed list of exact names.
Include the scalar specializations of the numeric vector operations
and the fixed integer operations. Exclude pointer and span operations,
arbitrary trait implementations, methods and unrecognized overloads.
Do not infer purity from a name, an import path or scalar types.

Carry this fact with the selected overload through `reader/describe`.
`command/describe` supplies `any` for that row. The same definition
found through its public module or its defining module gives the same
answer. An unrecognized version, module or signature gives `program`,
including all of `std.os`. This fact does not discharge `requires`,
change `fails`, or admit a device call. Test the two import paths,
different signatures and versions, and an operating system function.
A worker using the reviewed description must still acknowledge a
precondition when present.

**Who states that a call needs nothing.** There are two sources, and no setting in `tsonic.json` that trusts a package.

1. The author states the contract in `attr(native(…))` on the declaration. Shared LLD 14 §4 checks that evidence before a writer can use it.
2. **The list of this target for Mojo's own library**, `reader/standard`. It says what is allowed. It holds only for the pinned version, and with another version of Mojo it states nothing. A function gets a row if both are true:
   - Each row names the defining module, the exact signature and the sentence in the documentation that states the checked condition or result. The rows cover `atol`, `atof`, `b16decode`, `b64decode` and the equal-width scalar form of `bitcast` (§19).
   - A test calls it at its limits, with `-O0`, with `-O3`, and with `-O3 -D ASSERT=none`. All three give the documented result.

A user can disable Mojo assertions, so a guarantee that depends on them cannot justify admission to the list. P20 compares the following operations.

| Call | `-O3` | `-O3 -D ASSERT=none` |
| --- | --- | --- |
| `list[5]`, `list[-1]`, `span[5]`, `array[5]` of three elements, `text[byte=9]` | ends the program | reads other memory |
| `list[1:9]`, `pop` of an empty list | ends the program | goes on without a message; the part has the length 8 |
| `value()` of an empty `Optional` | ends the program | ends the program |
| `atof("no")` | raises an error | raises an error |
| smallest `Int` `//` -1, `1 << 64`, `factorial(25)` | an arbitrary number | an arbitrary number |

Leave container subscripts off the list. A result observed in a probe, such as `nan` for `sqrt(-1)`, does not establish a documented guarantee. That call needs an acknowledgement or a native file with rules. The language and its runtime check operations on Tsonic lists, texts and numbers.

**Every other call is acknowledged** by the program. The text of the condition is made from the row of `mojo doc`:

    acme.text.pad(text: String, width: Int) -> String, 1.4.2: Mojo does not state whether this call is safe.
    Its documentation says: "Pads a text. The width must not be negative." By unsafe you state for these inputs
    that the call uses only memory that it may use, that the library keeps no input after it has returned,
    and that its result may end at any later time.

- The first line gives the defining module, printed signature and version if known.
- Quote the summary and description when present, trimming outer space and replacing each CRLF, CR or LF with one space. Test decoded control characters separately from condition formatting.
- The rest follows from the signature.
- It replaces only the missing evidence about memory. Where a loan goes, whether inputs overlap and threads need their own statement. A function with such a condition is no function value.

### Conditions on Tsonic code

The checker handles source conditions. Emission adds no inferred precondition or second test.

## 7. Links and calls

Pass a pointer to a live local directly to a synchronous native output parameter of the matching type. Pass the buffer extent in the unit required by the callee. Expose only the initialized prefix after checking the result. If a callback can outlive the call, keep its owner alive until the last callback. Never replace a checked length or a retained owner with an origin cast.

Native links record whether the implementation raises. Only the checked
effect can supply an executor loan. No prefix argument may smuggle in
a loop or package state. A fixture owns its counters and saved callbacks
and ends them at the end of the case. A native task uses the same
`Task[T]` carrier and selected frame as any other producer.

Keep the receiver distinct from numbered arguments before adding a selected executor loan. For `h.update(xs)` use the checked effects on h and xs on their own normal and failure edges. A failed call can have written xs. A callback can reenter. End exclusive access to library state before that callback. Use the same thread's loop to find the retained state on the next call. Do not count hidden operands as arguments of the source.

For `edit(xs.slice(i,j))` a synchronous nonretaining binding can receive a span of the live interval. Match its access and origin. A retained foreign buffer must preserve its specified extent, identity, mutations and lifetime even with spare capacity. Do not copy a view whose writes the caller must observe. A transfer such as `take(move(xs))` gives the binding the storage once by `take(xs^)`. Use the retained flag in the applicable ParameterRule. If a required guarantee cannot be established the binding does not match.

Use the `Supply` over selected closed applications in first provider-use order. Read `at` and `repeated` per position. Keep the first demand positions for external types and functions in OutputOrder. Pass the same order from selection through command discovery and emission. Resolve the file relative to the declaration. Stop at the first missing, duplicate or incompatible provider and report `MOJO_LINK` at its demanding use. Keep declaration sites for the public field check. Use the supplied applied owner, overload, signature, `constructs` and external id. Never change a mode.

| Row | Native obligation |
| --- | --- |
| Effects | Match mayFail to entry, executionMayFail to the result or request and closeMayFail to the end. Preserve a possible effect when unknown. Respect returns, independence, preconditions, unsupported reasons and device roles. |
| ParameterRule | Match receiver and inputs separately. Use normalWrite and failureWrite on their own paths. None permits no writes, Contents requires preserving the storage identity, Replace permits replacement. Honor retained and plain independently. |
| Condition and AllowedValue | Use the checked AboveMinimum or Residual condition. Match provider constraints on Text, Number by decimal text or Truth. These are declaration checks, never extra program branches. |
| CallRule | Apply the supplied rule to the indicated input or numbered place. Match stated, later, overlapping, refusal and kernel uses to a capable provider. Absence gives no additional promise. |
| ResultOrigin | Preserve Leaf, Common and Subtree paths at their stated extent and input depth. Use the separate receiver numbering of the `ResultOrigin`. Keep the actual loan or carried right. |

**One positional match.** Apply §5 to each selected application. Skip defaulted keyword-only inputs. Reject required ones and positional attempts to fill one. For a described import prefer the identical form over a conversion and publish each input form once in declaration order. For a native implementation require a single match as in §8. Check modes, result, constraints, effects, executor demand and callbacks. Preserve provider identity across reexports.

**Where a name is.** A program writes `std.math`, and the function is in `std.math.math`. `mojo doc` does not say which names a package passes on. So a name is looked for in the module itself, then in the modules directly inside. If several of these have it, it is left out. The output imports it from the module that defines it.

**Errors.** Enter the native handler after argument preparation. Forward `Failure` with origin and notification state. Otherwise use `fromnative` at arrival for the foreign results. Use the message when available. Only for a messageless error use the compile-time Mojo type name, as for a native `Opaque` with no payload.

    var value: Int64
    try:
        value = Int64(atol(StringSpan(text)))
    except error:
        raise fromnative(error^, "main.ts:3:9")

## 8. Native files

For the JavaScript build of the Mojo command, pass each authored
module as source bytes with its auto imports and `named: null`.
Native contracts live in the source. Only the programmatic reader
supplies named rows. The host table supplies implementations.
For the command host, use the process module for both platform
and architecture. Select Linux on x64 and macOS on arm64.
Leave any other pair without a selected system.

For a native source file with one public overload, project the
following signatures for binding under the external contract. Supply native
shape and failure evidence only. The authored declaration owns
the thread and safety contract. The import by itself grants neither.

* For a fixed integer word, resolve the standard Mojo Pointer by
  declaration path. Use the reader’s wholeNumbers list and homes.has
  for both scalar and element names. Keep width and sign. Refer once per module
  to the shared `pointer.Pointer` role. A pointer parameter may have
  mutable or immutable untracked origin. Mojo can narrow a mutable
  pointer to read-only at the call. A returned pointer must have
  mutable untracked origin. Refuse tracked or unknown origins.
  Preserve the pointer itself across this boundary.
* For one explicit AnyType parameter, no input and a UInt64 result,
  project a Plain type parameter. Require exactly one closed actual
  and emit that type as the explicit Mojo argument. No input or
  result occurrence identifies the actual type of a layout query.
  Exclude default parameters, extra constraints and async forms.
* Bind the exact input with its checked access. Preserve legal Mojo identifiers without interpreting a library parameter name.

Use the selected source or explicit binding of a declaration. Resolve a module and a symbol by identity.

- **Explicit files.** Import a stand-alone `.mojo` file through its source root under `tsonic_sources` as in §2.1. A file need not have a package initializer. Keep existing initializers and neighboring imports in place. Installed Mojo packages follow §2.
- When passing an address to foreign code, keep the pointer typed for as long as possible. Converting it to an integer loses its origin. If the call needs an integer address, including inside an argument array, keep its owner alive through the call with an explicit use after it. A foreign call that retains an address needs a corresponding owner for the entire retention period.
- Resolve the exact reader import, including the package initializer for a package. A file and a package cannot supply the same selected module.
- Run `mojo doc` once per demanded explicit file with the runtime search path. Shared reports a missing file at its import with LINK07. Check selected signatures only. Match repeated type parameters consistently across all inputs.
- **Bounds of a function.** Link the implementation once per declaration. Match its native signature at each closed use. Where a native type parameter first occurs, record the input and the path through its type arguments. For example, `List[T]` binds `T` at element zero of that type, regardless of the order of the parameters in the two declarations. For a parameter that Mojo requires on the call, keep the same path and its position among the explicit parameters. Use the closed type there even when the first occurrence is in the result. A callback parameter follows the callback rule below. Before emission check the documented bounds against the chosen representation with the same trait table as for classes. A loan uses the type of its place. A value with a planned release can pass through a `Movable` parameter, but a destructor cannot perform its plan. Reject a missing trait with MOJO_LINK at the use, naming the argument and trait. Read the terminal of each binding path from shared TypeContents. Refuse an invalid path at the demanding use.
- **One implementation.** For an authored binding, shared selects the shape by kind and formal count, including a required executor in the last slot. Never pick the first of several matching shapes. A typed description retains its own overloads. Skip asynchronous Mojo implementations. Accept `ref` for a read input and `deinit` for a consumed one. For a single match, `raises` is allowed only if the declaration can fail.
- The provider states the behavior on the declaration in `render.ts`.
  The shared reader binds each marker to the following declaration,
  including each overload. It binds input facts by parameter name.
  Keep receiver facts on the operation. Use member selectors on a
  class and express trusted type capabilities with `implements`.

  ```ts
  import { attr, native } from "lang:attributes";
  attr(native({ fails: false, thread: "program", requires: "nothing" }),
      { pixels: native({ escapes: "no" }) });
  export declare function draw(pixels: uint8[]): void;
  ```

  When packaging the compiler, pass the
  complete selected source to shared. The implementation table maps
  host modules to native files only. No build helper reads the marker,
  synthesizes facts from it or adds a default permission. The Mojo
  reader may describe modules supplied by Mojo. A described declaration
  and an authored declaration each have one supplier of evidence.

  Read `external(id)` for the admitted contract, receiver, signature
  and closed arguments. The shared command checks archive declarations
  against the package, even on unused operations. Resolve a machine
  library and symbol only for reached requests on the selected system.
  Exercise native calls, changes of contract, callbacks and the compiler
  build through this same source path.
- Use ordinary Mojo types under §5. The package owns any native state. Keep its selected class or handle alive through the complete call. For a later answer preserve the checked task and callback contract of [part 5](05-tasks-and-threads.md).
- A native result `Sequence<T>` is `NativeSequence[T](source^)` from `tsonic_runtime.producer`. The source implements `Producer` with `comptime Item = T`, `next(mut self) raises Failure -> Optional[Self.Item]` and `close(deinit self, started: Bool) raises Failure`. Before the first request, close receives false. A native class with a checked hook runs that hook before native destruction, also on failure. Pass the owned native value and its checked hook to a typed runtime function in `runtime/async/frame`. It lends the value to the hook with the loop if needed. Mojo destroys the value after that call.
- Pass the declared inputs in order. Supply the caller executor only for `Invocation.requiresExecutor`, in the last slot after all declared arguments. This includes a zero-argument function. No target-created state slot participates in overload selection.
- A native input for `mut<Slice<T>>` takes a span in a binding for reading. Only its elements can change. Write `MutSpan[T, _]`, `MutSpan[T, MutUnsafeAnyOrigin]` or `Span[T, MutUnsafeAnyOrigin]`. Mojo 1.3.0 documents the first as `MutSpan[T]`. The mutable alias fixes the element access even when the origin is inferred. A named inferred parameter of type `MutOrigin` supplies the same mutable access. For reading use the origins of section 5. Mojo documents an inferred `_` without the origin argument. Plain `Span[T, _]` is for reading only. Reject a mutable binding or an immutable element origin for a mutable slice, and reject a mutable element origin for a read-only slice.
- **C functions.** Mojo takes one declaration of a C function for a whole program and refuses a second one with other types. So a native file that uses `external_call` passes the same types as Mojo's own library does: a pointer where the function has a pointer, and `Int` for the results of `opendir`, `readdir`, `realpath` and `getcwd`.
- A slice result is a span by value. Its origin carries the loan of the elements. Match a read or mutable span with the same origin rules as an input. A loan of another place uses the reference convention.
- For a direct loan read the root providers from the result binding. Translate the receiver to self and each parameter to its actual Mojo argument after the hidden inputs. Mojo checks a tracked `ref[first]` against that argument’s origin. A projection such as `ref[self.items[0]]` still borrows self. Require the named root to be permitted. Refuse `ref[second]` for a loan of first even if both types match. Refuse an untracked or undecipherable reference. Check both orders with two equal-typed inputs.
- For a span returned under a named origin require its input to carry that same origin. A raw pointer view with an unsafe span origin gives no such proof. Its explicit native contract must supply the result source and the acknowledged lifetime condition or the selected device read role (§7). The span still has to match element access. Never infer a source from element type or from a native name.
- `Executor.enter` takes a function without inputs. Its generated `Entry` calls the function and ends its captures afterwards, also when the call raises. A function that is called once ends its own captures in the call, so its `Entry` only calls it and releases nothing. The job of a thread follows the same rule: `run` calls it and releases nothing, and only a job that never ran ends its captures in `__deinit__`.
- Written provider rules supply guarantees the signature cannot express. Entry failure is an upper bound. A native function, method or constructor without `raises` has no entry failure. With `raises`, convert the actual error at the call. A native sequence producer owns next and consuming close. Retaining a callback beyond the call requires an owned callback input and its consuming end. Its provider rules govern timing and overlap. A borrowed method argument or a non-owning callable gives no right to retain it.
- A closed `comptime<uint32>` argument of a native class corresponds to an `Int` parameter. Use its decimal value in the matched signature and as a numeric parameter in the printed type, including on a constructor. Reject an argument of a different domain at the bound. On host and device use constructs() for an external and Constructor(receiver) for a body. Apply the given closed result type.
- **Authored bindings.** Supply one identity per unambiguous combination of exported name, owner, member kind and formal count alongside the typed description. Keep the exported type name even if its local declaration needs a different spelling. The two ids share the same implementation. Shared chooses the identity at an authored binding and the typed contract at a direct use. Emit the class first, with count zero. Count defaults and the executor, exclude self and the constructor output. Preserve the exact native method name in the link. The authored contract supplies types, origins, capabilities and effects. Keep the documented position behind the binding id. At each selected closed use, compare that one implementation with the native ABI of the checked declaration. Report a mismatch at the first demand. Do not search other overloads or infer effects. Use a typed description for direct uses.
- **Source handles.** For direct use of an opaque, implicitly copyable struct, preserve ordered Movable parameters and Self. Use the tool’s trait paths for implicit copy and identity. Map consuming arguments to `owned`, `ref[self]` to a receiver loan and `__init__` to a constructor. A generic return type alone cannot prove independent storage. Only an authored contract can specify that transfer.
- **Stored loans in a declared class.** After the ordinary arguments, a bound native struct takes one `ImmOrigin` for its declared read loans and one `MutOrigin` for its declared mutable loans, in that order. Omit a mode with no such field. A private field counts. These origins belong to the representation. They introduce no source type argument or trait requirement. Check the origin of a returned loan against its declared providers and preserve the origin in every emitted application.
- **A declared class** maps to the bound native struct. Read the class and the constructor decision from the shared external operation. The link id is opaque. Its constructor is `__init__`, and its methods are methods of the struct. Its type parameters correspond by position to the parameters of the declaration. The compiler writes the selected arguments on both the type and the constructor. It checks the bounds in `mojo doc` at the use, using the documented traits of a native struct when that struct is an argument, with MOJO_LINK naming the argument and the trait when they do not agree. A checked handle is an alias. Its destruction does not destroy its type arguments. The authored owner retains their end obligations. For each argument of a native owner read the shared storage fact. Only a stored argument requires automatic destruction by this owner. Report MOJO_LINK at that use if the argument needs a program end. Exposed, pending and absent arguments do not transfer that obligation. Mark an unused type parameter absent in the reader. A native handle, a text, a list of numbers or a class of these fields can be an argument when the Mojo destructor does the whole job. This holds through containers. `Box<Key[]>` is possible with a native handle `Key`. A hook such as `@drop` on `Held` rules out both `Box<Held>` and `Box<Held[]>`. A function with an owned capture and a task also need the release plan of the program. Keep its ownership in Tsonic, because a native destructor has no loop or release plan. A method may have its own parameters in addition to those of the struct. Run the native destructor at the planned end ([part 3](03-loans-and-releases.md#7-releases)).

**Public fields.** For each public field of a declared class, the native
struct must document a field of the same name and native type. Bind the
struct parameters to the closed class arguments as for its methods. Check
even a field the program does not read. Report a missing or incompatible
field with MOJO_LINK at its declaration. Read `Field.restricted` independently
of the `readonly` flag. A private field describes implementation storage and
imposes no public field requirement. Extra native fields are allowed.

**Identity of handles.** A native struct for a handle with the `identity` fact conforms to Mojo `Identifiable`. The command checks that trait in the documentation of the struct and reports MOJO_LINK at the class when it is missing. The output compares the handle values with `is` or `is not`. Ordinary loans still compare addresses.

**Program types.** Use a target source, for example `boundary.mojo.ts`, when a native file cannot name a type in the declaration. A function result, a list of functions as an input, or a result whose record belongs to the program gives MOJO_LINK at its first demanding use. In the target source return the function, traverse the list or construct the record in Tsonic. Declare as native only the operations that use types the native file can name. A generic operation may pass its type argument through without naming a concrete program type. This includes a type inferred from a class input. Match it by closed identity and check its bounds. A target-supplied executor adds a native argument only. The result stays at the source input count in every bound path.

**Native callbacks.** A checked receiver executor uses the consuming Entry contract. A fresh executor or receiver-bound worker uses Transfer. For an owned, deferred, single-use cleanup with no arguments or result, the documented `tsonic_runtime.task.Transfer` bound selects the same consuming adapter without a fresh launch. Verify these bounds separately from ordinary callback traits. Link an inferred callback by the documented path of its trait and its single synchronous invoke method. For a relative import read the defining module at that path in the source package. Reuse its document throughout the description and record the input. Preserve the
same input position and declaring module on a binding with no direct
source form. The callback type and lifetime come from the checked input.
Read the exact method identities, receiver, input modes, result and trait bounds at this binding. Keep the invocation and consuming end separate. [Part 4 §6](04-functions.md#6-function-values) governs typed recursive entries and [part 5 §14](05-tasks-and-threads.md#14-bounded-library-calls) governs Fresh and Receiver. Match each bound to the written parameter before adding a receiver. Do not add retention, callback or write facts to a bounded input. Reject incomplete supplier evidence at the use. A native function can register another function of the same type during a call or release. Keep no mutable service loan across reentry. Preserve every capture until its own end.

**Files for a target.** `name.mojo.ts` is the form of the module `name` for this target, and it can import every Mojo package, also `std`. The shared command chooses it, and nothing of the choice reaches the reader or the backend.

### Vectors, storage and addresses

These are provider examples. Match them by their closed external bindings. No module name grants a native operation or extra access.

- [`@tsonic/simd`](../../../../libs/packages/simd/design/LLD.md)
  supplies `Vector` and `Mask` on the CPU. `gpu:core` exports the same types.
  `vector.mojo` uses exactly the requested number of elements, with scalar
  alignment. It operates on power-of-two SIMD blocks and handles the tail
  without reading padding. Keep the checks and reduction order of the
  library. A CPU import needs no GPU provider.
- [`@tsonic/memory`](../../../../libs/packages/memory/design/LLD.md)
  uses `List[T](unsafe_uninit_length=…)` or `Array[T, N](uninitialized=True)`.
  The element type must be `Plain`. The caller must initialize each element
  before reading, copying or exposing it, even when the allocation happens to contain zeros. Preserve the same element type and fixed extent as in part 2. Zero is valid. On a failed fill free the storage without reading unwritten elements.
- `@tsonic/pointers` wraps a native pointer with an untracked mutable origin.
  An offset counts elements. A read or write transfers a complete element.
  There is no length to check, even with `--test`. The caller keeps the
  original storage live and stationary. The owning list and box hold a
  reading loan of the allocator through release. Only their initialized
  storage can be exposed by a checked view.

## 9. Library iteration

A library iterator is an ordinary selected advance call and a test of the returned optional. A native producer uses the same selected sequence protocol as [part 5](05-tasks-and-threads.md#7-sequences).

## 10. Selected operations

Only the representation operations in [the shared boundary table](../../../shared/design/hld/writers.md) have intrinsic native handling. Read the checked discriminant of the exact closed type or external id. Use one implementation per selected declaration and domain, in first-use order, including calls through values. Never request an ordinary companion for a representation operation. Reject duplicate, unknown or missing implementations at the source use.

- Device and vector operations follow [part 9](09-kernels.md) and the selected vector width. Unfilled lists and arrays preserve the memory contract initialization proof.
- [Part 6A](06a-boundaries.md#raw-addresses) owns raw addresses. A native allocator or a slice from a pointer is a regular linked call with its stated origins.
- Both suspension overloads and package delivery of detached failures follow part 5. Host and claim preserve error identity and exclusive offer state under part 4 §11. Native failure detail and terminal damage are ordinary selected calls. A nonreturning call has no successor.
- Resolve `target.linux` once on the selected system, using CompilationTarget.is_linux() for multi-system output. Do not introduce hidden state, a failure edge or dependency on an inactive branch.

All package scheduling, process storage, locks, timers, thread entry, diagnostics and I/O follow their ordinary links and checked bodies. Preserve concrete argument and result origins, retention, failure and handoff even when two declarations have identical native representations.

## 11. Functions of the interface

**Backend.** Pass Program, native bindings and ordered entry choices to emission.

1. Pass application or library choices unchanged to shared `select` (part 1 §8).
2. Catalog queries give ids and signatures to the embedding caller. Supply class bindings by id. Do not use catalog enumeration as output demand. Test an unused declaration without a file and two missing files used in opposite orders. Only the first call gets the finding. Bind selected uses as in section 7.
3. For each function call `linkFunction(options, id, module, owner, name)`. The module is a dotted name and the owner is a struct name or the empty text. On the same options, `linkValue` appends the next conversion for this function, one per input in order and then the result. Use `""` for identity or `Int`, `UInt`, `StringSpan` as in section 5. Record the native failure bound and match the supplied executor evidence. `linkCallback(options, input, module, trait)` identifies the native trait of a function input by its zero-based position. A repeated callback position or an invalid parameter path gives MOJO_LINK at the use during emission. Finish these calls before starting the next function. For each closed signature, `linkParameter(options, site, input, path, trait)` supplies a bound. For a parameter to be written on the call, `linkExplicit(options, site, ordinal)` associates the last such bound with the zero-based explicit parameter position. The site is the position in `externals(program)`. Both input and type argument positions in the path are zero-based. The position after the inputs denotes the result.
4. `emitMojo(program, options)` returns generated files and a manifest, or a diagnostic as in HLD §5. Locate a source failure with site and position. Include the runtime as in part 1.

**Reader.** `command/describe` receives a shared `Question` and fills its `Answer` from `reader/describe`. The shared command translates the answer into the calls in the [frontend guide](https://github.com/tsoniclang/tsonic/blob/main/docs/guide/frontend.md).

| Field or call | Responsibility |
| --- | --- |
| `Question.uses` | group by requester, instance, specifier and exact source. Preserve the requested names. |
| `Question.libraries` | inspect installed native requirements in module discovery order under §2 |
| `Question.folder`, `library`, `members` | project root, library mode and the requested member names |
| `module`, `found`, `missing` | describe each resolved module, then give the instance or failure for each use |
| `item` | the id from [section 4](#4-names), name, native name and Tsonic declaration |
| `requires`, `thread` | the condition or `nothing`, and the independently determined thread from §6 |
| `fact` | `fails` on the function and `keeps` and `escapes` on each input |
| `writes` | each `mut` input |
| `omitCall`, `omit` | when an input cannot be represented, give the input count with empty alternatives translated to `never`. Otherwise report the omitted name. Both forms include the reason. |
| Authored declarations | shared binds the marker in the source before signature checking |

**Example.** For `import { atol, exp } from "app.numbers"`, these two native functions yield six signatures below.

    def atol(str_slice: StringSpan, base: Int = 10) raises -> Int
    def exp[dtype: DType, width: SIMDLength, //](x: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_floating_point()

    export declare function atol(str_slice: string): int64;               // Int64(atol(StringSpan(str_slice)))
    export declare function atol(str_slice: string, base: int64): int64;  // Int64(atol(StringSpan(str_slice), Int(base)))
    export declare function exp(x: float16): float16;
    export declare function exp(x: bfloat16): bfloat16;
    export declare function exp(x: float32): float32;
    export declare function exp(x: float64): float64;

`atol` can fail. `exp` cannot. Both require the program thread and acknowledgement.

## 12. Tests

| Proof | Group |
| --- | --- |
| calls of the positional, numeric, text, span, list and optional forms in `acme`, with separate declaration and refusal cases for the rest of section 5 | libraries |
| check the documented results and errors of each `standard` row at its limits in all three builds. Each refusal must raise an error. | libraries |
| the shared compiler must accept every declaration the reader makes for `std`. Import every documented function name of every module in the installed package. Only LINK10 at the imported name is permitted. | libraries |
| two implementations in either order with an executor requirement, a native file with a wrong convention, type or `raises`, one that is missing, and a folder without `__init__.mojo` | command |
| native files: a failure, a result that comes later, a state between two calls, a class with a constructor and methods, `fs.ts` beside `fs/promises.ts` | command |
| a native Deque retaining a numbered owner with a hook after a pop, or a sequence whose close can fail. Require MOJO_LINK at the use and no output in both cases. | lifetimes |
| an installed npm package of Tsonic with its own native files, missing and incompatible native versions together, and only the reached dependencies | command |
