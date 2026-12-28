# Design

[Public interface](HLD.md) · [Implemented declarations](scope.md)

What a library is, and which contents this one has, is in the specification of Tsonic, [part 16](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/16-our-libraries.md). This page has only what belongs to this library.

## 1. Rules

- On the JavaScript target the names and operations follow JavaScript, subject to the differences on this page. Other targets use their own numeric operations, ranges, text units and event loops. See [Differences of the targets](differences.md). The module pages give the reasons for deliberate differences. Where the scope says `| null`, that stands for "there is no result". The results of `Math` stay numbers, with `NaN`, the infinities and negative zero.
- The library is written in Tsonic. Native code is only what the platform alone can do: clocks, output, math, system services and native web APIs.
- No code runs when a module is loaded.
- A name of the language, such as `Map`, is never declared here.
- `Math` and `console` are classes with static functions and a private constructor. See [Math](web/math.md) for numeric constants and rest inputs.

Classes naming mutable shared state implement `Copyable`. A second
owner is visible as `copy(value)`. Ordinary inputs borrow that state.
Immutable values and a timer identifier for a loop registration may
be implicitly copied. The contract describes these abilities on every
target.

## 2. Module map

A row names the sole owner of a decision. The folders contain its source
files. Public entries stay at their import paths, including subpaths.
Use ordinary Tsonic for portable work. For a host operation import the
explicit relative JavaScript file and supply its ordinary TypeScript
declaration beside it. Both files have the same module owner. For
example, an import of `./codec.js` requires `codec.d.ts`. Check both
directions of that pair and its imports. Count both as one unit. Check
the declarations as TypeScript and the implementation as JavaScript.
Neither file adds a public Tsonic entry. A missing declaration fails.
The forms of a host call come from the JavaScript reader. Assume the
call can fail and reenter on the program thread. Pass owned callbacks.
Copies isolate selected array inputs and supply owned results. A
declaration cannot promise writeback. Keep widths in Tsonic and check
the range and the exact round trip before returning an integer from a
host number. Preserve full 64-bit values without rounding.
All other Tsonic source files appear in
`tsonic.json` under `internal`. Every part lists the full paths it owns.
The test column names installed clients, grouped by module.

