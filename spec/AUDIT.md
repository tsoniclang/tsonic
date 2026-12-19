# Phase 1 · Where TypeScript ends and Tsonic begins

**Local baseline, 2026-12-19.** This is evidence for the [design](HLD.md), not a second normative specification. A path beginning with `internal/` is relative to the Microsoft module `tsts/vendor/typescript-go/tsc/`. Other paths are qualified by repository. Line numbers name the audited pin; follow the named functions on upgrade.

| Inspected source | Revision |
| --- | --- |
| Tsonic Host | `fa10a09979b2ce6efff678b651fa3777be6d4805` |
| TSTS | `838d198922a6952a7bc4f5a281099094f49f0721` |
| Microsoft compiler | `9cb19ed126c7a88004cb64ef52b2ecbf26f56b42` |
| GoToTS | `ed20136a1cbd06c7b42e87a7a89800ec4ca0d74f` |
| Compiler build target / runtime | `4e2595164f6e114c31ed2c9df58ea09fded91746` / `c8173ace6fc743c09b52f64611a43d5cd3907047` |

## Executed contrasts

Used existing local distributions, in memory, not a new build. Node 26.13.1; bounded single-process-group probes. A single TS file in a file map, explicit roots, case-sensitive paths, bundled ESNext declarations, `strict`, ESNext target and modules, bundler resolution, forced module detection, skipped library checking, no emit, unless varied. These are **ordinary TS controls**, not options proposed for Tsonic. SDK means `checkProject`. Host means `checkSource`. “Clean” means no error reported in this control, not a Tsonic verdict.

| Subject and exact change | Observed | Consequence for the design |
| --- | --- | --- |
| SDK: `export const n = 1n`; ES2019 → ES2020 | TS2737 → clean | A syntax-level emit restriction cannot deny a source integer. |
| SDK: `export const re = /(?<abc>x)/d`; ES2020 → ES2022 | TS1501 → clean | Version-dependent rescanning happens even without JS. Distinguish a source grammar error from runtime provider support. |
| SDK: `await Promise.resolve(1); export {};`; module ES2020 → ESNext | TS1378 → clean | Keep module scope, awaitability and suspension, not a JS module writer restriction. |
| SDK: default initializer shown below; ES2019 → ES2020 | TS2373, TS2454, TS2322 → clean | Target can change the **chosen binding**. Deleting diagnostics is not a fix. |
| SDK: `export const x = [0].at(0)`, fixed ES2019 target, lib ES2019 → ES2022 | TS2550 → clean | Changing actual declarations legitimately changes validity. Do not remove library selection along with target defaults. |
| SDK: exported anonymous subclass with private fields shown below; `declaration:false` → `true` | clean → two TS4094 | Even a no-emit request can run a declaration portability check. |
| Host: `class A { y=this.x; constructor(readonly x:number) {} }`; ES2019 → ES2022 | accepted → TS2729 | Choose field initialization order in the language. |
| Host: `class A { value=1 } class B extends A { value!:number; }`; ES2019 → ES2022 | accepted → TS2612 | A declaration and a runtime field installation must not be conflated. |
| SDK: `const z:undefined=null`; strict null checking on → off | TS2322 → clean | Neither permissive checking nor TS's two nullish states implement G1. |
| Host: `export const value:string=1`; add a preceding `// @ts-ignore`, `// @ts-expect-error` or `// @ts-nocheck` separately | TS2322 → accepted in all three cases. Project `noCheck:true` instead returned `checking-disabled`. | A global enabled bit cannot certify each file or statement. |
| Host: `export function f(x){return x}` with `strict:false`; `declare function f(a:any):any; const x:number=f("abc");` with strict on | Both accepted | Validate effective options and prohibit unchecked semantic escape at the use. |
| Host: replace `call` by `v.call=()=>3` on an instance of `class A { call(){return 2;} }` | Accepted | A method and a writable field of function type require different source answers. |

