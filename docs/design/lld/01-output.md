# 1. Output
From `Program` to the files that `cargo build` reads: `src/tree`, `src/printer`, `src/runtime`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure
Each folder holds at most 20 units directly, preferably 15. A source, native implementation, rules and expectations with the same stem form one unit. Subfolders and public library entry files, one per public module name, do not count. All private helpers count. The same limit applies to tests, scripts and the native platform. Files have at most 600 lines, and 500 are preferred. Functions have at most five explicit inputs and span at most 60 lines.
`test/architecture/structure.test.mjs` compares it with the disk in both directions. The test requires every implemented file and rejects unlisted additions. Update this inventory together with each file change. The test folders follow part 8. Generated output and package contents have their own inventories below.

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
        cursor.ts             retired by Advance
        attributes.ts         print validated Rust attributes and escaped text
        access.ts             scope of a raw place operation
        code.ts               expressions and functions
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
        loan.ts               choose the form under the checked access and support
        release.ts            Rust storage needs and automatic destruction (not written yet)
        shape.ts              the type of Rust for a closed type
        step.ts               scheduling for selected release groups (not written yet)
        thread.ts             native Send and Sync bounds (not written yet)
        union.ts              Rust payload and arm forms for selected optionals
        view.ts               Rust names for selected deliveries
      selection/              what is emitted, into which file, under which name
        arguments.ts          native class arguments, release plans and bounds at the use
        diagnostic.ts         failed compiler invariants with their original sites
        constructors.ts       native constructor names for the given receivers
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
          cursor.ts             retired by Advance
          control.ts            native branches, loop blocks and labels (not written yet)
          finalizer.ts          save the selected waiting payload and render one finalizer
          suspend.ts            waits, items, and requests of a sequence
        frame/                the state of the writer for one body
          offsets.ts            native offsets of an immutable text
          expression.ts         short names for making rows of the tree (not written yet)
          joined.ts             saved operands for a granted Replace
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
          ending.ts             one checked arrival and its Rust destination
          flags.ts              storage for ordered changes, sampled before writes
          release.ts            render action work, including failed ends
          step.ts               iterative destruction of recursive ownership groups
          stepped.ts            the step that is written now, and the end of a part in it (not written yet)
        slots/                storage and liveness
          lending.ts            retired by placement
          append.ts             render prefix at Write
          entry.ts              single-probe wrapping updates of integer map entries
          incoming.ts           the inputs of a function and their names (not written yet)
          level.ts              the blocks of the output, and the innermost one around two operations (not written yet)
          literal.ts            objects that are written with all fields at once
          moved.ts              whether Rust tracks an already checked move (not written yet)
          operand.ts            apply shared placement before inlining a Rust expression
          plan.ts               allocate Rust locals and frame fields (not written yet)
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
        needle.rs             native string searches by text and by scalar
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
        lending.test.mjs      explicit copies and read loans
        entry.test.mjs        restrictions on single-probe map updates
        generators.test.mjs   producer delivery, claim and close
        offsets.test.mjs      source identity and search offsets
        joined.test.mjs       growth cost and ends at Replace
        prefix.test.mjs       explicit copies and permitted reuse
        output.test.mjs
        source.mjs            shared source to Rust output helper
        storage.test.mjs      move, replacement and conditional cleanup
      selection/
        selection.test.mjs
      runtime/
        runtime.test.mjs
      cases/
        cases.test.mjs
        generated.test.mjs
      programs/
        entry.ts
        programs.test.mjs
        ticket.rs             hand-written provider for the checked Ticket trace
        ticket.test.mjs       selection through close on the validated hand program
        memory.test.mjs
      libraries/
        libraries.test.mjs
      command/
        command.test.mjs
        manifest.test.mjs       Cargo manifests, package paths and versions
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
| `layout`, `selection`, `emit`, `project` | [Part 0](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/00-core-and-program.md) through [part 24, Files](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md#1-files) |
| `libraries` | `base`, `platform` |
| `command` | the shared command, `src/index.ts`, `libraries` |

`src` and `libraries` do not know each other. `command` knows both.

Inside of the crate `tsonic_runtime` the table of [section 7](#7-runtime) says what each module needs. Nothing outside of `async` needs the loop, except the sequence of `text/pattern_matches`.

### Common module names

The Rust index maps selected identities to paths, native bindings and Rust spellings.

## 3. What is read from Program

Borrow rows through selection readers for this output. Qualify local ids by body. Preserve ids across layout sharing.

Use OriginRole for attribution. Written, Acknowledged, Transfer, Temporary, Argument, Receiver, Result, Closing, Condition, Omitted and Suspension all retain the supplied span. ImplicitCopy also labels a prefix source. Only the permission at Write authorizes reuse. Acknowledged never overrides the Bound row.

| Reader | Input and native work |
| --- | --- |
| selection/modules | Schedule demand in shared order. Keep each reason, exporting home and first origin. Place an arrow with its owner. |
| selection/exports | Read selected entries, names and attributes by subject before erasure. Preserve distinct aliases. |
| selection/links | Ask Supply for each selected position including forwarders and callable constants. Validate each ABI and public native field. |
| layout | Read selection.contents for labelled parts, ownership groups, effects, Finish, visibility, loan and crossing facts. Choose Rust layout on inline candidates. |
| emit/frame | Follow nextReached for dependencies and reached in written order. Keep original ids. Entry does not imply completion. |
| emit/control and releases | Read answers and part 24 `project` for Rust storage. Part 3 maps retained work and arrivals. |
| emit/operations | Read uses, conversions, flags, end proofs, live and frame at their own ids. Consult request on Loop and prefix on Write. Read operation failure separately from body effect. |
| emit/values | Use selection.contents for the active type of a constant. Follow components, owner and target. Keep slot names and origins distinct. |
| project | Use site, position and name. Part 5 supplies the entry and host context. |

Index only the selected demand, including End for a client-owned result at each exporting home. A skipped call alone contributes nothing. Read Outside for unknown suppliers and both directions of a crossing.

## 4. Tree

One `Tree` for each output module: rows that refer to each other by position, lists in a pool. `emit` creates bindings with the name that the program has, or none. It never makes a name.

| Kind | Rows |
| --- | --- |
| expression | reference, intrinsic, literal, member, element, load (`*p`), address (`&raw const p`, `&raw mut p`), reference binding or input under G2 (`&p`, `&mut p`), call, call that can fail with its way out, a type as a function, struct with fields, arm of an enum, unary, binary, `as`, choice (`if c { a } else { b }`), array, `.await` |
| statement | evaluate, declare (`let x: T;`, `let mut x: T = …;`), assign, return, if, for or loop with a label, break and continue with a label, block with a label, choice of a finalizer (`match`) |
| type | name with arguments, reference, raw pointer, array with its count, function pointer, `dyn` |
| item | use, struct, enum, trait, impl block, function, `const`, `static`, type name |

- **A call that can fail** uses `?` only for direct propagation with no intervening action or change of control. Otherwise the printer writes a match. Its error arm reaches the block for the checked failure route, including any required ends, finalizer or handler. No other row has a way out inside of an expression.
- **A method** is a function in an impl block of its class. Each has a block of its own at its place in the module, so the order of the functions in the source stays.
- **A struct** has its fields in the order of the layout and a list of what is derived ([part 2](02-values.md#10-copies)).
- A name for a cast of a pointer stands only in `tree/intrinsic`, and only the files of [part 3, G1](03-loans-and-releases.md#5-rules-for-loans) use it.

## 5. Printer

- Indentation of four spaces, one statement on a line, parentheses only where they are needed. `rustfmt` is not run: it would add a tool to step 1 and changes nothing in the meaning.
- **Types of literals.** A number that stands alone has its suffix, `1i64`, unless the row says that its place gives the type.
- **A loan of what is behind a pointer** is written with its reference: `(&*p).len()`. Rust refuses the silent form (R3).
- **Warnings.** `root` allows, for the whole crate, what the source itself says or what the form of the output makes: names that are not in the style of Rust, unused names, values and results, a `mut` that is not needed, statements that cannot be reached, and operations that need `unsafe` in an `unsafe fn`. All other warnings stay, and the tests refuse them. Per-item attributes come from checked attributes or the Rust representation. Keep warning policy at the crate root.
- **Depth.** The parser of Rust uses the native stack. `emit` gives a part a name at depth 100.

## 6. Names

[Section 9](#9-files-of-a-build) defines the public names and the
private names of generated files. A caller uses `library::weigh` for the
selected function `weigh` and `library::types::Row` for its public
record type `Row`. For an ordinary record with a field `grams`, the
caller can use `Row::new(41)` and read `*row.get_grams()`. A class
with an invariant comes from an exported function. Its fields remain
private. Keep numeric module and instance positions inside the crate.

Use selection.names for all public types. Qualify nominal collisions by module. Distinguish closed applications with the shared structural code. Use the selected alias or part 24's kind and code for structural types, including the collision extension. Keep both aliases when Rust permits. Reserve public spellings before helpers. Escape keywords with raw identifiers where possible. Encode invalid, reserved, NFC-changing or `ts0_` names under `ts0_` by scalar number. Fail incompatible fixed names at their source.

## 7. Runtime

The npm package contains `runtime/`, a crate with the name `tsonic_runtime`. The program, the installed libraries and their native files all name it in their `Cargo.toml`, and Cargo gives them one copy. Its version is that of the command. `command/describe` compares the two and refuses another one with RUST_VERSION.

**Why no copy in the output.** The types of the runtime stand in the signatures of native files. With a copy in each output, a library would have the text of another crate than the program.

| File | Owns | Needs |
| --- | --- | --- |
| `fault` | `Failure` holds report, source site and reporting status. Close belongs to the frame and route in part 5. | `text` for its text |
| `place` | `inside` for an `Option`; `at` and `at_mut` for an element that is checked already; `take`, `fill` and `exchange` for a place that Rust does not follow | |
| `space` | `Space`: storage of a variable that is empty on some ways | |
| `function` | `Function`, `Code` and `Held` for the full native ownership interval | `fault` |
| `guard` | `native`: guard native calls, future polls, iterator steps and destruction; `Sent`: a value whose way to another thread is proved; `Fixed`: a constant that Rust would not take as `static` | |
| `unknown` | `Unknown` and its questions | `text` |
| `number` | conversions with a check, checked arithmetic, powers, shifts | `fault` |
| `small` | scalar formats with 16 bits | |
| `number_text` | floats as text, `parse` | `text` |
| `unicode` | tables of Unicode 17.0: white space, case, properties | |
| `text` | static or counted UTF-8, comparison, join and extension | |
| `words` | trim, upper and lower, counts, bytes, characters | `text`, `unicode` |
| `split` | split, join, also with numbers as parts, replaceAll with a text | `text`, `number_text`, `fault` |
| `position` | `Position` and its functions | `text`, `fault` |
| `pattern`, `pattern_steps`, `pattern_search` | [part 4](04-functions.md#13-regular-expressions) | `text`, `position`, `unicode`, `fault` |
| `pattern_matches` | the sequence of `findAll` | `pattern`, `sequence` |
| `pattern_create` | `new RegExp` | `pattern`, `pattern_reader` |
| `pattern_reader` | This backend compiles the shared pattern reader into the only added file, `pattern_reader.rs`. The build and archive checker use the same pure function `stagedRoot` in `scripts/pattern-reader.mjs` to derive the exact staged `lib.rs` from its source. All other Rust sources and `Cargo.toml` stay byte-identical. | the crate itself |
| `block` | `Block`: a block with one owner that a loan can point into | |
| `releases` | planned release trait, recursive steps | `block`, `fault` |
| `atomic` | native integer and boolean atomics, sequentially consistent load and store | |
| `count` | plain or atomic strong and weak counts | |
| `shared` | `Shared`, `Weak` | `block`, `count` |
| `mutex` | lock, guard, the failure if the owner locks again | `fault` |
| `list` | append of copies and of moved elements, remove, resize, taking elements out for a pattern, release of planned elements | `fault`, `place` |
| `slice` | the check of an index, checked part, split, exchange | `fault`, `place` |
| `map` | `Map`, `Set` and live entry iterators | `fault`, `place` |
| `task` | the block of a task, its `Waker`, start, result, close | `fault` |
| `sequence` | `Sequence`, `AsyncSequence`, the cell for an item | `task` |
| `turns` | the loop of a thread: tasks that can go on, background tasks, the end | `task`, `inbox`, `poller`, `times`, `pool`, `events` |
| `inbox` | what arrives from other threads | `task` |
| `poller` | waiting for readiness on Linux and macOS | `inbox` |
| `times` | the heap of the times that are waited for | |
| `pool` | the threads for blocking work | `inbox` |
| `wait` | `readable`, `writable`, `interrupt`, `sleep`, `work`, `signal`, `handler` for native files | `turns` |
| `events` | registered provider events | `turns` |
| `start` | an entry from its call to the exit code | `turns`, `events` |

- A file knows no type of a program. Functions that depend on a type get it as a parameter.
- Not in the runtime: files, output, time as a date, starting a thread for a program. A program gets them from a library.
- Emit qualified paths to the runtime crate.
- An operation originating a fault has `place: &'static str` as its last input and gives `Result<T, Failure>` with a text of `fault`. Operations such as `clear_try` forward an existing failure without a new site. Counts and positions of the language are `u32`.
- `libc` is the only crate that it needs: `epoll` and `eventfd` on Linux, `kqueue` on macOS, with the types of each system.
- The linker leaves out what a program does not use, so the reader of patterns costs nothing in a program without `new RegExp`.

## 8. Selection

| File | Owns | Excludes |
| --- | --- | --- |
| `options` | native provider recipes and output settings | resolving roots |
| `exports` | project resolved entries to Rust declarations and RUST_EXPORT | resolving requests, checking program reach |
| `links` | check Rust recipes at Supply positions, report RUST_LINK | matching ids, calling suppliers |
| `native` | the module of each native file in the output | its contents |
| `modules` | the path of each output module, its name in the crate, and what is defined in it | names inside |
| `names`, `taken` | the name of each function and constant in its module or class | names inside a function |

- Use the result of part 7's single shared `select`. Carry the first issue back before writing files.
- For `main()` see [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).
- **A library as output** is a crate with `lib.rs`. Each selected Rust entry has an alias in the root. Re-export it with `pub use` when its signature and behaviour already meet the safe contract. Otherwise emit a wrapper for loans, release or a host runtime context. Sibling native modules must use these entries or uphold the internal facts themselves. A `cname` produces a separate `extern "C"` symbol whose caller must meet the selected ABI and value requirements. A result that is a loan becomes `&'a T` with the lifetime of the input that `origins` names. For several possible origins limit the result to their common lifetime. Express nested borrowed parts on the safe boundary with the corresponding lifetime parameters, including on returned futures and owners. Keep storage fields private to the crate. For a representation that stores a raw address internally, expose a private-field wrapper carrying its borrow with `PhantomData`. Its safe methods must preserve exclusivity and the lifetime of the origin. A raw address alone provides no lifetime evidence. For released owners use the wrapper of part 3. For tasks use the host context of part 5. Return a started handle when every input loan ends on the first poll. If a loan stays live across a wait, return a Rust future bounded by the common lifetime of its backing. Only the client can poll it. A lifetime marker on a scheduled handle would allow a client to forget the handle and release the backing before the next scheduled turn.
- **Files for a target** (`name.rust.ts`), private modules (`internal`), ambient modules and installed Tsonic packages are finished in the shared compiler and its command. `Program` has only the module that is in force. The key of a module says which file it came from, and `site` gives that file for a message. The path of the output has the logical name, without `.rust`.
- Each [link](06-libraries.md#7-links-and-calls) supplies a path, argument and result conversions, safety and any delivery and close adapters.


## 9. Files of a build

    Selection + Cargo settings → Rust index → links and layout → emit → printer → root and manifest

Finish native binding and layout before printing. Diagnose missing, duplicate or incomplete bindings at the use that requires them.

    Cargo.toml                        in the root of the package, written by the user. `new` prints setup instructions
    src/                              the sources, with native files beside them
    out/rust/
      .tsonic                         the marker of the shared command
      main.rs or lib.rs               the attributes of the crate, its modules, the start or exports
      manifest.json                   versions, files, exports, types and package identities
      tsonic_types.rs                 records, unions and function types, only if there are any
      tsonic_program/m<module-id>.rs  one file for each module of the program

Keep module and instance numbers private. Qualify colliding exports by module. Expose selected signature types transitively under `types` with the names of section 6. Keep `tsonic_types` private. Record the public mapping in part 7's manifest. In memory give test clients the printed inputs. Alias the runtime sequences. Expose interface traits and opaque classes. Ordinary records have a field constructor and read accessors. Preserve adapters for loans and releases. No safe method constructs raw loan storage.

The user owns `Cargo.toml`. Its binary target points to the generated program.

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
        tsonic_runtime::start::run(|| m1::f0())
    }

Use `run` for synchronous main and `run_task` for task main. Both supply the thread loop and return an exit code. Wrap infallible completion in `Ok(())`.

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
