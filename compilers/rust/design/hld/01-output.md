# 1. Output

[Selection rules](#selection-rules) govern Rust forms. [Part 8](08-tests.md#safety-boundary) fixes the safety boundary.
From `Program` to the files that `cargo build` reads: `src/tree`, `src/printer`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure
Each folder holds at most 20 units directly, preferably 15. A source, native implementation and expectations with the same stem form one unit. Subfolders and public library entry files, one per public module name, do not count. All private helpers count. The same limit applies to tests, scripts and the native platform. Files have at most 1,050 lines, and 500 are preferred. Functions have at most five explicit inputs and span at most 120 lines.
`test/architecture/structure.test.mjs` compares it with the disk in both directions. The test requires every implemented file and rejects unlisted additions. Update this inventory together with each file change. The test folders follow part 8. Generated output and package contents have their own inventories below.

    src/
      index.ts                Rust backend API and assembly entry.
      emit/
        attributes.ts           Attach attributes to closed items and check C signatures.
        body.ts                 One visit to the closed body in its selected execution domain.
        module.ts               One Rust module for the selected layout and body identities.
        routine.ts              Rust signatures, execution form and completion of one native item.
        adapters/
          callback.ts             Ordinary native callback, with the selected Fn bound.
          conversion.ts           Shared native element, tuple and range conversions.
          driver.ts               Map selected driver operations to closed calls.
          entry.ts                Bind the lifetimes of public results.
          foreign.ts              Native calls and callback selection.
          plain.ts                Native function values for the supplied invocation.
          runtime.ts              Closed runtime operation selection.
        cleanup/
          ends.ts                 Native consumption at a selected end, and duty flag updates.
          entries.ts              The recursion of departures and ends: an entry, its steps, their failures and the installation.
          general.ts              Questions about the supplied general plan, and the exchange that takes a displaced value.
          input.ts                What a cleanup receives, its entry flags and the projection of the plan.
          route.ts                The questions about the way of a departure, and the arrival at its target.
        expressions/
          adjacent.ts             Results of calls that stay in the operand that uses them.
          calls.ts                The native call boundary after child evaluation.
          construction.ts         Installation into one typed receiver in selected order.
          growth.ts               Appending to the place of a store instead of a copy of its list or text.
          expression.ts           Typed expression recursion and the consumption of each operand at its use.
          places.ts               Prepared Rust lvalues.
          receiver.ts             The receiver of a constructor whose fields arrive one by one.
          results.ts              Results of statements and arms that reach no value.
          separate.ts             The names of the fields that leave a holder at an event.
          use.ts                  The observation of a place and the consumption of a value at its use.
        frame/
          arms.ts                 The match that lends several parts of one arm.
          bindings.ts             Native homes for the selected declarations, implicit inputs and storage obligations.
          events.ts               Direct phase and context reads in the current activation.
          frame.ts                The native routine, current block and named joins under construction.
          link.ts                 The Rust output under construction and its immutable module inputs.
          separated.ts            The fields that have left their holder in the open blocks.
          source.ts               The body read for one admitted host body.
        operations/
          job.ts                  The selected native job adapter.
          list.ts                 Safe slice, bounds and split operations.
          machine.ts              Admitted Rust machine operations.
        releases/
          step.ts                 One native field or child end for a selected type.
          work.ts                 Typed queues for recursive owner destruction.
        statements/
          chain.ts                The failing calls at the end of a block, joined before its last release.
          exits.ts                Rust transfers out of lexical constructs and through a saved finalizer.
          declaration.ts          The storage and initializer of an authored local.
          finalizers.ts           Errors that leave a finalizer, waits that suspend it and returns that pass through it.
          iteration.ts            Native phases of a traversal, including the close edge.
          patterns.ts             Borrowed optional patterns in true branches.
          statement.ts            The single recursive dispatcher for selected statements.
          stores.ts               The replacement cut and the single installation into a prepared place.
        suspension/
          close.ts                Unopened and paused close with a single owner.
          resume.ts               Typed activation fields and continuation placement.
          terminal.ts             The last await of a task whose result and last release share one end.
        types/
          arrow.ts                The code of an arrow.
          environment.ts          The struct of what an arrow has captured, and its two ends.
          generic.ts              Declared parameters and arguments at type and call occurrences.
          interface.ts            The trait of an interface and its impl for each class.
          packing.ts              Physical field declarations and packed alignment.
          promise.ts              Implementations of Send and Sync that a class promises.
          release.ts              Arguments, bounds and operation witnesses of explicit ends.
          struct.ts               The struct of a class or a record with its release.
          typing.ts               The type of Rust for a value, a loan, an input and a function value.
          variant.ts              The enum of a union, its loan, and the ways between two unions.
        values/
          arm.ts                  Projection and packing of Rust enum payloads.
          held.ts                 The uses that can meet a changing loan below an arm.
          array.ts                Construction of fixed Rust arrays.
          constant.ts             Constants in place and of a module.
          number.ts               Native Rust scalar arithmetic and conversions.
          storage.ts              Conversion of a native field at its read and its store.
          text.ts                 Construction of a native String.
          union.ts                Rust enum tests and widening.
          view.ts                 Native interface views.
      layout/
        attributes.ts           Resolve requested markers by identity.
        box.ts                  Types that contain themselves, and which arm of a union is in a block.
        carrier.ts              Typed block, cell and atomic representations.
        class.ts                The struct of a class or a record: fields, what is derived.
        bounds.ts               Selected static trait witnesses and forwarded generic obligations.
        definitions.ts          Rust storage and signature requirements on shared generic groups.
        ends.ts                 Physical destruction and native drop decisions before definition selection.
        deliveries.ts           The selected native callable representation.
        driver.ts               Selected hidden argument and its Rust type.
        environment.ts          Rust environment declarations, lifetimes and adapter names.
        layout.ts               Native forms for selected types, loans and ends.
        loan.ts                 Choose the form under the checked access and support.
        origins.ts              The lifetimes of a signature, from the origins of its result.
        packed.ts               Physical storage and access of packed fields.
        shape.ts                The type of Rust for a closed type.
        union.ts                Rust payload and arm forms for selected optionals.
        view.ts                 Rust names for selected deliveries.
      printer/
        access.ts               Scope of a borrowed place and the patterns that reach below an arm of a union.
        attributes.ts           Print validated Rust attributes and escaped text.
        condition.ts            Native choices and coalescing expressions.
        code.ts                 Expressions and functions.
        driver.ts               Entry and driver calls with explicit executor arguments.
        enum.ts                 Enums, their loans and the functions for their arms.
        files.ts                Printed files with native variant and static names.
        foreign.ts              Native calls, type arguments and native iterator steps.
        loop.ts                 Native loop syntax and labelled break or continue.
        machine.ts              Print the closed operations of part 10 with the expression printer.
        names.ts                Names of bindings, lifetimes, global values and variant patterns.
        numbers.ts              Numeric literals.
        parts.ts                Binding patterns for records and sequences.
        runtime.ts              Closed runtime operation expression.
        statement.ts            Rust statements and typed transfers to enclosing labels.
        struct.ts               Structs, traits and their impl blocks.
        types.ts                Types.
        words.ts                Character and text literal escapes.
        writer.ts               The growing text with its indentation.
        modules/
          directories.ts          Inline module declarations and relative source paths.
          imports.ts              Rust item paths, scope conflicts and use declarations.
          module.ts               The use lines and the order of the items.
          routines.ts             Methods by owner and lifetime signature, functions and their free adapters.
        release/
          header.ts               Shared release signatures, calls and executor arguments.
          step.ts                 Iterative release of structs and enums.
          work.ts                 Rust target support for work.
      project/
        emission.ts             One output using a single selection and its published program.
        exposure.ts             Public type aliases for selected entry signatures.
        manifest.ts             The data of manifest.json.
        references.ts           Imported names by consuming file and selected declaration.
        start.ts                StartModule for main.rs or lib.rs.
      selection/
        arguments.ts            Native class arguments, release plans and bounds at the use.
        constructors.ts         Placement for the selected receiver.
        diagnostic.ts           Failed compiler invariants with their original sites.
        exports.ts              One selection from the published assembly and device admission.
        identifiers.ts          Unicode identifier and normalization tables.
        links.ts                External operations and what implements them.
        members.ts              Selected class and routine names, constructor and method collisions.
        modules.ts              Which module becomes which file, and its name in the crate.
        names.ts                Private identity names and public identifier escaping.
        native.ts               Rust inputs, results and signatures for provider calls.
        once.ts                 Callback adapters for the supplied invocation and release obligations.
        options.ts              What the caller selects.
        structs.ts              Which classes, records, unions and function types the output has, and in which file.
      tree/
        attribute.ts            A Rust item or field attribute.
        binding.ts              Bindings: a wanted name, or none.
        block.ts                The statements of a block.
        choices.ts              Closed Rust choices for expressions, entries, fields and local storage.
        driver.ts               Closed calls and result duties of the selected executor.
        expression.ts           Expressions.
        instruction.ts          Checked element and growth rows of a machine instruction.
        item.ts                 Items of a module: use, struct, enum, trait, impl, function, constant, static.
        literal.ts              Numbers, texts, truth values.
        operator.ts             Operators.
        routine.ts              One selected native routine with its calling convention.
        rows.ts                 Rows of one type with lists of them.
        run.ts                  A list in the pool of one row type.
        statement.ts            Rust statements, labelled joins and explicit execution boundaries.
        tree.ts                 One complete Rust module, native names and expression rows.
        type.ts                 Rust value types, interned by closed type per tree.
        usage.ts                Bindings read or changed in a Rust expression.
        work.ts                 Rust syntax for work.
    runtime/                the crate tsonic_runtime
      Cargo.toml            its name, version and the one crate that it needs, libc
      lib.rs                the modules, and the names that native files use
      fault.rs              the error of the language
      async/                task delivery, sequences and entry status
        sequence.rs           suspended sequences and async sequences
        traversal.rs          synchronous producer and cursor requests with explicit close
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
        native.rs             the storage of a foreign owner and its lent slice
        machine.rs            typed blocks, initialized ranges and cell access
        place.rs              checked element and optional payload projection
        space.rs              lifetime-bound aggregate and zero-extent marker
        unknown.rs            opaque values at a native boundary
      text/                 UTF-8 text
        text.rs               joins of native UTF-8 parts
        needle.rs             search by character or borrowed text
        position.rs           byte offsets checked against the receiver
        split.rs              splitting and replacement
        words.rs              comparison, conversion and extension
    reader/                reading crates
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
      json.ts                 the answers of cargo and rustdoc as one table
      lifetimes.ts            where a loan of an input can go
      loaded.ts               one inspected crate, kept for all its modules and questions
      links.ts                the function behind each id, and what a call needs
      markers.ts              imported Rust attributes and derives
      native.ts               a native file against its declarations
      shapes.ts               structs, enums, traits and constants of a crate in Tsonic
      standard.ts             pinned public methods omitted by Rust documentation
      tool.ts                 what the command needs from the computer: Cargo, rustdoc, states and contents of files
      tool.mjs                the same functions on Node, only for building
      probe.rs                direct Cargo products and Rustdoc arguments for native modules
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
    host/                 what the shared compiler leaves to the platform, for Rust (part 7, section 6)
      bitcast.ts              exact word and float conversions through std::primitive
      choice.ts               one of two values
      core.ts                 failures of the compiler itself
      input.ts                the bytes of a file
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
      documents.ts            a document of the reader as the content of an entry
      inspection.ts           a document from the store, or from rustdoc on a miss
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
        adjacent.test.mjs     results of calls that stay in their operand
        lending.test.mjs      explicit copies and read loans
        owner-boundaries.test.mjs   thread promises with safe sibling modules
        places.test.mjs       direct places from part 3 and ordered tests from part 4
        projections.test.mjs  checked element access and payload bindings across both outcomes
        ownership.test.mjs    input order, owner transfer and generic cleanup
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
          emission.test.mjs   the emitted form of selected cases
          generated.test.mjs
        readings/
          readings.test.mjs   the shared readings on this target
          broker.mjs          sources of the broker reading
          emit.mjs            emission of one reading
          native.mjs          native providers of the readings
          sizes.mjs           sizes of the output
          sources.mjs         sources of the readings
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
        bridges.test.mjs        run local channel, child, address and watch clients with the staged compiler
        host-graph.test.mjs     ordinary and projected command builds
        inspection.test.mjs     the exact questions to the tools, and nothing left behind
        shutdown.test.mjs       unclaimed tasks at the end of a program return every block
        native-requests.test.mjs  one native module selected through two packages
        threads.test.mjs        jobs of a scope and a condition on real threads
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
        warnings.sh           force warnings only for test workspace crates
        warnings.test.mjs     which rustc warnings a source origin excuses

A file is split by subject.

## 2. Imports

The layers are tree, printer, layout, selection, emit and project. Import within a layer or from earlier ones. Machine units join the layer that owns their result. The instruction data belongs to tree, write to printer, driver to layout and call to emit. Keep import edges acyclic. A recursion has one owner: `cleanup/entries.ts` for departures and ends, `expressions/expression.ts` for expressions with their calls, `statements/statement.ts` for statements. What these files ask stands in files below them. An expression can contain blocks. The expression printer writes them through `BlockPrinter` of the Writer, which `printer/statement.ts` implements. The runtime is a separate crate.

| Folder | May use |
| --- | --- |
| src/tree | |
| src/printer | src/tree |
| src/layout | src/tree |
| src/selection | src/layout, src/tree |
| src/emit | src/layout, src/selection, src/tree |
| src/project | src/emit, src/layout, src/printer, src/selection, src/tree |
| src | src/layout, src/project, src/selection |
| reader | |
| host/backend | |
| host | |
| command | reader, src, src/layout, src/project, src/selection |

The printer owns the printed file record. Project collects these records and the command writes them through the project result.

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

[Writer entry](writer.md#1-entry) defines the assembly and selection boundary. Use [the forty answers](body-answers.md) for all program and body decisions. Project roots use ByName and explicit entries use ById. Keep selection.facts.attributes in supplied order. Each attribute refers to the immutable program's subject, arguments and site.

Attribute a refusal about an export to its selected Entry.origin. A failure inside that function keeps its own operation or end site. Preserve the related declaration on a link error. Use the stored SourceSite for generated actions too.

Use the selected demand in published order, including End for a client-owned result at each exporting home. Resolve supply for selected entries and native declarations. Use the selected external contracts and crossing directions for callbacks. Never walk proof operations. The [body readers](writer.md#2-body-and-binding-access) are the only route to executable semantics.

## 4. Tree

The tree owns its rows. Give a newly constructed expression to the frame by value and pass it directly to the row store. Each insertion transfers one row to the underlying list. Inspection through an ID borrows the installed row.


Give each output module a Tree. Rows refer to positions and lists in a pool. Emit supplies source binding names and hints for necessary unnamed bindings. Omitted events produce no declarations, assignments or placeholder lines. The printer allocates local spellings.

| Kind | Rows |
| --- | --- |
| expression | reference, intrinsic, literal, member, element, load (`*p`), borrow (`&p`, `&mut p`), reference binding or input under G2 (`&p`, `&mut p`), call, call that can fail with its way out, a type as a function, struct with fields, arm of an enum, unary, binary, `as`, choice (`if c { a } else { b }`), array, `.await` |
| statement | evaluate, declare (`let x: T;`, `let mut x: T = …;`), assign, return, if, for or loop with a label, break and continue with a label, block with a label, ordered patterns or choice of a finalizer (`match`) |
| type | name with arguments, reference, array with its count, function pointer, `dyn` |
| item | use, struct, enum, trait, impl block, function, `const`, `static`, type name |

- **A call that can fail** uses `?` only for direct propagation with equivalent automatic ends under [part 4](04-functions.md#5-calls-and-results). Otherwise the printer writes a match. Its error arm reaches the block for the checked failure route, including any required ends, finalizer or handler. No other row has a way out inside of an expression.
- **A method** has a closed instance like a free function. Pass the receiver first. Keep the instance in its selected home so specializations and overloads cannot collide. Use inherent impls for local members under part 4.
- **A struct** has its fields in the order of the layout and a list of what is derived ([part 2](02-values.md#10-copies)).
- Cast is numeric only. Use the access rows of [part 3, G1](03-loans-and-releases.md#5-rules-for-loans) for loans. BinaryOperator and Jump have distinct literal spellings in tree/operator and tree/statement. Convention carries independent wait, yield and contract facts. Only emit/body for checked bodies and emit/adapters/foreign for native calls supply them.

## 5. Printer

- Resolve same-module calls before assigning generated locals. Preserve an authored shadow with `self::`. Use separate lines for match arms, split conditions at operators and measure argument groups using the resolved spellings. Count closing punctuation in the enclosing line.
- Rules 71–74. Indent by four spaces and put one statement on a line. Leave separating lines empty, including between methods. Keep mixed operators grouped. Print successive conjunctions or successive disjunctions as one chain in evaluation order. Break a long chain or pattern before its operator. Measure the arguments of matches! separately from the alternatives of its pattern. In nested patterns send each structure and variant through normal import resolution. Measure destructuring fields, alternative patterns and match arms separately. Use None opposite an irrefutable Some payload. Keep line breaking in the printer so every build has the same output and source locations without a separate formatting tool. The printer marks list boundaries, separators and source positions as it writes the module. Resolve the import spelling before measuring a group. Use the default Rust 2024 layout with 100 columns. Sort resolved imports by path and group their members in version order. Pack a continued import with a comma on each member. Keep an ordinary group on one line when the continuation fits within 100 columns. Otherwise indent its members by one level and align the closing delimiter with the enclosing indentation. Measure nested groups at their new column. Give every match arm a line. An arm with an existing block needs no comma. Enclose an overlong expression in a block only in the expanded layout. Keep the two alternatives of an if expression together in the same layout. For a multiline condition start the body brace at the surrounding indentation. Never search the completed Rust file for tokens or split a name, literal or comment. Count inserted lines at the source positions, including for two reads on one original line.
- **Types of literals.** A number that stands alone has its suffix, `1i64`, unless the row says that its place gives the type.
- Use the selected field or element directly. Parenthesize a dereference when Rust requires it.
- Emit `#![forbid(unsafe_code)]` at every safe tree root. A crate with an approved sibling keeps safe modules under their own forbidden roots. An explicitly approved sibling boundary follows [the safety boundary](08-tests.md#safety-boundary). Test compilation of each tree and rejection of a forbidden operation.
- Rules 78 and 79. The authored modules share the crate root. Give this root one inner `allow(dead_code)` for authored declarations, including named types and fields that a program need not use. Restore the lint on separate, entirely generated support modules. The types file can also contain authored records and selected unions. A source union retains all its alternatives even when an application constructs only a subset or examines only the tag. Its exact arm and sole payload belong to the declared type. This does not excuse a dead enum, a synthetic variant or a generated wrapper. Generate a support declaration only when there is demand for it. Do not export a private item to suppress a warning.
- Tests force `dead_code` warnings through the allowance for the generated workspace alone. The native test fixture supplies a public provider API shared by all cases. Each case calls the subset it declares. Expose that fixture in the test crate alongside the test client. Keep the generated modules, their visibility and all diagnostic checks unchanged. Check each primary span at the final position of the authored declaration. For a union, require the recorded union and arm and distinguish the arm spelling from payload slot zero. The primary position must coincide with that exact arm or payload. Resolve source positions while rendering the module body and appended definitions with the same line counter. A dead declaration supplied only by the writer is an error. Keep source names and their final line numbers after import planning and wrapping. Treat a missing or ambiguous origin as an error.
- An adapter uses the exact provider path. Emit no wildcard import from its parent. Limit any deprecation allowance to a re-export of a deprecated item. Keep warnings for unused imports, results, labels, mutability, unreachable code and redundant parentheses enabled.
  - A discarded value without an effect, a move or a failure has no statement. For an unused implicit copy the place emitter observes the source once with a short shared reference. Preserve its selectors, failures and other effects. An explicit clone remains a call. Every other discarded comparison or arithmetic result stands behind `let _ =`.
  - A discarded call still runs at observation, before its completed edge. The native result needs a home if its end is observable. A native call with no such end stands alone. A result with a Rust use obligation gets a wildcard binding. When widening absence, preserve the source evaluation once and constrain its type only if inference needs it. A silent literal absence needs no temporary. Keep authored names and the original lifetime of any holder whose destruction is observable.
  - A local of the author whose first value is replaced before any read has `#[allow(unused_assignments)]` on its declaration, because the language asks for that value. The writer sees it from the order of its own text: the whole store stands under the same branches as the declaration, and the name has no read before it.
  - A name of the author that nothing reads has `#[allow(unused_variables)]` on its declaration, also in a pattern that names several parts and on the item of a loop.
  - Any other unused value or unread write of the author keeps Rust's warning. The test of a program accepts it only by its record in RustFile.authored, as a case does.
  - With styleNames disabled, keep the author’s casing. Set the three Rust spelling lints non_snake_case, non_camel_case_types and non_upper_case_globals once in the crate header. Do not repeat them on members or bindings. With styleNames enabled do not relax these lints for the crate. The shared ASCII casing policy preserves non-ASCII scalars. When that preservation leaves a non-ASCII uppercase scalar in a field name, mark only the containing struct (the smallest scope Rust checks) and the corresponding public getter with `#[allow(non_snake_case)]`. Use an unambiguous generated constructor parameter for that field. Correct generated names in the name plan.
  - A named module constant lives in its declaring module. Allocate its spelling in the same value namespace as free functions. Its definition, all references, import aliases and startup record share this spelling. Write it only when a selected body reads it by name. Anonymous promoted literals retain distinct addresses independently of named constants.
  - A constructor ends at the first part that never arrives. The parts after it have no statement. Never declare a field whose installation is unreachable. A separate bitwise field has no storage if no path reads it or reaches assembly. Preserve every effect of its initializer in order, including failure.
  - A route through a finalizer that never completes has no continuation, so it selects no label.
  - The step of a recursive release has a mutable receiver only when the selected cleanup changes the owner. A step consuming a variant or transferring a trait object takes self by value.
  - A binding is mutable when it is written twice in one round, or written in a deeper loop than its declaration. An arm moved out of an owned union does not change the union. Only an optional place that gives up its contents does.
  - A callable representation needs a call method only when a selected use calls through it. Keep construction, invocation and destruction demand separate. A public callable accepts function pointers. A private callable includes that case only when a selected value constructs it. Use the same alternatives in the type, invocation and release matches. A single captured case needs no fictitious fallback. The end of a function pointer consumes it and succeeds. A boxed native closure is dropped. Match each directly, including for stored functions that nobody calls.

A stored capture has independent demands for construction, invocation and release. Establish the Rust call sites before writing the modules, including adapters, public calls and calls through wider function types. A direct call needs its own body. An enum case needs the body and the call method only for an invoked enum. Its fields and the selected release remain even without a call. The order of source modules cannot change this decision. When a capture lives only until its owner's release, preserve its acquisition, storage and lifetime. A native field that neither invocation nor an explicit cleanup reads is named _held followed by its capture position. Fields used in cleanup keep the same spelling at declaration, construction and release. A field name never implies authorship. Only a source structure records authored fields.

A callable in an absent optional can have a statically checked invocation without any possible constructor. Keep the empty enum. Its method eliminates the uninhabited value itself, dereferencing a borrowed receiver, and binds no unused arguments. Module lint attributes precede all imports, including those for thread implementations.

For rule 16 apply Rust type style and scope reservations to the shared union name. Shared chooses exact aliases, partial aliases or role names and their ordering for all targets. A generic layout keeps its declaration stem when closed layouts coexist.
  - A function that calls itself on its straight path before any exit has `#[allow(unconditional_recursion)]`.
- In an application, emit each private union representation only when a type or a variant path uses it. A borrowed union can be the sole use. Keep library declarations available to external callers.
- Variant spelling belongs to the enum declaration alone. A release pattern names the variant directly, even when its payload ends recursively.
- A chain of branches needs a label only when an arm emits an exit to that label. Without such an exit keep the block. A payload match at the outer level of an assignment has no parentheses. Its enclosing operand supplies any grouping.
- A complete expression at an assignment, argument, return or test has no outer group. This includes a signed literal at its minimum. Group a negative literal when used as an operand of another operator. A method supplies its own receiver delimiters. The printer retains groups inside an expression for precedence, associativity, casts, dereferences and method receivers. Keep the same access boundaries on raw places and omit a nested access block when the enclosing access already covers that operation. A raw address of a direct dereference uses the pointer expression itself without reading its referent.
- Derive the mutability of a local worker or boxed callback from its selected call receiver. Only invocation through an exclusive loan requires a mutable local. Taking an owner from a slot and later releasing it do not change that rule.
- Count a use for cleanup only when the target actually consumes the place. A checked end with no native action cannot cause an authored name to appear read.
- Use immutable bindings for once-initialized constructor parts. A subsequent store to a part, a write through one of its fields or a mutable borrow requires a mutable binding. A consuming release takes a mutable receiver only when its hook borrows that receiver for change. A statement discarding a must-use result acknowledges it at that statement.
- A consuming method needs a mutable receiver only for a place that takes a mutable address or writes through the receiver. Its input is already initialized. Keep the saved failure immutable until the resuming arm consumes it. An error in a finalizer may replace that transfer, so its saved value may be unused. An implementation returning a cleanup result needs an accumulator only when an action records a possible failure. Otherwise return success after the actions.
- Preserve authored names on methods and wrappers. Apply the authored naming policy at the shared scope of the affected items. Generated tagged types keep their disambiguating type and arm suffixes on that definition. A fixed field or case can be present solely for the storage contract. Restrict any dead-code exception to that declaration. Keep shared live-flag writes even on exits where Rust sees a redundant last assignment. Restrict an unused-assignment exception to the individual flag write. The uncommon_codepoints lint acts only at the crate root and is enabled unless an emitted authored identifier needs the existing Unicode spelling exception. Include private declarations in that check.
- Keep parentheses only when Rust precedence, borrowing or evaluation order requires them. `BinaryOperator.level` has the precedence of Rust. The left operand of the same or a higher level and the right operand of a higher level stand without a group. A comparison takes no comparison as an operand. A pattern ends with `..` only when it leaves out a part: `let [a, b] = pair;`. An external structure and one with an extra identity marker have further parts. Verify nested projections and grouped expressions in `test/output/spelling.test.mjs`.

## Rust output policy

The [common output policy](../../../shared/design/hld/output.md) governs
Rust, including the naming, expression and formatting rules. Preserve results,
execution cost and order, lifetimes, identity, transfer, failure and cleanup.
Record the reason and count for each departure on a complete compiler generation.
An unmeasured row is open.

## 6. Names

Use Plan.styleNames for the command and RustOptions.styleNames for native
callers. Both default to true. Before escaping Rust identifiers and resolving
collisions, use the shared word formatter. Rust modules, functions, methods,
locals, fields and parameters use snake case. Types, traits and variants use
upper camel case. Named constants and statics use upper snake case. Import
aliases take the role of the referenced declaration. A false setting retains
the written spelling subject to legality and collision resolution.
Keep the author's spelling in data, reflection, fixed external names and messages.
For names that meet after formatting, prefer the one already in the target
style. Private declarations take a distinguishing word. Report two distinct
public source declarations competing for the same public spelling in one scope.
A consumer’s import name comes from Program.importName on the selected origin
or closed type, without changing that declaration's name elsewhere.

In upper camel case append a numeric disambiguator directly to the type or variant. Keep the underscore separator in snake case. A record getter moves the field’s leading underscores before its getter prefix, so `name` and `_name` give `get_name` and `_get_name`.

A single component spelling serves inline modules, exports, the manifest and
client references. Replace prohibited characters with underscores and protect
a leading digit. Strip the package scope marker. Never write decimal code points.
Keep fixed foreign symbols unchanged. Reserve actual source words before choosing
a Module or Directory suffix. If different public roots of one library have the
same Rust path after spelling, report both paths before producing files.
When a selected file and a directory have the same source stem, the file
declares the directory's children. For example, ast.rs declares tree in
ast/tree.rs. Each declaration uses a path relative to its nearest containing
source file. Under the safety boundary in part 8, an approved operation
cannot be a descendant of a safe file. Declare such a module as a crate
sibling and bind its original name in the parent. No lint is relaxed.
Imports refer to the item below the longest matching module.
Group imports by their defining module. Each owner with the same lifetime
parameters and bounds gets one inherent impl, in the order of its methods.


In printer/statement.ts keep the active failure, the last failed end and the finalizer route and pending value under the reserved ts0_ prefix. A handler, a task or sequence delivery, a failed call and an end action all pass the active failure by the same internal spelling. A source binding named error remains visible during cleanup. Test an owner named error whose end runs before propagation of a different error.

[Section 9](#9-files-of-a-build) defines the public names and the private names of generated files. A caller uses `library::weigh` for the selected function `weigh` and `library::types::Row` for its public record type `Row`. For an ordinary record with a field `grams`, the caller can use `Row::new(41)` and read `*row.get_grams()`. A class with an invariant comes from an exported function. Its fields remain private. Internal numbers remain identity keys only.

Use the Rust 1.98.1 edition 2024 [keywords](https://doc.rust-lang.org/reference/keywords.html) and [raw identifiers](https://doc.rust-lang.org/reference/identifiers.html) as fixed selection data. Ordinary legal identifiers retain the chosen spelling. Strict and reserved words take the raw prefix. Rust forbids that prefix for self, Self, super, crate and the placeholder underscore. Prefix these with an underscore instead. Reserve the authored alternatives in the same namespace first, so self beside _self becomes _self_2, or the next free spelling. Retain the source directory structure. File components use the module spelling without raw identifier notation or private embedding prefixes. Apply the decision at the Rust declaration and carry that spelling to every reference. Never run a compiler probe when writing a program. Exercise all positions with the pinned compiler in the repository tests.

Use the shared source names and origins for every selected item. Reserve authored names in their Rust namespace before assigning generated ones. Preserve case and lexical shadowing when safe. Use the short spelling alone. If several closed applications meet, distinguish them by their argument names before applying the collision rule. In a routine, one generated counter is counter, two are counter_1 and counter_2. Beside an authored count, the next is count_2. Skip reserved and occupied spellings. Use the same path for a declaration, a call, an adapter and a re-export. Reserve the prelude constructors and Clone where the generated calls require them.

Binding.name identifies an authored declaration. Keep it even for an unread input or local, with the lint allowance confined to that binding. Keep the effects of its initializer. An unavoidable save takes the shared suggestion and first suffix, or the Rust operation's role for Rust-only storage. Name a save only if it survives forwarding. Do not copy for naming or change evaluation order, borrow duration, cleanup or mutability. Binding identities, occupancy and writes remain independent of printable names.

Give each selected nominal or aliased record one definition in its declaring module, even if that module contributes no executable body. For an unnamed record take the shared field stem. Store the selected path in layout/class.ts. Native discovery can precede selection and must not request names for open structural types. Public visibility is a separate decision.

Render the final normal return as a Rust tail expression only at the routine boundary. Keep returns in nested blocks and the selected failure and cleanup edges. Preserve the value wrappers and never discard an effect at a unit result. Separate adjacent routines and definitions by an empty line. Use a range only when the loop bound is stable, the counter advances exactly once and no control edge bypasses the advance or changes the counter. Shorten paths only under unambiguous imports. Declaration comments come from the shared declaration.

**Field spelling.** Use the checked field name in the emitted struct. The field index selects the escaped Rust word in the type's field order. Declarations, constructors, destructuring, projections, record getters, conversions and ends all use that word. Attribute selection still uses the field index. An identity marker supplies storage and is never read as data. Use _identity in an empty structure and reserve _ts0_stride for the conditional marker in a structure with fields. A source field named stride stays stride. The selected native layout keeps its own storage names. If any application requires numbered fields for a recursive address step, the whole declaration and its users share that spelling. A typed descent has no such requirement. Capture environments keep their own position order. The field name table belongs in layout/class.ts. project/emission.ts fills it before emission from the selected structs and their storage forms.

### Checked payloads and direct arguments

Rules 31, 38–41. A selected narrowing gives the decision and the outcome that prove the payload. Record that decision when emitting a branch. Use one Rust pattern binding for reads of the same stable Rust place on that edge. A local, its safe dereference and direct fields are places. Do not re-evaluate a call or index, cross a conversion, or take a value from an unselected edge. When the opposite edge terminates and the continuing arm is empty, use a let-else guard so that the checked binding remains available in the continuation. Otherwise close its scope with the branch. A pattern over owned storage borrows the payload. Its binding already holds a safe reference, so a read of the whole payload passes that binding. An optional with an unboxed bitwise payload stored by value on both sides keeps its representation across a change of access mode. A pattern over a read enum uses its stored address. Keep mutable access, movement and box extraction separate.

Rules 41, 43–45. Give the last direct use of an unchanged place to the Rust call when earlier delayed arguments cannot overlap. A delayed loan of another field on the same root may use Rust field disjointness only for direct sibling fields. An uncertain base, whole-owner use, explicit save, conversion or effectful place retains the original evaluation point.

### Short-circuit payloads

Rules 31, 36 and 40. Register the left decision while forming the right operand. A right operand using that proof reads its payload in the corresponding arm, with the decisive boolean in the other arm. A short circuit without a bound payload retains its native lazy operator. The right binding never crosses the join.

### Two selected alternatives

Rules 31, 36 and 40. A statement or expression may bind both outcomes of one stable test. Each binding requires its own selected projection proof. Use two explicit arms only for distinct tags covering the closed two-member union, with one borrowing convention. Read the subject once. An optional outer case, a move or a conversion that changes storage keeps its own handling. Close the bindings at the end of their decision. Only an unbound guard can introduce a name on its continuing path.

### Payloads selected by an expression

Rules 31, 36, 40 and 45. Register a conditional expression's decision for exactly its two alternatives. The same selected narrowing and unchanged native place required by a statement test allow a match in an expression. The matching arm names the payload for all its reads. The fallback preserves the other outcome and the selected evaluation of each arm. A condition with any other evaluation or a missing proof retains its own test. Derive a pattern name from the alternative, subject to the routine's name reservations.

### Loop scopes and argument saves

Rules 34, 35 and 41. Use the loop's braces for its statements. Before the step keep a separate body scope for a continue target, a native drop, or a name or backing whose extent cannot be shortened. An owned bitwise value without a backing obligation has no native drop. A statement that contains its own nested block does not extend that block's locals to the step. The condition preparation, body and step keep their order and notes.

Rules 41, 43 and 45. An unchanged, already shared native reference can itself carry a selected immediate read. Reuse the very same reference, never its referent, when a save has no storage or end of its own. Preserve any save of a mutable binding, changing loan, owner, conversion, capture or newly formed address. Retain source names. Native bitwise locals with no alias or mutation can carry an unchanged value exactly like an unchanging scalar.

### Element reads

Rules 51, 52 and 57. At an immediate read with a measured bound, give the native slice and selected unsigned index once to inline `slice::at`. Check representability of the length before the safe lookup, including for zero-sized items. Return the element reference or a zero-sized bounds error. Convert the error into the usual failure at the selected event, implicitly through `?` or explicitly before a local failure route. No language boundary receives the native marker. If fields of the element are read, pass the selected final access down the chain of field bases only. A deferred loan, move, store, conversion, save of an intermediate place or unrelated child does not carry this permission. A proven index remains a native subscript. A split, deferred activation or write still needs its selected check and later location. A source effect that computed a saved index must stay before any later operand.

### Compound tag guards

Rules 31, 40, 43 and 47. A selected narrowing at a lazy conjunction or disjunction may replace the entire test with one Rust pattern when every leaf is a tag or presence test of the identical, stable place. The selected outcome must prove the projected alternative. Any computation, another subject or an effect in the condition retains the whole test. Bind by reference unless shared chose a move. A move from an immutable owner immediately after a guard may take the payload in the pattern when the other arm exits, the original owner has no other pending use and no step intervenes. A prior read binding cannot become a move.

### Constructor completion

Rules 22, 31, 43, 47, 71–72. Build a record in the order in which its fields were installed. After checking every selected event, an uninterrupted series of first installations followed by completion and return is one Rust literal. A synthetic, unannotated input used once by the adjacent install is the field expression itself. Use its physical field initializer, including packing, and retain the identity byte. Field reads, later writes, conditional storage, a failure during construction, intervening work or a comment attached to a step keep those steps distinct. The separate receiver and field homes remain available to the selected ends along those paths. Field layout order never determines expression order. Wrap long literals at field boundaries after resolving names.

### Reserved import names

Rules 1, 3, 13 and 15. Only a source rename reported by Program.importName supplies a preferred spelling. An ordinary import or a re-export alone uses the emitted item name. If the preferred spelling is already occupied, try the emitted item name before adding a distinguishing parent. Qualify the item name itself, never a discarded preference. An authored import alias is a preference subject to exactly the prelude reservation used at a declaration. When the preference is reserved, use the selected declaration spelling and the ordinary import conflict rules. In particular, imports cannot hide Result or None at a generated operation.

### Generic definitions in Rust

Follow [shared rule 62](../../../shared/design/hld/definitions.md). Keep one struct per generic class. The Rust answer uses the checked site, its declared range and the contract of the declaration. Include unused and foreign implementations. Adding a second caller or changing its place in a module cannot choose the form. Check every selected application, including a single one.

Read the following table in the declared range of the subject. A closed call names its selected body directly. For an open call whose callee has several bodies, use the last `Call` row. A bound on a source parameter is native. A new argument in addition to the source parameters is a parameter under rule 62, including when Rust infers it.

| Need | Condition | Answer |
| --- | --- | --- |
| `Call` | Member whose implementations are coherent for the open receiver and all trait arguments | Native. Use the trait and qualify ambiguous names. Keep repeated and composite arguments such as `Rule<A, A>` and `Rule<Option<A>, [A; 2]>`. |
| `Call` | Declared function, native operation or function value with one convention | Native. Use the function with its requirements, the checked link or the selected callable convention. A local trait can express a common operation on several concrete native types. |
| `Call` | Selection among several bodies | Native when the existing receiver and arguments select one coherent trait implementation. For overlapping implementations see [Overlapping operations](#overlapping-operations). |
| `Operate` | Operator, conversion or checked arithmetic | Native. Use the operation or an exact trait on its operands. `PartialEq` preserves NaN inequality. Keep range checks, rounding, overflow and failure routes. |
| `Copy` | A selected copy | Native. Use `Copy` for a bitwise copy and `Clone` for the corresponding copy operation. Never copy a move. |
| `End` | Destruction with the required order, timing and effects | Native. Use ordinary destruction or a consuming trait. `Drop` alone cannot return a failure. |
| `End` | A runtime trait on a foreign leaf | Native. Use the fixed marker or its projection under [A foreign release](#a-foreign-release). |
| `Lend` | Input, stored loan or result | Native. Keep independent lifetimes, mutability, projections, unsized views and optional references. Return the original address. A compact read by value may need `Copy`. Returning a reference alone imposes no such bound. |
| `Constant` | A source constant, a value expression or a bare const argument | Native. Use a const parameter of the exact type or the expression over it. Keep ordinary conditions open. |
| `Constant` | A type number | Native. Keep the identity on the source binder if the value representation alone loses it. See [A program type number](#a-program-type-number). |
| `Shape` | Named types, loans, associated types, arrays of a bare parameter and applications of a type function | Native. Preserve fixed arguments, repeated positions, layout and lifetimes. See [Applied types](#applied-types). |
| `Shape` or `Constant` | An exact array length computed from a source number | Native. Project the length and its storage from that number. See [A computed length](#a-computed-length). |
| `Choice` | The checker removed different statements | Open under D6. Keep the checked alternatives and report them independently. No approved `Separate` answer. |

No row authorizes a step by itself. Record each agreement with the corresponding rule before enabling the answer. A new unsupported range is a design question. No writer may resolve it by specializing.

#### A foreign release

A local consuming trait can express a total or fallible end even on a foreign type. A native implementation of the runtime trait or the type's own end also needs no extra argument. When the existing runtime container delegates through the foreign trait and the leaf belongs to another crate, the consuming crate cannot supply this implementation:

    use release_lib::{Release, Ticket};
    impl Release for Ticket { fn release(self, log: &mut Vec<i32>) { log.push(self.0) } }

Rust 1.98.1 rejects this with E0117. A local marker in the runtime trait argument permits the implementation for the exact foreign leaf. Use it directly when fixed. When the marker depends on the subject, project it from the original binder with a trait local to the consuming crate.

    trait Route: TryRelease<Self::Via> { type Via; }
    impl Route for Ticket<'_> { type Via = Here; }
    impl Route for Job<'_> { type Via = (); }
    impl<T: Route> Route for Vec<T> { type Via = T::Via; }
    fn finish<T: Route>(value: T) -> Result<(), Failure> { value.try_release() }

Apply the same rule to `Release` and to each carrier that delegates to its element. Use the existing runtime walk. A mixed range of local and foreign leaves needs no extra argument. The fallible test with two lists and a nested cell, optional value and array released items in order `4, 3, 2, 1, 6, 5, 8, 7` and retained errors `2` and `8`. An independently varying choice for the same subject and operation would need a new review.

#### A computed length

    fn half<const N: usize>() -> [u8; N / 2] { [0; N / 2] }

Stable Rust rejects arithmetic on an open const in an array type. It accepts the same arithmetic in a value expression. A bare array length can use the source const directly. When a length must determine another exact type, express that source number as a type with associated projections. A caller that knows the number supplies that type in the original argument position.

    trait Number {
        const VALUE: usize;
        type Store<T>: Array<T>;
        type Half: Number;
    }
    struct Nine;
    impl Number for Nine {
        const VALUE: usize = 9;
        type Store<T> = [T; 9];
        type Half = Four;
    }
    fn half<N: Number, T>(values: N::Store<T>) -> <N::Half as Number>::Store<T> {
        const { assert!(N::Half::VALUE == N::VALUE / 2) }
        let mut items = values.into_iter();
        Array::build(|_| items.next().unwrap())
    }

`Array<T>` has a single implementation for `[T; N]`. It supplies construction, slice access and owning iteration. Only associated types and numbers vary with the number. Keep the head of `half` independent of which lengths are supplied. An open caller projects from its own number. A consumer of a library can define its own number while a foreign implementation on the library's `Len<9>` fails E0117. No second length parameter is needed.

On Rust 1.98.1 the separate consumer used exact arrays, including borrowed values and non-copyable strings. Nested projections took nine elements to four and then two. Recursive halving used nine, four, two, one and zero. Use ordinary value arithmetic for a number used only as a value. Neither unbounded type growth nor a computation involving independent numbers has permission to introduce another argument or body.

#### A program type number

    fn number<T>() -> std::any::TypeId { std::any::TypeId::of::<T>() }

This fails with E0310. Adding `'static` can exclude legal loans and still yields no program number. Use an associated constant on the subject when its representation identifies it. Aliases share one identity. Distinct nominal types can keep their own Rust identity. When two source types must use the same representation, use the source type as the original binder and project its representation where the value is stored.

    trait Source { type Repr: ?Sized; const ID: u32; }
    fn number<T: Source>(_: &T::Repr) -> u32 { T::ID }
    fn relay<T: Source>(x: &T::Repr) -> u32 { number::<T>(x) }

Write the source argument explicitly when inference from `Repr` is ambiguous. This works with two numbers for `u32` storage and with a borrowed value whose lifetime is shorter than `'static`. Preserve the original references and native interfaces. A transparent wrapper alone cannot turn a returned `&u32` into a reference to the wrapper.

#### Applied types

    fn identity<F, T>(value: F<T>) -> F<T> { value }

Rust rejects this spelling with E0109. A generic associated type works. Declare `trait Family { type Of<T>; }` and use `F::Of<T>` where `F: Family`. The binder for `F` is already present. A single implementation with `type Of<T> = Option<T>` accepted both `i32` and `bool`. A type selected by a word type can likewise use an associated type on that word. These are native answers. A failed direct spelling does not justify an extra parameter for an applied type.

#### Overlapping operations

    struct Both<A, B>(A, B);
    impl<A, B> Rule<A> for Both<A, B> { fn run(&self, _: A) {} }
    impl<A, B> Rule<B> for Both<A, B> { fn run(&self, _: B) {} }

Rust rejects these implementations with E0119 because `A` and `B` may coincide. Qualifying the call or giving the trait an associated argument leaves the conflict. Use distinct traits for distinct source operations. Check all arguments of the trait reference. For example, `Rule<Vec<A>>` and `Rule<Option<B>>` are disjoint even on the same receiver. Changing the receiver to `&Both<A, B>` fails where the caller requires `Both<A, B>`.

An overlapping implementation alone gives no reason to introduce a parameter. First establish that the source admits different selections after accounting for the receiver, the trait arguments and the existing binders. A supplied operation for this case remains unapproved.

Rust supplies its native obligations to shared. Shared carries them to callers, including recursive calls and arrows. With `outer<A, B>` calling `inner<A>` twice and `inner<B>` once, both binders acquire the bound of `inner`. Each call retains its own supply. Place field and indispensable layout bounds on the type. Put operation bounds on the method that needs them, subject to Rust's rules for the implementation.

An additional compile-time argument requires an agreed rule showing the native obstruction. A separate body requires that rule and the independent reason that a forwarded argument cannot serve. A selector, helper or bridge performing the same source work is subject to the same order. A fixed foreign receiver such as `AtomicI32` with `fetch_add` prompts a check for a uniform native trait and then a static operation. It does not authorize an extra body.

Compute boxes and bitwise copies before naming. Use the shared class representative for every application, including exported, packed and recursive classes. Only structural records and unions take Rust layout keys. A record with the same open fields shares one layout across end operations. Choose the release implementation and the step for a recursive queue independently of that layout. Bind stored loans in declaration order. For a generic record whose fields are all read loans, declare one storage parameter per field. Name it after a unique direct source parameter or otherwise the field. Apply the actual read types, including their individual lifetimes, at each use. Such fields own no ends. For other aggregates keep the source parameters in order, including coincident actuals. A type function used only for its identity needs only a type witness. Use the associated type of the existing binder for a dependent field, such as the storage word of an atomic owner. An extra type argument for a field requires its own rule. A native wrapper or a different end never gives a class a second declaration.

Emit the verified body of each definition, including the published body of each arrow. Read its ordered requirements, site answers and call supplies together. Use closed effects and actuals for a direct closed call. Preserve concrete entry points. Check the admitted link at every use and share a generic bridge only where the native path, overload, safety, conversions, failures and substitutions agree.

Reserve one name in the module for each representative and link every member to it. All applications retain their selected rows. Check every selected member, emit one item, and preserve the actuals at each reference. Omit explicit arguments at a call only if every routine parameter occurs in an input whose Rust expression determines its type. Follow the open declaration through a list or a retained generic struct. Test the enclosing owner’s parameters separately from the member’s parameters. A qualified call to a closed implementation always identifies its receiver. An absent payload, an empty collection or an erased type by itself supplies no evidence. Result context alone does not discharge an input. Bind a parameter by declaration and position in the open type, never by equality of closed types. Substitute recursively in fields, parameters, results, lists and calls. Keep the storage decision of the closed occurrence, including references and the choice between a move, a bitwise copy and Clone. Do not require a trait merely because an actual type implements it.

### Type-only parameters and closed methods

Rules 31 and 62. A type argument can determine the identity of a value type without being one of its fields. Preserve that distinction in the Rust type. Never add a data word to represent it.

* Examine open fields in declaration order. A parameter used only to compute another native argument is absent from storage. Append each necessary native argument after the declared parameters, in field order. Count and list these arguments by class. A type constructor in a marker position has a distinct zero-sized Rust type for each closed head with its captured arguments.
* Use one field named `marker`, distinguished by the usual field name rule when the source already uses that word. Give it `core::marker::PhantomData<fn() -> T>` for one parameter, and use a tuple result in declaration order for several. This mentions the parameter without owning a value, constraining its auto traits or affecting size. The field has no source position, initialization event or cleanup. Supply the marker in each construction. Keep source patterns independent of it.
* A marker cannot require a trait on its type arguments. For an implicit bitwise index, emit unconditional Copy and Clone. Forward equality, hashing and debug formatting to the real fields of a typed index. Do not require these traits of the domain. Other products get exactly the copy operations justified by their real fields.
* Put uniform methods on the open receiver. A closed method names the complete application and shares the same struct. Distinct closed implementations may reuse one name. A read of a str slice without a String owner requires a view that retains the actual address. Apply the same rule to this conversion.

A statement which the writer has assembled transfers directly from the frame to the tree and from there to its row store. Inspect its destinations before that transfer. Keep a loan for an inspection alone.

### Specialization and binding identity

Rules 16, 31 and 62. Allocate all members of an open implementation before names in an overlapping closed implementation, including suffixes needed by the open members. A constructor's working fields use the routine's own substitutions. A closed method has no open owner parameter in scope, even when the underlying struct has an open definition.

Use closed alternatives for task launches, entry arguments, arm conversions, foreign access, field storage, adaptations, pending releases and temporary roles. Only a continuation stores a child. Keep native names and authored text independent of these decisions. Only an actual unused closure environment can become a wildcard. A projection called environment, live or part remains a projection. Mutability, liveness and omission depend on storage purpose and uses.

A checked arm of an existing loan union already carries the selected reference. A checked arm reached by borrowing an owning union can carry a reference to a box instead. Retain this distinction through each projection so an interface receives exactly its selected indirection. A branch whose two payloads print as a match requires a block after else.

### Locals of projections

Rule 16. Use the ordered names of a selected binding or expression. When an arm, field or other synthetic role introduces storage, ask shared for its candidates at that projection with the same selected type names used by the body. Keep the candidates until the function knows its occupied words. Only then escape Rust syntax and resolve clashes. A binding whose entire scope is one immediate match result can use its first legal arm word. Destructuring a named field binds that field directly. Carry the chosen name on the Rust pattern so the matching operation and its result cannot diverge.

### Anonymous constants with a borrowed result

Rule 16. Keep one stable storage location per selected constant per lending module. Give a short literal a Rust constant name derived from its contents. Use the storage kind for an empty or long literal. Reserve authored module declarations and routines first. Number only colliding words in this module. The selected constant identity is a lookup key only. Adding an unrelated constant to another module must leave this name unchanged.

### Borrowed results of open routines

Rules 42, 47 and 62. When a result borrows a formal type from storage, return a reference to that formal type. The caller reads a scalar through the reference and borrows an optional payload with as_ref where the consumer requires a view. A caller that needs a place keeps the original place. A generic result introduces no Copy bound solely because one application reads a scalar.

For a union including Option require the selected supply to prove that the result borrows the complete stored value, with no newly constructed arm, narrower source, implicit copy, move or unknown origin. A view assembled from individual arms needs its own projection proof under rule 62. Use the same decision in the family key, signature, return and caller. Preserve the ordinary closed convention for a fixed result type.

A synthetic read of that same formal on the way to its borrowed result inherits the result convention. It adds no independent parameter. Exclude the receiver, parameters and any declared local from this rule. Pass the original address of an indexed read when its shared reference already has the required type. Borrow the payload directly on an optional reference.

### Generic declarations and applications

An open nominal definition belongs in the declaring module and takes its name from that declaration. An alias can name a closed application in its own scope. It cannot rename a family or move it into a consumer. Take the unique visible closed alias from the shared selection for the referencing module. Keep actual arguments on the type until all open substitutions are complete. Print a declaration only for a referenced alias, using the original path and concrete arguments on the right. A private alias stays local. An ambiguous application uses its nominal spelling.

### Constructor declarations and temporary names

Rules 1, 4, 18, 22 and 31. Allocate provisional places for the receiver and fields while visiting the selected operations. Prefer construction directly in installation order. Otherwise initialize each unconditionally installed field at its first assignment in the same straight-line block. An assembly that dominates all uses of the complete receiver declares that receiver. Keep a separate declaration across a choice, a guarded end or a scope boundary. Retain the exact evaluation point of every initializer and every subsequent operation. Do not change the authored source locations.

Apply local style to the shared suggestion, including an exact source noun used for a generated temporary. Use the same spelling in the reservation and all later choices. Keep source spelling in a project with style conversion disabled.

### Optional payloads and call inputs

A pattern that narrows a named optional may shadow the stable local at its final read. Compare the tested access with its projection and the final use count, including takes, writes through the place and cleanup. An intervening access in a sibling arm also needs the original name. At naming time compare the complete routine. If the optional remains live, reserve a distinct name qualified by its presence. The pattern binds only inside the successful branch. Preserve an independent name for a captured, reassigned or indirectly addressed owner.

At a direct, non-lending call the parameter supplies the type of an absent argument. To lend a whole owned string as the text payload of an option, write `Some(x.as_str())`. A text view already supplied by a caller needs no new owner.

Measure resolved source columns in UTF-16 units on every compiler host. Only slicing and searching use native string offsets. A receiver contributes the arguments of its selected representation before any routine arguments. A fixed enum without an open family has no receiver arguments.

### Declaration loans and comments

Rules 31, 39–47. Choose storage once for each selected binding. Binding.lendInitial permits a read of an implicit initializer at this declaration. Keep explicit ends and selected saves in their own homes. Read a stable option through its borrowed payload, carry that form across a conditional and reuse the view until a consumer requires an owned value. Copy bitwise payloads by value. A later owned delivery retains its independent acquisition. In particular a projection through a loan still denotes borrowed storage even when there is no independent location for the projection. A saved copy of a non-bitwise referent acquires its own value before the handoff.

Rules 71–72. CommentGroup belongs to a source site. Preserve a break before the first surviving statement of a group only after earlier output in its block. Put leading comments there and trailing comments after the last output. Keep comment lines inert in Rust.

### Local names and nested statements

Rules 16, 33, 41, 43 and 75. A deferred call input that requires its own home takes its name candidates from that operand. A block containing just another block and no separate notes represents a single lexical extent. Keep the inner statements in that extent, including the routine tail. In an alternative print a lone conditional as an else-if chain when it needs no separate notes or preceding statement. Keep a separate block around an extracted guard or an independently ending scope.

### Payload conversion

Rules 39–40, 43, 47 and 75. Perform a selected scalar read, clone, rebox or loan in the destination variant itself. Match the source once and bind only its actual payload. A terminating arm can be a direct exit or a sequence. In either spelling the selected decision must justify any binding that continues after the test.

### Last copy after a deferred argument

Rules 40, 43 and 45. An implicit clone of a stable disjoint place can be evaluated as the final argument itself. It must have no subsequent input, no save or conversion and no overlap with a deferred loan. Keep the clone. Do not replace the owned copy with a borrow.

### Tail calls returning unit

Rules 31, 40 and 43. At a routine tail, a propagating invocation returning unit immediately followed by an empty success returns the call's result directly. This requires an unannotated evaluation, the same failure channel and no intervening action or comment. Preserve the explicit discard of non-unit results, catches, deferred releases and any operation after the call.

### Calls, copies and raised values

Rules 51, 53 and 57. Import runtime functions under their own names when free, or under a name formed with the closest enclosing module when a source binding shadows the function. At a runtime call with fixed integer inputs use the parameter type for a simple integer literal. Keep the type when inference could change bits or the chosen operation.

Use method syntax for a copy of a concrete representation whose clone method belongs to Clone. Retain the selected trait on generic receivers and opaque storage. A raised value can go straight into Err when its next statement in the same block returns that very failure. Evaluate it before any intervening end or local handler.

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
| `collections/slice.rs` | Represent closed numeric lanes by a fixed array. Transfer whole contiguous ranges and gather in position order. Translate bounds and split failures at their original sites. Direct Rust slices replace unchecked projections. |
| `numbers/number.rs` | Built-in conversions and arithmetic do not record Tsonic fault sites or all domain checks. |
| `numbers/number_text.rs` | Join needs shortest spelling in the original numeric domain. |
| `numbers/small.rs` | Round to the selected 16-bit format once. |
| `sharing/block.rs` | A unique box breaks a recursive size cycle. It has no indexed slots. |
| `sharing/releases.rs` | A Rust destructor cannot return a failure. Keep explicit end order and precedence for these duties. |
| `sharing/steps.rs` | Deep recursive ends need bounded native stack use and the last failure. Use typed owned work. |
| `storage/function.rs` | A stored heterogeneous callable can owe an explicit capture end. Direct function items and closures need no handle. |
| `storage/guard.rs` | Native panic containment covers entry, suspension and destruction at the host boundary. |
| `storage/native.rs` | A foreign owner ends under the panic guard. A lent list of owners is lent as a slice of the foreign type. |
| `storage/machine.rs` | Retain the allocation layout and typed holes. Each read, move or cell projection has the proof of part 10. |
| `storage/place.rs` | Test saved indices and disjoint typed projections. |
| `storage/space.rs` | Lifetime-bound aggregate and zero-extent marker. No raw local storage. |
| `text/text.rs` | Join prepared UTF-8 parts and separated lists in order. The arguments are loans. The result is a String. |
| `sharing/atomic.rs` | Provide a sequentially consistent cell for each supported scalar. |
| `sharing/scope.rs` | Join the borrowed work before the scope ends and deliver failures. |
| `storage/unknown.rs` | Retain handle identity and the full range of each numeric representation. |
| `text/needle.rs` | Give character and substring search the same byte boundary operations. |
| `text/position.rs` | Store only the byte offset. Pass the four-byte Copy position by value. Validate it on the supplied str before a read, step, search or slice. Compare offsets directly. |
| `text/split.rs` | Split and replace with checked size and boundary handling. |
| `text/words.rs` | Convert scalar and byte values and append a prepared suffix after any conflicting read has ended. Case conversion belongs to common text. |

- A file knows no type of a program. Functions that depend on a type get it as a parameter.
- Not in the runtime: files, output, time as a date, starting a thread for a program. A program gets them from a library.
- Emit qualified paths to the runtime crate.
- An operation originating a fault has `place: &'static str` as its last input and gives `Result<T, Failure>` with a text of `fault`. Operations such as `clear_try` forward an existing failure without a new site. Counts and positions of the language are `u32`.

## 8. Selection

Pass the choices to `select(assembly, choices)` once. Rust options carry links, target settings and choices.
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
| `constructors` | choose storage for the published receiver. A field local keeps each original acquisition in order. Grouping stores would require the writer interface construction. | detecting a constructor or regrouping stores |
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
      <package>/<path>.rs            the bodies and declarations of one logical source module
      tsonic_types.rs                 generated support without a source home, only as needed

Start with the relative, extensionless path from shared and apply module spelling to each file component. Quote its Rust file attribute. Resolve real file collisions before writing. Build Rust module paths from the directory components and the file stem. Omit the application package prefix in Rust names. Retain the package for roots from different packages. Reserve crate modules needed by exports, generated support and links. Use relative file attributes inside each inline directory. A file beside a directory with the same stem takes the Module suffix. RustOptions.modulePrefix is empty in a standalone crate. An embedding can supply a reserved ts0_ identifier prefix for private module words before Rust keyword escaping. Qualify colliding exports by module. If two homes still have the same qualified spelling, prefix both paths with the readable checked package instance. Thus two packages a and b exporting `common/main` give `a::common::main` and `b::common::main`. Use this rule for entries, public types and their helpers. Source order and private ids cannot choose a winner. Expose selected signature types transitively under `types` with the names of section 6. Keep `tsonic_types` private. Record the public mapping in part 7's manifest. In memory give test clients the printed inputs. Alias the runtime sequences. Expose interface traits and opaque classes. Ordinary records have a field constructor and read accessors. Preserve adapters for loans and releases. No safe method constructs raw loan storage.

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

Use `cargo add --path node_modules/@tsonic/rust/runtime` to add this dependency. npm resolves the source library. The user adds a Cargo path dependency on its installed folder only when it supplies Rust code. Resolve `path` relative to the root, including a custom output folder. The installed runtime is found as Node finds a package: the first `node_modules/@tsonic/rust` in the project folder or in a folder above it. npm installs the packages of a workspace in the folder of the workspace, so a project inside of one names its runtime there.
For a Rust library the root is `lib.rs` in that folder, with no application entry. A source library has a different root, `src/native.rs`, and no generated output. Pure Tsonic packages need no Cargo project. A local Cargo scaffold for a multi-target library keeps its empty root outside the source folder.

`edition` has to be `2024`, otherwise the command refuses with RUST_VERSION before it writes. The release profile above is optional. The native guard aborts the process if a panic unwinds out of a crate, before it can cross a generated frame ([part 6](06-libraries.md#7-links-and-calls)).

`cargo add`, `cargo update`, `cargo build` and an editor work in the root as in every project of Rust. The versions, the profile, the features and `Cargo.lock` are where Rust has them, and nothing is copied from one manifest into another. `cargo metadata` reads this file before the output exists (R20). This is rule B3 of the module contract, and the same form as on JavaScript, where `package.json` in the root belongs to the output in `out/js`. A library as output has `[lib]` with `path = "out/rust/lib.rs"`.

**`main.rs`:**

    #[path = "project/src/main.rs"]
    mod main;
    fn main() -> std::process::ExitCode {
        tsonic_runtime::start::plain(|| main::main())
    }

Use `plain` for final status. Call the selected start wrapper, or synchronous main if the wrapper is absent.
Wrap infallible completion in `Ok(())`. The selected launch body owns the event loop. Read the failure
of the chosen entry at its index in the selected bodies. A library emits no implicit start.

- **Native files of the package itself** are modules of the same crate and compiled in place with `#[path]` (rule B2). They can use every crate of `Cargo.toml`.
- **Native files of an installed library** are modules of the crate of that library, which its own `src/native.rs` names. The output calls `node_rust::fs_file::open`. So Cargo resolves what a library needs, and a program does not have to know it ([part 6](06-libraries.md#8-native-files)).
- **Type placement.** Definitions refer to one another by crate path. A cycle of module references does not require merging the files. Anonymous support stays in the generated module. Thread promises remain isolated in their audited file.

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
3. Use Rust moves and locals for construction. Use `Option::take` for a conditional outstanding duty when Rust's own move tracking cannot express the required end. Keep each installed field separate until completion. On failure consume only installed parts, backwards. Follow each residual failure departure, including subsequent failures that replace the pending error.
4. Use an item, closure or `impl FnMut` for a statically known function. Choose `Fn` or `FnOnce` when appropriate. Keep a borrowed capture as a reference. Use `Cell` only for shared access to a copyable cell and `RefCell` only for required dynamic interior access with a proved nonconflicting interval. A boxed trait object requires a stored or mixed concrete shape. Fallible ends use explicit typed methods.
5. Use a value or reference for an ordinary class. Its own methods implement sharing. Only carrier rows select the instructions of [part 10](10-machine.md).
6. Borrow a string as `&str`. Use a standard owned string for every owner, including fields and generic arguments. Keep a borrowed literal static. Validate foreign bytes once at entry. A use cannot select a different carrier. Preserve the checked prefix through failure and the shared choice of borrow, transfer or copy.
7. Await directly when the call starts exactly at the wait and all close and error routes agree. Otherwise start at Call, pin a contained pending future locally, and keep a delivery or explicit close path. Box only stored, recursive or handed-on frames needing stable indirection. No target inference of readiness. A null Suspension.immediate gives no immediate-producer permission.
8. A user collection exposes ordinary calls and loans. Keep their order, even if a Rust collection offers a superficially similar operation.
9. Use `for` when the supplied traversal protocol and item delivery preserve the step, exits and cleanup. Use `while` for a pre-test Loop with equivalent continue and step semantics. Otherwise use a labelled loop with the exact test position.
10. Name functions, modules, types, fields and bindings from their source declarations. Use the deterministic collision rule of part 1. Nest an ordered producer only under its own grant. Retain a binding for multiple uses, a live duty, a control join or a required evaluation point. Print width-correct constants directly. Keep compiler diagnostics enabled.

## Row conventions

The source examples identify the checked distinction. Infallible fragments assume the corresponding path is possible and omit unrelated cleanup. A helper with `?` denotes propagation only when the failure route goes straight to the caller. Otherwise bind the error and run the selected work. An explicit end may be ordinary destruction only when its position, effect and order agree.

For collections keep the language count representable before every growth. For indexing, slicing, insertion, exchange and split, evaluate arguments and the specified checks once in order. The native method follows success. No Rust panic can replace a source failure. Preserve the checked failure site even when a provider returns an error.

A type, subject, state or origin row can constrain another row without emitting any standalone text. The table uses the closed grammar in the checked program, including the position of each alternative. `ClassType`, `RecordType`, `UnionType`, `Signature` and `LibraryType` use the class, record, union, function and individual library rows. `Wildcard`, `SelfType`, `Variable`, `ConstructorType`, `StaticCalculation`, `Application`, `OpenNumber`, `OpenCompute`, `Quoted`, `OpenTarget`, `EvaluationTarget` and `RequirementTarget` resolve before executable output.

### Names and placement

| Checked form | Source example | Shared fact | Rust or condition |
|---|---|---|---|
| `Names` | `const total = sum(xs)` | Binding.name, declaration identity and scope | `let sum = 0i32` |
| `Unnamed` | `const [x] = xs` | Absent name or pattern name without text | `let value_2 = next()` |
| `Modules` | `export function run(): void {}` | Module, Entry, main, alias and selection | `mod main for main.ts` |
| `ById` | `export function f(): void {}` | Chosen entry id | `crate::main::score(true)` |
| `ByName` | `export function f(): void {}` | Chosen root and name | `score(true)` |
| Ordered use | `f(a(), b())` | ordered children with handoff | `f(a(), b())` |
| Early observation | `f(xs[i], change(xs))` | old observation required before mutation | `let x = xs[i]; f(x, change(xs))` after the check |
| Direct result | `return f(x)` | result handoff, no pending work | `f(x)` |
| Original backing | `see(p.x)` | place and supports, preserve conversions | `see(&p.x)` |
| Unused value | `!ok` | omit only a pure observation with no duty | no statement |
| Construction | `const p = { x: a, y: b }` | ordered field evaluations and prefix ends | `Row { x: a, y: b }` |
| In-place growth | `xs = [...xs, x]` | Event.giveTo names this store | Append only after completing the selected preparations. |
| Conditional growth | `xs = ok ? [...xs, a] : [...xs, b]` | Each branch has its own install | Preserve the branch and its exact permission. |

### Interface declarations and implementations

An interface uses the same module and name allocation as a class. Its trait, borrowed slice form and implementations live together there. Parent and forwarding references use the selected trait path, including parents from another source file. Only a type without a source home goes into the support module.

Use the name of the selected requirement at each interface call and implementation. Reserve the native consuming end method. Keep dispatch slots in selection only. Substitution changes future uses of a saved place. A generator continuation that redirects later reads to a cursor keeps the spelling of the initial acquisition. A routine has one implicit executor, shared by every call that forwards it. A callback that retains the executor captures it under the same spelling as the caller.

### Counted loops and retained names

Carry the authored loop label from Loop or Traversal to its head. Resolve a transfer by statement identity, including jumps through cleanup. A named direct continue uses the original loop, whereas a continue that must run the step still exits its step block first. Use an unlabelled jump for the nearest compatible target. Print an authored label only for a transfer that needs it. Reserve the generated step and outer destinations in a separate label namespace, disambiguating an actual collision with the reserved target prefix. For integer range starts and integral bit masks omit the suffix only when the other operand fixes the primitive type.

A fixed array with dense ordered parts and a joint installation uses one native array expression. Keep any statements of an independent element inside its expression. Use separate parts for independent cleanup, retained addresses and out-of-order installation. A checked access that needs its selector twice uses the selected save for both the check and the access.

**[Rules 41 and 43–45](../../../shared/design/hld/output.md#variables-arguments-and-copies).** Place each unsaved argument directly in
the call, as a value or the selected reference. Follow the order of the
callee, receiver and inputs. A deferred mutable borrow can conflict with a
later read of that same native place. A literal with no retained loan and
a direct read of a separate local or its fields need no extra binding.
This includes the address of a final read when shared proves the source
unchanged. Apply the same place and overlap test to that address. The
last use alone does not authorize a loan.
A direct immediate reborrow of a different local stays in its argument.
Keep the changing reference usable after the call. At a direct call
with a known reference formal Rust reborrows the local implicitly.
An owned formal, including an open type parameter, gives no such proof. Do not defer a simultaneous
grant or move a check or a separation into the call.
An immutable static already initialized before the call has a stable address
and cannot conflict with a changing place. Keep a lazy initialization at its
selected point, including any failure or suspension.
Preserve the observation point of a computed argument before such a
borrow or a pending transfer when changing that order could change a
failure, an effect or a release. Keep selected saves and support for loans
that outlive the expression. Do not infer new rights from distinct names.

Shared selects the home once. Use.save names that home. When it is absent, the operand can stand at its use, including a steady read or infallible calculation across another operand. Never undo a completed statement to make that choice. A Rust reference to an existing owner can stand directly in an argument when the owner lives for the required interval.

Rust may add a home when an addressable owner must survive the lending expression, when a separate statement or branch would cross an earlier effect or failure boundary, or when Rust takes a loan or evaluates a place in a different order (deferred receiver, simultaneous access or replacement). Count these extra homes by reason for a whole compiler, separately from shared saves. Keep a native test and a neighbouring case without a home for each reason. When text growth receives a reference, pass that reference once.

Take source comments from the published site of the declaration. Carry each line to the typed item, keeping documentation distinct from ordinary comments and outside of executable expressions.

Use a native traversal for unchanged collection input. When a changing source requires indexing, allocate a collision-free index in the ordinary routine name plan. Address the collection once per use, without borrowing an existing address again. Name the producer continuation sequence and the supplied executor executor. Keep the existing continuation and close protocol. An imported runtime item may use its short name ahead of a conflicting generated module path. Leave the latter qualified. Local declarations and arguments have priority over all imports.

Only the shared CountedLoop proof permits a native range. Keep the original bound operands and their order, and fall back to the original loop when preparation or advancing needs other Rust statements. Count reads in the body separately from the test and step. An unused authored counter keeps its name and a local lint attribute. Preserve authored spelling in every role. Generated values use snake case from the ordered shared word candidates, generated types use upper camel case. Only exhaustively conflicting candidates need a suffix.

A local jump may omit its loop label only when no emitted block intervenes.
A pending step can introduce a labelled block around the whole loop body.
A borrowed optional pattern requires all uses of the option to be borrowed
payload projections, including uses that share a place with another expression.
Recursive release queues belong to the types module. Their declarations bind the
short name there and all references use the ordinary type path and import rules.

### Payloads in compound decisions

Rules 31, 40, 43 and 47. Shared identifies a decision and an outcome that proves a projection. The Rust condition can still contain unrelated work. Preserve the whole condition and bind at a test within it. Form an ordered chain for the path on which every operand must succeed. This is the true path of a conjunction or the false path of a disjunction, through negation and through a lazy choice with an inert skipped result. Keep any other expression, including a block with preparations, as a single operand. Do not lift work out of a branch.

A binding replaces exactly one equivalent presence or variant test of the same stable Rust place. An exclusion selects a single complementary variant only for a two-member type. An enclosing proof does not make a test exhaustive in isolation. Reuse a binding already feeding the right operand and keep each independent test. A borrowed pattern must preserve the address form of the projection. Moves, writes and unsupported conversions stay at their original operations.

For a statement testing only independent immutable optional locals for presence, keep the tuple pattern and its whole-arm check before shadowing any name. Otherwise write an ordered Rust let chain. Both a statement and a value use the same successful outcome. If the opposite outcome exits and the binding is needed afterwards, let the successful arm deliver the required bindings and keep one exiting arm. Never duplicate a failure body or evaluate a skipped operand.

### Boolean conditions and narrowed values

The Rust expression tree keeps a selected short circuit as a lazy binary operator.
An entire right operand, including a block of preparations, belongs on the right.
The constant result of a skipped operand must have no additional work. When it
has an installation or cleanup of its own, retain both branches. A pattern that
binds a tested payload takes precedence over a second test or extraction.
A condition of a statement and a condition producing a value follow the same
rules. A binding introduced by a pattern is local to its successful arm. Keep
ownership, mutable uses, whole-value reads and transfers on their selected paths.

An optional value tested for a boolean field is a predicate when absence
gives false. Print a borrowed predicate on the tested place. Only the direct
field read moves into the closure. Leave preparations, transfers, failures
and nonlocal control in their own arms. An explicit match on an optional
value names the absent arm with `None`.

For consecutive alternatives of a conditional expression, print one match when the failed arm tests the same stable local with the same access and a different tag. Each success retains its own binding. Stop at an intervening computation, a different subject, a guarded test or a repeated tag. A fallback that preserves the entire option can use or for a plain value and or_else for an independent infallible expression. A transfer of control or failure belongs to the outer function and stays in a match.

A selected move from an immutable, unshared local may bind the payload
directly in a branch pattern if the move is the first evaluation on that
edge. The same applies immediately after a guard exits on the opposite
edge. Do not bring a move ahead of intervening work. Both arms of a binary
match may take their own payload if each independently meets this rule.

A compound guard exports only payloads the continuation consumes.
Selecting a nested payload reuses its parent inside the guard. That
selection does not itself use the parent after the guard. Independent
reads of either payload still require their bindings.

### Open storage and read inputs

Follow the original binder through a nominal application, a list and a
single present alternative with absence. Find the present type independently
in each shape, never by the ordinal of a union arm. Preserve the storage at
each occurrence, including a reference inside an optional view. A tagged choice needs correspondence for every represented arm. Give shared the Shape answer and the requirements on each binder.

A fixed loan in a field that does not mention a parameter retains its
lifetime in an otherwise generic struct. Put lifetime parameters before
type parameters in the declaration, implementation and uses. Apply rule 62 independently to each method.
For a field declared as a reference to a type parameter, preserve
the address lifetime of the field. A nominal argument carries its
internal lifetimes within the parameter. Do not redeclare those names
on the enclosing product. A field represented by a view must retain its entire shape and the origins of its parts in the one class declaration.
For open products, attach copy obligations to the stored fields. A typed
index in a field does not require its domain to be copyable.

Pass a direct read of a retained parameter by reference throughout its family. Keep the selected form for owned or mutable inputs and fixed results. Keep indirect signatures, unproved forms and public entries separate.
At handoff pass the existing reference or borrow the completed operand.
A known mutable reference type supplies the reborrow, including a lent result, field, typed optional payload or call in a loop. Keep staging for activation, separation, conversion and simultaneous grants.
Keep an explicit reborrow at a bare type parameter or untyped local if the original reference must remain usable. A shared read of a safe load keeps the proven address. A load of a typed local reference also carries this proof, independently of the flag used to distinguish projections through boxes.

Bind the declared parameters of a written definition even for a single
application. A fixed argument in the declaration remains concrete.
An implementation supplies every argument of a shared struct.
Separate the owner's and member's binders by their declarations, even
when the two actual types coincide.

### Tagged families and static interface requirements

Use the selected representative of a tagged choice and the correspondence
of its arms. The nullable partner wraps the same enum. A shared enum and
its loan view use the same type parameters. Read the parameters in the
order given by the shared union binding. Resolve each arm in the declared
pattern before substituting into a selected application. Use its substitution for
each arm, field and use, keeping fixed alternatives concrete. Preserve
the alias when supplied. Check every argument against its declared position. Qualify each variant through the common enum and retain the
representative's case name. The order of closed type IDs establishes
neither the binder nor the arm. Express the views, copy bounds, release plan and lifetimes through the shared requirements. Only shared can divide a group under rule 62.

A call on a retained parameter constrained by an interface uses a static
Rust trait bound. Shared identifies the open member and the selected
concrete method. Use that method with its actual receiver mode, inputs,
result, failure convention and executor. Use one trait for a compatible
set of members and one implementation for each selected witness. Generic
callers substitute the full subject and trait arguments of each required bound, including applications such as `Union<T>`. Bind fresh loan names locally in each predicate.
Omit only fixed or duplicate predicates. Call through the receiver bound. For a free function with several bodies, use the supplied operation for the complete open call. Keep the direct call if the selection is fixed. A missing witness or incompatible convention must be resolved in the answer to the need. It cannot divide the group during emission. A selected dynamic call retains its dynamic interface.

The static bound, all of its implementations and every call agree on
one input convention per member. Pass a compact read by value only if
the declared contract permits it. The declared range determines the trait result. Use the checked effects of this call for its failure route. Lift a total implementation at the trait boundary. A total family
can unwrap a call to a fallible member. Preserve every selected failure
route. Where only another witness of this family can fail, propagate
directly along the route verified by shared. The trait adds no failure to
a closed total routine. Use the group proof for the shared implementation and unwrap a verified total direct call at its own site. A receiver-qualified call that
cannot use dot syntax keeps the owner arguments required to select a
specialized implementation. In its own trait implementation use Self to name that exact receiver.

A local with a closed declared union in a generic body can retain its
whole loan under the same supply proof as a concrete body. Do not
apply this to a varying union. A release that calls through a container
requires its element's release implementation even where the same
element would have native destruction as a separate local.

### Release paths of generic definitions

Classify Rust storage before refining definitions. Use the native key for no physical release or ordinary Rust drop on every path. Preserve observable order, failure, executor inputs and recursive queues. The class retains one declaration and one public spelling across these uses. Distinguish the end trait, executor convention and retained hook receiver when selecting a release implementation. Measure variation within each such group. A native Drop applies to the declaration as a whole.

Use a type parameter when a bound expresses the operation. Ordinary native drop needs no release bound. An owner parameter carried only by a marker needs no bound on its own. A method that owns a value of that parameter or forwards it to another operation can still require the bound. An explicit end of ordered storage requires its element operation even if a single element drops natively. A release calling a hook uses the hook's receiver application, retaining fixed arguments and binding the varying ones with the required traits. Preserve that application through owning fields of enclosing types. The runtime defines Release<W = ()> and TryRelease<W = ()>. Every runtime container or helper that only delegates cleanup forwards the same W of its element in Release and TryRelease. Use the fixed marker of the exact leaf or the associated type of [a foreign release](#a-foreign-release). Keep the same projection through every delegating container. Do not add a witness parameter for a marker that follows from the subject. Preserve the selected end and its failure before completing a fallible adapter. Keep witnesses off stored types. Native Drop cannot bind an operation witness. Preserve the explicit consuming end and its verified exit.

Distinguish explicit fallible or executor-dependent calls when their conventions differ. Keep queued recursive payloads typed. The release queue determines its storage. Shared alone forms routine groups.

Use the selected record pattern for an open structural value. Its parameter identities, declaration and field roles come from shared,
including when two arguments have the same closed type. Substitute the
element of a storage block through that same pattern. Use the ordinary
Rust block representation, record fields and module naming rules.

One plan owns native destruction, the selected recursive group, the
representation of each release call and the distinction between a field
drop and ordered cleanup. Emission uses that same plan. An unselected
release supplies no implementation. A selected release does not by itself
imply an explicit operation at each use.
