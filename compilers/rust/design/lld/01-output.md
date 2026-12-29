# 1. Output

[Selection rules](#selection-rules) govern Rust forms. [Part 8](08-tests.md#safety-boundary) fixes the safety boundary.
From `Program` to the files that `cargo build` reads: `src/tree`, `src/printer`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure
Each folder holds at most 20 units directly, preferably 15. A source, native implementation and expectations with the same stem form one unit. Subfolders and public library entry files, one per public module name, do not count. All private helpers count. The same limit applies to tests, scripts and the native platform. Files have at most 1,050 lines, and 500 are preferred. Functions have at most five explicit inputs and span at most 120 lines.
`test/architecture/structure.test.mjs` compares it with the disk in both directions. The test requires every implemented file and rejects unlisted additions. Update this inventory together with each file change. The test folders follow part 8. Generated output and package contents have their own inventories below.

    src/
      index.ts                what a caller of the backend can use
      tree/                   Rust as data
        attribute.ts          a Rust item or field attribute
        binding.ts            bindings: a wanted name, or none
        block.ts              the statements of a block
        expression.ts         expressions
        item.ts               items of a module: use, struct, enum, trait, impl, function, constant, static
        literal.ts            numbers, texts, truth values
        operator.ts           operators
        routine.ts            inputs, result, error, body, whether it is async
        rows.ts               rows of one type with lists of them
        run.ts                a list in the pool of one row type
        statement.ts          statements
        tree.ts               one output module
        type.ts               Rust value types, interned by closed type per tree
        usage.ts              bindings read or changed in a Rust expression
        driver.ts             closed calls and result duties of the selected executor
        instruction.ts        checked element and growth rows of a machine instruction
      printer/                the only place that produces text
        attributes.ts         print validated Rust attributes and escaped text
        access.ts             scope of a borrowed place
        code.ts               expressions and functions
        enum.ts               enums, their loans and the functions for their arms
        foreign.ts            native calls, type arguments and native iterator steps
        runtime.ts            closed runtime operation expression
        frame.ts              caller storage and direct frame creation
        module.ts             the use lines and the order of the items
        names.ts              names of bindings, global values and variant patterns
        loop.ts               loop opening, condition and jump spelling
        numbers.ts            numeric literals
        parts.ts              binding patterns for records and sequences
        statement.ts          statements, with the labels of blocks and loops
        struct.ts             structs, traits and their impl blocks
        types.ts              types
        words.ts              character and text literal escapes
        walk.ts               direct synchronous producer and consumer blocks
        writer.ts             the growing text with its indentation
        machine.ts            print the closed operations of part 10 with the expression printer
        driver.ts             entry and driver calls with explicit executor arguments
        release/              explicit destruction
          header.ts           shared release signatures, calls and executor arguments
          step.ts             iterative release of structs and enums
      layout/                 how values and loans are represented
        attributes.ts         resolve requested markers by identity
        box.ts                types that contain themselves, and which arm of a union is in a block
        class.ts              the struct of a class or a record: fields, what is derived
        deliveries.ts         result convention of each selected callable type and interface requirement
        environment.ts        the environment of each closure: in the frame or in a block
        layout.ts             the answers of all files
        packed.ts             physical storage and access of packed fields
        whole.ts              whole union inputs under selected call evidence
        loan.ts               choose the form under the checked access and support
        rounds.ts             native closure storage for a granted traversal
        shape.ts              the type of Rust for a closed type
        union.ts              Rust payload and arm forms for selected optionals
        view.ts               Rust names for selected deliveries
        driver.ts             selected hidden argument and its Rust type
        origins.ts            input indices and result loan origins shared by layout and emit
        carrier.ts            typed block, cell and atomic representations
      selection/              what is emitted, into which file, under which name
        arguments.ts          native class arguments, release plans and bounds at the use
        once.ts               prove the native one-shot callback representation at each selected call
        diagnostic.ts         failed compiler invariants with their original sites
        constructors.ts       separate field locals or contiguous storage for a published receiver
        exports.ts            the functions that a caller of the output can use
        identifiers.ts        Unicode identifier and normalization tables
        links.ts              external operations and what implements them
        modules.ts            which module becomes which file, and its name in the crate
        members.ts            selected class and routine names, constructor and method collisions
        names.ts              private identity names and public identifier escaping
        native.ts             Rust inputs, results and signatures for provider calls
        options.ts            what the caller selects
        structs.ts            which classes, records, unions and function types the output has, and in which file
      emit/                   from operations to the tree
        attributes.ts         attach attributes to closed items and check C signatures
        body.ts               one body, operation by operation
        module.ts             one output module
        routine.ts            the function of a body
        adapters/             calling the runtime and native code
          callback.ts           ordinary native callback, with the selected Fn bound
          conversion.ts         shared native element, tuple and range conversions
          entry.ts              bind the lifetimes of public results
          foreign.ts            native calls and callback selection
          runtime.ts            closed runtime operation selection
          plain.ts              a declared function or a native one as a function value
          driver.ts           map selected driver operations to closed calls
        control/              control flow and suspension
          control.ts            bind checked starts to native control blocks
          finalizer.ts          save the selected waiting payload and render one finalizer
          suspend.ts            waits, items, and requests of a sequence
        frame/                the state of the writer for one body
          choices.ts            shared ordered tests and their Rust patterns
          frame.ts              the state of one body: names, open expressions, statements
          link.ts               names from other modules, and the use lines they need
          source.ts             slot uses, operand placement and temporaries that only name a place
        operations/           operations of the checked body
          call.ts               calls: inputs, results, errors
          argument.ts           constant input modes and stable loan storage
          closure.ts            function values and calls of them
          compute.ts            arithmetic, comparisons and tests as an operation
          list.ts               operations of lists and slices
          prefix.ts             the executed source of a granted prefix at Replace
          parts.ts              taking a record, an array or a list apart
          transfer.ts           moves, copies, loans, stores
          machine.ts          select and validate machine instructions and their clone and end
          machine-input.ts    addresses and native fields for machine arguments
          job.ts              construction of a named worker from a checked constant
        releases/             the release plan and its edges
          ending.ts             one checked arrival and its Rust destination
          flags.ts              storage for ordered changes, sampled before writes
          release.ts            render action work, including failed ends
          step.ts               iterative destruction of recursive ownership groups
        slots/                storage and liveness
          operand.ts            apply shared placement before inlining a Rust expression
          space.ts              slots whose owner Rust cannot follow, and how they are declared
        types/                native types, function values and interfaces
          arrow.ts              the code of an arrow
          environment.ts        the struct of what an arrow has captured, and its two ends
          interface.ts          the trait of an interface and its impl for each class
          struct.ts             the struct of a class or a record with its release
          packing.ts            physical field declarations and packed alignment
          typing.ts             the type of Rust for a value, a loan, an input and a function value
          variant.ts            the enum of a union, its loan, and the ways between two unions
        values/               operations on values and places
          arm.ts                an owned value as an arm of a union
          array.ts              arrays and lists from their elements
          build.ts              struct literals from complete runs of checked stores
          constant.ts           constants in place and of a module
          number.ts             arithmetic, comparison, conversion and their checks
          place.ts              a place as an expression of Rust
          stable.ts             reuse of one evaluated place through a loan
          text.ts               text joins from checked parts
          union.ts              tests of an arm, a value in a wider union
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
      async/                task delivery, sequences and entry status
        sequence.rs           suspended sequences and async sequences
        traversal.rs          synchronous traversal and unopened inputs
        start.rs              an entry from its call to the exit code
        task.rs               the block of a task: start, wake, result, close
      collections/          lists and slices
        list.rs               what a list needs beside Vec
        slice.rs              parts of a list
      numbers/              numbers and conversions
        number.rs             conversions, wrapping arithmetic, powers
        number_text.rs        numbers as text, and back
        small.rs              binary16 and bfloat16 bit operations, rounding and conversions
      sharing/              recursive payloads and checked release
        block.rs              a block with one owner
        releases.rs           planned release of owners and collections
        steps.rs              the stack of pending releases
        atomic.rs             atomic scalar cells
        scope.rs              scoped workers
      storage/              addresses and representation
        function.rs           function values
        guard.rs              guard native calls, future polls and destruction
        machine.rs            typed blocks, initialized ranges and cell access
        place.rs              checked element and optional payload projection
        space.rs              a variable that Rust does not follow
        unknown.rs            opaque values at a native boundary
      text/                 UTF-8 text
        text.rs               the form of a text, copies, comparison, extension in place
        needle.rs             search by character or retained text
        position.rs           positions in retained text
        split.rs              splitting and replacement
        unicode.rs            generated case tables
        words.rs              comparison and case conversion
    reader/                reading crates and staging native package sources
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
      bytes.ts                an input of the compiler. host/backend/bytes.ts has the code for Rust.
      bytes.mjs               the same function on Node
      cargo.ts                what cargo metadata gives: packages, versions, features, places
      describe.ts             the answer to the shared compiler
      document.ts             the items of one crate, as rows
      addresses.ts            native storage evidence and address alternatives of a signature
      forms.ts                the form of a type in Tsonic, and its conversion
      overloads.ts            what a function, a method or a constructor of Rust is in Tsonic
      homes.ts                the public path, the names and the ids of the declarations
      json.ts                 the form in which cargo and rustdoc answer
      lifetimes.ts            where a loan of an input can go
      links.ts                the function behind each id, and what a call needs
      markers.ts              imported Rust attributes and derives
      native.ts               a native file against its declarations
      shapes.ts               structs, enums, traits and constants of a crate in Tsonic
      standard.ts             pinned public methods omitted by Rust documentation
      tool.ts                 what the reader needs from the computer: Cargo, rustdoc, cached signatures and files
      tool.mjs                the same functions on Node, only for building
      workspace.rs            inherited Cargo fields and dependencies for the native probe
      tool.rs                 the same functions in the finished command
      signatures.ts           the form of a type of Rust in Tsonic
    build/                  building with the released compiler
      target.d.ts             the declarations of what src/index.ts exports, for a caller in JavaScript
      binaries.mjs            stage the native command and npm platform packages from the launcher table
      bootstrap.mjs           compiler bootstrap inputs and package roots
      build.mjs               builds dist
      build-host.mjs          stage a requested Rust service, its provider and its static archive
      command-package.mjs     the command, libraries, src and the shared compiler as one package of Tsonic
      host-command.ts         optional reader entry for a checked project graph
      native-command.mjs      the finished command as a crate
      notices.mjs             collect terms for the standard library and the command's locked crates
      target-sources.mjs      native build entry to the shared source inventory
      target.mjs              what the build of the shared compiler has to know about this package
      identifiers.mjs         writes the Rust identifier ranges for the pinned Unicode edition
      unicode.mjs             build case conversion and context tables
    host/                 what the shared compiler leaves to the platform, for Rust (part 7, section 6)
      bitcast.ts              exact word and float conversions through std::primitive
      choice.ts               one of two values
      core.ts                 failures of the compiler itself
      input.ts                the bytes of a file
      list.ts                 a list with rows
      names.ts                numbers for texts
      unicode.ts              building a text
      utf8.ts                 a text from bytes
      words.ts                a hash of two words
      backend/                the modules that implement declarations of this backend
        bytes.ts                an input of the compiler from the bytes of a file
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
        native.test.mjs       exact approvals and remaining handwritten source files
        dependencies.test.mjs resolved Rust and npm graphs and runtime file inventory
        safety.test.mjs       precise sites, approved cases, emitted examples and forbidden trees
        approved.tsv          isolated sites and their exact decisions
        remaining.tsv         outstanding sites during conversion, deletions only
        structure.test.mjs    this list, the imports of section 2, the length of files
        rules.ts              import order, module inventories and structure constraints
        access.mjs            owners of native access and calling conventions
      output/
        lending.test.mjs      explicit copies and read loans
        places.test.mjs       direct places from part 3 and ordered tests from part 4
        entry.test.mjs        ordered calls and a single borrowed result per projection
        offsets.test.mjs      scalar boundaries through ordinary text library calls
        generators.test.mjs   producer delivery, claim and close
        joined.test.mjs       growth cost and ends at Replace
        prefix.test.mjs       explicit copies and permitted reuse
        propagation.test.mjs  bare errors, handlers and cleanup from part 4 section 5
        members.test.mjs      local constructors, method placement, loans and indirect delivery
        deliveries.test.mjs   plain and fallible private tables, public contracts and release
        output.test.mjs
        spelling.test.mjs     reserved names, nested operators and exact literals
        source.mjs            shared source to Rust output helper
        storage.test.mjs      move, replacement and conditional cleanup
        endings.test.mjs      common release suffixes and last failure delivery
        waits.test.mjs        task delivery, unread errors and close
      selection/
        native-owner.test.mjs   native resource transfers and allocation
        report.test.mjs         checked driver identities and host failure handoff
        runtime.test.mjs        machine actions and explicit addresses
        selection.test.mjs
      runtime/
        runtime.test.mjs
      programs/
        applications/
          console.test.mjs   build and run the common applications
          packages.mjs       collect source and supply the Rust platform crate
          print.rs           write the console fixture's output
          providers.mjs       native providers for application tests
        cases/
          cases.test.mjs
          generated.test.mjs
        entry.ts
        twice.test.mjs        synchronous application success and uncaught failure
        programs.test.mjs
        ticket.rs             hand-written provider for the checked Ticket trace
        ticket.test.mjs       selection through close on the validated hand program
        memory.test.mjs
      reader/
        libraries.test.mjs
        standard.test.mjs     Rust source and signature proof for the pinned standard methods
        client.mjs             installed Tsonic library client driver
        bounded.mjs            bounded inputs at native calls
      command/
        cli.mjs                 stage the command and run the same inputs on each host
        command.test.mjs
        manifest.test.mjs       package creation, Cargo manifests, paths and versions
        host-graph.test.mjs     ordinary and projected command builds
        native-requests.test.mjs  one native module selected through two packages
      self/
        self.test.mjs           compiler parity, nesting and host independence
      cost/
        measure.rs            compare answers and alternate the runs
        basics/
          hand.rs
        growth/
          hand.rs
        lists/
          hand.rs
        operations/
          hand.rs
        waits/
          clock.rs            a counted suspension for both clients
          main.ts             extra control transfers in the shared waits module
          hand.rs
        cost.test.mjs
      support/
        adapter.mjs           entries and links of the shared tests
        boundary/             native operations of the shared cases
          links.mjs           select native test declarations by shared identity
          native.rs           native operations and callbacks for the shared tests
          frame.mjs           include the executor used by the test entry
          frame.rs            drive a test future to completion
        build.mjs             cargo and rustc with limits
        emission.mjs          client arguments and result observations
        heap.rs               the allocator that counts
        join.mjs              many cases as one crate
        miri.mjs              runs in Miri
        program.mjs           compiles the sources of a folder
        temporary.mjs         isolated case directories
        temporary.test.mjs    check isolation of case directories

A file is split by subject.

## 2. Imports

The layers are tree, printer, layout, selection, emit and project. Import within a layer or from earlier ones. Machine units join the layer that owns their result. The instruction data belongs to tree, write to printer, driver to layout and call to emit. Keep import edges acyclic. The runtime is a separate crate.

| Folder | Reads of the shared compiler |
| --- | --- |
| `tree`, `printer` | base and platform, plus the typed carriers, actions, order values, numeric domains and predicates for machine instructions in part 10 |
| `layout`, `selection`, `emit`, `project` | [The checked program](../../../shared/design/HLD.md#5-core-program) through [the writer boundary](../../../shared/test/architecture/target-reads.mjs) |
| `reader` | `base`, `platform`, `lang:attributes` and path resolution in `describe.ts` through `node:path` |
| `command` | the shared command and its published inputs under the writer interface, the Rust API, selection and project, `reader`, host files, paths and process |

`src` and `reader` do not know each other. `command` knows both.

Keep task delivery and sequence close in `async`. The application driver supplies the executor. [Section 7](#7-runtime) lists the runtime dependencies.

### Common module names

The Rust index maps selected identities to paths, native bindings and Rust spellings.

## 3. What is read from Program

Pass ByName for project roots and ById for numbered entries to shared selection. Use the same selection for the command, native files and output. Resolve only Selection.attributes in order. Index Rust marks by their position in that list and read the subject and span at the supplied program position. Qualify local ids by body. Preserve ids across layout sharing.

Attribute a refusal about an export to `Entry.origin` supplied by selection. For `export { run as execute }` the diagnostic belongs to the selected name. The body origin still owns a failing operation in run. Neither a same-named type nor another export of run may supply this site.

Use OriginRole for attribution. Written, Acknowledged, Transfer, Temporary, Argument, Receiver, Result, Closing, Condition, Omitted and Suspension all retain the supplied span. ImplicitCopy also labels a prefix source. Only the permission at Write authorizes reuse. Acknowledged never overrides the Bound row.

| Reader | Input and native work |
| --- | --- |
| selection/modules | Schedule demand in shared order. Keep each reason, exporting home and first origin. Place an arrow with its owner. |
| selection/exports | Pass the choices to shared once. Keep its entries, names, demand and attributes together for discovery and output. |
| selection/links, selection/structs | Ask Supply for each selected operation including forwarders and callable constants. Validate each ABI and public native field. |
| layout | Read selection.contents for labelled parts, ownership groups, effects, Finish, visibility, loan and crossing facts. Choose Rust layout on inline candidates. |
| emit/frame | Follow nextReached for dependencies and reached in written order. Keep original ids. Entry does not imply completion. |
| emit/control and releases | Read answers and the writer interface `project` for Rust storage. Part 3 maps retained work and arrivals. |
| emit/operations | Read uses, conversions, flags, end proofs, live and frame at their own ids. Consult request on Loop and prefix on Write. Read operation failure separately from body effect. |
| emit/values | Use selection.contents for the active type of a constant. Follow components, owner and target. Keep slot names and origins distinct. |
| project | Resolve attributes by subject before erasure. Preserve distinct aliases. Use site, position and name. Part 5 supplies the entry and host context. |

Index only the selected demand, including End for a client-owned result at each exporting home. A skipped call alone contributes nothing. Read Outside for unknown suppliers and both directions of a crossing.

## 4. Tree

Give each output module a Tree. Rows refer to positions and lists in a pool. Emit supplies source names or hints for temporaries. The printer allocates local spellings.

| Kind | Rows |
| --- | --- |
| expression | reference, intrinsic, literal, member, element, load (`*p`), borrow (`&p`, `&mut p`), reference binding or input under G2 (`&p`, `&mut p`), call, call that can fail with its way out, a type as a function, struct with fields, arm of an enum, unary, binary, `as`, choice (`if c { a } else { b }`), array, `.await` |
| statement | evaluate, declare (`let x: T;`, `let mut x: T = …;`), assign, return, if, for or loop with a label, break and continue with a label, block with a label, ordered patterns or choice of a finalizer (`match`) |
| type | name with arguments, reference, array with its count, function pointer, `dyn` |
| item | use, struct, enum, trait, impl block, function, `const`, `static`, type name |

- **A call that can fail** uses `?` only for direct propagation with no intervening action or change of control. Otherwise the printer writes a match. Its error arm reaches the block for the checked failure route, including any required ends, finalizer or handler. No other row has a way out inside of an expression.
- **A method** has a closed instance like a free function. Pass the receiver first. Keep the instance in its selected home so specializations and overloads cannot collide. Reserve impls for Rust interfaces and adapters.
- **A struct** has its fields in the order of the layout and a list of what is derived ([part 2](02-values.md#10-copies)).
- Cast is numeric only. Use the access rows of [part 3, G1](03-loans-and-releases.md#5-rules-for-loans) for loans. BinaryOperator and Jump have distinct literal spellings in tree/operator and tree/statement. Convention carries independent wait, yield and contract facts. Only emit/routine for checked bodies and emit/adapters/foreign for native calls supply them.

## 5. Printer

- Indentation of four spaces, one statement on a line, parenthesize binary groups to preserve nesting. `rustfmt` is not run: it would add a tool to step 1 and changes nothing in the meaning.
- **Types of literals.** A number that stands alone has its suffix, `1i64`, unless the row says that its place gives the type.
- Use the selected field or element directly. Parenthesize a dereference when Rust requires it.
- Emit `#![forbid(unsafe_code)]` at every safe tree root. A crate with an approved sibling keeps safe modules under their own forbidden roots. An explicitly approved sibling boundary follows [the safety boundary](08-tests.md#safety-boundary). Test compilation of each tree and rejection of a forbidden operation.
- Keep warning lints enabled. Restrict an allowance to the specific item that needs it, such as an intentional deprecated re-export. Do not silence unused results, labels, mutability, assignments, unreachable code or needless parentheses crate-wide.
- In an application, emit each private union representation only when a type or a variant path uses it. A borrowed union can be the sole use. Keep library declarations available to external callers.
- Variant spelling and unused-variant allowances belong to the enum declaration alone. A release pattern names the variant directly, even when its payload ends recursively.
- A chain of branches needs a label only when an arm emits an exit to that label. Without such an exit keep the block. A payload match at the outer level of an assignment has no parentheses. Its enclosing operand supplies any grouping.
- A complete expression at an assignment, argument, return or test has no outer group. This includes a signed literal at its minimum. Group a negative literal when used as an operand of another operator. A method supplies its own receiver delimiters. The printer retains groups inside an expression for precedence, associativity, casts, dereferences and method receivers. Keep the same access boundaries on raw places and omit a nested access block when the enclosing access already covers that operation. A raw address of a direct dereference uses the pointer expression itself without reading its referent.
- Use immutable bindings for once-initialized constructor parts. A subsequent store to a part, a write through one of its fields or a mutable borrow requires a mutable binding. A consuming release takes a mutable receiver only when its hook borrows that receiver for change. A statement discarding a must-use result acknowledges it at that statement.
- A consuming method needs a mutable receiver only for a place that takes a mutable address or writes through the receiver. Its input is already initialized. Keep the saved failure immutable until the resuming arm consumes it. A finalizer may replace that transfer, so its saved value may be unused. An implementation returning a cleanup result needs an accumulator only when an action records a possible failure. Otherwise return success after the actions.
- Preserve authored names on methods and wrappers. An item outside Rust casing conventions gets only its own naming exception. Generated tagged types keep their disambiguating type and arm suffixes on that definition. A fixed field or case can be present solely for the storage contract. Restrict any dead-code exception to that declaration. Keep shared live-flag writes even on exits where Rust sees a redundant last assignment. Restrict an unused-assignment exception to the individual flag write. The uncommon_codepoints lint acts only at the crate root and is enabled unless an emitted authored identifier needs the existing Unicode spelling exception. Include private declarations in that check. The local casing exception covers mixed ASCII case and names whose Unicode case the target cannot classify.
- Keep parentheses only when Rust precedence, borrowing or evaluation order requires them. Verify nested projections and grouped expressions in `test/output/spelling.test.mjs`.
- **Depth.** The parser of Rust uses the native stack. `emit` gives a part a name at depth 100.

## 6. Names

In printer/statement.ts keep the active failure, the last failed end and the finalizer route and pending value under the reserved ts0_ prefix. A handler, a task or sequence delivery, a failed call and an end action all pass the active failure by the same internal spelling. A source binding named error remains visible during cleanup. Test an owner named error whose end runs before propagation of a different error.

[Section 9](#9-files-of-a-build) defines the public names and the private names of generated files. A caller uses `library::weigh` for the selected function `weigh` and `library::types::Row` for its public record type `Row`. For an ordinary record with a field `grams`, the caller can use `Row::new(41)` and read `*row.get_grams()`. A class with an invariant comes from an exported function. Its fields remain private. Internal numbers remain identity keys only.

Reserve each source spelling in its Rust namespace before assigning unnamed temporaries. Use module basename, type and callable names, field spelling and SlotName.text. Preserve safe lexical shadowing only when no earlier live binding is hidden. Apply the escaping rule below, then disambiguate collisions in declaration order with the first free suffix `_2`, `_3` and so on. Name unnamed values by role (`result`, `index`, `item` or `value`) with the same rule. Use the same chosen name at every declaration and use, including native adapters.

For a selected free function use its definition name in its module. For a method use its definition name in its owner. Reserve the worker names in that module, prelude constructors used unqualified in generated expressions and the Clone method used on a copied owner. When several closed bodies share a spelling, the first gets the available source name and later ones get free suffixes, skipping every reserved source name. Keep the worker key separate for generated traversal and fixed-export items. Every reference to the routine, including entries and trait deliveries, uses the selected path.

Use the published SlotName for a parameter or a local with a source name. Keep the spelling beside the generated storage role. Allocate authored binding words before unnamed slots in the same body. For ordinary unnamed slots use result for the function result, index for a position, item for loop state and value otherwise. Count stores at task delivery and sequence requests as well. Use a role word for an observed ordinary slot with a single established initialization. The number of syntactic stores alone cannot prove that a path writes twice. Keep protocol keys for pins, pending owners, construction and manual storage. Reserve the callback parameter within its generated scope. Resolve collisions within the body, including generated storage. Use the reserved ts0_ prefix for internal loop indices, iterators and decomposition helpers that can shadow an authored word inside a block. Reserve generator parameters only within that generator. Count assignments from catches and pattern destinations as well as ordinary stores. A use of a loan that only changes the referent does not reassign the binding. A mutable loan placed directly at a call as its callee leaves a read of the callable on a plain local or field. Count that read when the address cancels. A stored address still requires a mutable place. In emit/operations/prefix.ts a grow borrows both the destination and the incoming suffix for mutation. Count the suffix swap as a write to its local even when the suffix is a single text literal. Through a manual pointer only its pointee changes. Check an append of a trailing separator outside a loop. A bound parameter is already initialized. Preserve unused source declarations and their effects. A store inside a loop can initialize a hoisted local more than once. A traversal callback has its own declarations. Place any necessary spelling or unused binding allowance on that declaration alone. A store into an unread named binding, including a catch binding, keeps its evaluation and may allow unused_assignments on that store alone.

For structs, selection/members.ts allocates the nominal namespace of the checked program first. The external-site query precedes selection and uses the same allocation. Reserve source words before claiming collision suffixes, including generated helpers sharing that namespace. Then add record names in OutputStructs.types order from the selected alias or the shared Record code. Ask for a structural identity only for a record in that output. A worker module containing unused handle records must still allow a client to query the current thread. Keep the shared identity requirement for every selected structural name. Carry the table of names in layout/class.ts beside the routine paths. Read it for every declaration and reference. A private name does not select a public alias. Use selection.names for all public types. Qualify nominal collisions by the same module rule as entries in §9. Distinguish closed applications with the shared structural code. Use the selected alias or the writer interface's kind and code for structural types, including the collision extension. Keep both aliases when Rust permits. Reserve public spellings before helpers. Escape keywords with raw identifiers where possible. Encode invalid, reserved, NFC-changing or `ts0_` names under `ts0_` by scalar number. Fail incompatible fixed names at their source.

**Field spelling.** Use the checked field name in the emitted struct. The field index selects the escaped Rust word in the type's field order. Declarations, constructors, destructuring, projections, record getters, conversions and ends all use that word. Attribute selection still uses the field index. Use ts0_stride for a synthetic identity field. A source field named stride stays stride. Rust checks a field spelling on the containing struct. Put non_snake_case there only if a field needs it. Keep a parameter or getter allowance on that parameter or getter. The selected native layout keeps its own storage names. A recursive address step still requires field followed by the field number at its inventoried access. A typed descent has no such requirement. Capture environments keep their own position order. The field name table belongs in layout/class.ts. project/emission.ts fills it before emission from the selected structs and their storage forms.

## 7. Runtime

The npm package contains `runtime/`, a crate with the name `tsonic_runtime`. The program, the installed libraries and their native files all name it in their `Cargo.toml`, and Cargo gives them one copy. Its version is that of the command. `command/describe` compares the two and refuses another one with RUST_VERSION.

Stage the crate's `Cargo.toml` and all its Rust sources byte for byte. Exclude local build artifacts and the lockfile.
Verify both the content and the complete set of paths at packaging. Never append code to the crate root.
The pattern parser and evaluator come from `common:pattern`. A slash expression and dynamic construction both use
that library. Keep generated parser modules out of the runtime crate and the archive.

**Why no copy in the output.** The types of the runtime stand in the signatures of native files. With a copy in each output, a library would have the text of another crate than the program.

**Dependency policy.** The compiler, runtime, generated projects and distributed libraries may use Rust std and crates maintained by the Rust project at `github.com/rust-lang`. Node hosts use Node itself. Declare the Node operations in use locally. No external Node type packages in tools, tests or locks. Check each direct, indirect, build, platform, optional and proc macro dependency. A dependency of an approved crate needs its own decision. No third-party packages, C implementation or assembly wrapper. A user's independent dependencies belong to the user. Do not impose this distribution rule on their project.

Call the platform directly first. Write missing pure calculations once in ets. For facilities a target lacks, use the common ets library built for Rust with fixed exports on Linux x64 and Apple silicon. Each boundary needs its own approved operation and premise. Report any ets gap to core before choosing handwritten Rust. Remove obsolete helpers with their last use. A current need for an operation does not approve its existing implementation.

| Runtime file | Obligation |
| --- | --- |
| `lib.rs` | The generated program and native providers need one crate root and the same types and traits. |
| `fault.rs` | Rust errors carry neither a checked Tsonic site nor the report and delivery states of that failure. |
| `async/sequence.rs` | Native futures have no request, item, close and error handoff. Retain only those operations. |
| `async/start.rs` | Convert a selected entry result to process status. The selected driver owns the event loop. |
| `async/task.rs` | Native futures are lazy. Start at Call and retain the outcome until wait or close. |
| `async/traversal.rs` | A consumer exit has to close the producer before the checked destination resumes. |
| `collections/list.rs` | Keep only size checks, controlled allocation, and ordered or failing ends missing from Vec. |
| `collections/slice.rs` | Translate bounds and split failures at their original sites. Direct Rust slices replace unchecked projections. |
| `numbers/number.rs` | Built-in conversions and arithmetic do not record Tsonic fault sites or all domain checks. |
| `numbers/number_text.rs` | Join needs shortest spelling in the original numeric domain. |
| `numbers/small.rs` | Round to the selected 16-bit format once. |
| `sharing/block.rs` | A unique box breaks a recursive size cycle. It has no indexed slots. |
| `sharing/releases.rs` | A Rust destructor cannot return a failure. Keep explicit end order and precedence for these duties. |
| `sharing/steps.rs` | Deep recursive ends need bounded native stack use and the last failure. Use typed owned work. |
| `storage/function.rs` | A stored heterogeneous callable can owe an explicit capture end. Direct function items and closures need no handle. |
| `storage/guard.rs` | Native panic containment covers entry, suspension and destruction at the host boundary. |
| `storage/machine.rs` | Retain the allocation layout and typed holes. Each read, move or cell projection has the proof of part 10. |
| `storage/place.rs` | Saved checked indices and disjoint typed projections. |
| `storage/space.rs` | Conditional native storage for separately tracked initialized parts. |
| `text/text.rs` | Static literals and retained ranges share a backing without copying. Prefer str for transient reads. |
| `sharing/atomic.rs` | Provide a sequentially consistent cell for each supported scalar. |
| `sharing/scope.rs` | Join the borrowed work before the scope ends and deliver failures. |
| `storage/unknown.rs` | Retain handle identity and the full range of each numeric representation. |
| `text/needle.rs` | Give character and substring search the same byte boundary operations. |
| `text/position.rs` | Keep each offset on a UTF-8 boundary of its original backing. |
| `text/split.rs` | Split and replace with checked size and boundary handling. |
| `text/unicode.rs` | Supply only the pinned case mappings and context classes used by text conversion. |
| `text/words.rs` | Use the language ordering and the context of the original string for case conversion. |

- A file knows no type of a program. Functions that depend on a type get it as a parameter.
- Not in the runtime: files, output, time as a date, starting a thread for a program. A program gets them from a library.
- Emit qualified paths to the runtime crate.
- An operation originating a fault has `place: &'static str` as its last input and gives `Result<T, Failure>` with a text of `fault`. Operations such as `clear_try` forward an existing failure without a new site. Counts and positions of the language are `u32`.

## 8. Selection

Pass the choices to `select(program, choices)` once. Rust options carry links, target settings and choices.
Do not expose report or loop selectors. The same selection determines the manifest, layouts, release-only
dependencies and emitted calls. Resolve the selected driver operations by their external identities in
the used list, including host and claim. A Rust link position is local to that list.


| File | Owns | Excludes |
| --- | --- | --- |
| `options` | native link recipes and output settings | resolving roots |
| `exports` | pass the shared selection to both consumers and report a selection issue as RUST_EXPORT | resolving requests, checking program reach |
| `links` | check Rust recipes at Supply positions, report RUST_LINK | matching ids, calling suppliers |
| `native` | provider signatures for the selected Rust calls | reading native files |
| `arguments`, `structs` | validate native bounds, storage and required fields | resolving names |
| `constructors` | choose storage for the published receiver. A field local keeps each original operation and order. Grouping stores would require the writer interface construction. | detecting a constructor or regrouping stores |
| `modules` | the path of each output module, its name in the crate, and what is defined in it | names inside |
| `names`, `identifiers` | private names by identity and stable Rust spelling of public names | names inside a function |

- Use the result of part 7's single shared `select`. Carry the first issue back before writing files.
- For `main()` see [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).
- **A library as output** is a crate with `lib.rs`. Each selected Rust entry has an alias in the root. Re-export it with `pub use` when its signature and behaviour already meet the safe contract. Otherwise emit a wrapper for loans, release or a host runtime context. Sibling native modules must use these entries or uphold the internal facts themselves. A `cname` produces a separate `extern "C"` symbol whose caller must meet the selected ABI and value requirements. A result that is a loan becomes `&'a T` with the lifetime of the input that `origins` names. For several possible origins limit the result to their common lifetime. Express nested borrowed parts on the safe boundary with the corresponding lifetime parameters, including on returned futures and owners. Keep storage fields private to the crate. For a representation that stores a raw address internally, expose a private-field wrapper carrying its borrow with `PhantomData`. Its safe methods must preserve exclusivity and the lifetime of the origin. A raw address alone provides no lifetime evidence. For released owners use the wrapper of part 3. For tasks use the host context of part 5. Return a started handle when every input loan ends on the first poll. If a loan stays live across a wait, return a Rust future bounded by the common lifetime of its backing. Only the client can poll it. A lifetime marker on a scheduled handle would allow a client to forget the handle and release the backing before the next scheduled turn.
- **Files for a target** (`name.rust.ts`), private modules (`internal`), automatic imports and installed Tsonic packages are finished in the shared compiler and its command. `Program` has only the module that is in force. The key of a module says which file it came from, and `site` gives that file for a message. Only the selected module id enters the private file path. This keeps same-named files of different package instances distinct.
- Each [link](06-libraries.md#7-links-and-calls) supplies a path, argument and result conversions, safety and any delivery and close adapters.

## 9. Files of a build

    Selection + Cargo settings → Rust index → links and layout → emit → printer → root and manifest

Finish native binding and layout before printing. Diagnose missing, duplicate or incomplete bindings at the first selected use. For a native class use the first selected call or Type demand of part 6 §7. A complete recipe with a wrong conversion, path or effect blames its declaration.

    Cargo.toml                        in the root of the package, written by the user. `new` prints setup instructions
    src/                              the sources, with native files beside them
    out/rust/
      .tsonic                         the marker of the shared command
      main.rs or lib.rs               the attributes of the crate, its modules, the start or exports
      manifest.json                   versions, files, exports, types and package identities
      tsonic_types.rs                 records, unions and function types, only if there are any
      tsonic_program/m<module-id>.rs  one file for each home with Code demand

Keep module and instance numbers private. A private module uses the last component of its checked logical name without the final .ts. Use language for the nameless language module. Assign these names in first Code demand order by section 6, reserving the root modules of exported paths, the generated modules and linked paths. Keep the file attribute numeric even for equal basenames in separate packages. RustOptions.modulePrefix is empty in a standalone crate. An embedding can supply a reserved ts0_ identifier prefix for private module words before Rust keyword escaping. Qualify colliding exports by module. If two homes still have the same qualified spelling, prefix both paths with a reserved `ts0_package_` segment containing the escaped checked package instance. Thus two packages a and b exporting `common/main` give `ts0_package_a::common::main` and `ts0_package_b::common::main`. Use this rule for entries, public types and their helpers. Source order and private ids cannot choose a winner. Expose selected signature types transitively under `types` with the names of section 6. Keep `tsonic_types` private. Record the public mapping in part 7's manifest. In memory give test clients the printed inputs. Alias the runtime sequences. Expose interface traits and opaque classes. Ordinary records have a field constructor and read accessors. Preserve adapters for loans and releases. No safe method constructs raw loan storage.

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

`cargo add`, `cargo update`, `cargo build` and an editor work in the root as in every project of Rust. The versions, the profile, the features and `Cargo.lock` are where Rust has them, and nothing is copied from one manifest into another. `cargo metadata` reads this file before the output exists (R20). This is rule B3 of the module contract, and the same form as on JavaScript, where `package.json` in the root belongs to the output in `out/js`. A library as output has `[lib]` with `path = "out/rust/lib.rs"`.

**`main.rs`:**

    #[path = "tsonic_program/m1.rs"]
    mod main;
    fn main() -> std::process::ExitCode {
        tsonic_runtime::start::plain(|| main::main())
    }

Use `plain` for final status. Call the selected start wrapper, or synchronous main if the wrapper is absent.
Wrap infallible completion in `Ok(())`. The selected launch body owns the event loop. Read the failure
of the chosen entry at its index in the selected bodies. A library emits no implicit start.

- **Native files of the package itself** are modules of the same crate and compiled in place with `#[path]` (rule B2). They can use every crate of `Cargo.toml`.
- **Native files of an installed library** are modules of the crate of that library, which its own `src/native.rs` names. The output calls `node_rust::fs_file::open`. So Cargo resolves what a library needs, and a program does not have to know it ([part 6](06-libraries.md#8-native-files)).
- **`tsonic_types.rs`.** A closed record or union is one type in the whole program, so it has one definition in a place that every module can import. Modules of one crate can refer to each other in a circle.

**Building an application.** The command prints this line after a build ([part 7](07-command.md#4-check-and-build)):

    cargo build --release

## 10. Tests

| Proof | Group |
| --- | --- |
| the list of section 1, the imports of section 2, the length of files | structure |
| the text of each row of the tree. Exercise every reserved word as a public function name and field. For inputs and locals exercise every legal binding and require a syntax error for a reserved Tsonic binding. Include `$` and classes named `Vec`, `Option`, `String` and `Result` | output |
| both nestings of each type-correct pair of binary operators, compared with independently calculated answers in a Rust client | output |
| a file beside a folder of its name with a native file each | command |
| modules in a circle; a record and a union that several modules use | cases |
| an exported function of each form called from Rust | programs |

[Part 8](08-tests.md) describes the groups.

## Selection rules

Use the checked program and the published target queries. Each implementation row selects a Rust form under its stated conditions. Apply the enclosing rules for evaluation, rights, effects, cleanup and layout to every row. The Rust column shows a fragment, a selection rule or a boundary where no code runs. Names in examples stand for the selected declaration. A missing optional grant keeps the more general **safe** form. Missing required evidence is a compiler defect.

1. Use a place for an immediate observation or update. Read the old value before the right side. Save each selected index and check it at the specified step. On failure of the right side do not write. At replacement follow Install even when an old end fails if that route requires it.
2. Use references for lasting loans. Form a call reference to the exact selected field when the supplied use interval ends there. Keep an earlier evaluation point unless placement permits delaying it. Save a selector under the same backing and rights if an intervening operation separates selection from access. No second analysis of source aliasing.
3. Use Rust moves and locals for construction. Use `Option::take` for a conditional outstanding duty when Rust's own move tracking cannot express the required end. Keep each installed field separate until completion. On failure consume only installed parts, backwards. Keep following each FailedEnd, including subsequent failures that replace the pending error.
4. Use an item, closure or `impl FnMut` for a statically known function. Choose `Fn` or `FnOnce` when appropriate. Keep a borrowed capture as a reference. Use `Cell` only for shared access to a copyable cell and `RefCell` only for required dynamic interior access with a proved nonconflicting interval. A boxed trait object requires a stored or mixed concrete shape. Fallible ends use explicit typed methods.
5. Use a value or reference for an ordinary class. Its own methods implement sharing. Only carrier rows select the instructions of [part 10](10-machine.md).
6. Borrow text as `&str`. Keep an owned `String`, a literal as static text, and a shared source with checked offsets only where a copy, position or retained range must keep the bytes alive. Validate foreign bytes once on entry. No rescanning a valid string. Keep growth amortized and retain a checked prefix through failure.
7. Await directly when the call starts exactly at the wait and all close and error routes agree. Otherwise start at Call, pin a contained pending future locally, and keep a delivery or explicit close path. Box only stored, recursive or handed-on frames needing stable indirection. No target inference of readiness. Without a shared answer use the full possibly pending form.
8. A user collection exposes ordinary calls and loans. Keep their order, even if a Rust collection offers a superficially similar operation.
9. Use `for` for a granted traversal with equivalent step, exits and cleanup. Use `while` only with the shared header grant and equivalent continue semantics. Otherwise keep the checked loop with a break. Label only outer exits, a real step or a required continuation.
10. Name functions, modules, types, fields and bindings from their source declarations. Use the deterministic collision rule of part 1. Nest an ordered producer only under its own grant. Retain a binding for multiple uses, a live duty, a control join or a required evaluation point. Print width-correct constants directly. Keep compiler diagnostics enabled.

## Row conventions

The source examples identify the checked distinction. Infallible fragments assume the corresponding path is possible and omit unrelated cleanup. A helper with `?` denotes propagation only when the failure route goes straight to the caller. Otherwise bind the error and run the selected work. An explicit end may be ordinary destruction only when its position, effect and order agree.

For collections keep the language count representable before every growth. For indexing, slicing, insertion, exchange and split, evaluate arguments and the specified checks once in order. The native method follows success. No Rust panic can replace a source failure. Preserve the checked failure site even when a provider returns an error.

A type, subject, state or origin row can constrain another row without emitting any standalone text. The table uses the closed grammar in the checked program, including the position of each alternative. `ClassType`, `RecordType`, `UnionType`, `Signature` and `LibraryType` use the class, record, union, function and individual library rows. `Wildcard`, `SelfType`, `Variable`, `ConstructorType`, `StaticCalculation`, `Application`, `OpenNumber`, `OpenCompute`, `Quoted`, `OpenTarget`, `EvaluationTarget` and `RequirementTarget` resolve before executable output.

### Names and placement

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Names` | `const total = sum(xs)` | SlotName.text, declaration identity and scope | `let sum = 0i32` |
| `Unnamed` | `const [x] = xs` | Absent name or pattern name without text | `let value_2 = next()` |
| `Modules` | `export function run(): void {}` | Module, Entry, main, alias and selection | `mod main for main.ts` |
| `ById` | `export function f(): void {}` | Chosen entry id | `crate::main::score(true)` |
| `ByName` | `export function f(): void {}` | Chosen root and name | `score(true)` |
| `Ordered` | `f(a(), b())` | nesting at site in operand order | `f(a(),b())` |
| `Late` | `f(xs[i], change(xs))` | Late or mixed observation requires the late proof | `let x = a()` |
| `Placement here` | `return f(x)` | At.here, consecutive safe suffix | `f(g())` |
| `Placement saved` | `use(x, bump(x))` | Keep evaluation point without grant | `let x = g()` |
| `Original` | `see(p.x)` | At.original, place and via, preserve conversions | `read(&x)` |
| `Silent omission` | `!ok` | spares only | `()` |
| `Construction` | `const p = { x: a, y: b }` | construction grant and ordered stores | `Row { x, y }` |
| `PrefixSource.Direct` | `s = s + t` | prefix, canGive and runtime uniqueness at Replace | `s.push_str(t) only at Replace with an authorized prefix` |
| `PrefixSource.Arm` | `s = ok ? s + a : s + b` | Choice way and store for each source | `Save the executed arm. Extend at its authorized Replace.` |
