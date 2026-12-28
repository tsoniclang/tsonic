# Standard libraries, first implementation units

## Package identity

Each provider has one tsonic.json with its colon prefix, targets csharp, rust and mojo, and one internal list. Each module has one ets source and at most one rules file. Use ordinary resolution under parts 13, 14 and 16. Reject duplicates, dangling imports and public access to internal names. A binding available on just one platform belongs to its private single-target package. Normalize a directory page and parallel lists at the typed binding before handing records to the common filesystem logic. Keep the same checked signature, effects, origins, threading and failure contract on every target.

For migration compare each relative path as bytes across three pinned release trees per provider. Record equal, different, absent and excluded paths separately. Check all 331 equal sources (38,103 lines) and 86 equal rules. Import each equal source and rule once, except dedicated TLS and HTTPS modules. Do not import target-specific source, native code or generated files. Check the destination against each input before edits. Review each difference individually. Record the import revision so this one-time comparison does not constrain later development. Keep publication disabled through the transition.

## Shared operations

Keep the single list of 36 capabilities in `common/contracts/floor.json`. Its operations are the approved runtime contract for typed storage and keys, scalar text and number bits, sharing, delivery, the wait set and task failure. Use the built-in or the target operation when it already supplies a capability. Do not add a public function, a wrapper or a platform import for each row. Only a missing host operation needs a binding. A higher-level consumer cannot extend this set.

A contract row records the ordered inputs, modes, result, failure, reentry, thread and caller requirements. The type of an input excludes its passing mode. Read and mutable loans end on return unless the result names their origin. Owned inputs move at call entry and are accounted for exactly once on every outcome, including a refused handoff. Only the checked case may transfer an owned value to a retained location. Results are values unless a loan is written explicitly. The contracts use logical typed carriers, never addresses. In this catalogue the binding field identifies a built-in, a target facility, a generated operation or a private host boundary. It gives no exception to the safety rules.

Close the type parameters at each actual use. T in a list can have a failing drop but no finish obligation. A key K is a text, integer or boolean with its defined equality. F and U denote a float and its unsigned word at the same width. Atomic and Mutex have the part 9 domains. Work and message types crossing threads meet the send and lifetime rules. Executor, source and registration identities are disjoint. A wake endpoint is shareable and does not contain a frame. A wait event is timeout, wake or readiness carrying the original registration and direction. A refused handoff carries the entire unsent owner. A task outcome is either an owned value or a checked failure.

Bind platform leaves under one closed identity. Keep dependencies acyclic including synthesized cleanup, conversion and failure. Never use the collection being implemented as a dependency. Verify each capability against the owning language rule and its observable cases. For errors check the final ownership and cleanup order.

The private declaration `hostFailure(e: Error): HostFailure | null` reads the immutable detail attached at a host boundary. It returns null for ordinary errors. An owned detail contains a closed union of nominal kinds including Other, and `nativeCode: int32 | string | null`. Text stays in `e.message`. Map once at the origin. Preserve the exact native code through suspension, rethrow and cleanup. Distinguish NotFound and NotDirectory. Rethrow an unrelated failure intact. The library retains path and public labels. Never parse a displayed message.

## Transport

The shared check takes an already parsed scheme at the point of a transport attempt. All providers use the same message, “ERR_TLS_UNAVAILABLE: TLS is not part of the library”. Never downgrade. An HTTP or ws address continues. An https or wss address fails through the calling API's existing failure channel. Check normalized spellings including uppercase and whitespace accepted by the parser. Keep invalid URL and previously established cancellation precedence. Constructing and inspecting a URL, header, request or redirect response alone performs no I/O.

For fetch, examine the initial URL before body transfer and each resolved redirect before replay, DNS, socket creation or emission of bytes to the next endpoint. Preserve manual redirect and redirect-error behavior. In follow mode, preserve the limit, relative resolution, method changes, single-use body errors, stripping credentials when crossing origins, disposal of each abandoned response and the original cancellation signal. A check of the final URL after a platform auto-follow is too late. The current JavaScript fetch bridge uses automatic redirects. Require a redirect observer before transport or implement controlled manual hops with the full existing behavior. Cover a loopback redirect to a listener which records zero accepted TCP connections. For HTTP/2 keep cleartext sessions and reject secure options before opening a socket. Verify plain paths reference no TLS modules or symbols.

