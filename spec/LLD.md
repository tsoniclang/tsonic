# Frontend low-level design

**Implementation contract.** Read [HLD](HLD.md) and [language rules](LANGUAGE.md) first. [Audit](AUDIT.md) describes what exists. Names below describe responsibilities and required types, not already shipped APIs. [Checker decisions](CHECKER.md) specifies how the operations work. No parser, backend, VM, cache service or language server is a prerequisite to write from scratch.

## 1. Public boundary

There is one Tsonic entry: `@tsonic/host` exports `checkSource(project: SourceProject): CheckResult` and the public input/result types. No custom checker, untyped options dictionary, emitter setting, AST injection, plugin array or suppression list. Keep named exports, strict ESM and explicit `.js` imports. All cross-package dependencies use published types, never TSTS internals or a generated directory.

### Request and environment

- `SourceProject` is a closed union. Common: absolute working directory, explicit case policy, read-only file map of absolute paths to text, selected source environment. `roots` supplies ordered roots, `config` supplies one absolute project file present in that map. No second selection channel. Preserve a deliberately empty list. A missing entry config, invalid shape or duplicate canonical file is an invalid request. A well-formed request for a missing source, missing dependency of the supplied config or an invalid option is diagnosed against the project. Capture inputs once; later caller mutation cannot change the meaning of a result.
- The environment is typed data: the selected language declaration bundle, other selected libraries and their exact files, package resolution conditions and permitted external contracts/facts. TSTS owns its language declarations. An application cannot make a new intrinsic by supplying its own bundle. Select a known bundle identity, not inline operation definitions. Host may supply an empty platform environment. The standard bundle and version are compilation inputs, not the compiler machine's ambient packages.
- Config selects files, references, resolution inputs and libraries, not another language or output policy. Use the actual config parser for inheritance, relative paths, include/exclude, root ordering and cycles against the same file map. At each referenced project apply the same rules. Distinguish an empty selection from a missing one. Unowned package imports use ordinary resolution under explicit source conditions. No dependence on the output extension or installed JS runtime. Resolve each import with its actual containing file, use mode, package ID/version/subpath and declaration identity. Check implementations as source where required; no build-mode redirection to stale emitted files.
- Lock strict source checks on. Allow explicit settings equivalent to the fixed rules; reject attempts to disable checking or skip declarations, include unchecked JS, suppress errors or select output-only options, including through inherited inputs. Do not silently ignore an output setting or switch to a convenient `ESNext` preset. Reject source suppression directives as directives at their actual spans, not text appearing in strings. Code in a definition cannot avoid checking merely because no caller reaches it.
- Provider inputs are sealed at their real trust boundary. A provider can own resolution for its specified modules. A conflict, contradictory document, crossed role, bad signature or missing required owner is an error before use, not a failed lookup followed by a physical fallback. Verify selected definitions when bound. Providers supply typed declarations and explicit guarantees, not arbitrary checker callbacks or the power to authorize casts.
- A platform request names its actual operation, resolved type, field or overload, substitutions and environment. Examples: native integer width, decimal format, an offset, or whether a foreign argument can be retained through a specified exit. Absent, supplied zero and inapplicable are distinct. Demand only the fact a selected use requires. Never derive it from a build flag, the name of the machine or observed runtime behavior.

### Effective options and declaration inputs

| Input | Decision owner and observable result |
| --- | --- |
| Roots or configuration chain | Project reader. Resolve names against the file that declares each path. Preserve exact spelling and base directories. A supplied-but-missing config file is an invalid request; missing files referenced *by* an admitted config are project diagnostics. |
| Source grammar and module identity | Language profile, not emitter. Use the pinned syntax, authored import/export and explicit module identity; resolve modern package exports/imports using the containing file's declared conditions. A dependency that would resolve differently under two incompatible conditions needs one selected input; never try both until one type-checks. |
| Type safety | Fixed strict profile including strict null and function checking, exact optional properties, definite initialization and no implicit unchecked types. A strict switch alone does not enforce G0–G5. Reject bypasses before directive-based filtering. A missing optional member remains different from permission to write it. |
| Libraries and foreign metadata | Explicit declaration selection, transitive references and named provider ownership. No default library inferred from JS target version. Only the actual environment establishes compiler-recognized definitions. Imported source participates under the same rules. |
| Output and build | Neither root accepts JS target/module writer, decorator emission, helper, declaration writer, incremental output or target-project settings as source inputs. Reject unknown settings with their owning source location. Do not represent “source only” by passing `noEmit` to the ordinary compiler. |

