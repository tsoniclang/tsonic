# Tsonic frontend architecture

**Phase 1 · Frontend architecture.** The deliverable described here is a library that checks a project and returns its typed source. This is not a claim that the current compiler implements the design. Start with [the language](LANGUAGE.md); see [the evidence](AUDIT.md), [component contracts](LLD.md), [acceptance tests](TESTING.md) and [delivery order](PLAN.md).

## What is the product?

A programmer can ask one question: **what does this source program mean?** A successful answer includes the original files, written syntax, selected declarations, types and operations, conditional requirements, origin and ownership information, and ordered effects. Failure explains the responsible source use. A consumer is never asked to check the program again.

```text
              source project                      selected environment
          (files, roots or config)            (declarations, explicit facts)
                       |                                  |
             +---------v----------------------------------v---------+
             | Tsonic Host: request, admission and public outcome   |
             +------------------------------+-----------------------+
                                            |
             +------------------------------v-----------------------+
             | TSTS: ONE source program, ONE language per session   |
             |                                                      |
             |   resolve files <--> scan, parse and retain syntax   |
             |                         |                            |
             |               bind names and flow                    |
             |                         |                            |
             |         establish actual language declarations       |
             |                         |                            |
             |              +----------v----------+                 |
             |              | integrated checker  |                 |
             |              +----------+----------+                 |
             |     types / calls <---->|<----> static evaluation    |
             |     shape / kinds <---->|<----> access / obligations |
             |                         |                            |
             |      finish requirements, exits and diagnostics      |
             +-------------------------+----------------------------+
                                       |
                      +----------------+----------------+
                      |                                 |
             +--------v----------+            +---------v---------+
             | CheckedSource     |            | No usable program |
             | AST + typed uses  |            | Exact reason(s)   |
             +--------+----------+            +-------------------+
                      |
             ========== FRONTEND ENDS HERE ==========
                      |
             +--------+-------------+------------------+
             |                      |                  |
        JS target              CIL target           Other targets
         (first)                 (later)               (later)
```

The boxes inside the checker are collaborating decisions, **not** independent passes that each reinterpret the file. For example, the type of a call may require a static length, which may require checking another declaration. The checker answers in that context and owns the result.

## One owner per question

| Owner | Decides | Must not decide |
| --- | --- | --- |
| Project boundary (`tsonic`) | Named checking entry and source inputs/results shared with the TSTS language entry | A second admission or verdict, expression meaning, overloads, interpreting diagnostic text |
| Generated TSTS syntax and binding | Real files, tokens, node roles, scopes, alias targets and flow | Native type from a name or backend version |
| TSTS language implementation | Type formation, inference, operations, evaluation, origin and exit obligations; diagnostics at the deciding use | Storage layout, compiler invocation for another language |
| Language declarations | Which definition supplies a recognized intrinsic, operator, mode or kind | New semantics from structural resemblance, user-defined truth about an external API |
| Application/library | Algorithms, containers, concrete operators, checked function bodies | An exception to assignment or ownership rules |
| Environment supplied to checking | Exact declarations, external contracts, platform facts requested by the program | Compiler-host defaults, hidden decisions about source validity |
| Later backend | Represent checked behavior or identify an unsupported capability | Change source meaning, rerun overload resolution or turn a static obligation into a dynamic guard |

The Host is the public name for the TSTS source entry, not a service around it. Its job is **not** to repair a broad TypeScript type using metadata after the fact. Metadata describing an actual decision is valuable; metadata that competes with the checker is not. A declaration provider introduces symbols, not an alternative implementation of inference.

