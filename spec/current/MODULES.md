# Checker ownership and module contracts

> This chapter describes the compiler before the redesign. The [high-level design](HLD.md) and the [low-level design](lld/README.md) apply to new code. Each section here is removed when the part that replaces it is complete.

Design from the decisions the compiler must make, not the files or receiver
methods of another compiler. The implementation is new handwritten portable
source. No imported checker, generated starting tree, Go package layout,
monolithic `Checker` object with helper files, extension interception or
parallel type authority. This document refines the [component boundaries](LLD.md).
It assigns responsibility, **not** an instruction to generate empty modules.

## 1. Divide questions, not line counts

A semantic module owns a decision, the typed records that express it, and
tests that distinguish that decision from the nearest wrong one. Its public
functions take only the relevant read views, the precise input, and any
owned builder that they are allowed to modify. Use named exports. Split
around 600 lines by **semantic responsibility**, earlier when invariants
differ. A short file forwarding 150 operations to one hidden object is
still a single oversized checker.

```text
  syntax + bound identities          project contracts
              |                             |
              +------------+----------------+
                           v
      type formation / kinds / signature relations
                           |
             +-------------+---------------+
             v                             v
    expression positions           body and instance requests
       |        |       |                  |
    places   calls   scalars               |
       |        |       |                  |
       +--------+-------+------------------+
                        v
           selected uses + source edges
                 |                |
        static requests      access and exit facts
                 |                |
                 +---------+------+
                           v
             session closes dependencies
                           |
               checked program ownership
```

Dependencies **between answers** can be cyclic. Code imports and mutable
ownership must not be. For example an array extent can require evaluation
of a checked call. Type formation records the bound demand. The driver
obtains the result and resumes formation. Evaluation cannot recursively
open the binder or mutate the caller's type table.

## 2. Owner map

These paths are relative to `src/`. Each row below is a cohesive operation
family; an owner can use private leaves. Public result names are conceptual
nominal types. Only the listed owner chooses the answer. Users of the result
may validate identity and preconditions, not recompute it.

| Owner | Gets | Returns or updates | Distinguishing unit case |
| --- | --- | --- | --- |
| `syntax/scan` | Bounded text cursor | Token, range, line break, literal slice | A non-BMP identifier before a raw integer |
| `syntax/expressions` | Token cursor, precedence and angle context | Expression nodes and argument ranges | Nested generic closer versus shift |
| `syntax/declarations` | Token cursor and syntax builder | Headers, type syntax and bodies | Origin name is not parsed as a quoted string |
| `binding/modules` | Package-scoped mappings, module inventory and actual specifiers | Source closure, resolved module and canonical export identities | Relative alias versus independent package |
| `binding/scopes` | Headers, scope and source positions | Ordinary and receiver bindings | Shadowed conversion |
| `binding/core` | Canonical declarations, actual resolved use | Exact compiler/library role | Alias works, same spelling fails |
| `types/formation` | Bound syntax and kind environment | Type head, component keys, unresolved static dependencies | Unapplied family versus applied type |
| `types/substitution` | One binder environment and type key | Capture-free canonical application | Repeated variables and distinct nested binders |
| `types/relations` | Canonical types, declared bounds | Exact, inclusion, conformance or mismatch witness | Same structure without implements |
| `types/scalars` | Token digits or typed operands, domain and policy | Exact value, result domain, fault or invalid fit | Single versus double rounding |
| `types/storage` | Declared stored paths and selected arguments | Containment, capability and obligation facts | Phantom argument versus stored editor |
| `signatures/headers` | Bound declarations and types | Formal, receiver, result and callable contracts | Method and free function receiver count |
| `signatures/interfaces` | Applied claims, requirements and class members | Verified member per claim and requirement; eligibility of the interface as a value type | A concrete self argument is legal in a bound, not through a hidden receiver |
| `signatures/origins` | Signature parameters and stored slots | Declared origin relation | Same-typed inputs in opposite result paths |
| `signatures/external` | Actual declaration and source contract | Checked foreign requirements | Unrelated overload or escape |
| `check/expressions` | One node and expected position | Typed use, scalar constant fact or demand for a child | Built-in sum versus pure ordinary call |
| `check/places` | Bound root, storage type and selected projections | Place path, authority requirements and bounds | Whole union versus proved payload |
| `check/candidates` | Member visibility, receiver and family slots | Unique candidate identities, no selection | Two operands expose one operator |
| `check/inference` | One candidate and typed/latent arguments | Private substitutions and applicability | Mismatch on repeated K |
| `check/selection` | Candidates, ranks and independent refinements | Winner, required flow fact or conflict | Circular dependency versus fresh test |
| `check/calls` | Selected declaration, interface slot or callable use, positions and actuals | One invocation with handoff, dependency, effects and result | Same receiver use with two runtime implementations |
| `check/patterns` | Selected test and normalized alternatives | True and false subsets | Root union versus nested type argument |
| `check/captures` | Free actual uses and capture syntax | Ordered environment and invocation needs | Writable capture under read-only call |
| `check/statements` | Typed source actions and active scopes | Successor points and continuation identity | Continue through finally |
| `flow/initialization` | Owner paths and event stream | Definite initialization, possible ownership, holes | Later field installed first |
| `flow/loans` | Place identities, supporting grants and use demand | Conflicts, suspension and end facts | Parent loan suspended by one child |
| `flow/escapes` | Actual origin paths and declared relation | Instantiated result provenance, storage checks | Guarded view escaping via a generic |
| `flow/cleanup` | Owned state, pending action and scope boundary | Ordered releases and terminal obligations | Failed argument versus failed callee |
| `flow/effects` | Operations, contracts and dependency facts | Monotone exit-specific summaries | Field mutation versus whole replacement during drop |
| `flow/suspension` | Continuation liveness and transfer facts | Permitted retained state, close obligations | Dead read versus held guard |
| `evaluate/eligibility` | Reached checked effect | Permission or prohibited dependency | Clock hidden beneath an ordinary call |
| `evaluate/execute` | Checked uses and finite frames | Exact evaluation result or cause | Resource stop during recursion |
| `evaluate/materialize` | Completed value and dependencies | Owned constant data | Pointer or borrowed view cannot escape |
| `check/instances` | Exact declaration, substitutions and selected deliveries | Interned key, queued body and actual dependency, including witness entries | Same-key recursion versus growing recursion |
| `check/session` | Typed work and completion states | Scheduling, limits and diagnostic collection | Repeat request from another caller |
| `checked/finalize` | Closed input graph and results | Owned checked program or invariant failure | Wrong context with matching local ordinal |

