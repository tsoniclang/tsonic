# Host: high-level design

**Decision for review.** Host checks a TypeScript project with its declared
Tsonic source extensions. Its output is the checked source program, with the
original syntax trees and typed answers about them. A successful check means
source acceptance, not that a particular platform can implement the program.

Read [language boundaries](LANGUAGE.md), [detailed design](LLD.md),
[acceptance cases](TESTING.md) and [delivery order](PLAN.md) together.
[Workspace policy](workspace-agent-policy.md) governs engineering practice.
This document specifies a product boundary, not a release or a claim that
any of these tests have run.

## One representation

    source files + project settings + selected declaration inputs
                                |
                  Host: prepare source request
                                |
                                v
            one TSTS session, with source extensions
           resolve -> parse/bind/check -> finalize facts
                                |
                                v
                  Host: decide source outcome
                     /                       \
          failure: reason/diagnostics accepted: CheckedSource
                                      |      |          |          |
                                    roots  syntax   queries    typed facts
                                      +------ same program --------+

The arrows describe ownership, not a new sequence of compiler passes. TSTS
owns the internal order of file discovery, binding, checking and finalization.
The Host boundary is an in-process library. Reading an accepted result needs
neither another compiler run nor a serialized reconstruction.

A source tree is not just its nodes. A property name alone cannot distinguish
a local variable from a re-export or choose the getter and setter of a
compound assignment. A type alone cannot distinguish a quoted constructor
from one executed now, or two different declarations of the same shape.
The answer is the **original node in its context**, plus the checker decision
and the specific extension fact, when applicable. Neither a bare parse tree
nor a separately lowered program is the contract.

## Ownership

| Responsibility | Owner | Boundary |
| --- | --- | --- |
| Project request | Host | Accept a complete, explicit source environment. Select the source semantics extension from its declared inputs. |
| Source language | TSTS | Resolve files and imports, parse, bind, type-check, select overloads, narrow values, maintain symbols, source ranges and diagnostics. |
| Tsonic declarations | Source library authors | Supply the actual declarations and typed declarations of their extension identities. An import spelling is not a language rule. |
| Extension facts | TSTS source semantics extension | Attach typed facts to authentic compiler subjects. Host uses the exported keys and source queries, not a separate store. |
| Residual source rules | Host, only for a demonstrated source-language gap | Check the missing relationship using existing answers. Do not restate an existing rule or attach a duplicate fact. |
| Source outcome | Host | Retain the authoritative diagnostic streams. Publish a successful program only if required checking and source rules succeeded. |
| Use of the result | Consumer, outside Host | Read the actual program. Decide implementability, representation, code generation and execution separately. |

## Module architecture

One library and one public operation. The solid path runs for ordinary
projects. The lower half is the internal boundary for declaration work,
not a second compiler or an active extended check.

    @tsonic/host -> checkSource -> project/request
                         |------> one TSTS session
                         +------> project/outcome -> CheckedSource or failure

    source/modules -> independent language families -> source/declarations
             |                     |                         |
             +---------------------+-------------------------+
                                   |
                       @tsoniclang/tsts public types

A feature owns its declaration constraints and any necessary rules for
using that declaration. Do not mirror the feature tree under separate
declaration, validation and semantic hierarchies. A feature that needs
only a declaration has no checker. No feature imports another feature.
Only module assembly knows the set of features.

The SDK owns the actual selection. For example, a renamed export and a
local variable of the same function type can share a signature declaration
but have different selected callee declarations. Use the compiler's
application at the occurrence, never a Host pair of a declaration and
a separately supplied call. Selection does not imply an extension:
it must be the configured export in the appropriate namespace.

The declaration boundary checks what the SDK cannot safely infer from a
list of marker declarations: overlapping module identities and multiple
meanings for a single export in one namespace. No feature registers
itself. Ordinary checking does not construct or scan any module inventory.

CheckedSource is a statically restricted view of the actual checked object.
It is neither a second representation nor a security membrane. Clients
receive the original syntax and source queries. Host does not publish
compiler internals, a generic annotation bag or an extension loading API.
Expose extension answers through the appropriate typed source relationships
as each real producer is connected. Never advertise an inactive capability.

Keep modules local and functional. A family owns only its source-specific
distinctions. Families do not call each other's checkers; shared selection
belongs at the real compiler boundary. Components can be exercised without
running downstream tools. See [module contracts](LLD.md#module-contracts)
and the [checkpoint boundary](PLAN.md).

## Non-negotiable properties

1. **Preserve everything the compiler supplies.** The consumer can reach every
   published source file, including declaration inputs, all original children,
   syntax distinctions, and the same source, symbol, type and signature
   answers. No allowlist of understood syntax gates ordinary TypeScript.
   Missing compiler support is a reported limitation, never a guessed answer.
2. **Add only source meaning.** An extension describes a distinction the author
   or the checked declaration made. For example, signed width is source
   meaning; the physical representation of a union is not. An explicit
   declaration from a platform library is still a declaration, not a reason
   to branch on the library in Host.
3. **One owner per answer.** Do not create new node kinds, a second symbol
   table, a parallel type checker, call resolution, expression evaluator,
   control-flow model or target-independent imitation of a target compiler.
   Do not mutate TSTS objects. Use its own typed fact resolver.
4. **Preserve execution distinctions.** An assertion is not a runtime guard.
   An actual test, side effect, suspension or exception is not an annotation.
   Host performs no source execution, metadata evaluation by invocation,
   desugaring, synthetic control flow or target lowering.
5. **No speculative infrastructure.** No plugin manager, persistent cache,
   schema generator, wire format, custom verifier, toolchain runner, CLI,
   incremental server or global analysis pass is required to check a project.
   A consumer request for one of these is not itself a source requirement.
6. **Portable by construction.** Use strict, direct, statically typed data
   and functions. No reflection, patching nodes, prototype tricks, hidden
   fallback or generic metadata dictionary. Future native compilation of
   the toolchain does not justify another representation or a second
   compiler adapter today.

## What the result means

For an imported, renamed signed integer type inside a discriminated union,
the source still contains the alias, written union arms, discriminants and
access expression. TSTS knows the declarations and the narrowed type at
each use. The numeric fact belongs to the selected primitive use, not to
every value with the same structural type. Host does not create a union
class or tag, flatten the source into a list of operations, or choose a
numeric storage type. A type error anywhere checked by this project remains
a source error regardless of later execution.

The design is complete when these properties hold for ordinary syntax and
for the declared extension families, and a consumer can observe them from
Host alone. Passing source checks must never be presented as evidence of
emission, performance or execution on any platform.
