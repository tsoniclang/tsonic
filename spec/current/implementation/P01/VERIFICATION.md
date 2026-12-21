# P01 | Acceptance workbook

These are **expected observations**, not results. All paths use the
[project constructors](PROJECT.md) and [real reader](PUBLICATION.md).
Use [Testing](../../TESTING.md) for broader obligations. Never derive the
expected span, count, selection or debit with the operation under test.

## Fixed inputs

No implied newline. Escape sequences in the following definitions denote
actual characters. `+` between fixture names denotes concatenation.
Unless overridden use the key pair `("app","entry")` and generous finite
limits. Assert **exact** categories, codes, spans, related sites, ordering
and absence of a program; not a substring of an error message.

```ts
const good = "export function main(): void {}";
const helper = "function helper(): void {}\n";
const two = helper + good;
const comment = "//😃\r\n";
const wrongResult = "export function main(): boolean {}";
const missingBodies = "function a(): void; function b(): void; " + good;
const escaped = "export function ma\\u0069n(): void {}";
const withParam = "export function main(x: boolean): void {}";
const duplicates = good + "\nfunction main(): void {}\nfunction main(): boolean {}";
```

## V01–V09: input and selection

| ID | Probe | Required answer |
| --- | --- | --- |
| V01 | `good`, one file, fresh root key object | Accepted; one reached unit, exact original text and path |
| V02 | Same key pair twice with identical text, then different text | IN04 in both, before decoding |
| V03 | Root not listed, including an empty inventory; P02 also repeats a library root with a fresh equal key | IN06 for missing root; IN07 for repeated selection; no scanner |
| V04 | Distinct package instances, same module name and displayed path, one unit has invalid syntax | Only selected unit parsed; reverse input order, then change root. App result follows the key only |
| V05 | `("ab","c")` and `("a","bc")`; select second | No collision. Exact selected source visible, not first input row |
| V06 | Bad envelope/root; negative, fractional or overflowing ceiling; sparse input; malformed metadata | IN01, IN02, IN03, IN03 respectively; no coercion or optional defaults |
| V07 | Bytes `ED A0 80` in selected or unselected source; then valid text U+FFFD in a comment | IN05 for either bad inventory; valid scalar preserved |
| V08 | Real files and identical memory bytes, including a subview inside unrelated bytes | Same semantic observations. Missing physical file is a file-client error; an existing malformed file is IN05 |
| V09 | Retain first result, mutate original arrays and bytes, then recheck | Prior program and positions unchanged. Fresh check observes the new project, not a cached outcome |

V04 rejects an absent, malformed or duplicated mapping with IN08, even
when unused. A work refusal for the range must not read its first row.
V04 also runs with `function main(): void {}` selected and `good`
unselected. Expect ENTRY01, not a search for another exported entry.

## V10–V19: syntax and recovery

| ID | Input or operation | Required answer |
| --- | --- | --- |
| V10 | `good` | Tokens Export [0,6), Function [7,15), Word [16,20), LParen [20,21), RParen [21,22), Colon [22,23), Void [24,28), LBrace [29,30), RBrace [30,31), End [31,31). No line-before, stable End |
| V11 | `comment + good` | 39 UTF-8 bytes, 37 UTF-16 units. First token begins at 6 with line-before. Name [22,26), line 1 column 16; block [35,37) |
| V12 | `export/*α*/function main():void{/*😃*/}` | 42 bytes, 39 units. Name [20,24), type [27,31), block [31,39); no comment nodes |
| V13 | `comment + "export function main(: void {}"` | SYN03 expecting RParen, got Colon [27,28), line 1 column 21, not a byte position |
| V14 | `export function main(): void;` and same without semicolon | SYN04 [28,29) or [28,28), related [16,20), no ENTRY01 |
| V15 | `export function main(): void {`; `good + " /*"`; `good + "\0"` | SYN03 RBrace at [30,30); SYN01 [32,34); SYN02 [31,32). No successful prefix |
| V16 | `export function var(): void {}`; `export function main(): void { switch; }` | SYN05 [16,19); SYN06 [31,37). No empty-body recovery as success |
| V17 | `missingBodies` | SYN04 [18,19) related [9,10), SYN04 [38,39) related [29,30). Last declaration [40,71) intact. Reject with those two diagnostics |
| V18 | Inspect `exported main2 functionName`; parse `export function boolean(): void {}` | Three Word tokens; legal binding name but ENTRY01 missing entry. BooleanType also works in its type position |
| V19 | `good + "@"`, `escaped`, `withParam`, `good + "return;"` | SYN06 at [31,32), [18,19) (literal backslash), [21,22) and [31,37) respectively. No acceptance by truncation |

Also test line-before from `/*\r\n*/`, LF, CR, U+2028 and U+2029
individually, and starting with BOM. Place a trailing comment at EOF.
Prove termination on two damaged headers, an unterminated comment and
a declaration-like string inside an unsupported body. No trusted sibling
is lost on recovery at a semicolon.

## V20–V29: selection, closure and reference authority