```ts
const x: { a: number } | undefined = { a: 1 };
function f(y = x?.a) { var x = { a: "s" }; return y; }
const z: number | undefined = f();
```

A separate control with `const x={a:1}`, `y=x.a` and `z:number` was clean at both targets. The optional-chain case goes through `binder/nameresolver.go:354–401`: `useOuterVariableScopeInParameter` consults `requiresScopeChangeWorker`, which accounts for temporaries that **would** be introduced when emitting older JS. The frontend must select the outer declaration regardless of those temporaries.

```ts
class Internal { private id = 1; }
export const data = class extends Internal { private key = 2; };
```

The TS4094 observation tests a declaration artifact, not the accessibility of a use of `data.key`. A real unauthorized access must still fail. An attempted independent CommonJS control using the removed `node10` resolution setting stopped at TS5108; it is **not** evidence for a generated-name collision.

## Why the checker must own the extensions

| Probe | Observed | Deciding boundary |
| --- | --- | --- |
| `type int32=number; type float64=number;`, overloads returning the strings `"integer"` and `"real"` respectively, typed `float64` argument required to return `"real"` | Integer overload first: TS2322. Reverse them: clean. | Same TS identity by the time `Checker.chooseOverload` runs. The original scalar must survive inference, not be attached later. |
| `function f<T>(x:T):T{return x} const a=f(9007199254740993); const b:9007199254740992=a;` | Clean | An ordinary weakly contextualized number follows binary64. This is **not a TS defect**. Use the original token before conversion in a native integer context. |
| [First JS target pair](TESTING.md#javascript-extraction-checks), ordinary TSTS `transpileModule`, ES2022, ESNext modules; load the emitted module in Node and call both functions with `100` | Both bodies were `return value + 100;`. Both returned `200`. G1 requires `-56` for `narrow` and `200` for `wide`. | Stock transpilation erases the type import without binding or selecting the native operation. This is a control, not a run of the Tsonic checker or JS target. |
| `type Twice<F extends TypeConstructor<1>,T>=F<F<T>>` with an ordinary arity alias and `Twice<Box,number>` | TS2315 twice and TS2314; `Box<Box<number>>` clean. The parser preserves both applications. | Kind is determined at the parameter and argument, before ordinary type-reference arity errors. |
| Ordinary declared `comptimeif(t:boolean):boolean`, false arm containing `const n:string=4` | Host TS2322 | This **should** remain a direct error under G2. It does not test skipping a nested specialization. Use both cases. |

### A correct marker can accompany the wrong selection

I used the installed TSTS SDK directly with two in-memory files. The dependency was `export type word = number;`. Here is the importing file:

```ts
import type { word } from "./base";
declare function choose(x: number): "number";
declare function choose(x: word): "word";
declare const input: word;
export const tag = choose(input);
```

Change only the order of the two signatures and whether `createSourceSemanticsExtension` classifies `./base`'s `word` export as signed 32-bit with base `number`. All four projects had zero compiler and extension diagnostics. I compared the selected signature's declaration with the two actual declarations, not just their printed types.

| Ordinary TS session | Observed facts on the two `word` references | `number` signature first | `word` signature first |
| --- | --- | --- | --- |
| No registration | No primitive registration | First declaration, `"number"` | First declaration, `"word"` |
| Registered | `int32` on both | First declaration, `"number"` | First declaration, `"word"` |

The stock checker is correct: both parameter types are the same TS type. This rules out a **late fact** as the source of Tsonic overload selection. It does not entitle a user alias to native status. In the Tsonic control, import the actual language `int32` under the name `word`. Its exact overload must then win in either order.

Trace: `assembly/sdk/index.ts:68–85` prepares the provider resolver before constructing the program, then runs diagnostics. Only later does `scope.complete` call `analyzeSource` (`extensions.ts:183–234`, `semantics.ts:98–205`). Early provider resolution and late primitive facts are different operations. The existing compiler-build driver in `tools/tsonic-typescript/packages/driver/src/target/extensions.ts:114` registers that extension; `packages/source-core/src/pointers/provider-return-evidence.ts:48` consumes marker facts. Removing all stock extensions would break a real client. Returning that ordinary program as Tsonic would leave the decision above unchanged.

### Storage versus assignment

**A writable property is not necessarily storage.** I also used Host with its existing ES2022/ESNext, bundler, strict and ES5 library test options on this exact line:

```ts
class C { field = 0; get prop():number{return this.field;} set prop(x:number){this.field=x;} } const c=new C(); c.field=1; c.prop=1;
```

Both assignments were accepted. `getResolvedStorageInfo` reported `writable:true` for both. For `c.field` the declaration and selected write were both [10,20). For `c.prop` the storage response pointed to the getter [21,58); the complete member selection identified the setter [59,92). See `tsts/assembly/sdk/checker.ts:65`. This is not a demand for another member lookup algorithm. Keep the selected write and distinguish assignment from obtaining an address. A real `readwriteref(c.field)` can designate a slot; `readwriteref(c.prop)` cannot.

## Accepted TypeScript is not sufficient evidence

These paired Host controls use ES2022, ESNext modules, bundler resolution, strict checking, exact optional properties and the ES5 library. They isolate what a consumer may conclude. They do **not** establish that TypeScript has a bug. In particular, method and constructor form matter even with strict checking.

| Test and control | Observed today | Producer → consumer to review |
| --- | --- | --- |
| `flag(number):true` and `flag(string):false` with a shared Boolean body always returning false; assign `flag(1)` to `true`. Remove the signatures. | Accepted → TS2322 | `checker/checker.go:3786–3793,4177` compares signatures, including return compatibility in either direction; a caller can then use the overload's more specific result. G0 must check each promise against actual implementation exits. |
| G0's `nonempty`: on false, return the argument as `undefined`. Replace `x is string` with `boolean`. Also try an empty `asserts x is number` function, then return the originally unknown argument as a number. | Accepted → TS2322. The assertion case is accepted; returning the unknown without it fails TS2322. | `checker/checker.go:3168`, `relater.go:2087` and `flow.go:288,460,878`. The declared claim is consumed on subsequent paths. An empty string defeats the negative claim even when every true result is honest. |
| Assign a text-only `put` method to a sink admitting text or numbers, then pass 2. Repeat as a function-valued property. Assign a class with a text-only constructor to `typeof Base` where Base accepts either; compare an explicit construct signature. | Method accepted, property TS2322. Class-to-class accepted, explicit construct signature TS2322. | `checker/relater.go:1555` exempts certain declaration forms from strict parameter comparison. Do not generalize either observed outcome to all constructors. The *same call* must be safe under every admitted substitution. |
| After testing a mutable field for text, call a function storing 1 in it and return the field as text. Inline just the store. | Accepted → TS2322 | `checker/flow.go:288` and its call handling. Refinement cannot survive a possible replacement merely because the caller did not write directly. A saved scalar is a different subject. |
| Return `a[i]` as a number for an ordinary number array and index, including an empty-array caller. Set `noUncheckedIndexedAccess`, then add `!`. | Accepted → TS2322 → accepted | `checker/checker.go:28025`. A type widened with absence is not a bounds operation. The source language must define the live bounds failure, including through `!`. |
| `D` is the ten one-character digit literals. Form a template type concatenating four occurrences of `D`, then five. | Accepted → TS2590 | `checker/checker.go:30277,27728–27732` limits the cross product. A finite 100,000-member computation need not finish, but a limit alone does not make it ill-typed. Inspect the deciding branch, not the final code. |

The same text-only implementation was sufficient to isolate the declaration form. In a second control a function changed a narrowed member to a number and **then threw**; returning it as text in the handler was accepted. The mutation must reach the failure path too. For absence, the template type formed solely from `null` admitted the string `"null"` and rejected `"undefined"` (TS2322). After excluding the category `"undefined"` from a null-or-undefined argument, returning the remainder as `null` succeeded and as `never` failed TS2322. These are stock outcomes, not the proposed G1 observations.

Other **source inspections**, not claims of executed new behavior:

- `checker/checker.go:22914` bounds instantiation. `ast/diagnostic.go:269` and `compiler/program.go:1858–1886` compare or combine diagnostics before the SDK consumer. Preserve the actual reason for stopping and distinct committed expansion uses **before** recovery and merging, not in `assembly/sdk/index.ts` after the fact.
- `checker/flow.go:663` and `checker/checker.go:30355` illustrate separate observation paths for a runtime category and template types. Normalize absence and retain the selected numeric domain at both owners. `checker.go:4295,17205` checking a catch or throw does not establish responsibility for a moved resource.

## Three more paths into ordinary answers

I checked these against the current Host with the same strict ES2022 settings (ESNext library for the module cases). They isolate dependencies, not proposed Tsonic results.

| Source change | Observed stock behavior | Why it matters |
| --- | --- | --- |
| `const ordinary = 2 * 2`; assign it directly to `4`. Instead interpolate it in an untagged template and assign that result to `"4"` or `"5"`. Then annotate the original binding `number`. | Direct TS2322. Template accepted for `"4"`, TS2322 for `"5"`, TS2322 for `"4"` after the annotation. | `checker/checker.go:8217–8220,25009–25013` → `evaluator/evaluator.go:130,81` follows the unannotated initializer and evaluates multiplication to publish a literal. Correcting only type-level templates misses this path. Audit the other evaluator callers: shift suggestions/errors at `12688` and constant enum values at `24962`. |
| Test a stored field for text, make a conditional recursive call, save the field and require `typeof saved extends string ? true : false` to admit true. Replace the call with a conditional direct number store. Move the save before the store. | Accepted → TS2322 → accepted. | `checker/checker.go:25066` uses expression checking for the type query. Effects can change a type-level decision. This is the TS portion of the G2 example, **not** a reproduction of recursive Tsonic selection. |
| Two modules initialize numeric exports from each other, or one reads the other with a side-effect back edge. Also try a cross-file function call that reads an export during its own initialization. Compare mutually referring functions, type-only imports and an early local read. | All five two-file cases accepted with either root order. Local read TS2448 and TS2454 with either order. | `checker/checker.go:2007` treats a cross-file declaration as sufficiently early precisely because it does not determine that order. Resolve the real read prerequisites, not the order of the roots. Merely having an import cycle is not the defect. |

## Controls for the joined rules

**Project boundary.** Through the installed Host, the absent entry `/src/tsconfig.json` returned `invalid-request` for `configFileName`. Supplying that file with `{"files":["test.ts"]}` and a valid exported constant succeeded. Adding `"extends":"./base.json"` with no base produced TS5083; a base extending the entry produced TS18000. A missing root `/src/test.ts` with valid explicit root-mode options produced TS6053. Omitting those currently required options instead stopped at `compilerOptions` before root resolution. This distinguishes request admission (`src/project/request.ts:75–102`) from errors discovered while reading the project; it does not justify keeping a general compiler-options input in Host.

In-memory Host, strict ES2022 as above, ESNext library. These small pairs distinguish ordinary TS behavior from what the language has to supply.

| Question | Observed result | Consequence |
| --- | --- | --- |
| Can the numeric type cache be used for exact static inputs without change? | `const v: -0 = 0` and mutual assignability of `0` and `-0` both passed. Assigning 9007199254740993 to the adjacent lower decimal literal type passed; suffixing both with `n` produced TS2322. | `checker/checker.go:26312–26326` indexes ordinary numeric literal types by number, with NaN handled separately. Source comparison of zeros cannot be the key for a computation observing the sign through division. |
| Does an outer variable hide a later parameter of the same name? | With outer `after=1`, `f(a:number=after,after:number=0)` produced TS2373. Placing the default for `after` first passed. | Distinguish the parameter's scope from initialization and from the separate body-local shadowing case. A delivered value does not make a later name available. |
| Does `as const` stop the template from recovering a live initializer? | `const raw = 2*2` interpolated after the prefix `"n="` supplied `"n=4"` even with `as const`. Annotating `raw:number` gave TS2322 at the same consumption. | Do not mistake the assertion or contextual type for evidence of static evaluation. |
| Does the TS function signature guarantee disposal or single delivery? | A function returning a class instance assigned to `() => void`, an abandoned iterator with a `finally`, and repeated consumption of a result via two awaits were all accepted. | These examples used **ordinary** classes, not Tsonic owners. They neither require TS diagnostics nor demonstrate a resource leak in Tsonic. The extra obligation, when present, must survive the signature, iterator and completion boundaries. |

### A call and its completion are different observations

I checked a small ordinary program through the installed Host. It was accepted. I then ran the same source with types stripped locally in Node 26.13.1. These are timing controls, not an implementation of Tsonic slot modes.

| Change | Observed | Why it matters |
| --- | --- | --- |
| A generator reads `cell.value` on its first line; a plain function copies it before returning a generator. Change `1` to `2` before advancing both. | First generator yielded `2`, second `1`. | A first-line copy in the generator body cannot release the caller's slot at creation. |
| Throw from the same parameter default in a generator, an async generator and an async function. | Both generator calls threw. The async call returned a rejected promise. | An exceptional completion is not necessarily a thrown call exit. |
| Write `9` after awaiting an already resolved promise. | Immediately after calling: `2`. After awaiting the operation: `9`. | An eventual write cannot guarantee an initialized slot at call return. |

The source decision is in [G4](language/G4-ownership-and-references.md#returning-an-operation-is-not-finishing-it). No compiler-host scheduling policy, target API or automatic wait is implied.

## Keeping a checked answer stable

Against the actual SDK declarations, assigning to `file.IsDeclarationFile` directly failed TS2540. The following ordinary TS client was accepted:

```ts
import type { SourceFile } from "./api.js";
export function change(file: SourceFile) {
    const alias: { IsDeclarationFile: boolean } = file;
    alias.IsDeclarationFile = true;
}
```

On a disposable accepted program the same write changed `program.ast.isDeclarationFile(file)` from false to true. The file was still the same object and `containsSourceFile` still accepted it. The public `readonly` in `tsts/assembly/sdk/api.ts:77` restricts the spelling of a write, not its effects. `references.ts:14–18` establishes membership but exposes the underlying object; `syntax.ts:65` reads that storage. `tsonic/src/project/outcome.ts:36` returns the program unchanged.

That is evidence for opaque program references, **not** for copying or freezing the tree. Use the existing classification query and retire direct field access. Check actual consumers: `tsts/tools/tsonic-typescript/src/lowering/source-membership.ts:10`, its `packages/target-api/src/source-navigation/{modules,navigation,references}.ts` and `tsts/test/members-contract.mjs:38`. Verify bootstrap clients and published declarations together.

**What must not break:** current `syntax.ts:26–41` uses the same underlying source as a node and file. `index.ts:97` tests the **internal** file value against the public file set when resolving an import. Replacing public references without correcting that comparison would lose real imports. A two-file Host control (`main.ts` importing `n` from `"./values.js"`) observed the same file through lookup, first statement's parent and per-file queries. The file was both a node and a program member; resolving the specifier returned the actual second file. Copies and a second session's reference were not members. The second program rejected the first program's specifier with a TypeError. Preserve these relationships, not the exposed storage.

I also ran `verifyBootstrapSdk` from `tsts/scripts/toolchain-javascript.mjs` and loaded that verified seed, revision `c837ae5995b662dfe826f66b960148c53cb7a553`. The existing reader reported false for a source file and true for a declaration file in the same project. This confirms availability to the bootstrap clients, not a successful rebuild of those clients.

Two more boundaries need executable evidence before Host can switch:

- `tsts/assembly/sdk/checker.ts:32` and `calls.ts:113` sit above the compiler's own cached expression, signature, instantiation and result decisions (`checker/checker.go:7746,8652,20067,20747,23797,25066`; also `tsts/implementations/callables/tsts/checker-keys.ts:58`). The current ordinary TS service need not answer the same body under multiple Tsonic uses. Test one original inner expression, its open use and two different completed uses; separate call sites alone cannot prove this.
- `tsts/scripts/target.mjs:155` stages SDK sources. A new sibling language owner must be in the actual sealed build with its real imports and generated dependencies. Type-checking the sibling in isolation cannot demonstrate that.

**Public packaging control.** `tsts/scripts/executable-bundle.mjs:80–97` bundles `sdk/index.js` but emits declarations separately, starting at `sdk/api.ts`. Applied the selected native compiler's same declaration options in a disposable module: re-exporting a type from `./contract.js` produced `api.d.ts` at the output root. Changing only the origin of the identical type to `../language/domains.js` produced `sdk/api.d.ts` and `language/domains.d.ts` instead. Both commands succeeded. The latter misses `dist/api.d.ts` in `tsts/package.json` and violates the seed's file inventory. A runtime import of the implementation from the SDK is not itself the problem; it is the **public declaration dependency**. This small reproduction is not a product build.

Native substitutions, evaluation, ownership and new guards are requirements, **not** demonstrated by these probes.

## Producer-to-consumer audit

Read across the table. A source property and an emission policy often meet in one function. Removing the function wholesale would discard source semantics. “Separate” below means choose the correct decision at its producer, never blanket-disable a diagnostic family.

| Source of coupling or reusable information | Consumer and concrete risk | Required treatment |
| --- | --- | --- |
| `tsts/assembly/sdk/project.ts:137–187`; `internal/core/compileroptions.go:23–103`; `tsoptions/enummaps.go:33` | Config parsing, target-derived module format, detection, package resolution and default libraries change the graph before checking | Form one explicit source environment before resolution. Keep actual constraints, file identity, imports, reference paths, case, scopes and library declarations. No default target library. |
| `compiler/fileloader.go:211,1084`; `module/resolver.go`; `tsts/assembly/sdk/providers.ts` | Per-file implied module format and conditions can choose a different package/export; provider ownership can prevent fallthrough | Separate requested source resolution conditions from emitted file extension. Keep exact declaration ownership and failures; never try a physical lookalike. |
| `scanner/scanner.go:1997`; `scanner/regexp.go:52`; `checker/grammarchecks.go:76`; `parser/parser.go:6857` | Normalized token value, rescanned regexp and explicit resolution mode underlie later queries | Keep original lexeme and exact ranges; grammar validation remains. A syntax edition is not a printer level. Preserve explicitly authored reference mode. |
| `binder/binder.go:99,509,524,1850,2043` and `binder/nameresolver.go:162,354` | Symbol tables and predecessor flow feed lookup and narrowing; isolated-module diagnostics and synthesized temporary scopes can leak in | Reuse actual declarations and flow. Isolate JS alias/value elision decisions. Existing flow is not evidence that every throwing subexpression or owner transfer is recorded. |
| `checker/checker.go:962–979`; `grammarchecks.go:1725,2092` | Checker construction captures language version, module mode, decorators, field mode and strictness; bigint, await and downlevel checks follow | Supply language rules where they decide meaning. Keep invalid operands, incompatible declarations and illegal suspension. Exclude output-version tests. |
| `checker/checker.go:2064,2944,4716,11998` | Class initialization, derived constructors and use before declaration depend on JS field lowering | Fix source order, initialization and storage rules; retain real uninitialized reads, inaccessible members and invalid overrides. |
| `checker/checker.go:6246,10713–10880,29691,29861`; `checker/jsx.go` | Decorator/JSX resolution, aliases, external helpers and generated-name collisions | Keep authored target, overload and evaluation. Do not load JSX factories, `tslib` or metadata helpers as an emission side effect. No implicit decorator execution during checking. |
| `checker/types.go:437,511,768,793,1644`; `checker/checker.go:7973,26312,26498` | The ordinary numeric expression case calls `jsnum.FromString(node.Text())` before interning. Type classification uses both flags and a kind; identity and widening feed candidate selection. | Intercept before binary64 conversion. No unallocated flag assumed; high bits are reserved. Add actual discriminated type cases, preserve ordered union constituents, generic context and exact values. |
| `checker/checker.go:3070,9283,23060,23878`; `checker/inference.go:56`; `checker/relater.go:170` | Reference resolution, overload filtering, substitution and relation caches will already reject or conflate inputs by postcheck time | Establish kinds, domains and inferred requirements before those decisions. Test even equal denotations and opposite candidate orders. |
| `checker/checker.go:7630,12569,12618`; `checker/flow.go:117,288,1259,1331` | Assertions, operator result and narrowing at writes, calls, joins and loops | Preserve absence and location facts, distinguish assignments from reads, invalidate by actual alias effects and retain exit obligations. |
| `compiler/program.go:1046,1080,1696,2289–2345` | Skip switches, JS inputs, directive filtering, content mapping and declaration diagnostics can remove real errors or introduce output-only ones | Reject bypasses before suppression. Include syntax, binding, global and source diagnostics. No declaration printer or output-path validation on the source route. |
| `compiler/checkerpool.go:393` and `compiler/program.go:60,338` | A pool factory still supplies that checker's concrete types; file reuse can retain results across environments | No substitute checker pool. Single synchronous program, program-local state, no ambient or cross-language caches. |
| `tsts/assembly/sdk/index.ts:55–159`, `extension-api.ts:96`, `type-api.ts`, `call-api.ts`, `flow-api.ts` | Pre-resolution providers, then diagnostics, then `scope.complete`; node-only selected method arguments hold `Type`, not a constructor/extent. A writable storage Boolean cannot identify a borrow | Preserve reader identity, query real selections. Do not ask postcheck extensions to repair a rejected declaration or disambiguate contexts. |
| `tsonic/src/check.ts:7`, `tsonic/src/project/request.ts`, `tsonic/src/project/outcome.ts` | Direct delegation to ordinary `checkProject`, broad options and a type projection of the result; private declaration modules are not activated by the entry | Replace the request and result boundary, not another checker. Migrate the private families with their controls, not by exposing the skeleton. |
| `execute/tsc/emit.go:140`; `compiler/program.go:2073`; `compiler/emitter.go:49,129,166`; `checker/emitresolver.go` | Resolver, JS and declaration transformers, type erasure, module rewriting, text writer. Generated `compiler/emitter.ts:568–570,694` has these same calls | Branch before transformation. Keep the stock TS product intact. `TargetAst.encode` is a syntax printer input, not a target-independent program. |
| `execute/incremental/emitfileshandler.go`; `tsts/assembly/sdk/transpile.ts` | Build signatures, output freshness, independent single-file transpilation | Not frontend dependencies. Rechecking emitted text or using TS declaration hashes as semantic versions loses conditional requirements. |

## Design consequence and limits of evidence

The existing GoToTS file selector replaces **callable bodies**, not the types or package initialization (`tsts/tools/gotots/README.md:78`). Existing TSTS callable certification is for equivalent implementations (`tsts/docs/product.md:505`). A semantic change is not an optimization envelope. `scripts/toolchain-snapshots.mjs:100` already creates a staged source closure; `scripts/toolchain-builder.mjs:482` and `gotots.json` bind the command. That is the place to account for an explicit maintained input change, with both pristine and effective identity. See [the integration decision](LLD.md#2-compiler-integration).

This review covers the actual project, SDK, compilation, checking and emission route and its build dependencies. It is not an audit of all language-server, editor, watch or plugin features, a proof of every compiler branch, a regeneration, or a claim of parity. Upgrade review must follow new consumers of these decisions; a grep count cannot certify separation.
