# Part 24: what a native target gets

A backend reads `Program` and nothing else of the compiler. This part has the answers about a program that C#, Mojo and Rust need and JavaScript does not, and those that a target needs while it writes the releases of a body. An answer that would be the same in every backend is given here once. What depends on a platform, such as a size, a form or a type of its library, stays in the backend.

The program analyses run after verification, on request. They cannot refuse a program. JavaScript requests the release and link analyses but pays nothing for queries used only by native targets.

For calls, dependencies, exits and frame requirements, walk `Verified.nextReached(start)` from [part 0](00-core-and-program.md). In written order use `Verified.reached(id)`. The analyses of representation and possible aliasing use `allOperations` where they need a complete structural view of the body. A row's entry and completion are separate questions.

**The rule of all answers.** Each has one side that is always correct and costs something, such as an object on the heap or an input that is not needed. Where something is not known, the answer is that side. No answer is a guess, and no backend makes a second calculation of its own.

## 1. Files

| File | Owns | Does not |
| --- | --- | --- |
| program/targets/type-names | selected public aliases and stable codes of closed types | native spellings and manifest serialization |
| program/targets/outside | of which types a library or an outside caller can give a value that the program did not make | what follows from it |
| program/targets/callers | which bodies, calls and releases reach something | what a target does with the answer |
| program/targets/stays | whether what an operation makes stays in the function that makes it | tasks and their circles |
| program/targets/flags | which flags a release reads, the changes on each operation and the flags declared in each scope | variable names, storage and statements |
| program/targets/frames | which call made a task or a sequence, and whether its frame can lie in that of the caller | the layout of a frame |
| program/targets/shared-owners | whether an owner of a `Shared` can reach another thread | the check of `Sendable`, which is in verify |
| program/targets/releasing | which types have a release that does something or can fail, and which types can own each other | the order of releases, which is in the facts |
| program/targets/releases | the release lists of a body without the steps that do nothing in this program, each different list with one number | writing a list |
| program/targets/exits | the exits of each operation, which of them exist with the types of this program, and which releases can fail | what a handler looks like |
| program/targets/regions | which operations of a scope the `try` of the target contains, and whether it needs a `finally` | writing it |
| program/targets/cases | the different lists of one `try`, and the number that each exit gives to the variable that chooses between them | that variable |
| program/targets/supply | which given link belongs to each function without a body | what a link says, and whether it fits |
| program/targets/refusal | the form of a refusal of a target, its place, and the refusal of what a target does not have yet | the other codes and texts of a target |

All of them are core and no interface: a backend in this repository family imports them like `LoanFlow`, and a caller of the package cannot see them.

## 2. Who reaches what

    export class Callers {
        constructor(program: Program, bodies: BodyList);
        startsTask(): Reached;
        uses(constants: Uint32Vector, externals: Uint32Vector): Reached;    // one for each marked row of `program.rows`
    }
    export class Reached {
        body(number: uint32): boolean;                   // the number in `BodyList`
        release(type: TypeId): boolean;
        value(type: TypeId): boolean;                    // calling a function value of the type
        requirement(id: Id<Requirement>): boolean;       // calling a function of an interface, by its row in `InterfaceLayout.requirements`
    }
    export function requirementAt(program: Program, type: TypeId, position: uint32): Id<Requirement>;

`body` says whether running the body can come to the thing, directly or through what it calls and releases. `release` says the same for the release of a value of the type.

An outside caller can release an owned result. `Reach` includes the hooks of that result and its parts from each selected export module, including a module that re-exports the function. Several exports can use one definition. This is a link dependency. The returning body transfers the result without adding a release or a failure edge.

For `Reach`, `Callers` and `Exits`, `program/targets/releasing` answers which type a built-in call can release. Use `effect.elements.releases` and the position of the element given by `insideAt`. Clearing a collection, shrinking a list and setting a map entry can release old values. Returning an old value transfers it to the caller. Its later release belongs to the caller.