For example, [both references can already be marked as integers](AUDIT.md#a-correct-marker-can-accompany-the-wrong-selection) while the ordinary TypeScript checker still selects the first of two numerically identical overloads. A Tsonic caller must see the native distinction **during** selection. The existing compiler bootstrap checks ordinary TypeScript; its annotation tools are not a second way to check Tsonic.

The source environment supplies declarations that can stand behind their promises. An opaque `Function` is not evidence that an arbitrary argument list can be passed to it. A generator requiring a completion value cannot promise callers that they can always leave that value out. Fix such contradictions in the selected library contract, **not** by making method parameters less strict, skipping declaration checks or altering ordinary TypeScript.

### Guarantees across the boundary

1. **The checker establishes promises.** Selecting a signature is not enough: the actual body must meet each advertised contract. A test refines a value only while its evidence remains true. The same storage and call effects decide narrowing, access and exit obligations. Separate source guarantees from a future backend's evidence about native code; a binding cannot invent native optimization permissions.
2. **The program owns its state.** Readers identify original syntax and contextual decisions without exposing writable compiler objects. Consumers with the same handle in the same program observe the same answer in any order. An immutable view is not a copied tree.
3. **The cost of analysis is bounded.** Repeated calls and recursive links do not generate unbounded paths of effects. An exhausted checker limit is incomplete work, not a source error. No consumer receives a partial program or retries with weaker checks.
4. **Responsibilities survive a change of control.** Binding a module does not install its values. A callee can change what the caller's slot depends on even when it throws. A suspended operation can still own a resource. Record these facts at the originating operation and its exits, not as a startup schedule, exception runtime or coroutine transform.

## The compiler we reuse

TSTS is generated from pinned TS-Go by generic GoToTS. Keep the scanner, recursive-descent parser, AST, module machinery, binder, ordinary type algebra and checker algorithms where their semantics apply. G0–G5 use existing syntax. No new grammar is required by the reviewed examples. A new grammar production would need a real unexpressible program and a new decision.

Tsonic shares the unmodified **syntax** of TypeScript. Parsing a file never requires knowing which names denote language operations. A type application `F<T>` or a test `is<Box<_>>(value)` has the ordinary parse; its meaning belongs to the selected checker. A source need not type-check or emit correctly under stock `tsc`.

The **language is selected before project construction**, not by inspecting imports, trying TypeScript first, or choosing an emitter. The TSTS distribution needs ordinary TypeScript for the compiler's own build, SDK clients and upstream differential tests. That is a different input language, not a Tsonic compatibility mode. One compiler source lineage, one generated program implementation, one session per request. Only the Tsonic entry is reachable from Host. No second pass through the ordinary TypeScript service on success or failure.

Use a narrow, pinned change to the **input** of generation for the checker records and decision sites that cannot be expressed with existing callable replacements. Author the language algorithms in TypeScript in TSTS. This is a maintained compiler change, not a claim that downstream plugins suffice. The [integration contract](LLD.md#2-compiler-integration) specifies the first feasibility test and how upstream changes are admitted. No manual edits to generated artifacts, upstream worktrees or translator-specific language knowledge.

## Why the boundary must be here

```ts
import { int32 } from "@tsonic/types";
import type { float64 } from "@tsonic/types";

function identity<T>(value: T): T { return value; }
declare function choose(value: float64): "real";
declare function choose(value: int32): "integer";
const tag = choose(identity(int32(42))); // "integer"
```

Overload resolution needs the actual argument domain **before** it can choose a declaration. These are external signatures, not instructions to generate a runtime test. The second overload wins despite being written last. An alias for `number` loses the distinction before selection.

The first test therefore uses an operation whose result itself needs no implementation promise:

```ts
import { int32 } from "@tsonic/types";
function identity<T>(value: T): T { return value; }
const a = int32(42);
const b = identity(a);
const c = b + 1;
```

The same native type participates in conversion, generic substitution, contextual typing of `1` and addition. A local function named `int32` returning text does not select conversion. A call using it is checked by its own contract. Separate overload tests use two independently bound declarations and both declaration orders.

**Before switching Host**, also inspect the same original expression under several applications:

```ts
function relay<T>(input: T): T { return identity(input); }
const integer = relay(int32(7));
const real = relay(7);
```

Use the `identity` definition above. There is **one** inner call. Its open parameter is `T`; its applied parameter is `int32` in the first context and binary64 in the second (an inferred literal may retain further precision). Observe all three through the public reader, in either order. The identity declaration is the same; its substitutions are not. Inspecting just the two outer calls proves too little. The generic bodies require ordinary copyable inputs under G1.

A second example exposes why a node alone is not a checked answer. G2's `write(pair[field.name])` has one written call but two selected declarations as the field changes. A result must preserve the original call and both contexts, not clone two ASTs or overwrite a single node annotation. The same principle handles an open `F<T>` and its completed applications.

Before changing Host, also test two interactions that scalar inference cannot settle. A type-driven branch cannot justify itself by changing the effects on which its choice depends. And a view redirected by a call can still refer to a different owner after that call fails. [Plan section 2](PLAN.md#interaction-before-host-transition) makes both part of the same implementation path, not prototype analyzers.

## Backend boundary

A driver outside source checking takes an **accepted** program, a named destination and output settings, and requests artifacts or diagnostics. There is no requirement for a runtime plugin registry or serialized file. The input is the typed reader in the LLD. An output writer may construct a private target tree or instructions; it cannot publish those as the input to another backend.

**Build JavaScript first.** The [first end-to-end proof](PLAN.md#javascript-target-extraction) runs a Tsonic program as JavaScript and checks its observable behavior against the source decisions. JavaScript has no privileged access to the compiler. Only after this proof do we start other destinations. For example, a CIL target would consume the same checked program directly, never the JS output or JS-specific decisions.

- Source-visible facts, such as native width or a specific imported declaration, are chosen **before** checking. Different facts may change the answer. Output switches, including JS syntax level and a target's overflow defaults, cannot. Reuse a result only with the same source-visible environment.
- **JavaScript is a target, not a frontend phase.** Extract the applicable JavaScript lowering, transforms, helpers, source mapping and printing behind the same checked-program boundary as other targets. The driver selects the target explicitly. First implement each selected Tsonic operation, then reuse the existing machinery where it preserves that meaning. For example, `int8(100) + 100` must produce −56, not 200. Never call the ordinary TS emitter on unchecked or type-erased Tsonic input. TypeScript declarations are a separate optional artifact, not a contract for imported specializations.
- **Building the compiler is different from emitting a user's program.** Keep ordinary TS emission working for stock TSTS, its bootstrap and upstream comparisons. Share applicable implementation rather than copying a printer or making the compiler depend on its future Tsonic target. Neither Node as the current host nor the use of JS to build TSTS selects a user target.
- The later .NET target emits CIL (Common Intermediate Language) directly. It must implement constructor applications using checked substitutions, not assume the runtime supports higher kinds. Its owner is responsible for metadata, exception regions, closure conversion and suspension representation. No route through C# or JavaScript.
- No frontend outputs JS to feed another target, performs a state-machine transformation, emulates a runtime or chooses a GPU model. The compiler running on Node is unrelated to whether the user's program targets JS.

The [workspace policy](workspace-agent-policy.md) currently authorizes source projects. Considering a non-source destination here does **not** authorize emitting binaries or changing that policy. Decide that separately before any such work.

## What we will not build

No universal executable IR, AST copy, language plugin bus, proof calculus, generic effect language, host-language evaluator, standalone type reconciliation engine, second compiler for errors, persistent specialization database or frontend target registry. Analysis over the actual AST and control flow is required, including obligations on exceptional exits. That is not permission to construct a second instruction graph.

Acceptance is an independent caller inspecting the typed source, not a successful backend build. That is the acceptance boundary for the [frontend plan](PLAN.md#4-frontend-acceptance). Its later milestones do not add obligations to the frontend.