| ID | Input or operation | Required answer |
| --- | --- | --- |
| V20 | Empty text; `function main(): void {}`; `export function helper(): void {}` | ENTRY01 [0,0); ENTRY01 [9,13); ENTRY01 [33,33) respectively |
| V21 | `good + "\nfunction main(): void {}"` | BIND01 [41,45), related [16,20); no arbitrary winner. Repeat in reverse visibility order |
| V22 | `wrongResult` | ENTRY02 [24,31) then BODY01 [33,34), BODY01 related [24,31). The body report was collected first |
| V23 | `"function helper(): boolean {}\n" + good` | Only BODY01 [28,29), related [19,26). Entry validity cannot hide an unused invalid body |
| V24 | `two` | One module, nine nodes, two definitions, two entries, two distinct contexts and body scopes, eight classified uses and two normal exits. Root selects the second entry |
| V25 | Visit both entries and their type and declaration links | Different declarations, same zero-parameter callable and Void result. Each name is a definition, not an invocation. Executable block belongs to exactly one entry |
| V26 | Use the helper's block with main's context, then its body scope with main's context | REF04 for each pair. Same operands with their own contexts succeed. `contexts` of the module's root NodeRef is a successful empty range |
| V27 | Mix same-ordinal references from two checks of identical input; supply a fabricated object from a JS client | REF02, then REF01. A TypeRef as NodeRef must also fail the strict declaration client. No reader mutation |
| V28 | Enumerate source, entries, uses and exits twice in opposite query orders | Identical ordered answers, no new compilation or changed costs. A rejected input offers no program |
| V29 | `duplicates` | BIND01 [41,45), BIND01 [66,70), both related to [16,20); BODY01 [83,84) related to [74,81); no ENTRY01 |

Independent trace for V24, preorder positions **inside the source**, not
a formula for minting references:

```text
0 Module  [0,58)   children 1,5                    no use
1 Function[0,26)   children 2,3,4                  helper
2 BindingName [9,15)                               defines helper
3 VoidType [19,23)                                 annotation
4 Block   [24,26)                                  normal exit
5 Function[27,58)  children 6,7,8                  exported main
6 BindingName [43,47)                              defines main
7 VoidType [51,55)                                 annotation
8 Block   [56,58)                                  normal exit
```

Assert the V24 result via the **public reader**. Do not import builders,
read a private numeric ID, compare wrapper object identity or serialize a
whole program to inspect it.

For V27, exercise REF03 **inside the reference owner**. Test the actual
position check at the last admitted ordinal and exactly one past it,
against the same real table. A correct issuer never hands out the latter
credential. Do not expose a constructor or claim a public invocation
reached REF03. REF01, REF02 and REF04 require actual client calls.

## V30–V39: refusal, storage and isolation

| ID | Probe | Required answer |
| --- | --- | --- |
| V30 | `good` with limits (1,31,5,0) | Exact success. No diagnostic required |
| V31 | Same, modules 0; then bytes 30 | Modules used 0 request 1; bytes used 0 request 31. No first row or no decoding respectively |
| V32 | Same, nodes 0; then nodes 1 through 4 | Used 0 request 1 at [0,0); then used 1 request 4 at [0,31). No partial declaration |
| V33 | `good + " /*"` and nodes 4, bytes 34 | Same group refusal as V32. No SYN01, comment scan or name insertion. At nodes 5 and diagnostics 1, SYN01 |
| V34 | `wrongResult` with diagnostics 0, 1, 2 | First denied BODY01 at used 0; then denied ENTRY02 at used 1 with no partial rejection; then V22 |
| V35 | Bad bytes `ED A0 80` at byte limits 2 and 3 | Limited (0,3) precedes invalid decoding; at 3, IN05 even with diagnostics 0 |
| V36 | `two` with 58 bytes, nodes 8 and 9 | Refusal used 5 request 4 at [27,58); then V24 |
| V37 | `two` and additional unselected file, ordered before it, four bytes long | Two modules, 62 bytes needed. At 61: bytes used 4 request 58. Reverse input order; same stop |
| V38 | 4,096 distinct private empty void functions followed by `good` | 16,389 nodes, 4,097 entries, 16,388 uses. Revisit first, middle and last through real growth. No retained references into resized buffers |
| V39 | Clean root-only client; pure checker execution | No compiler SDK, target, FS read, private import, callback, dynamic loader or side channel. Actual adapter remains separately exercised |

Repeat every reached stop at the owning operation and assert identical first
cause and unchanged counts. Prove unread suffixes at the owner (e.g. actual
cursor position, next token unrequested, index count, or a test-only
observation of a real boundary read); absence of a second error alone is
not proof. No product observer hook. Test every smaller cap for the small
fixtures, keeping other dimensions ample. Include `0xffffffff` on tiny
inputs to exclude allocating by configured maxima.

## Integration checks

1. Parent runs the new clients against the previous P00 package first:
   missing root entry, not a coincidental diagnostic, is the expected
   initial failure. Do not commit a bypass, missing-module shim or skipped
   test. Exercise owner tests directly against real emitted modules.
2. Compile a positive and negative client of the built declarations.
   Require rejected type substitutions for node/type, entry/context,
   caller-created references and cross-domain range elements. Check
   runtime denial of private package paths. Preserve P00 tests except
   replacing the no-entry assertion with the exact public entry contract
   and updating the real dependency inventory. Check the transitive static
   graph from `src/index.ts`: even type-only imports and re-exports count.
   Only the separate adapter can import file services. Keep the positive
   client and each intentional type error separate; require the expected
   diagnostic at the offending use, not just a failing build. Missing
   declarations must never satisfy a wrong-argument test. No user-program
   oracle from the TypeScript toolchain.
3. From a clean dependency install run `npm ci --ignore-scripts` then
   `npm test` under the workspace resource guards. The parent inspects
   changed paths, actual emitted declarations and unfiltered results.
   Record exact revision, limits, counts, times, read observations and any
   untested behavior. Do not time overlapping scopes as serial duration.
4. Map the evidence honestly. V10–V19 cover part of A01; V01–V09 and
   V20–V23 exercise root selection from A03/A04. V24–V29 and V39 cover
   the applicable A05/F01 relations. V16 and V19 refuse unsupported forms,
   **not** proof of A06 decorator checking. A02 needs actual core resolution,
   not exercised yet. G01/G02 require real owners and clients. V38 covers
   syntax and use growth, not a growing type universe or trial release.
   Keep the rest of G03, all later syntax, self-build and JS execution open.