## First calculation

Use a single ets SHA-256 implementation for Rust and Mojo. .NET and Node use their own hash operations. The public digest APIs retain validation, ownership, encoding and their asynchronous contract. Put the following internal operations under common/hash/sha256.ts.

| Signature | Meaning and errors | Example |
| --- | --- | --- |
| sha256(data: Slice<uint8>): uint8[32] | A borrowed byte slice produces a fresh fixed 32-byte digest. The call cannot retain the input. | A zero-length slice starts with 0xe3 0xb0. |
| Sha256.update(data: Slice<uint8>): void | Consume every byte once. Keep a partial 64-byte block. Check the 64-bit bit count before modifying the state. | Feeding a then bc equals feeding abc. |
| Sha256.digest(): uint8[32] | Finalize a private snapshot. The caller owns the result. The public state machine enforces single-use when required. | Digest twice on the snapshot yields equal arrays. |

Use eight 32-bit words and the fixed initial constants. Decode input and encode output in big endian. Use defined modulo 2^32 additions, zero-fill shifts and rotates. Handle 55, 56, 63, 64 and 65 bytes and two-block padding. Keep the byte count below 2^61. Check NIST short and multi-block messages and one million a bytes. Compare release builds of generated code and hand-written references on identical buffers. Verify output outside timing, warm first, report medians and absolute throughput. Investigate ratios over 1.5 before accepting. Never send this work to a drafting model.

## Common host

The wait set belongs to its creating executor. Allocate the private wake source before exposing the set. Roll back partial creation on failure. Register each direction independently with a fresh nonzero identity linked to the source generation. Derive the peer interest from the registration. A stale removal cannot cancel a subsequent registration. Preserve a known state after failure or retire the source and fail its waiters. Validate wakeup, timeout, stale completions, cancellation and reuse together. No provider adds its own poller.

A close prevents new uses, unregisters interest, quiesces callbacks and outstanding operations, frees each owned value once and invalidates the generation. Ignore no cleanup failure. Worker roots and exports must contain panics and retire affected state. Abort is not recoverable. Worker completions go through an owned queue, never a callback into Mojo from a worker or under a lock. An ets binding that cannot enforce this is an open gap.

## Release checks

Enumerate production dependencies in each repository from package manifests and resolved graphs. Traverse target-specific and optional features separately on each supported platform. Check Cargo.lock and selected metadata, NuGet assets after restore, Mojo imports and package edges, Node imports and lockfiles and every bundled artifact. Verify owner by pinned repository identity or approved package identity and content digest, not by a name prefix. Missing graphs, unknown owners, unused shipped packages or an unexpected binary fail the gate. Include a negative case for an indirect dependency and one for an unlisted native object. Keep a separate list of pending exceptions. Never use the list as an admission rule.

## Native provider differences

Use one DirectoryPage owner with takeNames and takeKinds for synchronous and asynchronous listings. Publish both vectors only after completing the read. Keep each index paired, transfer each vector once and end an unconsumed page on failure. One CpuPage, Interfaces or Account snapshot yields all columns of the corresponding result. Do not mutate caller outputs during acquisition. Error and signal rows use the same indexed snapshot and preserve order. Existing effect, loan and thread obligations apply to these declarations on every target.

Use the built-in conversion for UTF-8 Buffers. Validate all other names before encoding. Resolve legacy label aliases in ets before asking the selected decoder. For a POSIX lexical reduction and the slash-normalized part of a Windows path, keep components in platform text. Remove empty and dot components. A parent cancels the last ordinary component. A relative leading parent cannot be cancelled. Clip parents at an absolute root. The caller determines whether to preserve a trailing slash and supplies dot for an empty relative result. Never consult the filesystem.

The comparison cases live in test/contracts. Include paired columns, missing paths, non-ASCII components, an absolute root, relative parents, labels with aliases, unknown labels and UTF-8 byte counts. The two native packages remain private until the selected bindings run those cases.

## Plain connections