| Layer | Module | Owns | May import | Folders | Public entries | Part | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| values | number | Numeric parsing and predicates | — | `src` | `src/number.ts` | `docs/web/number.md` | `contract/cases/number` |
| values | base64 | Latin-1 and Base64 conversion | — | `src` | `src/base64.ts` | `docs/web/base64.md` | `contract/cases/base64` |
| values | math | Numeric constants and operations | number | `src` | `src/math.ts` | `docs/web/math.md` | `contract/cases/math` |
| values | uri | URI and component encoding, decoding and legacy escapes | — | `src`, `src/uri` | `src/uri.ts` | `docs/web/uri.md` | `contract/cases/uri` |
| values | clone | Copy of a copyable value | — | `src` | `src/clone.ts` | `docs/web/clone.md` | `contract/cases/clone` |
| values | text | UTF-8 encoding and incremental decoding | — | `src` | `src/text.ts` | `docs/web/text.md` | `contract/cases/text` |
| values | intl | Locales, formatting, collation and segmentation | — | `src`, `src/intl` | `src/intl.ts` | `docs/web/intl.md` | `contract/cases/intl` |
| values | date | Calendar, time zones and date values | intl | `src`, `src/date` | `src/date.ts` | `docs/web/date.md` | `contract/cases/date` |
| values | url | URL, search parameters and their shared state | — | `src`, `src/url` | `src/url.ts` | `docs/web/url.md` | `contract/cases/url` |
| values | crypto | Key objects and cryptographic operations | — | `src`, `src/crypto` | `src/crypto.ts` | `docs/web/crypto.md` | `contract/cases/crypto` |
| delivery | subscriptions | Subscription lifetime and delivery of listener errors | — | `src/subscriptions` | — | `docs/web/events.md` | `contract/cases/subscriptions` |
| delivery | performance | Performance marks, measures and observers | subscriptions | `src` | `src/performance.ts` | `docs/web/performance.md` | `contract/cases/performance` |
| delivery | abort | Cancellation signals, reasons and timeouts | subscriptions | `src`, `src/abort` | `src/abort.ts` | `docs/web/abort.md` | `contract/cases/abort` |
| delivery | events | Event registration and dispatch | abort, performance, subscriptions | `src` | `src/events.ts` | `docs/web/events.md` | `contract/cases/events` |
| delivery | timers | Timers and microtasks | subscriptions | `src`, `src/timers` | `src/timers.ts` | `docs/web/timers.md` | `contract/cases/timers` |
| services | console | Console output and groups | — | `src` | `src/console.ts` | `docs/web/console.md` | `contract/cases/console` |
| services | streams | Byte stream controllers, readers, writers and transforms | abort, subscriptions | `src`, `src/streams` | `src/streams.ts` | `docs/web/streams.md` | `contract/cases/streams` |
| services | websocket | WebSocket messages and closing handshake | subscriptions | `src`, `src/websocket` | `src/websocket.ts` | `docs/web/websocket.md` | `contract/cases/websocket` |
| services | fetch | Requests, responses, bodies, headers and form data | abort, streams, subscriptions, text, url | `src`, `src/fetch` | `src/fetch.ts` | `docs/web/fetch.md` | `contract/cases/fetch` |
| exports | globals | Re-exports for js:globals | abort, base64, clone, console, crypto, date, events, fetch, math, number, performance, streams, text, timers, uri, url, websocket | `src` | `src/globals.ts` | `docs/web/overview.md` | `contract/cases/globals` |
| tests | architecture | Source structure and callback retention | support | `test/architecture` | — | `docs/design.md` | `test/architecture` |
| tests | api | Public signatures and checked client uses | — | `test/architecture/api` | — | `docs/design.md` | `test/architecture/api` |
| tests | support | Installed builds and parsing helpers | api, peers, platform | `test/support` | — | `docs/design.md` | `test/support` |
| tests | platform | Host clients, generated controls and their fixtures | — | `test/platform`, `test/platform/javascript`, `test/platform/crypto` | — | `docs/design.md` | `test/platform` |
| tests | peers | Live HTTP and WebSocket peers | — | `test/network` | — | `docs/design.md` | `test/network` |
| tests | native-subscriptions | Lifetime of retained callbacks | subscriptions | `test/native/subscriptions` | — | `docs/web/events.md` | `test/native/subscriptions` |
| tests | native-fetch | Cancellation and refusal before transport | fetch, websocket | `test/native/fetch` | — | `docs/web/fetch.md` | `test/native/fetch` |
| tests | native-streams | Byte identity, tee order and cancellation | streams | `test/native/streams` | — | `docs/web/streams.md` | `test/native/streams` |
| tests | cost | Paired measurements | — | `test/cost` | — | `docs/design.md` | `test/cost` |

### Structure check

The runner imports the public signature check from `test/architecture/api`.
The structure check imports the Mojo parser from `test/support`. Keep the
signature check independent of the runner and the parser so these imports
stay acyclic.

The structure check in globals-js accepts a package root. Both JavaScript
libraries and their Mojo counterparts use the same check. Read the
eight-column map and the file lists in the indicated parts. Check all
local imports against the allowed modules and reject cycles and upwards
edges. A native companion belongs to the module of its declaration.
Read relative Mojo imports as links to a native file or the initializer
of a native package. Only `src/system/loader.mojo` opens libraries. Require
`RTLD.NOW | RTLD.NODELETE` for immediate resolution and process lifetime.
Require deep binding on Linux outside sanitizer tests to keep the
library's own symbols ahead of LLVM's embedded codecs.
Test programs may import modules by their path from the package root.

