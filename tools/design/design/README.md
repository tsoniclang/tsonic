# Checking a compiler against its design

From the root build the shared compiler with `npm --prefix compilers/shared run build`.
Run `npm run design -- check`. The tool uses the compiler of the calling checkout.
The tool reads every file with this built compiler. It first compares the
sources and the bootstrap of the package with the fingerprint that the build left in `dist/build.json`.
If they differ, it stops and names the build command. An older
build reports names that the sources have as missing.
`npm run design -- generate` creates missing design files from the public
surface, including private constructors, storage that gives a result its borrowed
origins and dependencies needed by constants.
It uses the root formatter, inserts a call to `design()` in place of a body
and opens each new file exclusively. It never updates an existing file. It keeps blank lines between declarations
and members and separates the imports from the first declaration.
`npm run design -- generate --check` compares file coverage and signatures
without writing anything. It ignores differences in prose and function bodies.

The default component is `shared compilers/shared/src compilers/shared/design/lld`.
Repeat `--component NAME SOURCE DESIGN` for other trees. Paths are relative to
the working directory. A component supplies just these two paths under its
name. The high-level design starts at `HLD.md` beside the design source
directory. Link additional Markdown subjects in `hld/` from this page. The
one folder table can appear in the entrance or a subject file. Check
the same files in the working tree and in Git.

For a compiler with several source folders, give one root and its
comma-separated child names. For example,
`--component csharp compilers/csharp:src,command,host,reader compilers/csharp/design/lld`
checks the writer, command, host and reader together. Include every folder of shipped
TypeScript. Leave out test, build, .temp and design. The source and the
skeleton keep both prefixes so `command/target.ts` can import
`../src/index.js`. Use distinct, nonempty child names. Generation, checks
and Git ranges use the same selection. A single path without a folder
list keeps its existing paths relative to that directory.

For a grouped writer at `compilers/{js,csharp,rust,mojo}`, a check includes
the adjacent shared design and command interface as dependencies. Compare
only the requested components. An explicit shared or command component always
takes precedence and a missing module fails. Resolve `@command/project/answer`
to `project/answer.ts` in command and the remaining `@` paths in shared.
Use the command skeleton when maintained. Where the common command has only
a prose design, derive its dependency surface in memory with the same
declaration selection as generation. This does not check the command against
a design. Never synthesize the writer or shared designs. For other layouts,
supply dependencies with explicit `--component` arguments.

Resolve relative imports of native host replacements at their build location.
Another host replacement takes priority. A shared platform sibling such as
`platform/text.ts` keeps its original declaration identity. Do not expose
platform siblings to ordinary writer modules. Use the same resolution for
signatures and compilation, in the working tree and at each Git revision.

`check` reads the working files. With `--range BASE..HEAD` it reads committed
trees from Git, without changing the checkout. An error names the file,
declaration and problem and gives a nonzero exit. A missing directory,
unreadable input or parse failure also fails the check.

Run `npm run test:design` for the tool suite. Normal tests exercise a freshly
generated skeleton in isolation and the checked-in design when present.
Shared runs without `--moving`. A component still defining its table can use
`--moving` to permit a missing table. See [shared structure
coverage](shared-tests.md) for the separate guarantees.

A snapshot hints when a named export has no observed outside use or use
in another public signature. It distinguishes file-local use from no observed
use. The package entry and build-supplied platform are excluded. Test imports,
writer imports, re-exports and the generated owner test inventory count.
Dynamic consumers may escape observation. A hint never authorizes removal.

## 1. The design compiles

Check design modules together as library roots with Tsonic and the compiler's
platform declarations. No source implementation fills a missing declaration.
Resolve the compiler's implicit `common:prelude` names and explicit
`common:text` imports through the real common library. Follow re-exports
to their declarations and load each dependency once. For example, a
`Map<string, uint32>` in a command signature must satisfy the key bound
of the library's Map. A misspelled type or a bad key still fails.
A function returning `int32` can call the supplied never-returning stub.
Returning `"zero"` instead fails. Report invalid inputs and exhausted limits too.

Use the [public inspection interface](../../../compilers/shared/design/hld/interface.md)
of the built compiler. Use the package's build export to obtain the platform
declarations as ordinary source inputs. The checker owns its project limits.
Do not import compiler test helpers or load a seed compiler in the tool.
Use each finding's module and UTF-16 start to identify the enclosing declaration
and excerpt. Lines in the report are one-based. Preserve a finding's code,
reason and message. A check that failed before producing a tree still fails
the comparison.

