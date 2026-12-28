# A library tool for sharing a Rust build

[Part 16 §5](../16-our-libraries.md#5-common-source) describes one customer. [Part 14](../14-descriptions.md#foreign-calls) owns the language contract.

> **Draft pending Jeswin's decision.** The command name, configuration, export selection and external facts below are proposals. The design describes the required behavior of the author tool. No compiler option recognizes its output.

## Author and consumer

An author installs a standalone tool with the producing compiler. Keeping it outside the launcher lets the author pin the generator and Rust writer together. A library consumer installs the library and their own target compiler. They do not install the tool, Cargo or the producer's source dependencies.

1. In the proposed interface the author selects ordinary Rust build roots in `targets.rust.exports` in `tsonic.json`. Beside that file, `tsonic.bridge.json` contains the consumers, for example `{"consumers":["csharp","mojo"]}`. Reject empty or repeated selections and unknown keys. Obtain package name and version from the producing package manifest. Do not maintain a second list of signatures.
2. The proposed `tsonic-bridge` command obtains the selected checked roots, actual Rust bindings, closed types, effects and ownership facts from one producing build. Traverse each field, alternative and nested range in declaration order. Reject an unsupported selected export with the module, export, field path and reason. Never silently omit it. No application-specific catalogue participates.
3. Use the same plan for the Rust adapter and the typed reader shared by the consumers. Stage an ordinary Rust project containing the producer's emitted modules, its actual runtime and the adapter. Keep project assembly in the author tool. Tsonic only emits. The author invokes Cargo for each supported system and architecture. No project command runs a platform build implicitly.
4. Generate ordinary Tsonic source, bodyless declarations and their rules. The reader owns decoding, status handling and resource cleanup. Link the symbols by the ordinary archive mechanism. A hand-written archive with an unrelated implementation language exercises the same path. The compiler has no service-specific syntax, ticket type, knowledge of payload layout or code path for generated input.
5. Check the archive's architecture, exported set and producer identity against the plan. Pack the shared typed consumer sources, rules and matching archives once in the producing library's consumer package. A target file supplies only a differing operation, such as a floating bit view. Resolve only selected entries and their support. Reject inconsistent inputs before linking. Do not require consumers to have access to the producer checkout.

## Identity

Derive the archive basename and every external symbol from the same versioned identity. Use an injective encoding of the exact package name and version, including scope, punctuation and prerelease. Encode each component as the decimal UTF-8 byte count, an underscore and the hexadecimal bytes. Separate the ABI revision, package, version, role and successive logical module and export components. Use disjoint roles for a user entry, take, release and resource helpers, including all private support visible to the linker. Never substitute punctuation with underscores or truncate a name. Check host limits before writing. If a basename needs shortening, use a stable content identifier and verify the full identity before sharing or linking. Two installations with different contents for a single identity cannot silently substitute for one another. A repeated identical artifact is linked once. No inferred library search paths.

## Values and failures

| Value | Requirement |
| --- | --- |
| Integers and floating values | Exact supported widths and signedness. Preserve floating bits including negative zero and NaN payloads. |
| Boolean, null and closed unions | Boolean is 0 or 1. A union uses the checked UInt32 case and its payload. Null has no payload. Reject unknown cases. |
| Text and bytes | Strict UTF-8 with its byte count, or the exact byte range. A call-local range has the matching uint64 count. Borrow initialized input or exclusive caller storage through return. |
| Records, lists and arrays | Field declaration order without padding. A dynamic sequence has a UInt64 count. A fixed array has its declared extent. Every component must be transferable. |
| Owned resources | Prove a single owner on every path, including abandonment and partial decoding. Use a typed slot and turn for retained resources. Check both, retire before closing, wait for outstanding leases and never wrap an exhausted turn. |
| Failures | Use one versioned failure vocabulary from the checked build. Encode optional kind, absent or signed 32-bit or text code, message and original place. Map the checked alternatives explicitly. Preserve a present zero, empty string and Other. No input file or helper selected by package, path or function spelling. |
| Unsupported | Refuse callbacks, tasks, open generics, borrowed results, recursive layouts without a finite encoding, retained input addresses and unproved ownership or write outcomes. Report the failing path before emission. |

Use little-endian fixed widths, checked size arithmetic and exact payload consumption. Reject malformed text, trailing data, invalid padding and mismatched capacities. Preserve order and never perform a call twice to determine its size. For direct byte ranges require the declared writes on each outcome. Keep fixed reply storage disjoint from caller ranges. A mutable slice can carry an entire read without copying the bytes through the reply.

The tool's version 2 protocol uses a UInt32 status and a caller output of exactly the larger of 24 and the fixed result size, or 24 for a variable result. Zero means fixed success, with unused bytes cleared. One and two identify a variable success and a failure respectively. Both carry three UInt64 values for slot, turn and byte count. Three means rejected boundary input and four means a contained service fault. Check all inputs and capacity before invoking the supplier. Never unwind across a call.

Arm release as soon as a ticket is returned, before size conversion or allocation. Serialize claims. Take once into exactly sized storage or release without taking. Rejected take leaves the ticket releasable. Release any outstanding claim and unpublished owners before stopping on a damaged installation. For a valid failure from a fallible entry restore the original detail and origin through the proposed [failure operation](../14-descriptions.md#constructing-a-failure). Neither malformed replies nor unexpected failures change an infallible function's contract.

## Safety and proof

Only the reviewed Rust export attribute and the construction of a nonempty borrowed range with `from_raw_parts` or `from_raw_parts_mut` are eligible for unsafe Rust here. C# may pin a proved span during the call and invoke its matching generated import. Mojo may borrow a proved range during the call and invoke that import. Require a local proof and individual review of each unsafe site. Before borrowing verify representability, one live allocation, initialization, stability, alignment, exclusive writes disjoint from every other range and lifetime through return. Empty spans require no address. Keep arithmetic, decoding and owner management in safe code. The tool grants no extra authority to generated source.

Build and pack a library outside the distributor's namespace. Run C# and Mojo clients from only the packed dependencies with the producer and Rust tools absent. Exercise two packages and two versions together, including same-named exports, take and release. Compare the same inputs against direct Rust. Check an abandoned ticket, a refused take, concurrent claims, stale resources, malformed payloads and every refused shape. Include the handwritten archive comparison in [part 14](../14-descriptions.md#linking-a-symbol-from-an-archive).
