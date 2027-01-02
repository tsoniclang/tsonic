# 1. Output

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries. From `Assembly` to the files that `mojo build` reads: `src/tree`, `src/printer`, `src/runtime`, `src/selection` and `src/project`. The form of values is in [part 2](02-values.md), the translation of functions in [part 4](04-functions.md).

## Native generic declarations

Rule 62 holds without an exception: one struct for each generic class, `struct Map[K: Movable, V: Movable]`. No argument, end, copy, constructor or loan splits a struct. Read the body to write from `groups.written`. Read every field, binding, call and result with its declared type, so a parameter is known by its declaration and never by comparing closed types.

**Header.** The parameters are those of the declaration, in their order and with their names, also with a single application. A type function has no form in Mojo, so it is no parameter. A static value is a value parameter: `Int`, `Bool` or `StaticString`. A field whose stored type cannot be written with the parameters adds one parameter for its storage, after those of the class and named after the field:

    class Tag<F extends typefn<1>> { readonly item: F<int32>; }
    struct Tag[ItemStorage: Movable & Deinitable](Movable, …):
        var item: Self.ItemStorage

Each parameter has one of two bounds: `Movable` if an application has a planned end for it, otherwise `Movable & Deinitable`. A class that stands in a field, an input or a body of another class asks no more of a parameter than that class does: `Entries[K, V]` has `V: Movable` because `Map` has it. No bound offers a copy, because a copy always goes through `copyany`. A bound never splits a struct. The struct is `Copyable where conforms_to(T, Copyable)` if the class has a copy whenever its arguments have one. It is `Deinitable where conforms_to(T, Deinitable)` if only its arguments can require an end. If the class itself has an end, it is `Planned, not Deinitable`. Otherwise it is `Planned` and `Deinitable where …` at the same time. Only a parameter that an object of the class owns appears in these conditions. The origins of its own loans follow the type parameters ([part 3 §2](03-loans-and-releases.md#2-the-forms-of-a-loan)). An argument brings its own origins along.

**Members.** A method stands in the struct if its text is the same for every application. Moving, ending, reading, lending, copying and comparing a value of a parameter type have such a text: `x^`, `end`, `ReadOf`, `lendany`, `copyany` and `sameany`. The parameter is exposed where the text needs the native type: a conversion, arithmetic, an order, a text built from the value, a type test, a branch or a coalescing that joins such values, a capture, and a value kept over a wait. A call exposes what its callee exposes, except where a function chooses by the type. What none of the forms of this section can express is a closed function beside the struct whose first input names the application. Every such function is counted with its reason. Free functions follow the same rules with their own parameters.

A parameter of a method that stands for one of the class is that parameter. `get<U extends NonNull>(this: Map<K, U>, key: K)` is a method of `struct Map[K, V]` without a parameter of its own, and U is written `Self.V`.

**Functions and records.** They keep the parameters of their declaration like a class, also with a single application. A parameter of a function stays closed where its text needs the native type. A record struct stores a lent field as `ReadOf`, so one struct serves texts, numbers and objects:

    struct Entry[K: Movable, V: Movable, origin_r: ImmOrigin](Movable, Copyable):
        var key: ReadOf[Self.K, Self.origin_r]
        var value: ReadOf[Self.V, Self.origin_r]

A record has the bounds of a class. A parameter that the record only lends has the bound `Movable` and sets no condition on `Copyable`. A function beside a struct asks at least what the struct asks. Inside a method with a condition the condition refines the parameter, so a local of a field type is written from the value: `Optional[type_of(row).V]`.

**Conditions of a method.** A body without a planned end among its own applications can hold an owned value that Mojo ends by itself. If another application of the struct has a planned end for the same parameter, the method names what its own applications have in common:

    def remove(mut self, link: UInt32) -> Self.V where conforms_to(Self.V, Deinitable):

A free function has the bound `Movable & Deinitable` in the same case. The need is carried from callee to caller. Every application that uses the method allows it, so the condition refuses no program.

The text comes from the application with the most planned ends, because its body holds every end that one of the others needs. If that application has a number as another argument, a variable of this parameter type still moves with `^`: a copy of a number and a move have the same effect, and only the move is right for every type.

**Ends.** The runtime owns one trait and one function.

    trait Planned(Movable):
        def release[E: Raised = Never](deinit self) raises E: ...

    def end[E: Raised = Never, T: Movable](var value: T) raises E

`end` uses the native destructor whenever the type is `Deinitable`. Otherwise it calls `release` of the `Planned` type. `E` is part of every `release`, also where no end inside can fail, so one trait covers all types. A list whose elements are `Deinitable` frees its block by itself and needs no loop. Our structs implement the trait themselves. `List`, `Optional`, `Array` and `Interior` get it by an extension in the runtime. A cell with a native end keeps it. For a planned end, consume the cell once with `opencell` and pass its only occupant to `end[E]`. This applies also when the cell itself is a type argument. The `release` of a type that can own itself starts the work list of [part 3 §9](03-loans-and-releases.md#9-deep-structures) and runs it to the end. A step that is already in such a list adds its parts to it and does not call `release`.

**Failures of an end.** `E` is `Never` where the closed call cannot fail and `Failure` where it can. A method that ends a value of a parameter type takes `E` and hands it on:

    def replace[E: Raised = Never](mut self, key: ReadOf[K, _], var value: V) raises E:
        swap(self.values[at], value)
        end[E](value^)

`counts.replace(key, 2)` is a total call and `files.replace[Failure](key, file^)` can fail. The caller reads which one from its selected effect. A body that fails for another reason too raises `Failure` and has no `E`. `raised[E](error)` converts a concrete error inside such a method. The case `E = Never` removes that branch at compile time.

**Reading a parameter.** A read loan of a parameter type is `ReadOf[T, o]`: `StringSpan[o]` for a String, the value for a trivial register type, otherwise `Pointer[T, o]`. `lendany(place)` forms it, `copyany[T](loan)` makes the copy that a program asks for, and `sameany[T](a, b)` compares two texts, numbers or truth values. The result of `get` is `Optional[ReadOf[Self.V, origin_of(self)]]`. Its closed callers read it as `StringSpan`, a number or a pointer. A mutable loan is `Pointer[T, m]` for every T. The form follows the declared type of the input, so closed callers of `get(key: borrow<K>)` use it as well. The function names the origin of such an input as a parameter of its own with a default: `def get[o: ImmOrigin = ImmStaticOrigin](self, key: ReadOf[Self.K, o])`. Mojo infers it from a String or an object, and a number has none, so there the default counts. A caller never writes it. An optional or a union as argument is lent whole.

**Work chosen by a type.** When the calls at one site of the written body go to different method bodies, write one function that chooses at compile time, and call it:

    def hash[K: Movable, origin_key: ImmOrigin = ImmStaticOrigin](key: ReadOf[K, origin_key]) raises Failure -> UInt32:
        comptime if K == String:
            return hash_string(rebind[StringSpan[origin_key]](key))
        else:
            return hash_uint32(rebind[UInt32](key))

It has the name of the declaration and one branch for each application. Its applications are those of one declaration, whatever functions their bodies call, and all of them stay closed. The last branch needs no test, because `rebind` refuses a different type when the program is built. It serves functions with one parameter whose inputs are reads of that parameter and whose result does not name it. So the method with the call stays one body, and a closed caller calls the body of its type directly. An interface requirement with one native signature uses a trait, as before.

**Static operations.** Choose once per interface member over all reachable answers. When all answer through native methods with one trait signature, use the trait. When an answer needs a module function, pass that member as a compile-time operation on every open path that needs it. The operation has the native spelling of the member. Add a number only to resolve a collision. Use the existing function or method itself, with its actual type and origin parameters. Do not add a forwarding method or a runtime argument.

A closed caller binds the answer and each open caller passes it on. Collect requirements through recursive groups to a fixed point. Only routines that use or forward that requirement take the operation. A class does not acquire a parameter for a method's requirement. Match the declared receiver and arguments, including which ones can change, their passing modes, the execution domain, the error type and the selected cleanup. Bind the exact error type at each call. If a difference cannot be carried statically, charge the first distinguishing site under rule 62 and record the reason. For example, the two open callers of a merge can each pass the same operation on to the next one.

    comptime Merge[K: Movable, V: Movable, R: Movable, E: AnyType] = def(
        mut R, Id[K], var Optional[Pointer[Id[V], _]], var Optional[Pointer[Id[V], _]]
    ) raises E thin -> Optional[Id[V]]

    def meet[K: Movable, V: Movable, R: Movable, E: AnyType, merge: Merge[K, V, R, E]](
        key: Id[K], var left: Optional[Pointer[Id[V], _]], var right: Optional[Pointer[Id[V], _]], mut rule: R
    ) raises E -> Optional[Id[V]]:
        return merge(rule, key, left^, right^)

The distinct origin parameters of two mutable loans in Mojo express their separation. Shared proves it at the source, including through aliases, before a target receives the program.

**Failures in a group.** The text comes from an application that fails, if there is one, because its body has every exit. An application that cannot fail then calls a method that raises. Where its caller has no exit for the failure, it keeps a body of its own, counted under exits.

**Second bodies of one method.** They follow the five reasons of rule 62. A body that needs a fixed class argument is a function beside the struct whose first input names that application. Constructors are always `__init__`. A closed self type uses the origins of the struct: `out self: Row[String, StringSpan[Self.origin_r], Self.origin_r]`. One that only moves its inputs serves all applications. One with a body for a single application names it in the type of `self`, and a number in its first input separates constructors with equal inputs: `def __init__(out self: Table[String, UInt32], which: Which[1], …)`. Two limits of Mojo have a key of their own:

1. An end that needs the executor. `release` has no input for it. Example: a `clear` of `Map<string, Job>` whose `Job` waits while it closes.
2. An input whose loan form `ReadOf` cannot express. Example: a caller that holds only the read view of a union with an arm that has no copy.

**Names.** Each parameter keeps its name from the declaration with the type style applied. Local conflicts are resolved once. Inside the struct a parameter belongs to `Self`, in a function to the function.

**Evidence.** Mojo 1.3.0 accepts all of these forms. `test/runtime/generic` holds the programs: `Pair(Link(6), Optional(Link(7)))` ends both parts in order and raises the first failure, `Pair(UInt32(1), Optional(File(3)))` is called without `try`, and the search of a `UInt32` key in the generic struct compiles to the same compare loop as handwritten code, without a call.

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
          coalesce.ts            The left side of `??` where it is present
          declared.ts            Reads, copies and comparisons of a value whose type is a parameter
          construction.ts        The installation of fields, elements and runs of elements
          expression.ts          Typed expression recursion and the consumption of each operand at its use
          growth.ts              An existing list or text that takes the parts of its own replacement
          joins.ts               The variable of a choice, its common mode and the value of each arm
          origins.ts             The origin of a loan with several possible owners
          places.ts              Prepared Mojo lvalues and observations
          projection.ts          Field and element selection along a native or packed storage path
          suppliers.ts           The origins of a constructor call with several owners
          use.ts                 The observation, save and transfer of a written value
          values.ts              The value of an expression whose operands are written
        frame/                the state of the writer for one body
          comments.ts          Source remarks at the first and last native rows of a selected construct
          arguments.ts           Executor and frame protocol inputs and arguments
          bindings.ts            Native homes for the selected declarations, implicit inputs and storage obligations
          ends.ts                Whether native control can reach the end of a written block
          events.ts              Direct phase and context reads in the current activation
          expression.ts         short names for making rows of the tree
          frame.ts               The native routine, current block and named joins under construction
          returning.ts           Check result owners for direct returns and their alternatives
          held.ts                The forms in which a place holds a value, a loan or a change
          kernel.ts              Output names for selected device instances and launch adapters
          link.ts                Module bindings, native dependency requests and source locations
          origins.ts             Names of declared origins and field positions from layout/changes.ts
          signals.ts             The outcomes of an event that the written code handles
          source.ts              The body read for both host and device code
        operations/           operations of the checked body
          invoke.ts              The call itself: function, machine operation, native function, device operation
          list.ts                Native collection primitives with already evaluated inputs
          machine.ts             Closed machine operation to native runtime and primitive selection
          word.ts                Atomic instruction and runtime selection
        releases/             the release plan and its edges
          ending.ts              Native release declarations for selected types
          input.ts               bind and pass the selected release function and its error type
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
          carried.ts            Inputs that bring along the origins of the object or the result
          carrier.ts            Block, UnsafeCell and Word layout
          device.ts              ABI conversion of the prepared launch values
          dispatch.ts            Function and interface adapters over selected native alternatives
          environment.ts         Typed closure fields, invocation object and release convention
          fields.ts               typed fields of an owned alternative
          fixed.ts               Selected device closure layout
          frames.ts              The step and close entry points of the selected frame family
          parameters.ts          The parameter that a declared type names in the written body
          receiver.ts             typed receivers and construction of callable and interface values
          sequence.ts            A typed sequence adapter and offer storage
          struct.ts              Type declarations, consuming methods and requested structural initializers
          traversal.ts           The native producer interface and request entry
          chooser.ts             The function that chooses between the bodies of a routine by the type
          contracts.ts           Static trait signatures and conforming structs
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
        contracts.ts           Static requirement projections for native methods
        changes.ts             one origin for each loan for change inside a type
        bounds.ts              what a generic class or function asks of its parameters
        definitions.ts         native parameters of generic definitions and the two limits of Mojo
        exposure.ts            the parameters whose native form a body depends on
        generic.ts             the native parameters of a generic class and the storage that they own
        layout.ts              Mojo storage and ABI choices using selection.facts.index, contents and outside
        loan.ts                Native pointer, view and independent scalar representation
        pending.ts              storage groups for recursive release traversal
        raising.ts             Linked native raising conventions
        release.ts             Mojo end representation and provider ownership
        shape.ts              the type of Mojo for a closed type
        step-input.ts          typed release inputs of generic routines and their callers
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
        flow/                 uses of a value in the selected bodies
          order.ts            the order of uses, jumps across loops, loops with a continue
          splits.ts           the statements before which a record is taken apart
          writes.ts           writable origins across ownership transfers
        spelling.ts            target spelling for generated type and value names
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
        end.mojo              the end, the read loan and the copy of a value of a parameter type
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
        names.test.mjs        grouped imports, authored aliases and native clients in both naming modes
        origins.test.mjs      the origins of results, locals and inputs
        positions.test.mjs    positions across calls, suspension and restoration
        counted.test.mjs      counted loops as ranges for every integer type
        loans.test.mjs        each program in loans/ is emitted, compiled by Mojo and run
        loans/
          moves/              one program for each form of an owner that moves after a loan
            after-optional-loan.ts                       an owner that moves after an optional loan of it
            field-after-a-view-behind-another-field.ts   a field that leaves after an object over a borrowed field
            field-beside-an-object-with-a-loan.ts        a field that leaves while an object reads another one
            owner-after-a-part-in-a-call.ts              an owner that moves after one call read a part of it
            owner-beside-a-kept-object.ts                an owner that moves while a conditional object changes another one
            object-before-an-early-return.ts             such an object in a block that returns
            object-in-an-inner-block.ts                  an owner that moves after the block with the object
            outer-copy-inner-move.ts                     a copied operand before one that takes its owner
            owner-after-an-object-with-its-loan.ts       an owner that moves after the object with its loan
            owner-after-two-branches.ts                  an owner that moves on two ways after that object
            place-after-taking-apart.ts                  a choice between two parts of an object that is taken apart
            place-filled-on-one-branch.ts                a joined loan with an owner that only one branch fills
            view-beside-a-change.ts                      a wider read of a union beside another read of its owner
            view-of-parts-without-a-class.ts             a narrower read whose arms are texts and lists
          objects/            one program for each form of an object that holds loans
            cell-of-shared-owner.ts                      a loan from the cell of a shared owner
            constructor-hands-on-a-changer.ts            a stored object with two loans for change, read by other functions
            constructor-reads-a-changer.ts               a constructor that only reads an object with a loan for change
            copied-view-in-an-object.ts                  a small view with loans, copied into an object
            fields-beside-a-changed-one.ts               loans of two fields while a third one changes
            finally-in-a-generic-class.ts                one definition of each method with a finally block
            generic-owner-of-a-value-with-loans.ts       a generic owner of a value with a loan
            guard-of-a-shared-value.ts                   a guard that keeps the grant of its object
            holder-of-a-changer.ts                       an object that reads another with two loans for change
            interface-of-an-object-with-loans.ts         an interface value over an object with loans
            interface-over-changers.ts                   an interface value over such objects, also as an optional input
            interface-over-two-changes.ts                an interface value over two loans for change
            loan-field-beside-a-change.ts                a loan through one field beside a change of another field
            nested-loans-in-fields.ts                    an object in an object, both with loans
            object-over-fields-of-another.ts             an object made from the loans of another one
            own-methods-in-a-constructor.ts              a constructor that calls its own methods
            several-owners-of-one-object.ts              one object with loans from several owners
            shared-owners-of-the-library.ts              Rc, Weak and Mutex with their guards
            view-beside-another-owner.ts                 an object that keeps a view and a loan of a second owner
            view-of-records-with-loans.ts                an object that keeps the view of a union of objects with loans
          values/             one program for each form of a lent value or result
            absent-record-with-loans.ts                  an optional object with loans that is missing
            choice-in-a-generic-body.ts                  a choice between loans of a type variable
            choice-in-a-union.ts                         a choice between two parts of a union
            copied-record-with-loans.ts                  a copied object with loans as an optional input
            cursor-of-a-generic-list.ts                  a cursor over a generic list
            function-named-like-an-operator.ts           functions with names that Mojo reserves
            joined-text-inputs.ts                        a choice between texts that come as spans
            local-named-self.ts                          a local with the name of the Mojo receiver
            loan-from-a-planned-owner.ts                 a loan from an owner whose end can fail
            loan-from-an-input.ts                        a result that lends from an input
            optional-loan-beside-a-local.ts              an optional input or a local value
            optional-loan-of-a-field.ts                  an optional loan of a field
            other-field.ts                               a read of one field beside a change of another, without a copy
            owned-results-with-loans.ts                  owned results that hold loans of an input
            parts-of-a-lent-union.ts                     a lent union as a smaller union
            table-of-optional-values.ts                  a generic table of optional and mixed values
            union-input-of-a-generic-constructor.ts      a lent union into a generic constructor
            union-input-of-an-interface.ts               a lent union through an interface
            union-into-two-applications.ts               a generic constructor that gets a whole union or one alternative
            word-beside-constants.ts                     a text of a list beside other uses of that list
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
          positions.test.mjs    the position cases of the language contract in one application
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
| `src/emit/expressions` | `declared.ts`, `expression.ts`, `growth.ts`, `joins.ts`, `origins.ts`, `places.ts`, `projection.ts` |
| `src/emit/statements` | `exits.ts`, `statement.ts` |
| `src/emit/suspension` | `resume.ts` |
| `src/emit/frame` | `arguments.ts`, `bindings.ts`, `comments.ts`, `ends.ts`, `events.ts`, `expression.ts`, `frame.ts`, `held.ts`, `kernel.ts`, `link.ts`, `origins.ts`, `returning.ts`, `signals.ts`, `source.ts` |
| `src/emit/operations` | `invoke.ts` |
| `src/emit/releases` | `ending.ts`, `input.ts`, `pending.ts`, `step.ts`, `stepped.ts` |
| `src/emit/slots` | `moved.ts`, `parts.ts`, `split.ts` |
| `src/emit/types` | `activation.ts`, `arrow.ts`, `callbacks.ts`, `carried.ts`, `chooser.ts`, `contracts.ts`, `device.ts`, `dispatch.ts`, `environment.ts`, `fixed.ts`, `frames.ts`, `parameters.ts`, `receiver.ts`, `sequence.ts`, `struct.ts`, `typing.ts`, `variant.ts` |
| `src/emit/values` | `arm.ts`, `array.ts`, `captures.ts`, `choice.ts`, `constant.ts`, `fields.ts`, `guard.ts`, `number.ts`, `packed.ts`, `text.ts`, `union.ts`, `unions.ts`, `view.ts` |
| `src/layout` | `class.ts`, `constant.ts`, `contracts.ts`, `definitions.ts`, `generic.ts`, `layout.ts`, `loan.ts`, `pending.ts`, `raising.ts`, `release.ts`, `shape.ts`, `step-input.ts`, `step.ts`, `union.ts`, `view.ts` |
| `src/printer` | `module.ts` |
| `src/project` | `emission.ts`, `manifest.ts`, `options.ts` |
| `src/runtime` | `catalog.ts`, `files.ts` |
| `src/selection` | `arguments.ts`, `attributes.ts`, `callables.ts`, `closures.ts`, `constructors.ts`, `exports.ts`, `frames.ts`, `kernels.ts`, `links.ts`, `methods.ts`, `modules.ts`, `names.ts`, `native.ts`, `qualification.ts`, `select.ts`, `spelling.ts`, `structs.ts`, `taken.ts` |
| `src/selection/flow` | `order.ts`, `splits.ts`, `writes.ts` |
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

`layout/definitions.ts` owns the settled bounds in `Families`. It builds them once and passes the chosen groups and body positions to `layout/bounds.ts` to settle them before publishing the families.

Layout uses `Subject` and `routineSubject` from shared `program/targets/parameters/subject.ts`. Shared owns the order and identity of the parameters of each body. The Mojo layout module `generic.ts` supplies `Generics` and `class.ts` supplies `genericClass` and `openField` to selection and emission.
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
| item | import, static trait with required methods, struct with parameters, traits, fields and functions, function, `comptime` constant or type alias |

A function value uses its named dispatch struct as described in [part 4](04-functions.md#6-function-values). A computed count such as `unionwords[A, B]()` uses a named binding and a list of type arguments.

**A struct** is `StructItem(binding, form, fields, methods)` with a run of `StructField(name, type)` in `Tree.fields`. The run follows the order of the fields also if other rows come between them in the pool. A field uses the member spelling from part 2 §3 and takes no name of the module. An empty run represents a type without fields. If the body has no other declaration, print the native empty statement ([part 2](02-values.md#3-classes-and-records)). The other parts of a struct are its form (`StructForm`: origin parameters, whether it can be copied, whether its release is planned and the single trait for a frame or a native callback, if any) and a run of `Method` entries. Generated methods include constructors, release, dispatch and callback methods. The struct also names its static conformances. An eligible receiver method stays in its struct under part 4.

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

Use the importing module's selected local spelling from the shared program. Keep the public spelling on the export. Allocate explicit local renames before ordinary imports. A renamed re-export by itself gives an ordinary local spelling. Apply target style once in the role of the imported declaration.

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
- Take each tagged payload stem from `Definitions.unionName`. Shared selects the alias or derives the name from the source. Apply Mojo casing and allocate the result alongside the other types in its scope. Use that allocation for the declaration, imports and references. Keep the read companion suffix and optional wrapper in Mojo. The [typed alternatives](02a-alternatives.md) allocate each arm within its union.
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

A continue in a range takes the native step. In a pre-test loop with
a single local arithmetic advance, write the advance on fallthrough
and immediately before a continue to that loop. Use the destination
of the transfer after the selected cleanup. If a finalizer could
intervene, the step requires statements, the test comes after the
body or execution can resume there, keep a single shared step at the
next entry. Do not move a step before a pending finalizer.

A traversal by element index or scalar offset tests its current limit
in the while header when the request emits no work before the test and
exhaustion only leaves the loop. Test the limit anew on every request.
Keep an explicit exit in the body when exhaustion has cleanup or when
resumption must skip the request.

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

## Name choices within a scope

    var currentRow: Row = readRow()
    var row = readRow()
    var read_row_result = readRow()
    var entry: RecordCostItem = makeEntry()

Use the target spelling of each authored identifier, retaining the source spelling when styling is off. Assign authored names before unnamed saves in the same lexical scope. Reserve only bindings that receive a name in the output. An unused declaration still evaluates its initializer, but a discard cannot consume a spelling. This applies independently to each field of a destructuring declaration. For each save try the shared proposals in order. Use the authored spelling when present and join generated words with underscores. A later proposal wins over a numeric suffix. Suspended frame fields follow the same rule after the frame protocol names have been reserved. Join generated type components in upper camel case. Use the same type style for a closed stem and its descriptive arguments. An anonymous record gets its field words from the shared stem.

### Keyword spelling and proof

    from `if` import `if` as Item
    var `while`: Int32 = Item(7).`if`

The [identifier and keyword reference](https://mojolang.static.modular.com/docs/reference/keywords/) distinguishes words of the language and input conventions. Record their spelling rules for the pinned compiler in the writer. Use the original word in backticks wherever that form preserves identity. If a position rejects it, reserve a prefixed name in the declaration's scope and carry that choice to each reference. The source compiler never invokes Mojo to choose a name. The pinned compiler parses `type_of`, `origin_of` and `conforms_to` as built-in operations. Quote these words in definitions, imports and references, including when produced by styling.

One generated program exercises every reserved spelling across files, imports, types, fields, calls and local references. Construct it as output trees so that an input-language keyword can also serve as a target identifier. Compile and execute it with the pinned compiler in the writer's tests.

## Departures from the generated code rules

The [shared rules for generated code](../../../shared/design/hld/output.md) govern this writer. The numbers below refer to that document.

| Rule | Native constraint | Count and scope |
|---|---|---|
| 41, 45 | A borrowed union view cannot outlive the owner evaluated on the chosen edge. Keep the conditional owner in one initialized home until the view ends, as described in [part 3](03-loans-and-releases.md). | One extra owner home in the coalescing regression. This count is specific to that program. |
| 20, 29 | Mojo reserves the program entry named `main` and does not accept the selected typed failure there. The entry adapter calls the source routine under its selected name. | One adapter per executable, none for a library. |

`emit/frame/origins.ts` names the positions declared by a type. `emit/expressions/origins.ts` selects the origin of a value at its use.
