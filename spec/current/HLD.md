# High-level design: one checked source, independent targets

A programmer needs to know what is legal, what operation was selected
and what it costs. A target needs to know exactly what to implement. The
frontend answers the first two once, without choosing physical storage.
The target answers the last under its own execution model. A backend cannot
make illegal Tsonic legal or substitute an easier operation.

## Boundaries

```text
+-----------------------+       +------------------------------------+
| Project adapter       |       | Core + library declarations        |
| files, packages, CLI  |       | foreign source contracts           |
+-----------+-----------+       +------------------+-----------------+
            |   immutable source inventory         |
            +--------------------+-----------------+
                                 v
+--------------------------------------------------------------------+
| Handwritten Tsonic frontend in TypeScript; no platform or target IO |
|                                                                    |
|  +----------------+      +-------------------+      +------------+ |
|  | Scan and parse |----->| Bind declarations |----->| Signatures | |
|  | one syntax AST |      | modules + scopes  |      | and kinds  | |
|  +----------------+      +-------------------+      +-----+------+ |
|                                                           |        |
|  +----------------------+       +-------------------------v------+ |
|  | Eligibility, exact   |<----->| Check bodies and instances     | |
|  | constant evaluation  |       | select calls, effects, places  | |
|  +----------------------+       +---------------+----------------+ |
|                                                 v                  |
|  +----------------------+       +--------------------------------+ |
|  | Finalize source uses |<------| Flow, loans, exits, cleanup    | |
|  +----------+-----------+       +--------------------------------+ |
+-------------+------------------------------------------------------+
              | either diagnostics OR
              v
+--------------------------------------------------------------------+
| Checked source: original syntax + declarations + types + decisions |
| Per use and instance; closed operations, obligations and exits     |
+-----------+----------------------+----------------------+----------+
            |                      |                      |
            v                      v                      v
+-----------------------+  +------------------+   +------------------+
| JavaScript project    |  | Future native    |   | Inspection and   |
| first target          |  | targets          |   | diagnostics      |
+-----------+-----------+  +------------------+   +------------------+
            v
+-----------------------+
| Execute emitted ESM   |
| independent observer  |
+-----------------------+
```

Each backend sees the **same** published source. There is no JavaScript
phase between the frontend and a future native consumer. Target-specific
operations, provider selection, naming constraints, lowering, cost checks,
output AST and printing stay on the other side of the boundary. No target
is required to implement another backend's intermediate representation.

## Design decisions

1. **A new language needs its own checker.** The source `small + wide` can
   be valid under a single numeric domain and invalid here. Borrowed result
   origins distinguish otherwise identical signatures. Retrofitting these
   decisions after choosing an overload loses information. Own tokenization,
   parsing of the chosen syntax, binding and semantics. Do not fork a
   generated checker and repair answers afterward.
2. **One tree carries the author's program.** Retain exact literals, spans,
   symbol occurrences, arguments, grouping and evaluation boundaries.
   A contextual fact belongs to (use, specialization), not a mutable
   property on that tree. No bags of optional fields, open plugin metadata,
   whole-tree copying per instantiation or global latest-answer cache.
3. **Use internal graphs for actual analysis.** Module dependencies,
   execution order, storage projections and possible exits are not all
   tree edges. Represent these directly where needed. Do not publish a
   second program of generic instructions. Checked effects describe source
   events such as a pending return through finally; they do not prescribe
   labels, machine registers or state machines.
4. **The surface stays small.** Every feature in [Language](LANGUAGE.md)
   has a source operation, rule, bad example and consumer. Implement shared
   ownership, synchronization and collections through standard declarations
   and precise contracts, not compiler rewrites of arbitrary library names.
   No language switches for garbage collection, device scheduling, or
   platform memory models.
5. **No hidden assumptions.** A missing expected guarantee is a source,
   input, limit or target diagnostic, never a weaker typed result. The source
   rule for a copy is independent of whether it can be elided on one machine.
   Keep value widths, selected operations, visibility, ownership, live grants,
   error and cleanup order intact. Never ask users for extra annotations to
   repair a compiler phase ordering error.
6. **One complete program or none.** Signatures can support mutually
   recursive calls without first completing the callee. Resolve cyclic
   effects monotonically. Reject circular evaluation, self-dependent overload
   choices or unresolved storage instead of letting partial observations
   escape. Repeated checking does not extend an already published program.
7. **Decide at the source, consume at the point of need.** An enclosing
   body is not a prerequisite for every fact inside it. Flow owns the
   lifetime of an acquired value; evaluation can need that lifetime while
   checking the same expression. Distinguish a private candidate, a
   selected use inside the current check, and a published decision.
   Retrying a check discards its private consequences together. No
   consumer may reconstruct a missing decision from the syntax or from
   a target's storage conventions.

### Polymorphism without class inheritance

The checker fixes **which operation** the caller means. The receiver can
determine **which implementation** runs. These are separate decisions.
Classes have no base classes, overrides or inherited storage. Both value
classes and `@reference` classes can explicitly implement an interface.
The decorator controls identity, not dispatch.