Read line and block comments from the inspecting scanner in source order.
Use exact slices at its boundaries, including comments before the first or
after the last declaration. An apparent comment inside a literal or regular
expression is data. Keep the marker and ordering rules below. Hold the parsed
file only while reading it. Cache detached comments, module paths and
grammar spans for an unchanged source file. Use the same parsed file for its import and re-export
requests. Read the decoded value of the ModulePath child. Do not treat a
string inside an example or comment as a request. Do not decode a path
a second time. Keep the original spelling and line for a missing edge.

## 2. Files correspond

The LLD is a skeleton. Reject Markdown anywhere under its root, including
before generation. For example, put a module policy in `hld/modules.md`.
An `lld/base/notes.md` file fails even when all source signatures agree.

Pair all `.ts` files by relative path in both directions. A pair named
`flow/edge.ts` passes. A source alone or an orphan design fails. Only the
tool's root `design.ts` stub belongs exclusively to the design.

## 3. Declarations agree

The public compiler grammar supplies the inventory in source order. Read
the root children and the members of each class by role. Keep attributes
with the next declaration. Compare an interface as one complete contract.
Use the original UTF-16 spans to locate corresponding nodes for structural
comparison and binding. Each span has to agree, allowing the terminating
semicolon outside a production. A missing or unmatched node fails at its
source location. A compiler parse refusal always fails with its own code
and location, including when the TypeScript parser accepted the text.

Use TypeScript for structural comparison, printing and binding through
aliases and re-exports. Retire the binding step only after the public
binding queries agree on both component comparisons and broken inputs.

Compare ordered overloads, modifiers, attributes, bounds, types, values and
member signatures. Resolve imported names through aliases and re-exports.
Allow unmentioned private helpers. The same `Id<Row>` from the same module
passes. Another module's `Id`, an added public member or reversed overloads fail.

## 4. Retained statements and comments agree

Use the compiler's body and statement roles to delimit each sequence,
including nested blocks. A comment belongs to the innermost matching
sequence. Never infer steps from delimiters in text or fill gaps in a
refused tree with another parser's statements.

Within each matched declaration and block, find the retained statements and
ordinary comments in order. Extra implementation steps are allowed. Only
the standalone statement `design();` stands for omitted work. Resolve the
stub against the root of the complete component, preserving the source folder
prefixes even when checking just one nested writer declaration. A local
function of the same name remains a real step. A kept
`close();` after `flush();` passes with logging between. Reversing them or
moving the comment on the close into a conditional fails.

## 5. Design text stays in the design

Recognize `// [lld]`, `/* [lld] */` and `/** [lld] */` at the start of comment
text, including inside a body. A string containing the marker passes in
source. An actual marked comment in source fails.

## 6. New public declarations and files have text

A range checks additions against their parents. Existing source can acquire
a skeleton without prose. A new file needs marked text at the top about its
responsibility. A new public declaration needs text immediately above it.
Class text may cover a constructor or plain accessor. A new class with a
description and a constructor passes. Adding an undocumented operation
fails. Metadata alone supplies no description. Reviewers judge the prose.

## 7. Rule names resolve

Read `id: loan.storage` and `cites: loan.storage` on their own lines in
marked text. Lists use commas. A writer may cite `shared#loan.storage`.
One definition and two citations pass. A repeated id in one component or
a citation to a missing id fails.

## 8. Folders respect their dependencies

Read one Markdown table with columns `Folder` and `May use`. Entries are
source-relative folders, comma separated. A dot names the root. An empty
cell grants no other folder. The longest matching row owns each file.
Imports within a folder are free. Check private files and re-exports too.
In shared, `@folder/file` refers to a shared module. In a writer it crosses
the component boundary.
The build supplies the writer's formatting module at `src/platform/format.ts`
(`platform/format.ts` relative to a standalone source root). Resolve the
relative request from its importer. Only this exact missing writer module
is external to the folder table. A local file at that path follows the
usual grant checks and takes precedence in design compilation. A supplied
formatter cannot justify a grant to the whole source root.
With a row granting `verify` access to `flow`, an import from `flow` passes.
An import from `lowering`, a row naming a nonexistent folder or a grant
that no import uses fails.

## 9. Restricted declarations keep their consumers

`onlyFor: verify, flow/edge.ts` permits the named subtree and file, plus
use within the declaring file. Follow resolved uses through aliases and
re-exports. An alias used by `verify/check.ts` passes. Its use in
`emit/run.ts` fails, as does a restriction naming an absent file.

## 10. The design changes first

For a code change in a range, compare the changed contract with the design
in its parent. A design-only commit followed by the matching code passes.
Introducing both signatures together fails. Retained rules also have to
hold against the preceding design. A change only to a function body with
unchanged text produces a hint. Reviewers decide whether a body changes a
rule. A hint alone does not fail a check.

Check each commit on each side of a merge against its own parent. Inheriting
either parent’s declaration introduces no new change at the merge. A
conflict resolution that differs from both parents is a change at the merge
and needs a matching design in a parent.