Compare each folder and file inventory in both directions. Every
file has one owner. Public entries are exactly the modules outside
the private list in `tsonic.json`. The installed clients stand under
`contract/cases` in folders named for their modules. Give every folder
a subject. Reject the folder names `internal`, `misc`, `common` and
`helpers`. Only the test runner and its tools belong under `test/support`.

Count at most 600 lines per file and 20 direct units per folder. Group
files sharing a stem, including native implementations, rules and
expected outputs. Mojo requires `__init__.mojo` in each package, so this
file does not count as a unit. Three units with the same first word
belong in a folder of that name. Keep runners in `test/support` and
other tests in their subject folders.

Check each implementation, including tests, for at most 60 physical
lines and five inputs. Read Tsonic and JavaScript functions with the
TypeScript parser in the compiler checkout. Count author inputs, excluding
`this`, `self` and the loop and state supplied by the compiler to a native
binding. The table lists each permitted larger signature by path,
qualified name and input count. An unused entry fails the check.

Use one calendar record for the fields of a moment. Validate key import
parameters by algorithm family and share the checks for key format and
curve. Preserve the order of those checks and their error text.

Pass related options together in a record at the JavaScript boundary.
This includes the validated algorithm, generation or import settings,
the request options, performance measure options and pipe flags.

### Fixed inputs

| File | Function | Inputs | Reason |
| --- | --- | ---: | --- |
| `src/crypto.ts` | `SubtleCrypto.unwrapKey` | 7 | The Web Crypto operation takes wrapping, key and usage arguments in the public order. |
| `src/crypto/model.ts` | `CryptoKeyAlgorithm.constructor` | 6 | The shared key algorithm constructor takes the six public properties. |
| `src/date.ts` | `Date.constructor` | 6 | The Date overload takes the public calendar and clock components. |
| `src/date.ts` | `Date.constructor` | 7 | The Date overload takes the public calendar and clock components. |
| `src/date.ts` | `Date.UTC` | 7 | The Date overload takes the public calendar and clock components. |
| `src/intl/collator.ts` | `CollatorResolvedOptions.constructor` | 7 | The shared Intl constructor takes the resolved option fields in declaration order. |
| `src/intl/date-time-format.ts` | `DateTimeResolvedOptions.constructor` | 8 | The shared Intl constructor takes the resolved option fields in declaration order. |
| `src/intl/number-format.ts` | `NumberResolvedOptions.constructor` | 11 | The shared Intl constructor takes the resolved option fields in declaration order. |
| `src/intl/plural-rules.ts` | `PluralRulesResolvedOptions.constructor` | 7 | The shared Intl constructor takes the resolved option fields in declaration order. |


## 3. JSON

Typed JSON belongs to the separate package `@tsonic/json`.

## 4. Regular expressions

They belong to the language: `/…/`, `RegExp` and `Match`. The rules are in part 19 of the design of the compiler. This library has nothing for them.

## 5. Date

A `Date` is a whole number of milliseconds since the beginning of 1970 in UTC and does not change. It lies between -8,640,000,000,000,000 and 8,640,000,000,000,000. The calendar is computed in Tsonic with whole numbers. `Date.parse` reads `YYYY-MM-DD` and `YYYY-MM-DDTHH:MM`, with `:SS` and `.` and one to nine digits if wanted, and a zone, `Z`, `+HH:MM` or `-HH:MM`, for a text with a time. The zone is taken into account before the limits are checked. A text without a zone is read only if it has no time, and means UTC. A time needs a zone so that the result is independent of the host time zone. Digits behind the milliseconds are cut off before anything is computed, so `1969-12-31T23:59:59.9999Z` is -1. Years are taken as they are written, also in `UTC`: 99 means year 99. This keeps numeric construction consistent with the ISO year. Years have four digits, or a sign and six. Anything else, including a nonexistent day, yields `null` so callers can detect a bad date before any rollover. The [local time operations](web/date.md) use the host without changing these UTC rules.