| Source receiver | Meaning of `s.area()` |
| --- | --- |
| `s: Square` | The method on Square. Direct call. |
| `s: T` with `T extends Shape` | Select the requirement once. For `T = Square`, link the verified Square method at specialization. |
| `s: Shape` | Select the same requirement once. The receiver supplied to this invocation carries the implementation. Two calls to one entry can run different methods. |

Use the ordinary interface name. There is no `dyn` primitive, compiler
marker or second kind of interface declaration. A function value likewise
supplies a callable at execution, but does not select a receiver method.
All use the [same invocation contract](LLD.md#5-read-surface). No runtime
overload resolution, structural object test or member-name search.

The frontend proves each concrete delivery to the interface and preserves
the actual payload's access, origins and cleanup. It does not prescribe a
table layout, heap box or wrapper. Only a genuinely variable receiver needs
an indirect choice. Direct calls and concrete specializations pay no
interface cost merely because the class declared `implements`. See the
[source example](GENERICS.md#interface-values) and
[checked data flow](implementation/P04/RESOLUTION.md#interface-delivery-and-invocation).

## Components and isolation

| Owner | Sole responsibility | Independently observable example |
| --- | --- | --- |
| Project adapter | Read files, configuration and installed package inventory; present owned data | No parsing imports or asking a platform loader what a specifier means |
| Syntax | Exact source, tokens, diagnostics, AST and child order | Signed minimum and separator spelling before numeric conversion |
| Binding | Resolve specifiers and source closure, declaration identity, scopes, re-exports, intrinsic roles and visibility | Two paths to one module agree; two installed instances stay separate |
| Types | Nominal and applied types, kind checking, signature relations, scalar operations | `Twice<Box,int32>` has two applications, not a runtime constructor |
| Checking | Contextual expression meaning, checked endpoints, argument roles, places and control exits | A constrained call keeps one requirement and binds its verified implementation per instance |
| Static evaluation | Demand, eligibility, exact values and deterministic limits | Same code with and without an explicit evaluation request |
| Flow | Initialization, access conflicts, origin substitution, obligations and cleanup | Handler observes a write before a failing call; a moved argument stays consumed |
| Publication | Validate closure and issue session-scoped read-only results | Foreign instance cannot be attached to an equal-looking occurrence |
| JavaScript | Its own representation choice, provider admission, lowering and generated project | `int32` multiplication uses the operation selected by source checking |
| Driver | Compose adapter, checker and one explicitly selected consumer; render diagnostics | Read checked source without generating JS or installing a backend |

These are logical components, not ten packages, daemons or framework
interfaces. The checker is a collection of independently callable decision
owners, not a large checker file or one mutable object spread over many
files. [Module contracts](MODULES.md) assign the actual decisions.
The pure core takes data and returns a result. Nothing in it
reads the process, filesystem, network, environment, locale, wall clock,
module loader or target machine. IO failures are distinguished from source
diagnostics. [Self-hosting](SELF-HOSTING.md) constrains every portable
module starting with the first scanner token. Node is the seed host, not
the compiler's data model. A CIL or Mojo build changes the execution
environment and platform bindings, not the algorithms or their source.
Until a reproducible self-build replaces the stock TS seed, the portable
implementation uses the common strict subset. Keep TypeScript syntax,
named exports, explicit `.js` relative imports, fixed records,
exhaustive discriminants and typed results. No `any`, unchecked casts, dynamic
property creation, runtime freezing or reflection as correctness mechanisms.

## The critical path, by example

```ts
function advance(target: mut<int32>): void { target += 1; }

function tick(pixel: mut<Pixel>): int32 {
    advance(pixel.red);
    return pixel.red;
}
```

1. Parse `pixel.red` twice. The two occurrences have different identities.
2. Resolve one local parameter, one actual declared field and one function.
   The signature supplies exclusive access and a fixed-width scalar.
3. Select the first field **place** as argument zero; it is not a converted
   integer temporary. Model the loan and the write through the callee.
4. End the call-duration loan on both exits unless a result carries it.
   The second occurrence reads the updated field. Reject a read-only
   `pixel` at step 3. No target may make the program succeed by cloning it.
5. Publish original uses, binding, parameter mode, type, selected addition
   and write. A target can substitute a native reference, direct field code
   or another proven-equivalent realization. JS sees neither a requested CIL
   byref nor a Rust-specific lifetime.

## Scope and repository ownership

- The Tsonic repository owns the language, frontend, platform-independent
  API, its adapter boundary and source conformance tests. One product entry
  and one source authority. Do not add the new checker to Microsoft source,
  GoToTS transforms or the stock TypeScript SDK.
- The JavaScript project owns a consumer of that API and its execution
  tests. It is not an embedded printer inside the checker. Keep tooling
  that builds TypeScript distinct from software which compiles Tsonic.
- A standalone TS compiler can be useful to build the implementation, or
  as a grammar reference during design. Neither is a runtime dependency of
  the new checker. No preservation of accidental historical compiler
  contracts, bootstrap behavior or stock TS acceptance is required.
- Rust, Mojo and CIL are feasibility constraints on the **design**. The
  present product milestone ends at executed JS. No C# source backend,
  native binary builder, device runtime or policy change for binary delivery
  is part of this work.

See [LLD](LLD.md), [Checker](CHECKER.md), [JavaScript](JAVASCRIPT.md)
and [Plan](PLAN.md).