The table does not require a distinct heap object, public interface,
queue or package per row. A normal function with a direct value return is
the default. Share common typed keys and growable storage; do not combine
unrelated policy into a central `utils` module.

## 3. Mutation and lifetime

- One compilation owns the immutable sources and completed tables. The
  currently building owner alone appends to its table. A later consumer
  gets read access or owns a completed value. Never store references to
  vector elements across growth, callbacks into the scheduler or suspension.
- Keep short-lived facts per body or trial. An overload candidate may
  append to **its own** scratch storage, not publish a speculative type
  decision, take an argument or invalidate another candidate. Retain only
  the winning substitution and the necessary failure explanations.
- Use typed offsets and ranges into owned sequences. An operation that
  needs mutation receives that specific table, not a complete session.
  Narrow immutable dependencies can be borrowed simultaneously. Avoid the
  false convenience of a shared mutable checker passed everywhere.
- Mark a dependency as pending by its actual result kind and key. A
  completed result is immutable. One consumer cannot mutate the completed
  header to make a later call fit. Pending records cannot be selected as
  ready values.
- Statements supplies predecessor edges; flow propagates arm facts and
  invalidations over them. Selection identifies which facts affect a choice.
  The session schedules these dependencies and returns an unresolved cycle to
  selection for the [source diagnostic](CHECKER.md). The scheduler never
  chooses an overload. The instance owner substitutes an established choice.
- A driver dispatch over work **kinds** is acceptable. A driver switch
  understanding numeric operators, syntax forms, call modes or drop
  behavior is a misplaced semantic owner. The same applies to a visitor
  with one central method for every type operation.

## 4. A concrete dependency trace

For `left * right` where the operands are matrices:

1. Expressions asks for operand facts once. Candidates gets participating
   declarations and the resolved multiply slot. It does not evaluate the call.
2. Inference checks repeated K and constructs the substitution in temporary
   storage. Selection compares ranks. Neither module may read runtime input,
   manipulate grants or choose an output layout.
3. Calls instantiates that exact signature, prepares both reads and asks
   Instances for the target key. The key does not contain a body copy.
4. Statements records the normal and possible failure paths. Loans checks
   access. Effects composes the source summary. Evaluation executes this
   operation only in a required static request.
5. Finalization verifies actual endpoint and contextual identity. The
   backend does not know how to match K, search for operators or check
   permissions. It receives one typed invocation.

Changing the overload ranking has one owner and one unit suite. Changing
the storage of an integer literal has a different one. Neither requires
editing an enclosing checker class. An end-to-end test must still catch a
winning candidate being wired to the wrong invocation.

## 5. Review requirements

At each package review, inspect the concrete signature of every new
cross-owner operation. Account for every mutable parameter, long-lived
allocation, external dependency and condition that could be decided twice.
Exercise both the small component and the public source path. Include
a fresh client of the exported types so private imports cannot hide cycles.
Reuse the normal build and existing tests; do not add a framework to count
modules or enforce a file-length threshold. A dependency is justified by
an actual answer the caller needs, not by another compiler's module list.