Validate a fact where the information to check it first exists:

1. **Host** checks the shape of the request, not the meaning of a declaration. A negative formal index is not a position.
2. **TSTS binding** checks supplied claims against the actual bound declaration and overload, even if the only call is inactive. Formal indices count declared positions, never spread elements or printed names. The receiver is distinct. A well-formed index beyond the last formal, an equal-shaped peer or an impossible mode is a binding diagnostic. For completion, match the actual result origin, terminal operation and exits.
3. **TSTS at the use** substitutes the selected generic inputs and asks only for guarantees the operation needs. An omitted retention guarantee does not invalidate a binding. An inactive call requires none. Missing evidence blocks a use that needs it; known retention beyond the actual lifetime rejects the use. The checker does not consult a foreign runtime.

### Outcome

| Discriminant | Payload and producer |
| --- | --- |
| `invalid-request` | Offending request field and structural reason. Host, before program construction. |
| `rejected` | Original source/configuration diagnostics, including any binding/provider errors. No usable program. |
| `blocked` | Named missing required environment fact, unsupported implementation or resource limit, with the deciding use and request chain. No usable program. Not an assertion that the program is ill-typed. |
| `accepted` | The exact TSTS checked Tsonic program, including non-error diagnostics. No projection that drops the semantic reader. |

Malformed data and expected failures use these results, not exceptions. No public partial success. An internal invariant violation or broken compiler installation is a compiler failure, never a source verdict. If checking stops incomplete, return `blocked` with earlier authentic diagnostics; do not claim a complete diagnostic set. A fully determined source error is `rejected`. Preserve original severity, code, source file, UTF-16 half-open range, related sites, chain and deterministic ordering. A configuration diagnostic may lack a file. One origin reports an error once; propagating failure through several queries must not create new emissions. Do not coalesce distinct equal messages by text. Wrong-program query inputs are invalid consumer usage, not new source errors.

### Completion and diagnostic identity

Distinguish **why** a decision stopped at its producer. A definite contradiction (including an unsatisfied source promise) is a source diagnostic. A missing required platform fact, an unimplemented required capability and a compiler limit are separate reasons for `blocked`. Missing required source declarations and malformed binding claims are not requests to guess a platform fact. If a required check is incomplete, the overall result is blocked even when an independent earlier error was settled. Keep that error. A failed speculative candidate cannot publish a diagnostic as though it won; inability to finish comparing candidates cannot authorize a different winner.

Apply the distinction to **inherited** limits as well as G2. For example, finite template union expansion, type instantiation, relation depth and control-flow capacity can hit limits before reaching a conclusion. At each deciding operation propagate a typed stop with its kind, subject, site and dependency chain before recovery supplies an error type, a weakened flow fact or an apparent success. A proved cyclic demand and an exhausted depth allowance are different. Do not turn every recursion diagnostic into a limit. The compiler's own emergency process failure is not a checked stop. Preserve ordinary TS behavior in its own session.

An origin is the issuing rule, subject, committed use or declaration context and the actual deciding violation. Two iterations of the same `unroll` body may fail at one span for different fields. Preserve both identities and context chains before any ordinary diagnostic collection or final sorting that could merge them. Repeated propagation of a single declaration error preserves one origin. Order independent reports by canonical source path, span and source rule, with stable declaration, substitution and expansion order for ties, never object address or query timing. Program-wide issues without files precede file issues. Keep the primary/related chain intact. No message matching or diagnostic-code filter in Host.

### Module boundaries