**Why.** On a native platform the loop of the thread and the constants that are made once are an object. If it is an input, only the functions that need it should have it. The one who calls and the one who is called have to agree, so the answer is given for the whole program.

| Edge, from what is reached to who reaches it | |
| --- | --- |
| a call of a known function | the function → the body with the call |
| a release in a list of the body that is not plain | the release of the type → the body |
| in a body that waits: a result that nobody received, an item that nobody took | the release of its type → the body |
| an operation of a list or a map that releases elements | the release of the element type or mapped value type → the body |
| a call of an external function | the function → the body |
| an external function that takes an owned input | the release of the type of the input → the function |
| an arrow, and a declared function that becomes a value | its body → the value of its type |
| a call of a function value | the value of its type → the body with the call |
| a class that is seen through an interface | each of its functions → the requirement at the same position |
| a call through an interface | the requirement → the body with the call |
| the release of a function value, of an interface value | the releases of what the arrows of this type own, of the classes that are seen through it → its release |
| a built-in operation that calls a function (`effect.calls`) | the value of the type of the function → the body |
| the hook of a type, and each of its parts | the hook, the release of the part → the release of the type |

**Code that is not known counts as reaching everything.** This is

- a call and the release of a value of a function type or of an interface, if a library or an outside caller can give one to the program (below),
- the release of a `Task`, a `Sequence`, an `AsyncSequence` or a class of a library, and `await`, `for…of` and `for await` of one, because they run a body,
- a call of an external function with an input that contains a function or an interface value. The library can call it, now or later, with what it got from this call.

The program is closed, and a function type never becomes another one, so all function values of a type and all classes behind an interface are known. The one who calls a value does not know which of them it is. So the answer that both sides use is that of the type: `value` for all functions of this type, and `requirement` for all functions at this position. A function whose own answer is no gets a small function of the backend in front where the answer of the type is yes.

**What comes from outside** (`program/targets/outside`). A library gets the types of the inputs of its functions, and an outside caller the results of the entries. The program gets the results of the first and the inputs of the second. From there it goes on: what is inside of a type goes the same way. The inputs of a function value go the other way and its result the same way as a call would take them, and so do those of an interface. For an interface given to outside code, follow every declared slot. For an interface received from outside, follow a slot when the program reaches a call to it. In both cases use the closed requirement signature, skipping the receiver. A slot needs no local implementation to carry a value. What both sides can change goes both ways: behind a loan for change, in a `Mutex` and in an object of a `@reference` class. A function type or an interface that reaches the program on such a way can stand for code that nobody knows.

The two sets of `Outside` also answer whether a function type crosses in either direction. [The loans of a program](00-core-and-program.md) use both sets for this question. A call that can reach an unknown body still depends only on what the program can receive.

| Question | Begins at |
| --- | --- |
| `startsTask` | each body with the form of an async function or of an async generator, each reached `Background` operation and each call of an external function whose result contains a `Task` or an `AsyncSequence` |
| `uses(constants, externals)` | each operation that reads a marked constant, or a constant or a constant of a module that contains one, and each call of a marked external function. The backend marks the constants that its platform makes at run time, and the functions whose link asks for the object. |

Something is reached by one of two questions exactly if one of the answers says so, so a backend that has one object for both asks both.

**Example.**

    function name(p: Person): string { return p.name; }                          // no
    async function load(p: Person): Task<string> { return await fetch(name(p)); } // yes
    function each(list: Person[], f: (p: Person) => void): void { … f(p); … }     // yes, if one function of this type in the program does
    class Job { readonly task: Task<void>; … }                                    // its release: yes

A graph with one node for each body, each external function, each constant and each requirement, and two for each type: its release and a call of a value. One pass answers each question.

## 3. What stays in its function

    export class Stays {
        constructor(body: Body);
        inside(operation: OperationId): boolean;
    }

For a `ClosureBuild`, for an `InterfaceBuild` that owns its object, and for a `Call` whose result is a task or a sequence. `inside` means that one place in the storage of the running function is enough for the environment, the object or the frame:

1. **It does not outlive the function.** Its value is only in slots of this body. It gets there by the operation itself, or by a `Write`, a `Move` or a `Widen` of the whole slot. Every other operation that takes it lets it leave: a return, a capture, a field, an element, an owned input of a call. So does a `Copy`, and a loan for change of the slot that goes to somebody who could put it elsewhere. A loan for change does not count if it is only used to call the function value, or as the receiver of a function of the interface. A loan for reading does not either, because it ends before the slot does.
2. **There is no second one at the same time.** The operation can run again only in a loop. Then every slot that holds the value lies in a scope inside of the innermost loop around the operation, so each round releases it before the next one.

An `await` and the step of a loop take a task or a sequence and do not let it leave.

    const f = (n: int32) => n + base;  use(f);                     // inside
    for (const n of rows) { const g = () => n; use(g); }           // inside: `g` ends with the round
    let last = () => 0;
    for (const n of rows) last = () => n;                          // not inside: the old one lives while the new one is made
    return () => base;                                             // not inside

In a body that waits the place is in its frame. If a target moves a frame between two steps, it must not point into the frame from there. It then uses an object of its own, which is always correct.

## 4. Tasks and sequences

    export function makerOf(rows: BodyRows, fillers: Fillers, slot: SlotId): OperationId | null;    // the only call that made what is in the slot
    export function frameBody(program: Program, bodies: BodyList, call: Call): uint32 | null;        // the body of a task or generator
    export class Frames {
        constructor(program: Program, bodies: BodyList);
        inside(body: uint32, call: OperationId): boolean;         // the frame of the callee lies in the frame of the caller
        circle(body: uint32): uint32 | null;
    }

Mojo uses `makerOf` and `frameBody` to specialize the end of an awaited task whose producer is unique. A direct async call or resolved closure has a frame of its body. A synchronous function returning another task has no frame of its own. The separate `Frames` query concerns placement. It is unnecessary for a direct end. A background task escapes its caller.

`makerOf` goes back from a slot through each `Write`, `Move` and `Widen` of a whole slot, as long as only one operation fills it. It is null for an input, a capture and a slot with two makers.

`inside(call)` is true if all of this holds:

1. The target is a known instance or a known arrow of this program.
2. `Stays.inside(call)`.
3. `makerOf` finds this call from every `await`, every step of a loop and every release that ends the value. So the caller always knows whose frame it is.
4. A task does not live across another suspension than its own `await`. Otherwise it has to go on alone while the caller waits for something else. A sequence runs only when it is asked, so this does not concern it.
5. The caller and the callee are not in the same circle.

`circle` gives the group of bodies that call each other so that 1 to 4 hold, or null. Without rule 5 their frames would contain themselves.

    await load(i);                                   // inside
    const t = load(i); … await move(t);              // inside, if nothing waits in between
    const a = signal(e); await other(e); await move(a);   // not inside: `a` has to go on during the `await`
    async function walk(n: Node): Task<int32> { … await walk(n.next); … }    // not inside: a circle

## 5. What lives across a suspension

`live(operation)` in the facts names every slot that has to be in the frame. This includes the sequence of a loop and of `yield*`, the count and the index of a loop, and every temporary without a name.

