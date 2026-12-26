# 1. Output

From `Program` to the files that `cargo build` reads: `src/tree`, `src/printer`, `src/runtime`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure

Each folder holds at most 20 units directly, preferably 15. A source, native implementation, rules and expectations with the same stem form one unit. Subfolders and public library entry files, one per public module name, do not count. All private helpers count. The same limit applies to tests, scripts and the native platform. Files have at most 600 lines, and 500 are preferred. Functions have at most five explicit inputs and span at most 60 lines.

This is the complete list. `test/architecture/structure.test.mjs` compares it with the disk in both directions. The test requires every implemented file and rejects unlisted additions. Update this inventory together with each file change. The test folders follow part 8. Generated output and package contents have their own inventories below.

    src/
      index.ts                what a caller of the backend can use
      tree/                   Rust as data
        attribute.ts          a Rust item or field attribute
        binding.ts            bindings: a wanted name, or none
        block.ts              the statements of a block
        expression.ts         expressions
        intrinsic.ts          names of Rust and its library that generated code uses (not written yet)
        item.ts               items of a module: use, struct, enum, trait, impl, function, constant, static
        literal.ts            numbers, texts, truth values
        operator.ts           operators
        precedence.ts         binding strength (not written yet)
        routine.ts            inputs, result, error, body, whether it is async
        rows.ts               rows of one type with lists of them
        run.ts                a list in the pool of one row type
        statement.ts          statements
        tree.ts               one output module
        type.ts               Rust value types, interned by closed type per tree
      printer/                the only place that produces text
        attributes.ts         print validated Rust attributes and escaped text
        code.ts               expressions and functions
        cursor.ts             concrete scalar generator states and transitions
        enum.ts               enums, their loans and the functions for their arms
        module.ts             the use lines and the order of the items
        names.ts              the final name of each binding
        numbers.ts            numeric literals
        parts.ts              binding patterns for records and sequences
        statement.ts          statements, with the labels of blocks and loops
        step.ts               iterative release of structs and enums
        struct.ts             structs, traits and their impl blocks
        types.ts              types
        words.ts              reserved words, identifiers with r#, quoting
        writer.ts             the growing text with its indentation
      runtime/                compiler names for the runtime
        catalog.ts            the list of all functions and types of the runtime (not written yet)
      layout/                 how values and loans are represented
        attributes.ts         resolve requested markers by identity
        box.ts                types that contain themselves, and which arm of a union is in a block
        class.ts              the struct of a class or a record: fields, what is derived
        constant.ts           where a constant is (not written yet)
        environment.ts        the environment of each closure: in the frame or in a block
        layout.ts             the answers of all files
        loan.ts               the form of each loan, and which types contain one
        raising.ts            which operations and bodies can end with an error (not written yet)
        release.ts            which types Rust releases by itself (not written yet)
        shape.ts              the type of Rust for a closed type
        size.ts               which inputs of an async function go down as an address (not written yet)
        step.ts               which types are released by steps (not written yet)
        thread.ts             how the owners of a Shared are counted (not written yet)
        union.ts              when a union is an Option, and the arms of its enum
        view.ts               the classes behind each interface
      selection/              what is emitted, into which file, under which name
        arguments.ts          native class arguments, release plans and bounds at the use
        diagnostic.ts         failed compiler invariants with their original sites
        constructors.ts       which functions are constructors, and of which struct
        exports.ts            the functions that a caller of the output can use
        identifiers.ts        Unicode XID ranges for Rust paths
        links.ts              external operations and what implements them
        modules.ts            which module becomes which file, and its name in the crate
        names.ts              the name of each function and constant in its module or class
        native.ts             native files and how the output names them
        options.ts            what the caller selects
        structs.ts            which classes, records, unions and function types the output has, and in which file
        taken.ts              the names that are taken in several places
      emit/                   from operations to the tree
        attributes.ts         attach attributes to closed items and check C signatures
        body.ts               one body, operation by operation
        module.ts             one output module
        routine.ts            the function of a body
        adapters/             calling the runtime and native code
          apply.ts              calls of functions of the runtime (not written yet)
          callback.ts           ordinary native callback, with the selected Fn bound
          conversion.ts         shared native element, tuple and range conversions
          entry.ts              bind the lifetimes of public results
          foreign.ts            native calls and callback selection
          plain.ts              a declared function or a native one as a function value
        control/              control flow and suspension
          control.ts            branches and loops (not written yet)
          finalizer.ts          the ways through a finalizer, and how they go on behind it
          jump.ts               ways out of a loop, a block and a function, with their labels (not written yet)
          part.ts               a complete block with the value that it ends with (not written yet)
          scope.ts              which releases belong to each way out (not written yet)
          cursor.ts             generator shape and verified frame placement
          suspend.ts            waits, items, and requests of a sequence
        frame/                the state of the writer for one body
          expression.ts         short names for making rows of the tree (not written yet)
          offsets.ts            positions confined to one immutable text
          joined.ts             private lists of borrowed text for a join
          frame.ts              the state of one body: names, open expressions, statements
          link.ts               names from other modules, and the use lines they need
          source.ts             the body that is translated, with the answers about its slots
        operations/           operations of the checked body
          build.ts              classes, records, absence (not written yet)
          call.ts               calls: inputs, results, errors
          argument.ts           constant input modes and stable loan storage
          closure.ts            function values and calls of them
          compute.ts            arithmetic, comparisons and tests as an operation
          list.ts               operations of lists and slices
          map.ts                operations of maps and sets
          parts.ts              taking a record, an array or a list apart
          transfer.ts           moves, copies, loans, stores
        releases/             the release plan and its edges
          ending.ts             how one value ends: a call of its release
          flags.ts              storage, names and assignments for shared release flags
          handler.ts            the labelled blocks around statements that release the same when they fail (not written yet)
          release.ts            the lists of releases of a body
          step.ts               the steps of a release of any depth
          stepped.ts            the step that is written now, and the end of a part in it (not written yet)
        slots/                storage and liveness
          append.ts             which joins and spreads extend their first place at its write
          entry.ts              single-probe wrapping updates of integer map entries
          incoming.ts           the inputs of a function and their names (not written yet)
          level.ts              the blocks of the output, and the innermost one around two operations (not written yet)
          lending.ts            stable reads of record fields and union arms
          literal.ts            objects that are written with all fields at once
          mention.ts            where a body uses each slot and each loan of it (not written yet)
          moved.ts              moves out of a place (not written yet)
          operand.ts            an operand at its use, or a name before
          plan.ts               the releases of a body that do something, and which slot needs a flag (not written yet)
          space.ts              slots whose owner Rust cannot follow, and how they are declared
          store.ts              the variables before an operation, and the ones that Rust cannot follow (not written yet)
          variable.ts           where the variable of each slot is declared, and whether it changes (not written yet)
        types/                native types, function values and interfaces
          arrow.ts              the code of an arrow
          environment.ts        the struct of what an arrow has captured, and its two ends
          interface.ts          the trait of an interface and its impl for each class
          struct.ts             the struct of a class or a record with its release
          typing.ts             the type of Rust for a value, a loan, an input and a function value
          variant.ts            the enum of a union, its loan, and the ways between two unions
        values/               operations on values and places
          arm.ts                an owned value as an arm of a union
          array.ts              arrays and lists from their elements
          constant.ts           constants in place and of a module
          number.ts             arithmetic, comparison, conversion and their checks
          pattern.ts            operations of patterns
          place.ts              a place as an expression of Rust
          shared.ts             Shared, Weak, Atomic, Mutex
          text.ts               texts from parts, operations on texts
          union.ts              tests of an arm, a value in a wider union
          unknown.ts            operations of Unknown
          view.ts               interface values
      project/                from modules to files
        exposure.ts           public type aliases for selected entry signatures
        emission.ts           the order of the steps, and the result
        files.ts              a generated file
        manifest.ts           the data of manifest.json
        start.ts              startModule for main.rs or lib.rs
    runtime/                the crate tsonic_runtime
      Cargo.toml            its name, version and the one crate that it needs, libc
      lib.rs                the modules, and the names that native files use
      fault.rs              the error of the language
      async/                tasks, the loop and threads
        events.rs             the two hooks of the first thread
        inbox.rs              what arrives from other threads, and the lock
        poller.rs             waiting for descriptors
        pool.rs               the threads for blocking work
        sequence.rs           sequences and async sequences
        start.rs              an entry from its call to the exit code
        task.rs               the block of a task: start, wake, result, close
        times.rs              the times that are waited for
        turns.rs              the loop of a thread
        wait.rs               what a native file can wait for
      collections/          lists, slices and maps
        list.rs               what a list needs beside Vec
        map.rs                the map and the set in insertion order
        slice.rs              parts of a list
      numbers/              numbers and conversions
        number.rs             conversions, checked arithmetic, powers
        number_text.rs        numbers as text, and back
        small.rs              binary16 and bfloat16 bit operations, rounding and conversions
      sharing/              shared ownership and locking
        block.rs              a block with one owner
        atomic.rs             atomic integer and boolean storage
        count.rs              the two counts of a block with several owners
        mutex.rs              lock and guard
        releases.rs           planned release of owners and collections
        shared.rs             Shared and Weak
        steps.rs              the stack of pending releases
      storage/              addresses and representation
        function.rs           function values
        guard.rs              guard native calls, future polls, iterator steps and destruction
        place.rs              the address inside of an Option, elements without a second check, taking and filling a place
        space.rs              a variable that Rust does not follow
        unknown.rs            values of a library without a type
      text/                 text and patterns
        pattern.rs            RegExp, Match and their operations
        pattern_create.rs     new RegExp
        pattern_matches.rs    the sequence of findAll
        pattern_search.rs     the search of a pattern in a text
        pattern_steps.rs      from the text of a pattern to its steps
        position.rs           places in a text
        split.rs              split, join, replaceAll
        text.rs               the form of a text, copies, comparison, extension in place
        unicode.rs            tables of Unicode 17.0
        words.rs              trim, upper, lower, counts, bytes, characters
    libraries/                reading crates and staging native package sources
      packages/
        memory/
          src/
            index.rs          unfilled lists and arrays
        pointers/
          src/
            index.rs          plain addresses and heap blocks
        simd/
          src/
            vector.rs         CPU vector operations
      bounds.ts               traits as bounds: Copy, Clone, Send, Fn, and the interfaces of a crate
      bytes.ts                an input of the compiler. platform/backend/bytes.ts has the code for Rust.
      bytes.mjs               the same function on Node
      bytes.rules.json        the statements about it
      cargo.ts                what cargo metadata gives: packages, versions, features, places
      describe.ts             the answer to the shared compiler
      document.ts             the items of one crate, as rows
      forms.ts                the form of a type in Tsonic, and its conversion
      overloads.ts            what a function, a method or a constructor of Rust is in Tsonic
      homes.ts                the public path, the names and the ids of the declarations
      json.ts                 the form in which cargo and rustdoc answer
      lifetimes.ts            where a loan of an input can go
      links.ts                the function behind each id, and what a call needs
      markers.ts              imported Rust attributes and derives
      native.ts               a native file against its declarations
      shapes.ts               structs, enums, traits and constants of a crate in Tsonic
      tool.ts                 what the reader needs from the computer: Cargo, rustdoc, cached signatures and files
      tool.mjs                the same functions on Node, only for building
      workspace.rs            inherited Cargo fields and dependencies for the native probe
      tool.rs                 the same functions in the finished command
      tool.rules.json         the statements about them
      signatures.ts           the form of a type of Rust in Tsonic
    compiler/
      target.d.ts             the declarations of what src/index.ts exports, for a caller in JavaScript
    platform/                 what the shared compiler leaves to the platform, for Rust (part 7, section 6)
      choice.ts               one of two values
      core.ts                 failures of the compiler itself
      ieee.ts                 the bits of a float
      ieee.rs                 its native file
      ieee.rules.json         the statements about it
      input.ts                the bytes of a file
      list.ts                 a list with rows
      names.ts                numbers for texts
      strings.ts              units and characters of a text
      strings.rs              its native file
      strings.rules.json      the statements about it
      unicode.ts              building a text
      utf8.ts                 a text from bytes
      wide.ts                 whole numbers of any size
      wide.rs                 its native file
      wide.rules.json         the statements about it
      words.ts                a hash of two words
      backend/                the modules that implement declarations of this backend
        bytes.ts                an input of the compiler from the bytes of a file
        format.ts               numbers as text
        format.rs               its native file
        format.rules.json       the statements about it
    scripts/                  building with the released compiler
      binaries.mjs            stage the native command and npm platform packages from the launcher table
      build.mjs               builds dist
      command-package.mjs     the command, libraries, src and the shared compiler as one package of Tsonic
      crates.mjs              release check of the crates in a new project (not written yet)
      native-command.mjs      the finished command as a crate
      notices.mjs             collect terms for the standard library and the command's locked crates
      pattern-reader.mjs      pattern_reader.rs from src/patterns of the shared compiler
      target-sources.mjs      native build entry to the shared source inventory
      target.mjs              what the build of the shared compiler has to know about this package
      identifiers.mjs         writes the Rust identifier ranges for the pinned Unicode edition
      unicode.mjs             writes unicode.rs from the tables of the shared compiler
    command/
      build.ts                the build line for an application
      project.ts              check the Cargo target path and release profile
      describe.ts             the answers of the reader as calls of the shared command
      links.ts                the links of the reader as calls of the backend
      manifest.ts             platform fields in the shared JSON format
      main.ts                 tsonic-rust: makes the target and runs the shared command
      target.ts               the class that implements Target
    test/                     part 8, section 1
      architecture/
        structure.test.mjs    this list, the imports of section 2, the length of files
        rules.ts              import order, module inventories and structure constraints
      output/
        entry.test.mjs        restrictions on single-probe map updates
        generators.test.mjs   cursor placement, retry and close across an async advance
        offsets.test.mjs      source identity and search offsets
        joined.test.mjs       limits on borrowed list storage
        lending.test.mjs      direct projection and explicit copy boundaries
        output.test.mjs
        source.mjs            shared source to Rust output helper
        storage.test.mjs      move, replacement and conditional cleanup
      selection/
        selection.test.mjs
      runtime/
        runtime.test.mjs
      cases/
        cases.test.mjs
      programs/
        programs.test.mjs
        memory.test.mjs
      libraries/
        libraries.test.mjs
      command/
        command.test.mjs
        contract.test.mjs (not written yet)
      self/
        self.test.mjs           compiler parity, nesting and host independence
      cost/
        measure.rs            compare answers and alternate the runs
        basics/
          main.ts
          hand.rs
        growth/
          main.ts
          hand.rs
        lists/
          main.ts
          hand.rs
        operations/
          main.ts
          hand.rs
        waits/
          main.ts
          hand.rs
        cost.test.mjs
      support/
        adapter.mjs           entries and links of the shared tests
        boundary/             native operations of the shared cases
          boundary.rust.ts    links for the shared driver (not written yet)
          links.mjs           select native test declarations by shared identity
          native.rs           native operations and callbacks for the shared tests
          unknown.rs          opaque test values (not written yet)
        build.mjs             cargo and rustc with limits
        client.mjs            clients of installed libraries (not written yet)
        command.mjs           the command, built once (not written yet)
        emission.mjs          every accepted case with its output
        handbook.mjs          examples of the handbook (not written yet)
        heap.rs               the allocator that counts
        join.mjs              many cases as one crate
        miri.mjs              runs in Miri
        patterns.mjs          patterns and what Node finds (not written yet)
        program.mjs           compiles the sources of a folder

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

