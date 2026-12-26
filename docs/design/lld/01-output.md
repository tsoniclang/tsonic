# 1. Output

From `Program` to the files that `cargo build` reads: `src/tree`, `src/printer`, `src/runtime`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure

Each folder holds at most 20 units directly, preferably 15. A source, native implementation, rules and expectations with the same stem form one unit. Subfolders and public library entry files, one per public module name, do not count. All private helpers count. The same limit applies to tests, scripts and the native platform. Files have at most 600 lines, and 500 are preferred. Functions have at most five explicit inputs and span at most 60 lines.

This is the complete list. `test/architecture/structure.test.mjs` compares it with the disk in both directions. Directories and files are added with their slices. The test requires every implemented file and rejects unlisted additions. Remove the planned mark as each file lands. The [slices of the work](../../work.md) say when each one comes, and the commit that adds a file changes this list if the file turns out otherwise. The test folders follow part 8. Generated output and package contents have their own inventories below.

    src/
      index.ts                what a caller of the backend can use (not written yet)
      tree/                   Rust as data
        binding.ts            bindings: a wanted name, or none (not written yet)
        block.ts              the statements of a block (not written yet)
        expression.ts         expressions (not written yet)
        intrinsic.ts          names of Rust and its library that generated code uses (not written yet)
        item.ts               items of a module: use, struct, enum, trait, impl, function, constant, static (not written yet)
        literal.ts            numbers, texts, truth values (not written yet)
        operator.ts           operators (not written yet)
        precedence.ts         binding strength (not written yet)
        routine.ts            inputs, result, error, body, whether it is async (not written yet)
        rows.ts               rows of one type with lists of them (not written yet)
        run.ts                a list in the pool of one row type (not written yet)
        shader.ts             typed shader rows and bindings (not written yet)
        statement.ts          statements (not written yet)
        tree.ts               one output module (not written yet)
        type.ts               types of Rust (not written yet)
      printer/                the only place that produces text
        code.ts               expressions and functions (not written yet)
        enum.ts               enums, their loans and the functions for their arms (not written yet)
        module.ts             the use lines and the order of the items (not written yet)
        names.ts              the final name of each binding (not written yet)
        numbers.ts            numeric literals (not written yet)
        statement.ts          statements, with the labels of blocks and loops (not written yet)
        shader.ts             WGSL source and positions (not written yet)
        strength.ts           where parentheses are needed (not written yet)
        struct.ts             structs, traits and their impl blocks (not written yet)
        types.ts              types (not written yet)
        words.ts              reserved words, identifiers with r#, quoting (not written yet)
        writer.ts             the growing text with its indentation (not written yet)
      runtime/                the crate tsonic_runtime
        Cargo.toml            its name, version and the one crate that it needs, libc
        lib.rs                the modules, and the names that native files use (not written yet)
        catalog.ts            the list of all functions and types of the runtime (not written yet)
        fault.rs              the error of the language (not written yet)
        async/                tasks, the loop and threads
          events.rs             the two hooks of the first thread (not written yet)
          inbox.rs              what arrives from other threads, and the lock (not written yet)
          poller.rs             waiting for descriptors (not written yet)
          pool.rs               the threads for blocking work (not written yet)
          sequence.rs           sequences and async sequences (not written yet)
          start.rs              an entry from its call to the exit code (not written yet)
          task.rs               the block of a task: start, wake, result, close (not written yet)
          times.rs              the times that are waited for (not written yet)
          turns.rs              the loop of a thread (not written yet)
          wait.rs               what a native file can wait for (not written yet)
        collections/          lists, slices and maps
          list.rs               what a list needs beside Vec (not written yet)
          map.rs                the map and the set in the order of their keys (not written yet)
          slice.rs              parts of a list (not written yet)
        numbers/              numbers and conversions
          number.rs             conversions, checked arithmetic, powers (not written yet)
          number_text.rs        numbers as text, and back (not written yet)
          small.rs              binary16 and bfloat16 bit operations, rounding and conversions (not written yet)
        sharing/              shared ownership and locking
          block.rs              a block with one owner (not written yet)
          count.rs              the two counts of a block with several owners (not written yet)
          mutex.rs              lock and guard (not written yet)
          releases.rs           the list of a release by steps (not written yet)
          shared.rs             Shared and Weak (not written yet)
        storage/              addresses and representation
          function.rs           function values (not written yet)
          guard.rs              a call into a crate, whose panic ends the program (not written yet)
          place.rs              the address inside of an Option, elements without a second check, taking and filling a place (not written yet)
          space.rs              a variable that Rust does not follow (not written yet)
          unknown.rs            values of a library without a type (not written yet)
        text/                 text and patterns
          pattern/
            pattern.rs          RegExp, Match and their operations (not written yet)
            create.rs           new RegExp (not written yet)
            matches.rs          the sequence of findAll (not written yet)
            search.rs           the search of a pattern in a text (not written yet)
            steps.rs            from the text of a pattern to its steps (not written yet)
          position.rs           places in a text (not written yet)
          split.rs              split, join, replaceAll (not written yet)
          text.rs               the form of a text, copies, comparison, extension in place (not written yet)
          unicode.rs            tables of Unicode 17.0 (not written yet)
          words.rs              trim, upper, lower, counts, bytes, characters (not written yet)
      layout/                 how values and loans are represented
        box.ts                types that contain themselves, and which arm of a union is in a block (not written yet)
        class.ts              the struct of a class or a record: fields, what is derived (not written yet)
        constant.ts           where a constant is (not written yet)
        device.ts             storage sizes and offsets of device values (not written yet)
        environment.ts        the environment of each closure: in the frame or in a block (not written yet)
        layout.ts             the answers of all files (not written yet)
        loan.ts               the form of each loan, and which types contain one (not written yet)
        raising.ts            which operations and bodies can end with an error (not written yet)
        release.ts            which types Rust releases by itself (not written yet)
        shape.ts              the type of Rust for a closed type (not written yet)
        size.ts               which inputs of an async function go down as an address (not written yet)
        step.ts               which types are released by steps (not written yet)
        thread.ts             how the owners of a Shared are counted (not written yet)
        union.ts              when a union is an Option, and the arms of its enum (not written yet)
        view.ts               the classes behind each interface (not written yet)
      selection/              what is emitted, into which file, under which name
        arguments.ts          native class arguments, release plans and bounds at the use (not written yet)
        closures.ts           the names of the arrows and of their environments (not written yet)
        constructors.ts       which functions are constructors, and of which struct (not written yet)
        exports.ts            the functions that a caller of the output can use (not written yet)
        kernels.ts            selections of host and device instances and native limits (not written yet)
        links.ts              external operations and what implements them (not written yet)
        modules.ts            which module becomes which file, and its name in the crate (not written yet)
        names.ts              the name of each function and constant in its module or class (not written yet)
        native.ts             native files and how the output names them (not written yet)
        options.ts            what the caller selects (not written yet)
        structs.ts            which classes, records, unions and function types the output has, and in which file (not written yet)
        taken.ts              the names that are taken in several places (not written yet)
      emit/                   from operations to the tree
        body.ts               one body, operation by operation (not written yet)
        module.ts             one output module (not written yet)
        routine.ts            the function of a body (not written yet)
        adapters/             calling the runtime and native code
          apply.ts              calls of functions of the runtime (not written yet)
          callback.ts           ordinary native callback, with the selected Fn bound (not written yet)
          foreign.ts            the call of a function of a library, with its conversions (not written yet)
          kernel.ts             submissions and the values of captures (not written yet)
          plain.ts              a declared function or a native one as a function value (not written yet)
        control/              control flow and suspension
          control.ts            branches and loops (not written yet)
          finalizer.ts          the ways through a finalizer, and how they go on behind it (not written yet)
          jump.ts               ways out of a loop, a block and a function, with their labels (not written yet)
          part.ts               a complete block with the value that it ends with (not written yet)
          scope.ts              which releases belong to each way out (not written yet)
          suspend.ts            waits, items, and requests of a sequence (not written yet)
        device/               shader emission
          body.ts               statements and control, entry and calls (not written yet)
          value.ts              operations on operands (not written yet)
          place.ts              checked places and fault recording (not written yet)
          link.ts               native and static links (not written yet)
        frame/                the state of the writer for one body
          expression.ts         short names for making rows of the tree (not written yet)
          frame.ts              the state of one body: names, open expressions, statements (not written yet)
          link.ts               names from other modules, and the use lines they need (not written yet)
          source.ts             the body that is translated, with the answers about its slots (not written yet)
        operations/           operations of the checked body
          build.ts              classes, records, absence (not written yet)
          call.ts               calls: inputs, results, errors (not written yet)
          closure.ts            function values and calls of them (not written yet)
          compute.ts            arithmetic, comparisons and tests as an operation (not written yet)
          list.ts               operations of lists and slices (not written yet)
          map.ts                operations of maps and sets (not written yet)
          parts.ts              taking a record, an array or a list apart (not written yet)
          transfer.ts           moves, copies, loans, stores (not written yet)
        releases/             the release plan and its edges
          ending.ts             how one value ends: a call of its release (not written yet)
          flags.ts              owners that are there only on some ways (not written yet)
          handler.ts            the labelled blocks around statements that release the same when they fail (not written yet)
          release.ts            the lists of releases of a body (not written yet)
          step.ts               the steps of a release of any depth (not written yet)
          stepped.ts            the step that is written now, and the end of a part in it (not written yet)
        slots/                storage and liveness
          append.ts             which joins and spreads extend their first place at its write (not written yet)
          incoming.ts           the inputs of a function and their names (not written yet)
          level.ts              the blocks of the output, and the innermost one around two operations (not written yet)
          literal.ts            objects that are written with all fields at once (not written yet)
          mention.ts            where a body uses each slot and each loan of it (not written yet)
          moved.ts              moves out of a place (not written yet)
          operand.ts            an operand at its use, or a name before (not written yet)
          plan.ts               the releases of a body that do something, and which slot needs a flag (not written yet)
          space.ts              slots whose owner Rust cannot follow, and how they are declared (not written yet)
          store.ts              the variables before an operation, and the ones that Rust cannot follow (not written yet)
          variable.ts           where the variable of each slot is declared, and whether it changes (not written yet)
        types/                native types, function values and interfaces
          arrow.ts              the code of an arrow (not written yet)
          environment.ts        the struct of what an arrow has captured, and its two ends (not written yet)
          interface.ts          the trait of an interface and its impl for each class (not written yet)
          struct.ts             the struct of a class or a record with its release (not written yet)
          typing.ts             the type of Rust for a value, a loan, an input and a function value (not written yet)
          variant.ts            the enum of a union, its loan, and the ways between two unions (not written yet)
        values/               operations on values and places
          arm.ts                an owned value as an arm of a union (not written yet)
          array.ts              arrays and lists from their elements (not written yet)
          constant.ts           constants in place and of a module (not written yet)
          number.ts             arithmetic, comparison, conversion and their checks (not written yet)
          pattern.ts            operations of patterns (not written yet)
          place.ts              a place as an expression of Rust (not written yet)
          shared.ts             Shared, Weak, Atomic, Mutex (not written yet)
          text.ts               texts from parts, operations on texts (not written yet)
          union.ts              tests of an arm, a value in a wider union (not written yet)
          unknown.ts            operations of Unknown (not written yet)
          view.ts               interface values (not written yet)
      project/                from modules to files
        emission.ts           the order of the steps, and the result (not written yet)
        files.ts              a generated file (not written yet)
        manifest.ts           the data of manifest.json (not written yet)
        start.ts              startModule for main.rs or lib.rs (not written yet)
    libraries/                reading crates, beside src
      bounds.ts               traits as bounds: Copy, Clone, Send, Fn, and the interfaces of a crate (not written yet)
      bytes.ts                an input of the compiler. platform/backend/bytes.ts has the code for Rust. (not written yet)
      bytes.mjs               the same function on Node (not written yet)
      bytes.rules.json        the statements about it (not written yet)
      cargo.ts                what cargo metadata gives: packages, versions, features, places (not written yet)
      describe.ts             the answer to the shared compiler (not written yet)
      document.ts             the items of one crate, as rows (not written yet)
      forms.ts                the form of a type in Tsonic, and its conversion (not written yet)
      functions.ts            what a function, a method or a constructor of Rust is in Tsonic (not written yet)
      homes.ts                the public path, the names and the ids of the declarations (not written yet)
      json.ts                 the form in which cargo and rustdoc answer (not written yet)
      lifetimes.ts            where a loan of an input can go (not written yet)
      links.ts                the function behind each id, and what a call needs (not written yet)
      native.ts               a native file against its declarations (not written yet)
      shapes.ts               structs, enums, traits and constants of a crate in Tsonic (not written yet)
      tool.ts                 what the reader needs from the computer: Cargo, rustdoc, cached signatures and files (not written yet)
      tool.mjs                the same functions on Node, only for building (not written yet)
      tool.rs                 the same functions in the finished command (not written yet)
      tool.rules.json         the statements about them (not written yet)
      types.ts                the form of a type of Rust in Tsonic (not written yet)
    compiler/
      target.d.ts             the declarations of what src/index.ts exports, for a caller in JavaScript (not written yet)
    platform/                 what the shared compiler leaves to the platform, for Rust (part 7, section 6)
      choice.ts               one of two values (not written yet)
      core.ts                 failures of the compiler itself (not written yet)
      ieee.ts                 the bits of a float (not written yet)
      ieee.rs                 its native file (not written yet)
      ieee.rules.json         the statements about it (not written yet)
      input.ts                the bytes of a file (not written yet)
      list.ts                 a list with rows (not written yet)
      names.ts                numbers for texts (not written yet)
      strings.ts              units and characters of a text (not written yet)
      strings.rs              its native file (not written yet)
      strings.rules.json      the statements about it (not written yet)
      unicode.ts              building a text (not written yet)
      utf8.ts                 a text from bytes (not written yet)
      wide.ts                 whole numbers of any size (not written yet)
      wide.rs                 its native file (not written yet)
      wide.rules.json         the statements about it (not written yet)
      words.ts                a hash of two words (not written yet)
      backend/                the modules that implement declarations of this backend
        bytes.ts                an input of the compiler from the bytes of a file (not written yet)
        format.ts               numbers as text (not written yet)
        format.rs               its native file (not written yet)
        format.rules.json       the statements about it (not written yet)
    scripts/                  building with the released compiler
      binaries.mjs            stage the native command and npm platform packages from the launcher table (not written yet)
      build.mjs               builds dist
      command-package.mjs     the command, libraries, src and the shared compiler as one package of Tsonic (not written yet)
      crates.mjs              release check of the crates in a new project (not written yet)
      native-command.mjs      the finished command as a crate (not written yet)
      pattern-reader.mjs      pattern/reader.rs from src/patterns of the shared compiler (not written yet)
      target-sources.mjs      the modules of src, and the functions on text that have no body
      target.mjs              what the build of the shared compiler has to know about this package
      unicode.mjs             writes unicode.rs from the tables of the shared compiler (not written yet)
    command/
      build.ts                the build line for an application (not written yet)
      create.ts               the files of new (not written yet)
      describe.ts             the answers of the reader as calls of the shared command (not written yet)
      links.ts                the links of the reader as calls of the backend (not written yet)
      main.ts                 tsonic-rust: makes the target and runs the shared command (not written yet)
      manifest.ts             the text of manifest.json (not written yet)
      settings.ts             the fields of rust in tsonic.json (not written yet)
      target.ts               the class that implements Target (not written yet)
    test/                     part 8, section 1
      architecture/
        structure.test.mjs    this list, the imports of section 2, the length of files
        rules.ts              import order, module inventories and structure constraints
      output/
        output.test.mjs (not written yet)
      selection/
        selection.test.mjs (not written yet)
      runtime/
        runtime.test.mjs (not written yet)
      cases/
        cases.test.mjs (not written yet)
      programs/
        programs.test.mjs (not written yet)
        memory.test.mjs (not written yet)
      libraries/
        libraries.test.mjs (not written yet)
      command/
        command.test.mjs (not written yet)
        contract.test.mjs (not written yet)
      self/
        self.test.mjs (not written yet)
      cost/
        cost.test.mjs (not written yet)
      kernels/
        kernels.test.mjs (not written yet)
      support/
        adapter.mjs           entries and links of the shared tests (not written yet)
        boundary/             native operations of the shared cases
          boundary.rust.ts    links for the shared driver (not written yet)
          callbacks.rs        test callbacks (not written yet)
          operations.rs       native test operations (not written yet)
          unknown.rs          opaque test values (not written yet)
        build.mjs             cargo and rustc with limits (not written yet)
        client.mjs            clients of installed libraries (not written yet)
        command.mjs           the command, built once (not written yet)
        emission.mjs          every accepted case with its output (not written yet)
        handbook.mjs          examples of the handbook (not written yet)
        heap.rs               the allocator that counts (not written yet)
        join.mjs              many cases as one crate (not written yet)
        miri.mjs              runs in Miri (not written yet)
        patterns.mjs          patterns and what Node finds (not written yet)
        program.mjs           compiles the sources of a folder (not written yet)

