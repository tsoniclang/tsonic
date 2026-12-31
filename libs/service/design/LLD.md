# Platform service

## Package boundary

Follow shared part 21 section 12 and the [author tool](../../../tools/bridge/design/HLD.md).
C# and Mojo pin one installation of `@tsonic/service` at 0.3.0. It supplies
`service:`. Rust and JavaScript do not depend on it. The generated
reader package pins each consuming platform at the tool version for
`platform:diagnostics`. Its private wire module encodes text and strictly
decodes UTF-8. Neither readers nor their support modules import common.

One checked Rust project supplies the public operations. Its producer
uses the existing common implementations for child processes, file
watches, signals, process settings and OS queries. The restriction on
reader imports applies only to the generated package. Keep the
generator independent of the platform. The checked exports, roles and
shapes govern the readers, signatures, lifetimes and errors.

The bridge lends one owner to concurrent readers through Rust `Arc<T>`.
Keep its Send and Sync bounds. Handle and WatchState declare both
capabilities and the compiler checks their fields, including the mutexes
around the child, pending files and watch tree. Endpoint and Lease carry
the native I/O promises. TerminalState supplies the same capabilities
under [terminal ownership](../../platform/rust/design/process-service.md).
A missing proof prevents the shared table from compiling.

## Selection

Keep the platform selection in this directory. In `selection.mjs` select
`clock.now`, descriptor `readAt`, `writeAt`, `readSome`, `writeSome`,
`statFile` and `waitReady`, and file operations `statNumbers`, `readLink`,
`removeFile`, `removeFolder`, `removeTree`, `rename`,
`createDirectory`, `changeOwner`, `accessPath`, `changeTimes` and
`fileSystemNumbers`. Add `process/native.terminal` with a fixed optional
result. Also select file open, statFile, truncateOpen and syncFile.
Use the two checked branches of changeMode described below. Select standard,
close, acquire, release, descriptor, read, write and waitReady from
bridge/io. Select open from bridge/transfer for the descriptor consumer.
The source paths are relative to the Rust producer.
Use the same roots for checking the emitted export list. The separate
[network selection](../../platform/rust/design/network-service.md) in `network.mjs`
supplies the project roots and private readers for resolution and sockets.

Both consumers create hard links and symbolic links locally. Keep that
operation out of the service. Account resolution for the process goes
through accountNumber. The system query group owns accountDetails.
Do not publish separate lookup and resolve roots for their implementation.
Keep acquire, descriptor and release for the broker's scoped leases.

## Thread selection

Read the thread for each selected operation from the corresponding
producer contract in common/contracts at build time. Package consumers
need no contract catalogue. Use the public module and function for
direct roots. Map file mode branches to fs.changeMode, both socket
forms and the address readers to their public names, all ten option
entries to network/socket.setOption and both channel forms to the same
worker_threads/native operations. Map transfer.open to fs.open. The
descriptor helpers use the read, write or file stat contract they serve.
Acquire and descriptor use their own io contracts. The private release
of a lease has the same thread rule as its acquisition. Preserve the checked thread
through each private reader. Require a complete valid mapping even for
an operation allowed on any thread. Check every projected symbol against
the selection and compile a restricted worker call beside a permitted one.

Only process exit, changing the working directory, credentials, group
membership, terminal state and replacement of the file mask require the
program thread. Check the complete restricted set in the service test.
In particular, workers can create channels, use sockets, observe the
file mask and manage subscriptions under the process signal lock.

Use separate producer entries for fileMask() and replaceMask(mask).
A thread rule belongs to a function and cannot vary with a nullable
argument. The two public umask overloads keep their signatures and
share the same mask lock. On Darwin the read restores the saved value
before releasing the lock.

## Staging

Track the selection, staging code, package manifest and documentation.
The package file list in order is `src`, `tsonic.json`, `lib/linux` and
`lib/macos`. Ignore generated sources, platform settings
and native artifacts. A development trial can stage one system outside the
repository. It cannot supply a release.

In `stage.mjs` prepare a checked build with the two systems, the two
consumers and the selected platform package identity. Check the roots
against the emitted module and export names. Use the author tool to stage
one system and combine both. Require byte-identical readers, rules and
settings and both native pairs. Check the generated package identity and
version against the tracked manifest. Stage only those generated trees
in a fresh service checkout and write the settings last. Refuse an
existing output. Leave the tracked manifest, producer and generator alone.
Never include selection, staging code, object files or the Rust project
in the installed package.

## Checks

