# Standard libraries, first implementation units

## Public operation ownership

The [inventory](LLD-one-way.md) names each operation and the capability it provides. A public operation has one home. Neither globals nor node may supply a compatibility alias, restore a name omitted by the language or repeat an existing operation. Import each subject directly. Keep a single installed common package for the runtime and providers. The dependency direction runs from a service to a value or delivery module, then to common. A value never imports the HTTP server.

| Owner | Contract and use |
| --- | --- |
| Language | Clone an owner with `value.clone()`, encode with `s.toBytes()`, retain a borrowed byte sequence with `[...bytes]` and call the imported receivers `s.byteCount()`, `s.characterCount()` and `s.isEmpty()` from `common:text`. |
| js:text | Write whole characters into an existing slice. Decode incremental bytes under a normalized label, including Shift_JIS. Select the standard decoder first. A legacy label selects the stateful legacy decoder. Preserve the configured fatal behavior, BOM option and flush across chunk boundaries. |
| js:timers | A callback receives one handle with cancel, refresh, ref, unref and status. Immediate callbacks run at the next scheduling opportunity. Use node:timers/promises for waits and asynchronous ticks. |
| js:url | A URL owns its mutable query. A live parameter view sees later assignments. A detached list copies entries in order. Support deletion and presence by name or name and value. Keep forEach order, repeated entries, percent coding and serialization by href. Use node:url for file, domain, legacy and HTTP adapters. Each adapter takes the same public URL. |
| js:console | Grouped standard output, labels, counters and timers share one state for each process. A node:console Console owns its configured sinks and awaits backpressure. |
| js:performance | One timeline carries mark times, measurements, detail and buffered observation. Discover supported types at the observer. Only node:perf_hooks owns loop utilization and delay sampling. |
| node:process | For native `argv()`, common:process/current puts `executablePath()` first, followed by all of `programArguments()` including host argument zero. The first user argument is at index two. Insert the executable at the front of the fresh owned argument list and transfer the list to the caller. JavaScript already supplies both entries. Read architecture and platform through the process. A lookup through `environment().get(name)` performs the same name validation as a presence check. |
| node:crypto | Fill the selected byte interval or obtain a UUID. Use a digest entry for the corresponding input and output representation. |
| node:assert | Compare exact values, including byte slices. One positive and one negative comparison accept a supplied message. Keep match, failure and rejected task checks distinct. |
| node:events | Register a callback at the emitter. Keep sequence subscription and one-shot delivery when they have different owners or cancellation. |
| common:text/builder | Construct a Builder, append scalars and consume it in finish. No second read of the finalized builder. Select private text code only for a consumer that requires the implementation. |
| Common streams | A suspending completion owns its endpoint until delivery. Call an existing completion method directly only when the caller retains a live owner across the await. |
| GPU | Use the selected SIMD declaration in a kernel. The host and the kernel refer to the same vector declaration in `@tsonic/simd`. |

Use the pinned matching globals provider from the Node package. A native provider needs its matching native globals implementation. Keep the JavaScript code under the same contract. For example, a node:http request accepts a js:url value and the URL has no dependency on HTTP.

The node:readline Interface returns a Task from question. A single answer uses a Task where the callback would only return that answer. Preserve subscriptions that own repeated delivery, a distinct cancellation path or an earlier lifetime boundary. Keep the existing thread, worker and message transfer contracts. Keep the synchronous operation where suspension changes the caller's contract. Replacements apply to the JavaScript and native providers, scope lists, client programs and their expected results together.

### Shared module programs

Check each program with `lang:defaults` and its explicit imports. Import
text operations from `common:text` and the map class from
`common:collections` where used. Test list lengths with `len()`, explicit
copies with `clone()` on the value and text queries as receiver calls.
Keep checks that depend on a single provider with that provider.

Keep one entry per public js: and node: module in
[test/modules/features.json](../../test/modules/features.json). Use the
same entry, expected result and timeout fields as the feature contracts.
Stage the entry as src/main.ts in an isolated project with its target's
matching pair of providers. Run the program with that project as its
working directory. A check fails by throwing or exceeding the deadline.

Use the names of the public inventory at their owning module. Include
member uses on the declared receiver. Carry checks along when a name
moves. Combine identical checks once. A language operation such as
copy or conversion to bytes needs no compatibility module. Never
exercise a removed name. Keep executable assertions separate from
compile-time uses of operations that would terminate the process,
require an external peer or alter the host.

### Construction and handles

A caller constructs WaitSet, NativeSession and NativePort directly. The wait set owns change, sleep, wake and close. Use its methods on that same owner. A named entry for checked failure construction is internal to the command. The writer selects the function and its report layout together.

For a public service with an internal handle, the factory owns validation, resource acquisition and listener registration. Use createHash or createHmac for a hash handle, createInterface for a line reader, createSocket for a datagram socket and createServer for a TCP, HTTP or HTTP/2 server. File streams open a path. Compression factories choose the codec and allocate a transform. The signature lists identify provider construction separately so both providers still have to match.

## Package identity

