# Checking a compiler against its design

From the root run `npm run design -- check` after building the shared compiler.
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
name. Its high-level design is `HLD.md` beside the design source directory.
Include shared when checking a writer that uses it.

`check` reads the working files. With `--range BASE..HEAD` it reads committed
trees from Git, without changing the checkout. An error names the file,
declaration and problem and gives a nonzero exit. A missing directory,
unreadable input or parse failure also fails the check.

Normal tests exercise the tool. Until the first shared skeleton lands they
exercise generation and comparison in a separate tree. Once it lands, use
`--moving` on the real design. Report missing text as a count by file and use the
existing dependency tests until the folder table lands. All other rules
apply from the first skeleton. The final check requires the table and text.

## 1. The design compiles

Check design modules together as library roots with Tsonic and the compiler's
platform declarations. No source implementation fills a missing declaration.
A function returning `int32` can call the supplied never-returning stub.
Returning `"zero"` instead fails. Report invalid inputs and exhausted limits too.

## 2. Files correspond

Pair all `.ts` files by relative path in both directions. A pair named
`flow/edge.ts` passes. A source alone or an orphan design fails. Only the
tool's root `design.ts` stub belongs exclusively to the design.

## 3. Declarations agree

Compare ordered overloads, modifiers, attributes, bounds, types, values and
member signatures. Resolve imported names through aliases and re-exports.
Allow unmentioned private helpers. The same `Id<Row>` from the same module
passes. Another module's `Id`, an added public member or reversed overloads fail.

## 4. Retained statements and comments agree

Within each matched declaration and block, find the retained statements and
ordinary comments in order. Extra implementation steps are allowed. Only
the standalone statement `design();` stands for omitted work. A kept
`close();` after `flush();` passes with logging between. Reversing them or
moving the comment on the close into a conditional fails.

## 5. Design text stays in the design

Recognize `// [lld]`, `/* [lld] */` and `/** [lld] */` at the start of comment
text, including inside a body. A string containing the marker passes in
source. An actual marked comment in source fails.

## 6. Public declarations have text

Attach marked text to the declaration immediately below it. A class's text
may cover a constructor and plain accessors. A documented class with that
constructor passes. A public operation with no description fails. A metadata
line alone does not describe an operation.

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
