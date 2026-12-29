# Generating the shared Rust library

## Thread of a selected operation

Keep the caller restriction of each producer operation through planning,
lowering and projection. An author with thread restrictions passes
`threads` keyed by the same dotted module and operation names as the
selected writer exports. Check exact coverage and accept only `program`
or `any`. Reject missing entries, surplus entries and unsupported values
before writing output. An unrestricted library may omit this setting.
Ticket operations and the two failure intrinsics are independent of the
producer and usable from any thread. Keep this fact in the generator
configuration. The foreign projection copies each binding's thread into
its native attribute. It never infers a restriction from a module or operation name.
The service selection owns the correspondence to its checked contracts.
Exercise both restrictions, including a call through an installed reader
from a worker which must be refused before linking.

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

Service-owned values have typed slot and turn. Claim a live lease under the table lock and call only after unlocking. Retire before close, cancel registrations and release the owner after the last lease. Exhausted turns never wrap. A poll number may be borrowed only during an active poll lease. Never adopt a local descriptor from a remote number. Retire unpublished resources on error or abandonment, including nested results. Only the narrowly approved range, export and import sites of the library contract may use unsafe operations. Proofs cover representability, initialization, one live allocation, stability, disjoint exclusive output and return-bounded lifetime.

## Cases

Cover scalar limits, negative zero and NaN payloads, noncanonical booleans, embedded NUL and invalid UTF-8, byte counts, empty spans, trailing bytes, omitted and unexpected fields, null alternatives and nested arrays. Check close during an outstanding lease, stale turns, competing takes, abandoned failures, cancellation before publication and refusal without executing the supplier. Compare all three generated signatures with the single checked plan.
## Failure projection and binding

Emit native attributes as ETS records on the declaration and on each
parameter. At every depth spell an identifier key as a name. Keep a
non-name selector quoted. Preserve order, array elements and escaped
string values, including the archive and symbol supplied by the producer.

Use the same checked operations, aliases, roles and shapes in the
combined and detached builds. Project the role of the checked host
external selected by `Program.driverRoots.host`. A role record has its
key, the ordered input type ids and the result type id. Seed the shape
walk with these ids as well as the public surface. A missing external
produces no such record. Keep operation indices independent of roles.