| Owner | Allowed direct dependencies and output |
| --- | --- |
| `tsonic/src/index.ts` | Re-export entry and named request/result types only. |
| `src/project/request.ts` | Explicit input validation and preparation. SDK types only. Pass the typed environment without interpreting declarations. |
| `src/check.ts` | Prepared project → TSTS's `checkTsonicProject` once → public result. No syntax or checker algorithm. |
| `src/project/outcome.ts` | Discriminate outcomes without recomputing validity. Reuse the SDK result where no mapping is necessary; remove the module if it only aliases a type. |
| `tsts/assembly/sdk` | Project construction, actual parser/binder/checker integration, program-owned views and publication. No Host dependency. |
| `tsts/assembly/language` | Named TypeScript owners in [Checker](CHECKER.md). Use generated typed checker services and source declarations, not SDK publication or command-line machinery. |
| `tsts` source preparation | Pinned compiler inputs, selected integration edits, normal generic GoToTS generation, independent stock baseline. No target policy. |
| Output driver | After frontend acceptance: pass the checked program and explicit output request to the selected target. No dependency on the driver in the checker, SDK source entry or Host. Never dispatch a failed or blocked program. |
| JavaScript target (first) | Consume only the same checked reader and destination inputs available to other targets. Own JS lowering, output transforms, helpers, writing and source maps. No Tsonic entry through ordinary `transpileModule` or TS `Emit`. Shared writer code cannot call back into the ordinary checker to reinterpret source. |

A module can have several files divided by semantic responsibility. Do not create a runtime layer for each row, a catch-all context, or interfaces for unimplemented backends. The [delivery plan](PLAN.md) maps the exact private families and tests being replaced.

## 2. Compiler integration

### Decision: maintain a small input change, not a postcheck plugin

Use one upstream pin. Add the structural changes **before** GoToTS, in TSTS's own input preparation. Keep substantive language rules in TypeScript. Neither the upstream checkout nor generated GoToTS output is an editable product source. This is an explicit maintenance cost: it is not a zero-diff upstream plugin.

| Alternative | Deciding case |
| --- | --- |
| Ordinary SDK `analyzeSource` or a table of narrower answers | Runs after overload selection and after rejection of `F<T>`; cannot make either sound. |
| New checker pool | Still consumes concrete checker records, does not fix pre-check config, resolution or binding. |
| Only `@go` / `@goFile` replacements | They select bodies, not checker record layout or new program inputs. Do not mis-certify language changes as equivalent optimizations. |
| Copy entire compiler or checker package into Host | Duplicates type and ownership authority and disconnects the upstream update path. |
| Edit generated TS or match a code string after translation | Not an input to replay, not guaranteed to target the right declaration or complete all uses. |

### What belongs on each side

1. **TSTS-owned input change.** Maintain a reviewable source diff against the exact selected Go files plus explicitly owned, typed declarations where needed. It contains only the integration points: project language selection, semantic record variants, typed operations on existing compiler identities, context-sensitive cache participation and direct calls at deciding sites. A change affecting scope must land in scope resolution, not in an expression callback. Keep source edits small at their owners; no copy of a 30,000-line checker. Do not use a script searching for the first matching substring.
2. **Static connection.** The assembly SDK already supplies a typed module resolver to `ProgramFactories`. Introduce the corresponding **internal**, fixed language operations needed at the program/checker boundary, not a public extensibility API. Express dependency direction in the source packages: options needed while loading cannot import the checker. Bind early rules through program configuration, checker operations through checker construction. No reverse package import cycle. Use concrete generated types for nodes, symbols, signatures and checker-owned results. Language types travel inside those results, not as guessed node properties. Use named accessors for private compiler operations the algorithms actually require.
3. **One selection per program.** The normal TS command, SDK and compiler bootstrap keep their ordinary TS semantics. The Tsonic entry installs the complete Tsonic rule set before loading the first file. It cannot accept a caller-supplied strategy. Missing required operations are an assembly failure. No retry as TS, no “if custom diagnosis then ask upstream”, no dynamic string dispatch, no global language switch. A declaration file in the program does not start another checker. Share common calculations; do not clone every function merely to branch on language.
4. **TSTS TypeScript modules.** Author scalar decisions, substitution rules, evaluation and ownership in typed modules integrated into the compiler build. Their dependencies must be part of the actual build closure, including any compiler routine used only by the language. GoToTS selects a live Go graph before SDK assembly: declaration-only availability is insufficient. Use real typed edges on the selected program path. Prove private services survive generation, typecheck and executable sealing. No fake calls, dead keepalive roots, opaque host objects, dynamic lookups, mutations of generated prototypes or hand-printed ABI. A native reference to a function is not a runtime registry.
5. **Single answer.** Existing checker decisions that do not change remain authoritative. If a rule changes, resolve that source case once at the deciding site. Type, overload, diagnostic and public query read the same answer. The stock TS behavior must not first issue or cache the answer for that Tsonic case. Do not run an embedded ordinary checker on a transformed project.

