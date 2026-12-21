# P01 | Implementation assignments and review

This is a dispatch plan, not authorization to start workers. The same
instructions apply to a single implementer. Repository policy and the
maintainer's authorization control delegation, tools and publication.
A task boundary is not permission to share a repository or conversation
with an external service.

## Parent's first checkpoint K

Before starting dependent work, record one base commit. The parent owns
the [shared contracts](README.md#shared-implementation-conventions),
the package surface, integration, verification and all design decisions.
Resolve an ambiguity once at its owner. Never ask two implementers to
invent competing representations and pick one after the fact.

K must provide small **working**, strictly built operations with positive
and opposite tests, **not** blank files, declaration stubs, a fake session,
a client returning hard-coded success or an empty directory skeleton:

1. `platform/core` as needed, `model/ids` and `model/span`: named
   small identities and safe UTF-16 ranges. Demonstrate typed domain
   rejection and an empty end range.
   Use only nominal domains consumed in the next handoffs.
2. `platform/choice` and `platform/identity`: prove the physical
   [result and authority contracts](PUBLICATION.md) on actual Node
   bindings. A typed client reads zero vs error, consumes a noncopyable
   success by loan, rejects a forged/foreign credential, and cannot
   recover the authority from a successful read.
3. Own the **shared input value definitions** in `model/project`:
   `ModuleKey`, `ProjectLimits` and admitted `UnitSource` (ID, key, paths,
   text). Supply ordinal UTF-16 comparison in `platform/text`. Check
   keyed equality/order including two independent packages.
   Do not create a source list or fake checker to test a value.
4. Record the exact built declaration paths and accepted diff for each
   dependency. Update the [P00 test](../../../../test/architecture/seed.test.ts)
   with real imports only. Keep the root closed until the integration
   cut. If a shared choice cannot be expressed in the implementation
   subset, fix the design here, not in a worker's caller.

The parent adds shared declarations at their first actual use, not by
generating everything listed in a future milestone. Owners below define
their own result records. The parent reviews their **emitted** signatures
before releasing a dependent assignment. No namespace, broad interface,
generic plugin or exported test backdoor is a substitute for this step.

## Eight bounded packages, not eight independent starts

`P` is the parent. Arrows mean a verified upstream result is required.
Numbers refer to the cards below, not to milestone numbers.

```text
          +-> 1 --------+
K -> 6 ---+             +-> 4 -> 5 -> 7 -> P -> 8 -> P
          +-> 2 -> 3 ---+                  root      review
```

The diagram shows dependencies of **completed** outputs. The following
starts give useful parallelism without integrating placeholders:

| Start condition | Independent work available | Hold until |
| --- | --- | --- |
| P00 source and written contract | Parent K; 8 independently fixes externally observable test vectors and confirms P00 negative | No public success assertions claimed yet |
| K accepted | 6 token domain, limits and reports; 1 input construction and file reads; 2 text slices and cursor/trivia tests; 7 credential checks on actual K operations | 1 and 2 need 6 for the real admission and scan APIs; 7 cannot publish without 5 |
| 6 accepted | 1 and 2 finish; 3 implement syntax storage on the real counters; 4 may use accepted 1 for module selection | 3 receives the actual scanner before parser tests. 4 needs 3 before scopes |
| 1, 2 and 3 accepted | 4 completes scopes; 5 resolves leaf types on the real syntax; 7 prepares reference checks | 5 receives actual 4 for headers and bodies |
| 4 and 5 accepted | 7 closes real data; parent integrates the session's producer sequence | No root export until 7 succeeds on the real trace |
| Producer closure accepted | Parent opens the exact public entry. 8 runs its consumer, negatives and file parity | Parent repeats integrated checks and independently reviews all changes |

A partial assignment ends at the named seam, not in a guessed
implementation. Where a start would require an unavailable dependency,
queue it instead. Never count waiting, a written test plan or an isolated
green build as a completed implementation.

## Dispatch card format

Use the [single-owner brief](BRIEF.md) to prepare the actual input,
expected results, stopping rules and review. A card is not sufficient
by itself.

Give each implementer the approved base, this index, its card, linked
rules, exact inputs/outputs, exclusive write paths and test commands.
Use a dedicated worktree per active implementer. No cross-worktree edits.
Each card includes its owner tests at the matching paths under `test/`.
Read the actual upstream declaration and a real caller (an owner test
for a new operation) before editing a dependent seam. The parent supplies
updated dependency pins after review and alone resolves file overlaps.

**Instruction to every implementer:** implement only this card. Do not
edit the spec, package configuration, global architecture gate, another
owner, caller expectations, limits, dependencies or generated output.
Do not push, merge or change a shared branch. Do not delegate further.
Return the first concrete conflict with a minimal input, the actual
producer, required consumer and failed rule. Do not improvise a new
payload, second representation, fallback or local repair. Do not wait
through an unrelated independent part you can finish correctly.

### 1 · Project admission and disk client

- **Write:** `platform/input`, `project/input-data`, `project/input`,
  `project/node`. Add only `clear` to `platform/uint32-vector` for the
  index merge. Parent owns `model/project`; 1 owns `AdmittedProject`
  in `project/input`. Test in `test/project/`, `test/platform/input.test.ts`
  and `test/platform/storage.test.ts`.
  Assert a cleared index is unreadable, then refill without changing capacity.
- **Inputs:** K values, P00 text, 6 Problems. Follow [Project](PROJECT.md).
  Implement byte subviews and descriptors first, canonical ordering and
  strict decoding second, explicit file reading third.
- **Return:** both clients' actual inputs, V01–V09, V31, V35, V37 at
  this boundary. Show duplicate detection before decode. Do not select
  a root or parse imports. Missing files are not compiler diagnostics.

### 2 · Scanner

- **Write:** `syntax/scan`, P00 `platform/text` range extraction,
  `test/syntax/scan.test.ts` and `test/platform/text.test.ts`. Own
  recognition, using 6's `model/token`. Do not edit the
  cursor or parser.
- **Inputs:** P00 cursor, 6 Reports. Follow [Syntax A](SYNTAX.md).
  Establish scalar/trivia boundaries, exact word and punctuation scans,
  then error and stop behavior. No separate token array.
- **Return:** V10–V12, V15, V18 lexical traces and the first refused
  source report. Show cursor end, raw text, line bit and repeat EOF.
  The parser owns SYN03–SYN05 and decides the production of Other.

### 3 · Syntax storage and declaration parser

- **Write:** `syntax/tree`, `syntax/declarations`, their owner tests.
- **Inputs:** K unit/IDs, 2 Scanner, 6 Reports. Follow [Syntax B/C](SYNTAX.md).
  Enforce one current token. Admit intact groups, then attach exact
  children. Report recovery without fake declarations.
- **Return:** V10–V19, V24 preorder, V32–V33 and V36 at this boundary,
  syntax part of V38. Prove refusal before scanning the next token.
  Never decide whether the module is an application.

### 4 · Module and scope binding

- **Write:** `binding/modules`, `binding/scopes` and `test/binding/`.
- **Inputs:** 1 admitted inventory, 3 Syntax, 6 sinks. Follow
  [Binding](BINDING.md). Select only from keys. Then index definitions
  and scopes and check conflicts in source order.
- **Return:** V03–V05, V21, V24, V29 at this boundary. Include actual
  reversed visible/private order and a third duplicate. Do not choose
  an entry or suppress independent bodies.

### 5 · Types, headers, bodies and application rule

- **Write:** `types/formation`, `signatures/headers`, `check/operations`,
  `check/bodies`, `check/application` and matching tests. No session.
- **Inputs:** 3 Syntax, 4 Bindings, 6 Reports. Follow [Checking](CHECKING.md).
  Establish exact builtin/callable equality, finish all headers, check
  every empty block, then resolve the application declaration.
- **Return:** V20–V26, V29, V34, V38 with the actual links and first
  refused diagnostic. Explain which decisions share one type but cannot
  share an entry. Do not manufacture a public program or target data.

### 6 · Diagnostics and resource admission

- **Write:** `model/token`, `model/limits`, `model/admission`, `model/issues` and their
  `test/model/` tests. Own the
  code and cause vocabulary in [Diagnostics](DIAGNOSTICS.md).
- **Inputs:** K values and P00 primitives only. Implement admission/refusal before sorting.
  Prove reports can continue after a source error and cannot continue
  after a stop. A sink owns counters, never a phase callback.
- **Return:** all zero, exact, one-below, repeated refusal, high ceiling
  and ordered-vs-attempted report controls. Provide actual sink signatures
  to 1–5. No caller-specific budget, rendering or checker import.

**First dispatch example (after K).** The parent supplies a verified
checkout and exact revision; the implementer receives the common
instructions plus card 6 and the following acceptance sequence:

1. Read `dist/model/{project,span}.d.ts` and `src/model/range.ts`.
   Use those types without re-declaring them. Build `TokenKind` with
   the actual/expected SYN03 tests. Do not implement keyword selection.
2. In `test/model/limits.test.ts` admit one module node, then request
   four nodes at [0,31) with ceiling four. Require a refusal naming
   nodes, used 1, requested 4, ceiling 4. Retry with a different request;
   the first refusal must survive. With ceiling five both requests fit.
3. In `test/model/issues.test.ts` submit the actual BODY01 and ENTRY02
   locations from V22, in that order. At ceiling one inspect the stop;
   at two inspect sorted rejection. Neither case requires a fake parser.
   Also test the malformed-input channel at zero source diagnostics.
4. In one granted guarded scope run `npm run build`, then
   `node_modules/.bin/tsc -p test`, then
   `node --test test/model/limits.test.ts test/model/issues.test.ts`.
   Report exact results and declaration paths. These are local controls,
   not evidence of scanner reads, application selection or public V34.

### 7 · Public reader and finalization

- **Write:** `checked/references`, `checked/outcome`, `checked/program`,
  `checked/finalize` and `test/checked/`. The parent owns platform
  primitives and root exports.
- **Inputs:** K credentials/choice, 3–6 actual completed owners. Follow
  [Publication](PUBLICATION.md). Establish reference guards first, then
  ordered projections, closure and ownership transfer.
- **Return:** V24–V29, V38 through the real completed tables. Check a
  genuine foreign key, two valid but mismatched inputs, and intact prior
  results. Do not invent records solely for closure tests, re-check a
  signature, or substitute a fake reader for the public client.

### 8 · Independent contract and end-to-end evidence

- **Write:** `test/contracts/` and `test/e2e/` only. Use [Verification](VERIFICATION.md)
  independently of worker implementation expectations. Reserve raw cases
  and constants first; run the actual client after root integration.
- **Inputs:** public package only for pure consumers. Use real temp files
  at the file boundary through the project owner's integration tests.
  No dependency on private rows; do not import 1's adapter into the
  public package to make the test convenient.
- **Return:** V01–V39 public observations and explicit references to
  owner-only proofs for private counts/cuts. Test declaration misuse,
  independent issue order, refusal and unchanged prior answers. Do not
  report a named case green based only on the existence of a test.

## Parent integration and acceptance

Use one focused test command per handoff after the build and client
type check. Pass concrete files to `node --test`, not just a name
pattern. The following are the minimum file groups. Include any
additional changed owner tests. Record executed counts, not glob matches.

| Card | Test files under `test/` | Parent counterexample to trace |
| --- | --- | --- |
| 1 | `project/*.test.ts`, `platform/{input,storage}.test.ts` | A later duplicate key must defeat malformed bytes in the first descriptor before decode |
| 2 | `syntax/scan.test.ts`, `platform/text.test.ts` | Comment with a non-BMP scalar and CRLF changes the byte and code-unit positions differently |
| 3 | `syntax/{tree,declarations}.test.ts` | Four-node refusal must precede looking at a following malformed comment |
| 4 | `binding/{modules,scopes}.test.ts` | A private main in the root cannot be replaced by an exported main in another module |
| 5 | `types/formation.test.ts`, `signatures/headers.test.ts`, `check/*.test.ts` | An unused Boolean helper with no return defeats an otherwise valid entry |
| 6 | `model/{limits,issues}.test.ts` | With zero diagnostics BODY01 is refused first; with room for both, ENTRY02 sorts first |
| 7 | `checked/*.test.ts` | Two individually valid handles can form an invalid block/context pair |
| 8 | `contracts/*.test.ts`, `e2e/*.test.ts` | A missing export must not pass as proof that a crossed reference argument is rejected |

The parent owns `check/session`, `index.ts`, all shared build/architecture
files and the dependency order above. At integration expose only `.`
with types at `./dist/index.d.ts` and the ESM import at `./dist/index.js`.
Update the root README to describe only demonstrated functionality.
Review each delivered diff as the new owner. At every boundary inspect
the real constructor, the consuming
call and a counterexample. No merge by self-report. The parent fixes or
rejects a failed handoff, never asks another worker to weaken the consumer.
Test at the exact integrated revision, not a collection of lane revisions.

- Build in the assigned checkout with `npm run build` and
  `node_modules/.bin/tsc -p test`. Run `node --test` on the exact owner
  test files with deliberate names. Work against already installed,
  verified dependencies; install from the lockfile when needed. All
  builds and tests require the workspace's aggregate resource guard.
  The coordinator grants resource slots separately from edit assignments.
  Run the unfiltered [integration sequence](VERIFICATION.md#integration-checks)
  only on a coherent tree. Do not drop a failing test or hide it with a filter.
- A handoff gives base, exact changed paths, rule and ownership rationale,
  input that distinguishes the implementation, command and observed result,
  resource/exit status, unresolved cases, plus the private task ledger.
  No private notes in the product diff.
- Track first-pass defects by rule, rework, elapsed execution, review time,
  accepted behavior and independently discovered omissions. Compare with
  the parent implementing a similar operation, not generated lines or sums
  of parallel durations. Notify the maintainer immediately of invented
  semantics, boundary violations, false passing claims or repeated parent
  rewrites. Narrow or stop the experiment rather than concealing its cost.
- Require clean current tests, reviewed package boundaries and approval
  of the actual integrated milestone. No worker can declare acceptance or
  publish a PR. Continue from the reviewed, pushed checkpoint in the
  [delivery plan](../../PLAN.md).