**A loan in a temporary** can live across an `await`, as in `use(rows()[at], await step())`. A target that cannot keep a loan in its frame makes it again from its place, which `Fillers.loan(slot)` gives. No statement runs again for this. The slot in which the place lies and the slots with an index in it are temporaries too ([part 9](09-concurrency.md#5-what-lives-across-a-suspension)), so `live` names them. A loan of a named local does not live across an `await` (SUSPEND03).

**A loan of a loop** lives across an `await` too: that of the source, of an item, of a key or a value, and of a part of one of these ([part 9](09-concurrency.md#loops-that-wait)). Its slot can have a name. `Fillers.lent(slot)` gives the `Borrow` that made it, also through the `Write` that put it there, and answers for a temporary as `loan` does. `live` names the slots in its place. The place can go through another such loan, which is made again first.

The rest follows from the facts by two rules, and needs no answer:

- **Flags.** The frame has each flag whose scope contains a suspension.
- **A pending exit.** If a suspension lies in a finalizer, the frame also has which of the `continuations` of this `Protect` waits. The value of the exit is in a slot, which `live` names.

## 6. What is filled at a way out

The exits in the facts give this for every value that owns something, also for the edge `closed` of each suspension: the release stands in the list, and if it depends on the way, a flag says so. A release that only gives storage back is there too, with `plain`.

**A value that is copied implicitly has no release,** for example a `string` or a record of numbers. A platform on which such a value owns storage keeps it in a form that releases itself: a local variable of the platform, and in a frame a field that is empty at first, such as an empty text or an optional value. **Reason:** nobody can see when the storage of a text ends, so no order has to be kept. A list of these values at each way out would make the facts of every program longer for something that the platform does itself.

## 7. Owners of a `Shared` on other threads

    export class SharedOwners {
        constructor(program: Program, bodies: BodyList);
        reached(type: TypeId): boolean;                  // code outside of the program can have a value of this type
        cross(payload: TypeId): boolean;                 // for `Shared<T>` and `Weak<T>` with this T
    }

If `cross` is false, all owners of every `Shared<T>` stay on the thread that made it, and a plain count is enough. The answer is for a type, because two objects of one type have the same code. An `Atomic` or a `Mutex` whose type is not `reached` is used on one thread as well: a plain field is enough, and nobody waits for the lock.

No operation of the language starts a thread. So a value can only get there through code outside of the program, and `cross` is true if the type is contained in one of these:

- an input or the result of an external function that the program uses, also as a loan, and its type arguments,
- an input or the result of a function that a library exports for callers of the platform.

"Contained" goes through everything: fields, elements, arms, arguments, the content of a `Shared`, a `Weak`, a `Mutex` or a `Guard`, what a loan refers to, the captures of every arrow with this function type, the inputs and results of every closed interface slot, and each concrete class delivered behind the interface. Code outside the program may own a value in a slot signature even when the program never calls that slot. This count gives no permission to transfer a value. An external function that keeps nothing counts too: what it does with threads is not described.

## 8. Releases

`program/targets/releasing` computes release behavior for every backend. The target supplies only the storage obligations of its platform.

    export class Releasing {
        constructor(program: Program, bodies: BodyList, own: Uint32Vector);
        has(type: TypeId): boolean;                      // the release does something
        throws(type: TypeId): boolean;                   // it can end with an error
        hookThrows(type: TypeId): boolean;               // its own hook can, without the parts
        group(type: TypeId): uint32 | null;
    }

`own` has one for each type for which the platform itself has something to do, such as an `Atomic` where nothing collects garbage. A function type releases what any arrow of this type owns, and an interface what any class behind it owns.

**`group`** names the types of which one can own another one of the same group at any depth. A chain of such values can be as long as the data, and [its release must not need a stack that grows with it](00-core-and-program.md#5-releases). `group` does not depend on `own` and not on `has`: on a platform without a garbage collector a chain without any cleanup method needs the storage of each part given back too. A backend leaves out the types that its platform releases itself.

| Edge from a type to one that owns it | |
| --- | --- |
| a field, an arm, an element, a key, a value of an entry | also of a type without a `Cleanup` |
| the value of a `Shared`, a `Mutex` or an `Atomic` | the last owner releases it |
| the type of an owned capture | the function type of the arrow |
| a class | each interface behind which a value of it is |

A `Weak`, a loan and a guard own nothing. A `Task`, a `Sequence` and an `AsyncSequence` have no edge to what they give, because closing one is a call.

### The releases of a body

The facts have a list of releases for each [exit of a scope](00-core-and-program.md#5-releases). They hold for every program, so many steps do nothing in this one, and many exits cannot happen. Every target has to leave out the same ones, so the answer is here.

    export class Releases {
        constructor(code: Verified, releasing: Releasing, kept: Uint32Vector);
        of(list: ReleaseListId | null): uint32;          // zero is the empty list
        lists(): uint32;  count(list: uint32): uint32;  first(list: uint32): Id<ReleaseStep>;  rest(list: uint32): uint32;
        ends(end: uint32, list: uint32): boolean;        // the first list is the end of the other one
        throws(list: uint32): boolean;                   // a release of the list can fail
        does(step: Id<ReleaseStep>): boolean;  fails(step: Id<ReleaseStep>): boolean;
        all(list: uint32): IdList<ReleaseStep>;
    }
    export class Exits {
        constructor(code: Verified, types: Types, releasing: Releasing, releases: Releases, outline: Outline);
        first(operation: OperationId): ExitId | null;    // from the inner scope to the outer ones
        after(exit: ExitId): ExitId | null;
        happens(exit: ExitId): boolean;                  // with the types of this program
        matters(exit: ExitId): boolean;                  // and something has to be released
        abandons(facts: Facts, exit: ExitId): boolean;  late(facts: Facts, exit: ExitId): ReleaseListId | null;
        replacedThrows(operation: OperationId): boolean;  shortensThrows(operation: OperationId): boolean;  endThrows(operation: OperationId): boolean;
    }
    export class Regions { constructor(code: Verified, outline: Outline, exits: Exits);  at(scope: ScopeId): Region | null; }
    export class Numbers {
        constructor(code: Verified, outline: Outline, exits: Exits);
        cases(releases: Releases, scope: ScopeId, region: Region): Cases;
        at(exit: ExitId): uint32 | null;  placed(exit: ExitId): boolean;  restored(scope, protect, finalizer): Restored | null;
    }

- `kept` has one for each release step (`code.facts.releases`) whose storage the target gives back itself, also if the type has nothing to release. A target whose platform does that for every place gives only zeros. Mojo has ones for the places that it keeps in a `Space`.
- A step is left out if its type has nothing to release, or if the facts say that it is `plain`, except where `kept` has one.
- `Releases.fails(step)` answers for the value in the place. For a whole slot with a [known nonthrowing function](00-core-and-program.md#which-releases-can-fail) the answer is false. The supplier is an arrow whose owned captures cannot fail on release, a named function or a function made by `code`. Every other value is unknown here, including a choice, a field, an element, a changed slot and an input. It uses `Releasing.throws(type)`. A target still gives back storage and runs any nonthrowing cleanup.

- `Regions` and `Cases` are for a target that writes one `try` for a scope and a variable that says which list is due, as JavaScript and .NET do. Mojo and Rust write a list for each way out and use only `Releases` and `Exits`.

### Flags for a body

`ReleaseFlags(code, releases, omitted)` uses the steps for which `releases.does` is true. The target can pass an additional vector with a one at each step it handles without reading the flag, or `null` to include every such step. For example, JavaScript closes its dedicated iterator separately.

For each scope, visit each release list at most once, including the arms of `Either`. A guarded release on the exit of an inner scope may leave the flag in use in an outer one. In this case `readAgain` tells the target to clear it on release. Mark the flags read by `Either` and `ByFlag` and the flags needed for their conditional changes. A change guard has no further conditions.

Keep one list of marked flags per scope in flag order and one list of changes per operation. Zero ends each list. A link to an item gives its position plus one. The target chooses the variables or fields and emits conditional assignments first so that they can read the previous value of a guard. The lists live only while the target writes the body.

## 9. Interfaces of a library

A class of the program can stand behind an interface that a target has described. Each row of `InterfaceLayout.requirements` gives the closed call signature of the declared member and the id under which the target has described it, or null for an interface of the program. Read the signature there even when no class stands behind the interface. The positions are those of `Delivery.functions`. The backend compares the ids with the functions of the platform and does not depend on the order of the declarations.

## 10. What is not answered

**Whether a position belongs to a text** ([part 18](18-text-and-maps.md#2-places-in-a-text)). The check at each use stays. It compares two references and two lengths, and the contents only if these differ. An answer would need a calculation through copies, joins of ways, loops and calls, for two comparisons that the compiler of a platform can often leave out itself after it has put the function in place.

## 11. Tables of Unicode

A target that has its own engine for patterns or its own `upper` and `lower` needs the data of Unicode 17.0. `scripts/unicode.mjs` gives it, so that every target has the same:

    import { unicode, version } from "…/tsonic/scripts/unicode.mjs";
    const { whiteSpace, cased, ignorable, upper, lower, folding, sets, categories, properties, scripts, extensions } = unicode();

| Field | What it has |
| --- | --- |
| `whiteSpace`, `cased`, `ignorable` | ranges `[first, last]` of the characters with White_Space, Cased and Case_Ignorable: `trim`, and the last `Σ` of a word |
| `upper`, `lower` | `[character, [one to three characters]]` for each one that changes |
| `folding` | `[character, representative]` for each character that `i` makes equal to another one. The representative is the smallest of them, and has a row too. |
| `sets` | lists of ranges. Two names with the same characters have one set. |
| `categories`, `properties`, `scripts`, `extensions` | from each name that a pattern can have to the number of its set. The names are those of `patterns/property-names`. |

- **There is no file with the data.** The data comes from the Node that runs the script, which has to have Unicode 17.0. Otherwise the script refuses. Each target has a script of its own that calls it, writes the tables of its runtime in their own form, and compares them in a test, as `scripts/letters.mjs` does here.
- A surrogate is no character of a text, so no range contains one, and `Cs` is empty.

**The letters of names are a different question.** A name in a source has the letters of Unicode 15.1, because the pinned TypeScript 6.0.3 has them and every source has to be valid TypeScript. A newer pinned version can raise this. The Node that runs the compiler never decides it. `scripts/letters.mjs` writes `patterns/name-rows` from the pinned TypeScript. A backend that asks whether a word is a name uses `patterns/characters`.

## 12. One link for each function

A function without a body needs exactly one link of the target. The caller gives the links with the ids of the functions, and `Supply` compares them with the functions that the output uses:

    export class Supply {
        constructor(program: Program, used: IdList<ExternalKey>, links: List<string>);
        at(position: uint32): uint32 | null;             // the position in `links`, or null without a link
        repeated(position: uint32): boolean;             // there are two
    }

`position` is a position in `used`. A function with type parameters has a row in `used` for each application, and all of them have one id and one link. A link for a function that is not used says nothing. What a link has beside its id, whether it fits the types of the function, and the text of a finding belong to the target.

## 13. A refusal of a target

    export class Refusal { code: string; message: string; site: SourceSite | null; related: SourceSite | null }
    export class SourceSite { instance: string; source: string; start: uint32 }     // package, module, offset in its text
    export function siteOf(program: Program, origin: Origin): SourceSite;
    export function unsupported(target: string, feature: string, site: SourceSite | null): Refusal;

A target that cannot emit an accepted program gives one `Refusal`, the first that it finds, and writes no file. The command shows it with path, line and column ([part 21](21-command.md)). `site` is null if the options are the cause. A target can attach one related site in the same source, for example the creation of a value whose release cannot be emitted. It is part of the one finding. A code begins with the name of the target, as in `JS_PROVIDER`. The codes and their texts belong to the target, except one: `unsupported("MOJO", "a weak reference", site)` has the code `MOJO_UNSUPPORTED` and the text `This target does not have it yet: a weak reference`. Only this code says that something of the target is not finished, and the [runner of the shared cases](12-cases.md#all-cases-with-a-target) knows it.

A target that is finished never uses `unsupported`. What it refuses then is a rule of its platform and has a code of its own.

## 14. Tests

All of this is tested without a native backend, in `test/program/entry/native.test.mjs` and, for the releases of a body and the links, `test/program/ownership/ways.test.mjs`:

- **Small programs with the expected answer** for each row of the tables and each example above, and for each rule one program that breaks only this rule.
- **All shared cases.** Each answer is compared with a second calculation in the test that is slow and simple: a search from each body along the calls for `Callers`, and from each operation along the slots for `Stays` and `Frames`. They must be equal, or differ to the side that is always correct where the tables say so.
- **The releases of every body of the shared cases,** once with zeros and once with ones in `kept`: each list has exactly the steps that a walk through the facts keeps, each exit belongs to its operation once, a failure with something to release is never without a handler, and the case that the number of an exit names has the list of this exit.
- **JavaScript.** The backend consumes `Releasing`, `Releases`, `Exits`, `Regions`, `Cases` and `Supply`. With the same program and options, the shared cases must give byte-identical output.

**Only a running backend can prove** that a program without the additional input, with a plain count or with an environment in place runs correctly: the backend for Mojo with the address checker and the thread checker, on the shared cases.

## 15. Public type names

A native caller can name every generated type of a selected library signature.
Adding an unrelated function or type must preserve those names. The shared
program owns identity and selection. A backend owns native syntax, placement,
escaping and which types actually require a generated definition.

Record the selected export name of each function, including a re-exported
alias, and how a caller reaches it. Keep internal instance numbers out of
public names. Native targets escape keywords and distinguish colliding
names by module. Mojo records both the export name and the defining
module’s function name. JavaScript preserves each root’s ES module
exports. Its manifest describes passing modes and results. It generates
no native type definitions.

* `ProgramRows.aliases` is an arena of `ExportedAlias(root, name, type, origin)`.
  Follow the checked type exports of each library root in source order
  ([part 5](05-generics.md#closed-aliases-of-a-library)). An application has none.
* Construct `TypeNames(program, entries)` with the selected entries.
  `selected(root)` identifies their roots. `alias(type)` returns the first
  selected alias in root then source order, or null. A second spelling
  denotes the same declaration. Emit companion aliases where supported.
* A class or interface keeps its declaration name. Qualify collisions
  by the source module path. Distinguish closed applications of the same
  declaration with their structural code. Never number public types by reach.
* A structural record, union, callable, tuple or sequence uses the selected
  alias when available. Otherwise use `Record_`, `Union_`, `Function_`,
  `Tuple_` or `Sequence_` followed by `code(type)`. Compute codes from the
  closed rows, independently of aliases, allocation numbers and traversal
  order. Include the classification, module and declaration for nominal
  identities, arguments, static value bits, ordered record names and types,
  callable inputs, passing modes, result and origins. Order union members
  by structural identity because their internal positions vary between builds.
* Use eight lower-case hexadecimal digits. Mix unsigned words using the
  shared pair operation. Encode text by Unicode scalar values with a terminator.
  Use a second independent word to extend both codes on a collision.
  `collided(type)` reports an extension. Report a public extension in the
  manifest. Never silently merge definitions with different identities.
* List the generated public types under `types` in the manifest alongside
  the function exports. Include the name, kind, constituent parts, origin
  when declared, other aliases, and enough information to find the native
  name. Follow public parts transitively. A private implementation detail
  alone never makes a type public.

The [C# boundary](https://github.com/tsoniclang/tsonic-csharp/blob/main/docs/design/lld/01-output.md#5-public-clr-signatures-for-030)
projects slices, read results, maps, sets, sequences, reference handles
and errors for CLR callers. The [Rust boundary](https://github.com/tsoniclang/tsonic-rust/blob/main/docs/design/lld/01-output.md#6-names)
exposes `library::types` and constructors for ordinary records.
[Mojo](https://github.com/tsoniclang/tsonic-mojo/blob/main/docs/design/lld/01-output.md)
reports public type names and their defining modules in the manifest.

Exercise two selections with an unrelated earlier export, a re-exported
alias, two aliases of one record, anonymous aggregates, instantiations and
module collisions. Check the generated names with a native caller.
