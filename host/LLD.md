# Generating the shared Rust library

## Checked input

Build a typed reader with the same compiler input as a backend. Its input is a checked Program. Read each root entry, its actual definition, call signature, modes, closed types, effect and source identity. Resolve the checked types recursively. Retain the Rust writer's actual binding for each entry. A build of the supplier invokes this reader before losing its checked program. Keep the read graph as ordinary data for the deterministic generator. Never introspect an opaque JS program handle.

Sort the actual Rust library exports by module segments and operation name in byte order. Match each to exactly one checked package, root module and operation. Use the writer's ordinary export selection. Do not ask for a second list. Reject duplicate keys, mismatches, missing named shapes, borrowed results, escaping loans, executor-only forms, open types, callbacks and tasks. Identify the selected operation and field path. A development inventory can report incomplete exports. A release must include every selected operation. The platform test separately compares the set and signatures with its own catalogue and executor classification.

## Version 2

One description produces the Rust entry, both imports and their typed conversions. Encode package name, version, successive module components and the operation with decimal UTF-8 byte lengths, underscores and the corresponding lowercase hexadecimal bytes. The configured prefix, version 2 and a disjoint role tag precede those components. Scope archive, operation, take, release and resource helpers separately. Each entry uses the system calling convention. Inputs keep declaration order. Use fixed-width integers and IEEE floating values directly. Encode boolean as a byte restricted to zero or one. Pass text and bytes as a borrowed pointer and UInt64 byte length each. Pass each composite as one checked encoded span. Empty spans need no pointer. The last two arguments are a caller-owned output pointer and its exact UInt64 capacity.

Return a UInt32 status. Zero means an exact fixed success. One means an owned variable success. Two means an owned failure. Three means malformed boundary input. Four means a caught service failure outside the operation. The output area has the greater of 24 and the fixed payload size, or 24 for variable payloads. On fixed success write exactly the fixed payload at the start and clear all spare bytes. On ticket status write three little-endian UInt64 values, slot, turn and payload byte count, in that order. Validate the capacity and every argument before invoking the supplier. Do not unwind over the boundary. No retry of the supplier.

Store variable bytes once. Arm release immediately on seeing a ticket, before conversion or allocation. The generated take entry accepts slot, turn, output pointer and exact length. The release entry accepts slot and turn. Serialize claims, check the turn and length before claim, allow exactly one successful take or release, and keep a rejected take releasable. A failed call cannot publish a partial result. Keep errors separate from success even for infallible operations with malformed inputs.

## Layout and ownership

Use little-endian fixed widths without record padding. Retain floating bits. Write a UInt64 byte count and strict UTF-8 for text and a UInt64 element count followed by elements for dynamic sequences. Fixed arrays have exactly their declared extent without a count. Use field declaration order and a UInt32 case ordinal plus its checked payload for a union, including null. Reject unknown ordinals, excess bytes and length overflows. A mutable output must declare exactly when it commits on success and failure. Never keep a loan after return.

A failure uses the checked kind ordinal, the checked native-code alternative and payload, then message and origin text. Preserve the native kind even when a code is absent. Resolve its shape once for the build. Never convert a message to a kind.

Service-owned values have typed slot and turn. Claim a live lease under the table lock and call only after unlocking. Retire before close, cancel registrations and release the owner after the last lease. Exhausted turns never wrap. A poll number may be borrowed only during an active poll lease. Never adopt a local descriptor from a remote number. Retire unpublished resources on error or abandonment, including nested results. Only the narrowly approved range, export and import sites of part 16 section 5 may use unsafe operations. Proofs cover representability, initialization, one live allocation, stability, disjoint exclusive output and return-bounded lifetime.

## Cases

Cover scalar limits, negative zero and NaN payloads, noncanonical booleans, embedded NUL and invalid UTF-8, byte counts, empty spans, trailing bytes, omitted and unexpected fields, null alternatives and nested arrays. Check close during an outstanding lease, stale turns, competing takes, abandoned failures, cancellation before publication and refusal without executing the supplier. Compare all three generated signatures with the single checked plan.
## Failure projection and binding

Take the failure detail type from the checked writer build. Resolve its reachable fields and alternatives in that same build, including kind and nativeCode. The optional absence of any system detail uses UInt32.MaxValue in place of the kind and the null code case. An actual Other kind remains distinct. Readers reject unknown cases and a native code without a kind. In development a build against a runtime lacking native detail must report that limitation. Refuse a release without native detail support.

The selected package instance, module and export identify the checked operation. The emitted Rust symbol already contains every module prefix needed to call it. Prefix it once with crate::. The service takes a ticket by slot and turn with an exclusive output range of exactly its length. Both service operations return the same UInt32 boundary status.
## One producing build

Compile the reader in the same compilation as the Rust writer. A program handle belongs exclusively to that instance. Even two builds of the same compiler revision can use different internal union tags and omit different unused layout evidence. Never move the handle between them. Use the ordinary target input extension to include both entry sets in a host build. For a writer operating outside JavaScript, project the plain operations and reachable shapes in that same writer before handing them across. Only detached records and emitted bindings can move between builds.