Inside of the crate `tsonic_runtime` the table of [section 7](#7-runtime) says what each module needs. Nothing outside of `async` needs the loop, except the sequence of `text/pattern_matches`.

### Common module names

Keep the interface names `createOptions`, `selectEntry`, `selectExports`,
`emitProject`, `emitModule`, `printModule` and `startModule` for the same
responsibilities as the other backends. Rust labels implement jumps in
`emit/control/jump`. Grouping equal failure lists belongs to
`emit/releases/handler`. `layout/box` decides recursive indirection.
The resulting representation is still `Block`. Rust-specific code includes crate
roots, borrowing, traits, explicit lifetimes and Cargo discovery.


## 3. What is read from Program

| Question | Answer in Program | Read by |
| --- | --- | --- |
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
| closed native bounds | `application.actuals`, signature and selected site | `selection/arguments` |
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
- **Warnings.** `root` allows, for the whole crate, what the source itself says or what the form of the output makes: names that are not in the style of Rust, unused names, values and results, a `mut` that is not needed, statements that cannot be reached, and operations that need `unsafe` in an `unsafe fn`. All other warnings stay, and the tests refuse them. Per-item attributes come from part 27 requests or the Rust representation. Keep warning policy at the crate root.
- **Depth.** The parser of Rust uses the native stack. `emit` gives a part a name at depth 100.

## 6. Names

This section specifies the planned public layout. Section 9 records the current numeric names.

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

The npm package contains `runtime/`, a crate with the name `tsonic_runtime`. The program, the installed libraries and their native files all name it in their `Cargo.toml`, and Cargo gives them one copy. Its version is that of the command. `command/describe` compares the two and refuses another one with RUST_VERSION.

**Why no copy in the output.** The types of the runtime stand in the signatures of native files. With a copy in each output, a library would have the text of another crate than the program. Rule B4 of part 13 of the specification allows the output to refer to a runtime.

| File | Owns | Needs |
| --- | --- | --- |
| `fault` | `Failure`: text, place in the source, mark of a close; the functions that raise the failures of the language | `text` for its text |
| `place` | `inside` for an `Option`; `at` and `at_mut` for an element that is checked already; `take`, `fill` and `exchange` for a place that Rust does not follow | |
| `space` | `Space`: storage of a variable that is empty on some ways | |
| `function` | `Function`, `Code`: a function value; `Held`: one that a crate owns | `fault` |
| `guard` | `native`: guard native calls, future polls, iterator steps and destruction; `Sent`: a value whose way to another thread is proved; `Fixed`: a constant that Rust would not take as `static` | |
| `unknown` | `Unknown` and its questions | `text` |
| `number` | conversions with a check, checked arithmetic, powers, shifts | `fault` |
| `small` | scalar formats with 16 bits | |
| `number_text` | floats as text, `parse` | `text` |
| `unicode` | tables of Unicode 17.0: white space, case, properties | |
| `text` | `Text`: copy, compare, extend in place, find | |
| `words` | trim, upper and lower, counts, bytes, characters | `text`, `unicode` |
| `split` | split, join, also with numbers as parts, replaceAll with a text | `text`, `number_text`, `fault` |
| `position` | `Position` and its functions | `text`, `fault` |
| `pattern`, `pattern_steps`, `pattern_search` | [part 4](04-functions.md#13-regular-expressions) | `text`, `position`, `unicode`, `fault` |
| `pattern_matches` | the sequence of `findAll` | `pattern`, `sequence` |
| `pattern_create` | `new RegExp` | `pattern`, `pattern_reader` |
| `pattern_reader` | the reader of patterns of the shared compiler, compiled by this backend. `scripts/pattern-reader.mjs` writes it into the crate that is built, and it is no file of `src`. | the crate itself |
| `block` | `Block`: a block with one owner that a loan can point into | |
| `releases` | planned release trait, recursive steps | `block`, `fault` |
| `atomic` | native integer and boolean atomics, sequentially consistent load and store | |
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
- The names and types of the functions stand in the files. The emitter selects qualified runtime paths directly. The shared index in `catalog.ts` is planned.
- An operation originating a fault has `place: &'static str` as its last input and gives `Result<T, Failure>` with a text of `fault`. Operations such as `clear_try` forward an existing failure without a new site. Counts and positions of the language are `u32`.
- `libc` is the only crate that it needs: `epoll` and `eventfd` on Linux, `kqueue` on macOS, with the types of each system.
- The linker leaves out what a program does not use, so the reader of patterns costs nothing in a program without `new RegExp`.

## 8. Selection

| File | Owns | Excludes |
| --- | --- | --- |
| `options` | what the caller selects: an application or a library, exports, links | whether it is valid |
| `exports` | the functions that a caller of the output can use and refusals with `RUST_EXPORT` | |
| `links` | exactly one link for each external operation that is reached, with the same package, content and form, and refusals with `RUST_LINK` | calling it |
| `native` | the module of each native file in the output | its contents |
| `modules` | the path of each output module, its name in the crate, and what is defined in it | names inside |
| `names`, `taken` | the name of each function and constant in its module or class | names inside a function |

- **What is emitted** is what `Reach` finds from the exports. A function that nobody needs has no link and no text. A type has a struct if a function names it, also only as its result.
- **An application** exports only `main`. Everything about its start is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).
- **A library as output** is a crate with `lib.rs`. Each selected Rust entry has an alias in the root. Re-export it with `pub use` when its signature and behaviour already meet the safe contract. Otherwise emit a wrapper for loans, release or a loop check. Sibling native modules must use these entries or uphold the internal facts themselves. A `cname` produces a separate `extern "C"` symbol whose caller must meet the selected ABI and value requirements. A result that is a loan becomes `&'a T` with the lifetime of the input that `origins` names. For several possible origins limit the result to their common lifetime. Express nested borrowed parts on the safe boundary with the corresponding lifetime parameters, including on returned futures and owners. Keep storage fields private to the crate. For a representation that stores a raw address internally, expose a private-field wrapper carrying its borrow with `PhantomData`. Its safe methods must preserve exclusivity and the lifetime of the origin. A raw address alone provides no lifetime evidence. A result with a planned release comes as `Owned<T>` of the runtime, which has `release()` and otherwise releases when it is dropped. `Drop` cannot give an error, so an error of this release goes to `unhandled` and ends the program if no hook accepts it. An async function gives a future for the loop of the runtime, and a function from which a task can be started gives a `Result` with the failure of a thread without a loop ([part 5](05-tasks-and-threads.md#5-the-loop-of-a-thread)).
- **Files for a target** (`name.rust.ts`), private modules (`internal`), ambient modules and installed Tsonic packages are finished in the shared compiler and its command. `Program` has only the module that is in force. The key of a module says which file it came from, and `site` gives that file for a message. The path of the output has the logical name, without `.rust`.
- **A link** has the path of the function in its crate, a conversion for each input and the result, and what the call needs ([part 6](06-libraries.md#7-links-and-calls)).


## 9. Files of a build

    options -> exports -> reach -> links -> layout -> modules, names -> emit, printer -> root, manifest

Every step before `emit` is finished for the whole program first. If one of them finds something, nothing is emitted. The command supplies available recipes. Only selection knows which declarations are reached. It checks missing, duplicate and incomplete recipes at the declaration and passes the checked rows to emission in reach order. Layout starts after this check.

    Cargo.toml                        in the root of the package, written by the user. `new` prints setup instructions
    src/                              the sources, with native files beside them
    out/rust/
      .tsonic                         the marker of the shared command
      main.rs or lib.rs               the attributes of the crate, its modules, the start or exports
      manifest.json                   versions, files, exports and package identities
      tsonic_types.rs                 records, unions and function types, only if there are any
      tsonic_program/<package>/<path>.rs     one file for each module of the program

Generated modules use `tsonic_program/m<module-id>.rs`, functions `f<instance-id>` and the authored function name at the library root. The manifest records aliases and source names. The in-memory export also carries printed input types for test clients. Qualify colliding function names by module path. Numeric identifiers remain private to one emission. Keep `tsonic_types` private. Keep generated types under `types` to isolate their names from entry functions, native modules and the prelude. Expose only types reached from selected signatures. Qualify colliding names by module path. Use Rust raw identifiers for keywords. Use exported type aliases in source order. Expose sequences as aliases of the synchronous or asynchronous runtime type. Anonymous records, unions, sequences and function types take the shared structural code (eight characters, extended on collision). Record name, kind, parts and origin in the manifest. A class is opaque and comes from exported functions. An interface exposes its trait. Give ordinary records a field constructor and named read accessors. Keep storage private and preserve the adapter for every loan and planned release. Never construct raw loan storage through a safe public method.

**The manifest is that of the user.** `Cargo.toml` stands in the root of the package, as part 13 of the specification says, and names the output as its program:

    [package]
    name = "app"
    version = "0.1.0"
    edition = "2024"

    [[bin]]
    name = "app"
    path = "out/rust/main.rs"

    [dependencies]
    tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }

    [profile.release]
    panic = "abort"

Use `cargo add --path node_modules/@tsonic/rust/runtime` to add this dependency. npm resolves the source library. The user adds a Cargo path dependency on its installed folder only when it supplies Rust code. Resolve `path` relative to the root, including a custom output folder.
For a Rust library the root is `lib.rs` in that folder, with no application entry. A source library has a different root, `src/native.rs`, and no generated output. Pure Tsonic packages need no Cargo project. A local Cargo scaffold for a multi-target library keeps its empty root outside the source folder.

`edition` has to be `2024`, otherwise the command refuses with RUST_VERSION before it writes. The release profile above is optional. The native guard aborts the process if a panic unwinds out of a crate, before it can cross a generated frame ([part 6](06-libraries.md#7-links-and-calls)).

`cargo add`, `cargo update`, `cargo build` and an editor work in the root as in every project of Rust. The versions, the profile, the features and `Cargo.lock` are where Rust has them, and nothing is copied from one manifest into another. `cargo metadata` reads this file before the output exists (R20). This is rule B3 of part 13, and the same form as on JavaScript, where `package.json` in the root belongs to the output in `out/js`. A library as output has `[lib]` with `path = "out/rust/lib.rs"`.

**`main.rs`:**

    #[path = "tsonic_program/m1.rs"]
    mod m1;
    fn main() -> std::process::ExitCode {
        tsonic_runtime::start::plain(|| { m1::f0() })
    }

This excerpt shows a synchronous fallible entry without a loop. A synchronous entry requiring a loop uses `start::run` with the same closure. An asynchronous entry passes one future to `start::run_task`. Each returns an exit code. An infallible body is wrapped to return `Ok(())`.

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