A connection has a socket, a readiness flag, counters and turns for reading and writing. Mark it ready after connect or accept. Keep the established retry, half-close, cancellation, idle check and failure cleanup. Idle storage transfers one socket with its authority key. No session, handshake, policy suffix or secondary shutdown. The network context declares the typed pool and capacity operation. The pool module owns checkout and return. End a discarded connection exactly once. The HTTP agent owns only cleartext connections.

At a transport boundary inspect the parsed scheme. On fetch check after cancellation and URL validation, before reading the body, and on following a redirect before replay. Keep manual redirections inert. A reused connection can be retried only on a transport failure before response bytes. Reject secure WebSocket destinations before opening. Reject HTTPS in HTTP and HTTP/2 before creating any host resource. Remove the HTTP/2 secure-server surface and TLS options. Keep cleartext HTTP/2 settings, preface and protocol negotiation. A secure URL remains a valid URL as data.

## Text and numbers

These private parts live in common/src. They use ordinary ets and no new primitives. The seed must accept the source. Target selection and the circle check still apply to every reached helper. Choose native scalar operations when complete. A helper cannot implement the primitive it calls.

### Scalar text

In text/scalars.ts, compare(left, right) returns int32 by the first unequal scalar, then the shorter prefix. trim(text) returns the slice between the first and last scalar outside part 0's whitespace set. Include U+0085 and exclude U+FEFF. No normalization. Use retained positions and the platform scalar step. Record each result boundary as a Position. Keep the input when unchanged. Only trim the ends.

In text/units.ts, characterCount(text) counts scalar steps and byteCount(text) sums their UTF-8 widths. offset16(text, at) counts one or two units per preceding scalar. Compare the supplied position with the start under the normal value check, including on empty text. at16(text, index) returns Position or null. Reject a position in a surrogate pair or beyond the end. Both functions operate in the platform's coordinates without a converted copy. Equality of text values, scalar step, slice and position comparison must be provided independently.

### Integers

In numbers/integer.ts use one ASCII decimal scan, with a single optional leading sign and at least one digit. Reject malformed text or out-of-range magnitudes with null. Check the cutoff before multiplication. Signed limits differ by one. Unsigned negative zero is zero. Produce a typed operation for each signed and unsigned width through 64. Formatting takes int64 or uint64 after widening and emits unpadded decimal digits with a minus only when needed. Handle the signed minimum by unsigned magnitude arithmetic. No integer parse, interpolation, floating conversion or host locale in the implementation.

### Floating text

Use the bits of the declared width. The provider supplies the same-width bit view at the boundary. In numbers/format.ts, halfText and bfloatText take uint16, singleText takes uint32 and doubleText takes uint64. In numbers/parse.ts, readHalf, readBFloat, readSingle and readDouble take string and return the corresponding word or null. Keep an operation native where it meets the entire checked-program rule. Do not go through a different float width.

In numbers/natural.ts store a nonnegative integer as little-endian words in base 2^32. Zero has no words. Multiply by a small factor with a uint64 carry. Compare by length then high words. Subtract only from a greater or equal value. Scale by powers in bounded chunks. In numbers/ratio.ts use two such integers to extract one digit at a time by subtraction. Keep the remainder. Neither direction needs arbitrary division or a host big integer.

For printing decode sign, exponent and fraction. Spell both zeros, both infinities and NaN directly. For finite nonzero values scale the magnitude and each half gap by a common denominator. The lower gap is smaller at exact powers of two above the first normal binade. Include either midpoint only for an even significand. Normalize to [1,10) by decimal scaling. After each digit test the lower and upper candidates against those gaps. Stop at the first length admitting either. If both fit, take the nearer, then the one with even final digit. Propagate a carry across nines. Print in fixed form for exponents −6 through 20 and scientific form elsewhere, with a signed unpadded exponent. Use integer.ts for whole digits.

For reading accept an optional sign, ASCII digits, an optional point followed by digits and an optional e or E followed by signed or unsigned digits. Validate the entire input even for zero or a very large exponent. Count the decimal point and exponent separately with enough headroom for cancellation. Keep the first 768 significant digits and remember any nonzero tail. No binary64 midpoint needs more than 768 digits. A discarded tail can only change a tie. Build the decimal ratio and normalize by powers of two, stopping at the smallest normal exponent. Take the destination significand, compare twice the remainder with the denominator and round once to nearest even. Renormalize a carry, return null on overflow, retain the sign on underflow. Check smallest and largest values, both sides of midpoints, notation changes and exact round trips against independent answers.