Fallible operations and closed resources require exactly one
`failure.host`. Reject duplicate or unknown roles, foreign ids, an open
shape or an incompatible signature. Check four arguments, respectively
`uint32 | null`, `int32 | string | null`, text and text, returning never.
Derive the three code tags from the checked second argument in order.
The kind is a public platform number, independent of union order.
Follow the [common failure table](../../../libs/common/design/LLD-text-and-graphs.md#failure-and-graph-boundaries).
In particular zero means Other. A reader imports the platform operations
for raising and reporting damage. Only the platform classifies a native
cause. A service reads that classification once through its platform.

A corrupt failure payload must stop as a damaged installation. Keep restoration of a correctly decoded failure outside the decoder’s catch. The optional absence of any system detail uses UInt32.MaxValue in place of the kind and the null code case. An actual Other kind remains distinct. Readers reject unknown cases and a native code without a kind. In development a build against a runtime lacking native detail must report that limitation. Refuse a release without native detail support.

The selected package instance, module and export identify the checked operation. The emitted Rust symbol already contains every module prefix needed to call it. Prefix it once with crate::. The service takes a ticket by slot and turn with an exclusive output range of exactly its length. Both service operations return the same UInt32 boundary status.
## One producing build

Compile the reader in the same compilation as the Rust writer. A program handle belongs exclusively to that instance. Even two builds of the same compiler revision can use different internal union tags and omit different unused layout evidence. Never move the handle between them. Use the ordinary target input extension to include both entry sets in a host build. For a writer operating outside JavaScript, project the plain operations and reachable shapes in that same writer before handing them across. Only detached records and emitted bindings can move between builds.

For a checked root supplied as a relative file name, its path without the final .ts is the module path. Named dotted roots already carry the public module. Detect conflicts after normalizing the two ways of registering a root.
## Staged readers

Each generated package names the platform package of each selected consumer
at the bridge version. Its private UTF-8 module retains an initial BOM and
rejects truncated, overlong, surrogate or out-of-range sequences. Readers
use only local modules and the platform for these operations.

Generate one typed ETS reader for both consuming targets under the package src directory, retaining the contract path, argument spellings and public name. Keep the checked operation and its transfer distinct. The reader owns encoding, strict decoding, status and lifetime. The only target-dependent sites are a statically bound system operation with checked input and output ranges and the checked construction of a failure at its original place. Never generate a native supplier for each function. Project through the ordinary foreign binding of the consuming compiler. Until both linked projections are available, keep the required facts as build inputs, diagnose missing links, and refuse release.

Pass a byte list by a call-local read range plus an exact UInt64 count. A fresh initialized output list supplies the exclusive range. Each matching projection carries the declaration identity, target, archive, static symbol, system convention, parameter order, ranges, status-specific output initialization, UInt32 result and non-retention, no-reentry and nonthrowing facts. Keep the typed declaration and its facts beside the binding input. Use the same mechanism for take and release. No unchecked call by text.

Check the whole fixed payload, including zero padding. For a ticket, obtain the two words identifying it and enter a finally region before converting the count, allocating the destination or calling take. Release any live ticket on every premature exit. Once take consumes the ticket, decode the owned bytes once and check their exact end. Preserve strict UTF-8, all bit patterns of scalar values and the distinct absence cases. Reconstruct the original error from the checked kind and code, message and place. Never hide boundary failure as an ordinary result.
## Installation failures and final assembly

A corrupted boundary, impossible status, invalid length or malformed payload is a damaged installation. Stop through the platform damaged operation with an explanation. Preserve failure.host for a valid status 2 from a fallible operation. A contract without failure keeps its effect. Its reader finishes ticket cleanup before routing any unexpected failure to the damaged-installation stop. In particular a malformed ticket remains releasable during validation. The generated reader never treats a protocol error as a host error from a successful operation.

Assemble only into fresh build inputs. Use the writer's library root, emitted modules and generated private host module in one crate. Stage the unchanged runtime and the platform crate from the producer. Both crates must refer to the same staged runtime. Never substitute a generated failure module. Leave the original runtime and all installed copies untouched. The consumer build receives its generated reader under the package src directory, and the archive at the exact path in the checked link.
## Direct ranges and fixed replies

Pass every read or mutable byte slice as the original caller range, with its exact UInt64 byte count. The target keeps it stable and initialized until return. Check all ranges, including pairwise disjointness for each exclusive range, before borrowing any. No intermediate list, copy, ticket or second call for those bytes. Call the supplier on that range. A mutable operation specifies the committed prefix via its successful count and leaves the suffix untouched. No progress on retry, refusal or failure unless an explicit contract defines partial progress. Unknown write obligations fail the build.

Use caller-local fixed storage for the reply, including count or retry. A fixed union occupies a UInt32 tag followed by space for its largest fixed payload. Zero unused bytes. Only a variable payload uses a ticket. Decode a fixed success in place. The Rust service allocates no separate storage for a fixed result. Keep the caller's fixed scratch separate from every input and mutable range.

Partition each resource table by slot. Hold a lock only for that slot's shard while claiming or retiring its live generation. Keep the lease through the entire call and release it after unlocking. Independent endpoints never require one program-wide lock for every read or write. Use no table on an ordinary direct Rust call.
## Package configuration

Require the package name and version, checked instance, emitted library manifest, symbol prefix, supported archive systems and checked failure role. Keep the options as build parameters. Derive the archive name from the same scoped identity as its symbols and keep its path relative to the declaring package. Validate the emitted symbol set. Neither a library-specific contract path nor an operation name selects what is generated.

Support the combined API and the writer's detached output. For a detached build require the actual library manifest, operations and sparse shape records. Verify the root, modes, indices, shape closure and emitted binding. Separate author-provided paths from compiler type identities. Reject a reference to an absent id. Read aliases from the checked program and resolve exported record names in their declaring modules. Use the checked shape for each field and alternative. Never reconstruct fields by parsing type text. Give the author a build report with excluded local rows, incomplete rows and bindings. Publish no incomplete output.

Direct optional scalars use one fixed span for the checked tag, maximum payload and zero padding. A null case has no bytes of its own. Read a record through the writer's emitted exported accessors and construct a record by field order at the reader. Generate the matching public ETS type declaration once per module. Read a fixed sequence by its checked extent, and variable sequences by the count at that exact nesting level. Use the same element decoder and reject any count not representable in the receiving list.

## Transfer of file ownership

A fresh file can cross only through an explicitly declared same-process transfer. Preserve close-on-exec. Check the fixed transfer record before accepting it. The original owner closes on every path until the handoff. The receiving guard then closes on failed adoption or passes sole responsibility to the adopted owner. No replay or second close. A borrowed descriptor carries a call-lifetime lease and never creates another owner. Ordinary service resources keep their typed slot and turn until retirement. Never infer transfer from an integer field. Between a successful status and adoption by the consumer only stop (failure.damaged) may leave, never an ordinary error.
## Package and archive isolation

Stage one package per selected library and version. The generated source carries native attributes for all configured consumers. Preserve the selected module paths under src. Keep only target-specific numeric bit conversion in the target's own input. The owning provider prefix and package name are ordinary supplied configuration. Archive locations are package-relative and one per system. Keep their construction in one place.

Keep the archive’s externally defined symbols to the checked public entry set for this package version. Partial-link its Rust objects together first, including the runtime and its standard library. Localize every other definition inside that unit before archiving. For ELF use a relocatable link and the object tool’s keep-global-symbols list. For Mach-O use a relocatable link and localize private definitions using the exact prefixed export list. Check the resulting definitions against the list and refuse a missing, additional or duplicate symbol. Check that unresolved Rust implementation symbols cannot bind to another archive. Leave actual operating system imports external. Never send a Rust allocation to a different archive for release. A ticket belongs to the matching package and version.

Exercise an outside package with the platform library under each consumer, first with one Rust release and then with different releases. Link both at once, exercise fixed returns, independently held variable tickets and failures, and inspect the final exported definitions. Verify both Linux and macOS before claiming coverage.
## Static and shared forms

From the same selected crate and runtime, build the static library for native linking and its shared companion for dynamic loading. Both have the same scoped basename. Use .a for the archive, .so on Linux and .dylib on macOS. Check the public symbol set, system and machine of both forms against the same plan before staging. Native dependencies of a shared object remain system dependencies. Limit the exported definitions to the planned service entries, with private implementation names localized. A native link uses the archive. A managed loader uses the companion beside it without invoking a linker in the consuming package.

The generated package records its target set, logical library name and the archive locations once in tsonic.json. Each ordinary foreign fact names that archive key and its symbol. Use src/<logical path>.ts for each exported module. Keep support modules internal by convention under a unique sibling directory. Use an ordinary target replacement only for a native bit view. Consumers do not receive build scripts, checked program data, Rust sources or an implementation dependency on this tool.

## Compound arguments

The checked shape and the public type projection together control both sides. Resolve a structural record with the selected alias and the writer’s emitted public path. Require matching public fields in order. The writer’s public constructor builds a fresh value. A nominal type requires its own binding. Never infer a constructor from private fields. Preserve the source name in each ETS declaration.

Encode a composite once, in declaration order. Keep a fixed optional scalar on the caller’s stack. Use an initialized growable byte list for nested variable fields. Share the fixed integer and tag rules with fixed storage. A fixed extent has no count. On a counted list, validate the count and its minimum span before storage growth. Reject truncated and excess bytes at every argument boundary, malformed UTF-8, nonzero unused space, invalid booleans and incorrect tags before calling the supplier. A borrowed argument refers to the decoded value only through this call. The supplier receives owned values by move. A direct byte slice keeps the existing original-range path.

Use one decoder for the selected shape wherever it occurs within an argument. Check each emitted Rust parameter form, including passing mode, against the conversion. A variable-width alternative does not reserve fixed space for its absent case. Keep counts representable by the checked sequence type. Use the same checked layout for collections of records and sequences nested in a record.

## Closed alternatives

The checked member sequence determines the UInt32 tags. Obtain case identifiers from the matching writer projection in that same sequence. Require an unambiguous checked association and validate the case count and public paths. Use the ordinary optional representation for a single non-null payload and represent a null member of a wider union as absence of its emitted enum. Never reconstruct a variant name from a type spelling. A borrowed enum needs a safe public conversion from a checked, live owner. Without such a conversion reject the selected argument.

For entirely fixed members reserve four bytes plus the largest member width. Zero and validate all unused space on each arm, including null. Otherwise encode only the tag and selected payload. Check the tag before any member operation. Support the same alternatives inside a record and at each sequence element. Generate explicit narrowing in the consumer and exhaustive matching in the supplier. Preserve the checked union identity on both sides.

## Typed resource leases

### Copy permission and retirement

Read implicit copy permission from the checked class layout with
`program.rows.implicit(type)`. Carry that boolean as `implicit` in each
Shape through both the compiler API and the detached graph. A missing or
malformed fact on a selected resource is an error. Native storage and
language copy permission are independent.

For an implicitly copyable class generate a token implementing
Copy and keep its explicit retirement operation. Otherwise
generate an owned class with one @drop method. Move the selected
retirement reader into the internal handles module as a private function
and call it from @drop with the live token. Generate the same argument
encoding and status checks as for an explicit retirement. Require a
non-failing retirement operation for an owned resource. Only the hook
can retire a live owned token. An expired token during that call means
the service is damaged. Consume the failure report and call the same
non-failing stop operation as for a damaged reply. No error escapes a
hook. Explicit retirement can still report an ordinary closed resource.
Never offer both forms of retirement. Loaning an owned token does not
move it. A returned owner moves once. Pending owners remain subject to
the same take, finish and discard rules until their publication commits.

Check both forms on the same class under different checked permissions.
Verify that a public reader cannot call the private retirement, that
copying an owned token is refused and that normal and failing exits end
the loan and retire its owner. Keep the original author spelling.

An explicit author build input identifies each retirement entry among the selected roots. This is a parameter until the settings are settled. Check that the entry has one nominal resource parameter, a void result, a synchronous public binding and no receiver. Key the resource by that parameter’s checked type id. Match the writer’s public class binding. Do not traverse or encode the owner’s private fields. All operations on the same type, including operations in other modules, use one table and one nominal ETS token. The token has no runtime role and contains no descriptor. Do not derive a resource or a handoff from a class spelling.

### Consuming retirement

For a read retirement keep the owner during the call, then release it.
For a class with its own release plan an owned retirement can consume the
entire guard. Require the writer's exact owned input binding, Owned of
the public class, a noncopyable token and a non-failing operation. Never
infer a guard from the class name or copy permission. Keep that guard
intact in the table. Other calls take only a read loan through get.
The private token reader borrows the token in its hook. The supplier
moves the removed guard into its one retirement call, also on rollback.
No other operation can consume a table entry. Transfer the guarded
resource as a direct result. Reject embedding it in a reply that would
clone it. Test a class with a release hook and an ordinary read operation.

Require the writer's checked nativeOwner boolean for class storage and its public read binding for calls. Keep a native owner result intact inside its release guard in the table, including during failed publication and retirement. A call borrows the payload through the guard's safe accessor. The guard stays alive until after the retirement call, then runs the original release exactly once. Never transfer out of it, clone it, or guess the representation from a public name. Refuse an unsupported representation or passing mode before staging.

Represent a token by two nonzero UInt64 words. Partition the slot space by resource kind, then by shard and index. Reuse a slot only with a strictly increased turn. Retire a slot at the maximum turn. Protect each shard with its own mutex. Acquire a strong lease while checking both words and the typed slot under the mutex. Keep that lease through the supplier call. A list of borrowed copyable handles keeps all the original leases through return. A refused input releases every earlier lease without calling the supplier.

Remove the live generation before retirement waits for the outstanding leases. The wait releases the shard lock. An outstanding lease signals the waiting retirement upon relinquishing its owner reference. Move the owner out only when the outstanding references have drained. Perform the supplier’s close or destruction outside the lock, including a failing close. Never republish a retired generation. Inserts and ordinary reads of unrelated resources may proceed during a wait.

Check the complete fixed reply range before installing an owner. A single fixed resource result commits its slot and turn in that reply. Keep other resource results refused until a full guard covers every component and every exit. Keep the original range and direct scalar path for reads and writes on a single endpoint.

## Publication and stale tokens

A well-formed expired token reports the configured ordinary closed-resource failure, including its checked kind and native code. The descriptor provider chooses bad descriptor. Reserve malformed-input status for invalid wire forms. A consumer’s own duplicate-close policy runs before dispatch. Require a recoverable reader for a resource input. The checked supplier effect controls its Rust call. A resource input adds the table’s closed-resource failure to the reader even for a plain supplier call. This includes an empty retirement routine whose only action is dropping the removed owner. Require the checked failure role for that lookup. Do not add a failure effect to the supplier or to the raw status operation. Check stale inputs to both plain and fallible suppliers.

A variable result containing owners carries a single unpublished set through encoding, publication of its ticket and take. Its inserted slots share one closed visibility gate. Reject use or independent retirement before commit. An encoding failure, cancellation or abandoned ticket retires the whole set outside the ticket lock. On successful take discard the bytes, retain the set in the same generation and refuse further takes. Keep the decoded tokens local and inert. The reader holds the release guard from receipt through exact end validation. Only then does the package-scoped finish operation commit every slot with one visibility transition. Disarm release only after finish and return the completed value. No finish for an ordinary result or failure.

Check the generation on take, release and finish. Exactly one release or finish can win after a guarded take. A premature finish leaves the ticket available. A second finish fails. Release before or after take disposes of every unpublished owner exactly once. Stop for a damaged reply only after the release guard runs, including an error on the last component. Test the unpublished state, abandonment, duplicate claims, malformed last component, reopening a slot with a different generation and concurrent close.

## Fixed resource groups

For a fixed pair, record or optional group calculate the maximum number of owners from the checked layout. Add fields, multiply by fixed extents and take the maximum over alternatives. Keep those pending keys in a bounded local array. A fixed group writes into the caller’s fixed reply and never allocates a ticket or intermediate byte list. Its typed slots share the same publication gate as a variable group. Commit after the complete fixed payload has been encoded and its exact width checked. An unwind or rejection before that point retires all its provisional owners. Validate every key and every padding byte before returning the consumer value. Preserve the direct path for a single owner.

## Author project assembly

Take a completed library projection, its producing directory and a new staging path. Read the producing package name and version from package.json. Use the writer’s actual output paths, one manifest and one detached graph. Validate the complete selection and every referenced file before packing. Create a private copy of the Cargo project, its lock, required path dependencies and the writer’s runtime. Keep the library path as given to Cargo. Substitute the emitted failure module only in the private runtime. Import the generated module from the staged library root. Use confined regular files and reject an existing output directory, path escape, duplicate file or missing module. No edits of the source checkout or the installed runtime.

The tool does not invoke Cargo. The author builds the staged project with one staticlib and cdylib library target and preserves the machine-readable [Cargo build messages](https://doc.rust-lang.org/cargo/reference/external-tools.html). Require a successful finish and exactly one compiler artifact matching the staged root and manifest. Take both files from that artifact. Check platform, architecture, defined names and unresolved imports before adding either form to a consumer package. Select the original, verified library plan and keep its readers and archive paths together. Refuse incomplete development results and a release missing a declared system.

## Author interface

Expose the preparation and packing operations together from one JavaScript module, with matching type declarations. Keep the distributed name, executable and settings file undecided. A caller supplies the pinned writer’s ordinary command staging function explicitly. Stage that command with the supplied projection. Neither the generator’s detached entry nor the consumer depends on a second compiled copy of the writer. Keep the combined build as a conformance test. It supplies the checked reader functions to the same planner and emitter.

Keep build parameters separate from the language project. The project alone selects the Rust exports. The producing package alone supplies its name and version. Validate author parameters before reading or writing a build. Reject unknown fields, repeated targets or systems, conflicting ownership and an invalid provider prefix. Do not accept a second list of signatures or a second producer identity. Retain the checked build between preparation and packing without exposing mutable build paths or planning data as configuration. Keep Cargo invocation explicit in the author’s own driver.

The outside example must include an executable build driver, a consumer using the installed prefix, and a handbook draft. Distinguish the tested module interface from proposals for the eventual command. Keep private author inputs out of the resulting dependency.

## Private reader modules

Only selected supplier modules provide public imports. Put reader support, ticket operations, the raw entry declarations, failure operations, numeric conversions and token definitions under one private directory. Start with `wire` and use the first free numbered suffix when that name belongs to a public module or folder. Choose once from the complete selected paths. Use it for emitted files, relative imports and the binding facts. List each logical support module exactly once in `internal` following LLD 13 section 6. The selected modules may pass on a nominal token from its private definition. Never make an author's support-like path a reserved word.

In each public module import only the token types reached by its inputs and results. Share the walk for records, alternatives and numeric widths. Write the public declarations of a numeric conversion and its target bodies from the same signature. Never recover a declaration from emitted source text. Check an outside library with a public `wire/reader`, a nested module, a token used in only one module and both numeric widths. Verify the public files survive, private imports resolve and consumers cannot import the raw calls by package name.

## Reader names

Read each public parameter spelling from the verified body's input slot at the same position as the signature parameter. The input run and the signature have distinct pools. Use `body.at` for the slot and `program.at` for the type and passing mode. Keep a missing name explicit in the checked projection. Assign only unnamed positions fresh local identifiers after reserving all authored names. Refuse duplicate authored parameters in a detached graph.

Reserve public names, aliases and parameters once per generated module. Allocate private imports, helpers and locals from the remaining names. Print aliases directly in imports where needed. Keep field names and declared tokens unchanged. Do not parse or edit emitted text to change names. Exercise authored names that also occur as private temporaries or imports, including `reader`, `reply`, `flag` and `status`. Check the public names and check the resulting consumer program.

## Installed archive pair

Exercise the outside example together with the installed platform service in `test/contracts/platform/together.mjs`. Keep these package identities in the platform test. Take archive locations from the two packages and compare the linked dynamic definitions with the complete union of their two verified symbol sets. Prefer the system linker already used by the target. Link both whole archives in a new private directory. Use no additional source module.

Check wall and monotonic readings, a borrowed descriptor against the host file facts, and a failed descriptor operation. Hold that failure while a text reply of the outside package is pending. Use the corresponding library to claim each reply. Check the native code and the original bytes separately. Run the same checks against the two companion libraries loaded together. Check both orders of claiming and reject second claims. Exercise the same inputs with matching Rust versions and with a second Rust version. Consumer runs and host-level runs are distinct evidence.

### Descriptor operations

The installed platform fixture supplies all six descriptor operations along with the two clock modes. Exercise each operation on both linked forms. Open one new private file per run, close it in a finally block, and require the service to borrow that descriptor. Test current-position and positioned reads and writes interleaved. Verify the file's final bytes from the caller and that a short read leaves the other bytes intact. Check end of file, a failed read with no write and a zero-length transfer. For readiness check both directions, reject a malformed Boolean before dispatch and restore an ordinary error when the two valid lists have different lengths. The fixture lives beside the two-library test in `test/contracts/platform/descriptors.mjs`.

## Source classes

An author may supply `sources` mapping logical consumer modules to producer-relative Tsonic files and `internal` listing logical modules to keep private. These are package inputs only. The producer export selection remains the only source of foreign operations. Read each listed regular source once during preparation. Use the same path confinement as for the selected Rust inputs. Copy its bytes unchanged to `src/<module>.ts` and compare them along with all generated sources across systems. Reject two names for one source, missing files, target overrides, invalid module names, case collisions and collisions with a selected reader. Choose the support directory after reserving the first segment of all supplied and generated modules. Accept each explicit private name once and only for a supplied module or selected reader. Add it to the private support list in `tsonic.json`. The ordinary compiler checks the delivered modules together.

Use one class source free of platform imports. In the producing library, an ordinary function accepts a structural record, calls the public constructor when a class is needed, performs the operation and returns transferable data. The consumer can import the private reader by relative path and construct a result with the same source class. Preserve any constructor checks, propagation of errors and argument order. Never derive a constructor or access private representation from the checked graph. The network package uses this pattern for addresses, packets and socket options. Keep endpoints on the resource path.

In the outside example, check the shared class source in the producer and installed consumer. Run valid and invalid inputs against the Rust library. Exercise source and reader collisions, private visibility, a support-like authored module, missing files and an attempted path escape.

### Reader placement

An ordinary consumer module can combine functions that take public classes with functions already expressed by transferable types. Allow the author to place a generated reader at a different logical module with `readers`, a map from a selected module to its installed module. Use the destination only when reserving package paths, computing relative imports, writing the file and checking `internal`. The original checked identity still owns the symbols, retirement operation and type bindings. Reject unknown sources and any repeated destination. This lets a wrapper re-export unmodified functions without creating any forwarding function in the producer. Check a nested destination and the case of a public wrapper taking the reader's original place.

## Nonreturning operations

Recognize a checked never result only at the operation boundary. Validate
all argument ranges and the reply area before making the single call.
No success payload or success status exists. Preserve the ordinary failure
path for a fallible supplier. A plain diverging call is the last expression
of the invocation. Preserve never in the generated reader and reject any
unexpected return through the existing status handler. Exercise normal exit
and abort only in separate children with core files disabled.
