# 1. Output

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries. From `Assembly` to the files that `mojo build` reads: `src/tree`, `src/printer`, `src/runtime`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## 1. Directory structure
Each folder holds at most 20 direct units. Files sharing a stem, including `.test.mjs` companions, count once. Subfolders have their own counts. The same limit applies to tests, scripts and the native platform. Files have at most 1,050 lines. Prefer 500 and split by subject. Functions have at most five explicit inputs and span at most 120 lines.

The [file disposition](writer.md#file-disposition) lists the transitions. This inventory gives the destination tree. `test/architecture/structure.test.mjs` compares it with the disk in both directions. A planned file has the mark at the end of its line, and the commit that adds the file takes the mark away. A folder without files in this list can contain any. A folder marked `(fixtures)` also admits test inputs and answers ending in `.ts`, `.mojo`, `.json` or `.txt` below it. List its drivers and helpers individually.

    src/
      index.ts               The public Mojo target entry and external inventory
      emit/                   from typed bodies to the tree
        body.ts                One visit to the closed body in its selected execution domain
        module.ts              Produce module trees and collect the declarations requested by those trees
        routine.ts             Mojo signatures and assembly of native routines from completed blocks
        adapters/             calling the runtime and native code
          apply.ts              calls of functions of the runtime
          archive.ts              checked archive calls
          checks.ts              Device diagnostics at the selected event site
          combine.ts             Native device input packing
          driver.ts             selected application and executor inputs
          entry.ts              receiver callback invocation
          foreign.ts            the call of a function of a library, with its conversions
          hidden.ts             the step of a function type or of an interface
          kernel.ts              Launch adapters for exact selected device numbers and capture positions
          library.ts             Selected foreign-call adaptation
          local.ts              host detail projection and address instructions
          numeric.ts             Device number width and checked operation spelling
          roots.ts               Native root admission and retirement
          runtime.ts              checked runtime roles
          slice.ts               Device views and split output bindings
          subscription.ts        Typed requests to a subscription provider, using the selected executor
          view.ts               forming and counting spans
          worker.ts             closed transfer callbacks
        cleanup/
          ends.ts                Native consumption at a selected end, and duty flag updates
          entries.ts             One projected cleanup per physical representation, its entries and the recursion over its plan
          ordered.ts             One native sequence of ends with entry points into its suffixes
          route.ts               The way of an exit to its target and the groups that share one way
        expressions/
          calls.ts               The operands of a call in their order and form
          construction.ts        The installation of fields, elements and runs of elements
          expression.ts          Typed expression recursion and the consumption of each operand at its use
          growth.ts              An existing list or text that takes the parts of its own replacement
          joins.ts               The variable of a choice, its common mode and the value of each arm
          places.ts              Prepared Mojo lvalues and observations
          use.ts                 The observation, save and transfer of a written value
          values.ts              The value of an expression whose operands are written
        frame/                the state of the writer for one body
          comments.ts          Source remarks at the first and last native rows of a selected construct
          bindings.ts            Native homes for the selected declarations, implicit inputs and storage obligations
          ends.ts                Whether native control can reach the end of a written block
          events.ts              Direct phase and context reads in the current activation
          expression.ts         short names for making rows of the tree
          frame.ts               The native routine, current block and named joins under construction
          held.ts                The forms in which a place holds a value, a loan or a change
          kernel.ts              Output names for selected device instances and launch adapters
          link.ts                Module bindings, native dependency requests and source locations
          signals.ts             The outcomes of an event that the written code handles
          source.ts              The body read for both host and device code
        operations/           operations of the checked body
          invoke.ts              The call itself: function, machine operation, native function, device operation
          list.ts                Native collection primitives with already evaluated inputs
          machine.ts             Closed machine operation to native runtime and primitive selection
          word.ts                Atomic instruction and runtime selection
        releases/             the release plan and its edges
          ending.ts              Native release declarations for selected types
          pending.ts              one group of typed stacks and their release order
          step.ts               the steps of a release of any depth
          stepped.ts            the step that is written now, and the end of a part in it
        slots/                storage and liveness
          moved.ts              moves out of a place
          parts.ts              the fields of an owned record that is taken apart
          split.ts              a record is taken apart before one of its fields leaves for good
        statements/
          arrows.ts              The declaration of an arrow that is only called
          exits.ts               Mojo transfers out of lexical constructs and through a saved finalizer
          choices.ts             What is proved about a choice, and the tests of its labels
          iteration.ts           Native phases of a traversal, including the close edge
          leaving.ts             Loop tests, returns, throws, jumps and the close of a sequence body
          protected.ts           The questions about a protected statement and the arrival of its error
          single.ts              Statements that contain no other statement
          counted.ts             Native ranges for closed, ascending integer loops
          statement.ts           The single recursive dispatcher for selected statements
          stores.ts              The replacement cut and the single installation into a prepared place
          updates.ts             Destructuring, pattern checks, stores, updates and splits as statements
        suspension/
          close.ts               Unopened and paused close with a single owner
          resume.ts              Typed activation fields and continuation placement
        types/                native types, function values and frames
          activation.ts          Typed step and activation storage
          arrow.ts               Attach an emitted closure routine to its native environment
          callbacks.ts          typed native callbacks and release methods
          carrier.ts            Block, UnsafeCell and Word layout
          device.ts              ABI conversion of the prepared launch values
          dispatch.ts            Function and interface adapters over selected native alternatives
          environment.ts         Typed closure fields, invocation object and release convention
          fields.ts               typed fields of an owned alternative
          fixed.ts               Selected device closure layout
          frames.ts              The step and close entry points of the selected frame family
          receiver.ts             typed receivers and construction of callable and interface values
          sequence.ts            A typed sequence adapter and offer storage
          struct.ts              Type declarations, consuming methods and requested structural initializers
          traversal.ts           The native producer interface and request entry
          typing.ts              Native types and constrained origins for selected signatures and inputs
          variant.ts            the struct of a union with a tag
        values/               operations on values and places
          arm.ts                an owned value as an arm of a union
          array.ts               Native fixed storage
          captures.ts            The environment of a function value from its captures
          choice.ts             typed scalar alternatives and conversion
          constant.ts           constants in place and of a module
          fields.ts               construction and use of typed alternatives
          guard.ts               Native state for a source finalizer with more than one arrival
          number.ts              Render the selected operation, domain and arithmetic policy
          packed.ts             vector values and operations
          text.ts                String assembly
          union.ts               Native tags and selected conversions
          unions.ts              places of arms and fields inside a union
          view.ts                Typed receiver representation and requirement calls
      layout/                 how values and loans are represented
        box.ts                boxes for cycles in inline storage
        class.ts              the struct of a class or a record: fields, traits
        constant.ts            Keep scalar constants in registers only for address-independent reads
        environment.ts         Storage of closed environments from supplied captures
        layout.ts              Mojo storage and ABI choices using selection.facts.index, contents and outside
        loan.ts                Native pointer, view and independent scalar representation
        pending.ts              storage groups for recursive release traversal
        raising.ts             Linked native raising conventions
        release.ts             Mojo end representation and provider ownership
        shape.ts              the type of Mojo for a closed type
        step.ts                Choose iterative release helpers within selected type groups only
        union.ts              tag, size and arms of a union
        view.ts                Retain native backing for demanded external views
      printer/                the only place that produces text
        code.ts               expressions, statements and functions
        module.ts             imports and items
        names.ts              the final name of each binding
        numbers.ts            numeric literals
        strength.ts           where parentheses are needed
        struct.ts             the head of a struct: parameters, traits, the error of its release
        types.ts              types, conventions, the growing text with the names in it
        words.ts              reserved words, identifiers in backticks, quoting
        writer.ts             the growing text with its indentation
      project/                from modules to files
        emission.ts            One selection for the whole project, followed by emission against its immutable program
        files.ts              path and text of a generated file
        manifest.ts           the data of `manifest.json`
        options.ts             Requested entry choices and supplied native links
        start.ts              `start.mojo`
      runtime/
        catalog.ts            the list of all functions and types of the runtime
        files.ts              module names used by the catalog
      selection/              what is emitted, into which file, under which name
        arguments.ts          native class arguments and bounds at selected uses
        attributes.ts          Attribute spelling for facts.attributes
        callables.ts           Native tags for reached closures, constants and interface deliveries
        closures.ts            Closure names and module assignment from the reached declarations
        constructors.ts        Whole record uses and constructor names by closed type
        exports.ts             Entry selection and stable ordering of reached declarations
        order.ts              one walk over a routine: the order of uses, jumps across loops, loops with a continue
        spelling.ts            target spelling for generated type and value names
        splits.ts              the statements before which a record is taken apart
        frames.ts              Names for selected producer and resumable layouts
        kernels.ts             The native module of a selected kernel binding
        links.ts              external operations and what implements them
        methods.ts             Native methods for selected declarations and variants
        modules.ts             Module ordering and exports from the closed demand
        names.ts               Native names for selected declarations and variants
        native.ts             native files and how the output names them
        qualification.ts      native module paths and qualification of public names
        select.ts              Provider compatibility at the located demand
        structs.ts            which classes, records and unions the output has, and in which file
        taken.ts              the names that are taken in several places
      tree/                   Mojo as data
        binding.ts            bindings: a wanted name, or none
        comments.ts           source lines at typed row identities
        block.ts              the statements of a block
        expression.ts         expressions
        intrinsic.ts          names of Mojo and its library that generated code uses
        item.ts               items of a module: import, struct, function, constant, type alias
        literal.ts            numbers, texts, truth values
        operator.ts           operators
        precedence.ts         binding strength
        routine.ts            inputs with their conventions, result, error, body
        rows.ts               rows of one type with lists of them
        run.ts                a list in the pool of one row type
        statement.ts          statements
        tree.ts               one output module
        type.ts               types of Mojo, parameters and thin signatures of methods
    runtime/                the complete package copied into each output
      fault.mojo            the error of the language
      async/                tasks, suspension and threads
        inbox.mojo            delivery between threads
        pool.mojo             worker transfers and joins
        producer.mojo         a synchronous sequence from a native file
        frame.mojo            the frame of a body that waits, tasks and async sequences
        task.mojo             results from native code, tasks in a block
      collections/          lists and slices
        list.mojo             what a list needs beside those of Mojo
        slice.mojo            parts of a list
      numbers/              numbers and conversions
        number.mojo           scalar conversions, quotient, remainder and shifts
        number_text.mojo      number formatting for interpolation
      sharing/              iterative destruction
        block.mojo            a block with one owner, and the list of a release by steps
      text/                 strings and scalar operations
        text.mojo             operations on texts
      storage/              addresses and representation
        arm.mojo              typed alternatives and origins
        object.mojo           typed environment and receiver storage
        place.mojo            the functions that make a loan
        packed.mojo           native lane operations
        slots.mojo            typed Block and interior access
    reader/                reading Mojo packages, beside src
      bytes.ts                an input of the compiler. `host/backend/bytes.ts` has the code for Mojo.
      bytes.mjs               the same function on Node
      describe.ts             the answer to the shared compiler
      conditions.ts           native condition evidence, lines joined to one text
      digest.mojo             SHA-256 for `tool.mojo`
      document.ts             what `mojo doc` gives, as rows
      find.ts                 from a name to a package on the disk
      forms.ts                the form of a type of Mojo in Tsonic
      homes.ts                the names and the ids of the declarations
      links.ts                the function behind each id, and what a call needs
      native.ts               a native file against its declarations
      overloads.ts            what one overload is in Tsonic
      requirements.ts         the library version bounds checked against the project environment
      structures.ts           direct source handle signatures and receiver loans
      bindings.ts             native identities and formal counts of authored bindings
      signatures.ts           the text of a type as a tree
      standard.ts             functions of Mojo's own library that need nothing, each with its source
      tool.ts                 what the reader needs from the computer: run `mojo doc`, read a file
      tool.mjs                the same functions on Node, only for building
      tool.mojo               the same functions in the finished command
      installation.mojo       the location and version of a command built by Mojo
    build/                  building with the published compiler
      target.d.ts             the declarations of what `src/index.ts` exports, for a caller in JavaScript
      build.mjs               builds `dist`
      native-command.mjs      the finished command: its program and the files beside it
      node-command.mjs      bootstrap launcher
      command-package.mjs     the command, `libraries`, `src` and the shared compiler as one package of Tsonic
      target.mjs              what the build of the shared compiler has to know about this package
    host/                 what the shared compiler leaves to the platform, for Mojo (part 7, section 6)
      bitcast.ts              equal-width reads of floating and integer bits
      choice.ts               one of two values
      core.ts                 failures of the compiler itself
      input.ts                the bytes of a file
      names.ts                numbers for texts
      unicode.ts              building a text
      utf8.ts                 a text from bytes
      words.ts                a hash of two words
      backend/                the modules that implement declarations of this backend
        bytes.ts                an input of the compiler from the bytes of a file
        tool.ts                 native access to the installed Mojo compiler and its documentation
    command/
      build.ts                the build line for an application
      describe.ts             the answers of the reader as calls of the shared command
      inspection.ts           a printed document from the store, or from `mojo doc` on a miss
      links.ts                the links of the reader as calls of the backend
      main.ts                 `tsonic-mojo`: makes the target and runs the shared command
      manifest.ts             the text of `manifest.json`
      target.ts               the class that implements `Target`
    test/
      architecture/
        dependencies.test.mjs  dependency closure and native runtime inventory
        packages.mjs          shared package discovery for both inventories
        native.test.mjs       admission of native files under part 8A
        approved.tsv          core decisions on native source
        replacement.tsv       unapproved native source held for replacement
        functions.mjs         function lengths and explicit inputs of Mojo
        rules.ts              the rules of sections 1 and 2 for the shared architecture test
        structure.test.mjs
      output/
        control.test.mjs      output and behavior of ordinary control
        positions.test.mjs    positions across calls, suspension and restoration
        device-methods.test.mjs  device methods and captures
        safety.mjs            inventory of native operations
        safety.test.mjs       classification and rejection
        pending.tsv           outstanding unchecked operations
        output.test.mjs       the text of small bodies
        selected-exits.test.mjs  one end for each selected way out of a body
        typed-bodies.test.mjs  the fourteen readings, their size and their native execution
        client.ts
        generate.mjs
        keywords.mjs          one native program covering keyword positions and imports
        lower.mjs
        shape.mjs
        shape.py
      selection/
        selection.test.mjs    selected entries, paths and links
        machine.test.mjs      closed machine operations
      runtime/                Mojo tests of runtime operations (fixtures)
        runtime.test.mjs        builds and runs the tests of the runtime
        constants.supp          LeakSanitizer suppression for Mojo runtime constants
      self/
        self.test.mjs         self compilation
      programs/               one folder for each program: sources, expected output, order of releases (fixtures)
        installed/              cases importing the installed common library (fixtures)
          programs.mjs          modules and calls of each installed case group
          programs.test.mjs     run groups and inspect the suspension sites
        entry.test.mjs          synchronous entry and uncaught failure
        installation.test.mjs   installer, stop and case driver lifetimes
        programs.test.mjs       whole programs
        ticket/                (fixtures)
          proof.mjs            release counts of the ticket program
        lifetimes.test.mjs      combinations, lifetime proofs and thread transfers
        cases/                  cases whose results depend on Mojo task or sequence cleanup (fixtures)
          cases.test.mjs          shared and target-specific cases
      reader/              small Mojo packages, their descriptions; calls at the limits for `standard.ts` (fixtures)
        libraries.test.mjs
        native-fields.test.mjs  native fields, public record aliases and the caller of a library
        kernels.test.mjs        device variants, captures, operations and queue recovery on the card
      command/                package inputs and native bindings (fixtures)
        command.test.mjs        packages that the command builds
        installed.mjs           installed projects, emission and native builds for compiler tests
        providers.mjs           driver, host and library provider tests in the same command run
        language-inputs.test.mjs  common language declarations and links
        contract.test.mjs       shared checks with the invented and actual targets
        inspection.test.mjs   the store of the documents
        entry.mjs               native functions, methods and constructors with and without `raises`
      cost/
        cost.test.mjs           ours against Mojo written by hand
        pairs.mjs             shared inputs, native controls, turns, times and allocations for the five groups
        basics/               arithmetic, text and call controls
        growth/               text growth controls
        lists/                list controls and the native spread
        operations/           operation controls
        waits/                native cursors, task frames and the shared clock binding
        probes/               the programs of the measurements
          storage/            ownership, loans and release
          values/             value operations and constants
          layout/             representation of classes and unions
          build/              compilation and modules
          functions/          function values, control and dispatch
          tasks/              suspension and scheduling
          reader/          native libraries and callbacks
      support/
        platform/             compiler provider for `self/self.test.mjs`
        adapter.mjs           selects the exports and links the operations of shared tests
        boundary.mjs          links of the native operations used in shared cases
        boundary/             native implementations and Tsonic bodies for program-specific signatures
        target.mjs            selects the target files of the boundary before checking
        blocks.c              counts live heap blocks or routes macOS thread checks through the system allocator
        driver.mjs            the published interface with the links of the case driver
        readings/             the fourteen typed bodies of [the readings](body-readings.md)
          bodies.mjs          their sources and the output of one
          sizes.mjs           their size limits
          values.mjs          their native execution
        cases.mjs             the shared cases without Mojo: how many are emitted, or the output of some
        build.mjs             `mojo build` with limits for memory, time and processes
        darwin.mjs            time, resident memory and output of a macOS process group
        client.mjs            builds and runs a client of an installed library
        command.mjs           the command, and packages that it builds
        environment.mjs       installed npm packages and a Pixi environment
        emission.mjs          the outputs of every accepted case, or that it has no entry
        output.mjs            run generated Mojo files in isolation
        entries.mjs           which libraries have no entry, if the shared case does not say it
        join.mjs              many cases as one program
        frames.mojo           case driver tickets and owner callbacks
        natives.mjs           the functions of the native files in `programs`
        immediate.mjs         completed task in the package-free release context
        program.mjs           compiles the sources of a folder and writes the output
        signatures.mjs        small libraries with each kind of type in each place of a signature

## 2. Imports

Only layout/class, layout/release, selection/links and emit/adapters/{runtime,local} import `@source/facts`. Each consumes the published runtime roles or release facts at its decision point. Project options belong to the caller interface. Selection receives only the choices and links.

The target folders are ordered `tree`, `runtime`, `printer`, `layout`, `selection`, `emit`, `project`. TypeScript files under `src` import from the same or an earlier folder without cycles. Section 7 gives the dependencies between native runtime modules. [Section 9](#9-files-of-a-build) gives the build order. The following list specifies the public files of each TypeScript or JavaScript module. A relative import, including a type import or re-export from another folder, uses one of these entries. Names in the second column are relative to their folder. The generated `src/platform/format.ts` has no file in the checkout. The native runtime forms one package from its source folders as described in section 7.

| Module folder | Public files |
| --- | --- |
| `command` | `main.ts` |
| `reader` | `bytes.ts`, `conditions.ts`, `describe.ts`, `document.ts`, `find.ts`, `homes.ts`, `links.ts`, `native.ts`, `requirements.ts`, `standard.ts`, `tool.ts` |
| `host` | `core.ts` |
| `host/backend` | — |
| `build` | `target.d.ts`, `command-package.mjs`, `native-command.mjs`, `target.mjs` |
| `src` | `index.ts` |
| `src/emit` | `body.ts`, `module.ts`, `routine.ts` |
| `src/emit/adapters` | `apply.ts`, `checks.ts`, `combine.ts`, `driver.ts`, `foreign.ts`, `hidden.ts`, `kernel.ts`, `library.ts`, `numeric.ts`, `roots.ts`, `runtime.ts`, `slice.ts`, `view.ts`, `worker.ts` |
| `src/emit/cleanup` | `ends.ts`, `entries.ts`, `ordered.ts`, `route.ts` |
| `src/emit/expressions` | `expression.ts`, `growth.ts`, `joins.ts`, `places.ts` |
| `src/emit/statements` | `exits.ts`, `statement.ts` |
| `src/emit/suspension` | `resume.ts` |
| `src/emit/frame` | `bindings.ts`, `comments.ts`, `ends.ts`, `events.ts`, `expression.ts`, `frame.ts`, `held.ts`, `kernel.ts`, `link.ts`, `signals.ts`, `source.ts` |
| `src/emit/operations` | `invoke.ts` |
| `src/emit/releases` | `ending.ts`, `pending.ts`, `step.ts`, `stepped.ts` |
| `src/emit/slots` | `moved.ts`, `parts.ts`, `split.ts` |
| `src/emit/types` | `activation.ts`, `arrow.ts`, `callbacks.ts`, `device.ts`, `dispatch.ts`, `environment.ts`, `fixed.ts`, `frames.ts`, `receiver.ts`, `sequence.ts`, `struct.ts`, `typing.ts`, `variant.ts` |
| `src/emit/values` | `arm.ts`, `array.ts`, `captures.ts`, `choice.ts`, `constant.ts`, `fields.ts`, `guard.ts`, `number.ts`, `packed.ts`, `text.ts`, `union.ts`, `unions.ts`, `view.ts` |
| `src/layout` | `class.ts`, `constant.ts`, `layout.ts`, `loan.ts`, `pending.ts`, `raising.ts`, `release.ts`, `shape.ts`, `step.ts`, `union.ts`, `view.ts` |
| `src/printer` | `module.ts` |
| `src/project` | `emission.ts`, `manifest.ts`, `options.ts` |
| `src/runtime` | `catalog.ts`, `files.ts` |
| `src/selection` | `arguments.ts`, `attributes.ts`, `callables.ts`, `closures.ts`, `constructors.ts`, `exports.ts`, `frames.ts`, `kernels.ts`, `links.ts`, `methods.ts`, `modules.ts`, `names.ts`, `native.ts`, `order.ts`, `qualification.ts`, `select.ts`, `spelling.ts`, `splits.ts`, `structs.ts`, `taken.ts` |
| `src/tree` | `binding.ts`, `block.ts`, `comments.ts`, `expression.ts`, `intrinsic.ts`, `item.ts`, `literal.ts`, `operator.ts`, `precedence.ts`, `routine.ts`, `rows.ts`, `run.ts`, `statement.ts`, `tree.ts`, `type.ts` |

| Folder | Reads of the shared compiler |
| --- | --- |
| `tree`, `printer` | `base`, `platform` |
| `runtime` | `platform` for its TypeScript catalog |
| layout, selection, emit, project | the checked program and writer interface |
| `reader` | `platform`, `cli/command/src/package/metadata` and `cli/command/src/settings/paths` |
| `command` | `base`, `platform`, `program` and the shared command. It also reads the target interface, selection, project types and `libraries`. |

- Enforce the import restrictions, down to members and construction. Part 8 tests the boundary.
- `tree` and `printer` do not know Tsonic.
- `libraries` imports nothing from `src`, and `src` nothing from it. `command` is the only place that knows both.
- Test program operations by id and role. Compare text only for the specified native name, path, directive and link contracts. Never recognize a package by source spelling to change an operation.
- `tree/intrinsic` owns prelude names that bindings can hide. The runtime catalog owns names imported from `tsonic_runtime`. The printer owns fixed syntax.

## 3. What is read from Program
Call `select(assembly, choices)` with the original Assembly. Keep its single Selection alive for the whole project. The [writer LLD](writer.md) gives the visit order. [All forty decisions](body-answers.md) identify the exact read and the Mojo choice. Use Program for declarations, layouts, contracts, constant data and source sites. Selection.facts supplies the closed demand. The sole executable input is Selection.body(number, domain).

| Consumer | Shared input | Mojo decision |
| --- | --- | --- |
| selection | entries, closed demand, driver, origins, deliveries and selected targets | modules, signatures, symbols and dispatch |
| selection/links | Supply, kernels, signatures, attributes | bindings and argument placement |
| layout | TypeContents, carriers, layouts, cleanup, executor queries | size, alignment, storage and native ends |
| emit/frame | SelectedBody.signature, bindings, storage, support and point events | native homes, frame fields and destinations |
| emit/statements, emit/expressions | statement, expression, use, selected invocation and outcomes | native syntax in source order |
| emit/cleanup, emit/releases | body.cleanup(retained, needsPlan), selected ends and effects | native scopes, joins and typed consuming methods |
| emit/suspension | initial, waiting cases, delivery and closed outcomes | native resume and close entries |
| `project` | origins, positions, declaration names, module constants, attributes and entry signatures | UTF-16 diagnostics, imports, launcher and manifest |

Read every variant by tag (parts 2–6 and 9). Fail validation on a missing branch. Locate platform refusals at the selected use.

Use Binding.name and Definition.name as supplied. Retain spelling and case and keep the declaration site even when a generated binding has no name. Resolve collisions only in the target namespace. Use each selected site's own start and exclusive end, including a source span within a generated operation.

A Function, Method or Constructor attribute names its routine. Class and Record identify declarations, Field and Parameter use the indicated member or input. Read CoreMarker in §8. A native marker without a core tag must have a matching target interpretation or raise MOJO_ATTRIBUTE at its site.

For `x=move(y)` take the replacement outcome at the supplied point. Use the local entry even if the enclosing scope has no region. Emit Install once, including after a failed old end.

**Executor ABI.** Read the selected answers of [part 10 §4](10-machine.md#4-closed-selection-and-instruction-dispatch) for every signature and use. A constant or native binding cannot create an extra hidden parameter.

## 4. Tree
Each output module has one `Tree`. Rows refer to each other by position. Lists occupy runs in a pool. The emitter supplies a preferred spelling or an unnamed binding. The printer assigns a free name.

| Kind | Rows |
| --- | --- |
| expression | reference, receiver, intrinsic, literal including `None`, member, load (`p[]`), byte range ([part 2](02-values.md#7-text)), call, named argument, specialization, type as a function, unary, binary, choice (`a if c else b`), move (`x^`), list |
| statement | evaluate or discard a result, declare a variable with or without a value, assign, return, raise, if, match with ordered cases and a default, while, break, continue, try with an `except`, a `finally` or both |
| type | name with arguments, a computed count, a number, truth value or text as an argument, origin parameter, wildcard, thin method signature |
| item | import, struct with parameters, traits, fields and functions, function, `comptime` constant or type alias |

A function value uses its named dispatch struct as described in [part 4](04-functions.md#6-function-values). A computed count such as `unionwords[A, B]()` uses a named binding and a list of type arguments.

**A struct** is `StructItem(binding, form, fields, methods)` with a run of `StructField(name, type)` in `Tree.fields`. The run follows the order of the fields also if other rows come between them in the pool. A field uses the member spelling from part 2 §3 and takes no name of the module. An empty run represents a type without fields. If the body has no other declaration, print the native empty statement ([part 2](02-values.md#3-classes-and-records)). The other parts of a struct are its form (`StructForm`: origin parameters, whether it can be copied, whether its release is planned and the single trait for a frame or a native callback, if any) and a run of `Method` entries. Generated methods include constructors, release, dispatch and callback methods. Ordinary methods of a Tsonic class become module functions.

Represent the optional caller slot, a callable parameter and a typed nested function with its capture conventions in the tree. Part 5 §§2,7 owns their choice. A nested function has its own binding scope. After any raises clause, print a read capture for an immutable input and change access only where permitted. Never store fragments of native code.

## 5. Printer
- Indentation of four spaces, one statement on a line, parentheses only where they are needed. `mojo format` is not run: it would add a tool to step 1 and changes nothing in the meaning.
- **A comparison inside another one always has parentheses.** `a < b < c` compares twice in Mojo.
- **A literal has no type of its own** and is exact without a limit, so `emit` gives one of two literals a type: `Int32(1) + 2`.
- Both compiler hosts give the printer the same digits, including the sign of zero. For a float without a decimal point or exponent the printer appends `.0`.
- **A struct without a generated `__init__`** is printed with `@fieldwise_init`. This one has no planned release:

      @fieldwise_init
      struct Point(Movable):
          var x: Int32
          var y: Int32

  The decorator is fixed syntax in Mojo 1.3.0. It is printed literally, and a function with the same name can stand beside it. `Movable` is a name of the prelude, so it is imported under another name where the module hides it. `Copyable` is added if the language can copy the type ([part 2](02-values.md#10-copies)).
- The module pass declares all bindings before the first import is written, so a type can be used before its definition.
- Write `_ = …` for discarded values. Apply the warning policy of part 8 to every compiler invocation. Never classify a warning by the spelling of an identifier.
- **Depth.** `Frame.push` names an expression when its height would exceed 100. Literals have height zero.

## 6. Names

For a source file `stats/counts.ts`, the native file in the package is `stats/counts.mojo`. An authored record and its users stay together.

    @fieldwise_init
    struct Count(Copyable, Movable):
        var total: UInt8

    def add(count: Count) -> UInt8:
        var step: UInt8 = 8
        return count.total + step

Shared supplies the path, declaring module, stem of each type and function instance, and the origin or role of each required save. Use these facts only for spelling. In particular a saved expression is still a temporary for transfer purposes. A target-only binding takes its native role, such as `cursor`, `error` or `result`. One cursor is `cursor`. Two in a scope are `cursor_1` and `cursor_2`. Keep an authored `count` ahead of a store named for it, which gets `count_2`. Skip every occupied name. Sibling scopes may reuse names. An implicit executor uses the same rule as a generated local.

A single closed application of `Stack` is `Stack`. With both integer and text stacks in that module, use `Stack_int32` and `Stack_string`. Count applications in the native scope, including methods in the same struct. Distinguish equal expanded names by a number only when needed.

Name a source file beside an equally named directory with the role `Module` after its stem. For `ast.ts` and `ast/node.ts` write `astModule.mojo` and `ast/node.mojo`. Reserve the paths of actual files and packages before assigning a generated name. If the author already used `astModule`, try `astFile` before a number. Exports, imports, entry and re-exports all use the same selected path.

Group bindings from the same module in first-use order, retaining each binding's public spelling and local alias. A long group may span several lines. Resolve a colliding import in the importing file. Add the nearest module component, then successive enclosing package components if needed. The declaration and unrelated files keep their own name. Include hidden prelude names only when referenced. For example, a module with a local `Entry` importing two functions and a second `Entry` from the parser can write

```mojo
from project.parser import parse, Entry as parser_Entry, token
```

Reserve definitions referenced from other modules before helpers and imports. A helper named `present` in the same module as the authored `present` takes a suffix. A read companion and secondary names use the home of the selected type.

For direct growth the store itself finishes the expression. Use the old place once and install the queued writes there. No intermediate binding receives a copy of the growing text or list.

```mojo
for part in parts:
    self.output.write(part)
```

Use the input or expression itself when its only use can stay in place. Keep storage for ordering, mutation, failure, lifetime, repeated observation or a native representation change. A typed numeric destination accepts its literal directly. An expression needing a particular numeric width without that context still supplies its type.

- The spelling of the program stays. A reserved word is written in backticks. Use a plain local name for a read input in a visitor capture list. Mojo rejects backticks there. Disambiguate an input whose name is a convention by writing the convention explicitly. Keep contextual words outside that position unchanged. In a method or constructor `self` names the object even in backticks. Prefer `_self` for a competing local or input, then a free numbered variant. A visitor capture that requires a lexical escape uses the same prefix rule for a keyword. `union`, `enum` and `guard` are reserved since 1.3.0.
- Reserve launcher, fixed and public names before private allocation. Use one map for definitions, calls, imports and manifest. Refuse incompatible fixed names at their sites.
- Preserve a shared stem for synthesized definitions. Only a definition without any stem falls back to `generated`. Try all supplied names before numbering private collisions. Number each generated pair of visitor functions by its Advance. Mojo shares their names across sibling blocks of one routine. Separate closed routines so Mojo never resolves an overload again.
- `main` is taken in every module except the start file. Mojo sees the start of a program in it wherever it stands, and does not let it raise a `Failure`.
- Alias any hidden prelude name actually used. Include `UInt`, `StringSpan` and `TrivialRegisterPassable`. For source `main` and a function already named like its generated alias, allocate a fresh symbol once. Test both entry orders.
- **Between modules.** Keep each root and exported spelling. In the defining module allocate the function once and publish its actual symbol for all reexports. Resolve public collisions by stable source identity.
- **A constant of a class** is a constant of the module with the name of both: `Math.PI` is `Math_PI`. So two classes can have a constant with the same name, and a caller in Mojo recognises it. `Program` gives the class beside the name. If a name is taken, it gets a number like every other.
- **Arrows.** `selection/closures` uses the enclosing function's name with `_closure` for the function and `_captures` for its environment. A collision adds a number.
- Name a union by its source alias when it has one. For an anonymous union take the first three arm names in the checked order, join them with `Or` and append `OrMore` if arms remain. A two-arm union of `Row` and `boolean` can thus be `RowOrBoolean`. Allocate the result in the same scope as other types. Resolve overlapping stems there before writing a definition, import or reference. The [typed alternatives](02a-alternatives.md) use the same closed type names for their fields.
- Use the shared type name and home. Preserve the declaration in its own source module. Forward additional public aliases. For distinct applications prefer argument names to a number. Only structures with no declaring module and shared native support belong in `tsonic_types.mojo`.
- Place instances and constants by module, closures by owner. Use the manifest to report the actual native names.
- Map the empty language module to `tsonic_program/library.mojo`. Escape colliding paths by source identity.

## 7. Runtime

The [runtime table](08a-dependencies.md#runtime-files) specifies every native module and its responsibility. Keep the catalog in this order of dependence. The leaves are scalar, typed storage and failure helpers. List, span, string and formatted numbers can depend on these leaves. Release records depend on storage. Typed frames, tasks, callbacks and producers may use these layers. No dependency returns from storage to a task or from a runtime file to an application layout. Pass the concrete type or typed callable as a parameter. Use Optional for conditional presence and explicit take.
- The emitter imports each runtime name from the module in `runtime/catalog`. A binding can have a local alias.
- For a call marked `placed` in the catalog, the last input is the source place. `Failure` also preserves failures raised elsewhere. Counts and positions of the language are `UInt32`.

## 8. Selection

| File | Owns | Excludes |
| --- | --- | --- |
| `options` | root choices and native bindings | entry validity and reach |
| `attributes` | check each marker and closed form against Mojo and report `MOJO_ATTRIBUTE` at the marker | reading the directive, evaluating arguments and printing syntax |
| `exports` | native ABI eligibility of resolved entries, `MOJO_EXPORT` | searching for matching source entries |
| links | bind selected Supply rows, `MOJO_LINK` | selecting uses |
| `native` | external class and function declarations, their source sites and expected signatures | locating a native file, owned by `command/links` |
| `modules` | the path of each output module, and what is defined in it | names inside |
| `names`, `taken` | the name of each function and constant in its module | names inside a function |
| `methods`, `kernels`, `select` | method spelling, selected variant names and native representations | inferring loans, call targets or launch roots |

- Use the selection. Call `select(assembly, choices)` once. Pass empty choices for an application. For libraries pass ordered ById or ByName requests. Report the first SelectionIssue with its position, including Repeated across both forms. Follow demand in order, retaining first origin per reason and exporting home. Keep type, End, delivery, code, capability and device uses distinct. Supply covers emitted domains only.

- An invalid or repeated request is an error of the caller. Give its zero-based position and reason, without a source site. Include the export name and root file when available. A valid request whose implementation is refused keeps its source site.
- The public signature includes exactly the visible type paths from each selected entry. Follow labelled TypeContents edges. Stop at restricted fields, captures and implementing classes. Reach for layout or release does not grant visibility. Require links for demanded native types only.
- **An application** exports only `main`. Everything about its start is in [part 5](05-tasks-and-threads.md#11-an-entry-that-waits).
- **A library as output** has no launcher. For each selected export the manifest lists the public name, generated module and symbol, and whether the call can fail or returns a task. Import that symbol from that module. Parts [2](02-values.md) and [3](03-loans-and-releases.md#3-which-form-a-loan-gets) give the value and loan conventions.
- Use the selected module key for output paths and the original source site for diagnostics. Omit the target suffix.
- [Part 6](06-libraries.md#7-links-and-calls) defines links and conversions.

The codes are in [section 5 of the HLD](../HLD.md#5-limits-and-refusals).

### Source attributes

Read the selection (Names and attributes).
Take the selected subject kind, original declaration and member or parameter position before erasure. A sorted structural field position is for access only. A foreign marker without a Mojo interpretation gets a refusal with marker, target and source site. Check placement after naming and before output. An attribute cannot add a call or hidden input.

- Use the inline marker of the routine for `@always_inline`. Apply a source hint to each closed function or method, including a device copy. On a suspended function the callable entry receives it.
- For `cname`, require a single emitted host function with a free symbol. Reserve `main`. Use a scalar C signature with no receiver, loans, hidden inputs, task, sequence or error. A void result is also valid. Write `@export("name")` and `abi(.c)` together. Never export a device copy.
- Use `@align(n)` on a class. Check every placement and stride, including fields, arrays and native arms. Walk the inline Mojo field layouts. If an arm exceeds word alignment, use the typed storage of part 2. A structural record alias alone has no distinct layout to align. Refuse an unsatisfied native placement at the selected request.
- Use `@deprecated` on a routine, constructor or class. Keep deprecation of fields and parameters as comments at their declarations. A record alias and its named fields get source-located comments in the original module, since sharing a structural type must not deprecate other aliases. Deprecation alone never refuses a program.

Keep these data on typed items and routines. The printer quotes all
messages and symbols, including text in a single-line comment. Check
text and native compilation, alignment and symbol visibility, comments
and marker-site refusals with the command tests.

## 9. Files of a build

The shared tests use the same runtime files as this output. Their adapter links a pending operation of the fixture as it would link a native function of a package. A joined build changes module paths to keep the outputs separate. [Part 8](08-tests.md#3-shared-cases) describes the checks.

    Program → select → Supply → layout → storage and names
            → emission → launcher and manifest

Complete planning for the selection before printing. A refusal leaves no files.

    out/mojo/
      .tsonic                         the marker of the shared command
      start.mojo                      application entry and exit, absent for a library
      manifest.json                   versions, files, exports and package identities
      tsonic_types.mojo               anonymous shared support or stepped releases, when needed
      tsonic_frames.mojo              frame dispatch or native callback addresses, when needed
      tsonic_program/<package>/<path>.mojo     one file per emitted module
      tsonic_runtime/<file>.mojo      the whole runtime package
      tsonic_sources/p<number>        a link to the source root of that installation

- **`start.mojo`** is not part of a package. If it were, Mojo would have the module twice (P7).
- **`tsonic_types.mojo`.** A closed record or union is one type in the whole program, so it has one struct in a place that every module can import. It imports the classes that it contains from their modules. Mojo allows modules that import each other in a circle, also for types that refer to each other (P7). Emit function descriptors only for the native uses in [part 4](04-functions.md#6-function-values).
- **Native files** are compiled in place and not copied ([the build rules](../../../../cli/command/design/21-command.md#7-writing-the-output)). The import is `from tsonic_sources.p0.views.render import paint` ([part 6](06-libraries.md#8-native-files)). With `-I src` alone, the folders `views` of two packages would be the same module. A name that is no identifier, such as `my-views`, is written in backticks (P7).
- The generated names use the prefix `tsonic_` to reduce collisions with library names.

**Building an application.** The import folder contains the generated modules and runtime.

    mojo build -I out/mojo out/mojo/start.mojo -o app

The command prints the entire line after a build ([part 7](07-command.md#4-check-and-build)). The target uses Mojo’s native floating-point arithmetic (P5). A build needs no rounding option or marker in `start.mojo`. The user can select an optimization level. Mojo finds native packages through Pixi. Installed Tsonic sources come from npm.

## 10. Tests

| Proof | Group |
| --- | --- |
| the list of section 1, the imports of section 2, the length of files | structure |
| the text of each row of the tree; a struct with a reserved word as a field, beside functions called `Movable` and `fieldwise_init`; two runs of fields in one module; a type before its definition; an empty run is refused; what Mojo computes from every pair of operators | output |
| a folder beside a file of its name with a native file each, and a helper | command |
| modules in a circle; a record and a union that several modules use | cases |
| the printed build line uses only the output folder, entry and executable | command, contract |

[Part 8](08-tests.md) describes the groups.

## 11. Native forms

    def total(value: Int32) -> Int32:
        var next: Int32 = 0
        next += value + 1
        return next

    def count(limit: Int32) -> Int32:
        var total: Int32 = 0
        for i in range(limit):
            total += i
        return total

A typed upper bound supplies the domain of a zero-based range. For a literal upper bound with no type preserve the typed start. Use a typed ascending range for a local counter with a stable upper bound and exactly one unit advance. The final advance to an exclusive bound cannot overflow. Keep the ordinary loop when a mutation, a borrow, a suspension or a transfer of control could make the two forms differ.

Keep a literal bare when the declared type or the other operand fixes its exact native domain. Keep one typed operand when both are literals. A conversion between distinct domains stays explicit.


Shared owns the type, order of uses, transfer, access, storage group, support, possible outcomes and cleanup. The Mojo writer chooses the native representation within those facts. Use a native expression when it preserves those observations. A change of representation needs a language feature or a measured cost. Cost gives no permission to bypass a native check.

A reference has a real origin, the storage that remains live for its use. A saved position identifies a projection of that storage. A typed store holds one concrete type. A generation distinguishes successive occupants of the same slot.

| Fast Mojo idiom | How it is reached | Example |
|---|---|---|
| SIMD | User through an explicit native binding. Automatic lane selection for general expressions is missing. | `SIMD[DType.float32, 8]` |
| Compile-time parameters | Compiler for closed extents, user through native generics | `Array[Int32, 8]` |
| Span | Compiler for a supported slice | `Span(xs)` |
| Capacity reservation | User and compiler for known growth | `xs.reserve(32)` |
| Fixed array | Compiler for fixed extent | `Array[UInt8, 16]` |
| Inlining | User marker and compiler for native helpers | `@always_inline` |
| Explicit vectorized loop | User through a native function. Automatic explicit vectorization is missing. | `vectorize[body, 8](n)` |
| Value types | Compiler for classes and records | `struct Point(Movable)` |
| Ownership transfer | Compiler for an owned last use | `consume(x^)` |

Before changing the native tree, read the closed type and selected binding. Copy a field number, count, binding or operation out of a table before calling code that mutates that table. Hold the checked body on loan while reading it. Transfer each local mutable table to its sole owner once complete. For a signed value up to 32 bits, extend the declared sign bit before decimal printing.

## Source comments

    # Count completed entries.
    def count(rows: List[Row]) -> Int32:
        # Only the final entry may be unfinished.
        return rows.size  # Includes the header.

Shared selects comments for each source site and removes directives. The writer carries their lines on the corresponding declaration, method, field or statement. The first emitted statement receives leading lines and the last receives trailing lines. If a construct emits nothing it has no place for a comment. Reusing a statement reuses its identity and its comments. The printer writes Mojo comment markers at the indentation of the destination. Both ordinary and documentation comments stay outside the executable expressions. A statement with comments keeps its own line when a single-line conditional would hide its comments.

## Authored imports

    from app.numbers import amount as base, Count as Total

The shared program chooses the local name from the importing module and the selected definition or closed type. An explicit rename has priority over an unrenamed import. Ties follow source order. Keep the remote symbol separate from the binding used here. This also holds for directly imported external operations and types. Do not rename the member of a native owner, or change the native module used to link it. Give declarations of the module and authored imports their names before generated bindings. Resolve any remaining conflicts using the same path and scope rules for all imports.

## Declaration order

    from app.format import heading

    def show(value: Row) -> String:
        return heading(value.name)

    struct Row:
        var name: String

Declarations of a source file keep their relative order, even when a function refers to a later type. Order by the selected source site within that file, never by the time of the first reference. A group produced by one definition keeps its internal order, including any necessary aliases or operations on a constant. Imports precede the declarations. A blank line separates routines and types from each other and from their neighbours. Generated support without a source home retains its order of construction. Receiver methods follow their source order within the owner.

The name plan receives the spelling of each directory, type, case, function, field, local and constant before resolving collisions. The normal Mojo forms are snake_case for words representing values and PascalCase for types. This includes snake_case union cases, module constants and origin parameters. The project can retain source spellings instead. Keep native bindings and source names exposed as data unchanged. Mojo has no private modifier. Preserve indivisible spellings even when longer than the line limit.

## Name choices within a scope

    var currentRow: Row = readRow()
    var row = readRow()
    var read_row_result = readRow()
    var entry: RecordCostItem = makeEntry()

Keep authored identifiers unchanged. Assign them before unnamed saves in the same lexical scope. For each save try the shared proposals in order. Use the authored spelling when present and join generated words with underscores. A later proposal wins over a numeric suffix. Suspended frame fields follow the same rule after the frame protocol names have been reserved. Join generated type components in upper camel case. A source type stem remains unchanged when adding generic arguments. An anonymous record gets its field words from the shared stem.

### Keyword spelling and proof

    from `if` import `if` as Item
    var `while`: Int32 = Item(7).`if`

The [identifier and keyword reference](https://mojolang.static.modular.com/docs/reference/keywords/) distinguishes words of the language and input conventions. Record their spelling rules for the pinned compiler in the writer. Use the original word in backticks wherever that form preserves identity. If a position rejects it, reserve a prefixed name in the declaration's scope and carry that choice to each reference. The source compiler never invokes Mojo to choose a name.

One generated program exercises every reserved spelling across files, imports, types, fields, calls and local references. Construct it as output trees so that an input-language keyword can also serve as a target identifier. Compile and execute it with the pinned compiler in the writer's tests.

## Source constructs and their native forms

The shared writer contract supplies the decisions. Use the following native forms wherever they preserve the checked result, speed, order, identity, failure and ownership. The [writer entry](../lld/src/index.ts) assigns the implementation responsibilities. Count departures against the complete generated compiler and record each by row with its reason. A measured defect remains open until corrected.

| Row | Source | Mojo |
|---|---|---|
| 1 | Directory | Package with the source directory name |
| 2 | File | Module inside that package |
| 3 | Library | Top package retaining the package's name and instance |
| 4 | Class | One struct with its members |
| 5 | Free function | Module-level def |
| 6 | Method | Receiver method using self |
| 7 | Constructor | __init__ with direct field initialization |
| 8 | File constant | comptime value or stable storage |
| 9 | Interface requirement | Trait bound |
| 10 | Type alias | Author's name wherever the type can be named |
| 11 | Union | Named cases with one active payload |
| 12 | Nullable type | Optional[T] |
| 13 | Test followed by use | Test absence or the case and bind its payload once |
| 14 | Short circuit, choice and coalescing | and, or, not and conditional expressions |
| 15 | Loop, break and continue | Equivalent range for, otherwise while with the source test and step |
| 16 | Local | Authored binding |
| 17 | Argument | Operand directly in the call |
| 18 | List element | Checked access |
| 19 | Throw and catch | raise and try/except |
| 20 | Ordinary end | Destructor at the selected end |
| 21 | Generic definition | One parametric definition for compatible instances |
| 22 | Read | Borrowed argument |
| 23 | Last owned use selected for transfer | ^ on the owned place |
| 24 | Interpolation | One String expression |
| 25 | Async function and await | Task with explicit continuation |
| 26 | Import | One group per module, wrapped for long lists |
| 27 | Authored name | Preserve it, applying the fixed table for illegal spellings |
| 28 | Invented name | Noun for its role, number only when words cannot distinguish it |
| 29 | Number | Exact literal with only the required type information |
| 30 | Error location | No location, number or placeholder by default |
| 31 | Comments and blank lines between members | Retain them on surviving members |
| 32 | Suppressed warnings | None |
| 33 | Interface value | Closed dispatch |
| 34 | Switch, type or presence test, pattern | Case test |
| 35 | Text and numeric cases | Compare the actual values |
| 36 | Mutable place, reborrow and escaping loan | Mutable or read access with the actual origins |
| 37 | Owned input, move and explicit copy | Owned value or selected copy |
| 38 | Function value and captures | Function or captured environment |
| 39 | Native call and conversion | Bound symbol and its selected ABI |
| 40 | Generator, yield, delegation and iteration | Iterator and for |
| 41 | Async iteration, cancellation and close | Resumable owner with close |
| 42 | Finally, failing or awaited end | Explicit cleanup with pending outcome |
| 43 | Scoped thread, lock and atomic | Scoped job, guard and ordered atomic |
| 44 | Where, type evaluation, quotation and comptime | Compile-time evaluation |
| 45 | Record, fixed array, list and slice | Struct, fixed storage, List and view |
| 46 | Destructuring, spread and rest | Ordered bindings |
| 47 | Named scalar, arithmetic, conversion and operator | Typed operation |
| 48 | Assignment, compound update and increment | Assignment or equivalent selected update |
| 49 | Reference identity and shared ownership | Selected shared handle |
| 50 | Overload, static requirement and operator method | Selected overload |
| 51 | Character, text and slash literal | Scalar, string and selected regex provider |
| 52 | Entry, export, re-export and type-only import | Public names and imports |
| 53 | Kernel | Selected provider where supported |

### Conditions on the native forms

- **1–10, 26–28, 50, 52.** Keep different package instances and defining modules distinct. Resolve a real ambiguity, shadow or overload change with the shortest distinguishing source component. Imports never execute source initializers. Materialize an observable constant only once and at the selected time. A replacing receiver names the actual place. Initialize fields in order without placeholders. On failure end only initialized fields.
- **9–14, 33–35.** An alias changes spelling only. Use the selected public name, then defining module and declaration order for equivalent closed aliases. Preserve a discriminator when representations overlap. An unrepresentable native optional needs an explicit option. Evaluate the subject once and reuse a view within its proven extent. Obtain a new view after invalidation. Keep each lazy operand's preparation on its edge.
- **15–18, 22–24, 36–38, 46, 48.** A range requires the same start, bound, test, step and overflow behavior throughout. Preserve outer transfers and execute a visible step once on continue. Evaluate operands once in order and check a destination before its right side. Respect explicitly acknowledged unchecked access. Introduce the narrowest binding only for repeated evaluation, observable order or failure, address, lifetime, join, suspension or cleanup. Preserve stable storage for escaping views. Transfer only at the selected use. Copy for value semantics, including owned delivery from a borrowed source, or if the loan cannot be proved. Preserve capture rights and at-most-once invocation.
- **19–20, 37, 40–42.** Propagate directly only across equivalent cleanup. Preserve the handler, pending transfer and last escaping failure. End bindings and temporaries in reverse binding and acquisition order respectively. Follow the specified reverse field order. End an abandoned result. Preserve partial moves and explicit finish. Use explicit work for failing or suspending ends.
- **21, 44.** Share a definition only with equivalent representation, passing, dispatch, failure and cleanup and no speed loss. An incompatible instance needs its own definition. Keep only selected constants or residual operations. There is no runtime interpreter for type evaluation.
- **24–25, 40–43.** Native formatting must preserve conversions, effects and text. A frame is required if native execution changes eager start, first advance, cancellation, suspension, delivery or close. Retain unstarted owners. Close a child before outer cleanup. Wait only on permitted paths. Enforce thread capabilities, join, guards and memory order through the selected provider.
- **29–32, 39, 47, 51, 53.** Preserve precision, overflow, bits, overload and encoding. Convert a native failure once and preserve its existing origin on rethrow. Compiler diagnostics retain their own locations. Never emulate an unsupported provider. Attach comments without producing directives or changing syntax.
- **4, 36, 45, 49.** Preserve one object when identity matters and retain each escaping view's backing for its selected lifetime.

### Measured departures

Row 16 has one confirmed incorrect lifetime in the coalescing regression described in [part 3](03-loans-and-releases.md). It requires one initialized home for the conditional owner. Count compiler occurrences independently. The initial compiler measurement of 440,662 project lines had 57,280 individual project import lines (26), 81,595 numbered payload or take names (11, 28) and 3,174 source position strings (30). These counts identify work to check and confer no exception.