Use the [pair test](../../test/contracts/platform/together.mjs) for the clock,
descriptor operations and coexistence with an unrelated library. In
`test/contracts/platform/files.mjs` call the selected filesystem operations
in a fresh directory. Supply hard links and symbolic links as fixtures.
Check UTF-8, file identity,
metadata with and without following a link, rename, directory mode and
the original error for absent names. On the same private fixture check
unchanged user and group, access, both timestamps and filesystem values.
For the terminal, exercise an invalid descriptor and an ordinary file.
Use a private pseudo-terminal with known dimensions for a present result.
Check the complete pairing of entry names with their kinds independent
of enumeration order. Run `directoryEntries` outside a task loop. Exercise both the archive and its
companion. Check the tracked selection, rejection of missing or extra
exports, wrong package, incomplete systems and pre-existing outputs before
accepting a release.

## Build procedure

Call `createProducer` in `producer.mjs` with a fresh path. Install the
pinned inputs from its manifest in that project. In that fresh install
resolve the platform's Cargo dependency to the sibling Rust runtime.
Use this single runtime for both the platform and the producer, including
the failure type. Keep the distributed platform manifest unchanged.
Use the [author command](../../../tools/bridge/README.md) to emit the writer manifest,
project graph and Rust sources together. In a clean checkout on each
system import `prepareService` from `stage.mjs` and call it with the
producer directory and a fresh staging path. In the returned `project`
build the archive and companion together with Cargo using the locked
release profile and JSON messages. On the first system pass those
messages to the returned `stageSystem` method. Transfer its `directory`
intact to the second system. Pass the second build's messages and the
first directory keyed by `linux` or `macos` to the second build's
`stageService` method. This places the generated files beside this
design. Keep both directories separate from the producer.

On each system run `node test/contracts/platform/together.mjs SERVICE OUTSIDE NEW_DIRECTORY --with-directory --with-terminal --with-process --with-endpoints --with-network --with-watch --with-os --with-children --with-mode --with-worker --with-state`
from the repository root with the service and independently built
outside library. A failure in either form blocks release.

## Portable endpoints