### Pattern translation

Use patterns/translate.ts translate(text, flags) only on the shared reader's success. Literal and run-time translation use this same function. The reader alone checks grammar, exact bound ordering, group depth and count, property names and flags. No second validation or target syntax. A complete native operation such as the checked JavaScript engine can take the original pattern directly.

In patterns/program.ts, Pattern owns the flags i, m and s, capture count, name to number map and a list of alternatives. Start at zero. An alternative contains terms in source order and an optional index of the next alternative. Include empty alternatives. A group or assertion refers to its first alternative. Visit alternatives in order in both directions. Inside a lookbehind visit terms in reverse. A nested assertion takes its own direction. Number capturing groups at their opening, starting at one. Keep zero for a noncapturing group and the match as a whole outside the terms. Resolve named references including forward references against the completed name table. Keep the half-open, one-based interval of captures inside each repeated term for clearing between iterations. Preserve exact decimal bounds, including bounded zero, distinct from no upper bound. Store the lazy bit separately. Never expand a repetition.

In patterns/characters.ts, step by scalar using positions on the original text. Keep a literal code, a class of inclusive ranges and predicates, a boundary, dot or a reference as distinct operations. Decode control and hexadecimal escapes. Combine only adjacent fixed-width escapes for a surrogate pair. A lone surrogate is a code outside the scalar inputs. Decode names, retain the exact Unicode property spelling for the shared Unicode 17 tables and keep predicate complement separate from class complement. A class backspace differs from an outer word boundary. No capture stores a byte or UTF-16 offset at translation. The matcher owns its native coordinates. A checked pattern contains at most 256 nested groups. Use bounded group descent and iterative terms, classes, bounds and alternatives.

Check the table with empty branches, reversed assertions, named and numbered references, nested capture resets, decimal bounds beyond uint64, escape pairs and complements. Translation alone never selects a matcher or changes its active implementation.

### Matching a pattern

Use the same ets search for a translated literal and a translated checked dynamic pattern. A platform may select its own matcher only for the full contract, including scalar dot, captures outside a match, variable lookbehind and references to nonparticipating groups. A UTF-16 code unit matcher cannot supply scalar dot directly.

In patterns/unicode.ts use the shared compiler's Unicode 17 data from scripts/unicode.mjs. Generate the data module with common/scripts/unicode.mjs. Keep sorted inclusive property ranges under the reader's aliases and each simple folding equivalence class once. Decode the data once per reached table and lend it unchanged to each search. Patterns/sets.ts tests class predicates, ranges, word and line boundaries. For a complemented Unicode property in u mode, complement before taking the closure under folding. Complement an enclosing negative class last. Fold the input before a word test. Pattern space includes U+FEFF and excludes U+0085.

In patterns/machine.ts use one cursor in the original text. In patterns/work.ts link pending actions by index. A retry saves the pending link, cursor and capture log length. Restore all three on failure. The chosen alternative runs before later ones in both directions. Bound the native stack independently of input and repetition counts. Store each capture as an optional pair of native positions. An absent reference succeeds empty. Compare participating references scalar by scalar in the current direction. On assertion success return to the entry position and discard inner alternatives. Keep captures of a successful positive assertion. Restore changes on the failure path of a negative assertion.

A repetition attempts its body before stopping for greedy and afterwards for lazy. Clear its capture interval only when starting another iteration. Refuse another empty iteration once the minimum has already been met. Compare exact counts without narrowing bounds. Literal, range, class and dot each consume one scalar. A failed start tries the next scalar boundary with clean captures, including the end once. No state belongs to the shared Pattern.

In patterns/search.ts search from a checked position without slicing away prior context. A hit retains the original input and half-open intervals including group zero. Preserve unmatched versus empty, and the language error for unknown groups. A scan asks for one hit at a time. After an empty hit advance one scalar or finish at end. Replacement copies untouched text, inserts the literal or callback answer once per match and appends the tail. The split operation omits captures and obeys the separate empty input and boundary rules of checked-program. Compare the existing pattern cases against a direct ets call and keep the original matcher selected pending paired target trials.

