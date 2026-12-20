# P01 | First checked application

**Deliverable:** a client installs this package, supplies an application and
gets a real, inspectable result. It can tell *why* a different input failed.
This is an implementation plan, not a claim that P01 works. The starting
point is [P00](../../SELF-HOSTING.md#p00-source-inventory).

```ts
export function main(): void {}
```

The simplest successful example still needs an actual name binding, a
resolved signature, an empty block with a normal exit and an entry belonging
to this program. Recognizing this string, counting braces, accepting an
empty tree, or constructing a special main-only result fails the milestone.

## Authority and reading order

[Language](../../LANGUAGE.md) defines the language.
[HLD](../../HLD.md), [LLD](../../LLD.md), [module contracts](../../MODULES.md)
and [self-hosting](../../SELF-HOSTING.md) apply to every change. This directory
chooses concrete representations and order for [one delivery](../../PLAN.md).
It cannot relax a rule or define another dialect. Resolve any contradiction
in its owning document before writing a caller around it.

| Read | Decision to take away |
| --- | --- |
| [Project](PROJECT.md) | What the caller constructs, where bytes become text, which module is reached |
| [Diagnostics and limits](DIAGNOSTICS.md) | Exactly what a refusal costs, who can report it and which error wins |
| [Syntax](SYNTAX.md) | Lexical boundaries, grammar, token ownership, node storage and recovery |
| [Binding](BINDING.md) | How a declaration acquires a name, scope and export identity |
| [Checking](CHECKING.md) | How a signature, body, use, exit and application root are established |
| [Publication](PUBLICATION.md) | How the program becomes readable without leaking write access |
| [Verification](VERIFICATION.md) | Expected observations for accepted, rejected, invalid and limited inputs |
| [Assignments](ASSIGNMENTS.md) | File ownership, exact handoffs, safe parallel work and integration order |

## Scope boundary

- One application root, selected by a pair of identities, from an explicit
  inventory. Additional files may be present. With no imports in this slice
  only the selected file is parsed. Never search sources for a likely entry.
- A module contains zero or more named, zero-parameter function definitions.
  They may be private to the module or named exports. All bodies are checked,
  whether called or not. There must be exactly one valid exported `main`.
  Multiple helpers are required for the acceptance tests.
- Accept empty blocks including whitespace and comments. Recognize both
  `void` and `boolean` result syntax. The latter gives a genuine type and
  exposes a genuine missing-return error in an empty body. Do not add
  non-void execution, expressions or statements to make it succeed.
- Library roots, import resolution, packages beyond supplied identities,
  core recognition, all remaining identifier forms, parameters, decorators,
  generic declarations, inference, flow beyond an empty block, external
  bindings, emission and execution remain with their [planned owners](../../PLAN.md).
  There is no registry, prelude switch, fake empty library or ignored options
  bag in this slice. Built-in `void` and `boolean` need no core import.
- An input outside these implemented productions is **never accepted**.
  Distinguish a recognized but unimplemented form from an actual rule
  violation. A later milestone extends the same parser and checker, replacing
  that refusal and its test together. Do not add a P01 mode or version flag.

## The only successful path

```text
  file client -> project/node --+
                                +-> SourceProject -> checkSource
  memory client ----------------+                         |
                                    validate inventory and limits
                                                          |
                             binding/modules selects application root
                                                          |
                       SourceCursor -> scan -> declarations -> Syntax
                                                          |
                                      scopes -> headers -> bodies
                                                          |
                                application entry -> close -> readers
```

The arrows are **production order**, not reverse imports. The scanner does
not call the parser. The parser does not call binding. The session calls
each owner. Public readers consume closed data, not a session. The file
adapter is a client, never an input service of `checkSource`.

## Shared implementation conventions

Paths in these documents are relative to `src/` unless prefixed with `test/`
or a repository filename. A path without an extension denotes its `.ts` file.
Signatures in prose use `f(input: A, output: mut<B>): C` in the sense of
[Ownership](../../OWNERSHIP.md). Tables describe typed fields in declaration
order; they are not permission for object-literal metadata or serialized
rows. Use named exports, explicit relative `.js` imports, concrete classes
and private fields, no `any`, casts, non-null assertions or compiler SDK.
Use the [implementation subset](../../SELF-HOSTING.md#3-source-rules-for-the-portable-implementation).
Treat immutable small values as such; declare the copy capability when
needed. Never make an owning table implicitly copyable.

- The parent owns `model/ids`. Distinct small nominal internal values:
  `ModuleId`, `NodeId`, `NameId`, `DeclarationId`, `ScopeId`, `TypeId`,
  `EntryId` and `ContextId`. Each carries only its own private unsigned
  ordinal. Use the [NodeId pattern](../../SELF-HOSTING.md#4-real-storage-and-access-model);
  a common structural `{ index(): number }` or aliases to the same number
  do not distinguish domains. A syntax-local ordinal is always used with its
  owning unit. Do not allocate a handle object per row.
- Keep primitive spellings in `platform/core`. If a portable use needs
  an ownership or copy capability, the parent supplies the canonical
  typed declaration there and tests its actual seed semantics. Use fresh
  owned values or consume a real owner once, leaving no usable writable
  alias. A helper that merely returns its argument is not a move. The
  seed cannot prove exclusive access; review the actual last use.
- `model/span` owns `Span(start: uint32, end: uint32)`. Half-open UTF-16,
  zero-based. Given admitted length, require `start <= end <= length`.
  Check ranges supplied as counts with P00 `fits`. No byte offsets in the
  tree or public diagnostics. Keep a zero-width EOF span valid.
- Use P00 `Uint32Vector` for uniform integer storage and `TextIndex` for
  exact string keys. Private columns belong to a single table owner; form
  typed IDs at the edge, not by exposing raw columns. Use a dedicated
  typed collection for a non-integer payload only when actually needed.
  Indexed reads return small values or scoped views. No retained interior
  pointer, per-row closure, string key combining unrelated identities,
  sentinel ID, hidden array hole or graph clone.
- Use a small typed result for a recoverable branch. A closed alternative
  owns exactly one payload. The parent resolves its physical representation
  once in [Publication](PUBLICATION.md). Expected bad input is not an
  exception. An internal invariant defect must stop the run, never produce
  a source diagnostic or a partial program.
- Pass the narrow counter or sink declared at each seam. No full-session
  argument to a parser, body checker or reader. No callbacks for future
  phases. A complete row is appended once, under its owner's preconditions.
  Admission before allocation is specified in [Diagnostics](DIAGNOSTICS.md).

**Import check.** Model can depend on platform, never on syntax or
checker decisions. `checked` can import completed `Syntax`, `Bindings`,
`Headers` and `Bodies` as types; it calls their closed read operations.
It must not import running producers, even indirectly through a barrel.
`check/session` alone wires those producers. Keep type imports in the
dependency inventory. No source owner imports `index.ts`. Use the
[module boundaries](../../MODULES.md) for decisions beyond this slice.

## Exit

Approve only when an external root-only client demonstrates **all four**
outcomes, real disk and memory clients agree, incremental storage growth and
foreign/crossed reads are tested, P00 checks survive, and the integrated
branch passes [Verification](VERIFICATION.md). No target is involved.
No empty modules, guessed conclusions for unanalyzed syntax, skipped
earlier safety assertions or certification of later functionality.