### Runtime and declaration boundaries

The distribution has two roots. Stage the language implementation for the executable reached by `sdk/index.js`. Keep the transitive **public declaration** sources of `sdk/api.ts` under `assembly/sdk`. Public contracts describe the observations and opaque references, never the checker implementation. Where both sides need the same closed value definition, define it once in a dependency-free contract file there; a type-only dependency on that leaf grants no SDK operation. No public re-export of a sibling implementation or generated compiler private type, including via inferred return types. The dependency from an algorithm to SDK publication remains forbidden.

Exercise both the bundled implementation and a separately compiled client of the installed package. A successful declaration emit that moves the public entry, includes implementation sources or breaks seed installation is a build failure. Do not relocate outputs after the fact. See the [packaging control](AUDIT.md#keeping-a-checked-answer-stable).

### Input integrity and upgrade

- Start from the exact gitlinks, build tags, module closure, standard libraries, generator and bootstrap identities. Keep the pinned Microsoft source and native comparison executable pristine. Account for the compiler's native printer protocol independently of the source language.
- In the existing TSTS guarded snapshot transaction, apply only the reviewed source inputs to a disposable compiler module before translation. Require the declared base revision and preimage of every affected file. No fuzzy or three-way application, line searches or live checkout modifications. Check effective files and Go module closure, including new files and symbol changes, **before** sealing the effective source digest. Existing `selectGoSourceFiles` expects upstream tracked files; do not misclassify owned additions as upstream. Bind both provenances to the same transaction.
- One effective compiler source goes to GoToTS. Build-time authority, `gotots.json` execution and implementation digests, callable locks, source snapshot verification, SDK assembly, minification and replay all have to agree on it. Never verify pristine bytes then translate different bytes. Existing optimizations retain their own reviewed domains. A widened value or changed use invalidates a dependent optimization even if its callable name has not changed. Stock TS comparisons continue against the **pristine** pin, not a new expected output produced by our compiler.
- Advance a pin by comparing the old and new decisions in [Audit](AUDIT.md): scope, grammar, options and diagnostics, type kinds and flags, relation fast paths, selected overloads and substitution, control flow, declaration/provider identity, SDK queries, JS and declaration output. Reapply the design to the new source, not offsets. Review new sibling callers including caches. Refresh locks deliberately after verifying the selection, never on an ordinary build. Replay from clean inputs, run independent TS and Tsonic tests and repeat with the generated SDK as bootstrap. Do not require Legacy or a backend for source acceptance.
- **First vertical feasibility gate:** one real imported `int32` type and conversion must survive identity, a competing overload and a binary expression via the public SDK. Also require the [relay example](HLD.md#why-the-boundary-must-be-here): one inner call, its open definition and two concrete applications with independent answers. Repeat in reverse read order, including invalid copied and crossed requests, and show the original answers did not change. Demonstrate both languages alternately in one process, clean independent generation, no callback or cache cross-talk and unchanged stock diagnostics/emit. Mutate a source preimage and a required callable independently: both must stop the build. The new structural seam is a design decision, **not verified support in today's build**. If it cannot be represented by the pinned tools, stop at that owner and review the evidence. Never ship a brand, second compiler or postcheck surrogate.

### Concrete change map for the first frontend check

| Point on the current route | Required replacement in the effective input or TSTS assembly | Check before proceeding |
| --- | --- | --- |
| `assembly/sdk/index.ts`, `project.ts` and `compiler/program.go` | A dedicated `checkTsonicProject` library entry supplies the typed source policy before option defaults, binding or pooling. The policy belongs to the program and is propagated to every checker it creates. | Alternate two source environments in one process. No mutable process default. Supplying output options cannot change a binding. |
| `compiler/checkerpool.go`, `checker/types.go`, `checker/checker.go` | Carry the program's selection into checker construction. Add native kinds to the actual type classifier and intern by domain within that checker; provide typed construction and lookup to the TS rule implementation. | Original TS kinds and type ordering stay sound. A native type isn't a memberless TS object, branded intersection or spare number flag. |
| `checkExpressionWorker`, `getTypeFromTypeReference`, `getTypeFromLiteralTypeNode` | Resolve selected primitive references, written literals and conversions before ordinary numeric conversion or type-node caching. Apply the same decision to expression and type positions. | Adjacent wide values remain distinct. Type and value homonyms do not acquire each other's roles. |
| `inferTypes`, `instantiateTypeWorker`, `isTypeRelatedTo`, `chooseOverload` and `checkBinaryLikeExpression` | Supply native-aware substitution, relation, ranking and result rules before broad-domain or identity shortcuts. Keep ordinary structural rules for ordinary constituents. | Identity through a generic function, two orders of real overloads and a mixed-domain rejection; direct and aliased reads agree. |
| `assembly/sdk/references.ts`, `syntax.ts`, `checker.ts`, `type-shape.ts`, `calls.ts` and public contracts | Issue opaque handles. Read the real selected types and declarations in the use's owning context, not a node-only cache. | The programmatic consumer obtains distinct applied answers without spelling recognition, querying another project or invoking an emitter. No handle edit can affect an answer. |
| `scripts/target.mjs`, assembly source inventory and SDK declarations | Include the owned `assembly/language` TS sources alongside SDK sources in the same sealed build. Bind to actual generated declarations and prove typed dependencies survive Go selection. | Remove one required helper edge, then omit one required TS source independently. Both must stop. Merely compiling a declaration or passing a local import is insufficient. |

This is not a list of methods to override wholesale. Follow all consumers of each affected type category as described in [Checker](CHECKER.md#3-native-types-and-inference). For a new helper, prove that the actual selected command graph retains it and the SDK can call it using generated types. Test the SDK bootstrapping the new compiler as ordinary TypeScript; do not require the compiler being built to provide its own first-stage language services.

## 3. One program, many checked uses

The AST is owned by the original program. A binding knows the declaration(s) it refers to; aliases preserve the authored route. A semantic use is more specific than a node. Define the following logical identities; no wire or second index is required.

| Identity | Exact components | Not a substitute |
| --- | --- | --- |
| Program | Unique session; fixed language, files, libraries, options and environment | Path, text hash or a prior compilation |
| Declaration | Actual program symbol, namespace, declaring node and selected signature/member where applicable | Printed name, containing type alone or merged symbol alone |
| Specialization | Selected declaration + admitted signature/entry + enclosing substitutions + ordered typed arguments, including constructor identity, exact values carried by types and any observable declaration order | Result type or a printed argument list |
| Use | Original node + semantic role + owning specialization or open definition + enclosing selected static arms/iteration path | Node alone, source coordinate, dynamic loop trip or allocation ID |
| Flow observation | Use + relevant read/write, supplied/default branch, handoff, normal, failure, suspension or resume boundary and pending exit through shared cleanup | Last visited type of the variable |

Contexts denote **source decisions**, not runtime invocation identities. No unbounded stack of runtime callers in a key. Repeated uses of a specialization can share a checked definition. The call site, actual arguments, access origins and pending ownership still belong to each call. Contextual candidate checking is speculative; do not intern a losing result as a final use. A second `unroll` step is distinct even if two fields have the same type. A normal loop has one written body and flow joins, not one fact per hypothetical execution.

An advertised entry identifies the promises being verified. It is **not** a runtime argument, a test of which overload won or permission to choose a different operation for indistinguishable inputs. The common implementation selects operations from facts actually available there. For overlapping entries, require one executable interpretation at each common use that satisfies all applicable promises. Keep genuinely different substitutions and source-visible static choices distinct.

### Checked reader

Share the SDK's syntax and lookup implementations, not the ordinary TypeScript program as a whole. Today `SourceLookup.getSourceFileQueries` also exposes a checker taking a node without its application context. Separate the common file and syntax queries from that language-dependent operation at the existing SDK owner. The Tsonic per-file reader must obey the **same contextual rules** as the program reader. A client cannot bypass them by obtaining the file first. Do not intersect the ordinary `CheckedSourceProgram` with an extra facts object.

The ordinary `checkProject` route retains its own extension clients, including the compiler bootstrap. The Tsonic input has no extension registration and its result has no plugin fact lookup, extension diagnostics or unchecked variant. Resolve authorized provider declarations before checking; never invoke a postcheck marker producer to decide a Tsonic operation. Preserve stock behavior under its own entry, not via a mode flag in Host. See the [measured distinction](AUDIT.md#a-correct-marker-can-accompany-the-wrong-selection).

Expose direct typed reads over the accepted program. Preserve actual syntax APIs and file lookup, ordered roots and participating files, resolved module/package and provider document access, per-file binding, type-shape and flow queries. A consumer starts at the program or a checked definition and follows only contexts the program issued. The following describes required query **relationships**; use an existing query where it already supplies exactly this answer.

| Question | Result and required content |
| --- | --- |
| What was written? | Actual node, file, ranges, ordered child slots, raw literal text and source declarations. Caches are session-scoped. |
| What uses belong here? | Ordered checked contexts for that definition/use, including the open application where applicable. A single-context request cannot silently pick the first of several. |
| What does it denote? | Exact selected symbol, declaration(s), alias chain, type/value role, written application and normalized checker type under that use. |
| Which operation? | A closed operation case: built-in domain, conversion, invocation, construction, type test, operator, read, write, access request, transfer, static request, quotation or control decision. Carry the resolved signature where there is one, substitutions, receiver, evaluation and source-argument correspondence, result and failure behavior. |
| What is conditional? | For an open use, the checked predicate, parameter dependencies and conditional result/requirement. For a concrete choice, selected arm and bodies, and inactive syntax with the reason. A runtime test is not static selection. |
| What can be accessed? | The place, access role, mode, initialization, possible origins and relevant lifetime, exit and cleanup obligations. Never a storage layout. |
| What does a caller know? | Definition and effective call contract, including admitted entry, inputs, guarded requirements, result, effects, refinements for each exit and escape guarantees. Exported and local views use the same checked definition. The contract survives a type query on the callable. |
| Which value is now in my slot? | On each exit, definite or conditional installation, actual destination path and possible origins/permissions of any installed dependent value, including surviving exceptional writes. A call returning an operation has its own immediate slot state; the operation's later completion cannot replace that observation. |
| What can resume? | Delivered inputs, entered scopes, retained accesses and responsible value, yields, advances, closes and completions. Distinguish terminal from nonterminal outcomes per exit, single from repeatable delivery, and remaining obligations after each transfer. |
| Which initializer may read what? | Actual live dependencies and declaration availability, required preceding completions and installations, reads at calls, suspension and failure. No backend schedule. |
| What survives interruption? | Actual handoff, initialized or pending components, installed output positions, exit through cleanup, ordered release responsibilities and typed failure cause with its handler or escape. These are obligations, not a recorded runtime history. |

Use closed, discriminated records, named enums and actual compiler handles. These example type equations specify invariants, not new syntax for users:

```text
Argument     = Type(checkedType) | Constructor(declarationOrParameter, arity)
ValueDemand  = Exact(domain, value) | Symbolic(parameterOrStaticUse, domain)
Answer<T>    = Resolved(T) | Conditional(inputs, expressionOfT, obligations)
             | Inactive(selectedChoice) | NotApplicable
Selection    = Builtin(operation, domain) | Declared(declaration, signature, arguments)
Access       = Read(place) | Write(place) | Initialize(place)
             | Shared(origin) | Exclusive(origin) | Transfer(source)
Exit         = Normal | Failure(cause, destination) | Return | Break(destination) | Continue(destination)
```

Use `Argument` by actual slot. A value-dependent ordinary type parameter is still a type parameter. `ValueDemand` is the answer **derived from** the checked type at a use needing a singleton, not a competing argument or a second supplied value. A broad argument can satisfy an ordinary constraint with no such demand. A required concrete use must produce `Exact` or prevent acceptance; a guarded use can be inactive. A selected generic declaration retains its arguments even when type aliases erase them.

Distinguish a symbolic dependency from an inactive branch. `NotApplicable` is legal only where the query role does not exist. No `missing` or `error` case on an accepted required answer. Omission is a specific argument role, not an absent fact. Suspension is an observation across a live continuation, not scope exit. Break/continue and caught failure retain the actual destination.

Return read-only handles from the issuing program. The public type cannot admit arbitrary payloads, dictionary keys, fabricated contexts or guessed IDs. A structural copy, same-path other session, synthetic printer node, unrelated specialization or matching-looking declaration cannot authorize a query. A compiler-internal operation record may be viewed through queries but must not be mirrored in a Host side table. No query following acceptance can change validity, start a required specialization or create a new diagnostic. Laziness is allowed for formatting and derivable views only.

### Integrity of public reads

The SDK owns the reference mechanism. Publish one opaque token per exposed entity within its issuing program, lazily and stably. A source file used as a node has one identity. Use the existing scope to correlate the token and actual entity privately in the owning session. Check membership, family and the requested relationship, including the use's actual node and context. Neither a copied token nor a token from another program can grant access. Preserve the existing one-way authority from a checked tree to an authorized output reader, never back into the checker.

The token has **no compiler fields**. Do not publish a mutable record, a location pointing into it, a public backing collection or a field pretending to be read-only. TypeScript `readonly` is not a protection against a writable structural alias. A property a client adds to a token has no authority. Expose file classification solely via `ast.isDeclarationFile(file)`. Expose other mutable internals through typed reads of values or opaque references, not public links into the record. Caller mutation of a returned list or view cannot affect a later observation. No graph copy, per-call token recreation, runtime freezing, reflective check or weak-reference behavior needed for correctness. Bound the lifetime of the private associations to that of the program.

Distinguish two questions in that one private association: **is this public reference issued here?** and **is this internal file a member of this program?** The latter is needed after following a module specifier to its containing file. Test the established internal membership before resolving; never mint authority to make a check pass, or admit a raw compiler location on a public route. File, node, parent, import resolution and per-file queries for one source must converge on the same reference. Publishing a diagnostic location cannot add an unrelated file to the checked roots. Keep any output factory's own synthetic identities out of the checked reference set.

Migrate the shared SDK reference owner and its readers together. Retire direct `SourceFile.IsDeclarationFile` from the public declaration and all owned consumers, including pinned compiler-build readers in TypeScript lowering and target-API navigation. Those consumers can use the existing reader; verify the bootstrap SDK actually provides it. Use normal reviewed source revisions and pins, not edits to installed outputs, a second flag or a compatibility accessor. This is a compiler build dependency, not authorization to implement a Tsonic backend.

### Where the answers live

- **Type nodes:** `getTypeFromTypeReference` currently remembers one resolved type on the node. Cache the open definition there where valid. For a substituted result use that definition's existing instantiation owner, qualified by the actual inputs. Do not overwrite the open type. The same distinction applies to aliases, fresh literal types, contextual expression caches and resolved call signatures.
- **Calls and results:** follow `checkExpressionCachedEx`, `getResolvedSignature`, `getSignatureInstantiationWithoutFillingInTypeArguments`, `getReturnTypeOfSignature` and `getTypeFromTypeQueryNode` through the actual SDK readers. Reusing a cached open return via ordinary substitution is sound only if it retains the selected static branch and result computation. Use the real typed inputs wherever results can differ. A type-only signature key cannot stand in for a declaration-dependent choice or an ordered field application. Review the TSTS `checker-keys.ts` equivalents with their Go owners. Do not add another cache to repair a stale first one.
- **Operations:** attach the committed selection at the source use in the owning context. A simple data read has no setter fields. A compound accessor update has distinct get and set selections, an evaluated receiver and, where present, key, operator, result role and order. The setter operand is the calculated value, not a fabricated call argument or a second evaluation of the right side.
- **Locations and exits:** record the observed source location, pending transfers, access origins, cleanup responsibility and affected exit only where relevant. A thrown supplied second argument has no callee exit. A throwing default runs after handoff and sees the callee's obligations. Forward output slots by actual origin; the failing boundary's formal positions determine rollback. Include source throw, implicit operation failure and rethrow as distinct causes. These are answers about different points of the same call, not separate calls.
- **Generic use:** the type query gives the denoted type. The application query gives the selected parameter, written type node if any and actual typed argument. Retain substitutions through a re-export even when the result drops an argument. Never report an inferred argument as an explicit syntax node.
- **Data lifetime:** source text and handles remain valid for the owning result. Derived views cannot retain a mutable candidate, speculative checker state or permission to change the program. Walk the existing syntax inventory, not the potentially recursive closure of every possible type. Publish only actually formed open and concrete contexts; no precomputation of every possible call.

### Example: what is *not* enough

For the call inside `unroll(fieldsof<RecordPair>())` with stored fields `id:uint64` and `label:string`, the file has one call node. In the first iteration the argument is the actual `id` access and the selected parameter is `uint64`. In the second it is `label` and the selected parameter is `string`. Each has the same source range and a distinct program-issued context. Their order follows the declaration even if another record is structurally equivalent. An empty record supplies no iterations, not a dummy argument. The query cannot return an arbitrary overload using only the call node.

## 4. End-to-end decision order

1. Validate input; select the language and environment before resolving the first root. Use the existing project service, file and config readers. Stop cleanly on incomplete inputs.
2. Load the selected files and references; retain the original syntax for every file. Bind scopes and ordinary flow, then authenticate the actual language declarations and imports before their first semantic use. Resolve cycles by declaration identity, not traversal order.
3. Check declaration formation, kinds and signatures including inactive syntax. Introduce typed conditions on open declarations. Follow [the checker algorithms](CHECKER.md) for recursive dependencies, initializer reads, static requests, effects and control flow. No body chosen on the basis of the eventual backend.
4. Close all selected uses and calls, including exceptional exits and exports. No required question may depend on future query order. Emit original diagnostics only from committed decisions. Program-wide failure precludes a consumable result; no partial imported success.
5. Present typed answers over that same tree. Host tests stop here. A future driver may separately ask a backend to consume the accepted result. A failed backend must not mutate or invalidate that result.

## 5. Consumer and resource discipline

Reads are synchronous and program-scoped. Keep source text, syntax and checker identities once. Reuse compiler interning and occurrence storage; contextual storage is needed only for decisions that vary. Never memoize a source fact against a global name, a worker-wide cache or the most recently checked instantiation. Discard failed speculative state. The current product is synchronous; no new scheduler, daemon, cross-build cache, binary schema or optimization infrastructure. Bound static work under G2. Stop and report a limit before exceeding it; compiler limits have no language meaning.

Maintain separate source diagnostics and implementation failures. Track original source use, selected declaration, decisive contract and shortest relevant dependency chain. When two independent violations exist preserve both; an earlier parser or binding error cannot be used as evidence of a later rule. For an internal crash, retain a reproducible request and investigate the component before retrying. No retry with fewer source constraints.