### Proof

Test independent expected answers at the boundaries and their immediate neighbors, exact signs, significant leading zeroes, supplementary characters, whitespace exceptions, empty strings and foreign positions. Run the same ets inputs through the source checker and selected target. The source checker executes the compile-time assertions. A failed target case or missing paired measurement keeps the previous implementation in place. No new handwritten native test code.

## Private platform packages

A provider or common module imports a private operation by a single specifier such as `platform:fs`. Each of platform-csharp, platform-mojo, platform-rust and platform-js has its own single target. Resolve by the existing package and target rules. Only one supplier may cover a requested operation on the selected target. Platform-js supplies the operations needed by the common parts reached from JavaScript. The JavaScript public packages use Node directly where it already supplies their behavior. Use the same logical signature and facts across all suppliers of an operation. Keep one contract as data in common. Check names, parameter order and types, modes, results, thread, failure, retention and reentry. An unavailable target description is a missing binding. Never supply a more permissive external rule, unchecked wrapper or hand-written translation to bypass it.

## Ordered map index and row storage

The index owns only full hashes, collision links, insertion order and the live count. The closed map holds the key and the possibly owned value together at the same row offset. Zero means absent. One-based links avoid losing row zero. A link to its own row denotes a gap. A live link always leads to zero or an earlier row. Search the selected chain, filter on the full hash and let the typed key operation check equality. No user callback runs under a loan or while changing the index. A hit keeps its original key and order. All public lookup and traversal positions are scoped to the corresponding collection loan.

On a miss append a row. Reserve total space and grow the bucket count geometrically up to the largest representable power of two. Unlink the removed row before handing out its previous owner. A gap contains no live key or value. When gaps outnumber live rows, scan in order and exchange each remaining occupied row with the earliest gap in both arrays. Never copy, release or rehash an owned value. The generic part only exchanges rows. The caller knows which tail slots are empty and can retire them or reuse their space. Rebuild touched chains from stored hashes. Avoid scanning a large reserved bucket array after each small batch of removals.

For clear, reset the index before the list releases detached entries. For set, stage the incoming owner and use the language replacement action which installs it even when the old end fails. For replace and remove transfer the old owner intact. Do not equate a nullable stored payload with a missing row. Do not require Copyable of a map value. The private implementation must have the same coverage as part 18 including owners that can be dropped and values containing loans.

Test the index independently against a linear list. Include full-hash collisions between different keys, distinct hashes in one bucket, removal at the head and in the middle, reinsertion, repeated compaction, growth, reserve, mutable access and empty reuse. Separately test closure of the owning map with failing and successful owner releases. The closed trial does not establish the generic ownership contract.

## File operations through private providers

Store the operation names, ordered inputs with their modes, output and boundary facts once in `common/contracts/fs.json`. A contract describes the observable typed call from the shared provider. It cannot authorize a foreign call or invent facts for one. Compare each supplier with it using the checked program. Validate the actual platform descriptions separately. The routine target checks need no host library. Run the same filesystem cases through `node:fs` on each supported target before admitting a binding.

`renameSync(from, to)` checks each path for an embedded NUL before entering `platform:fs.rename(source, target)`. Reject empty paths as missing. Pass the original paths in order. On success return void. Propagate a host failure with its detail. The blocking operation has two read-only string inputs, retains neither and has no callback, thread affinity or caller precondition. The promises version needs an owned worker submission. Never call the blocking operation on the executor.

Use `System.IO.Directory.Exists` to select `Directory.Move(source, target)` or `File.Move(source, target, true)`. Never retry a failed move with another operation. Use Rust `std::fs::rename` directly with two path inputs, unwrap the fallible result through the checked reader. For Mojo the requested service is the Rust implementation of this same platform operation. Request that exact entry and failure path before generating a host export. Without it the binding remains unavailable. A declaration used to exercise the contract in a test cannot be shipped as an implementation.

Preserve the documented target behavior in `node-native/docs/differences.md` when no language or library rule fixes that case. Cover a missing source, invalid paths, replacing a file, moving a directory, an occupied destination, a link, a repeated call, Unicode and a move across volumes where available. Inspect both paths after each outcome.