Follow [typed resource leases](../../../tools/bridge/design/LLD.md#typed-resource-leases)
and [the file transfer contract](../../../tools/bridge/design/LLD.md#transfer-of-file-ownership).
The Rust supplier opens each file once and keeps its File in Endpoint.
Use the same service Endpoint on every module boundary. Each consumer
sees a portable slot and turn. No native class crosses the boundary.
Each service Lease also has its own slot and turn. The broker holds
that lease throughout a wait. Observe its descriptor only under that
lease. Check that close leaves an existing lease usable until release.
An owned Lease retires automatically on drop. Re-export acquire and
descriptor. Keep release private in the token reader. For equality compare
both the slot and the turn. Never derive a Lease from the endpoint's slot.
In `selection.mjs` declare two ordinary
retirements, `bridge.io.close` for Endpoint and `bridge.io.release` for
Lease. A stale token gives EBADF. Reject a token of the wrong resource
kind. Map the checked bridge/io reader to io. Mojo uses this interface.

Install private readers under bridge for the selected file operations.
Re-export their public names including Entries and directoryEntries in
`libs/platform/rust/consumer/fs.ts`. Check this installed export list. Dispatch
changeMode on the text or Endpoint alternative in the consumer. Use two
private checked roots in `libs/platform/rust/src/bridge/mode.ts` to call the
same Rust operation. Keep the public parameter names, union and mode
unchanged.

## Fresh descriptor transfer

Map bridge/transfer to transfer. The Rust platform and this producer
use one inner operation returning an owned File. Only the transfer
producer consumes that File with
[IntoRawFd](https://doc.rust-lang.org/std/os/fd/trait.IntoRawFd.html)
before an Endpoint exists. A fixed reply delivers a fresh descriptor.
Only C# uses it. Check corrupt reply padding reaches the terminal
stop operation. Guard received descriptors before ordinary fallible work. Adopt once or close on failed adoption. A failed
status delivers no ownership. Keep borrowed descriptors under leases
only for the duration of the call. Do not retire an Endpoint for transfer.

Exercise exclusive creation with a mode, missing paths, repeated creation,
both mode alternatives, file status, truncation, sync and I/O. Verify a
short reply prevents opening, a successful transfer yields a usable file,
and both resource tables reject a retired generation. Exercise both forms
of the library before admitting the package.

## Process observations and directory walk

Select the directory walk with the clock, descriptor, file and terminal
operations after the synchronous walk passes. In the same package select
programArguments, executablePath, changeDirectory, abortProgram,
finishProgram, processNumber, identityNumber, signalProcess, setNumber,
groupNumbers, setSupplementary, initializeGroups, addressLimit,
resourceNumbers, taskSnapshot, fileMask, replaceMask and accountNumber in process.
Select date zone. Use the supplier declarations for Resources, TaskInfo
and Zone. Do not import
the platform in the consumer. Track each group once in selection.mjs.
Admit a group only after its actual checked readers and both libraries
build together. Use `slot(process, make)` for the file mask lock so synchronous
calls run without a task loop. Check observation and replacement of a
known mask in a private child, including truncation to nine bits.

Run the process checks in private children for each form. Check process
and parent ids, the current user and groups, executable, arguments,
working directory, zero signal to self, resource records, account
resolution and a fixed time zone. Keep identity and group changes
confined to a child and use the existing identity or invalid inputs.
Exercise exit and abort in their own children. Check the exit code and
the termination signal. Suppress core files. No operation signals or
changes an unrelated process.

## Producer application

Build the private application in `producer` against the installed
`@tsonic/platform-rust`. The producer owns the exported symbols. Use
its manifest identity for staging and testing. Keep the public package
identity `@tsonic/service`. The producer depends on the Rust writer and
platform and uses their installed paths. Include the platform crate
when staging the locked Rust build. Never copy the platform sources
into the application. That would register runtime types twice.

Use the keys and exports in selection.mjs to write application modules
in a new source directory. Re-export operations by name from platform
and give each exported record its original alias in the owning module.
Keep checked declarations and implementations in platform. A classifier
for signalSource is bound only in the producer application, from the
common process/native-code leaf, and never crosses the boundary.
Check the generated paths, names and origins through the ordinary
compiler and writer. Put the author inputs outside the release list.

### Signal subscriptions

The private producer depends on common. For process and bridge/signal
bind platform signalSource to common:process/native-code.nativeCode.
Both exported forms take only number of type int32. In process return
the service Endpoint. Only bridge/signal imports signalDescriptor from
common:process/subscriptions. It uses the same process registration as
the local endpoint and returns the fresh int32 descriptor. Re-export
that reader from transfer. Only process exports
releaseSignal. Both sources and the release take their thread rules from
the matching process contract. The classifier can run inside the
subscription. No callback or additional dependency reaches the reader.

Check each form in a separate child. Reject a bad number and a second
active registration. Deliver a signal to that child and read a wake byte.
Restore the previous disposition with the read end still open. Register
again and check the new reader starts drained. Release every subscription
and close each read end separately.

### Terminal state

Follow [terminal ownership](../../platform/rust/design/process-service.md).
Select terminalState, updateRawMode and retireTerminal alongside terminal
in process/native. Use the program thread rule of rawMode for all three.
The first operation returns one TerminalState. The second borrows it
and takes enabled of type boolean or null. It returns a boolean. The last
consumes the owner on automatic retirement. Do not expose a separate
retirement function to the platform. Each target keeps the service token
in its own loop slot and calls updateRawMode on the retained value.

Check the two library forms on a private pseudo-terminal. Observe the
original, enable twice, query and disable. Check exact restoration on
disable and on owner retirement after a further enable. Reject a stale
token. Check a nonterminal in a separate child.

### Worker operations

Use the platform selected under platform-rust LLD S2.11 for the entire
package. Its 25 declarations bind their named libc projections in the
Rust build. No new service exports or native files are needed for those
bindings. Keep thread selection at the public operation. Check worker
reads and writes against a private file and a process observation from
a second thread in each library form. Retain the negative program-thread
check in the installed package.

## Installed network checks

Select the network modules with the other operations. Reuse the same
Endpoint, Lease and terminal failure paths. Give AddressData and PacketData
one public producer alias each. Install network/types and bridge/values
from the pinned platform. Copy the author’s consumer modules from
platform-rust/consumer into the private producer. Put only the selected
sources and generated readers into the service. Keep network/types public
and bridge/values private.

In `test/contracts/platform/loopback.mjs` check all selected network roots
in the linked and shared forms. Use the loopback interface, numeric host
and local reverse lookup, ephemeral ports and bounded waits. Exercise
connection establishment, peer names, acceptance before and after a
connection, half-close, packet transfer with and without a destination,
a null receive, buffer observation and each option case. Use an invalid
group family for the membership rejection without joining a group.
Make no external connections. Close every endpoint even on failure.
Compare installed exports with the ordinary network modules. Retain the
deterministic conversion tests for their independent edge cases.

## Worker channel ownership

Keep channelFiles and receiveFiles inside platform-rust. Their native
File values never cross the library boundary. Select channelPair,
sendHandles and receiveHandles from worker_threads/native and from bridge/rights. The
former publishes two Endpoint tokens or an optional packet with a count
and a list of guarded Endpoint tokens. The latter transfers two fresh
descriptor numbers or a fixed optional packet of count, used and 253
numbers with the unused suffix set to -1. Preserve the two Packet types
in their own modules. Re-export the open and rights readers from the
transfer consumer module. Forward only checked operations.

Use a private channel pair for each form. Check no pending entry, the
exact byte count, an empty handle set and all unused numbers. Deliver
bytes by ordinary file or endpoint writes. Exercise both senders with
a borrowed handle and an offset byte view. Keep the handle and channel
leased for the send. Read the byte through the other end and check the
received duplicate remains usable after its source closes. The fixed
descriptor packet transfers only its used prefix. For tokens, test that
the received key is invisible until finish and cannot be used after
discard. A result carrying an unpublished set requires both take
and finish. Close both endpoints even on failure. Do not transfer native
File owners or treat a failed status as a descriptor.

## Checked alternative tags in the pair test

Set `TSONIC_TEST_GRAPH` to the absolute path of the producing
`out/rust/host-graph.json` for the tested package. Read each optional
tag from the ordered alternatives of that operation's checked parameter,
result or field. The same source type can have a different tag in a
different checked project. Never infer the expected tag from the result
under test. Keep this test input outside the installed consumer package.

## Child, watch and parent transfers

In `common:child_process/bridge`, construct the child handle from
the request. Keep the unclaimed files in its private slot. Claim
the slot once under the mutex, then adopt the files into ports or
transfer the descriptors as numbers. Retiring the handle closes
unclaimed files. Only the selected platform operations expose the
native file type. The public surface of `common:io` deals in
endpoints and leases.

The descriptor consumer imports these three operations from
`service:transfer`. The public names Plan and Launch below belong to that
module. Handle is the resource type used by signalChild and reapChild.
WatchState is the live registration used by watchNext. Both resources
stay in the service. A descriptor never identifies either resource.

```ts
export type Plan = {
    file: string, args: string[], cwd: string | null, path: string, environment: string[] | null,
    stdin: string, stdout: string, stderr: string, detached: boolean, channel: int32 | null
};
export type Launch = {
    handle: Handle, pid: int32, exit: int32,
    input: int32 | null, output: int32 | null, error: int32 | null
};
export type WatchTransfer = { state: WatchState, port: int32 };
export function startChild(plan: owned<Plan>): Launch;
export function watchOpen(path: string, name: string, recursive: boolean): WatchTransfer;
export function adoptParent(parent: int32, fd: int32): int32 | null;
```

Hold the child's optional input channel lease through startChild. The
service lends the number only long enough to make the child's own copy.
The monitor and each requested pipe supply one fresh descriptor. Keep
the child and every unpublished result under their original owners until
the complete reply can be delivered. Never expose a partial launch.

WatchState owns the notification queue and tree. A fresh readiness
descriptor lets the descriptor consumer wait for that same queue. Its
close must wake the waiter. Retire the state once the last user of the
registration releases it, including a poll racing with close. The token
consumer uses a service Endpoint for readiness. Both use the same poll
operation and preserve the original event names and failure semantics.

Check the candidate inherited channel and its parent before adopting it.
On a mismatch return null and leave the candidate untouched. A successful
adoption hands over a single owned descriptor with close-on-exec set.
No borrowed input lease becomes an owning handle. On every successful
transfer the consumer immediately protects all fresh numbers before
installing any endpoint. On failure dispose every unpublished owner,
including the service state. Never detach a service endpoint.

### Child readers

The installed child_process/system and transfer modules each export
startChild, Plan and Launch. Both use the same Handle, signalChild
and reapChild. Put the endpoint plan and its conversion to a numbered
request in shared source. Borrow the input channel under a live lease
through launch. The transfer caller lends its number directly.

The private bridge/child begin takes a numbered plan and returns a
single guarded Handle. The local reader holds this owner while one
second operation claims the five output fields. ports returns endpoint
tokens and numbers returns descriptors. Publish the assembled Launch
by moving the handle into it. An exception ends the local owner. A
release hook only retires the Handle, never waits for a running child
when the reaper can start. The reaper owns abandoned children.
Derive the thread for begin, retirement, ports and numbers from
startChild and the other two operations from their names.

Run each form with a known small child. Check exit status, pipes,
missing executable, channel inheritance and a second attempt to claim
the ports or collect an exit. Exercise abandonment and a signal while
the child is alive. Check invalid reply sizes before dispatch.

For abandonment, make the child wait on its inherited channel with a
bounded timeout. The program retires the owner without taking the pipes
and only then sends one byte. The child must echo that byte. Give a
timeout a different reply. This checks that the normal detached waiter
allows the program to keep running without a scheduling time threshold.
Keep the synchronous fallback for a failure to start that waiter.

### Watch and parent readers

Select one watch open and one poll on the same WatchState table.
Open returns the registration directly under its release guard. Borrow
that registration for watchPort to obtain the service Endpoint or for
the transfer operation to obtain a fresh descriptor. Both operations
inherit the thread of watchOpen. A failed second step drops the new state
and never exposes a partial watch. The installed fs/watch constructs
Watch from the two owners and lends its state on each poll. Expose the same
WatchState and watchNext through transfer, together with watchOpen
returning WatchTransfer. The generated drop is the sole way to retire
a registration. Derive its thread from watchOpen. Both polls return
WatchRecord or null and use the same optional tag.

Select system/context directly for workingFolder, environment and
adoptParent. The transfer reader also exports adoptParent with the
number result. Use the same common contract thread for both forms.
The private bridge/transfer watchPort borrows the new WatchState and
supplies the readiness number. Assemble WatchTransfer in transfer.ts.
Only this public reader takes the path, name and recursive flag. If
cloning fails, the local state drops before the failure propagates.
Test rejection without losing the original descriptor. Use an inherited
local stream with a matching parent to test successful adoption. Test
both watch forms in a fresh directory, including an initially empty
queue, one file change, release and an expired state.

### Operating system

Select the seven functions with ordinary data signatures that a consumer
requests from os. Each target reads its own architecture, so keep
targetArchitecture in the platform contract and omit it from the service.
Give the structural types their authored public names, including
InterfaceAddress inside Interfaces and the fixed array in CpuSample.
Use the common thread rule for each function. Expose systemQuery with
its existing three nominal requests. Each request selects one private
no-argument operation that constructs the same request in Rust and calls
systemQuery. Each operation inherits that function's thread. Preserve
the checked union of Capacity, BootTime and Load as the reply.

Check the installed types and all eight functions. Verify architecture
through the target's public os.arch call. On Linux verify the
Darwin-only failures as well as the ordinary observations. On Darwin
verify the three result forms and the memory and CPU records. Keep the
operating system's network interface names, address order and optional
scope. Test a known account, a priority read, and a non-ASCII watch
name in the same package.

## Build of the service for the common run

Use `node service/build.mjs RUST_DIRECTORY NEW_DIRECTORY` once per
system. Use the Rust checkout prepared against the final shared compiler
and JavaScript bootstrap. All Tsonic libraries for this build come from
the checkout containing this script. Start with a new directory. Stop
if a command fails. Never fill a missing output from a previous run.

1. Stage the Rust command with the host reader using `stageCommand`.
   Pass the reader to the Rust checkout's buildCommand. Rust owns
   compiler host identities and the JavaScript bootstrap. Execute
   its returned entry on the producer. Its application graph selects
   the runtime even for calls from the installed platform package.
   Use that same checkout's shared launcher to stage the Rust package
   metadata and its built runtime. Keep the normal package dependencies.
2. Create the producer from `selection.mjs`. Install common and the Rust
   platform under the producer. Keep the platform crate with its lockfile
   there. Run the staged command in the producer. Its manifest, emitted
   Rust and checked host graph are the only inputs to the native build
   and the readers for this run.
3. Use the same export validation, binding table and packaging operations
   as release staging. For this run select only the current supported
   system. Compile the prepared crate once with Cargo in locked, offline
   release mode. Use the Cargo artifact messages to pack both native files
   and the generated source. Do not widen the language imports.
4. Give the Rust runner the producer and the installed platform. Give
   C# and Mojo the same generated `@tsonic/service` directory. Report
   these paths, the selected system and the library paths together only
   after successful packaging. Keep the producer graph available for
   comparison. Full release staging still requires both system pairs.

For the final common run, build from the selected revisions and run all
three clients against those outputs. Compare the entry selection and
the archive loaded by the two consumers. Do not stage into the checkout.