Each provider has one tsonic.json with its colon prefix, targets csharp, rust and mojo, and one internal list. Each selected module has one source with its [native contracts](LLD-language-inputs.md#native-contracts-on-declarations) on declarations. Use ordinary resolution under the module, external and library contracts. Reject duplicates, dangling imports and public access to internal names. A binding available on just one platform belongs to its private single-target package. Normalize a directory page and parallel lists at the typed binding before handing records to the common filesystem logic. Keep the same checked signature, effects, origins, threading and failure contract on every target.

For migration compare each relative path as bytes across three pinned release trees per provider. Record equal, different, absent and excluded paths separately. Check all 331 equal sources (38,103 lines) and 86 equal rules. Import each equal source and rule once, except dedicated TLS and HTTPS modules. Do not import target-specific source, native code or generated files. Check the destination against each input before edits. Review each difference individually. Record the import revision so this one-time comparison does not constrain later development. Keep publication disabled through the transition.

## Shared operations

Use the built-in when the language supplies an operation. For a runtime request follow its shared implementation to the actual primitive. Record only that primitive. A generated action has no platform contract unless its compiler actually calls an external operation.

A contract row records the ordered inputs, modes, result, failure, reentry, thread and caller requirements. The type of an input excludes its passing mode. Read and mutable loans end on return unless the result names their origin. Owned inputs move at call entry and are accounted for exactly once on every outcome, including a refused handoff. Only the checked case may transfer an owned value to a retained location. Results are values unless a loan is written explicitly. The contracts use logical typed carriers, never addresses. In this catalogue the binding field identifies a built-in, a target facility, a generated operation or a private host boundary. It gives no exception to the safety rules.

Close the type parameters at each actual use. T in a list can have a failing drop but no finish obligation. A key K has a text, integer or boolean base and its [defined equality](#ordered-map-index-and-row-storage). F and U denote a float and its unsigned word at the same width. Atomic and Mutex have the concurrency contract domains. Work and message types crossing threads meet the send and lifetime rules. Executor, source and registration identities are disjoint. A wake endpoint is shareable and does not contain a frame. A wait event is timeout, wake or readiness carrying the original registration and direction. A refused handoff carries the entire unsent owner. A task outcome is either an owned value or a checked failure.

Bind platform leaves under one closed identity. Keep dependencies acyclic including synthesized cleanup, conversion and failure. Never use the collection being implemented as a dependency. Verify each capability against the owning language rule and its observable cases. For errors check the final ownership and cleanup order.

The private declaration `hostFailure(e: Error): HostFailure | null` reads the immutable detail attached at a host boundary. It returns null for ordinary errors. An owned detail contains a closed union of nominal kinds including Other, and `nativeCode: int32 | string | null`. Text stays in `e.message`. Map once at the origin. Preserve the exact native code through suspension, rethrow and cleanup. Distinguish NotFound and NotDirectory. Rethrow an unrelated failure intact. The library retains path and public labels. Never parse a displayed message.

## Transport

The shared check takes an already parsed scheme at the point of a transport attempt. All providers use the same message, “ERR_TLS_UNAVAILABLE: TLS is not part of the library”. Never downgrade. An HTTP or ws address continues. An https or wss address fails through the calling API's existing failure channel. Check normalized spellings including uppercase and whitespace accepted by the parser. Keep invalid URL and previously established cancellation precedence. Constructing and inspecting a URL, header, request or redirect response alone performs no I/O.

For fetch, examine the initial URL before body transfer and each resolved redirect before replay, DNS, socket creation or emission of bytes to the next endpoint. Preserve manual redirect and redirect-error behavior. In follow mode, preserve the limit, relative resolution, method changes, single-use body errors, stripping credentials when crossing origins, disposal of each abandoned response and the original cancellation signal. A check of the final URL after a platform auto-follow is too late. The current JavaScript fetch bridge uses automatic redirects. Require a redirect observer before transport or implement controlled manual hops with the full existing behavior. Cover a loopback redirect to a listener which records zero accepted TCP connections. For HTTP/2 keep cleartext sessions and reject secure options before opening a socket. Verify plain paths reference no TLS modules or symbols.

## Digests and random bytes

[Digest operations](LLD-crypto.md) define the v1 subset and shared hash state.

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

In private text/scalars.ts, compare(left, right) returns int32 by the first unequal scalar, then the shorter prefix. trim(text) returns the slice between the first and last scalar outside the checked program's whitespace set. Include U+0085 and exclude U+FEFF. No normalization. Use offset positions and the platform scalar step. Return the selected range as an owned string. Keep the input when unchanged. Only trim the ends.

Use the language characterCount and byteCount properties, at16 and offset16. Retain utf8Width for a scalar. Test first, last and invalid positions including the middle of a surrogate pair.

### Integers

In numbers/integer.ts use one ASCII decimal scan, with a single optional leading sign and at least one digit. Reject malformed text or out-of-range magnitudes with null. Check the cutoff before multiplication. Signed limits differ by one. Unsigned negative zero is zero. Produce a typed operation for each signed and unsigned width through 128. The scan is one function over the unsigned type of the magnitude. Widths through 32 bits use uint32, 64 bits use uint64, and only 128 bits use uint128. A narrow parse never pays for wider arithmetic, which is an allocated number on JavaScript. Formatting takes int64 or uint64 after widening and emits unpadded decimal digits with a minus only when needed. Handle the signed minimum by unsigned magnitude arithmetic. No integer parse, interpolation, floating conversion or host locale in the implementation.

### Floating text

Use the bits of the declared width. The provider supplies the same-width bit view at the boundary. In numbers/format.ts, halfText and bfloatText take uint16, singleText takes uint32 and doubleText takes uint64. In numbers/parse.ts, readHalf, readBFloat, readSingle and readDouble take string and return the corresponding word or null. Keep an operation native where it meets the entire checked-program rule. Do not go through a different float width.

In numbers/natural.ts store a nonnegative integer as little-endian words in base 2^32. Zero has no words. Multiply by a small factor with a uint64 carry. Compare by length then high words. Subtract only from a greater or equal value. Scale by powers in bounded chunks. In numbers/ratio.ts use two such integers to extract one digit at a time by subtraction. Keep the remainder. Neither direction needs arbitrary division or a host big integer.

For printing decode sign, exponent and fraction. Spell both zeros, both infinities and NaN directly. For finite nonzero values scale the magnitude and each half gap by a common denominator. The lower gap is smaller at exact powers of two above the first normal binade. Include either midpoint only for an even significand. Normalize to [1,10) by decimal scaling. After each digit test the lower and upper candidates against those gaps. Stop at the first length admitting either. If both fit, take the nearer, then the one with even final digit. Propagate a carry across nines. Print in fixed form for exponents −6 through 20 and scientific form elsewhere, with a signed unpadded exponent. Use integer.ts for whole digits.

For reading accept an optional sign, ASCII digits, an optional point followed by digits and an optional e or E followed by signed or unsigned digits. Validate the entire input even for zero or a very large exponent. Count the decimal point and exponent separately with enough headroom for cancellation. Keep the first 768 significant digits and remember any nonzero tail. No binary64 midpoint needs more than 768 digits. A discarded tail can only change a tie. Build the decimal ratio and normalize by powers of two, stopping at the smallest normal exponent. Take the destination significand, compare twice the remainder with the denominator and round once to nearest even. Renormalize a carry, return null on overflow, retain the sign on underflow. Check smallest and largest values, both sides of midpoints, notation changes and exact round trips against independent answers.

### Pattern translation

Call `translate(text, flags, codes, options)` in `patterns/translate.ts` only after the reader accepts the pattern and flags. A literal and a pattern built at run time use the same spelling and the same checked options. The reader alone checks grammar, exact bound ordering, group depth and count, property names and flags. No second validation or target syntax. A complete native operation such as the checked JavaScript engine can take the original pattern directly.

In patterns/program.ts, Pattern owns the flags i, m and s, capture count, ordered list of capture names and numbers, and a list of alternatives. Start at zero. An alternative contains terms in source order and an optional index of the next alternative. Include empty alternatives. A group or assertion refers to its first alternative. Visit alternatives in order in both directions. Inside a lookbehind visit terms in reverse. A nested assertion takes its own direction. Number capturing groups at their opening, starting at one. Keep zero for a noncapturing group and the match as a whole outside the terms. Resolve named references including forward references against the completed name table. Keep the half-open, one-based interval of captures inside each repeated term for clearing between iterations. Preserve exact decimal bounds, including bounded zero, distinct from no upper bound. Store the lazy bit separately. Never expand a repetition.

Build the spelling once in `patterns/reader.ts`. Store each scalar at its UTF-16 offset with a reserved slot for the second unit of a supplementary scalar. Validation and the cursor in `patterns/characters.ts` borrow that same list. Advance by the scalar’s UTF-16 width and form names, property spellings and decimal bounds from the codes. Check duplicate names and forward references against a short list. The literal parser must run during evaluation on every target, so it calls neither native text operations nor the collections package.

In `patterns/characters.ts`, keep a literal code, a class of inclusive ranges and predicates, a boundary, dot or a reference as distinct operations. Decode control and hexadecimal escapes. Combine only adjacent fixed-width escapes for a surrogate pair. A lone surrogate is a code outside the scalar inputs. Decode names, retain the exact Unicode property spelling for the shared Unicode 17 tables and keep predicate complement separate from class complement. A class backspace differs from an outer word boundary. No capture stores a byte or UTF-16 offset at translation. The matcher owns its native coordinates. A checked pattern contains at most 256 nested groups. Use bounded group descent and iterative terms, classes, bounds and alternatives.

Check the table with empty branches, reversed assertions, named and numbered references, nested capture resets, decimal bounds beyond uint64, escape pairs and complements. Translation alone never selects a matcher or changes its active implementation.

### Matching a pattern

Use the same ets search for a translated literal and a translated checked dynamic pattern. A platform may select its own matcher only for the full contract, including scalar dot, captures outside a match, variable lookbehind and references to nonparticipating groups. A UTF-16 code unit matcher cannot supply scalar dot directly.

In patterns/unicode.ts use the shared compiler's Unicode 17 data from scripts/unicode.mjs. Generate the data module with common/scripts/unicode.mjs. Keep sorted inclusive property ranges under the reader's aliases and each simple folding equivalence class once. Emit scalar ranges, folding classes, lookup offsets and capture name ranges as constant lists of uint32. Emit aliases as a list of strings. Each search reads the same constants directly. Neither constant evaluation nor startup decodes them. Patterns/sets.ts tests class predicates, ranges, word and line boundaries. For a complemented Unicode property in u mode, complement before taking the closure under folding. Complement an enclosing negative class last. Fold the input before a word test. Pattern space includes U+FEFF and excludes U+0085.

In patterns/machine.ts use one cursor in the original text. In patterns/work.ts link pending actions by index. A retry saves the pending link, cursor and capture log length. Restore all three on failure. The chosen alternative runs before later ones in both directions. Bound the native stack independently of input and repetition counts. Store each capture as an optional pair of native positions. An absent reference succeeds empty. Compare participating references scalar by scalar in the current direction. On assertion success return to the entry position and discard inner alternatives. Keep captures of a successful positive assertion. Restore changes on the failure path of a negative assertion.

A repetition attempts its body before stopping for greedy and afterwards for lazy. Clear its capture interval only when starting another iteration. Refuse another empty iteration once the minimum has already been met. Compare exact counts without narrowing bounds. Literal, range, class and dot each consume one scalar. A failed start tries the next scalar boundary with clean captures, including the end once. No state belongs to the shared Pattern.

In `patterns/search.ts` both forms use `Prepared = Pattern | Arc<Dynamic>`. A literal keeps the checked pattern. One dynamic owner holds its checked pattern and exposes the search and test operations. On JavaScript it also privately owns the compiled engine. Clones share the same owner. Keep the input and search position local to each call.

In patterns/search.ts search from a checked position without slicing away prior context. A hit retains the original input and half-open intervals including group zero. Preserve unmatched versus empty, and the language error for unknown groups. A scan asks for one hit at a time. After an empty hit advance one scalar or finish at end. Replacement copies untouched text, inserts the literal or callback answer once per match and appends the tail. The split operation omits captures and obeys the separate empty input and boundary rules of checked-program. Compare the existing pattern cases against a direct ets call and keep the original matcher selected pending paired target trials.

### Letter case and text search

In private text/letters.ts apply Unicode 17 full default casing to the original scalar stream. Generate the changed characters, Cased and Case_Ignorable ranges from the compiler's scripts/unicode.mjs using common/scripts/unicode.mjs. Keep letter data separate from pattern data. Emit constant lists of uint32 for the mapping rows, the offsets of those variable-width rows and both sets of context ranges. Text/tables.ts tests inclusive range rows for text and patterns. Do not use locale or normalization. For capital sigma on lowercasing, skip case-ignorable characters on both sides. Write final sigma only after a cased character with no following cased character. One input scalar may yield several output scalars. Select a complete native operation where available.

In private text/search.ts keep source boundaries as Position. Check a supplied starting position even for an empty needle. After matches the prefix at a position. StartsWith and endsWith compare a prefix and suffix by scalar. For substring search prepare only the needle as scalars and lengths of proper prefix suffixes. Follow those lengths on mismatch. A hit records both native boundaries. The next overlapping candidate is needed for findLast. Empty text matches immediately and last at end. Split and replaceAll consume a nonempty separator from left to right without overlap. Keep empty pieces at both ends and between neighbors. Insert the replacement literally. An empty separator raises the language error. No search here calls a built-in substring search.

Check scalar expansion, supplementary case, final sigma across ignorable marks, canonical differences, overlapping hits, an empty needle, a foreign position, empty ends, repeated separators and a literal dollar in a replacement.

### Sequence requests

In sequences/requests.ts one Requests belongs to the owner of one producer. It starts available, before the first request. Admit only one outstanding request. A busy result leaves further requests to the caller's queue. A terminal producer reports exhaustion. A successful item answer consumes the request and admits a later one. Exhaustion or failure consumes the request and the producer. Closing consumes the producer once even before first request. Commit the terminal state before any cleanup, including one that fails. A repeated close does no work. A delivery after close belongs to the closing path and may never reach a consumer. Give each admitted request one physical completion.

The gate owns admission and disposal only. The checked frame owns the continuation, the value, its ready place and the selected close route. Do not track a second presence flag, program counter, task queue or list of cleanup actions. A request enters the existing Request edge at Start or Yield. While a producer waits internally its request stays outstanding. The producer stores an item before notification. The winner takes that ready item once. Closing enters the current closed edge, including Start.closed on a cold producer. Yield.closed tests Frame.ready and ends any unread item before continuing the original cleanup. The frame handles failures through its recorded edges. Use a target's own protocol where complete.

Exercise the common gate with the same events for a synchronous and a suspended reply. Check no advance on construction or cold close, no second request while busy, no prefetch, repeated close including after a failed end, exhaustion, failure, unread and delivered items and a late answer. Test the JavaScript cold close with the emitted iterator as well.

### Proof

Test independent expected answers at the boundaries and their immediate neighbors, exact signs, significant leading zeroes, supplementary characters, whitespace exceptions, empty strings and valid and invalid offsets from other texts. Run the same ets inputs through the source checker and selected target. The source checker executes the compile-time assertions. A failed target case or missing paired measurement keeps the previous implementation in place. No new handwritten native test code.

## Private platform packages

A common module imports a private operation at its actual point of use by one specifier such as `platform:fs`. Each of platform-csharp, platform-mojo, platform-rust and platform-js has its own single target. Resolve by the existing package and target rules. Only one supplier may cover a requested operation on the selected target. Platform-js supplies the operations needed by the common parts reached from JavaScript. The JavaScript public packages use Node directly where it already supplies their behavior. Use the same logical signature and facts across all suppliers of an operation. Keep one contract as data in common. Check names, parameter order and types, modes, results, thread, failure, retention and reentry. An unavailable target description is a missing binding. Never supply a more permissive external rule, unchecked wrapper or hand-written translation to bypass it.

## Ordered map index and row storage

In `src/collections/hash.ts` declare `Key` as
`base<string | boolean | Integers>` using the public name from
`lang:comptime`. Keep `Integers` as the existing value union. Re-export
the bound and the public hash through both index implementations and
`src/collections.ts`. No dependency on a particular package or special
collection instruction is needed in the compiler.

Use one public `hash<K extends Key>(key: K): uint32` which reads
`base(key)` and selects the scalar implementations under a separate
private name. Internal calls between the scalar implementations use
that name too, so the public generic call cannot select itself.
Preserve the existing text seed and integer and boolean results. In
`src/collections/buckets.ts` select `mixed(base(key), this.salt)` for
the index. Preserve the per-index salt for text. Compare keys of the
same K directly. Keep the stored hash during growth.

In `src/collections/buckets.js.ts` keep the engine index parameterized
by K. Its private platform declaration in `libs/platform/js/src/buckets.ts`
applies the same base condition to its existing scalar choices. Do not
import common into platform. The engine accepts keys and returns slot
numbers. The typed row supplies the key to the iterator. Under the
shared supply rule, the base bound lets the engine read the scalar.
Its hidden storage retains existing K values. Creating or updating
the index cannot supply a new K. Retention and escape still follow
the stored argument. Rust, C# and Mojo retain the shared
bucket and row implementations.

Keep K on the row, every query and update, and the existing iteration
loans in `src/collections/cursor.ts`. The map iterates entry records.
The set iterates keys. Use the ordinary storage of K, including for a
named key. No second table, validation call or wrapper is introduced.

Order owns the key index and the rows. Each occupied row owns one
key and one value. The links record the previous and next live rows,
the stored hash and the bucket chain. A zero link ends a chain. A link
whose predecessor points to itself marks a vacant row. A lookup hashes
the query once and tests the full hash before key equality.

Reserve space for the requested number of additional entries. Check
the sum with the live count before growing. On removal unlink the row,
put its slot on the free list and transfer the value. An insertion can
reuse that slot but always links the new row at the tail. Grow the
buckets with the stored hashes. No payload has to move to close a gap.

Keep a Block<Link> beside the block of rows. Both have the same
capacity. The first used links are initialized, including free slots.
The next vacancy is the free head or used + 1. Allocate both replacement
blocks before moving either prefix. Transfer all used links, and transfer
only live rows. Walk their chain when there are holes.

Check each supplied link against 1 through used for next, hash, chain,
connect, row, change, assign and remove. For a row also reject a hole.
Only append, unlink and clear maintain the live chain. Consequently the
tail and each nonzero predecessor of a live row identify live slots with
zero-based indices below used. The private last, rest and unlink path
can use those indices directly without a fallible list access.

For clear, reset the index before the rows release detached entries.
Unlink each live tail before ending its value and then its key. After
a failure finish the remaining tails through nested finally blocks as
specified in LLD-language-inputs. The last release failure wins. Empty
the link prefix, including holes, before reuse or block release. A Link
contains only integers and has no cleanup. Leave head, tail, free and used
at zero even on failure.

For set, stage the incoming owner and use the language replacement action which installs it even when the old end fails. For replace and remove transfer the old owner intact. Do not equate a nullable stored payload with a missing row. Do not require Clone of a map value. The private implementation must have the same coverage as the text and map model including owners that can be dropped and values containing loans.

Test the index independently against a linear list. Include full-hash collisions between different keys, distinct hashes in one bucket, removal at the head and in the middle, reinsertion, repeated slot reuse, growth, reserve, mutable access and empty reuse. Separately test closure of the owning map with failing and successful owner releases. The closed trial does not establish the generic ownership contract.

## File operations through private providers

Store the operation names, ordered inputs with their modes, output and boundary facts once in `common/contracts/fs.json`. A contract describes the observable typed call from the shared provider. It cannot authorize a foreign call or invent facts for one. Compare each supplier with it using the checked program. Validate the actual platform descriptions separately. The routine target checks need no host library. Run the same filesystem cases through `node:fs` on each supported target before admitting a binding.

`renameSync(from, to)` checks each path for an embedded NUL before entering `platform:fs.rename(source, target)`. Reject empty paths as missing. Pass the original paths in order. On success return void. Propagate a host failure with its detail. The blocking operation has two read-only string inputs, retains neither and has no callback, thread affinity or caller precondition. The promises version needs an owned worker submission. Never call the blocking operation on the executor.

Use `System.IO.Directory.Exists` to select `Directory.Move(source, target)` for a directory. For a file select `File.Replace(source, target, null)` if File.Exists(target) and `File.Move(source, target)` otherwise. Never request an overwriting copy. A race can cause a failure. Never retry a failed move with another operation. Use Rust `std::fs::rename` directly with two path inputs, unwrap the fallible result through the checked reader. For Mojo only the rename entry is approved, using the same Rust operation. Both inputs are borrowed for the call. Carry status and typed failure across that boundary without unwinding. A declaration used to exercise the contract in a test cannot be shipped as an implementation.

Preserve the documented target behavior in `libs/modules/node/native/docs/differences.md` when no language or library rule fixes that case. Cover a missing source, invalid paths, replacing a file, moving a directory, an occupied destination, a link, a repeated call, Unicode and a move across volumes where available. Inspect both paths after each outcome.

### File contract families and shared types

The leaf modules are `platform:fs` for blocking work and `platform:fs/watch` for the watch handle. Keep file tasks in common/src/fs/tasks.ts. Exercise them through the public provider. No platform supplies a promises module for these operations. The task entry carries the declared inputs and result of its caller. Its contract references the corresponding blocking operation. Preserve the distinction between a failure before a task is returned and a failed task. Use the same owned request path for all 25 file tasks on all three targets. Never hold a call loan across return. Closing the language task invalidates delivery immediately. Retire outstanding work and its owned result even after cancellation.

The package `@tsonic/common` supplies `common:`. Its public thread module is [common:threads](LLD-tasks.md). The public providers use the same instance. Platform packages never import it. Put shared value shapes in `common:fs/types`. A CopyPolicy owns its CopyLinks and the four flags recursive, force, errorOnExist and timestamps. Keep validation and defaults in the public provider. A DirectoryPage owns paired names and kind bytes of identical length from one enumeration. Transfer each list once and leave an empty list in its place. Reject unequal sizes when constructing the page. The bindings provide no higher-level glob or recursive path selection here. A watch handle is local to the program thread. Opening either creates a valid registration or unwinds partial resources. Closing retires registrations and outstanding waits. Returning no event is distinct from closing or failing.

Both synchronous and task copies use the one traversal in common:fs/tree. The source of an input's type, its order and mode are part of the contract. Distinct library identities do not become equal by spelling. At migration check the declarations and the full external rules, including input facts, before replacing a local declaration with a platform import. Do not retain a rules row for an ordinary ets body. Private contract data does not replace the reader's evidence.

## Evidence of demand

Start from no private catalogue, supplier or host service. Preserve the public modules and common ets. Remove legacy contract-only fixtures. Check the behavior at its new owner. Old platform imports derived mechanically from external declarations cannot establish demand. Work each public module from the top down. An unfinished provider is a migration gap. Do not restore its old import list as a contract.

The consumer writes common/contracts/<module>.json with the operation name as key. Each value gives inputs with type and mode, result, effects, thread, conditions, one concrete reason and an explicit demand location. Identify each direct ets demand by its package-relative source file and local binding. Its ordinary source must import the exact operation and use the binding as a value. A comment, isolated import, test, string, forwarding export or supplier is insufficient. A compiler provision needs a real compiler source and binding, resolved from the compiler checkout and checked against its consumer. Never inspect past sessions or build output for proof.

Run test/architecture/demand.test.mjs from the repository. Validate the consuming call for every contract and the direction of every package edge independently of supplier completion. A release can request a check that each demanded operation has a supplier for a selected target. Do not require a second customer for Rust exports. Never infer runtime conformance from these source checks.

Build platform-rust once per system. The same artifact exposes every crossable operation for C# and Mojo. No separate lists of requested host exports. Slots, timers, waiting on the loop, tasks and callbacks stay with each target executor. Use the exact facilities of the native platform first.

## Host failure

`common:failure` owns the error report. A `FailureReport(text, place, detail)` has immutable text, source place and nullable host detail. Its only mutable field is `offered`, initially false for a new delivery. The checked writer constructs the report at the original failing call. The language Error carries that report, and the report contains no Error. References from failure dispatch, pending transfer, suspend, delivery and rethrow denote the same report. Preserve the offered bit when an escaping handler has already received the failure. Replacing an outstanding failure installs the replacement's own report.

`HostFailure(kind, nativeCode)` is an immutable value. `HostKind` is a closed union of nominal values. Use NotFound, NotDirectory, PermissionDenied, AlreadyExists, IsDirectory, DirectoryNotEmpty, InvalidInput, ReadOnlyFilesystem, CrossesDevices, TooManyLinks, Busy, NameTooLong, NoSpace and Other for the filesystem group. Use Other for an unclassified native error. `nativeCode` is the actual int32, string or null. Keep a numeric zero and an empty string distinct from absence. A plain error has no detail. An unclassified host failure without a known code has a non-null detail. No field is inferred from the text.

The private checked operation `hostFailure(e: Error): HostFailure | null` projects the carried report's detail by value. The target supplies the link from Error to the one report. Do not introduce an error registry, per-thread state or second code field. Repeated inspection, including inside a catch, cannot consume the report. The operation has no failure, reentry, retention or thread restriction. Keep the report private, including in deployed support. Handwritten foreign code has no role.

The Rust-to-Mojo rename service carries only the approved status, kind and optional signed code. Decode those facts exactly once. Construct display text in common ets from the nominal kind and code. The caller supplies its own checked source place. No text, pointers, target ordinals or owned allocation cross that boundary. Preserve captured host text at other originating calls. Add operation and path labels in the provider.

Check equal display text with distinct kinds, repeat inspection before and after an offer, preserve unknown codes and distinguish plain errors. Exercise the real Error link, task delivery, rethrow, failed cleanup and handler escape on each writer independently of the record cases.

### Module and type identity

The contract path relative to `common/contracts` gives the module after `platform:`. Keep a module-level table of free operations under that name. For an external class keep the declared shape and all class, constructor and member facts in `common/contracts/types` under the same relative path. This is migration data for a typed supplier. An ordinary ets class can provide the behavior. It needs no fictitious foreign constructor. A module that contains only a type can still be required. Preserve constructor visibility, copy and release behavior and handle identity. Use explicit shared value types when target-neutral data suffices. A receiver's type and an imported type each have one selected supplier.

For network and events, keep a separate identity per live source and registration. Preserve short read and write counts, cancellation, readiness, listener ownership and the distinctions between a closed resource, an absent event and a failed call. Use the owning executor for program-thread callbacks. Keep request, response and socket state above the bindings. These contracts carry no TLS permission. For streams and console retain backpressure, the order of pending operations, final flush and reporting of late failures. For workers distinguish transferred owners, shared handles and borrowed slices. Preserve repeated close, cancellation and failure on a terminated peer.

Record unresolved decisions separately. A blocked operation cannot justify an unused provider, a default answer or weaker validation.

### Provider imports

Only import the demanded operation at its actual point of use. Share its checked data shapes. A consuming provider may adapt the result for its public API. Internal forwarding or renaming by itself never establishes demand.

Keep DirectoryPage, CopyLinks and CopyPolicy in common. Use common:events/types for the Notice callback. Both providers use the same selected common instance.

### Checked construction

Select `makeReport(text: string, place: string, detail: HostFailure | null): FailureReport` in `common:failure` as the private factory. The same selected result type identifies the one report layout for plain and host failures. The checked function is the contract for generated construction. A writer must use its selected instance and exact result type. Do not recover an identity by matching the class name. The declaration of hostFailure retains its external checks.

## Shared byte operations and memory limits

Both native providers import `common:network/framing.asciiRun`. Scan the supplied range up to the first matching marker or byte outside 32 through 126. Return its offset in the range or the range count. The operation owns no decoder state. `common:text/join.joinBytes` computes the sum of the counts before allocating. Reject a sum above the maximum uint32 list size before addition. Reserve the total and transfer every byte into independent initialized storage in input order. Include empty and aliased inputs. The original operation keys remain the tracking identities even where no platform import is necessary.

On Linux the target supplies the two process files and a reader of control files. `common:process/memory.hierarchy(groups, mounts, remaining, read)` owns the controller selection and arithmetic. The reader receives a path and whether absence is allowed. Return null only for a missing optional file. Propagate all other I/O failures. No host operation is synthesized from a message. `remaining` selects headroom after usage. Apply the process address-space cap and available system memory outside the hierarchy.

Use the memory controller of cgroup v1 and the unified cgroup v2 entry. Separate the first two colons only. Select matching memory mounts and require a path component boundary at the mount root. Decode the mount escapes once, including escaped backslashes. Do not leave the visible root on traversal. For every visible ancestor up to and including that root take the smaller of the hard and soft policy values. Treat absent optional limits, max and the v1 page-rounded sentinel as unlimited. The v2 high value is a throttle threshold used here as a policy bound. A finite limit requires usage only when computing headroom. Saturate each subtraction at zero and take the least visible result. Reject malformed or unrepresentable counters. Keep unlimited distinct from zero. Cover hybrid controllers, named mounts, escaped components, unrelated roots, missing files and a parent tighter than its child.

## Threads and pooled jobs

Pin all four platform packages in common. Select exactly one per target. The public providers and compiler wrappers pin common. Do not inject an operations object into common. A target or host module cannot import common. Reject such an import, re-export or package dependency in the demand check. Keep plain operation records in the selected platform package. Read Rust service results and status in the consuming platform. The compiler constructs the original failure. Both the Rust and Mojo scalar builders use the same `common:text/builder` source. A complete native asynchronous operation can be selected directly outside the file group.

Use [the thread and worker contracts](LLD-tasks.md) for dedicated starts, joining, submission to a pool and retirement of an unclaimed result. Only a dedicated handle supports a synchronous join. File tasks use the existing pool through `common:threads.pooled`.

## Shared encodings and URL labels

The two providers import common:text/base64 and common:text/utf8. Use one six-bit alphabet conversion. Standard Base64 accepts ASCII tab, LF, form feed, CR and space, zero to two matching padding characters and omitted padding. The URL alphabet omits padding, accepts no whitespace and requires zero unused bits. Refuse a one-digit tail in either strict input. Buffer's forgiving decoder takes both alphabets, skips unrelated characters and stops at the first equals sign. Use the same UTF-8 state for streamed and complete lossy decoding. The language supplies strict scalar and byte conversions. Keep the existing common:text/join operation. `text/whole` is internal. It joins texts and decodes complete UTF-8 by adding to a string. `whole.csharp.ts` selects the join and the decoder of .NET, because adding to a string of .NET copies the whole string. `text/builder` is internal as well and collects the scalars of readline. `builder.csharp.ts` uses StringBuilder. Short texts of bounded length stay ordinary strings.

In common:buffer normalize the established aliases once. Byte length defaults to UTF-8 for an unknown label. ASCII and Latin-1 count scalars, UTF-16LE counts two bytes per code unit, hex counts whole pairs of UTF-8 bytes. Compute the Base64 estimate on the byte length less up to two trailing padding characters. Encode ASCII and Latin-1 from the low byte of each scalar. Stop hex at an incomplete or invalid pair. Transcoding admits UTF-8, UTF-16LE, ASCII and Latin-1. Empty input succeeds first. Preserve strict errors between UTF-8 and UTF-16LE, replacement characters for lossy input and question marks for an unrepresentable output scalar. Keep maxLengthNative and stringMaxLengthNative on the platform because storage limits differ.

Both URL providers call common:url/host for [UTS 46](https://www.unicode.org/reports/tr46/) nontransitional conversion. The caller retains forbidden host checks, address parsing and opaque names. Share a single Unicode 17 mapping, canonical decomposition, combining classes and composition table from common/scripts/domains.mjs. Generate from UnicodeData, DerivedJoiningType and IdnaMappingTable for 17.0.0. Use the matching Node normalization data only at generation. Handle Hangul algorithmically. Map and normalize before separating labels. Preserve interior and trailing empty labels. Require normalized, valid decoded labels and reject leading marks. Check joiners and bidirectional domains. No STD3, DNS length or strict hyphen checks. Recognize an ASCII-compatible label even when the entire input is ASCII. Use the checked integer [Punycode](https://www.rfc-editor.org/rfc/rfc3492) algorithm in common:url/punycode. Reject overflow, surrogate results and invalid digits. No host ICU handle crosses this boundary.

Cover mixed alphabets, tails, whitespace, encoding aliases, supplementary scalars, malformed input, decomposed labels, mapped separators, nontransitional sharp s, joiners, bidirectional errors and invalid encoded labels. Use common:buffer and common:url/host directly in the cases. No platform rule is copied for an operation implemented in ordinary source.

## Copying and removing a tree

Use `common:fs/tree` for the traversal. Import the selected file operations directly. A CopyEntry is one metadata observation with a stable identity for the device and file, the entry kind, permission bits and paired access and modification seconds and nanoseconds. File identity must be identical for hard links. A path spelling alone cannot establish it. Read source metadata before changing the destination. An optional destination status converts only a typed missing-entry failure to absence. All links below are final components.

Before descending, reject a directory unless recursion was requested. Resolve the destination's nearest existing parent and compare its ancestors to the source by identity. Check each directory's active source and destination identities to stop descent through followed links. Never walk through a target link when following is disabled. Check existing entry type, same identity and replacement policy before any unlink. Reject a FIFO, socket and unknown source kind. A suppressed replacement changes nothing. For a link retain stored text when verbatim, otherwise resolve a relative target lexically against the absolute source parent. Do not require a live referent for a copied link.

Keep one explicit stack. An entering item carries the two paths. A leaving item restores permissions on a newly created directory after its children and retires the two active identities. Add children in reverse enumeration order so errors are observed in forward order. Copy complete file data and honor requested times using the original metadata. Propagate the first failure without retrying a different policy. A target must preserve the checked identity and no-follow rules when it opens or replaces an entry.

Removal must not follow a final link, including when a name changes during traversal. Keep the actual recursive removal in a target operation with the necessary host guarantee. Shared code decides whether force permits a typed missing-entry failure. Never infer absence from a failed existence check or suppress another error.

### File delivery and stat layout

Return one int64[8] from statNumbers, in order mode, byte count, modification seconds, modification nanoseconds, device, inode, access seconds and access nanoseconds. Preserve every bit of both identities. The optional form returns this same data or null. Use the first four words for public Stats, also when an open handle supplies only those four. The common traversal uses the whole snapshot. Use the common filesystem primitives and the process working directory directly. Use the same algorithm for a task. Both readText forms use the common byte decoder on readBytes. Keep path validation for rename and copy in one shared caller before the filesystem operation.

For each task submit the actual owned input with a named consumer that moves it apart. No retained slice and no delayed read of an owner's variable. Reuse identical request shapes and consume each policy once. Keep all validation, permission rules, link handling, mode order and error delivery identical on the two paths. The file task contract records a completion failure separately from a failure to create a task.

For an approved service, write fixed numbers into the caller's fixed range only on success. Hold a variable byte result under one checked generation token. Return its token and exact byte count. Take into an exactly sized destination once or release on abandonment. Do not run the operation twice. A folder record carries a byte length, kind and complete UTF-8 name. Do not expose borrowed storage or accept callbacks, stale tokens or repeated consumption.

### Byte decoding for files and StringDecoder

Use common:buffer.decodeBytes(data: Slice<uint8>, encoding: string): string for a complete byte range. Reuse the Buffer aliases, UTF-8 replacement reader, UTF-16LE pair reader and Base64 encoder. Mask ASCII to seven bits. Latin-1 maps each byte to a scalar. Hex is lowercase. A final odd byte of UTF-16LE contributes no character. Replace an unpaired surrogate. A file read and a final decoder write of the same bytes have the same result. StringDecoder normalizes once and holds only the unfinished UTF-8 sequence, incomplete three-byte Base64 group or UTF-16 pair and partial unit. End drains that remainder and resets the state. The file provider still owns path and encoding validation.

### Listener delivery and timers

Keep one common:events/registry.Owner per program loop. The platform supplies the slot and physical signal operations. The owner allocates private keys. Common owns ending and failure dispatch. Return the same owner on each eventOwner call in the loop. A Ticket identifies one registration under that owner. Numbers identify ending, signal and private events. Notices carry failure, warning and stream fields. Snapshot matching registrations in insertion order. Recheck retirement before each call. Additions wait for the next dispatch. A recursive private dispatch skips its busy listener. Other recursive calls fail. Release the busy mark on every exit. Retire a whole private key together. Detach releases each acquired signal exactly once. End takes the remaining registrations and releases signals outside the lock. Keep the dispatcher callable during the exit event, then close even on a failure. Keep the existing transport listener and Wake types for per-source subscriptions and one outstanding wait.

A single queue belongs to that owner. Schedule a turn for the first warning, write its line to descriptor 2 before notifying listeners and drain in order including reentrant additions. Flush before the before-exit event. Use the task failure listener first for a task, then the ordinary uncaught listener. Rethrow a failure with no listener. Route failed stream, signal and warning delivery there. Never hold the registry guard during callbacks, scheduler operations, terminal output or release.

Use the same common:timers TimerHandle for both providers. The platform supplies only its clock and cancellable one-shot wait. The common timer state distinguishes natural closure and cancellation. Close a one-shot before entering user code. A thrown callback closes the registration and propagates to the loop. Reject calls from retired registrations. Repeating timers can cancel or refresh inside a callback. A closed timer cannot refresh or hold a reference. Node Timeout and Immediate retain their different public methods. For promise intervals one pending count belongs to one live subscription. Wake on transition from empty and consume exactly one tick per request. Clear retires the count and wakes a pending request. Keep sleep and signal suspension on the executor. Immediate waits use zero delay. Pass the reference option through.

Cover add and remove during delivery, nested dispatch, throwing callbacks and retry, signal release, warning order and fallback, repeated cancellation, refresh after close, accumulated ticks and close with a pending request.

#### Registration and callback ownership

The number and notice fields each name their own constructor input as origin. A ticket carries a weak reference and an id. Removal takes the signal number from Ticket.detach() and releases only a non-null result. Common invokes Owner.ending and Owner.uncaught on the owning loop. The platform never imports common. A timer token has one scheduler root until retirement. A pending interval has one consumer and uses the existing Wake. The Node delay and immediate handles own the scheduler token. A thrown callback retires the loop registration even on a repeated timer.

## Child process collection

### Starting a child

Launch contains a mandatory handle, pid and exit endpoint. Only input,
output and error pipes may be absent. The supplier throws the original
error on failure and leaves no published resources. Catch only the start
operation in common/src/process/launch.ts. Read the typed host failure.
Keep a native symbolic code or map the number through systemErrors in
canonical order. Keep the original message for an unmapped failure.
Never parse message text to recover a number. Preserve other failures.

Store a failed start as absent Launch in ChildIO with the problem held
once on Child. An absent launch has no channels or pid. Borrow the
successful handle for signal and reap. Never duplicate it to call.
Check a missing executable, denied access, unknown native error, success
without pipes and a child that finishes before the first wait.

Give each suspended reap or output drain its own NativeChild value. Copy only the reference to Running when callers still need it. Keep the one process handle in Running and borrow it for each operation.
The NativeChild in common:process/launch holds the shared Running owner of Child and ChildIO. The platform supplies its live process handle and endpoints. Construct the state once after launch with the per-output byte limit, configured signal and a mask of owned pipes (1 input, 2 output, 4 error). A failed launch owns no live channels and retains its original code. Use the shared argument checks before acquiring an executable, argument list, cwd or environment. Keep the private provider signatures. In the synchronous API only an invalid argument becomes ERR_INVALID_ARG_VALUE. Propagate failures of preparation unrelated to validation.

Take a pipe exactly once. Both transfer to a stream and local close retire its bit. A transfer gives its recipient sole responsibility including wait cancellation. A stale completion cannot read or close a transferred pipe. Serialize changes on the child's owner. Store the first observed exit status, negative for a signal. A successful signal marks killed. Never signal a reaped child. An exit closes remaining input. Drain output independently even when exit is already known. A descendant can still hold a writer. The platform retains responsibility for reaping on abandonment.

Use Child.readOutput for both sync and async collection. Ask the platform for at most 65536 bytes and at most one byte beyond the remaining capacity. Null means try again after readiness, an empty list means EOF. Keep at most the limit on each channel separately. The first excess byte records ENOBUFS, requests the configured signal once if running and retires all still owned pipes. A timeout does the same without inventing a buffer error. Signal failure must not prevent retirement. Report other platform failures unchanged. The async caller translates only ENOBUFS to ERR_CHILD_PROCESS_STDIO_MAXBUFFER. Consume each finished byte list once.

Use common:process/pump.collectSync with a typed ChildIO adapter. The platform owns a monotonic nanosecond clock, readiness wait, read, write, status observation, close and signal. Readiness bits 1, 2, 4 and 8 denote the three pipes and exit. Recompute remaining time after every wake, including interruption. Round positive waits up to milliseconds and cap each wait at the largest int32. Zero timeout means no deadline. Drain both outputs alongside partial writes, stop writing at broken pipe, and wait for exit after timeout or overflow. On other failures release all remaining pipes and propagate the failure. No elapsed-time polling in the async path. Start the status and both output tasks before awaiting any of them. Observe failures via those tasks. Retire the alarm on every exit.

Cover bad arguments, missing launch, no pipes, separate byte limits, zero and full capacity, early EOF, partial input, broken pipe, waiting past exit, timeout with and without live pipes, cancellation, repeat observations and failed signal. Actual readiness, process creation and resource lifetime remain open for each platform. A Linux process memory reader uses the shared hierarchy described above.

### Stream adoption, input and console state

The selected platform stores one common:stream/native.Source with each NativeStream. Its opaque Adoption pairs that source with one common Port. Copies of a port share local pause and close. A new adoption gets independent local state. Only the owner may close the source. A borrowed close retires its own wait. Deliver a file open, read or write on the owning loop. The platform keeps the descriptor, readiness registration, opened file and interrupt. The common state keeps the request, range, one outstanding read, one unread chunk, write progress, first failure and ending. Reserve an open once. A late open or read after owner close cannot resurrect the resource. Release any resulting file outside the state lock. Clear the waiter on detach. Wake all affected waits after a state transition. The platform tests the predicate again after waking. No guard crosses a wait or a user call.

Use a positive chunk size and inclusive end. Limit the next read to the remaining range. Advance explicit offsets by completed bytes only. A null position leaves positioning to the host. A pause blocks speculative reads and delivery. An empty completion ends input. Surface a stored error before EOF. A zero descriptor write waits for readiness. Refuse a count beyond the supplied range and a zero write to a regular file. Preserve FIFO submission above the port in writable-core. Finish pending writes before end. Flush standard output or error before auto-close. Report drain only after a blocked write finishes. Close is idempotent. An owner closing during opening or reading records premature close unless a prior error exists.

The loop supplies one pair of common:stream.Marks per program, initially 65536 bytes and 16 objects. A change affects future requests. The default console uses one common:console/state.ConsoleState per process. A constructed console owns independent state. Only counts, start times and grouping depth live in the shared state. Setting a null start removes only that label. Keep the sinks and clock at their existing boundaries. No other mutable state of the process.

Use common:streams/input.CodecInput for the input cursor above a codec. The caller owns the byte storage. Never retain a borrowed view. Refuse a new input until the previous one drains. Admit an empty final flush. Reject bytes after end. Keep the first error. The codec and its output policy belong to the compression supplier.

Open platform work includes source and program slots, descriptor and file calls, signal delivery to waiters, final release and codec binding. Exercise independent adoptions, short reads, inclusive ranges, pause, pending close, late completion, short writes, backpressure, counts and timers, watermarks and codec tails.

### Exact file times

Use platform:fs.changeTimes(path: string, times: int64[4], follow: boolean) with access seconds, access nanoseconds, modification seconds and modification nanoseconds in that order. The synchronous supplier reads this fixed range and retains nothing. The task accepts owned<int64[4]>. Copy passes CopyEntry.times directly. Preserve signed seconds, including times before 1970. A measured fraction lies in 0 through 999999999. The only request for the present is the pair [0, -1]. If either pair requests it, the platform takes one real-time sample at millisecond resolution for both requests. Never interpret a negative whole second from stat as a request for the present.

Only the public utimes and lutimes callers accept floating-point seconds. Check both for finiteness before conversion. Convert a negative value to the present request. Reject a positive value at or above 2 to the power 63 with ERR_OUT_OF_RANGE. Split into whole seconds and a truncated fractional nanosecond count. A provider must honor final link policy and signal an unsupported operation if a capability is unavailable. Reject malformed pairs before any change.

### HTTP/2 session and frame engine

Use common:http2/engine under the Node provider. Keep the seventeen operations of common/contracts/http2/engine.json. The driver owns the socket, wakeups, timeouts and error delivery. The engine owns the wire bytes, header compression, stream numbers, send and receive windows and ordered events. All code here is ets. There is no platform service, nghttp2 dependency, TLS or server push. Apply [RFC 9113](https://www.rfc-editor.org/rfc/rfc9113.html) and [RFC 7541](https://www.rfc-editor.org/rfc/rfc7541.html). Generate only the fixed index and prefix tables from RFC 7541 appendices A and B. The backend supplies ordinary language operations. No foreign callback runs while the session is borrowed.

A session has a single shared lock. A feed accepts arbitrary packet boundaries. Check the exact client preface on the server and require non-ACK SETTINGS first in both directions. Retain only incomplete input and the open header block. Read the nine-byte frame header, bound the payload by the acknowledged frame limit and validate stream zero, lengths, padding and flags specific to that type. Ignore unknown frames outside continuation sequences. Only a matching CONTINUATION can interrupt an open block. Refuse push. Accept legacy priority metadata without scheduling by weight. A self dependency is a stream error. Send a protocol, frame size, compression or flow-control GOAWAY on connection failure. Retire bad streams with RST_STREAM. Reject invalid local requests before changing their state. End new admission after GOAWAY. Keep existing lower streams draining.

Submit setting pairs in order. Keep local changes pending until acknowledged. Apply received changes to the peer view, adjusting every live stream by the signed initial-window delta. Use the six standard settings in numeric order. Enforce the frame and window bounds and direction of ENABLE_PUSH. Acknowledge peer settings and echo eight-byte pings without echoing an ACK. Allocate increasing odd client stream ids. Hold new requests under the peer concurrency limit. Reject excess incoming streams after decoding the header block. Track both half closes. A reset or terminal close retires a stream and its pending body once. A late frame on a retired stream cannot recreate it.

Decode HPACK indexed, incremental, never-indexed and unindexed literals. Keep one inbound dynamic table per session. Count wire bytes plus 32 per field. Evict oldest entries first. Validate size updates at the start of a block, integer continuations, indices, string extent, Huffman EOS and one-bit padding of at most seven bits. Enforce the decoded list limit across fragments. Encode exact static matches and literal strings without dynamic insertion. Never index credentials. Carry required size changes before the next field. Check lowercase names, pseudo-header order and type, request and response requirements, connection fields, trailers and end order. Split at the peer frame limit with END_STREAM on HEADERS and END_HEADERS on the final fragment.

Debit all DATA payload bytes including padding. Return connection credit on receipt and stream padding credit immediately. Return application bytes on nativeConsume only. Reject excess consumption and zero or overflowing increments. Permit negative send windows after a settings reduction. Retain one owned pending body per stream and send bounded chunks in turn when both windows admit them. Allow a zero-length end without credit. Never acknowledge a write before the final bytes are selected for output. Drain complete frames in wire order up to the driver batch threshold of 65536 bytes. Keep continuation frames adjacent.

Queue payload 0, headers 1, remote end 2, close 3, peer settings 4, ping ACK 5, incoming GOAWAY 6, sent headers 7, invalid peer 8, sent GOAWAY 9 and completed write 10. Deliver content before end and end before close. A shared event has one take for bytes and one for fields. The driver drains after feed or output. Cover fragmented prefaces and blocks, HPACK examples and errors, settings ACK and concurrency, ping, flow-control stalls and restart, final trailers, reset, GOAWAY and malformed frames. Full socket interoperability and cross-target execution remain open until the joint run.

## Process tables, snapshots and worker greeting

Use common:process/tables.signals(linux) and errors(linux) for the ordered name to int32 maps. Select by platform:system/host.linux(). The supported targets here are Linux and Darwin. Build one ordered result, with both names for aliases. Use the first name in public order to look up a code. Omit signals absent on a system. Do not round-trip the maps through separate lists or require the three platform packages to create Rows. Keep the contract entries as checks on the shared implementation and the selector as a target operation.

Use common:process/snapshots for the actual CpuPage, NetworkRow, Interfaces and Account types returned from platform:os. Construct complete pages in private before publication. Each CPU has its model, integer MHz and five millisecond counters in user, nice, system, idle and IRQ order. Keep one owner and read it directly by index. An interface name has a stable first-seen position. Rows carry that index, address text, netmask, IPv4 or IPv6 family, hardware address, internal flag and optional IPv6 scope. Keep row order within each name. Sorting for the public interface list belongs in node-native. Validate every reference and family before exposing the snapshot. Keep the account name, uid, gid, shell and home together.

Linux readers use common:process/procfs with the acquired text. Strip one kernel text line ending. Parse the first three nonnegative decimal loads, first uptime in seconds, MemTotal and MemAvailable in KiB converted to bytes, falling back only when MemAvailable is absent to MemFree. For resident bytes multiply the second statm count by the page size. In self/stat read field 22 after the final closing parenthesis in the command. Subtract its time from boot elapsed time, clamping negative age to zero. Validate scales, units, syntax and overflow. Never turn an access error into a zero observation. The shared limit policy combines finite address space with the visible memory hierarchy. Only an unbounded final limit maps to public zero. Available bytes use the minimum of headroom and free memory.

Use common:process/cpu.cpuSnapshot(info, stats, ticksPerSecond). Match processor numbers to cpuN lines regardless of order or gaps. Ignore the aggregate and CPUs absent in either observation. Reject duplicates, missing required counters and invalid numbers. Unknown model and absent speed use unknown and zero respectively. Convert Linux clock ticks to milliseconds with the supplied positive tick frequency. Drop the iowait column. Only a real platform CPU source may supply a Darwin snapshot.

Use common:process/greeting for worker startup. Never forward reserved parent entries into another launch. Require a positive decimal parent id and an inherited channel number at least three. The host observes the actual parent and channel peer and proves the channel belongs to the launch before adopting it. Check both identities against the declaration, secure the channel against further inheritance and clear the two reserved entries before publication. The host serializes initialization, keeps the endpoint alive and closes any unclaimed channel. Channel EOF reports loss of the parent. Return worker identity on repeated queries but transfer the endpoint at most once. Absence or a mismatch conveys no authority over any channel. Do not close a descriptor named by untrusted text. Missing host support remains open.

Cover both platform tables, aliases, invalid and missing counters, a command containing closing parentheses, sparse CPU numbers, interface ordering, invalid worker input, mismatched peer, parent exit and a repeated take.

## Minimum platform contract

A supplier owns only direct system or machine operations and library primitives with exactly the required semantics. Delegate a complete primitive when available. Put validation, defaults, combination, order, format, tables, policy, protocol and state in ordinary common source, with public adaptation in the providers. Select variants of the same primitive by a typed argument. A single caller reuses an existing operation when possible. A missing primitive remains open with the platform owner. No unsafe, C, looser contract or fallback is implied. Keep checked ownership, effects, failure timing, cancellation and thread affinity on each raw operation. Only code that has been written and has passed its case may be counted as done.

All groups follow Evidence of demand. A design describing a possible primitive authorizes no supplier in advance. An operation named below is a semantic requirement of its consumer, subject to this rule.

### Process primitives

The common child plan owns executable, arguments, environment, directory, pipe modes and detached state. Submit it once to startChild. Return a successful Launch or raise the native startup failure. Bind only pipe transfer, close, raw read, write, async readiness for one channel or exit, sync wait for a mask, actual signal and reaping. The shared ChildIO adapter projects these operations and the existing clock. Input close and unread stream release use the appropriate raw close. Keep failure, status, limit and kill flags on the shared child. A raw read or write never retains its range. A host wait or launch failure remains a failure. A cancelled subscription retires even when the native operation has already completed.

Use the executor environment for local set and unset. Read the initial environment from system/context. A native environment map may collapse duplicate names and choose its own enumeration order. Keep later executor changes isolated. Combine real and effective user and group queries in identityNumber. Get home from accountDetails and system identifiers from kernelSnapshot. Keep OS architecture distinct from process architecture. On Linux use the file provider for procfs and the auxiliary vector for page size and clock ticks. Use direct system observations on Darwin. Keep addressLimit and actual resource usage at the platform. Do not synthesize managed allocation or CPU counters. Keep the process exit code in its executor and the worker's greeting and single transfer policy in common. Provide checked peer acquisition and lifetime only at the host.

### Network primitives

Keep address resolution and service lookup, interface scope lookup, raw socket actions and readiness on the target. An address and a packet are shared records. Parse text and paths once in common. Consolidate flag setters for the same boolean socket facility and share a direction argument for readiness. Delay uses the timer service. Shared logic owns closed state and the action after a read or half-close. Idle checks that observe pending input require the actual socket. Keep a checked call for a system resolver when it supplies the exact requested operation. Other DNS queries use the existing datagram and stream operations. Query construction, retry, cancellation, answers, caches and selection are shared, including resolver settings and order. Acquire the system server list from the host. Keep resolver and connection defaults in the program owner.

Use the existing clock for the HTTP date and the existing entropy source for masking. Keep HTTP, HTTP/2, WebSocket framing, fetch bytes, agent limits, idle clocks, active sockets, generations and pool transitions in shared source. Schedule work through the common timer and executor operations. Keep the required platform operations for system I/O and actual time. No TLS path is reintroduced.

### Shared I/O and counting

Use one platform:io endpoint for the connected byte operations of files, process pipes, standard streams, sockets and worker channels. Keep endpoint creation specific to the actual system facility. A child launch returns its actual optional endpoints and monitor together with pid or the original failure. Move or adopt each endpoint once. An accepted connection has the same byte interface. Prevent release while an operation is outstanding. Check the generation before delivery. Closing retires waits and releases once. Keep nonblocking reads and writes distinct from endpoint readiness and a synchronous wait over a set. A regular file must use actual positioned I/O or a worker, never readiness as a substitute for completion. Never lose the distinction between retry, EOF, partial progress, broken pipe and failure. Keep datagram boundaries and passing a channel distinct from byte I/O. Raw operations with an offset take a checked optional signed file position. All providers use one monotonic and real clock service, one alarm service and one wake service. The shared runtime owner stores program-local state. A target supplies only the actual owner and host facilities.

Keep the same input types when choosing related operations with a boolean. Use true for parent in processNumber, user in identityNumber, real time in clock and writing in ready. On Linux common:process/auxiliary reads /proc/self/auxv, checks the positive page size and clock frequency and keeps them in one slot. kernelSnapshot returns system name, node name, release, version and machine in that order. A platform with direct managed process or OS observations may supply them, while shared code interprets Linux text. Signal a child by signalChild on its live Handle, never by number. Close its pipes through the shared endpoint operation. Associate a stable process handle with reaping. The host must not deliver a signal to a reused pid. Target worker adoption checks actual parent, peer and inheritance policy before making a channel available. The common owner consumes it once.

For every required row record the reason it cannot be implemented from other rows. A lower count alone cannot justify weakening types, losing atomicity or replacing a native facility with an approximation.

### Minimum file and floor operations

Use statNumbers for path metadata and directoryEntries for names and kinds. Build one checked DirectoryPage in common. Shared callers derive statOptional, pathExists and listFolder. Map only the specified typed failures to absence. A directory listing must fail before publishing an invalid name. Use readBytes and writeBytes for whole-file transfer. Text conversion, copying a tree and all 25 tasks are shared. Compare identities in common using the two open files before truncating. Use createDirectory(path, mode) for an exclusive single directory with 0777 or 0700 subject to the creation mask. Common code owns recursive creation, reporting the first created path and generating a six-character temporary suffix with rejection sampling from the common random byte service. Retry only a typed collision. Keep createLink(target, path, symbolic) in public order for either link operation. Select removeFolder for an empty directory and removeFile for a non-directory. Keep removeTree(path) for host-enforced recursive no-follow semantics. Common code checks the entry kind and owns force, permission failures and whether recursion is allowed. No check followed by unsafe deletion. No replacement for access permission checks or atomic rename.

#### Filesystem watch ownership

Open a platform Watch with watchOpen(path, name, recursive). Its public port is the sole Endpoint for broker readiness and io.close. The private registration state lives beside it in the supplier. A service retains that state with its resource. Only the port identity crosses for executor use. Poll watchNext with the Watch and return one kind and name or null. Only on null wait for read readiness. The kernel holds pending events. Invalidation and overflow are explicit failures.

Share one live watch in the common registration. Under a short lock copy a live claim for polling or take the last published owner on retirement. Release the lock before platform work. Drop the poll claim before awaiting the port. Close the port once outside the lock. A failing reference operation also closes it. Suppress late events and wake failures after retirement. Drop releases all private state once the last in-flight poll finishes. Check repeated close, close during polling or wait, two queued changes, recursive changes and invalidation. No separate platform watch task, closer or readiness queue.

Count the floor separately. Built-in operations require no provider. Scalar assembly is common:text/builder. The compiler selects key hashing from the checked closed key and supplies the generated join, resumption and failure report. Only the two bit-preserving conversions, worker provision, current executor, message transfer operations, host wait set and single clock require direct target support. The wait set has distinct setup, arm, removal, wait, wake and retirement responsibilities. The existing common queue owns order and semantics above the actual cross-thread handoff. Keep builtin and generated cases with their owners. A public case that covers behavior remains even when its target-specific duplicate falls away.

### Public streams and stream

Read from the owned queue before requesting more input. Write in order and close after the last accepted write. Cancel, close and failure retire pending work exactly once. Use one common:collections/queue.Queue<T> for events, warnings, chunks and other FIFO values. Push onto an incoming list. When the ready list is empty, move the incoming values to it in reverse order. Take ownership of the last ready value. Retain the existing unit of backpressure. Web streams count chunks. Node byte queues track bytes. A write reservation that can be removed by id remains a reservation list. One common:streams/wait.Waiters owns pending signals. Register before suspension, unlink on either completion or cancellation, detach a whole batch before waking. Both providers use the same executor wake. Compression uses the codec supplied for zlib. Stream adoption uses the shared I/O endpoints described above. Do not request a platform method for a queue, watermark or stream transition. The raw endpoint, executor and codec bindings stay open until their contracts are available.

### Public events

EventEmitter, EventTarget, transport and the program registry use the same common:events/list.List<F> for ordered entries, optional prepend, snapshot caching, retirement and listener count warnings. One shared entry owns the callback. A live id is positive and retirement sets it to zero. Allocate ids outside per-event lists when subscriptions may survive list replacement. A snapshot holds references and preserves order. Node emit keeps its original snapshot even if a listener detaches another one. A once handler claims its call before removal. EventTarget and stream dispatch recheck subscription or id before each call. Detach by id under the guard. Release callbacks and signal links after unlocking. A missing id does nothing. Preserve error event handling and the existing separate program-failure and warning routes. Use the loop owner, wake, timer and uncaught-error delivery services. Keep signal acquisition and release with the system supplier.

### Public abort

A signal keeps its first reason and the ordered handler list from Public events. Registration on an aborted signal returns a closed subscription. Publish the reason first. Move the list and parent links out of the lock, disconnect parents, then invoke each still-live entry once. Route listener failures through the shared error reporter and continue delivery. Parent subscriptions retain their source but reach a child weakly. Keep abort(), timeout() and any() in the provider using the shared timer. No independent platform operations. Cover duplicate abort, removal during delivery, abort during dispatch, pre-aborted parents, first reason and cancellation.

### Source evidence and raw interfaces

Write the consumer as `demand: "common/src/fs/operations.ts#rename"` using the actual local binding after any alias. For node: and js: only actual calls in common supply this evidence. Refuse any direct platform import or re-export in node-native and globals-native. A package edge must follow the same direction. Record remaining direct legacy imports as failures until migration is complete. A provision instead names its compiler, source under src, and the binding used at the provision site. Verify the selected compiler source through its checkout, never a supplied code fragment. Keep a module-relative key per contract operation. Treat a symbol in a comment, string, bare forwarding export, type-only import or unrelated property as no value call. Reject ambiguous evidence instead of guessing. Check all target files that exist even when no contract exists. The transition check may report outstanding target work. Missing suppliers fail the release check.

Use `platform:io` for Endpoint, Lease and the operations reached by the consumer. Request read(port, data, position), write(port, data, position), close(port) and standard(fd) at their uses. The broker operations are below. A nonempty read returns null on retry and zero at EOF. A nonempty write returns zero on retry and null on a broken pipe. Byte position is int64 or null. A non-null position requires a file. Cancel an individual wait by closing that task. Closing a standard adoption never closes the underlying descriptor. A file request owns its data and endpoint until the worker retires, including after cancellation. Use a single exclusive directory creation with path and uint32 mode. The caller chooses the ordinary or private directory mode before creation.

Use [scoped storage](LLD-channels.md) with `slot<T>(executor, create)` for one nominal state per executor and closed type. Reject reentrant construction. Publish only a fully initialized owner. Release the slot on the executor after retiring waits. Use `platform:clock.now(real: boolean): int64` for nanoseconds on the selected clock. A one-shot `common:timers/wait.start(delay: uint32, referenced: boolean): Task<void>` measures milliseconds and is cancellable by closing its task. Use the executor wake only for crossing into a waiting executor. The shared queue determines delivery order. These names describe the intended common interface. They create no row before a direct request.

#### HTTP/2 block ownership and completion

Once END_HEADERS arrives, take the block from the session and replace its byte list with an empty list when transferring it to the decoder. Keep stream id, dependency check and end flag available until delivery. Use uint32 shift counts and a uint64 accumulator for HPACK integers. Keep the end flag of each outgoing header block on its first frame until its last continuation is selected. A later final response must never close a stream when an earlier informational response leaves the queue. Reject new client work after GOAWAY and retire queued requests even at zero admission credit. A reset before initial admission sends no frame. Drive the common byte engine from the existing provider, whose session wrapper explicitly shares its engine.

## Public filesystem operations

Follow node:fs and its promises and watch paths into common:fs. Keep public overloads, options, directory walks, output classes and listener subscription there in the node provider. Place task requests, active directory tracking, validation, text encoding, metadata policy, directory management and the open file owner in common. A common source may re-export the exact primitive if it also consumes it, but a forwarding export alone is no request. Both synchronous and asynchronous paths use the same raw operation. No parent component is reduced past an unexpanded symbolic link. Stat before moving through a component and reject a non-directory before a pending separator, dot or parent. Preserve leading root and fail on an empty path. Use a bounded symbolic link traversal with ELOOP after 40 expansions. Only suppress typed missing observations in the optional operation. An existence query alone treats inaccessible paths as absent.

Use directoryPage once with paired arrays names and kinds. Publish the common DirectoryPage after checking the lengths. An exclusive createDirectory uses 0777 subject to the creation mask, or 0700 for a temporary directory. Create missing prefixes in order, check that a collision is really a directory and retain the first creation. Keep unlink and empty-directory removal as distinct host actions with different final-kind checks. Never weaken the anchored removeTree. Use a byte source for uniformly selected temporary names. For copy retain the metadata order and checked identity described above. The current working directory comes from the same system operation used by process.

The file open request carries numeric flags decoded once by common, original path and permissions. Use 0666 when no mode is supplied. Retain the in-flight operation on the checked Endpoint generation until completion or retirement. A sequential call passes null position, a positioned one leaves the cursor unchanged. Never seek and restore. Use one transfer for a partial read or write. Reject a closed handle with EBADF. Transfer write bytes to the worker, copy only the returned read bytes to a borrowed buffer. Handle stat, truncate and sync use the open file directly. A close retires the endpoint once. Repeated close is harmless. A late result never reopens it. Dropping an unclosed handle requests release. Cover close races, invalid flags, repeated close, nonzero positions and a short read leaving the rest untouched.

A watch supplies the shared immutable event pair. Retire its active bit before the host close and ignore late completions. A null completion is terminal. Cancel when iteration ends. Recheck the owner during delivery. Preserve persistent and recursive choices. Failure while watching goes to the error listener or the async consumer. Keep the platform watch open, next and close operations separate.

An endpoint wait grants a retry only. Hangup wakes the reader to drain before EOF. A closed endpoint retires pending waits. Each wait owns its registration by generation and direction. Synchronous child collection waits over the live endpoint set, exit and a deadline even with no pipes. A slot uses the exact package instance and all closed type arguments. Do not hold a lock while creating the value. Discard an unused owned factory once, release a failed construction for retry and preserve outstanding Rc handles when the executor retires.

#### Shared stream pressure and executor completion

Use common:streams/bytes.ByteQueue above Queue<uint8[]> for both providers. The queue owns a single read and take path, including its chunk count and byte count. Derive spare capacity from the chosen unit and any work in flight. Web readers also accept explicit unmet demand at zero capacity. Node transforms retain the zero-mark convention of no byte bound. A queue does not decide whether cancellation, failure or a final write is legal.

Use common:tasks/completion for both providers. Same-loop suspension belongs to the task runtime. Isolate the pending task completion binding in common:tasks/completion. It supplies one source, its pending wait and same-loop resolution. A resolution before a wait latches one notification. No platform signal service is needed here. Closing an outstanding wait unlinks the continuation. A wake schedules a continuation and cannot enter it synchronously. Waiters detach the complete list before resolving any signal. Keep the completion binding open for the compiler owner. An operation that crosses threads would need the executor service separately.

## Calendar and HTTP dates

Move the existing Date calendar, range, ISO conversion and local arithmetic into common:date once. Use floor division at midnight before 1970. Keep all calculations in signed milliseconds. The common UTC formatter uses the English weekday and month abbreviations, two-digit day, clock with whole seconds and literal GMT. Date.toUTCString retains signed years padded to at least four digits. The HTTP consumer uses httpDate(time: int64) with exactly four year digits, failing outside 0000 to 9999. Never use local time or a platform formatter for UTC. Check the epoch, its previous millisecond, the leap year 2000, the HTTP example and bounds.

One platform:date.zone(time, wall) observes the offset in seconds east of UTC and the current zone name. A UTC instant queries that observation directly. For a local wall reading request the offset for the earlier occurrence when clocks go back and the offset before a gap when clocks go forward. The platform must consult actual transition rules for that local time. Do not guess from a fixed sampling interval. Apply the offset in common and check the range after conversion. Reuse one observation for local date and clock formatting. Ignore seconds below a minute only for the displayed GMT offset. Time comes from the shared platform:clock.now(true) converted with floor division. Preserve the distinction between a missing host capability and a valid zero offset.

#### Stream endpoint ownership

The provider imports common:stream/port. A NativeStream pairs the shared Source with the selected platform:io.Endpoint and Waiters. The adoption owns a Port and the lifetime of any local open or read task. Keep the initial open eager. Only the first adopter reserves that job. Use platform:fs.open(path, flags, mode) on a worker and the same platform:io.read and write at explicit offsets or at null for sequential access. Close a late open result. Never transfer a guard or slice to a worker. Drop or cancel the pending task outside the lock. The worker or readiness registration keeps its handle valid through retirement. Release a retired endpoint once by taking it out of the shared slot. A borrowed close releases no descriptor.

For standard input and pipes, read only when demanded. A null result requests ready(endpoint, false), never EOF. A successful read transfers one owned chunk. Distinguish null writes from retry and final flush. Standard output uses direct, unbuffered descriptor writes. A completed full write has no separate userspace buffer to flush. Use one synchronous standard write operation for warnings and console output. Synchronous terminal output requires blocking readiness when an endpoint would block. Keep stream errors and drain notifications on the program registry. Use `slot(executor, make)` for the program owner and mark values. Resolve the default console by its nominal slot type. Each alarm is rooted by its own task. No raw function takes or returns a common class.

Place executor completion, root tasks and unhandled failure delivery at the language boundary in common. Program-specific terminal, signal and exit operations stay with the process supplier. Use common:tasks.suspend for same-executor completion. An unresolved supplier is a missing dependency to record, never a reason to emulate an executor or poll.

### Time zone input facts

The zone operation accepts the complete signed millisecond type with the compiler condition "nothing". A platform that cannot represent a requested instant must report a checked failure, never an unchecked precondition or a substituted UTC result. The supported calendar range is a behavior of the Date caller. Free text describing range is not a compiler condition.

#### Same-executor wake binding

Use the compiler-provided common:tasks.suspend(register, detach). The only completion cell is common:tasks/completion. Store at most one owned resume callback and a generation there. Reject a concurrent wait. A wake without a waiter latches one signal. A registered waiter takes the latch or leaves its callback in the cell. Take and invoke a callback only after unlocking. Choose the next waiter number before suspension, after rejecting an outstanding wait. Give the runtime both owned callbacks at entry. Registration runs synchronously. The separate detach callback holds a weak reference and removes only the matching registration. A late close cannot cancel a newer wait. Use Clone and call `owner.clone()` for another handle. Import Wake directly from common:tasks/completion. Keep the program slot outside the cell. Waiters register by id in the shared ordered list. A wait on either of two lists shares a cell and removes both entries when it returns or closes. No platform rows for suspension.

### Web text and numeric prefixes

Use one Tsonic implementation of the whole URI operations in `common:text/uri`
for both globals packages. Keep the component operations at their existing
entries. Preserve the spelling of escapes for reserved delimiters. Validate
UTF-8 strictly and join valid escaped UTF-16 pairs for legacy unescape.
An isolated half fails. Use `common:numbers/prefix` for the signed prefix,
radix, fraction, exponent and infinity grammar. Keep the unsigned accumulator
and the asymmetric int64 limit. Roll back an incomplete exponent. Convert
only a validated decimal with the language parser and preserve signed zero.
Delegate the JavaScript Base64 alphabet, padding and white space checks to
`common:text/base64`. The public wrappers own the Latin-1 mapping and the
diagnostic text. No native declarations, retention or callbacks. Check the
installed cases for malformed input, prefixes, ranges and non-ASCII text.

### Public readline

Use common:readline/editor.Editor for the node:readline interface and promises. It owns incremental UTF-8 decoding, two scalar lists for editing, saved input, bounded history, escape parsing, prompt and output. Keep terminal input, writing and asynchronous delivery in their existing owners. Pass all time through platform:clock.now(false) in common. A CR emits one line. Suppress a following LF within the configured delay of at least 100 ms, including a split across input chunks. Flush unfinished UTF-8 and a nonempty line once at EOF. Ignore input after close. Only terminal mode interprets escape sequences and editing keys. History drops adjacent repeats and optionally older duplicates. Navigation restores the saved edit. Render the prompt and text once per changed run. Count columns up to the cursor, ignoring ANSI control sequences, applying tab stops and using Unicode 17 scalar widths. Use zero columns for nonspacing and enclosing marks, format controls and control codes, two for wide or fullwidth and one otherwise. Obtain width intervals from the [Unicode Character Database](https://www.unicode.org/Public/17.0.0/ucd/). Test split scalars, CR timing, terminal editing, history, cursor placement, EOF and closure. No native editor.

The Node reader owns the editor. Only the reader and its synchronous calls hold that editor. Explicit close and end of input finish the editor while it is observable, record any error, wake producers and answer pending questions. The final reader drop sets only the shared ended flag. An outstanding writer can still observe that flag. The private editor and its line disappear with the reader. Dropping them takes no mutex and cannot report a lock failure. Exercise both Node entry points with an explicit close and with the last handle going out of scope.

#### Listener admission and wait ownership

Transfer an incoming handler to its entry before any fallible list allocation. The next positive id becomes visible only on admission. An exhausted id space fails before publishing the entry. The entry owns cleanup even on a failed admission. Transfer an owned cell reference to registration. The detach callback owns only its generation and weak reference to that cell. Task cancellation releases the saved continuation after unlocking. No callback or waiting task is lost on a failing edge.

#### Program event ownership

Create one Owner per executor with `slot(executor, make)`. Export eventOwner through the Node registry so process termination, signals and stream notifications use that owner. Allocate private channel keys monotonically inside that registry. They never cross to another executor. Reject exhausted keys and registration on a closed owner. Release a signal lease once via common:process/signals after Ticket.detach returns a number, or at final owner retirement. Never call handlers or release a lease under the registry lock. Process status, exit and terminal functions stay in common:process. Use common:tasks for cancellable background work and failure reporting.

## File transfer over endpoints

Use uint32 flags with independent bits 1 read, 2 write, 4 create, 8 truncate, 16 append, 32 exclusive creation and 64 synchronized access. Decode the accepted public spellings once. An open with just 2 requests write permission on an existing file, never creates it and never truncates on open. Use that for truncateFile after checking length. Use 14 for replacement and 22 for append. For readBytes reserve a bounded initial amount from the open size. Continue through short reads and size changes to actual end. Complete each write in a loop and reject a nonempty write without progress. Always close on exit. Close the destination before the source even after failure.

For copyContents open the source, reject directories, then open the destination with 6 and source permissions. If the open device and inode agree, return without touching the data. Otherwise truncate the open output, transfer bounded chunks, then restore permissions on that same endpoint. The changeMode subject is a path for chmod and an Endpoint for the open output. A name lookup at this point could change a different file after rename. Preserve timestamps separately when the traversal requests them. Cases include write-only access, missing truncate, same file by hard link, replacement by shorter data, empty input and output, short transfers and close after failure.

### Public console

Use one default ConsoleState per process via `slot(process, make)`. All threads share its groups, counters and timers, as they share the terminal. It has no retirement, so a program that only prints needs no executor. Each constructed Console owns fresh state. The grouping depth is an `Atomic<uint32>` beside the Mutex of the labels. A line reads the depth without a lock. Group entry and end change it under the lock. Change a label in one locked operation and release the guard before writing, awaiting, formatting or dispatching a warning. Group entry returns the old depth. Never decrement below zero. Reset only existing counters. Preserve the first start on a duplicate timer. Use the common monotonic clock in nanoseconds. Remove a start only at timeEnd. Share count lines, warning messages, integer duration formatting, quotes, trace headers and two-space indentation of every line. Node rounds to microseconds and prints three decimals. The global surface truncates to microseconds and omits a zero fraction.

The global surface joins arguments with one space. Use common:process/output.writeStandard for synchronous output on 1 or 2. Preserve a missing argument separately from an empty string. Write errors propagate. The Node provider keeps util formatting, truncation, colors, process warnings, custom Writable streams, ignoreErrors and terminal clear. Only trace captures the current thread through platform:diagnostics.stack. Keep its single native display string intact, including indentation and line breaks. Append it after the heading with one separating newline. An empty display leaves the heading alone. Check both an empty and a multiline display. No platform console, label, warning or quoting operations. Verify independent instances, default aliasing, group underflow, duplicate labels, missing labels, both time formats, controls, trace and failure on a custom sink.

### Ownership during a file request

The result of a worker open owns only the endpoint and the right to close it. Its synchronous methods consult the retired bit, take the right once by compareExchange, and release on drop. Construct the task-facing handle on the caller's executor. Its methods submit work and do not cross the worker boundary. An asynchronous close moves the right to a request with the same release rule. Thus cancellation before receipt of the open result or before execution of a close request still releases the file. Explicit close reports the platform error. The nonthrowing drop hook releases a still-live endpoint only.

#### Nullable console outcomes

The elapsed result is null for a missing label. Compare a present duration with its complete formatted text only after handling null. Contract cases use an empty fallback because a successful line always contains a label separator and a duration. Check absence separately after the final read.

### Public timers and warning turns

Use common:timers/wait.start(delay, referenced) for timeouts, immediate waits and each interval. Zero waits for a later turn. Keep the original unsigned delay. Reuse the monotonic clock for a refresh or change of reference. Refresh starts a full delay. A reference change preserves the original deadline, rounding a positive remainder up to milliseconds. Repeated equal requests do nothing. Keep the reference flag for the next interval too. Start each new interval after the previous call. During the callback remember a refresh time and apply it once when the call returns. Keep immediate, timeout and interval methods on the existing public handles. The js: Timer now requires explicit copy, as it contains shared state.

Use common:tasks.background for the single current wait. Its owned stop function closes that task at most once. A caller may discard the public handle and the alarm still runs. The task retains the callback and registration. The handle retains only the status and a weak link to the alarm. Avoid a cycle through a callback that holds the handle. Detach the stop function before invoking a callback. Never stop a task under a guard. Invalidate the earlier generation before stopping for replacement. On cancellation record explicit cancellation. On natural completion, registration failure or callback failure retire without that flag. Propagate failures through the executor. No second task registry. Keep promise waits directly cancellable by task close. Reuse the pending count and Wake for intervals.

Warnings schedule a zero-delay turn and use the program registry, pid and standard error writer. Reset the scheduled flag if scheduling fails. Launch the HTTP/2 reader and writer as ordinary async calls. Closing the session wakes their waits. A separate turn that owns a completed task is unnecessary.

#### Queued timer callbacks

Transfer the owned callback directly to common:tasks.microtask. Drain the executor FIFO before the next timer, including callbacks added while draining. Report each failure through the same executor and continue with the remaining callbacks. Check two queued calls and a third call added from the first, including a pending turn.

### Modules outside the current review

Apply the same direct-import check to every native public module, including crypto and its submodules. Only common requests platform operations. Check all common calls, manifests and suppliers.

#### Alarm ownership

The callback field derives only from the owned callback constructor input. A copied registration contributes no callback origin. Move each owned callback to its final alarm before arming and retain it there across waits. The revocable stop function is independent of the task input. Transfer it only after successful registration. An interval consumes the common Wake directly. No subscription, mutex guard or caller loan crosses a wait. Revoke retired waits without reaching a newer generation.

### Web compression streams and response bodies

Use the single incremental engine of [Compression](LLD-compression.md) above common:streams/input. The Web constructor accepts gzip, deflate or deflate-raw. Reject other formats before acquiring the stream. Reject trailing data. A response additionally accepts Brotli decoding and chained gzip members. Use raw DEFLATE for a deflate response only if the first byte excludes a zlib wrapper. A pending response decoder belongs to its body. Neither surface has a platform codec or a second cursor.

The two transform callbacks own copies of one shared codec reference. Submit owned bytes once per write and an empty final input once at flush. Hold the guard only for a synchronous codec operation. Drain one bounded chunk at a time. Await readable demand before enqueueing that chunk. This allows an exhausted input or empty flush to return without waiting for an extra read. Never pull another output while the current one is blocked. On cancellation release the pending chunk and propagate the first failure to both ends. Keep ContentDecoder.put and next for the asynchronous response sequence. Check a split header, two outputs for one input, a truncated trailer, a rejected second member, response concatenation and cancellation under pressure.

#### Listener errors and background sources

Move the owned error to common:tasks.uncaught on its executor. Continue delivery after reporting. Node emitUncaught takes ownership, lends to emitError and moves to uncaught if no listener ran. Transfer the watch error into fail and then emitUncaught. The global reportError transfers its input directly. For Rust and Mojo bind the role to loop.uncaught(error: owned<Error>). Offer it as an ordinary error. End an accepted report after dispatch or keep a refused report whole through the failure exit of run. No platform listener, error text conversion or separate NativeTurn. Source watchers that end on close use a plain async call. Owners that must stop pending work use the revocable stop function from common:tasks.background. The dispatch helper still assigns a failed operation to its own error callback before any unhandled path.

### Public URL and form parameters

Move the identical native URL modules into common:url once. Keep the parser, authority and address parsing, IPv4 and IPv6, path, record, setters, form encoding and percent decoding there. Use common:text for UTF-8 and escapes and the existing IDNA owner for domain conversion. Keep ports, default ports, bare query and fragment delimiters, opaque paths, file hosts, relative resolution and blob origin in that representation. Parse and validate a replacement before publishing it. Invalid constructors and href assignments fail with ERR_INVALID_URL. Invalid individual setters leave the old part alone. Share the plain endpoint projection through the five read operations protocol, hostname, port, pathname and search. Keep the existing TLS refusal. Node legacy URL and path conversions stay with node:url.

Use one ordered list of entries with name and value. Keep repeated names, first match, all matches, set at the first position, value-filtered removal, stable sort by UTF-16 code units and form escaping. Keep the parsed raw query until an edit. Only a standalone input strips its leading question mark. A linked list shares an edit flag with its URL. Any edit including a no-op sort selects form serialization thereafter. An edited empty list removes the query. Search or href replacement installs the new entries and clears the flag. Keep the actual query text in the record, never a second flattened alternating list or a native URL handle.

The global URL owns its record and lends out a mutable parameter object. The Node URL and its parameters have separate copyable identities. Replacing a Node query updates the same parameter owner so a previously obtained alias continues to work. The parameter owner survives its URL. Never call user code under either lock. Drop superseded duplicate modules, internal entries and opaque platform aliases after redirecting their users. Check held aliases across assignments, independent copies and standalone lists, repeated fields, a bare question mark, supplementary names, invalid href, blob origin, IPv6 and file paths. No platform demand.

#### Web compression cursor

Convert public text to the closed Format of common:compression at the provider boundary. Select Gzip, Deflate or Raw for a public Web transform. A response can also select Brotli for br and Raw from a deflate header. Unsupported labels fail before cursor construction. Zstd has no public Web spelling here. The copyable common:compression.Compression(format, decompress, members) owns synchronization. Move one copy into each callback. Transfer a fresh copy to each delivery task. Call put(owned bytes, finish) and pull next() through null. One chunk contains 1 to 16384 bytes. Preserve errors and the original stream pressure path. The response adapter only selects the format and member policy. No separate Brotli state in the provider.


### File watch delivery

Start the one receive loop with common:tasks.background after opening the registration. A weak owner prevents a retained receive loop from keeping the public watcher alive. Closing the registration interrupts its outstanding wait. No other watch task launcher or event loop is needed.

### Util and incremental text decoding

Use js:text for incremental decoding. Its native provider uses common:text/codecs. Resolve Unicode and Windows-1252 names first, then the legacy label table. For example, a Shift_JIS lead byte remains pending until the next input or flush. Reject unsupported labels with ERR_INVALID_ARG_VALUE and malformed fatal input with ERR_ENCODING_INVALID. The JavaScript provider translates the host errors to the same codes.

Use [Encoding Standard decoding](https://encoding.spec.whatwg.org/) and its [indexes](https://encoding.spec.whatwg.org/indexes.json). Generate the single-byte indexes that the additional labels reach and the Big5, EUC-KR, GB18030, JIS 0208 and JIS 0212 tables. Use the shared integer-table reader. Keep an unmapped entry distinct from U+0000. GBK shares GB18030 decoding. Use the GB18030 ranges and reserved gap. Retain the Big5 two-scalar exceptions, Shift_JIS private-use range, EUC-JP plane selection and the ISO-2022-JP escape and output states. Never guess an encoding from the data.

Own only unfinished bytes between calls. On malformed input consume the invalid prefix, replay following bytes as required and emit a replacement, or fail with ERR_ENCODING_INVALID_ENCODED_DATA in fatal mode. Final input consumes an incomplete prefix as an error. Reset after final input or failure. Verify every split of a multibyte character, restored ASCII after an invalid prefix, empty final input, fatal recovery, escape changes, supplementary output, and the standard decoder options. Keep Node inspection, formatting, argument parsing, terminal styling and environment parsing in their existing typed owners.

#### Buffer and text length limits

The largest list count and text length are the maximum uint32 value, 4294967295. Keep the two named limits in common:buffer. Expose the list limit as uint64 to node:buffer and the text limit as uint32. Validate a concatenated length once in the wider type before conversion. These values describe representability. Allocation can fail earlier. No runtime query or platform registration.

### Demand for a method of a platform type

A contract method uses Type.method and a receiver with its actual platform type, access and escape fact. Point demand to #LocalType.method where LocalType is the named import, including its local alias. Identify a field annotated with that exact type in its own class and an actual this.field.method(...) call there, or a typed parameter and its method call in the declaring routine. Match the operation, module and receiver. An unrelated property of the same spelling, an uncalled reference, a declaration or a type from another module proves nothing. Never borrow evidence from a different class or routine. The selected target supplies methods on the exported class.


### Executor and service contracts

The common executor owns slot access, idle accounting and timer registration. The service keeps open resources behind a number and generation. In tools/bridge one generator reads checked signatures and emits both sides of each eligible Rust crossing, including status and result handling. It never exposes an executor slot or callback. Source demand is required for executor rows too.

### Caller-owned input buffers

Use read(port, data: mut<Slice<uint8>>, position): uint32 | null.
An empty destination returns zero without a system call. That zero conveys
no end-of-input observation. For a nonempty request return null on retry,
zero on stream end and otherwise the exact count written. Preserve the
offset for positioned operations. State writes ["contents", "none"] on the destination. Write only the returned prefix. Validate
the count against the supplied capacity before observation. Never retain a
slice, resize its owner or overwrite its suffix. Failure cannot expose
uninitialized bytes. Shared code maps a typed WouldBlock to retry.

For receive(port, data) and receiveHandles(port, data) use the same
exclusive call-only buffer. The first returns Packet(source, count)
or null. A zero-length datagram has a sender and is a real packet.
The second returns Packet with count and handles or null. Reject
truncated control data and release unclaimed rights on every failure.
Both packet callers supply nonempty space. No byte vector crosses in
the result. A service writes directly into the caller's data, separately
from the status or metadata result. Only variable metadata needs a ticket.

Retain scratch space across retries and loop iterations. Where the public
result transfers bytes, allocate the destination once and publish just the
initialized prefix. A blocking worker receives its own storage by move,
never a caller's loan across a wait. Closing the wait leaves that storage
with its worker until completion. Reuse the signal, discard, random and
child buffers. Keep a worker frame's partial bytes and handles together.
Test short input with an untouched suffix, zero capacity, EOF, retry,
empty datagrams, ancillary rights, truncated control and cancellation.

## Target selection for platform demand

A contract operation may specify targets as a nonempty list of distinct
target names from js, mojo, csharp and rust. Omission keeps the existing
requirement for every selected platform. Check the names and the actual
consumer before filtering supplier obligations. Reject duplicate, empty,
unknown and malformed selections. Never infer a selection from the name
of a module. Report a missing supplier for every requested included
platform. Continue checking the dependency direction for every source
even outside a selection. An explicitly selected operation outside the
Rust service does not create a Rust service export. Continue rejecting
unexpected exports.

Use the operation field in common/contracts/gpu.json. Device count is
requested on mojo and js. Only mojo has a device, so all other device
operations are requested there. The JS package provides its zero count
directly in libs/platform/js/src/gpu.ts. It has the private platform: prefix,
only the js target, the common version and no dependencies. The JSON,
memory and SIMD entries use ordinary language operations on JS. No
dummy supplier or kernel execution path is required. Check included
and excluded targets on the same fixture and preserve default coverage.

### Executor wait on borrowed descriptors

An executor ticket owns its resume action without a loan. Enforce
`origins<Resume, never>` on that field. A batch of removed tickets can
leave the guard and its book without retaining either one. Check the
origin where a resume action is installed.

Only the broker imports `WaitSet` from `common:executor/wait` on Rust,
C# and Mojo. Follow the wait operations in language the concurrency contract.
`new WaitSet()` acquires the set. Copies name the same state. The
synchronous methods `change`, `discard`, `arm`, `elapsed`, `sleep`,
`wake` and `close` read the receiver, borrow inputs only for the call
and return owned results. Use `discard()` to clear descriptor interests
while keeping the wake pair. Use `arm()` to enable timing and
`elapsed()` for the last completed sleep in nanoseconds, zero if
unmeasured. The executor assigns nonzero
generation tokens, keeps each endpoint lease through removal, checks
the returned generations before dispatch and owns the deadline.
Use the existing descriptor.waitReady service and one registration
table here. No native target owns another table.

* The WaitSet constructor takes one nonblocking close-on-exec worker channelPair. Unwind
  both ends on construction failure. Reserve poll row zero for its
  reader. Keep the reader lease during the single wait. The wake is
  private and its token is zero.
* change replaces both directions under the table lock. An enabled
  direction occupies one row. Prepare capacity for all three columns
  before replacing any row. Reject invalid descriptors and conflicting
  active tokens. Both zeros remove the registration. Only numbers cross
  this boundary. Never own or close the registered descriptors.
* sleep holds the table stable through descriptor.waitReady on the fd
  and direction slices. Minus one waits indefinitely. Reject smaller
  values. Zero polls now. Use every returned row once, including hangup
  and error rows for either direction. Drain only the private reader to
  WouldBlock. Include zero once with other ready tokens. An empty list
  means timeout. The platform retries interrupted poll against the
  original deadline. The wake fd participates in every retry.
* wake writes one byte through common:io without the table lock. A full
  writer already has a wake. Retry interrupted wake transfers. Fail on
  a closed pair or an unexpected transfer result. After quiescence,
  close retires the table once and closes both ends even on failure.

Check replacement, removal, independent directions, conflicting tokens,
descriptor reuse, hangup, timeout, cancellation, simultaneous wake and
data, a full writer, partial acquisition and repeated close. Check
the service re-exports and endpoint leases in each installed target.

#### Wait table construction and bounds

Initialize all three row-zero entries in the Interests constructor.
Count the replacement directions with uint32 and test the remaining
capacity against the uint32 limit before any insertion. A missing
native error code is not an interruption. Preserve the original error.
Record descriptor.waitReady for all three native targets against the
call in executor/wait. It is the existing service in descriptor §15.

### JavaScript provider parity

Compare the public modules of node-js and globals-js against node-native
and globals-native after resolving re-exports. Compare generic bounds,
constructors, members, modes, parameter types, overloads, return types
and origins. Ignore local parameter spelling when it has no effect on
the call. Keep process.MemoryUsage as a documented provider difference.
Use the common declaration when a moved operation has two public forms.

Remove node:tls and node:https, the HTTP/2 secure server, credential
fields, callbacks, native imports and tests using certificates.
Keep clear session, settings, callback, teardown and error cases.
Validate an HTTP/2 authority before Node can select its transport.
Reject https: and wss: with ERR_TLS_UNAVAILABLE before connecting. Apply
the same refusal in fetch on each hop and in WebSocket construction.
Ordinary URLs and DNS TLSA records remain data. Use the JavaScript GPU discovery and failure rules in platform-js/LLD.md. Check inventories,
signatures and both JavaScript providers together on Node 26.

#### Portable URL and copy contracts

Use the same Address from common:url/endpoint for both public URL
classes on every provider. The JavaScript packages declare their direct
dependency on the matching release of @tsonic/common. Resolve the local
lock to the sibling provider in this repository. Keep URL ownership as
specified by its public module. The interface only reads the five
address components. No second parser or additional native operation.

Require explicit copy for js: Blob, File and Timer. This preserves
the same calls on all targets. Shared immutable bytes and a second
timer handle can each retain an owner. Keep this cost visible. Passing
a read input alone still needs no copy. Use move for a last transfer
and copy only for another owner. Verify the signatures and clients.

### Signal source error code

Pass a synchronous read function (error: Error) => int32 | null to
signalSource after the number. Read the optional detail with hostFailure.
Return the numeric native code or null. Keep the function call-only and
local. No error text parsing, errno read after formatting or dependency
from platform back to common. A supplier which delegates subscription
to a service does not transport the function. The service uses the same
common extraction at the implementation site.

### Signal subscription retirement

The subscription owns the disposition independently of the read leases.
Reserve registry capacity before opening. On the last release mark the
reader inactive and remove the entry under its guard. Outside the guard
close the endpoint and in finally call platform:process.releaseSignal
with its number. Propagate failures under normal cleanup precedence.
A later read lease end has no power over a new subscription. Check
multiple listeners, outstanding reads, shutdown and failed restoration.

Rust owns the saved action under platform-rust §S4.1. C# and Mojo call
service:process.releaseSignal(number) beside signalSource(number).
The service retains the disposition until the explicit release. No
callback, action record or lease crosses this boundary. Service and
executor integration remain to be checked by their owners.

### Executor readiness broker

Follow the concurrency contract and the owner protocol of A-2380. Put the private
broker in common:executor/broker on the three native targets. It alone
constructs a WaitSet and calls its change, sleep, wake and close methods. The checked
executor entry points are as follows.

* readyWhile(port: Endpoint, writing: boolean, referenced: owned<() => boolean>)
  returns Task<void>. Acquire the lease on entry. Reserve a unique ticket before tasks.suspend.
  Register during entry. Detach owns the lease and a weak link to the
  owner. Remove just this ticket before ending the lease. On failed
  entry unwind without leaving an interest. Use the live reference input below.
* handle() returns a copyable Wake for the executor to publish under
  its queue lock. Only wake(handle: Wake) may run off owner. Publish
  work before signalling. No wake can see a ticket. Hold no guard across sleep. A separate short guard excludes writes during
  retirement. Open the pair on first registration or arm.
* wait(timeout: int32, readyDepth: uint32) returns boolean. Run off
  the queue lock on the owner. False means no poll, either nothing armed
  or one turn of budget used up. A nonzero timeout always bypasses
  the budget. True means recheck work and absolute deadlines under
  the queue lock. Grant the existing ready depth and newly signalled
  work one turn each before another immediate poll. Apply the empty
  probe minimum below. Saturate the count and subtract the current
  turn on a zero timeout.
* close(port: Endpoint) is the one close for an endpoint that a task can
  wait for. Sockets, stream ports, message ports, child pipes, signal
  sources and watches use it. A plain file, which has no wait, keeps
  platform:io close. Close the endpoint first, so no new lease succeeds.
  Then look through the brokers of the process for waits on the same
  endpoint. Match identity, including when two endpoints refer to the
  same number. Post the ticket of each match into that broker's queue and
  wake its owner. The owner takes the posted numbers after each poll and
  removes closed and ready tickets in one step. A close decides the
  result even if the descriptor was ready in the same poll. Closed
  tickets fail with "Endpoint closed". A post that fails after the close
  is damage, as for a port. One path serves the owner and every other thread. A
  close needs no executor and creates no broker. No callback under a
  resource lock.
* shutdown() ends admission and retires the set after posts
  and tasks quiesce. No second scheduler, task table or native poll.

Each broker owns one Member with its wake, its queue and the endpoint
and number of each wait. Members is a process slot with weak links to
them. A new broker takes the place of an ended one. Publish a wait in
the Member before registration and then acquire the endpoint once more.
An earlier close fails that acquisition, and a later close finds the
published wait. Detach removes it before the lease ends, also after a
failed registration. Resume actions never leave the owner's book. A
close reads the waits of each live broker once. That is the same order
of work as one poll over them.

Reserve an executor slot on the caller's executor, on whichever
thread owns it. The input contract has `thread: "any"` and
`executor: "caller"`. The caller supplies the live owner. A thread
without that executor cannot access its slots. Neither the owner
nor the slot contents gain a transfer capability.

Use `slot<Broker>(executor, create)` per owner. Keep ticket id, endpoint, number,
direction, generation and owned resume together. Refresh a direction's
generation on membership change. Preserve the other direction. Use
nonzero uint64 identities. Never wrap. Retire on exhaustion. Capture
the whole batch under the owner guard, ignore zero and stale tokens
and remove every reported direction before invoking any resume.
Release the guard first. An already queued outcome still goes through
suspend's detach on delivery or cancellation. Never read endpoint data.

On driver failure retire endpoint interests before releasing leases. Unlink all
tickets under the guard. Deliver failures after unlocking. Transfer
the original error once and give other waits independent failures
with the same message. A failed registration or detach propagates its
own original error. Close an unarmed pair once even through failure. Check
two readers plus a writer, cancellation before and after poll, a
released number reused with a stale token, timeout and budget, wake
during sleep, close, registration failure and wait failure. Native
queue publication and checked target binding still require executor
integration. Close a listener with two waits, with a wait on another
endpoint, before registration, from another thread, without any wait and
with its number in use again.

#### Broker batch ownership

Move each removed ticket straight into the owner's mutable batch.
Do not lend a result from the guard. The callbacks must still belong
to the batch after unlocking. Pass the lease to detach by read from
its owned capture. At first open keep one copy behind the writer
guard and return the just opened set. Read a later set only from the
present arm. Exercise both arms and a callback that enters ready.

#### Broker retirement with two failures

Keep the original registration, detach or cancellation error at the
call boundary. Hand a separate report to stranded waiters. If closing
the failed driver also fails, keep the original for that call and
still attempt both ends. On poll failure give the original to the
first waiter and the message to peers. Only an ordinary shutdown has
no prior failure and must surface a close error. Check failed change
A plus failed writer close B during both register and detach. Require
identity A, both closes attempted, one completion per surviving waiter,
no notification of the caller being closed and a fresh pair on reuse.
Also check A during poll and B alone at shutdown.

#### Signal error classifier for service production

Export nativeCode from process/native-code.ts with only hostFailure
as a dependency. Use that same function at the ordinary subscription
and in the application producing both service roots. Return null for
absent details, absent codes or string codes. Keep the classifier
independent of signals, the executor and platform imports. Check its
source closure and the two producer calls. Do not change the wire.


### Live references in the readiness broker

The installed wrapper names only readyWhile in its broker plan. Use
that one checked instance for all registrations. The ordinary caller
ready(port, writing) supplies a constant true question.
readyWhile(port, writing, referenced) hands the owned question to
tasks.suspend as its third input. Query only on the owner outside
registration and wait set locks. An answer never cancels a wait.
No readiness or reference role or contract row belongs to platform:io.

Store the decision with its source. A watch supplies its immutable
persistent option. For child exit only, share one initially true
boolean per child. Both changes of reference and the pending query
use that same cell. The question never retains the child, the watch,
a lease or an executor. No second list of endpoints. Verify both
changes during a wait, two endpoints for one number, cancellation,
and a nonpersistent wait kept alive by other work.

### Rust and Mojo owner loop

Follow the concurrency contract and the checked program for entry and final status. Keep
Node and .NET scheduling. Keep the former native loops intact through
comparison. Bind ordinary private functions of
common:executor/loop to generated Future or coroutine adapters.

* One `slot<Loop>(executor, create)` per owner. Use a fresh nonzero increasing uint64 for
  every task, wait, handler and timer. Refuse exhaustion. Invalidate
  before ending. Keep frames, callback owners and errors on the owner.
  enter(resume, end, main, independent) returns a task ticket. Resume
  returns true on completion. End owns close and unread result cleanup.
  Keep typed results in the adapter. Stop once at a safe boundary.
  Queue at most one wake during execution. One main per executor.
  tasks/frame.ts implements [pending frames](../../../compilers/shared/design/hld/writers.md#pending-frames).
  Register each independent root once. Acquire its port before admission.
  Return stop on the owner and a Send wake action containing the port
  and ticket. Mark worker() only when this poll reports a foreign
  producer. Launch already holds the main claim. Background holds none.
* port() returns a copyable Port after broker.arm opens the existing
  pair. post(port, ticket) is the only operation off owner. Publish the
  result first. Share only a guarded accepting bit and FIFO of ticket
  numbers plus Wake. Swap the queue on admission. Signal outside the
  lock only on transition from empty. Ignore stale and duplicate wakes.
  Recheck this same queue under its lock before sleeping or retiring.
  Construct the broker's queue at startup with its single shared
  inbox. On ticket registration clone the queue right and the existing
  writer together from that broker. Keep the native driver and the
  JavaScript bell private to their forms of Wake in executor/drive.
  Only the owner arms the loop's port. Obtaining a post right neither
  arms a second pair nor looks up the owner again. Retiring the queue
  signals its writer once after releasing the guard.
* Use a FIFO for ready work and another for owned microtasks. Drain
  microtasks including additions. Admit worker posts and due timers.
  Use a binary heap ordered by absolute monotonic nanoseconds then
  entry number. Cancel the exact entry. Poll via broker.wait(0, depth)
  before one ready turn. Let the broker defer repeated immediate polls.
  With no runnable work ask live questions. Include pending main and
  independently awaited work, workers and referenced waits. A plain
  background or handler carries no claim. Recheck after each callback.
  With live work include even unreferenced deadlines. Round remaining
  time up to milliseconds, clamp to int32 and pass -1 for no deadline.
  Refuse a stalled main only when no work or producer remains.
* Keep the optional live question and detach with each successful
  registration. A task can have several independent waits. Register
  synchronously. Queue the first signal even during registration but
  dispatch it only after success. Invalidate a failed registration
  without calling detach. A question failure competes as the first
  outcome. Remove before detach and deliver once afterwards. A close
  invalidates a queued signal. Keep the later cleanup failure.
### Program listeners and final report

* Enter run(): int32 once per owner. Use the existing eventOwner()
  and notifyEnding in common. The driver looks the registry up with
  currentOwner() and never creates it: without a registry there is no
  listener to call, and the ending returns the chosen status. Registration, removal, warnings, signals
  and explicit exit share that registry and the same status slot.
  Install no second hook. Hold no guard over a call into the registry.
  On a native program launch, drain once inside Executor.enter after
  starting either kind of main. Preserve the final status returned by
  run outside the executor slots. Close the executor on every path.
  Only after successful close, pass a nonzero status to the existing
  platform finishProgram once. Return normally for status zero. A failure
  of main, drain or close reaches the ordinary failing entry and takes
  precedence over a requested status. A job on a worker never applies
  process status. Node already owns its host exit status.
* Offer the original failure once, including one before the first turn.
  Main, task and end failures try task then ordinary listeners. Listener
  and microtask failures use only ordinary listeners. Mark before calling.
  Acceptance continues the drain. A throwing failure listener replaces
  the report and receives no recursive offer. Keep the unaccepted owned
  Error with its place, detail and offered state. Never retain a loan.
* At normal idle flush warnings and call beforeExit with the current
  status. Recheck work, including microtasks, posts and changes to live
  questions, before retirement. Only another turn of work earns another
  idle notification. A refused failure skips beforeExit. End main before
  peers, then handlers. Reconsider work started by an end on normal
  drain. During failed close end it without running it. Repeat to quiet.
* Stop admission under the port lock. End broker waits, then notify exit
  once. No restart at exit. Respect the resulting status on success.
  Later escaping cleanup failures replace earlier ones under the failure model.
  Propagate the final owned failure from run after cleanup. Generated
  main alone writes `Error: <message>` followed by a newline on standard
  error and returns 1. When the final failure carries a place, write a
  second line `    at <place>` with four leading spaces. Use the original
  `<file>:<line>:<column>` with one-based coordinates for a source site.
  Preserve a supplied native place. Without a place, emit only the first
  line. Rethrowing preserves the place of the original failure.
  Retire slots last. Test acceptance, refusal, a failing listener,
  late failure, idle with and without new work and one exit.

### Waiting on the armed pair

Arm only for the shared owner loop. Leave .NET unarmed when there are
no descriptor or channel registrations. Take the interest table out for the duration of sleep.
Keep the writer available during sleep. Time only the blocking call to
descriptor.waitReady with clock.now(false), before draining or dispatch.
Keep accumulated idle nanoseconds in the executor broker. Never charge a zero
poll. A failed armed wait must reach the executor even without tickets.
No second pair, polling loop or timer service. Compare all suspension
and shutdown traces. Exercise a post in the sleep gap, stale and repeat
wakes, equal deadlines, stop inside a callback, microtask order, a
throwing question, cleanup failure, reentrant end and listener failure.

### Failure to deliver an executor wake

Once work is published, a missed wake can leave the owner asleep
indefinitely. Retry an interrupted one-byte write. A would-block
answer from common:io means the pair already has a pending wake.
On any other delivery failure, including a closed writer, ENOBUFS
or ENOMEM, call failure.damaged on the signalling thread with an
explanation. Bind this operation next to failure.detail in
common:host-failure. Never throw back across a worker post or offer
this error to a listener. A retired handle with no writer needs no
delivery. Check interruption, coalescing, broken pipe, resource
failure, invalid counts and a late post after retirement.

### Pending reference questions

Index just the tickets of pending waits with a reference question.
Insert at subscription. Remove on first signal or unsignalled retirement,
including entry failure. Keep the sole question with its subscription.
At idle, snapshot only those numbers in registration order. An empty
index returns no list. Take no new post list for an empty inbox either.
Do not traverse waits or allocate a snapshot for a timer-only turn.

Check membership before borrowing each question. Take a shared copy,
unlock for the call and check membership again. A changed revision or
newly ready work requires another turn before sleep. Check cancellation
and replacement inside a question, signal during entry and failed entry.
Count scans and snapshots with 10,000 timers over 10,000 idle decisions.

### Armed pair through failure

Keep the armed wake reader and writer until the owner has stopped
posts and reached shutdown. A failed new registration publishes no
interest. Preserve every existing registration on the armed set. A
failure of the whole wait or its removal batch invalidates those
poll results. Retire that batch of endpoint interests. Truncate the three
poll columns to row zero before any resume. Keep the original handle,
the queued byte and the same arm. Clear poll credit. A failed armed
wait still reports the driver error to the owner. On ticket exhaustion
refuse new tickets while preserving wake delivery. An empty endpoint
batch needs no token sets. Leave unarmed retirement unchanged.

Check that a registration failure cannot lose a post in the last gap
before sleep. Accept a wait failure once and run a timer. Require one
pair and one close of each end.

### Empty immediate probe

The concurrency contract. After a zero-time probe delivering no tickets grant at
least 32 ready turns including this one. A wake byte alone delivers
no ticket. With depth one, skip exactly 31 immediate probes. With
depth 40, skip 39. After a delivery use only the prior depth plus
delivered tickets. Saturate the total at uint32 maximum before
subtracting the current turn. Never defer a nonzero wait. Check
each boundary and a blocking wait with credit left.

### An impossible pending result

At idle with a live claim, no registration and no worker, find the
pending main, otherwise the first independent claimant. Recheck the
post queue before acting. A queued post restarts admission. With no
producer and no post, retire this frame and run its end outside the
guard. Report the missing producer once. A failing end replaces that
error. If the listener accepts, drain its work without offering the
same stall again. Leave background frames for normal retirement.

Check both kinds of claim, a failing end, a listener that schedules a
microtask and a post already in the queue.

### Endpoint operations for the native broker

For Rust, Mojo and C# require three free functions of platform:io.
Acquire an owned Lease with acquire(port: Endpoint). It can fail on
a retired endpoint. Read the stable poll number with descriptor(lease:
Lease) returning int32. Keep the lease alive through the wait and
interest removal. Drop it automatically, also on failed entry. A
lease for the wake reader lasts through the poll. Never turn the
borrowed number back into an endpoint.

Use same(left: Endpoint, right: Endpoint) for logical identity. It
returns true for any two copies of one adoption, also after close.
Distinct adoptions stay distinct with the same descriptor. No common
code depends on endpoint methods, token representation or native
equality. Check two identities sharing a number, cancellation through
a copy, acquisition after close and one release after detach.

### Failure before armed registration

Reserve ticket storage first. Validate the descriptor, tokens and
capacity of all three columns before replacing any row. Only
infallible scalar writes and the reserved insertion may follow.
On a failed add to the armed set, return the error to this entrant,
release its lease and leave every earlier ticket and its generation
unchanged. Check a failed addition beside a valid registration,
an unrelated post and subsequent cancellation of the earlier ticket.

### File requests and native stream handoff

Use one FileRequest in common:fs/open. It contains path, numeric
uint32 flags and mode. Decode the text flags once at construction,
before the request goes to a worker. Keep one decoder for synchronous
handles, asynchronous handles and both stream directions. Retain
aliases, default mode 0666, the explicit mode and existing path and
range checks. No platform import in the request. The stream keeps
its lazy single open. Its worker passes the already decoded value to
platform:fs.open. Move the configured NativeStream to the caller
after fileRange. Neither opening function needs a second owner.
Check every flag spelling, an invalid flag, explicit mode and a
second attempt to take the same request.

### Borrowing the resource counters

The process observation owns the optional array of fourteen counters.
Borrow the field through the null test, validation and construction
of the sixteen returned numbers. Return the user and system times
first. Preserve refusal of a missing array or any negative counter.
Check missing, negative and distinct ordered values.

### Claiming an uncaught report

Use one private claim(error: mut<Error>): boolean in common:host-failure.
The catcher owns the report for this delivery. Claim borrows it
exclusively. Return false if already offered. Otherwise mark it before
user code and return true. Preserve text, place, detail and the
distinction between absent and zero native codes in that same report.
No copy, callback, failure or escaping loan. The registry alone offers
the owned report. On refusal or an earlier offer, propagate it. Mark
a replacement from a failing listener too, without calling it back.
The owner loop catches that final failure and keeps it through exit.
Bind only the checked entry points. No borrowed listener adapter.

### Synchronous process exit

Keep the status slot, warning flush and last signal release independent
of every suspended read and stream port. Keep the process id query in
a leaf, and the synchronous standard write in process/output. Preserve
the retry, progress, failure and close rules of that write. Signal
subscription and release own the shared live bit, descriptor and
native restore. Only the watcher imports the asynchronous signal read.
It transfers a copy of the shared signal into each wait and checks
the live bit again after waking, including a failed wake. Close once
before restore. No borrowed receiver or guard crosses a suspension.
Check a throwing main with no stream or signal consumer and an active
signal removed while waiting. Neither exit nor a warning starts a
stream or a signal watcher.

### Stream port ownership during pending writes

Use the same NativePort for the opening wait, the write and the final
notification. Each task that uses it after suspension owns a copy of
the handle. The copy shares the existing stream, state and pending job.
Never reopen a file, duplicate a descriptor or start a second open.
Transfer the byte array once. Check open failure before touching the
endpoint. On a worker failure retain the original notification and
release order. Send drain only after waiting for write readiness.
After an opening wait, end the same write side once. Check a delayed
open, a failed open, close while waiting, a blocked write and a file
worker failure. The read wait still uses its input only before waiting.

### Program failure entry

Use common:events/program.offer(error: owned<Error>, task: boolean): void
for the CLR executor and the common loop. Pass the whole input to the
owning registry. Return on acceptance. Let the unaccepted original or
the replacement escape with the mark already set. No separate listener,
offer bit or thread state in this entry. Check task fallback, refusal
and a handler throwing through the entry.

### Registry lookup and provider selection

Keep the executor slot lookup in one private owner() in events/program.
Both eventOwner and offer call it directly. Only eventOwner requests
the program failure provider. Calling offer must reach the same
registry without requesting that provider again. Keep cycle detection
intact. Check a registration followed by a failure through offer, an
unhandled failure and a program without a registration.

#### Listener entry before the transport lock

For a shared mutex over List<F>, List.appendLocked takes the handler
by move. Make the shared entry with id zero before taking the lock.
Keep one reference outside the guard. Admit a copy under the guard so
a failing lock or exhausted id releases the callback after unlocking.
Ordinary append and locked append use the same private admission.
Only it allocates a local id, sets it on the pending entry and publishes
it. A caller cannot resubmit a live entry. Transport and stream waits
use this path. Keep detach weak and preserve registration order. Check
an owned callback, a lock failure and removal during delivery.

#### Timer registration on the common executor

Use one start(delay, referenced) in common:timers/wait for timers,
connection races and idle expiry. C#, Rust and Mojo all call
executor/timer.start. One queue owns every deadline on that executor.
Use its task form for a single waiter. When completion competes with
another operation, give start the delivery callback directly and keep
the returned detach action. Both forms reserve one ticket and use the
same registration, queue and cancellation. Never leave a second task
waiting just to observe the clock.

Reserve the next ordinary loop ticket before suspend. This consumes
only the number. Both callbacks capture it by value. During registration
insert the deadline and resume callback under that ticket on this loop.
Check monotonic nanosecond addition before insertion. The deadline alone
carries the requested live claim. The outer wait always answers false.
A zero delay joins the due queue in entry order after microtasks.

Detach owns a copy of the ticket number. Its returned action has no origin in the caller.
Detach cancels the exact ticket. Taking it already removed the alarm and
claim. Closing after signal cannot dispatch twice. Exhaustion or failed
registration leaves no alarm or claim. Keep the error of the failing
operation. Test FIFO, microtasks, unreferenced shutdown, cancellation
on both sides of delivery and failed registration.

#### Task entry on the common executor

Use the checked `task.background` role for the existing background
declaration. It hands an owned Task<void> to the caller executor's frame,
returns its stop action and makes no independent liveness claim.
Throw on failed admission. Dropping the stop action leaves the work
with the frame. The statement form uses the same handoff.

Keep both suspend overloads and background with their checked attributes
in tasks/subscription. Every common:tasks entry re-exports them.
All targets re-export uncaught from executor/loop. The function offers
a non-task error on this executor. The two callbacks installed by
tasks/frame use the same no-throw boundary with the task flag set.
A failure from polling is offered once, then poll returns complete.
An ordinary pending answer keeps its owner or foreign wake as before.
The loop retires the frame before calling end, even after a failed poll.
Offer an end failure once whether completion, explicit stop or shutdown
caused the end. Preserve task listeners before general failure listeners,
the original error and the exclusive offer claim. Do not catch an
admission error as an unobserved task failure. Return it to the caller.

On every target common:tasks re-exports microtask from executor/loop.
The owning loop queues each callback once and drains them in insertion
order before the next timer callback. A callback added during a drain
follows the callbacks already queued. Even a synchronous main calling
only microtask needs the loop to drain it. Keep loop internals private.
Check a lone microtask, a thrown callback and the subscription cases.

#### Target file and call evidence

List the two common task entries for Rust and Mojo in the target file
check. They only pass on subscriptions and loop functions. Neither
creates a new queue. Count declarations and calls directly. Keep the
target file check exact. Check suspension and alarms on the same
executor, including zero delay, changes of reference and cancellation.

For io.waitReady use the call after a zero-progress standard write in
process/output. For process.processNumber use the parent check in
process/greeting. The demand check must find each local binding and
call without relying on a removed import. Keep the same contracts,
failure facts and ownership.

#### Ownership of listener removal and suspended reads

Move the weak registration ticket into the returned removal callback.
The callback owns that ticket alone. No borrow of a local ticket or of
its owner crosses the return. Retire the id before releasing a signal.
Keep the listener origin on each public subscription. Check process,
worker and port registration, repeated removal and signal release.

Before waiting for output, keep one copy of the shared child. Check
ownership of the pipe on this same child after a failed wait. Suppress
only an error on an already retired channel. For a text read, keep the
readable source beside the decoder by value for the whole read loop.
Keep the same input stream and decoder across partial characters and
EOF. Both paths release their copies on failure and cancellation.

#### Reporting a failed release

A child owner releases its pipes and still closes the running child's
exit descriptor in finally. Leave the state guard before offering the
last failure to uncaught. A watcher already uses that route. Each drop
has one end and lets no error escape.

The common loop owns the no-throw boundary for uncaught. Offer the
original report once. An ordinary refusal or a failing listener leaves
the report from that path on the loop for the driver. Only if the
executor itself cannot receive or store the report, terminate through
failure.damaged with the reason. A second offer could repeat a listener.
Check acceptance, refusal, a failing handler and executor unavailability.

endMain gives a failure of main the same route as any other uncaught
failure. This holds for both forms of main that run on the loop. It releases the claim of main and signals the
change under the state guard, ends the guard, and then calls
report(move(failure), false). The listener runs without the guard, so it
can use the loop. An accepted failure leaves the loop running until its
remaining work ends, and the program ends with zero. A refused failure
stays on the loop, and the driver ends with it.

## Exact numbers from host operations

Use common:numbers/exact for checked signed and unsigned 32-bit
conversions from host numbers and exact decimal 64-bit inputs.
Use the integer range and a round trip, so a fractional value or
NaN never becomes an integer. A missing optional value stays null.
Reject malformed or out-of-range decimal strings. These functions
only convert values. They do not select an implementation or a target.

## Explicit JavaScript operations

Use ordinary Tsonic where it expresses the operation. Use a standard
Node import for a direct call. A missing host shape goes in a JavaScript
module beside its matching declaration. Each module page lists both
files. A root module uses its subject's host.js. A private file uses
its own name followed by -host.js. Import the relative path with the
extension. Only the explicit import selects these calls. Retire the old paths in the same change.

Keep policy, public signatures, iteration and cleanup in Tsonic.
The host owns opaque identities, dynamic option shapes and the original
operation. Keep shared identities under their original private module.
Describe the same handle once and import its type in dependent files.
Read returned records by their fields. Build input records from the
actual fields. Omit missing options. Preserve null and empty inputs
as distinct states. Propagate system errors and retain the module's
documented codes. Assume calls can fail and can reenter.

Check number results at the boundary with common:numbers/exact.
A 32-bit input widens exactly. Reject fractions, nonfinite values and
out-of-range results before a narrowing conversion. Transfer full
64-bit values as decimal text when an ordinary number would lose bits.
Copy only the supplied range of bytes or list elements. For writable
destinations check the returned count and copy back only the written
prefix. Never retain a loan. Explicitly close iterators on early exit
and failure. Preserve pending operation ownership until settlement.

Read the owned callback obligations from the ordinary function types
in each declaration. Trace the corresponding JavaScript implementation,
including aliases, to keep or subscribe. Check release after invocation,
reentry, cancellation and settlement. The existing exceptions, file
limits and dependency rules apply to the new files. Cover the installed
clients as a group, including early close, bad input and partial slices.

For example `node:stream` uses the two Node high-water-mark functions
directly. The event listener registry and completion records stay in
transport.mjs. Its public task observer and listener handle use the
explicit operations in transport-host.js. The HTTP agent options
live in Tsonic. Only Node creates the agent. Console label maps
keep full counts and timestamps. The package file lists include
local Node declarations and each delivered declaration must be used.

### Lists and callbacks at JavaScript imports

A callback receives a loan of the converted list. When the public
listener consumes bytes, make an independent list with
`[...source]` at the receiving boundary. Forward the loan directly when the listener
only reads. Preserve the text arm of a message. Move the callback into
the closure that keeps it. A drop hook must handle a failing close, even
for a host function intended to be quiet.

Use distinct input and result records when both cross a list boundary.
A result carries a host identity. An input names just its fields.
Opaque handles have private identity so that a byte list cannot satisfy
an empty structural type. The private identity has no emitted field.

### JavaScript sequence boundaries

A host operation that owns an iterator returns a handle. Its `next()`
resolves to one item or null at the end. If null is data, return a
record with a separate done flag. None of the current nine crossings
has a null item. An empty text or byte array is an item. The Tsonic
generator requests one item per advance and calls `close()` in
`finally`. Release the underlying iterator once. A failure ends the
sequence and reaches the requesting loop once. A closed watch wakes a
pending read. Only the cancellation caused by that close is absorbed.

In the other direction the Web stream accepts one owned next callback.
A Tsonic loop advances only on demand. A single slot holds a result
until the caller takes it. The caller cannot advance the producer
while an item is outstanding. At cancellation settle the current call,
release the callback and stop the producer, including its loop cleanup.
Do not add an iterator type to the declaration reader. Use the same
byte stream operations in fetch and in streams. Only explicit bindings select an iterator.

Close starts synchronously. The generator cannot suspend on the
closing edge (language LLD 09, Closing twice). Detach the iterator
and call its return operation immediately. Report any later rejection
through the host error reporter. A watch aborts its pending read first.
Use the same close operation when an unread Web cursor is dropped.
The owned callback captures the producer as a whole so that its stop
function lives exactly as long as the callback.

### JavaScript host inventory

Prefer a direct import of the built-in with a local declaration in
node-types. For example, both text and byte writes select overloads of
writeFile. A supplied class needs no free function to read a declared
field or call a declared method. For example, read the URL protocol
on the URL handle. When a host returns a record, read its fields in
Tsonic. Do not rebuild the same record in JavaScript. Keep the installed
public API, error codes and release behavior. A declaration describes
the actual object. It must not promise that an optional value is present.

These tables identify the operations that need host code. Paths are
relative to src. Each .js file has the corresponding .d.ts. A file
which only re-exports bindings defines no second implementation.

| Node file | Reason for JavaScript |
| --- | --- |
| buffer/host.js | Preserve the transcode error code and the exact decimal allocation limit. |
| child_process/bindings-host.js | Spawn options, computed environment names, child events and settlement. |
| console/state-host.js | Console identity and shared label state. |
| dgram/platform-host.js | Socket state, optional addresses and event lifetimes. |
| dns/platform-host.js | Live default resolver, optional lookup keys, heterogeneous ANY answers, dynamic CAA keys and TLSA buffers. |
| events/transport-host.js | Expose transport.mjs listener groups and task observation. |
| fs/handles-host.js | Descriptor callbacks, pending operations, optional positions and close. |
| fs/host.js | Undefined results, optional glob fields, exact bigint fields and host error codes. |
| fs/promises-host.js | Undefined results, error codes, exact bigint fields and asynchronous iterator return. |
| fs/stream-open-host.js | Stream creation with missing options and asynchronous open events. |
| fs/watch-host.js | Listener ownership and aborting a pending iterator request. |
| http/handles-host.js | HTTP stream identity, transport observation and shared message and event bindings. |
| http/host.js | Agent construction with absent options. |
| http2/channel-host.js | Computed header keys, absent stream id, stream identity and events. |
| http2/handles-host.js | Re-export the shared server handle. |
| http2/server-host.js | Server settings, listeners, session creation and event completion. |
| http2/session-host.js | Dynamic settings and headers, ping callback and events. |
| net/handles-host.js | Listener group, server state, decoder and block list error codes. |
| net/host.js | Optional addresses, polymorphic connections, observed writes, listeners and host errors. |
| os/host.js | Enumerate machine-dependent constant and interface names. |
| perf_hooks/entries-host.js | Detail can have any type. |
| perf_hooks/host.js | Omit missing marks and mixed options, translate host errors. |
| process/host.js | Dynamic environment names, optional terminal properties, warning and signal handlers. |
| process/native-host.js | Mutable process properties, arbitrary version keys, bigint clock, terminal, user and signal operations and host codes. |
| readline/platform-host.js | Interactive editor, event delivery and uncaught reports. |
| stream/native-host.js | Mutable Node port, callback ownership, completion and teardown. |
| timers/host.js | Handle state, null on completion, release and refresh. |
| timers/wait-host.js | Waiting, interval and cancellation handles. |
| url/host.js | Legacy URL shape, query keys, iterator tuples, URI global and coded path errors. |
| util/codec.js | Environment keys, decoder state and host errors. |
| util/inspect-host.js | Heterogeneous inspection, optional formatting keys and JavaScript number parsing. |
| worker_threads/platform-host.js | Worker, port and channel state, transfers, dynamic payloads, events and release. |
| zlib/native-host.js | Dynamic algorithm lookup and numeric option keys. |

| Web file | Reason for JavaScript |
| --- | --- |
| abort/host.js | Expose global constructors, inspect arbitrary reasons and retain abort listeners. |
| console/output.js | Bind the global console. |
| date/clock.js | Bind the host clock and local calendar. |
| fetch/body-host.js | Re-export cancellation and lifetime operations. |
| fetch/entities-host.js | Bind the host header and blob operations. |
| fetch/formdata-host.js | Bind host form data operations. |
| fetch/host.js | Global constructors, polymorphic entries, omitted request options, body ownership, error mapping and transport. |
| fetch/request-host.js | Header collection and request bindings. |
| fetch/response-host.js | Re-export response operations. |
| math/operations.js | Global Math bindings and variadic operations. |
| performance/host.js | Global timeline, optional settings, host errors and observer lifetime. |
| streams/host.js | Stream constructors, callbacks, reader cursors, controller release, optional sizes and cancellation. |
| text/codec.js | Stateful decoder, omitted inputs and dynamic exceptions. |
| timers/handles-host.js | Retained callback and optional host timer state. |
| timers/host.js | Global scheduler functions, microtask release and optional handle methods. |
| url/host.js | Bind global URL classes and materialize iterators of tuples, keys and values. |
| websocket/host.js | Protocol options, event lifetime, message variants and byte counts. |

The private JavaScript helpers with the .mjs extension remain where
they own callback lifetime, events, HTTP transport or fetch transport.
Retire the file system record helper. The Node Stats and Dirent
declarations supply both synchronous and asynchronous conversions.
Keep the exact bigint file system counters in the host. Move byte reads,
writes, appends, mode and time operations to fs and fs/promises.
Use the same declarations for all callers. Read process usage and
performance entries as declared records. Bind worker constants and
CRC32 directly. Read Web stream, URL, timer and socket members on their
handles. Test these calls through installed clients, including partial
buffers, pending operations and errors. Keep native tests for the
remaining ownership and event boundaries.

### One declaration per JavaScript operation

Keep all public choices in Tsonic. In host declarations use one
signature per name. Only absence may add null or undefined to a
type. Use the same rule for fields and callbacks.

* The file system passes bytes for append and write. Encode the
  text overload as UTF-8. The direct readdir returns names. A
  separate host call sets withFileTypes and returns actual Dirent
  handles. Validate a link type in Tsonic before passing a string.
* Server.listen takes a numeric port and optional host. Use a
  separate host operation for a socket path. Use one setPriority
  declaration with an optional second number. Distinguish outgoing
  HTTP requests and responses by separate conversion names.
* Keep shell enablement separate from a shell path. Preserve false,
  true, absent and an explicit path. For initgroups pass a name or an
  id separately for each of the user and extra group. Zero is an id.
* Use an explicit worker payload with a text field and a byte field
  for registration, sends, receipts and initial data. A present string
  denotes text, including empty text. Otherwise the payload contains
  bytes, including empty bytes. Null payload means no data. Keep the
  Node message and transfer list unchanged. Give each consumer an
  independent byte range. Keep the listener alive through delivery.
* Where a host class accepts distinct input types for one operation,
  use separate named entries. For example send text and bytes through
  separate WebSocket operations. Do not add an overload to the reader.

### Ending a Web stream producer

A background task can be between two requests when the consumer
cancels the stream. The stop function of a direct subscription cannot
stop a task that awaits other tasks. Keep one closed flag with the
request signal. Releasing the sole callback sets the flag and wakes
the producer. Check it after every request wait, including the first.
Leave the loop normally on cancellation so that its own source closes.
No request may read a further item after that signal. Do not keep an
idle producer alive merely because a stream can be read later.

#### Reading known members

Bind a global object as a value. Read a worker, port or channel
through its handle before using its declared members. The handle
still owns transfer and listener state. A stream port constructor
registers its error listener, and the Tsonic reader asks the stream
directly whether it ended. The watcher exposes its closed flag. A
TCP path is a declared input to connect. A numeric server limit is
a writable field and its absent value reads as zero.

Fetch binds Headers as the platform constructor. Its wrapper owns
the public error prefix. The host only converts iterator pairs,
arbitrary entries, missing options or values with no declaration.
Read the blob media type directly. Preserve empty header values.
Exercise failed header operations in the installed fetch cases.

#### CPU usage failures

Both process and thread CPU usage call Node directly. Keep Node's
validation of the optional previous snapshot. At this public boundary,
read the string code from the host failure detail. Prefix the message
once, as for other node:process failures. A negative previous user
time must yield a message starting with `ERR_INVALID_ARG_VALUE:`.
Rethrow an uncoded failure unchanged. The snapshot conversion has
its own range checks.

### Platform types used by existing contracts

Classify a demand by the operation at its call site. In the table **a**
uses the named existing contract. **b** would move a portable operation
into common. **c** would require a new system operation and suppliers.
The 33 names below are types of existing operations. None names another
free operation. The last five also carry compiler or device identity.
Do not add a second constructor, operation contract or provider to make
a type name look like a call.

Use a type import for an annotation, a type argument or a type test.
Keep a value binding for a constructor expression. A public re-export
can expose a constructor even if the forwarding file never calls it.
Remove unused local bindings independently of re-exports. In this table
“value import” means only the local value binding, never the type or its
owner. “None” means there is no obsolete implementation to remove.

| Name at the platform boundary | Class | Operation and owner | What is deleted |
| --- | --- | --- | --- |
| network/types.Address | a | network/address.resolveHost and network/socket.bind use the same address as the literal parser | Socket value import. Keep construction in address |
| network/types.Packet | a | network/socket.receive supplies the source and count | Socket value import |
| network/types.Option | a | network/socket.setOption takes one closed union | Socket value import |
| network/types.TimeToLive | a | setOption after common checks the hop limit | Local value import |
| network/types.Membership | a | setOption after common checks matching families | Local value import |
| network/types.Reuse | a | setOption, address or port reuse | Unused local import |
| network/types.IPv6Only | a | setOption, IPv6 selection | Unused local import |
| network/types.ResetOnClose | a | setOption, reset on close | Unused local import |
| network/types.NoDelay | a | setOption, TCP coalescing | Unused local import |
| network/types.KeepAlive | a | setOption, idle delay | Unused local import |
| network/types.BufferSize | a | setOption, receive or send bytes | Unused local import |
| network/types.Broadcast | a | setOption, datagram broadcast | Unused local import |
| network/types.MulticastLoopback | a | setOption, local multicast delivery | Unused local import |
| child_process/system.Plan | a | startChild takes the launch request | Value import |
| child_process/system.Launch | a | startChild returns the handle and ports together | Value imports |
| child_process/system.Handle | a | signalChild and reapChild take that same child | Value import |
| os.ReadCapacity | a | systemQuery request for physical memory | None. Construct the selected tag |
| os.ReadBootTime | a | systemQuery request for the boot instant | None. Construct the selected tag |
| os.ReadLoad | a | systemQuery request for the load averages | None. Construct the selected tag |
| os.Capacity | a | systemQuery result in bytes | Value import |
| os.BootTime | a | systemQuery result in microseconds | Value import |
| os.Load | a | systemQuery result with scale | Value import |
| os.Account | a | accountDetails returns the account | Value import |
| os.CpuSample | a | nativeCpus returns the samples | Snapshot value import |
| os.Interfaces | a | networkSnapshot returns related names and rows | Value import |
| io.Endpoint | a | io.acquire, read, write, close and waitReady use one endpoint identity | Value imports across io, network, process, stream and executor |
| io.Lease | a | io.acquire returns the owner borrowed by descriptor | Value import |
| fs/watch.Watch | a | watchOpen returns the registration used by watchNext | Value import |
| gpu.NativeQueue | a | gpu.openQueue supplies the device queue used by a kernel launch | None. The writer needs the selected queue identity |
| gpu.NativeBuffer | a | gpu.allocate and subview share device storage | None. Device storage has a target address space |
| gpu.NativeRoom | a | gpu.room designates a shared memory region | None. The device chooses the backing storage |
| gpu.Properties | a | gpu.properties describes the selected adapter | None. This is already a type import |
| pointers.Pointer | a | pointers.heapAllocate and Pointer.offset preserve the selected address representation | Local value import. Keep the public pointer type |

The Rust source of network values and query tags also supplies those
modules to the generated service used by C# and Mojo. Keep that direction.
A duplicate declaration in common would give a nominal type a second
identity. Handles stay with the supplier that creates and retires them.
JavaScript does not need these native handles to use its own providers.

The service generator emits explicit language imports at the point of
use. An entry call or a ticket operation needs `unsafe` from `lang:unsafe`.
An automatically retired handle needs `drop` from `lang:classes`. A copyable
token needs `Copy` from `lang:capabilities`. Use the generator's
local naming rule to prevent conflicts with authored names. Generated
readers keep the same call, acknowledgement, ownership and release sites.
Authored modules keep their own imports. The installed package uses the
ordinary language defaults. No edits to installed readers or manifest
are required. Task is the single language name for an asynchronous result.
Nested tasks retain both waits.

## Volatile words and thread fences

Use ordinary libraries and the imported native declaration rules of parts
9, 14 and 30. The platform supplies typed operations. Keep the existing
raw pointer identity. The provider never maps device memory, changes
the address or obtains an address through an integer.

* Export the overloads of `readVolatile(p)` and `writeVolatile(p, value)`
  from `@tsonic/pointers` through common. For each signed and unsigned
  word W of 8, 16, 32 or 64 bits the inputs are `Pointer<W>` and, for a
  store, W. A load returns W. A store returns void. Overload on the actual
  pointer argument. Receiver types cannot distinguish overloads and a
  member of the registered pointer class cannot bind a free function.
  Wider integers, floats, records, booleans and open Plain types have no
  matching overload. No new role, cast, wrapper or user-supplied width.
* Bind the raw pointer alternative by native import. Require an unsafe
  call, a live stationary address, natural alignment, permission for a
  complete word of that width, valid readable contents on load and
  exclusive write permission on store. The caller prevents conflicting
  software access and observes the device protocol. Never retain the
  address. Evaluate operands once in order, then issue exactly one
  volatile scalar access of W. No ordinary access, byte loop, widening,
  duplicate, elision, combining or read before a write. Require a provider
  which can do this on the supported machine. Volatile neither makes a
  software race safe nor supplies a device barrier.
* Export the five fixed order tags from `common:atomic`. Provide a
  `fence(order)` overload for each of Acquire, Release, AcqRel and SeqCst.
  Reject Relaxed, missing orders and ordinary numbers at compile time.
  The implementation supplies the corresponding constant order to the
  primitive. A release fence precedes
  publication and an acquire fence follows the read that observes it.
  Without an atomic communication between threads, two fences transfer
  nothing. A stronger fence is allowed. No user callback, blocking,
  retention, unwind or allocation is needed inside a native operation.

| Provider | Exact-width access | Fence |
| --- | --- | --- |
| Rust | [std::ptr::read_volatile](https://doc.rust-lang.org/std/ptr/fn.read_volatile.html) and [write_volatile](https://doc.rust-lang.org/std/ptr/fn.write_volatile.html) on the matching raw pointer | [std::sync::atomic::fence](https://doc.rust-lang.org/std/sync/atomic/fn.fence.html) with Acquire, Release, AcqRel or SeqCst |
| .NET 11 on 64-bit targets | [System.Threading.Volatile.Read](https://learn.microsoft.com/en-us/dotnet/api/system.threading.volatile.read?view=net-11.0) and [Write](https://learn.microsoft.com/en-us/dotnet/api/system.threading.volatile.write?view=net-11.0) on `ref *p` with the exact signed or unsigned overload | [System.Threading.Thread.MemoryBarrier](https://learn.microsoft.com/en-us/dotnet/api/system.threading.thread.memorybarrier?view=net-11.0) for all four orders |
| Mojo 1.3 | `std.memory.Pointer.unsafe_load` and `unsafe_store` for one scalar with `volatile=True`. Set `invariant=False` on load. | `std.atomic.fence` with `Ordering.acquire`, `release`, `acquire_release` or `sequential` |
| JavaScript | The pointer package has no JavaScript target. | No provider. Reaching a fence requires JS_PROVIDER. Importing the constants does not. |

The Mojo signatures come from the installed 1.3.0 `std.mojoc` documentation.
Review each new platform source under the two-vote rule before admitting
its digest. Exercise all widths, signed limits, adjacent sentinel values,
two successive reads and stores, all orders and invalid orders. Verify
access counts in optimized native output. A round trip alone cannot prove
volatility.

### Checking library examples

For handbook programs resolve every imported public library against its
target package and install the selected dependency closure by package
name. Only direct imports are application dependencies. Select one matching
platform for common and the staged service where required. Include only
real native project files in SDK or Cargo references. Keep project-owned
imports local. A shared program may specify its exact JavaScript refusal
alongside the native output. Run the build for that entry on JavaScript
and require the declared diagnostic instead of skipping the example.
Keep native-only pointer and binding examples together across the three
native targets. Do not simulate missing providers or hardware.

## Shared contracts for values, native files and synchronization

Use one list in `test/contracts/features.json`. Each record names one entry
relative to that directory, the expected result and a wall time in
milliseconds. Run each program in a fresh process on each target. Copy the
entry unchanged to `src/main.ts`. Install its imported library packages.
When a record names companion files, copy only the selected target's files
under their indicated names in `src`. Select the corresponding SDK or
crate references as in the target's other applications. A passed program
must exit successfully with empty output unless the record specifies
exact stdout. In slot-release, two joined threads must have
released their thread owners before the joining caller checks both counts.
Give each thread its own counter so an early exit of one thread cannot
change the other thread’s live-owner check.
Use a permanent process slot as a negative control. Its destructor would
change the count seen by the executor owner. Only the executor retirement
may write the expected line, after the caller has returned. This uses the
standard output stream without opening another slot at shutdown.
A diagnostic must be reported
at compilation. Check any required hint as well. A missing JavaScript provider
gives JS_PROVIDER when the program passes shared checks. The process owner in
slot-release touches only the atomic. The test needs a thread provider
and the process control detects a premature release before the executor
writes its line. Run the non-cancelling queue
checks in channel-queue on every target. The cancellation races in
channel-async and channel-drops require ordinary release of an owned task,
which JavaScript rejects with JS_ASYNC01.
Layout, words and mapped import @tsonic/pointers. Its package excludes
JavaScript. Require LINK09 at the package import with its available targets
even if a separate platform import also fails. Never simulate a
thread, raw memory or a native layout to make the test pass.

The target runner enforces each record's timeout on the whole process
including its workers. A blocked join, condition wait or suspended task
cannot time itself out on that thread. Kill the process group on expiry
and count that as a failure. No test assumes a scheduler delay.

* In `values/`, `packed.ts` exercises logical copies and field access on
  every target. `layout.ts` observes byte size, alignment and element
  stride on native storage for pack 1, pack 2, nested and aligned values.
  Both use `headers.ts`. `wide.ts` checks both 128-bit domains and checked
  failures. `words.ts` uses owned stable storage and neighboring words to
  check all eight volatile overloads. `mapped.ts` round-trips an address,
  checks the first and last byte and rejects invalid ranges before any
  dereference. Use `address/{rust,csharp,mojo}.ts` as the binding of the
  user's `address.rs`, `Address.cs` or `address.mojo` and `__init__.mojo`
  in the same directory. `binding.ts` calls the same operation on all
  four targets through `pairs/{rust,csharp,mojo,js}.ts` and the user's
  `count.rs`, `Counts.cs`, `count.mojo` with `__init__.mojo`, or
  `count.js` with `count.d.ts`. Only these imports and signatures vary.
* In `threads/`, keep the existing spawn, pool, channel, condition and
  slot cases. Add `atomic-workers.ts`, `publication.ts`, `mutex-workers.ts`,
  `broadcast.ts`, `channel-drops.ts`, `scope-failures.ts`, `slot-release.ts`,
  `slot-once.ts` and `forwarded.ts`. Start workers before joining them.
  Check totals and independent drop counts, order publication through
  release and acquire, and hold the predicate mutex across registration.
  Check worker failure in registration order and its precedence over
  body failure. Count slot creation under contention and destruction at
  owner exit. Exercise a forwarded one-shot job through both a call and
  a capture. Reuse `common/thread-jobs.ts` for pool and detached results.
* In `refusals/`, isolate each invalid operation. `pool.ts`, `scope.ts`,
  `share.ts`, `shape.ts`, `field.ts`, `external.ts`, `guard.ts`,
  `loan.ts`, `record.ts` and `atomic.ts` cover transfer, capability,
  suspension, packing and width diagnostics. Reuse the failing spawn,
  channel, slot and condition programs under `threads/`. Check positive
  capability proofs in `claims.ts` and `mobile.ts`. In `fence.ts` require
  the compiler to reject Relaxed on every target because no overload
  accepts that order tag.

The mapped program uses an unimplemented address declaration in
`values/address/js.ts` where there is no raw address provider. The package diagnostic takes precedence over that declaration. In `refusals/group.ts`, passing the group to a helper is
ORIGIN02. In `refusals/job.ts` start the worker in the scope body after
a helper builds and another returns the job. Both signatures preserve
the job's `Send` guarantee. The group stays local.

## Public value, ownership and service libraries

Apply the public and library contracts and
details/library-results. Public names are ordinary exports. The files
below live in common/src except where another root is given. Public
operations have the same rights as the independent examples. Registration,
spelling and a privileged version of a public operation play no role.

* ownership.ts re-exports the place exchange by identity. In
  allocation.ts re-export Allocation<H,T> from platform:allocation.
  One allocation stores a header and its payload. Creation, header and
  value loans, take and release are raw. A Copy alias names the same
  allocation. ptrEq compares identity. Only the last strong claim may
  take the value. On all four platforms take returns the payload as
  `origins<T, never>` and release returns the header as `origins<H, never>`.
  Both transfer an owner without a loan from the copyable handle. Declare
  `receiver: { escapes: "no" }` for both. The header and value accessors
  still lend from the receiver.
  End the value in ets before releasing the implicit
  weak claim, including on failure. The last weak claim releases the
  storage and ends the returned header in ets.
  ownership/allocation.ts holds the two counts. ownership/counts.ts
  owns overflow and the zero transition. Rc uses local counts. Arc
  clones from live owners with a relaxed fetch-add, paying back an
  excessive claim before reporting overflow. Reject an old count at
  or above 2147483648. Each thread has at most one increase that is
  not yet taken back, so a wrap needs more than 2147483647 threads
  at one moment. All four targets exclude that. Only weak upgrade uses
  compare-exchange. Do not read the payload before a successful upgrade.
  A private ticket identifies a counted claim within each family.
  Admit transfer and shared reads for Arc only under both payload proofs.
  cell.ts limits raw access to a read of Copy data or one exchange.
  End displaced contents beyond that access.
* collections.ts exposes Map, Set and Entry. collections/order.ts owns
  live insertion order and holes. Ask KeyIndex.hashOf once per operation
  and pass that word to find, set or remove, including across growth.
  collections/buckets.ts selects a bucket and resolves collisions by
  key equality. The JavaScript index returns zero and uses engine keys.
  Reserve before publication. Start both rows and heads at eight on
  first growth, or more for a larger request. Keep the ordered slots
  in typed storage. collections/rows.ts holds the typed rows, one hash
  and one chain link per slot. Use one flat power-of-two head array.
  Compare keys in the rows. A self predecessor identifies a hole. Transfer
  a dense prefix in one operation, otherwise transfer only live entries.
  The JavaScript replacement accepts the same rows and ignores them.
  The optional lookup, replace and remove restrict the receiver payload
  to NonNull. All required operations also accept nullable values.
  collections/hash.ts mixes integer limbs and selects text hashing with
  collections/seed.ts. Use the fixed seed and scalar pass in evaluation.
  In C# select platform:hash.textHash on a borrowed UTF-16 span. The
  CLR owns the process key. In Rust and Mojo collections/blocks.ts
  reads the platform's stable process key and unitLength once per text
  hash. Mix four UTF-8 bytes per step through
  platform:hash.unitWord(text, offset). First unit low, pad the last
  word with zero and mix the length to distinguish trailing zeroes.
  collections/mixer.ts holds the common state. Never allocate a copy
  of the key. Each target needs equality consistency within its tables.
  Unlink before cleanup. On replacement install the incoming value even
  when the displaced value fails to end. On clear or final end visit all
  live values then their respective keys, newest entry first. Keep the
  last failure. collections/cursor.ts advances a read loan of the source,
  lending its fields independently of cursor state. Name the stored
  loan field alone in the result origin, as in
  `borrow<K | null, source>`. A same-named method input makes that
  origin ambiguous. The JavaScript
  file collections/buckets.js.ts uses platform:buckets for key lookup.
  The text hash provider owns process state. An index holds no second
  copy of the key and does not request randomness for numeric keys.
  No platform owns the lifetime or order of a library payload.
* wrapping.ts is the ordinary public module common:wrapping. Re-export
  wrappingAdd, wrappingSubtract, wrappingMultiply, wrappingNegate and
  wrappingPower from lang:arithmetic as add, subtract, multiply, negate
  and power. Import the same identities for use in this module. Use
  the union of the ten signed and unsigned integer types as Integer.
  Wrapping<T extends Integer> is a Copy value with one readonly value
  of type T initialized by its constructor. Each public static method
  [operators.add], [operators.subtract] or [operators.multiply] binds
  its own U extends Integer. It accepts two Wrapping<U> values, applies
  the matching operation to their value fields and constructs one
  Wrapping<U>. Use ordinary Add, Subtract and Multiply evidence.
  Keep checked arithmetic in functions.
* checked.ts exports one overload per integer input width for each
  operation and destination. numbers/checked.ts owns input limits and
  range proofs. Use subtraction and division before a possible overflow.
  A checked shift compares against shifted bounds. A power squares
  only if further bits remain. In index.ts the factory
  `Index.from<M>(at)` takes the extent as its own compile-time uint32
  argument. It throws on `at >= M` and otherwise returns an `Index<M>`.
  The value lends one element of an array of that extent through
  `of` or `ofMut` without a second range check.
* atomic.ts exposes the five nominal orders, Atomic and fence. In
  sync/orders.ts each tag has a private constructor and one named
  constant with its own type alias. Each overload fixes the public instruction's order
  arguments. The default is sequentially consistent. The default failure
  order is the read part of the success order. No run-time branch chooses
  an instruction. mutex.ts exposes Mutex, MutexGuard and Condvar.
  sync/lock.ts keeps the native Lock and UnsafeCell inline. The guard
  borrows that pair and holds the Grant returned by Lock.enter for this
  lock. Grant declares a private read loan of Lock. The result of enter
  ties that loan to its receiver and the guard ties both loans to the state.
  Reentry fails with "The lock is already held" before a second
  grant exists. The grant has no public release operation. Its end is
  the only release, including on failure or when a grant is used directly.
  The guard owns it as a field and needs no release hook. WaitSet.wait
  borrows the live grant exclusively and returns it to the same thread. Each threaded provider starts
  a lock with a zero identity word. On first wait, while holding the grant,
  assign it a nonzero identity from a process-wide 64-bit sequence advanced
  by compare and exchange. Never recycle a number. On exhaustion fail
  while holding the grant. JavaScript uses the stable identity of the lock
  object on its single thread. A new Condvar in sync/wait.ts owns an
  empty native WaitSet. It remembers the first lock identity.
  WaitSet.wait(grant) returns false on mismatch before enrollment or
  release. The guard then throws "The condition belongs to another mutex".
  Otherwise enroll and unlock atomically and reacquire on every exit.
  Keep each channel condition inline. JS reaches the native wait only
  through blocking operations. See LLD-channels for the public contract.
* threads.ts, threads/channel.ts, threads/inbox.ts, threads/notice.ts,
  threads/notice.js.ts and collections/queue.ts keep the channel contract
  in LLD-channels. A send owns T up to admission. Release only after
  unlocking. A wait never suspends with a guard. Process slots return
  Arc. Executor and thread slots return Rc. Keep common types out of
  platform:loop. Reserve by scope and the closed allocation type. Only
  the typed reserve overload derives typeid<Allocation<H, T>>() for the
  private registration. Callers supply no numeric key. Publication consumes
  the ticket for that exact pair. The provider uses the opaque Executor to identify
  its executor scope. Keep elapsed idle time in the common broker.
  Dropping an uncommitted reservation aborts initialization and wakes
  waiters. Publication consumes the reservation once without failure.
  Clone the owner after lookup or publication in threads/slot.ts.
  A ProcessReservation publishes an Allocation identity without cleanup.
  A detached reader can still be between lookup and clone when main ends.
  Keep this root for process lifetime. Thread and executor reservations
  publish an identity with one ets cleanup job. Run their jobs in reverse
  publication order when the respective scope ends. An executor hands
  its living self to each job while it closes, after it refuses new
  initializations and outside every lock. The slots of a thread outlive
  its last executor. Their jobs can neither need an executor nor fail,
  which the compiler checks at the call of slot. Both kinds of job have
  the same native form, one input for the executor, and the job of a
  thread leaves that input unread.
  threads/jobs.ts sends a one-shot job with no result to the provider.
  A failed start leaves cleanup with ets. The job publishes its outcome
  in an Arc over an exclusive cell. A join consumes the native handle
  before taking that outcome. Detaching leaves the final owner to end it.
  For pooled work register a suspended task with broker.posted before
  submit. The native submit returns void on acceptance. Give the worker
  only the job, the post port and a unique ticket. Post once after
  publishing success or failure. The caller extracts the result after
  delivery. Rejection or cancellation drops the task and withdraws
  the ticket. A late post finds no pending callback. The broker's wait
  set owns the wake. Executor has no second wake operation.
  The void overload stores only
  failure. The typed overload adds a value slot. Both transfer the
  one-shot extraction to the joining owner. Attribute waits and callbacks
  to the caller's executor. TimerHandle owns ref, unref and revocation.
  A native service never takes on the destruction of a user value. Use exactly one owner per
  delivery and per registration in tasks.ts, tasks.rust.ts, tasks.mojo.ts,
  tasks/subscription.ts, tasks/completion.ts, timers.ts, timers/handles.ts,
  timers/wait.ts. The executor files broker.ts,
  deadlines.ts, loop.ts, posts.ts, timer.ts, turns.ts and wait.ts use local
  ownership for executor data and atomic ownership only across threads.
  executor/driver.ts supplies synchronous and task launch overloads
  and a separate worker export. Only the program launcher applies an exit
  status. The worker consumes its job inside a private executor entry,
  drains the loop and closes on both paths. It cannot finish the process.
  Both use start in executor/drive. On native hosts a local shared cell
  keeps the result across the owning callback. On Node the watch owns
  completion. Keep the common enter and close in private executor/entry.
  The project entry calls launch with the selected main. Construct one
  platform:loop Executor. Its enter callback receives this executor as
  the implicit receiver-bound argument. Invoke main once and drain the
  caller's loop. Keep a pending async main live until delivery. Use
  the last escaping error from main and shutdown. Close executor slots on both
  exits. Only actual thread exit retires thread slots, after the last
  executor on that thread. A pool worker can run several launches.
  A detached process root survives both. The job inputs of start and
  submit select a fresh executor only for a closed callback requiring
  one. Pass a plain job directly. Keep this choice in the compiler's
  adapter for the declared input effect.
  process/terminal.ts owns rawMode. Take one TerminalState per executor
  with slot(executor, () => terminalState()). The factory calls the
  provider only for a new slot. The demand must identify an actual call.
  Lend its value to updateRawMode
  for each read or change. Retirement of that state restores the terminal.
  Keep terminal queries independent. Provider files process/native.ts
  expose the factory and operation. The service retirement binding uses
  the factory's thread rule in common/contracts/process/native.json.
  io.ts forwards leases to the provider. pointers.ts exposes bounded ranges with explicit
  access conditions. platform:volatile owns mapped addresses, width,
  alignment and volatile access. platform:words owns only fences.
  Keep provider declarations in the corresponding
  platform-*/src files named by section 8. Native implementations stay
  with their target. No simulated missing service.
* test/contracts/classes/cases.json records the executable, refusal,
  independent implementation and timed pair for each public family.
  The directory for each case contains use.ts, refused.ts, independent.ts
  and speed.ts. The independent program imports no distributed package.
  Match each speed body with the same work, live result and iteration
  count in the handwritten target files under test/contracts/classes/speed.
  Include the operation and result in each pairing. Count allocations
  per Rc, Arc and mutex and per thousand distinct integer map entries
  separately from elapsed time. Measure separately
  on the target with the same warmup and alternating order. Timeouts apply
  to the entire run. No timing claim follows from a successful build.

### Library migration to the public surface

Apply shared-build S0 to package sources, contract cases and generated
inputs at their authoring sites. Resolve each operation at its receiver.
Keep host methods and unrelated user members. Replace a total capacity
request by its additional count with one evaluation of each input. Use
Copy for value copies and Clone with an explicit clone for another claim.
Keep local families in Rc. Use Arc consistently through weak references,
fields and closures for a family crossing a thread or living in process
storage. Bind a guard with let. Keep its end before suspension or a call
which needs the same lock. Commit the new size before running all ends.
An ordinary finally preserves the last escaping failure, including in
executor/entry.ts. Keep slot keys distinct by scope at the native boundary
through reserveProcess, reserveThread and reserveExecutor. Allocation
stores both inputs. A reservation holds both pending publication. Retire
the old contract and the calls it described together. Use the new
package surface for events, streams, files, process, network, HTTP,
compression, text, GPU, memory, SIMD, JSON, node: and js:.

Read error.message directly. No package exports a message receiver.
Keep common out of platform packages. The ordinary Rust program and
the Rust service used by C# and Mojo select the same common owners.
In common/process keep the signal table with 128 entries and serialize
mask access in process slots. A subscription borrows its permanent pair,
drains stale bytes and restores the prior disposition when released.
In common/os keep one Mach host port per process. In common/child_process
own child status and monitor setup. A dropped, unfinished child transfers
its wait to one worker. On rejected transfer wait synchronously. Retain
unclaimed descriptors until collection or retirement. Keep the watch
tree, its maps and its mutex together in common/fs. Use platform leaves
for system calls, descriptors, native records and native conversion.
The producer selects these same common operations at its existing
service roots. C# and Mojo continue to receive handles and values.

For the graph in the syntax tree interface, keep the resolved declaration as a private
identity in ClassType. Compare it through sameDeclaration. Expose arguments
in declaration order, with null for each non-type or unavailable entry.
JSON compares with the class of Map<string, int32> and reads both argument
references to select its dictionary codec. A distinct class named Map
follows ordinary object rules. The host adapter uses checked Program rows,
where all such classes remain nominal.

### Service demand evidence

Files below are relative to `common/src`. The Rust service producer
uses the same owners as Rust callers. Its platform exposes individual
OS operations. The C# and Mojo clients call the assembled service through an
ordinary re-export or a forwarding function. The module contract F2 always follows
a re-export. Under F1 and F2 a target with its own file skips the
ordinary function body and the imports used only there.

Keep the public launch and watch records, handles and calls in common.
In the ordinary files keep service handles private and call the platform
from the bodies. Do not re-export the service through a module whose
Rust implementation builds that service. Construct the watch from a
path, name and recursion flag on both paths. Expose its port only after
registration succeeds. The Rust child bridge and the local launcher
share the file acquisition and child state in `child_process/files.ts`.
Raw files are an input to the bridge or endpoint adoption, never part
of the cross-target launch result.

| Ordinary file and operation | Rust file and reason for the difference |
| --- | --- |
| `child_process/system.ts` forwards launch, signal and reap. | `child_process/system.rust.ts` combines the Rust provider’s PID, separate pipe files and exit monitor. Serialize status collection and signalling, reap an abandoned PID once, and expose the files before endpoint adoption for the service. |
| `fs/source.ts` forwards watch creation and polling. | `fs/source.rust.ts` owns the notification file, subscriptions, paths and pending removals. The Rust provider returns individual inotify or kqueue events. Track reused identifiers, scan changed directories and translate events to relative names under the watch lock. |
| `os/host.ts` calls the three matching `platform:os` functions for VM, CPU and interface samples. Rust supplies the result types but builds the samples in the Rust owner. | `os/host.rust.ts` keeps one Mach host port per process for the Rust sampling calls. The Rust interface walker yields an address at a time. Assign one index to each interface name in that snapshot. |
| `process/host.ts` defines three functions. Each calls the matching operation in `platform:process` for mask access, signal subscription or release. Rust lacks those three exports. | `process/host.rust.ts` serializes process-wide mask changes and reads Linux status without changing the mask. Keep the signal slots and raw files in the native-only owner in `process/subscriptions.ts`. Keep the slots alive across handler restoration. Only the service imports its descriptor operation. Keep the native file private to the registration owner. Return the endpoint after adoption to local callers. |
| `collections/seed.ts` uses a fixed seed and scalar iteration during evaluation. | `collections/seed.rust.ts` selects the shared UTF-8 block reader, which uses the Rust process key. Evaluation has no host randomness. |
| `text/units.ts` walks scalar boundaries using UTF-16 source units in evaluation. The function `usesUtf16()` reports the offset unit of the selected implementation. An exported constant would have to agree across targets. | `text/units.rust.ts` re-exports native access, slicing and scalar construction and selects UTF-8 byte offsets because Rust strings use UTF-8. |

For process masks and signals, machine samples, child processes and
filesystem watches, the C# and Mojo callers import one relative owner.
Record both targets and that exact relative path in each demand. Resolve
the path from the consumer within the same package src tree. Select the
target file when present, otherwise the ordinary file. Require either one
named re-export of the same value name, if every selected target declares
it, or one exported function whose body is only the call of that operation.
Such a function is the call that the demand names. Type exports provide
no call evidence. A bad
target file cannot fall through to the default.

For Rust, record the calls in the selected owner and the service bridge
against the raw platform operations themselves. Record callback use,
descriptor transfer, wait behavior and failure at that boundary. Pair
registration and release on a mutable signal slot under the common lock.
A directory sequence supplies its entries lazily, with errors during
iteration. Name its local import scanDirectory in the demand to distinguish
it from the directory field. Use the generator's declared name as the
supplier. Each
operation needs a real call, including constructors and aliased imports.

### Package callers and supplier declarations

Follow the public contract and the library surface and results tables at every call
site, including the host and contract examples. Resolve names against
the declared receiver. Keep native JavaScript names on host objects and
keep data fields on records. Select the package operation for an ets
receiver, including in a generated body. Preserve evaluation order, null
results, failure and the lifetime of every transferred value. The JS
loop and lock declarations bind the exports of the approved providers
in platform-js as specified in its scoped work section.

Resolve a demanded platform export to the value declaration which
supplies it. For a named re-export, follow the source name, including
aliases, in the selected target. Follow relative files inside that
package and service imports through the consumer source or the selected
producer export. Use the installed service header when present. Require
the actual class and method for a method demand. A type-only edge, an
unresolved or ambiguous name and a cycle without a declaration supply
nothing. A list of requested names alone proves no implementation.

## Origins, integer domains and text comparisons in library bodies

A result that returns a displaced value carries the old contents of
the receiver. Name `this` as its origin on Cell, Map and its row store.
The key and the incoming owner supply no part of that result. The same
rule holds for reading or exchanging an atomic word. Order tags and
comparison inputs never supply the observed value. Counts stores each
of its two owned parameters in the corresponding field with that origin.

Checked multiplication, division and remainder each take one integer
domain. The public overload supplies its limits. Bounds alone cannot
distinguish two helpers with identical parameter types. For a positive
factor, divide both limits by the factor. A negative factor is possible
only in a signed domain. Exclude the minimum divided by minus one before
division and return zero for its remainder. Test minus one by adding one
only to a negative divisor. This keeps the expression valid for unsigned
types. A conditional used as a rotation distance supplies a uint32.

Use `a.compare(b)` against zero for equality and ordering of positions
in one text. This checks that the texts agree and compares boundaries
without a rescan. Narrow an absent position before comparing. Keep
character codes and numeric offsets as ordinary numeric comparisons.

### Platform receiver and input contracts

The external contract requires each lent input to state where its loan ends. Bucket
operations, engine searches, diagnostics, handle cloning, entering and
closing an executor and reading a reservation retain no loan of the
receiver after the call. Lock.enter lends the lock to the Grant result. A reservation lookup returns a
copy of the allocation identity. The scope tag, descriptor lease and
error used for inspection do not escape. A successful claim changes the
error contents. It never replaces the error or writes it on failure.
The wait operation takes a mutable loan of the grant and returns with the original lock held.

The raw allocation operations `header` and `value` lend through the
receiver into the result. Their stated live-allocation conditions still
apply. Omit constructors from external classes that only the provider
can create. The external contract rejects construction with CALL05 when there is no
constructor. A private declaration would require an actual native
allocator and its contract.

### Fresh state in timers and line readers

Under the no-source rule of the ownership model, Alarm.plan in common/src/timers.ts
and Reader.queue in libs/modules/node/js/src/readline/engine.ts use
`origins<Mutex<Plan>, never>` and `origins<Mutex<Lines>, never>`.
Each constructor creates fresh empty state. Neither field borrows from
a constructor input. Every replacement must preserve that promise.

### Waiting for a turn on the host

Keep tickets, the post inbox, coalescing, subscriptions, questions,
deadlines, frame ends and retirement in the common executor. The drive
module selects blocking or host waiting. Both use the same ready turn,
including microtask priority, and the same timeout and retirement checks.
The blocking drive polls the broker before dispatch. Node already polled
its host. A host callback can be a producer even with no package timer.

On JavaScript install one callback on the executor. A post to the inbox
requests a host turn. A local change to readiness or liveness requests
the same turn. Drain ready work, arm only the earliest deadline and give
control back to Node. An empty set of live claims permits retirement
only at host idle, after ready promises. Recheck questions there.
At beforeExit a pending main without a producer or a deadline sets the
Node exit status to 13. Retire the remaining work. A host operation that
can still deliver must keep its own handle referenced. Retire the inbox before returning completion.
Late posts see the closed inbox. Retire executor slots after the last
callback has returned.