For a checked root supplied as a relative file name, its path without the final .ts is the module path. Named dotted roots already carry the public module. Detect conflicts after normalizing the two ways of registering a root.
## Staged readers

Generate one typed ETS reader for both consuming targets under src/host, retaining the contract path, argument spellings and public name. Keep the checked operation and its transfer distinct. The reader owns encoding, strict decoding, status and lifetime. The only target-dependent sites are a statically bound system operation with checked input and output ranges and the checked construction of a failure at its original place. Never generate a native supplier for each function. Project through the ordinary foreign binding of the consuming compiler. Until both linked projections are available, keep the required facts as build inputs, diagnose missing links, and refuse release.

Pass a byte list by a call-local read range plus an exact UInt64 count. A fresh initialized output list supplies the exclusive range. Each matching projection carries the declaration identity, target, archive, static symbol, system convention, parameter order, ranges, status-specific output initialization, UInt32 result and non-retention, no-reentry and nonthrowing facts. Keep the typed declaration and its facts beside the binding input. Use the same mechanism for take and release. No unchecked call by text.

Check the whole fixed payload, including zero padding. For a ticket, obtain the two words identifying it and enter a finally region before converting the count, allocating the destination or calling take. Release any live ticket on every premature exit. Once take consumes the ticket, decode the owned bytes once and check their exact end. Preserve strict UTF-8, all bit patterns of scalar values and the distinct absence cases. Reconstruct the original error from the checked kind and code, message and place. Never hide boundary failure as an ordinary result.
## Installation failures and final assembly

A corrupted boundary, impossible status, invalid length or malformed payload is a damaged installation. Stop through the failure.damaged operation with an explanation. Preserve failure.host for a valid status 2 from a fallible operation. A contract without failure keeps its effect. Its reader finishes ticket cleanup before routing any unexpected failure to the damaged-installation stop. In particular a malformed ticket remains releasable during validation. The generated reader never treats a protocol error as a host error from a successful operation.

Assemble only into fresh build inputs. Use the writer's library root, emitted modules and generated private host module in one crate. Use the writer's emitted fault.rs for the private staged runtime, retaining its checked report definition. Leave the original runtime and all installed copies untouched. The consumer build receives its generated reader under src/host, and the archive at the exact path in the checked link.
## Direct ranges and fixed replies

Pass every read or mutable byte slice as the original caller range, with its exact UInt64 byte count. The target keeps it stable and initialized until return. Check all ranges, including pairwise disjointness for each exclusive range, before borrowing any. No intermediate list, copy, ticket or second call for those bytes. Call the supplier on that range. A mutable operation specifies the committed prefix via its successful count and leaves the suffix untouched. No progress on retry, refusal or failure unless an explicit contract defines partial progress. Unknown write obligations fail the build.

Use caller-local fixed storage for the reply, including count or retry. A fixed union occupies a UInt32 tag followed by space for its largest fixed payload. Zero unused bytes. Only a variable payload uses a ticket. Decode a fixed success in place. The Rust service allocates no separate storage for a fixed result. Keep the caller's fixed scratch separate from every input and mutable range.

Partition each resource table by slot. Hold a lock only for that slot's shard while claiming or retiring its live generation. Keep the lease through the entire call and release it after unlocking. Independent endpoints never require one program-wide lock for every read or write. Use no table on an ordinary direct Rust call.
## Package configuration

Require the package name and version, checked instance, emitted library manifest, symbol prefix, supported archive systems and checked failure detail. Keep the options as build parameters. Derive the archive name from the same scoped identity as its symbols and keep its path relative to the declaring package. Validate the emitted symbol set. Neither a library-specific contract path nor an operation name selects what is generated.

Support the combined API and the writer's detached output. For a detached build require the actual library manifest, operations and sparse shape records. Verify the root, modes, indices, shape closure and emitted binding. Separate author-provided paths from compiler type identities. Reject a reference to an absent id. Read aliases from the checked program and resolve exported record names in their declaring modules. Use the checked shape for each field and alternative. Never reconstruct fields by parsing type text. Give the author a build report with excluded local rows, incomplete rows and bindings. Publish no incomplete output.

Direct optional scalars use one fixed span for the checked tag, maximum payload and zero padding. A null case has no bytes of its own. Read a record through the writer's emitted exported accessors and construct a record by field order at the reader. Generate the matching public ETS type declaration once per module. Read a fixed sequence by its checked extent, and variable sequences by the count at that exact nesting level. Use the same element decoder and reject any count not representable in the receiving list.

## Transfer of file ownership

A fresh file can cross only through an explicitly declared same-process transfer. Preserve close-on-exec. Check the fixed transfer record before accepting it. The original owner closes on every path until the handoff. The receiving guard then closes on failed adoption or passes sole responsibility to the adopted owner. No replay or second close. A borrowed descriptor carries a call-lifetime lease and never creates another owner. Ordinary service resources keep their typed slot and turn until retirement. Never infer transfer from an integer field.