`src/date/local.ts` owns local construction for every target. Normalize
the seven signed parts once using the shared calendar. Host operations
resolve the zone at the resulting wall time and return the offset in
seconds at a given instant. Preserve historical offsets through local
calendar queries. Only `getTimezoneOffset` truncates to whole minutes.

## 6. Tests

### Paired measurements

Run the [paired measurements](https://github.com/tsoniclang/node-js/blob/main/docs/design.md#paired-measurements)
on one core. Require identical results before comparing times. Keep
measurements separate from declaration coverage and ordinary tests.

Use one Tsonic client for both targets. Compare TextEncoder and
TextDecoder separately on valid multibyte UTF-8. Reuse one en-US
NumberFormat for an increasing sequence of fractional values. Use
the host TextEncoder, TextDecoder and Intl.NumberFormat directly.
Check encoded length and bytes, decoded text and formatted results.

### Contract checks

`contract/cases/<module>/<name>.ts` has `main`, and `<name>.out` its output. `contract/cases/globals` has longer programs that use many parts of the language together, such as a parser, a table and undo and redo. The first line says what each of them covers. `test/support/run.mjs` builds each program with the JavaScript library installed.

The [installed client protocol](https://github.com/tsoniclang/node-js/blob/main/docs/design.md#installed-clients)
applies here. `TSONIC_DRIVER` and `TSONIC_PROVIDER` select another installed
target. The same runner generates `url/platform.ts` and its expected results
from Node. `test/platform/date.mjs` supplies `date/zone.ts` and its direct Node
control for the active time zone and its transitions. Only the JavaScript runner also generates `javascript/date-zone.ts` at the host range edges.
For `crypto/vectors.ts`, the runner combines the published cases in
`test/platform/crypto/vectors.json` with the Tsonic operations in
`test/platform/crypto/vectors.ts`. Both installed targets use the same client.
[Crypto](web/crypto.md) identifies the sources and the full-run case.
Shared clients check an empty abort group, timeout delivery without a
listener, the active event error code, copied pipe flags and signal,
shared request consumption, the three portable non-UTF-8 encodings and
refresh after a timeout fires. For the JavaScript delay of 2147483648 ms,
match the two lines of Node's overflow warning for timers and abort
signals. The process id and the trace suggestion are host diagnostics.
The runner starts and closes the local fetch and WebSocket fixtures, and
checks output, error output and exit status. Each installed client must build
and pass on both targets. The host cases run on JavaScript alone.

`test/architecture/api/scope.mjs` checks the provider against the same declaration pages and
the `js:globals` and `js:intl` exports in both directions under LINK08. Compare each overload,
constructors, field order, ownership, origins, access and abilities. Verify
the native thread, retention, failure and cleanup rules. The implemented
providers must supply every declaration on the shared pages.

Compare module files with the public map and the provider's declared
private files. The globals entry must re-export precisely the provided
groups except Intl. An unknown or missing export, changed signature,
duplicate or extra file fails the check.

Check the registration order of two listeners in `events/immediate.ts`,
signal propagation in `events/combined.ts`, and event option values in
`events/listeners.ts`. Exercise stream controller calls, both directions
of failure propagation and the output produced at flush in
`streams/controllers.ts` and `streams/flush.ts`.

A shared client awaiting an event keeps `main` active with a public
stream read. Its last callback closes the controller or supplies the
final byte. Error clients wait for the uncaught error. Mojo waits for background tasks after `main`.
A pending timer alone does not keep the loop open. The separate clients in `test/platform/javascript`
check Node behavior after return, including timer reference flags,
overflow and delivery order. They also check ECMAScript numeric
prefixes, rounding, NaN, signed zero, Date limits and UTF-16 counts and sorting.
The runner generates a separate local calendar case at the two
JavaScript boundaries. These clients run on JavaScript only,
and never add declarations to the shared use count.

### Callback ownership

For each external declaration taking an owned function,
`test/architecture/retention.mjs` checks that the implementation passes the input to
`keep` or to the registration helper that owns it. Check each input separately,
including nullable functions and local aliases. Keep aliases used as
owned native inputs in the same file. Reject an imported name in that
position, even through a local alias, unless the imported source explicitly
exports the name as a class. The checker cannot establish
whether it is a callback from its spelling. Only a synchronous operation may be
listed as an exception. Each entry identifies the file, operation and input
position and gives the reason. A stale entry fails the check. The Node library
pins the same checker.

### Shared client coverage

Each public function, overload, constructor, method, field or constant
requires a use in a checked common client. Aliases share the declaration
they forward. Type names and headings alone do not count. A field read
or write counts. A client release of a class value counts its release
hook. Its source position starts at the `@drop` annotation, as in the
checked declaration. An interface member requires a call through that interface or a bound
that includes it. A call through the class counts the class member.

A declaration with an input type outside the public module exports,
including a type inside another input, may require a call inside the
library. This exception applies only when no public declaration supplies
a value of that type. Count an actual call to that declaration reachable
from the checked client. Other declarations require client uses. The
closed bodies establish reachability. Ordinary, limit and error cases
still have to run.

Once per full run on each target, `test/support/run.mjs` supplies the exact client
sources, including generated programs, to the test reader in
`tsonic-js/test/support/uses.mjs`. `TSONIC_USES` may name another copy of
this script. `TSONIC_ROOT` names the compiler checkout. Without these
overrides both projects are siblings of this package. The reader uses the Tsonic compiler's
selected calls, fields and constants. `test/architecture/api/scope.mjs` matches each by
declaring module and source offset. An interface call uses the source offset of the interface name
and the ordered slot. A target that the compiler cannot identify counts for
no declaration. Only a client that built, ran and passed on this provider
contributes its source. Resolve these sources in the common contract
to give each declaration the same identity for every provider. The
independent provider check above validates its actual public surface.

Report the number of declarations with a successful client and list
every unused declaration by defining file. Any unused declaration fails
the run.

## 7. Files and handles

`src/globals.ts` re-exports each global name once. `src/intl.ts` owns the
separate public `js:intl` module. Each group listed in
[the map](#2-module-map) owns its public Tsonic classes and functions,
the minimum native calls and their rules. New private helper modules belong
in `internal` in `tsonic.json`. No private constructor accepts a platform
value from a caller. A class returned by the host stays behind a typed
handle. A close, abort or removal applies to that handle across all aliases.
The program thread invokes stored, owned callbacks. Host-only values never
become platform types in a public signature.

`test/architecture/api/scope.mjs` compares names and complete public signatures in both
directions, including class members and the exports of `globals.ts`.
Cases check ordinary use, limits and errors, including cleanup on early exit.

## 8. JavaScript implementation boundary

The type table in tsonic-js, design part 6, section 8 governs each native
operation. Apply these rules to every matching signature and callback.

| Signature | JavaScript implementation and verification |
| --- | --- |
| `Task<R>` | Return a native Promise. Validate inside the task. The caller awaits it, hands it on or starts background work with a statement. Releasing a promise does not stop the operation. Cancel through its own signal, reader or controller. Check cancellation before settlement and late delivery or failure. |
| Byte arrays and slices | The target passes Uint8Array, including Buffer. Read a lent slice only until return. Retain only owned input. Transfer the result permanently. Never give away storage that a pool will overwrite. |
| Other values | A nonbyte slice has data, start and count. A 64-bit integer is a bigint. Map absence to null. |
| `AsyncSequence<T>` | A native async iterable yields one item per request. Early close calls return once. An outstanding read can defer completion. Use a drop guard to destroy a stream when immediate cancellation is promised. |
| Subscription or callback | Specify the actual time, repetition, overlap, failure and thread rules on each call. Observe the Promise of an asynchronous callback. Deliver its failure to the owning operation or its documented error channel. |

A native helper does not import target internals, implement a scheduler,
infer the layout of a wrapper or retain a loan. Only exact described calls
use bare imports. For a missing form, declare a small typed native operation
with its rules. Keep the library's decisions in Tsonic. Each group verifies
the required compiler features against the build that implements them.

### Retained callbacks

The [subscription layer](web/events.md#retained-functions) owns the
JavaScript lifetime rule for every native file that keeps a function.
It supplies the same helper by a pinned copy to node-js. A source
detaches first, then requests the end of its owned function. Release
errors take the callback error path, including during cancellation.
Ordinary Tsonic listeners stay subject to language ownership.

## 9. Portable sources

The calendar, ISO and local routines in `src/date/calendar.ts`, `src/date/iso.ts` and `src/date/local.ts`
and the copy operation in `src/clone.ts` are independent of a platform.
Other implementations can verify their copies byte for byte. Keep the
clock, time zone conversion and host services in their respective native
operations. Do not split a host-backed class solely to share a declaration.

### Native source checks

Run `npm run check:native` with the shared compiler checkout beside this
repository or set `TSONIC_ROOT` to that checkout. The repository check in
`../test/architecture/native-files.test.mjs` calls `checkNativeFiles` from
the compiler's `test/architecture/native-files.mjs` under LLD 12.
It holds two literal lists covering the entire repository, including
tests. Approved rows require the decision of all three core reviewers.
The list starts empty. Remaining rows freeze unapproved files by path,
physical line count and SHA-256. Remove a row with its file or move it
to approved after a decision. Never add a remaining row. Reject C.
Before publication reject any remaining file in the package payload.

The package check in `test/architecture/native-files.test.mjs` accepts
only ets, rules and JavaScript files in src. Keep the payload limited
to that directory and the Tsonic manifest. The provider uses Node alone.
Reject external packages in every dependency section and in the lock,
including declarations and test dependencies. Run both checks before
publication. Resolve the compiler and test reader beside libs.

### Files of architecture

- `test/architecture/native-files.test.mjs`
- `test/architecture/retention.mjs`
- `test/architecture/structure.mjs`

### Files of api

- `test/architecture/api/scope.mjs`

### Files of support

- `test/support/mojo.mjs`
- `test/support/run.mjs`

### Files of platform

- `test/platform/crypto/vectors.json`
- `test/platform/crypto/vectors.mjs`
- `test/platform/crypto/vectors.ts`
- `test/platform/date.mjs`
- `test/platform/javascript/after-main.ts`, `test/platform/javascript/after-main.out`
- `test/platform/javascript/date.ts`, `test/platform/javascript/date.out`
- `test/platform/javascript/intl.ts`, `test/platform/javascript/intl.out`
- `test/platform/javascript/math.ts`, `test/platform/javascript/math.out`
- `test/platform/javascript/numbers.ts`, `test/platform/javascript/numbers.out`
- `test/platform/javascript/text.ts`, `test/platform/javascript/text.out`
- `test/platform/url-cases.mjs`
- `test/platform/urls.mjs`

### Files of peers

- `test/network/fetch.mjs`
- `test/network/websocket.mjs`

### Files of cost

- `test/cost/web.ts`
- `test/cost/web.mjs`

### Provider dependency check

Use the same strict first-party lock check as node-js for the
common:url/endpoint interface. Only the sibling common package at the
matching version may appear as a direct dependency. Its lock entry
lists only the four matching platform packages. Reject extra packages
and extra dependency sections. Keep the source extension checks.

Only test/architecture/native-files.test.mjs imports the shared
libs test/architecture/js-dependencies.mjs. Check its exact path and
continue to enforce the ordinary owner of every other import.