A file is split by its subjects and not at a number of lines. `unicode.rs` is generated and has its data in few long rows.

## 2. Imports

The folders have one order: tree, runtime, printer, layout, selection, emit, project. A folder imports only from earlier ones, and no file imports in a circle.

| Folder | Reads of the shared compiler |
| --- | --- |
| `tree`, `printer` | `base`, `platform` |
| `runtime` | `base` |
| `layout`, `selection`, `emit`, `project` | `Program` and what its rows refer to |
| `libraries` | `base`, `platform` |
| `command` | the shared command, `src/index.ts`, `libraries` |

`src` and `libraries` do not know each other. `command` knows both.

Inside of the crate `tsonic_runtime` the table of [section 7](#7-runtime) says what each module needs. Nothing outside of `async` needs the loop, except the sequence of `text/pattern/matches`.

### Common module names

Keep the interface names `createOptions`, `selectEntry`, `selectExports`,
`emitProject`, `emitModule`, `printModule` and `startModule` for the same
responsibilities as the other backends. Rust labels implement jumps in
`emit/control/jump`. Grouping equal failure lists belongs to
`emit/releases/handler`. `layout/box` decides recursive indirection.
The resulting representation is still `Block`. Rust and C# share the
device module boundaries in part 9. Rust-specific code includes crate
roots, borrowing, traits, explicit lifetimes and Cargo discovery.

## 3. What is read from Program

| Question | Answer in Program | Read by |
| --- | --- | --- |
| device-only bodies, static inputs, launch edges, guarded requirements, capture paths | `kernels`, `KernelPlan`, `KernelChecks` | `selection/kernels`, `emit/device`, `emit/adapters/kernel` |
| functions, closures, their inputs, results, slots | `instances`, `closure`, signatures | `emit/body`, `emit/frame/source` |
| operations and blocks, in their order | core, `written`, `Outline` | `emit` |
| whether an operation can be reached | `reached` | `emit/frame/source` |
| one number for each body and slot | `BodyList`, `SlotSpace` | `layout/loan` |
| fields of a class or a record, arms of a union, elements | `classLayout`, `recordLayout`, types | `layout` |
| which loans, functions and interface values a type contains; types that contain themselves in storage | `TypeContents` | `layout/loan`, `layout/box` |
| whether a value can be copied | `copies` | `layout/class`, `emit/values/union` |
| what a release does; whether it does something or can fail; which releases come back to their type | `cleanup`, `Releasing` | `layout/release`, `emit/releases/release` |
| when what is released | `exits`, `replaced`, `continuations`, `flags`, `ends` | `emit/releases/release`, `emit/releases/flags`, `emit/control/finalizer` |
| what can fail, and what ends | `fails`, `completes` | `emit/frame/source`, `emit/body` |
| which temporaries can be written at their use, and which operations are left out | `nesting`, `spares` | `emit/frame/source` |
| from where a loan can come and what is done through it | `LoanFlow` | `emit/slots/mention`, `layout/constant` |
| which call made a task, and whether its future can lie in that of the caller | `Frames`, `frameBody` | `emit/control/suspend` |
| functions behind an interface | `delivery`, `interfaceLayout` | `layout/view`, `emit/types/interface` |
| whether an environment or an object stays in the function that makes it | `Stays` | `layout/environment` |
| whether an owner of a `Shared` can reach another thread | `SharedOwners` | `layout/thread` |
| external operations | `externals` with ids | `selection/links` |
| what an export needs | `Reach` | `selection/modules` |
| in which exported functions a task can be started | `Callers` | `selection/exports` |
| the function that starts the program, the functions for callers outside | `main`, `entries` | `selection/exports`, `project/start` |
| constants of a module and their names, every constant value | `moduleConstants`, `constants` | `selection/names`, `emit/values/constant` |
| places in the source | `site`, `position` | `selection/links`, `selection/native`, `emit/frame/link` |

`Callers`, `Releasing`, `Stays`, `Frames` and `SharedOwners` are described in part 24 of the specification.

Use `Callers` for the loop check on exported functions. The loop lives
on its thread. No extra loop argument is passed. Rust builds its own
frame. Preserve the backing places from `live` as in part 5. Rust reads
an operand at its place, so `lateNesting` adds nothing to `nesting`
([part 4](04-functions.md#4-order-of-reading)).

Use `Supply` for one link per used external id. All its applications
share the link. Check native forms for each concrete application. Unused
rows need no link. Read `Releases` and `Exits` with the representation
of part 3. Rust writes exit lists directly and needs no `Regions` or
`Cases` table for a synthetic handler.

## 4. Tree

One `Tree` for each output module: rows that refer to each other by position, lists in a pool. `emit` creates bindings with the name that the program has, or none. It never makes a name.

| Kind | Rows |
| --- | --- |
| expression | reference, intrinsic, literal, member, element, load (`*p`), address (`&raw const p`, `&raw mut p`), reference as an input (`&p`, `&mut p`), call, call that can fail with its way out, a type as a function, struct with fields, arm of an enum, unary, binary, `as`, choice (`if c { a } else { b }`), array, `.await` |
| statement | evaluate, declare (`let x: T;`, `let mut x: T = …;`), assign, return, if, loop with a label, break and continue with a label, block with a label, choice of a finalizer (`match`) |
| type | name with arguments, reference, raw pointer, array with its count, function pointer, `dyn` |
| item | use, struct, enum, trait, impl block, function, `const`, `static`, type name |

- **A call that can fail** says where a failure goes: to the block of a handler, or out of the function. The printer writes `match f(x) { Ok(value) => value, Err(failure) => break 'failed_1 failure }` for the first and `f(x)?` for the second. No other row has a way out inside of an expression.
- **A method** is a function in an impl block of its class. Each has a block of its own at its place in the module, so the order of the functions in the source stays.
- **A struct** has its fields in the order of the layout and a list of what is derived ([part 2](02-values.md#10-copies)).
- A name for a cast of a pointer stands only in `tree/intrinsic`, and only the files of [part 3, G1](03-loans-and-releases.md#5-rules-for-loans) use it.

## 5. Printer

- Indentation of four spaces, one statement on a line, parentheses only where they are needed. `rustfmt` is not run: it would add a tool to step 1 and changes nothing in the meaning.
- **Types of literals.** A number that stands alone has its suffix, `1i64`, unless the row says that its place gives the type.
- **A loan of what is behind a pointer** is written with its reference: `(&*p).len()`. Rust refuses the silent form (R3).
- **Warnings.** `root` allows, for the whole crate, what the source itself says or what the form of the output makes: names that are not in the style of Rust, unused names, values and results, a `mut` that is not needed, statements that cannot be reached, and operations that need `unsafe` in an `unsafe fn`. All other warnings stay, and the tests refuse them. No attribute is written at an item, because a reader of the output would find more attributes than code.
- **Depth.** The parser of Rust uses the native stack. `emit` gives a part a name at depth 100.

## 6. Names

- **The spelling of the program stays.** A function `makeValue` is `makeValue` in Rust.
- **Reserved words** are written `r#type`. These are the words that Rust uses and those that it keeps for later, `gen` among them. `crate`, `self`, `Self` and `super` cannot be written so and get a `_` at their end. A name of TypeScript with `$` has `_S_` in its place, because no identifier of Rust has this character.
- A name that is taken gets a number: `value_1`. An overloaded function gets one after the first, because Rust has no overloads. A closed instance of a generic function is a function of its own: `first`, `first_1`.
- **Methods, constructors, static functions and constants of a class** are in its impl block, so their names are apart from those of the module: `Math::PI`, `Circle::area`. A constructor is `Circle::new`, and a second one `Circle::new_1`. A field and a method can have the same name in Rust.
- **Names of Rust.** A name of the program can hide one of the prelude, such as `Vec` or `Option`. Generated code then writes the full path, `::std::vec::Vec`, in this module.
- **Between modules.** `selection/names` gives every function and constant of a module its name before any module is written. The printer gives the definition exactly this name and moves everything else out of its way.
- **A function without a name in the source**, such as one made by `code`, gets the name of the function that contains it, with a number.
- **Records, unions and function types** have no name in the source. They are in `tsonic_types.rs` ([section 9](#9-files-of-a-build)): `Record_1`, `Union_1`, `Union_1_Loan`, `Function_1`, numbered in the order of `types()`. A comment above each has its type as the source writes it.
- **Modules** stand side by side in the crate. The name of one is that of its package and its path with `_` between them: `src/text/shared.ts` of the package `app` is `app_text_shared`. **Reason:** Rust has one name for a file `text.rs` and a folder `text`, whose names could then collide with those of the classes. The files keep their folders. If two modules get the same name, because the packages are called `a_b` and `a` or because two versions of one package are in the program, the later one gets a number, and so does its folder.
- **The module of the language**, which has `Indexed` and has an empty path in `Program`, is `tsonic_language`.

## 7. Runtime

`src/runtime` is a crate with the name `tsonic_runtime`. The program, the installed libraries and their native files all name it in their `Cargo.toml`, and Cargo gives them one copy. Its version is that of the command. `command/describe` compares the two and refuses another one with RUST_VERSION.

**Why no copy in the output.** The types of the runtime stand in the signatures of native files. With a copy in each output, a library would have the text of another crate than the program. Rule B4 of part 13 of the specification allows the output to refer to a runtime.

| File | Owns | Needs |
| --- | --- | --- |
| `fault` | `Failure`: text, place in the source, mark of a close; the functions that raise the failures of the language | `text` for its text |
| `place` | `inside` for an `Option`; `at` and `at_mut` for an element that is checked already; `take`, `fill` and `exchange` for a place that Rust does not follow | |
| `space` | `Space`: storage of a variable that is empty on some ways | |
| `function` | `Function`, `Code`: a function value; `Held`: one that a crate owns | `fault` |
| `guard` | `native`: a call into a crate, whose panic ends the program; `Sent`: a value whose way to another thread is proved; `Fixed`: a constant that Rust would not take as `static` | |
| `unknown` | `Unknown` and its questions | `text` |
| `number` | conversions with a check, checked arithmetic, powers, shifts | `fault` |
| `small` | scalar formats with 16 bits | |
| `number_text` | floats as text, `parse` | `text` |
| `unicode` | tables of Unicode 17.0: white space, case, properties | |
| `text` | `Text`: copy, compare, extend in place, find | |
| `words` | trim, upper and lower, counts, bytes, characters | `text`, `unicode` |
| `split` | split, join, also with numbers as parts, replaceAll with a text | `text`, `number_text`, `fault` |
| `position` | `Position` and its functions | `text`, `fault` |
| `pattern`, `pattern/steps`, `pattern/search` | [part 4](04-functions.md#13-regular-expressions) | `text`, `position`, `unicode`, `fault` |
| `pattern/matches` | the sequence of `findAll` | `pattern`, `sequence` |
| `pattern/create` | `new RegExp` | `pattern`, `pattern/reader` |
| `pattern/reader` | the reader of patterns of the shared compiler, compiled by this backend. `scripts/pattern-reader.mjs` writes it into the crate that is built, and it is no file of `src`. | the crate itself |
| `block` | `Block`: a block with one owner that a loan can point into | |
| `releases` | what is still to be released of types that contain themselves | `block`, `fault` |
| `count` | the strong and the weak count at the beginning of a block, plain or atomic | |
| `shared` | `Shared`, `Weak` | `block`, `count` |
| `mutex` | lock, guard, the failure if the owner locks again | `fault` |
| `list` | append of copies and of moved elements, remove, resize, taking elements out for a pattern, release of planned elements | `fault`, `place` |
| `slice` | the check of an index, checked part, split, exchange | `fault`, `place` |
| `map` | `Map`, `Set` and their cursor | `fault`, `place` |
| `task` | the block of a task, its `Waker`, start, result, close | `fault` |
| `sequence` | `Sequence`, `AsyncSequence`, the cell for an item | `task` |
| `turns` | the loop of a thread: tasks that can go on, background tasks, the end | `task`, `inbox`, `poller`, `times`, `pool`, `events` |
| `inbox` | what arrives from other threads | `task` |
| `poller` | waiting for readiness on Linux and macOS | `inbox` |
| `times` | the heap of the times that are waited for | |
| `pool` | the threads for blocking work | `inbox` |
| `wait` | `readable`, `writable`, `interrupt`, `sleep`, `work`, `signal`, `handler` for native files | `turns` |
| `events` | first thread hooks and immediate exit | `turns` |
| `start` | an entry from its call to the exit code | `turns`, `events` |

- A file knows no type of a program. Functions that depend on a type get it as a parameter.
- Not in the runtime: files, output, time as a date, starting a thread for a program. A program gets them from a library.
- The names and types of the functions stand in the files. A name that generated code uses is unique in the whole crate and stands in `catalog.ts`.
- What can fail has `place: &'static str` as its last input and gives `Result<T, Failure>` with a text of `fault`. Counts and positions of the language are `u32`.
- `libc` is the only crate that it needs: `epoll` and `eventfd` on Linux, `kqueue` on macOS, with the types of each system.
- The linker leaves out what a program does not use, so the reader of patterns costs nothing in a program without `new RegExp`.

## 8. Selection

| File | Owns | Excludes |
| --- | --- | --- |
| `options` | what the caller selects: an application or a library, exports, links | whether it is valid |
| `exports` | the functions that a caller of the output can use and refusals with `RUST_EXPORT` | |
| `kernels` | checked launches, provider links and shader refusals | computing device reach |
| `links` | exactly one link for each external operation that is reached, with the same package, content and form, and refusals with `RUST_LINK` | calling it |
| `native` | the module of each native file in the output | its contents |
| `modules` | the path of each output module, its name in the crate, and what is defined in it | names inside |
| `names`, `taken` | the name of each function and constant in its module or class | names inside a function |

- **What is emitted** is what `Reach` finds from the exports. A function that nobody needs has no link and no text. A type has a struct if a function names it, also only as its result.
- **An application** exports only `main`. Everything about its start is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).
- **A library as output** is a crate with `lib.rs`. For each exported function it has a safe wrapper in its module, under the same name, whose inputs are `&T`, `&mut T` or `T`. A result that is a loan becomes `&'a T` with the lifetime of the input that `origins` names. For several possible origins limit the result to their common lifetime. Express nested borrowed parts on the safe boundary with the corresponding lifetime parameters, including on returned futures and owners. Keep storage fields private to the crate. For a representation that stores a raw address internally, expose a private-field wrapper carrying its borrow with `PhantomData`. Its safe methods must preserve exclusivity and the lifetime of the origin. A raw address alone provides no lifetime evidence. A result with a planned release comes as `Owned<T>` of the runtime, which has `release()` and otherwise releases when it is dropped. `Drop` cannot give an error, so an error of this release goes to `unhandled` and ends the program if no hook accepts it. An async function gives a future for the loop of the runtime, and a function from which a task can be started gives a `Result` with the failure of a thread without a loop ([part 5](05-tasks-and-threads.md#5-the-loop-of-a-thread)).
- **Files for a target** (`name.rust.ts`), private modules (`internal`), ambient modules and installed Tsonic packages are finished in the shared compiler and its command. `Program` has only the module that is in force. The key of a module says which file it came from, and `site` gives that file for a message. The path of the output has the logical name, without `.rust`.
- **A link** has the path of the function in its crate, a conversion for each input and the result, and what the call needs ([part 6](06-libraries.md#7-links-and-calls)).

A launch adds the device links selected in [part 9](09-kernels.md). Device-only code has no host body. The codes are in [section 5 of the HLD](../HLD.md#5-limits-and-refusals).

## 9. Files of a build

    options -> exports -> reach -> links -> layout -> modules, names -> emit, printer -> root, manifest

Every step before `emit` is finished for the whole program first. If one of them finds something, nothing is emitted. Layout does not depend on links, but both are refusals of the settings, so links come first.

    Cargo.toml                        in the root of the package, written by the user or by `new`
    src/                              the sources, with native files beside them
    out/rust/
      .tsonic                         the marker of the shared command
      main.rs or lib.rs               the attributes of the crate, its modules, the start or exports
      manifest.json                   versions, files, exports and package identities
      kernels/<launch>/<part>.wgsl    selected device code only, part 9
      tsonic_types.rs                 records, unions and function types, only if there are any
      tsonic_program/<package>/<path>.rs     one file for each module of the program

**The manifest is that of the user.** `Cargo.toml` stands in the root of the package, as part 13 of the specification says, and names the output as its program:

    [package]
    name = "app"
    version = "0.1.0"
    edition = "2024"

    [[bin]]
    name = "app"
    path = "out/rust/main.rs"

    [dependencies]
    tsonic_runtime = "=<command-version>"

    [profile.release]
    panic = "abort"

Replace `<command-version>` with the exact version when writing this file.
The dependency on a source library such as `node-rust` is added by its
user. Resolve `path` relative to the root, including a custom output folder.
For a library intended for callers in Rust the crate root is `lib.rs` in
that folder, with no application entry. A source library has a different
root, `src/native.rs`, and no generated output. Pure multi-target source packages use a Cargo-only empty `lib.rs` outside their Tsonic source folder, as in part 6.

`edition` has to be `2024`, otherwise the command refuses with RUST_VERSION before it writes. The line `panic` makes the program smaller. Nothing depends on it, because the output ends the program itself at a panic of a crate ([part 6](06-libraries.md#7-links-and-calls)).

`cargo add`, `cargo update`, `cargo build` and an editor work in the root as in every project of Rust. The versions, the profile, the features and `Cargo.lock` are where Rust has them, and nothing is copied from one manifest into another. `cargo metadata` reads this file before the output exists (R20). This is rule B3 of part 13, and the same form as on JavaScript, where `package.json` in the root belongs to the output in `out/js`. A library as output has `[lib]` with `path = "out/rust/lib.rs"`.

**`main.rs`:**

    #![allow(non_snake_case, non_camel_case_types, non_upper_case_globals, …)]
    #[path = "../../src/render.rs"]
    mod app_render_native;
    #[path = "tsonic_program/app/main.rs"]
    mod app_main;
    mod tsonic_types;

    fn main() {
        tsonic_runtime::start::run(|| unsafe { app_main::main() }, "src/main.ts:1:1")
    }

- **Native files of the package itself** are modules of the same crate and compiled in place with `#[path]` (rule B2). They can use every crate of `Cargo.toml`.
- **Native files of an installed library** are modules of the crate of that library, which its own `src/native.rs` names. The output calls `node_rust::fs_file::open`. So Cargo resolves what a library needs, and a program does not have to know it ([part 6](06-libraries.md#8-native-files)).
- **`tsonic_types.rs`.** A closed record or union is one type in the whole program, so it has one definition in a place that every module can import. Modules of one crate can refer to each other in a circle.

**Building an application.** The command prints this line after a build ([part 7](07-command.md#4-check-and-build)):

    cargo build --release

## 10. Tests

| Proof | Group |
| --- | --- |
| the list of section 1, the imports of section 2, the length of files | structure |
| the text of each row of the tree; every reserved word as a name of a function, a field, an input and a local; names with `$`; a class called `Vec`, `Option`, `String` or `Result` | output |
| what Rust computes from every pair of operators | output |
| a file beside a folder of its name with a native file each | command |
| modules in a circle; a record and a union that several modules use | cases |
| an exported function of each form called from Rust | programs |

[Part 8](08-tests.md) describes the groups.
