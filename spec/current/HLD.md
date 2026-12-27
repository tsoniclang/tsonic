# High-level design of the compiler

This is the design that the compiler is built to. Code that differs from it is a defect, or the design is changed first, in a commit of its own that gives the reason. The [low-level design](lld/README.md) describes each part in detail. It is written before the part is coded.

The language is described in the other chapters of this folder. The design does not change it.

The [index of the low-level design](lld/README.md) records what is built. The JavaScript, Mojo, C# and Rust backends use the same checked program, including the on-demand answers of [part 24](lld/24-native-targets.md). Each target describes the libraries it can read. [Part 14, section 11](lld/14-descriptions.md#11-what-is-built-and-what-a-target-needs) gives the limits on thread requirements and callbacks. Coverage of the separate platform packages is in [part 16](lld/16-our-libraries.md).

## First condition: native first

Every target uses what is native to its platform: the types, the memory, the scheduling of tasks, the threads, the errors and the calls. Nothing stands above performance and correctness, and correct is what is right on the platform of the target. The behaviour of JavaScript matters only on the JavaScript target. No target imitates JavaScript, Node or another target, and no cost is accepted for that.

For a new decision of the design this means:

1. **Use the native form first.** Where that form cannot preserve a guarantee, refuse a use that the target can identify at compile time. Give the place, reason and remedy. Where the difference depends on what happens at run time and cannot be diagnosed, describe it in the target design and the handbook. Never transform a program just to hide a difference between platforms. For example, JavaScript waits for promises and cannot cancel an async function from the outside. [Part 9](lld/09-concurrency.md#ending-ownership-of-a-task) gives the obligations that remain on every target.
2. **One result for every target needs a reason in the language itself.** For example, a map gives its entries in the order in which they were added, because otherwise the same program would write different files on different platforms. That JavaScript does it so is no reason. The rule stands in this specification with its reason, and a new one is a change of the language.
3. **A target has a form of its own** when the platform has no usable native form. The target design gives the reason and what would remove it. The common compiler still checks ownership, effects and the safety of each suspension independently of the chosen form.

**Patterns.** A pattern `/…/` has the ECMAScript meaning fixed by the language. Each target uses a native engine where it can meet the contract. ([Regular expressions](lld/19-regular-expressions.md))

**Platform libraries.** Our libraries `js:` and `node:` provide the JavaScript and Node contracts on every target, including the deliberate differences documented by the reference libraries. They are ordinary libraries, and a program that does not import them pays nothing. ([Our libraries](lld/16-our-libraries.md))

**Numbers.** Keep the native result of each operator and library function within the language rules for its type. The compatibility libraries share rounding decisions. They do not impose the other numerical behaviour of JavaScript. The language itself fixes [the text of a number](lld/18-text-and-maps.md) so a constant has the same text on every host.

**Tasks.** Each target implements [background calls](lld/09-concurrency.md#background-tasks), including on workers. On Mojo, C# and Rust, a timer or listener alone does not prolong a [finished program](lld/15-iteration-and-async.md#a-main-that-waits). Node continues while referenced handles are active. The target designs set out the native forms, refusals and unavoidable differences. The .NET design uses runtime async on .NET 11. Rust uses `async fn` and a loop on each thread to run its futures. The common compiler requires no specific runtime.

**Shared tests.** Each common case has one expected result for every target. Cases depending on a platform belong to that target. Never use a target branch, exception list or skip to reconcile different outcomes.

## Second condition: the tools of the platform build

`tsonic build` writes the target files without generating a platform project or manifest, prints the next command as text and stops. The user initializes the platform project, installs and restores dependencies, and invokes the platform tools to compile, bundle, publish and run. Tsonic starts none of those steps and forwards no options. Platform settings belong to the platform manifest. Reading imported types may require `mojo doc`, locked offline `cargo metadata` or `rustdoc`. C# reads existing assembly metadata.

All Tsonic packages come through npm. Platform package managers supply platform libraries. A program can import an installed package directly. The backend reads its types and describes the declarations that have a form in Tsonic. Using a declaration that has no such form gives `LINK10` at the use, with the reason. A small [native file](lld/13-modules.md#4-the-file-of-a-module) can wrap such an operation.

This is no promise about any particular package or what its code does while loading or running ([part 14, section 12](lld/14-descriptions.md#12-loading-errors-and-measurements)). On JavaScript the reader handles installed npm packages. Names beginning with `node:` always refer to a Tsonic library, normally `@tsonic/node-js`.

## 1. Stages

    source text
      -> syntax tree        what is written
      -> names              what each name refers to
      -> signatures         types of declarations
      -> typed bodies       what each expression means (per body, kept only while a stage can ask for it again)
      -> core bodies        what happens, in order, with every ownership event
      -> verified bodies    rules proved, every release decided
      -> program            closed instances and constants, read by backends

Before the first stage, the sources are collected:

    tsonic.json, main module
      -> wanted             which modules are missing, and which of their names are used
      -> sources            supplied by the command line: files and installed Tsonic packages.
                            What they import is wanted in turn.
      -> descriptions       supplied by the target in one answer, for all names that are left
      -> parsed modules     one closed set. The stages below use these trees; nothing is parsed twice.

The modules that a package makes ambient are wanted like imports.

The compiler says what it needs, and the caller supplies it. The compiler reads no file, starts no program and calls nobody back. When the check begins, the set of modules is complete. ([Modules](lld/13-modules.md)) A text of `code` adds no module: it becomes a function in the module where the `code` stands.

Each stage has one input type and one output type. What a stage has said about a declaration or a body does not change after it. Later stages do not look back at the syntax, except for the position of a diagnostic.

Two things make the driver go through the stages again. Each has one way, and both use the same stages:

- A text of `code` exists only after the evaluation. Its function is appended to the syntax, the names and the headers, behind everything that is there, and then goes through the stages. This happens in rounds. ([Rounds](lld/23-code.md#7-rounds))
- A body that was checked before a value was known is checked again when the values are there. Only the last check of a body reaches the program. ([Evaluation](lld/07-evaluation.md#bodies-that-were-checked-before-a-value-was-known))

## 2. Folders of tsonic/src

This is the structure that the code has. The low-level design of each part lists the files of its folders. A folder or a file is added, moved or renamed in the design first and then in the code. A file that is planned is marked as not written yet. A test compares the lists with the disk.

Each layer owns a stage or a shared representation. Its [modules](lld/README.md#compiler-modules) own the decisions within it. Imports between layers go only to earlier layers. Imports between modules follow the map. Neither modules nor files can form a cycle. `test/architecture` checks both orders.

| Folder | Owns | Files, by |
| --- | --- | --- |
| platform | declarations of what the host supplies, and the source that belongs to them | - |
| base | Id, Arena, Table, List use, text, exact numbers | data structure |
| patterns | reading a regular expression: characters, flags, properties of Unicode | - |
| source | files, spans, line positions, the ids of functions without a body and what is stated about them | - |
| diagnostics | Diagnostic union, collection, order, limits | area of the language |
| syntax | tokens, scanner, trees, parser | grammar area |
| names | modules, scopes, symbols, resolution | - |
| types | type union, interning, substitution, relations, patterns, scalar rules, constant values | operation |
| signatures | headers of functions, classes, interfaces, origins, conformance | kind of declaration |
| flow | places and their overlap, sparse facts with branch, join, loop and exits | - |
| typing | typed tree, expected types, inference, selection, narrowing | language feature |
| core | core program: places, operations, regions, one walker | - |
| lowering | typed body -> core body | language feature |
| verify | flow driver, rules, release decisions, effect summaries | rule |
| instances | core template -> closed core body | - |
| evaluate | interpreter for verified closed core bodies | operation group |
| program | the driver, the closed program, queries for tools | - |
| project | input inventory, limits, collecting, the answers of a target | - |
| public | rows of the result for a caller in JavaScript | kind of result |

Beside `src`, in the same repository:

| Folder | Owns | Must not |
| --- | --- | --- |
| command | the command line of every backend, written in Tsonic: `tsonic.json`, files of a target, installed packages, the loop of collecting | use anything but our libraries `node:` and `js:`; be imported by `src` |
| launcher | the npm package `tsonic`, which starts `tsonic-js build` for `tsonic js build` ([files](lld/13-modules.md#9-files)) | contain a compiler, read settings, have dependencies |
| bootstrap, scripts | building the frontend with the released compiler, and exporting it for the build of a backend ([files](lld/10-self-build.md#1-files)) | be imported by `src` or `command` |
| test | one folder for each folder of `src`; `architecture` for the rules of section 10; `model` for data of several stages; `fixtures` and `owners` for what the tests share; `cases` and `projects` for whole programs ([files](lld/12-cases.md#1-files)) | know a backend, except where a command gets one as an input |

`flow` is the one implementation of facts over control: `Facts<K, V>` with fork, join, loop round, collected exits and undo. Narrowing in typing, every rule in verify and the answers of tests in instances use it with their own `V`. Nobody writes a second join.

`typing` and `evaluate` need each other's results (array sizes, `comptime`), not each other's code. `program` stands between them: it takes the requests from a checked body, has them evaluated, and gives closed values to the headers and to `lowering`.

## 3. Data

**Identity.** One phantom type for every id, one store for every tree:

    export class Id<K> implements ImplicitlyCopyable { readonly position: uint32; ... }
    export class Arena<T> {
        add(this: mut<Arena<T>>, row: owned<T>): Id<T>;
        at(id: Id<T>): borrow<T, this>;
    }
    export class Table<K, V> { ... }   // dense facts keyed by Id<K>

`Id<Expression>` cannot be used for a statement. Two million union nodes are added and scanned in 0.25 s on Node.

**Closed unions.** Every kind is a class with exactly its own data; every choice is a union: Token, Expression, Statement, Declaration, TypeSyntax, Symbol, Type, Constant, Meaning, Operation, Diagnostic, and the nodes of each target tree. Consequences:
- no numbered kinds, no kind names as strings, no nullable field that is only valid for some kinds
- a decision over a union tests all cases but the last and passes the last one to a function that takes exactly that class. A forgotten case is then a compile error.
- a fact that exists only after a stage lives in that stage's output, not as null in an earlier one

Sets without data (punctuation, operators, numeric domains) are not unions of empty classes. They are one implicitly copyable class with named constants, compared with `same`, the only place that looks at the stored label. The architecture test checks that no two constants of a class have the same label. Everything whose cases carry different data is a union. Trees are stored in arenas and refer to each other by Id, so nothing is copied and no comparison allocates.

**One representation.** A fact is stored once. If a tree has typed productions, there is no list of kinds beside it and no function that turns a production back into a kind. The parser completes a production with its data at the place in the grammar where it is known. Leaves that belong together form a small closed group of their own, for example modifiers or primitive types.

**Fields.** Data is read through a readonly field. A method computes or checks something. No accessor throws because the caller has the wrong case: who has a `ForLoop` has its body.

**Diagnostics.** The type of a code says which data a finding needs: nothing, a name, an expected and an actual value, or a fault. There is one constructor per shape and no class per area of the language.

**Questions about a type** have one place each in `signatures`, because the answer needs the declared fields, the bounds and the contracts of a library, which `types` does not know: does it hold a loan (`storage`), can it be copied (`capabilities`), can it go to another thread (`threads`). What methods do about threads is asked when the bodies are there ([part 9](lld/09-concurrency.md)). A backend decides only how a copy that the language allows is made. A copy hook does not make a type copyable by itself.

**Phases as types.** Lowering makes a `Body`. Verify makes a `Verified`, which owns a `Body` and the facts about it. Only a `Verified` can be evaluated, instantiated or published. Only verify can create one.

**A library of a platform** is a module like every other one after collecting: text, one contract for each external operation, and a link for the backend. No stage asks where a module came from. A question that a stage has about a declaration has a place in the description, and a missing answer is either a careful value that only forbids more, or the declaration is left out with a reason. ([Descriptions](lld/14-descriptions.md))

**Names of the language** are in no module. A name is looked up in the file, then in the language, then in the ambient modules of the package. Syntax leads to a role of the language directly and not through a name.

## 4. Typing

Input: a syntax body, signatures. Output: `TypedBody`, its own tree. A `TypedExpression` records its syntax node, type and selected `Meaning`. Examples include `Projection`, `DirectCall`, `ValueCall`, `Conversion`, `Calculation` and `OpenCalculation`. Parentheses, inferred types and candidate lists are gone.

- One file per feature: literals, operators, calls, members, indexing, closures, conditionals, assignment, loops, failure, suspension, construction, static.
- **Expected type** is an input (`Expectation`: none, a type, a type with binders), not state.
- **Candidates.** An `Attempt` is an overlay: its own substitution, findings, typed nodes and fact changes, on top of the unchanged outer state. It copies nothing. The winner is appended once, the others are dropped. The work they used stays charged. Findings that explain a failed selection are part of the result of the attempt.
- **Inference order.** Equations come from written type arguments, then from arguments that are not arrows and from the written parts of arrows, then the default types of numbers. Before and after the defaults, an arrow whose inputs are known and whose result is still needed gives it from its body, in rounds that do not depend on the order in the source. If no candidate fits, a second choice also reads what a class says that it implements ([Generics](OVERLOADS.md#types-from-claims)). ([Inferred results](lld/20-records-and-patterns.md#the-order-of-a-call-with-arrows))
- **Narrowing** is an analysis inside typing: which union arms are possible for a stable place, and whether a point can be reached. A test narrows, a possible write or exclusive use of an overlapping place widens. It knows nothing about ownership.
- **Loops.** Each fact that enters a loop is provisional. The body is checked again with weaker facts until they are stable. If the candidates of a selection in the loop have different effects, the loop is also checked under two bounds: once with only the effects that all open selections have in common, and once with all effects that they can have. A selection that is the same under both is settled. Selections that stay open depend on themselves and are LOOP02, each related to the call that caused it. A stable answer that a left-to-right pass happens to find does not count, because another order would give another program. ([Generics](lld/05-generics.md), section 4)
- **Static inputs.** An array extent or a static value argument requests evaluation. A named immutable initializer supplies one answer for all reads. The check of the place still sees a move or a join that ended the value (LOCAL01). Typing keeps optional scalar facts for indices and shifts. Only a required evaluation can run a function to obtain a static input. A [class constant](lld/13-modules.md#constants-of-a-class) that depends on static class parameters supplies one value per closed class application. The compiler resolves it before comparing closed signatures or laying out fields.
- **Type errors** put `Faulty` in the typed tree. A body with a `Faulty` node is not lowered. Other bodies continue.
- **Constants on demand.** `comptime(...)` inside a body is a `Fragment`: the typed expression with the known values and earlier arrows it uses, as a body of its own. It never needs the function around it. `program` lowers, verifies and evaluates it in a private group, and `lowering` finds the closed answer in the table of requests. Module constants are fragments too. ([Evaluation](lld/07-evaluation.md))
- **Order instead of pausing.** The driver sorts bodies and module constants by the references that `names` already knows, callees and constants first, recursive groups together. Most requests are answered before they are asked. The rest (closed instances) are nested calls. Each request has a state for inference and one for evaluation, so that CONST01 and CONST02 stay distinct. Their nesting is limited by the instance and depth limits. There is no resumable half-checked body.
- **Inferred results**. The header of a function without a written result is formed without it, and the result is open. The driver asks for it like for the type of a constant: the body is checked once by the ordinary `typing`, the union of its returns completes the header, and only then the bodies that need it are checked. If a check meets an open result that the driver did not foresee, it is dropped and starts again after the result is there. A circle needs a written result. `signatures` never checks a body. ([Inferred results](lld/20-records-and-patterns.md#8-inferred-results))
- **Shapes**. A record type is a row with its fields in the order of their names. One function in `signatures` says whether a type has a public field with a name and a type, and where. `has`, bounds by shape, a field that all members of a union have, and the instances ask it. No program looks at names of fields while it runs.
- **Generic requests.** In a template a request with open types stays in the core body as a call with an open target and is answered in each instance. A calculation needed by a type has an opaque identity in the template. Close it once in the application before forming dependent keys, testing bounds or choosing storage. Instances are keyed by declaration, owning type and all ordered arguments, including static values. A target receives only closed values. See [part 5](lld/05-generics.md#computed-static-inputs) and [part 7](lld/07-evaluation.md#values-required-by-types).

## 5. Core program

A body is a tree of regions holding flat operations. Every operand is a place or a constant; every intermediate value is a temporary. So `combine(first, await second())` is: borrow first into t0; call into t1; await t1 into t2; call combine(t0, t2). That t0 is live across the await is then an ordinary fact, not a special case for pending operands.

**Place** = root (parameter, local, temporary, capture, receiver, module constant) + steps (field, element, union arm, target of a borrow, resource payload).

| Operation | Meaning |
| --- | --- |
| Move, Copy, Borrow | take from a place; Copy names the operation used, Borrow is read or mut |
| Write | store into a place; the first store or a replacement, decided by verify |
| Arithmetic, Compare, Convert | with domain and policy |
| Bound | check an index against a length. A constant is an operand, not an operation. |
| Build | object, fixed array, closure environment, interface value, union arm |
| Test | is a union arm active |
| Call | target: function, method, requirement, interface slot, function value, external, built-in, or a compile-time request that depends on open types. The receiver is the first input. |
| Background | give the owned task of a stand-alone call to the running thread until it settles, on every target |
| Suspend | await or yield |
| Scope | region that owns places; its end, and every way out of it, releases what is still owned |
| Choose | two regions, optional result |
| Loop | body and step region |
| Protect | body, handler, finalizer |
| Leave | return, break, continue, throw, with the destination scope. The value was written to a result place before. |
| Unpack | takes a whole record, object, array or list and gives each part to a slot of its own. It cannot fail, there is no state in between and no hook runs. An ordinary move of a field still leaves a hole that has to be filled. |
| Split | makes two loans of the two halves of an array, a list or a slice. It fails if there are not so many elements. |
| Complete | the fields of an object under construction become one object |

**Releases.** Lowering says who owns what and until when, nothing more. Verify computes for every edge out of a scope (end, return, break, continue, the failure or close of a certain operation) an ordered list of releases: place, hook, and always or if present. Owners are released in reverse order of acquisition. Fields under construction are separate owners until `Complete`, so a failure after `this.tx = new Tx()` sees `tx`, not the object. If two paths install fields in a different order and reach the same exit, the plan names the marker that tells them apart. Backends print the plan and compute nothing.

The plan lists every owner that ends, also one without a cleanup method, and marks those as plain storage. A garbage-collected target skips them. "If present" always names what decides: the arms of a nullable place, or a flag and the operations that change it. An order marker exists only at a join of incompatible orders.

**A field of several members**. A place can go through a union to a field that all members have, although its position differs between them: one step with a position for each member. In a template the step has only the name and the type of the field, and an instance fills in the positions. So a template with a bound by shape is checked once, and a target decides whether it needs a branch. ([Shapes](lld/20-records-and-patterns.md#a-field-that-several-members-have))

**Union arms.** Moving the active arm out of a union takes the payload and leaves the place that held the union empty. Putting a value into a union is a separate `Build`. The two are never one step.

**Pending exits.** A returned or thrown value lives in a place owned by the scope outside the finalizer. While the finalizer runs, it is an ordinary owner or borrow. A new Leave in the finalizer releases it first, by the same rule as any other owner. Close is its own kind of exit and does not enter a handler. The finalizer exists once; the verified Protect lists the exits that can continue after it.

**Arguments.** An argument is a temporary until Call takes it. A failure before that releases it in the caller; after that the callee owns it. A reading input whose type is copied implicitly is a copy in such a temporary, which is lent for the call. An input that an origin of the result names is lent from its own place ([Ownership](OWNERSHIP.md#inputs-that-are-copied)).

Which operations can fail is a property of the operation, defined once in core. Every operation has an `Origin`: the syntax node it came from and its role, for diagnostics.

Structured regions, not a graph of blocks. So rules join only at Choose, Loop, Protect and Leave, and a target without a jump can write every body. One walker (`core/bodies/walk`) defines execution order. Nothing else does.

**Values of many elements.** `T[N]` is a value with its elements in place. `T[]` is one owner of one block. `Slice<T>` is no value but a place of many elements, lent from one of the two. `Map` and `Set` own their entries. ([Arrays](lld/17-arrays.md), [text and maps](lld/18-text-and-maps.md))

A loan says two things that can differ: what it may **reach**, and what it **excludes** while it lives.

| Loan of | Reaches | Excludes in the source |
| --- | --- | --- |
| a field, an element with a known index | this place | this place |
| an element with an index that is not known | this element | all elements |
| a part of an array or a list | the elements of the part, never the part as a whole | all elements, and every change of the count |
| one half of a checked split | the elements of the half | the same, except for the other half of the same split |
| the value of an entry in a map | this value | the whole map |
| the source of a loop, for reading | - | every change of the source, on every way until the loop is left, also if the item is not used |

So with `let v: mut<int32> = m["a"]`, the statement `m["b"] = 2` is refused while `v` is in use, and `v = 3` is allowed. A loan that is made from another loan keeps what that one excludes, as long as it lives itself. If `p` is lent from the field `v.count`, and `v` from the entry `m["a"]`, the whole map stays excluded while `p` is in use. The exception for the two halves of a split is kept in the same way.

New steps of a place say this in core: a part, a half with its split, an entry. Each states what it reaches and what it excludes, and each operation states which places it can move or invalidate. Verify compares these facts and never the name of a type. Only a split that succeeded gives the proof for two halves. `Pin` allows changes inside its place, so it is not enough for the source of a loop.

**Ways to go through values.** There is one `Loop` and one walker. What differs is how the loop goes on, and that is written in core. A backend never derives it from a type. ([Iteration](lld/15-iteration-and-async.md))

| Source | Goes on by | Item |
| --- | --- | --- |
| array, list, slice, `Indexed` | a number. The count is read once. Only for the first three are the places proved; `at` of a class stays a call that can fail. | a loan of the element |
| `string`, `Map`, `Set` | a cursor: a number that has a meaning only on this platform, with a built-in call that moves it on. A cursor in a text moves by whole characters. One in a map skips the gaps of removed entries, so a loop costs as much as there are entries and gaps. | a character as a `uint32`, or loans of the key and the value in the source itself |
| `Sequence`, `AsyncSequence` | the step of a sequence, a new operation with three results: an item, the end, an error. After an item the sequence is open: `continue` ends the item and asks for the next one, and leaving the loop early ends the item and closes the sequence once. After the end or an error there is nothing to close. For an `AsyncSequence` the step is a suspension, and verify sees it as one. | an owned value. It can be `null`, and that is not the end. |

The loan of an item ends before the loop goes on. The cursor belongs to the loop. A loop over what the function owns can wait inside: the loans of its source and its item are places in the frame, and are made again after a suspension ([part 9](lld/09-concurrency.md#loops-that-wait)).

Core has no sugar: `for`, `while`, `??`, `&&`, compound assignment, `using`, constructors and field initialization are finished in lowering. A new language feature normally adds syntax, one typing file and one lowering file.

## 6. Verification

    interface Rule<K, V> {            // a rule implements Merge<K, V> of flow as well
        take(facts: mut<Facts<K, V>>, operation: OperationId): void;   // state on the error edge
        give(facts: mut<Facts<K, V>>, operation: OperationId): void;   // state after a normal end
        leave(facts: Facts<K, V>, scope: ScopeId, edge: Edge): void;
    }

The state is `Facts<K, V>` of `flow`: values by key with an undo log. A fork is a mark in the log, a join is a `Paths`. So the state of a long body is not copied at a branch, and typing and verify join in the same way. `V` is an id of a row that the rule owns.

The sketch shows three of the functions. The interface in `verify/effects/rule` also has those for an edge that waits for a finalizer, for a result that is given up or lost, and for what a round of a loop has recorded. [Part 8](lld/08-failure.md) says when they are called.

One driver, `Forward`, runs a rule over regions, loops to a fixed point, error edges and pending exits through finalizers. What lives across a suspension is found at its use, so no walk goes against control. The drivers know control; the rules do not.

| Owner | Decides | Codes |
| --- | --- | --- |
| `verify/checks/ownership`, a rule | ready, empty, holes, constructor fields | LOCAL01, MOVE02, FIELD01, FIELD03, FIELD05 |
| `verify/checks/loans`, a rule, with `verify/releases/retention` and `verify/obligations/blame` | overlapping access while a borrow is live; what a result or a stored view may refer to | LOAN02, ACCESS03, ORIGIN02, LOCK02, SUSPEND03 |
| `verify/releases/suspension`, a rule | what may live across await and yield, and what a sequence or a task may do while it is closed | SUSPEND03, CLOSE01 |
| `verify/releases/release` | the final decision for each Release, and values that must be finished at a way out | FINISH02, MOVE02 |
| `verify/obligations/unfinished`, `verify/releases/handover` | values that are put where nobody can finish them; hooks that hand their receiver on | FINISH02, FINISH03, ARROW02, DROP03 |
| `verify/obligations/threads` | what may cross threads | SEND01 |
| `program/templates/groups` | whether a cleanup method lets an error out, after the effects of all functions are known | DROP03 |

`typing` and `signatures` report the codes of these groups that need only one expression or one header, such as LOAN01, ACCESS01, CAP01 or ORIGIN01.

The low-level design of each part assigns the codes. Facts that need called functions (can fail, replaces its receiver, keeps an input, thread bound) are `effects`: one summary per function, fixed point per recursive group.

**Suspension.** For every `Suspend` the verified body states which places live across it and whether each is an owner.

**Closures.** For every closure the verified body states, for each captured place, whether it is lent for reading, lent for change or owned.

**Generics.** A template is verified once with symbolic types. `instances` substitutes types and selected targets in the verified core body and normalizes it, including unions whose arms become equal. Every closed instance runs all the verifier rules with its own storage, hooks, origins, effects and release duties. This keeps one verification path even when the arms stay distinct. A definition without binders is already closed and is verified once.

Calls are never selected again. An instance cannot excuse an error of its template.

## 7. Evaluation

An interpreter over verified closed core bodies, with its own frame stack, not the stack of the host. Regions, moves and releases are the same operations a backend sees, so there is no second description of control, cleanup or order. Steps, frames and bytes are charged per operation. If an error escapes, the interpreter gives its message and origin to the caller. The finding identifies the request that failed, starting with the selecting call when the request belongs to one application.

## 8. The program that backends read

`Program`: modules, declarations, types, constants, closed bodies in stable order, external requirements. All as the unions above, read only. Program supplies the closed call contract of each interface slot, including slots without a local implementation. The exact types are in the [low-level design of core and Program](lld/00-core-and-program.md). In addition `nesting`: which temporaries can be written at their single use without changing order. Every backend needs it, so it exists once. It answers no if an operation in between can change the place that is read.

`Program` lends [rows and layouts](lld/00-core-and-program.md#7-program)
to the backend. A [`Kind`](lld/01-source-to-signatures.md#6-types) is
a position in the shared type vocabulary. A backend can copy a position
and consult the vocabulary without copying a row.

The shared compiler binds [attributes](lld/target-access/27-attributes.md) once. `Program.attributes` gives each target the subject, declaration identity and constant arguments. The target must implement the request or report why it cannot at the marker. A target uses [`Bound.check(test)`](lld/target-access/28-access.md) for each bound. Only emission takes the build's test mode. Verification and compile-time evaluation keep the same obligations.

[Call conditions](lld/14-descriptions.md) belong to the selected operation, including a checked body or an interface method. They do not turn a checked body into a foreign function. [Vectors](lld/target-access/29-simd.md) and [storage and addresses](lld/target-access/30-memory.md) use ordinary library declarations and target implementations. The [editor declarations](lld/21-command.md#editor-declarations) are a packaging output. Only Tsonic sources and facts enter the checker.

`CheckedUse`, `UseKind` and all string kinds are removed. `Origin` leads from every operation to its syntax node, its role and its instance. A question in the other direction, from a source node to its type or its selected declaration, has no table: no tool asks it yet. The first tool that does defines it.

The checks REF01 to REF04 for references from another program are removed together with `Read<T>`: the only readers are our backends and tools, and ids are typed. Tests for them are removed. A test that used the reader to observe a language rule is a case now.

## 9. Backends

Each backend has its own repository and native executable. The public
[`tsonic` script](lld/21-command.md#12-installation-with-npm) starts the selected
compiler, or the configured compilers in project order. The [compiler build](lld/10-self-build.md#native-commands)
is independent of the language of the generated files. All use the same frontend and [command](lld/21-command.md). The backend reads [`Program`](lld/00-core-and-program.md) and uses the general data structures of `base`. Decisions that are the same on every target belong to the shared compiler.

All four native commands use the [same input and output rules](lld/21-command.md#7-writing-the-output).
The [release](lld/21-command.md#release-archives) contains 26 packages across the two hosts.
A library records its selected export names. Targets that generate types
use the [shared names](lld/24-native-targets.md#15-public-type-names)
for native callers.

The [JavaScript design](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/01-output.md#1-directory-structure) defines the reference structure. Each target lists its own files. The table gives the import order. A folder can import from earlier folders. The structure tests check this order.

| Folder | Owns |
| --- | --- |
| tree | expressions, statements or instructions of the target as data |
| runtime | platform helpers used by the program |
| printer | rendering the tree in the format of the target |
| layout | representation of values, places and captures |
| selection | entries, reachability, names and links to external declarations |
| emit | operations of the checked program to nodes of the target tree |
| project | order of the steps, files, manifest and launcher |

**Execution order.** The project selects entries and finds what they reach. On [JavaScript](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/HLD.md), linking needs the shapes of values, so layout precedes linking. On [Mojo](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/HLD.md), layout needs to know which external calls take the loop. On [C#](https://github.com/tsoniclang/tsonic-csharp/blob/main/docs/design/HLD.md), layout needs assembly identities and calling conventions. Mojo and C# therefore link first. On [Rust](https://github.com/tsoniclang/tsonic-rust/blob/main/docs/design/HLD.md), layout is independent of links. Both stages can refuse the program, so link first to report a binding failure before a layout error. Each target then emits its tree and prints it. The target designs give their implementation status.

**Ownership.** The checked program decides release, copy, move and borrow. Layout decides how the platform represents them.

**Libraries.** Beside `src`, a backend has a folder `libraries`. It finds installed libraries of its platform and describes them for the checker. Neither folder imports the other. The [JavaScript reader](https://github.com/tsoniclang/tsonic-js/blob/main/docs/design/lld/06-libraries.md) reads declarations with the TypeScript compiler without running a library. Our [`node:` and `js:` packages](lld/16-our-libraries.md) are installed like every other library.

The target owns the forms of platform names, the location and description of a platform library, the representation of values and the form of calls. The shared compiler decides whether a program is correct, what a relative import means and which installed Tsonic package covers a name. Neither `tsonic/src` nor `tsonic/command` makes a decision by target name.

## 10. Rules for the code

1. One concept per file, named after it. One feature per file in typing and lowering, one rule per file in verify. A file has at most 600 lines, and preferably no more than 500. This holds for the sources, the tests, the scripts and the files of cases, but not for other data. `test/architecture` checks it. A file that becomes longer has a second subject: that one gets a file of its own, and no file is cut by its number of lines.
   Each folder has one subject and at most 20 units directly in it, preferably at most 15. A file and companions of the same name such as `x.ts`, `x.mjs`, `x.rules.json` and `x.out` form one unit. Subfolders do not count. A library may have one public entry file per module name. Structure tests list these files by public module name and exclude them from the folder count. Count all implementation units as usual. Divide by subject. Three or more names beginning with the same word take that word as their folder and omit it in the file names. Neither an alphabetic range, a number nor a date identifies a subject. The names `internal`, `misc`, `common` and `helpers` do not identify one either. Only the runner and test tools may use `support`. Tests follow the modules they exercise and none lies directly in `test/`. Avoid a folder for one file unless an import or package requires its name. Normally the path has at most four folders below `src` or `test`.
   The index and general chapters in `spec/current/lld` have a limit of 30 direct units. Group parts 27–30 in `target-access/` under the ordinary twenty-unit folder rule. Public library modules keep their import names.
2. Functions up to about 60 lines and 5 inputs. Only the functions of `index.ts` may have up to 8, because their callers can pass only texts, numbers and truth values. Inputs that belong together become a class with a purpose. No class that collects "everything".
3. No mode flags that change what a function does. Different work is a different type or function.
4. If a type can exclude a state, no runtime check for it. An internal `throw` needs a reason that the type system cannot express.
5. Generic code where the same algorithm serves several types (Arena, Table, drivers). Interfaces where several implementations exist (Rule, Merge). Nowhere else.
6. Recursion over trees is allowed. Written nesting has a limit that the parser enforces; the limit is the same in every compiler, because each has to accept the same programs. It is the highest value that is safe on Node and on a 1 MB native stack, and it has a test. Lists, modules, forwarding chains, instances and evaluation do not use the host stack. There is one exception: a chain of local constants that a question reads goes one call deep for each constant ([evaluation](lld/07-evaluation.md)). Long left-hand chains (`a + b + c`, `a.b.c`) are walked by one shared spine loop.
7. No JavaScript-only features. No `Object.freeze`, no `undefined`.
8. Comments say why. Names are whole words.

Example of the intended style (lowering/expressions/coalesce.ts):

    export function lowerCoalesce(body: mut<BodyBuilder>, node: Coalesce): Place {
        const result = body.temporary(node.type);
        const left = body.value(node.left);
        const present = body.test(left, node.presentArms);
        body.choose(node.origin, present, new KeepLeft(left, result), new UseRight(node.right, result));
        return result;
    }

## 11. Differences from the released compiler 0.2.0

Parts 13 to 23 also change the language. Programs for 0.2.0 have to be changed: the modules `tsonic/core`, `tsonic/collections`, `tsonic/resources` and the option `prelude` are gone, `FixedArray<T, N>` is `T[N]`, and `Fin<N>` is `Index<N>`. There is no second way to write them. The released compiler builds the first generation, so the source of the compiler itself takes these names from `platform/core` until the next release ([modules](lld/13-modules.md#11-the-first-build)).

The other differences:

- Record types and object literals, `has`, `switch` over a union, names for the parts of a value, bounds with fields, and functions and arrows without a written result are new. The previous compiler refuses each of them where it stands. A field that all members of a union have can be read without a test, FIELD04 before. ([Records and patterns](lld/20-records-and-patterns.md))
- An import that no module of the program and no library answers is LINK07 at the name. The previous compiler reported LINK01. ([Modules](lld/13-modules.md))
- `...` is one token, so a finding at it covers all three points. The previous compiler reported the first one.
- After an error in the head of a declaration and the braces that follow it, the frontend goes on at the next word. The previous compiler also reported the `(` in `function main\u{}() {}`, which only follows from the broken name.
- Generated JavaScript text changes. Behaviour does not. Size and speed of the output must not be worse on the cost tests and Tsumo.
- A function with a type error no longer reports ownership errors at the same time.
- Work limits count language events (nodes, selections, facts, operations, instances), not internal rows. Each limit keeps its meaning, dimension, place and trail and has an exact boundary test, with new numbers.
- References from another program are no longer detected (REF01 to REF04).
- An input of a call can read what the call changes, as in `items.remove(items.count - 1)`, and so can the right side of a compound assignment, as in `x += x`. The previous compiler reported ACCESS03. ([Loans that wait](lld/details/03-loans.md#a-loan-that-waits))
- `replace(place, value)` is new. The previous compiler does not know the name. ([Ownership](OWNERSHIP.md))
- Of several inputs that a result can come from, a number, a truth value or a text that is only read does not count. The result of `cell(row: Row, index: uint32): borrow<Cell>` comes from `row`. The same holds for a field that is a loan, for a function type, and for a result that holds a loan. The previous compiler asked for the origin (ORIGIN01). ([Ownership](OWNERSHIP.md))
- A written `null` can be lent for reading, as in `const p: borrow<Item | null> = null;` or `return null;` for such a result. The previous compiler reported LOAN01. ([Ownership and exits](lld/03-ownership.md))
- A class can implement a generic requirement whose result becomes nullable after substitution, for example `next(): T | null` with `T = int32`. The previous compiler reported IMPL02.
- Moving a releasable arm out of a union keeps its value. The previous compiler lost it.
- A copy of a project object with the same fields, such as `{ ...project }`, is the same input. The previous compiler reported IN01. A missing argument is an error of the caller. ([Interface](lld/11-interface.md))
- An input row or a key that is an object of another kind (IN03 `row`) cannot be written, because the functions of the interface take texts.
- At the normal end of a block, FIELD01, FINISH02 and LOAN02 from cleanup point to the closing brace. A temporary that still needs finishing at the end of its expression points to the operation that filled it. For example, in `new Task();` the site is `new Task()`, and in `move(t);` it is `move(t)`. A named local has its entire declaration as the related site.
- A hole on a failure edge still gives MOVE02 if the body has another ownership finding. If several owners need finishing on the same edge, each gives FINISH02. [Ownership and exits](lld/03-ownership.md) defines the order.
- Cleanup is a use of each loan its hook can reach. If `g` is declared before `r`, then `g = new H(r)` can leave the hook of `g` reading the released `r`. That use gives LOAN02. The previous compiler accepted it.
- A temporary whose hook can read a loan holds that loan until cleanup. For example, if `gg(x)` holds a mutable loan of `x` and has such a hook, `see(gg(x).v) + x` gives ACCESS03 at the last `x`.
- An owner declared in the header of a `for` ends once, after the loop. A hole in it is reported there, and not also at a `break` before it.
- If the value of an assignment moves the owner of its destination, as in `s.n = take(move(s))`, there is a MOVE02 at the destination in addition to the ACCESS03.
- If one call has two independent access conflicts, each gets its own finding. The previous compiler stopped at the first.
- When a loan escapes through a store or is kept by a call, ORIGIN02 relates the rejected value to its backing declaration. If the loan was made through the destination itself, as in `v = new V(v.n)`, that is the destination. The same backing can be borrowed on either arm of a conditional. Choosing one borrow site would hide the other path.
- Source nesting is at most 128 levels, also if the project allows more. A deeper program ends with the limit `depth`. The previous compiler used the stack of the host and accepted deeper programs. ([Source to signatures](lld/01-source-to-signatures.md))
- An arithmetic operation, conversion or shift that cannot fail with what is known about its operands is no edge of failure, for example `n / 2`. The previous compiler took each one as an edge and could report FINISH02, FIELD01, DROP03 or BODY01 for it. ([Failure](lld/08-failure.md))
- Checks that depend on the paths to a place say nothing about code that no path reaches. A second store to a readonly field after a `return` is accepted, and an assignment there narrows its destination like any other. The paths out of such code do not count behind it either: a handler for a block that cannot fail changes nothing after the `try`. The previous compiler reported FIELD06 and CALL03 for them.
- A type error behind an operand that never returns is one finding: `-stop();` at the end of a function with a result is BODY03. The previous compiler added BODY01.
- What a finalizer changes holds after the `try`, also if the place then has its declared type or the change is in a `try` inside the finalizer. After `v = 3; try { note(); } finally { v = read(); }` the place `v` can be null if `read` can return null. The previous compiler kept the fact from before the finalizer. If only one path of the finalizer changes the place, it has afterwards what it can have in the finalizer, also after a `try` that ended normally.
- `return` with its value on the next line (SYN12) and an unknown escape in a text (SYN11) are refused. The previous compiler read `return` without the value and accepted the escape.
- A method such as `on(this: mut<Events>, f: owned<() => void>): void { this.all.add(move(f)); }` is accepted, and a caller has to give a function that holds no loan (ORIGIN02 at the argument). The previous compiler refused the method. ([Retention](lld/06-closures.md#8-retention))
- A method that keeps an input cannot supply a function of an interface whose result names this input (ORIGIN02 where the class names the interface). The previous compiler accepted it.
- A function that stores a view in a `@reference` object keeps the input it came from, also if it gets the input by read. If the argument depends on a local, that is ORIGIN02. The previous compiler looked only at owned inputs. ([Closures](lld/06-closures.md))
- While a sequence or a task is being closed, no further `yield` or `await` may be reached, also after a `break` that leaves the finalizer (CLOSE01). The previous compiler accepted that.
- A value that a generator yields must not depend on the generator's own storage (ORIGIN02). The previous compiler accepted it, although the value can outlive the sequence.
- Closing a task or a sequence can fail, and so can the release of a function, of an interface value and of everything that holds one of them or has a release that does. A value that has to be finished must not be lost then either (FINISH02). The error enters the handler or the finalizer around it, so what that code does counts as well, for its function (FINISH02 at a call of it) and for a hook (DROP03). For a union the arms count that the value can have there. The previous compiler did not follow this path. ([Failure](lld/08-failure.md))
- If a release fails after a `return` has its result, the result is released before the next handler or finalizer runs, and before an error leaves the function. If this happens several times, each result is released once. The previous compiler lost such a result, or released it after a finalizer. ([Ownership and exits](lld/03-ownership.md))
- What a definition does only for some types is decided in the instance. With `const one = this.n / N` in the hook of `Box<N extends comptime<int32>>`, `Box<2>` is accepted and `Box<0>` is DROP03. The same holds for a method that a bound promises, for a test that the type answers and for the release of a `T`. The previous compiler refused the definition.
- An assignment knows what the tests before it say about the old value, also for a field and for an input that is a loan. After `if (this.w === null)`, `this.w = new Tx()` loses nothing. The previous compiler reported FINISH02. ([Ownership and exits](lld/03-ownership.md))
- A part of a condition that never returns is a way out of its own: with `if (a || fail()) { return; }` an owner that nobody finishes is FINISH02 at `fail()` and at `return;`. The previous compiler reported only the second.
- A local of a function type that only gets one arrow is this arrow for the rule about threads. A class whose method makes and calls such a local can be `Sendable`. The previous compiler took it as a function that nobody knows, and reported SEND01. ([Concurrency](lld/09-concurrency.md))
- `ast<T>()`, `ast(r)`, an input of the type `ast<F>`, and `code<F>({ text, types })` are new. The previous compiler does not know the names. ([Part 22](lld/22-ast.md), [part 23](lld/23-code.md))
- A bound can be a union of numeric types, as in `T extends int32 | float64`. The previous compiler refused the bar. An alias in a bound can also stand for such a union or for an interface. ([Generics](lld/05-generics.md), section 9)
- A generic method can have a result such as `F<B>`, where `F` is a type parameter of its interface for a type constructor: `Box<B>` satisfies it with `F = Box`. The previous compiler reported IMPL02.
- A function cannot return a closure whose release uses a loan of an input, because the caller cannot see this use (ORIGIN02). The previous compiler accepted it, and the hook could read a value that was gone.
- A captured value that is missing at the end of an arrow is ARROW02 at the closing brace, not at the whole body. A moving arrow inside an arrow that does not move is ARROW02 at the captured value, because the outer arrow cannot give it. The previous compiler reported the hole at the end of the outer arrow.
- If the value of a local was refused, the uses of its name give no LOCAL01.
- FIELD04 names the member and the type of the value. A finding about two types has their written form beside the word of the kind. The previous compiler gave only the code, and only the word.
- Returning an arrow that changes a local is ARROW02, not ORIGIN02. Taking a value that has to be finished into a closure is only ARROW02, without the FINISH02 that follows from it.
- A generic function can put a value of an unknown type into a closure, an interface value or shared storage. The instance refuses it if the value has to be finished. The previous compiler refused every closure of a template that takes such a value. ([Generics](lld/05-generics.md#open-ownership))
- FINISH02 for a value in shared storage relates to the class that has to be finished. The previous compiler related the class of the payload or of the `@reference` object.
- FINISH02 for a value that is overwritten is at the assignment, without its semicolon, and relates to the declaration of the destination. For a field it relates to the field. The previous compiler related the write, the method or the constructor.
- DROP03 for a hook that hands its receiver on is at the argument or the arrow that carries it, for example at `other` in `let other = reborrow(this); reset(other);`. If the hook can also fail, that is a finding of its own.
- If a place may not be written, the value of the assignment is checked too: `fixed = true;` with `const fixed: int32` is LOCAL02 and BODY02. The previous compiler reported only the first. Whether the value may be handed over is not asked, because nothing takes it. A trial of an arrow needs the type, because the type of the value can decide between two overloads and the permission cannot.
- A generic body is refused for an origin only where an application has one. In `next(step(value))` with `step: (x: T) => U` and `next: (y: owned<U>) => int32`, the body is valid. An application whose `U` is a view of `value` is ORIGIN02 at `step(value)`, related to `value` and to the application. The previous compiler refused the body for every `U`. ([Generics](lld/05-generics.md), section 5)
- An arrow with more parameters than its type is ARROW01 at the first parameter without a type, in a generic and an overloaded call as in a plain one. The previous compiler reported CALL03 there.
- A hole in the receiver of a method call is at the receiver, without the name of the method. The place of an argument does not include the parentheses around it.
- An access in a branch that never returns does not conflict with an argument that is already prepared, because the call is never made: `write(value, flag ? stop(value) : 0)`. The same holds for a call behind `true ||`.
- The thread rule decides a closed type by its closed methods. If `A<T>` calls a method of `T` that is tied to its thread for one `T` and not for another, only the first `A` is refused. The previous compiler refused both. ([Concurrency](lld/09-concurrency.md))
- Each type argument that relies on a method tied to its thread has its own SEND01. The previous compiler reported only the first of a program.
- SEND01 is related to the first reason in the source, whether an operation or a release gives it. If a method releases an input that is a function and then calls a function, it is the declaration of the input. The previous compiler related the call. ([Concurrency](lld/09-concurrency.md))
- A value that has to be finished and lives across several points where a sequence can be closed has a finding at each of them, as in an async function. The previous compiler reported a generator once.
- A task whose result has to be finished cannot be dropped: `load();` is FINISH02 if `load` is `async` and returns such a value. The previous compiler accepted it, and the result was lost. For a `Task<T>` in a generic function the instance decides.
- A moving arrow that uses the payload of an owned `Shared` takes the `Shared`. The previous compiler tried to move the payload and reported ARROW02.
- A changeable loan of only a part of a union is ACCESS02 at the value, as for an argument: `const w: mut<A | string> = v` where a test left `A | string` of `A | B | string`. A type parameter counts as a union here, because it can become one. The previous compiler reported LOAN01 for a binding.
- A yielded value gets the element type as its expected type, like a returned one: `yield 1` is a `uint8` in a `Sequence<uint8>`. The previous compiler did that only for arrows.
- If the result of an async function depends on a loan in one of its inputs, the finding is at the call that passes a loan of something that ends (ORIGIN02), as for any function that keeps an input. The previous compiler refused the function.
- An object with loans that is made from a temporary, as in `const v = new View(n + 1);`, is LOAN02 where `v` uses the loan. Typing reports LOAN01 only for a loan that is itself the value of a local. The previous compiler reported LOAN01 also for the object, used or not.
- A loan that a suspension has ended is SUSPEND03 at the use that needs it, with the whole place, for example `v.n`. If there is no such use, there is no finding. The previous compiler named only `v`, and for a closure also the `await`.
- An input that waits for the next one, as in `two(b ? new C() : new C(), await w())`, is SUSPEND03 if more than one operation can make its loan. The previous compiler accepted that. With `two(new C(), await w())` it is allowed. ([Concurrency](lld/09-concurrency.md))
- An owner of an open type that lives across an `await` is FINISH02 at the `await`. An assignment `p.n = await load()` uses `p` after the `await`, so SUSPEND03 is at the assignment.
- A task and a sequence stay on the thread that started them. What lives across an `await` or a `yield`, the result of a task and an item need not be `Sendable`, and `Task`, `Sequence` and `AsyncSequence` are never `Sendable` themselves. The previous compiler asked for `Sendable`. In return an async function keeps an owned input whose hidden loans it needs after a suspension, and the caller gets ORIGIN02. ([Concurrency](lld/09-concurrency.md))
- `await` of something that is not a task is SUSPEND02, also if the operand could not be moved. Each lock call at a wrong place has its own LOCK01.
- A constructor that calls a method before all fields are set, as in `this.height = this.area()`, gets FIELD03 at `this.area`, the place that needs the whole object.
- For `const x = true || input`, a rejected `comptime(x)` identifies the runtime input `input`. This location stays the same if an earlier `if (x)` tested the value. In that case 0.2.0 pointed to the whole initializer.
- If neither operand fits a declared operator, each has its own CALL03, as in a call. The previous compiler reported the first one.
- After a refused declaration, a body that mentions it, also through other declarations, is not checked until the declaration is right. All other bodies still get their type findings. The previous compiler checked every body and could report what only follows from the first error. ([Evaluation](lld/07-evaluation.md#independent-failures))
- A refused expression gives one finding. The previous compiler could add another one for its type arguments, for example for the arguments of a call whose function is unknown.
- After `x += f(x)` the place `x` has the type of the result, also if the assignment itself is refused. The previous compiler took it as unknown.
- In the choice between candidates, a missing return in the body of an arrow does not count if the body asks for a `comptime` answer that is not known yet. Two candidates that both stay are CALL04. The previous compiler reported CALL03 for some of these.
- Copying a number in an evaluation charges no bytes, because it allocates nothing. A loop that only computes numbers, such as `while (true) { n = 1 - n; }`, ends with the limit `evaluationSteps`. The previous compiler charged bytes for each value and could end it with `evaluationBytes`. ([Evaluation](lld/07-evaluation.md))
- Calling a name that is no function is CALL01 at the name, also with type arguments: `n<int32>()` for a constant `n`. The previous compiler reported SIG03 at the type arguments.
- The message of an error that the language makes is a text, for example `Division by zero`. In 0.2.0 it was the name of the fault, `ZeroDivisor`. ([Failure](lld/08-failure.md))
- A value of an open type that can be copied never has to be finished, so `function f<T extends Copyable>(value: owned<T>): void {}` is accepted. The previous compiler reported FINISH02. ([Generics](lld/05-generics.md#open-ownership))
- A value that has to be finished and is overwritten with `null` on some paths is one FINISH02, at the assignment. The previous compiler reported the end of the block too, although nothing is there any more. ([Ownership and exits](lld/03-ownership.md))
- Generic definitions are proved before the bodies that the program reaches. If a generic definition has an ownership finding, those of ordinary functions follow when it is corrected. The previous compiler reported both together. ([Evaluation](lld/07-evaluation.md))
- A shift width or an index that only the evaluation gives is checked in every body: in an arrow, in a generic function and its instances, and behind a `catch`. What can fail is decided with the same values, so a function has one answer, whether a constant of a module calls it or not. The previous compiler missed some of these places. ([Evaluation](lld/07-evaluation.md))
- If the shift width of a function that runs during evaluation is out of range, only NUM04 at the width is reported, not also the constant whose evaluation reached it.
- If an evaluation fails with an error that a cleanup method lets out, the finding is DROP03 at the method, as without the evaluation. The previous compiler reported only CONST04 at the constant. ([Evaluation](lld/07-evaluation.md))
- A finding that depends on the type arguments is related to the application that names them, also if a generic function passes them on: with `g<N>` calling `f<N>`, it is `g<32>(1)`. The previous compiler also related the call `f<N>(x)` in between. ([Generics](lld/05-generics.md))
- The operands of `&`, `|`, `^` and shifts receive the expected type also if it is a union and both are literals: `const x: uint32 | null = 1 | 2`. The previous compiler gave them the default type. ([Values](VALUES.md))
- A loan that is made from the payload of a place does not depend on a place that is known to have no such arm. After `if (x === null)` the statements `const p: borrow<int32> = (flag ? x : other) ?? other; x = 1; use(p);` are accepted, because `p` cannot refer to `x`. The previous compiler accepted that only for an argument of a call and reported LOAN02 for a loan with a name. ([Ownership](lld/03-ownership.md))
- Any other difference in acceptance, code or position is a defect until it is listed here.

## 12. Proof

The reference is the released compiler `@tsonic/javascript` 0.2.0. Nothing in `src` or in a backend knows it.

1. All whole-program cases of both repositories have the outcome that the language requires. Programs that both compilers can read, after the names are changed, differ from 0.2.0 only as section 11 says. Programs with what parts 13 to 23 add have no reference. Their expected outcome is written by hand.
2. The comparison of whole projects agrees: cases, recorded programs, handbook, and the compiler itself. Tsumo uses what 0.2.0 does not have. Its own tests build it and compare each file of its sites with that of Hugo.
3. Every rule of the language has an owner and a case.
4. Generations 1, 2 and 3 of the self build are identical. Generation 0, which the released compiler makes, can differ ([self build](lld/10-self-build.md)).
5. Time and memory of a build are measured and acceptable. Work that nobody needs is removed. The design is not changed for speed: no second path, no special case, and no copy of data without a clear owner.
6. The architecture test passes: order of the folders, no cycles, size and inputs of functions, no strings or numbers as kinds, no import, local or private member without a use.
7. Specification, guides, READMEs and examples describe this structure. A rule stands on one page of `spec/current`, and other pages and repositories refer to it. A test checks the links, and that names which are gone appear only in section 11.
8. Everything about libraries and targets is tested with an invented target and invented libraries, without a backend. So a rule for one library or one target cannot hide in the frontend. One of these cases has an installed library that [imports another one](../../test/cases/corpus/modules/projects/modules.json), in another version than the program does.
9. The forms of arrays, lists, slices, text and maps are [measured against a program written by hand](lld/12-cases.md#cost-on-each-target) for the platform. This includes a loop over a map from which most entries were removed.
