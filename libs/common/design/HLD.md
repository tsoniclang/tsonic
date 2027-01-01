# Standard libraries and shared runtime

## Public library boundaries

An operation has one public owner. Use the language for built-in operations and import a subject for additional behavior. Program services can consume value and delivery modules. Shared implementations sit below both. An HTTP service can accept a live URL without making address parsing depend on the service. Callback registration, synchronous access and task delivery warrant distinct interfaces only where lifetime or behavior differs.


The package `@tsonic/globals-native` supplies `js:` from `libs/modules/js/native`. The package `@tsonic/node-native` supplies `node:` from `libs/modules/node/native`. Each supports C#, Rust and Mojo. The JavaScript providers remain separate. An application installs one provider of each prefix for its target. Its imports keep their spelling. The JavaScript library contracts and common observable cases define the public forms.

For [integer arithmetic](../../../docs/language/VALUES.md#explicit-integer-operations), `common:wrapping` re-exports the public modular operations and supplies a class `Wrapping<T>` for generic arithmetic. An application can define the same exports and class. `common:checked` checks one operation per call and reports a language error. Neither choice changes arithmetic inside argument expressions.

## Forward text search

For each target with complete scalar-preserving search and ordering,
borrow the source and pattern for one native operation. A hit is a
boundary in the original text. Its owner and all caller-provided offsets
remain subject to the same checks as ordinary search. Compare by Unicode
scalar value, independent of target encoding.

## Map lookup

The common library owns entries, insertion order, equality and release.
A target that supplies a complete native ordinal text hash uses it on
the borrowed key. The process chooses a stable hash for equal text,
independent of backing storage. Table placement has no effect on
iteration. Compile-time evaluation uses a fixed hash and no host state.

## Source ownership

Each package is its source tree. Keep one set of declarations, validation, public errors, protocols, internal names and external rules for all three targets. Use ordinary package resolution. No private module is a public entry. The compiler knows no library names.

* `common:threads` is the public module for dedicated threads and pooled jobs. The caller transfers one job. On native targets the dedicated handle has one join right and a pooled task belongs to its executor. JavaScript refuses reached cross-thread jobs. [Thread contracts](LLD-tasks.md) define the providers.
* Other `common` modules hold the private ets parts used by runtime and libraries. Each part has one implementation. Both providers and target support use the same resolved instance, including its types and registrations. Common parts cannot import the providers.
* `platform-csharp`, `platform-rust`, `platform-mojo` and `platform-js` supply the private `platform:` prefix for their respective targets. Each package contains only its typed platform declarations and ets adaptations. Keep one contract for each shared operation in `common`. Normalize different host forms at this boundary. No target-specific source overlay or override of an external fact.
* Build platform-rust once per system as one library. Export every contract operation that can cross the boundary. C# and Mojo use that same library for operations they need after first checking their own exact facilities.
* `test` holds common cases, package checks and checks of the supplied operations.

Use the target's own supported operation when it has all required behavior. Otherwise compile the necessary shared ets into the program's own target. Choose once during compilation. Propagate a failure under the chosen contract. Expose no platform type through public signatures. A new primitive, unsafe operation, foreign binary or handwritten native file needs a separate core decision.

### Text positions

A Position stores one native offset. It carries no text, owner identity or loan.
Comparison orders offsets. An operation that needs text takes it as the
receiver and validates the supplied boundary in that text. A different text
with a valid boundary at the same offset is indistinguishable. Keep the text
once in the enclosing reader when a scan must resume later. Trimming lends
a range of the receiver without copying its backing text.

Common code validates caller-supplied positions and chooses the search
algorithm. The start built from the searched text is valid by construction.
A single native unit has no nonempty proper prefix. Forward search can
locate that unit directly in the borrowed text and return its absolute offset. The
selected platform can provide this unit operation when it preserves the
native coordinate system. Start at the validated boundary on every target.
Advancing a search through a text must never rescan an earlier prefix.
Only common code constructs a position.

Text comparison orders Unicode scalars. The selected scan may use a
platform primitive that returns the same order over borrowed inputs.
Evaluation uses the ordinary scalar walk.

### Incremental hashes

Keep one bounded state per stream. A copy can receive different bytes.
Reading a digest leaves the original state available for another update.
A target can select a host engine only when it preserves these properties
and the thread contract. The JavaScript target uses common state for
streams and Node for complete messages. Only SHA-384 and SHA-512
compression on JavaScript uses pairs of 32-bit halves internally. See [hash state](LLD-crypto.md#2-hash-state).

## Dependencies

Use only the project's own libraries and the target owner's facilities. C# uses .NET and Microsoft packages. Rust uses std and approved Rust project crates. Mojo uses the Modular standard library. JavaScript uses Node. Review indirect dependencies separately. Do not include C libraries, @types/node or undici-types, including in tests.

## Transport

Exclude TLS. Omit `node:tls` and `node:https`. Keep plain HTTP, TCP, cleartext HTTP/2, ws, non-network URLs and inert request metadata. Refuse secure transport before lookup or connection, including redirects. Keep normal URL parsing and cryptographic digests independent of transport. Do not silently downgrade.

## Delivery

Use one version of the private parts for runtime and libraries. Resolve and compile only reached operations for each program. No unconditional host library, extra event loop or worker. Verify the lossless transfer from the six previous sources before revising their contracts. Keep those packages as reference snapshots until the replacement passes all three targets. Incomplete replacements stay private.

## JavaScript packages

The libraries repository also owns `globals-js` and `node-js`. They call Node directly because Node already supplies these operations. A common part used on JavaScript still obtains its platform operations from `platform-js`, just as the other targets do. JavaScript pays for only the common parts it uses. Each directory contains the whole package. Transfer the tracked tree unchanged from a named commit, verify its Git tree identity and then adjust packaging and checks separately. Keep its published name. Place observable cases for each operation once under `test/contracts` and use them from all supporting targets. Keep installation and platform-specific cases with their providers.

## Repository layout

Place the `js:` and `node:` providers under `libs/modules`, platform packages under `libs/platform` and public library packages under `libs/packages`. Keep shared runtime and library sources in `libs/common/src` and their [design](LLD.md) in `libs/common/design`. Keep the [native source check](../../test/architecture/native-files.test.mjs) under `libs/test`.

## Dependency direction

The private target packages form the bottom layer. Common pins all four and imports the private platform prefix directly. Select exactly one provider per target. Public libraries and compiler wrappers pin common. A target or host package cannot import common or a public provider. Place plain boundary types with their operation. The compiler attaches failure information at its origin. The consuming platform reads the Rust service result. Contract data belongs only in the repository.

## Demand for private operations

Begin with the public operation or the actual language runtime request. Write the behavior once in ets. The public providers own adaptation. Common owns shared behavior. At a system boundary, or when an exact native primitive exists, reuse the smallest sufficient checked operation. Only a real consumer justifies a contract. Only a contract with such a consumer justifies a target supplier. Export eligibility follows the contract and its types, independently of which consumer links the symbol. A package, implementation or planned feature cannot justify itself.

Enforce this direction in repository checks. Begin the transition with an empty contract, platform and host set. Keep the shared ets and its public cases. Retire the previous catalogue and supplier packages together. Use history to recover a needed implementation after reviewing it against the new demand. Restore dependency edges only for actual suppliers. The supported roots are node:, js:, the language and its compiler provisions, json, memory, simd, pointers and gpu.

## Compression

One incremental implementation in common supplies Node buffers, tasks and transforms, web transforms and response decoding. Providers choose public options, the framing and the treatment of trailing bytes. Common owns the cursor, checksums, limits, progress checks and the algorithms shared by those uses. Hold at most the current input and one output chunk in the driver. Stream queues and backpressure remain with the stream owners. Whole-buffer callers collect chunks explicitly. See LLD-compression.md.

## Performance observations

Use one clock origin and timeline per executor for js:performance and node:perf_hooks. Common owns record selection, observation and sampling. Providers own their public options, result classes and error delivery. Only the executor knows how long it was idle. See LLD-performance.md.
