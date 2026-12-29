# Process, machine and terminal operations

Follow the [common design](../../../../common/design/LLD.md#minimum-platform-contract). All files below are relative to libs/modules/node/native/src unless a package is named. Keep public signatures and module identity subject to the explicit native capability boundary in §14. Only a reached machine operation supplies a reason for a private contract. Use the same common instance as the stream, event, file and worker owners.

## 1. System context

system/context.ts serves process, paths, OS queries, child launch and workers. Keep the distinction between a missing environment key and an empty value. Return the actual working directory. Program startup owns worker adoption and the current program identity. Read the identity repeatedly and transfer the inherited channel once. Do not let a second predicate independently select the main thread.

In system/host.ts use the same system selection as common:process/tables. In os/constants.ts return the ordered signal and errno maps directly. Keep aliases and canonical reverse lookup order. Keep the six public priority values in the public provider. No intermediate parallel arrays or opaque table handle.

## 2. Process

process.ts owns the public calls and events. In process/values.ts retain the public records, range checks and warning options. Use process/environment.ts for the distinction between an inherited environment and a supplied map, including an empty one. Validate before changing any name or value. Read arguments and the executable from the actual invocation. The program executor owns its exit code, listeners, monotonic clock and identity. Keep exit, abort and credential changes restricted to the first thread of the main program.

Use one processNumber selector for self and parent. Use identityNumber for real or effective user or group. Resolve account names before changing credentials. Preserve supplementary group order and apply a whole list once. Use the OS for actual credentials, mask, priority, resource observations and signal delivery. Update the executor environment as specified in §19. Never infer ownership of a process from its numeric id alone.

Use common:process/observations for CPU, usage, age and memory. Use common:process/procfs for Linux counters, the current file reader for bytes, and common:process/memory for controller selection. Read only the required files and take a single scale observation for a calculation. Convert only a missing optional file to absence. Propagate a malformed reading, permission failure and overflow. Combine the visible hierarchy, address space cap and system availability. Only unbounded constrained memory becomes zero. Expose measured RSS independently of unavailable runtime allocation fields. Obtain the actual per-thread or process CPU counters as requested.

## 3. Operating system

os.ts builds the public values in os/values.ts. Select fields from one kernelSnapshot in the order system, node, release, version and machine. Keep target architecture separate. Obtain the account fallback for HOME from the same account query as userInfo. Honor an explicit empty HOME. Keep temporary directory precedence and the root slash. Resolve a missing pid to zero only in the overload that omits it. Validate a priority before changing it.

In common:process/machine read Linux uptime, loads, memory and CPU files through the same byte reader as process. Use the shared procfs and CPU interpreters. Demand a direct observation on systems without the Linux files. Use common:process/snapshots for CPU, account and interface values. Validate owner indices, families and counter counts before exposing any part of an observation. Sort names once for the public view and preserve the host order within each interface.

## 4. Terminal

tty.ts exports the public stream classes from process/streams.ts. isatty and all standard stream predicates use a single terminal query. A valid terminal may have no window size. Read both dimensions from one observation. Keep ANSI formatting, color policy and resize comparison in process/native.ts. Register event subscriptions through process/events.ts and the common event owner. Keep text decoder state on each input handle with common:text/utf8. Decode across byte boundaries, finish once on EOF and never close a borrowed standard descriptor. Use the shared endpoint for actual input, output and readiness. Keep partial write responsibility with the byte operation. Report stream errors once and rethrow the same error.

## 5. Verification

Check empty variables, invalid names, a worker trying to exit, an exit status change in a listener, identity selector order, an unbounded limit versus zero headroom, malformed counters, command names containing a closing parenthesis, signal aliases on Linux and Darwin, sparse CPU numbers, ordered interfaces, pipes, resize, split UTF-8 and final decoding. Group the compile. Run public cases with the full library verification. The OS, executor, worker adoption and endpoint contracts remain open until their owners supply the actual implementation.

## 6. Package boundaries and process observations

Common may import the selected platform directly. Platform records contain only the values crossing that boundary and never import common. In particular, place the launch input and result, account, interface and CPU data records in the platform contract. In common:process/snapshots validate complete records before publishing them. Build Linux pages in common. Only non-procfs systems request a host CPU page. Public types stay with the public modules.

Use common:process/files for kernel text acquisition through platform:fs.readBytes. Read memory controller counters there from common:process/memory without a caller-supplied reader. In common:process/procfs check unsigned decimal fields, scales, units and products. Read start ticks before uptime. Compare the address space cap with virtual size, the controller ceiling with its own usage and the remaining headroom with available physical memory. A missing optional counter is distinct from a denied read. Keep the four runtime allocation counters separate from residency.

common:process/status gives the event loop and process.ts the same nominal exit cell through `slot(executor, make)`. Get and set the nullable value under a short lock. Never retain the lock while calling listeners. Require the program thread by the checked call effects of exit, abort and the credential operations. Within that thread reject a worker process by its verified worker identity. The host can start the program on a thread other than its initial OS thread. Send standard endpoints to the stream owner directly. Use the common incremental decoder once for each stdin handle. Synchronous output must finish each partial write and wait on a blocked descriptor without spinning.

## 7. Child processes

In child_process/options.ts and bindings.ts validate user options, select shell and command, and construct one launch plan. Keep an explicit empty environment distinct from inheritance. Strip reserved worker declarations in either case. Preserve PATH search order, including an empty component. A launch takes ownership of its plan once. A failure to start carries an error without a fabricated pid or live pipe. Keep the exact process identity on success. The OS owns executable resolution against the supplied path, opening, launch and reaping.

In common:process/arguments validate strings and environment entries. In common:process/child and pump keep the live channels, byte limits, first failure, timeout and final status together. Use common:process/launch to bind the raw endpoint operations, monotonic clock, process wait, native signal and reap. In common:process/launch share one launch with its mutable child through a short lock. A stream transfer consumes exactly its pipe bit. Releasing the launch retires every pipe still held. Wait for exit independently of draining stdout and stderr. Await readiness outside guards and cancel the corresponding subscription on close. For synchronous collection wait for the requested mask with the remaining deadline. A timeout returns zero readiness only after an actual poll. Retry interruptions as required in §14. Reap once and record either the exit code or the negated signal number. Never direct a late signal at a recycled pid.

## 8. Child verification

Cover the empty environment, reserved names, embedded zeros, empty PATH segments, startup failure, an unavailable stream, early stdin close, simultaneous large input and output, independent limits, a blocked writer, expiry during drain, exit before EOF, a signal after reap, transfer followed by release, cancellation and a second collection. Check the shared and public paths together at the group gate.

## 9. Private package edges

Only common imports platform. Keep current process and credential policy in common:process/current, exit state in status, standard streams and blocking writes in terminal, worker adoption in greeting, system selection and environment queries in context, and OS queries in machine. Give child_process/system.ts only the public stream adaptation of the common launch. Import the common functions directly in public modules. All demands name the binding in the common consumer. Keep the public error and event surface above this edge. Check both public providers for imports that bypass common.

## 10. Readiness, terminal modes and termination

Use common:stream/port.standardStream for standard input and output, and pipeStream for a transferred child endpoint. Close an unread stream through the same stream owner. In common:process/terminal keep decoder state on the input handle. For synchronous output use a short adoption of the standard descriptor, retry a partial write, wait after zero progress and always release the adoption. stdin raw mode has a single host operation. A null argument reads the current state. A change preserves enough native information to restore the previous state on disable and exit.

Use one platform:io.waitReady for synchronous waits. Supply parallel slices of live endpoints and write directions, and a signed millisecond timeout. Reject inconsistent lengths. Return the ready indices including hangup and errors. A negative duration means indefinite, zero means poll. Retry an interrupted wait under the original deadline, including a zero-duration poll. Return an empty result only after a completed observation of the set. For a child include its exit notification endpoint alongside the still-owned pipes. The notification remains ready until reap. Read status separately through the live process handle. Never infer exit from a pipe closing. Async subscriptions use the same endpoints with ready. Cancelling a subscription must release its wait.

In common:process/signals hold one native subscription per signal with a count of live tickets in the executor. Register before publishing the listener. Release on failed installation, ticket removal and executor termination. Last release wakes an outstanding wait and retires the old reader before reuse. Deliver through the event owner outside the lock. In status keep explicit termination separate from ordinary before-exit. Guard recursive exit, publish the code, drain the exit listeners once and read back the final code before native termination. Leave listener and warning policy in the shared event owner.

## 11. Worker greeting

In common:process/greeting reject missing or malformed parent and channel numbers before asking for a verified launch endpoint. The host validates both the parent and peer against the declared parent and a real launch, protects the adopted endpoint from inheritance and couples its lifetime to the parent. Reject an unrelated descriptor without closing it. Remove the two reserved names before publishing a valid greeting. Keep the verified worker id stable in the executor and let only the first take transfer the endpoint. Filter the two names from child environments. Only a worker launch adds a fresh declaration through the actual host channel transfer. Check both a foreign thread denied by the call effects and a worker process denied by its greeting.

Check a wait on a lone full pipe, exit while a grandchild keeps stdout open, a timer interrupted by signal delivery, subscription replacement while waiting, recursive exit and the parent identity cases in the common design.

## 12. Launch data and completion

Define the plain Plan and Launch in platform:child_process/system. Plan has file, args, cwd, path, environment, stdin, stdout, stderr, detached and channel. The launch plan always carries the selected environment, including an explicitly empty array. The optional channel transfers a fresh worker link. A successful Launch carries a handle, pid, exit readiness endpoint, optional input, output and error endpoints and no problem. A launch error carries just the problem. Never publish a mixed result. The host keeps an unreaped process until it has been collected, even if the caller releases the last local handle.

Use common:process/operations for the concrete ChildIO binding of the launch, with exactly one kernel wait for a given mask. Use common:process/launch for plan construction, validation, publication and the shared child. Keep a synchronous child private to its caller throughout collection. Share asynchronous state through one owner. Do not hold a lock while registering readiness or waiting for a result. Ref and unref affect the executor's live interest in the exit endpoint, including a pending wait. Do not create a timer for liveness. A late reference change after completion is inert. Keep actual I/O errors distinct from timeout, startup failure and output overflow. A failed collector releases its remaining pipes. A cancelled wait releases its subscription. Submitting work must not start a second independent exit monitor for an exec request.

## 13. Minimum observations

Linux gets its page size and clock frequency together in common:process/auxiliary. Read /proc/self/auxv once per executor through common:fs/files. Accept the one native word layout that has complete tag and value pairs, a terminal AT_NULL and unique positive AT_PAGESZ and AT_CLKTCK. Check the ELF program header entry size against the word width. Consume neither pointer values nor data they name. Store only the two validated scales. Darwin never reads this file.

Use one resourceNumbers request with a thread selector. Return user and system microseconds and, for the process, the fourteen remaining resource fields in public order. The thread query does not invent process counters. A terminal query returns null only for a nonterminal. A present result may lack a window size. Zero dimensions are valid. Keep the full process title, initially the invocation name, in common:process/current. Reject embedded zero bytes before changing it. Setting a kernel thread name does not implement a visible process title. Keep native publication and unavailable allocator counters on the host list. Never synthesize a measurement.

Use one Darwin task snapshot for real start time and virtual and resident bytes. Read the boot epoch, physical memory capacity and scaled load averages from a single typed system query family, one selected observation per call. Keep free, inactive and purgeable pages and their byte scale together in the VM observation. Use free pages for freemem and include reclaimable pages for availableMemory. Validate unit scales, sums and products, then compare with process headroom. Use the existing realtime clock to subtract the observed epoch in common. Keep the Linux memory and load paths independent.

Test both word widths and byte orders, a truncated or ambiguous auxiliary vector, the two CPU scopes, absence of a window on a terminal, a zero window, an empty and an invalid title, malformed Darwin scales and memory overflow.

## 14. Native memory surface and interrupted polls

Expose memoryUsage.rss() through a non-callable static member on the native providers. Omit the full memoryUsage() operation and its allocator result until the runtime measures the required fields. Reject a call during checking. Do not emit a runtime stub, reuse resident bytes as heap data or substitute zero counters. Keep the native title value separate from OS title publication.

For waitReady verify an interrupted zero poll followed by immediate readiness, a finite wait interrupted until the deadline, a final interrupted poll and a truly empty completed poll. Retry with remaining time, including zero, until the endpoint set has actually been observed. An interrupted indefinite wait remains indefinite. A repeated interruption never starts a fresh timeout.

## 15. Operating system records

Use common:process/cpu for Linux. Preserve the order of processor blocks, index stat rows once by processor number and ignore the aggregate. Intersect the two observations. Validate the number of each processor, reject duplicate ids in either source, read the first six counters as unsigned values, omit iowait, and scale by the positive auxiliary clock frequency. Use the Darwin processor observation directly. Both return a list of CpuSample records with one model, MHz and five times. No parallel model or speed arrays.

In common:process/snapshots validate each observation. Use one account lookup by number for userInfo, home and the account name used in group initialization. Read the effective user for the current account. For network interfaces require unique names, an in-range owner and a matching address family and scope. Publish the names and rows together. Do not change the order within a name.

In common:process/machine read the target architecture separately from the kernel machine name, normalize known target spellings once and query the active CPU allowance. Keep the documented minimum of one on a failed parallelism estimate. Use one priority operation. A missing value reads priority and a supplied value sets it without an additional read. Reject an invalid value before entering the host. Preserve negative priorities. Use only the existing system selector, Linux observations and Darwin queries from §13.

## 16. Worker frames

worker_threads.ts exposes the worker, channel, port and broadcast operations. worker_threads/options.ts validates the public launch options. worker_threads/worker.ts uses the regular child launch, supplies an inherited channel only for a worker, and closes the local child end on success or failure. Strip reserved names in common. Retain the verified greeting across parentPort and workerData queries. Read the initial frame once, synchronously through waitReady, allowing an empty initial value. Monitor exit, forward events on the program executor and release the parent port after draining available data. A worker reference controls the child's exit interest. Keep the documented rejection of unsupported isolate options.

Use common:process/frames for the existing byte protocol. Tag zero denotes absent initial data, one UTF-8 text, two bytes. Follow with an unsigned four-byte little-endian payload length. Without transferred rights the payload follows immediately. With rights the first is the transferred endpoint. Before the payload write the saved input length and bytes, unsent output length and bytes, count of additional rights, then their four-byte offsets. Use the same little-endian word for all counts and offsets. An input right uses the maximum word before any output offset. Output offsets are nondecreasing positions strictly inside the unsent range. Several rights can share a position. Preserve the partial input except for a frame already being delivered. Preserve only the unsent tail of each queued write. Check every sum and range before slicing, extending or reading. Reject a malformed or incomplete frame and close unclaimed endpoints. Consume no byte of the following frame. Validate a text frame before dispatch.

## 17. Worker endpoints

The only extra host operations are creation of a connected endpoint pair and sending and receiving endpoint rights alongside bytes. Ordinary writes, close, liveness and waits reuse platform:io. A partial successful send transfers its attached rights exactly once. A retry retains every right. Host-specific ancillary transport limits and receipt requirements stay at the host. A receiver may get rights only with the first byte of the frame. No descriptor number escapes to the library.

In common:process/ports one owner holds the endpoint, partial frame, current message, pending writes and one active reader and writer. Never run callbacks, stop functions or waits under a guard. Acquire the destination only after rejecting self-transfer. Validate and stage a transfer before sender retirement. An error before acceptance leaves the old source usable. After acceptance mark it retired, detach its waits without closing the transferred endpoint and end its old listeners. Preserve rights on a zero write. A transferred port resumes any pending output once. Consume the transferred endpoint once per frame and reuse the same received identity for listeners on that frame. Reject a second adoption or delivery from a retired registration. Release unread and unsent rights on ordinary close and emit close at most once.

In common:process/rooms use an executor slot for the parent port, initial value and local broadcast membership. Keep ordered peers with matching names. Exclude the sender, closed readers and readers that have not started. Take a snapshot before posting and release both ports on departure. Use the same frame and channel implementation for broadcasts. The public wrapper in worker_threads/ports.ts supplies only dispatch and user-facing error translation. Use ordinary task calls when closing the source ends the work. Use the private task stop right only where transfer leaves an endpoint live and must retire a wait independently.

## 18. Worker verification

Exercise partial headers, multiple frames in a single stream, non-UTF-8 text, empty bytes versus absent data, partial sends with rights, an interrupted retry, self-transfer, a failed transfer, nested rights at one offset, unread incoming prefixes, pending output, close during delivery, repeated parent queries, early worker exit, cancellation, a second subscription and a disabled broadcast reader. Exercise a child retaining its channel after transfer while the sender retires its old wait. Run the shared check on each complete module. Bulk verification follows writing.

## 19. Executor environment

The platform captures the environment once at program start and supplies the raw name=value entries through environment(). In common:process/context initialize one nominal slot from that snapshot. Split at the first equals sign. Keep empty values and later equals signs, preserve the first value of duplicate names in system order, and ignore entries without a name or separator. Keep names, reads, updates, deletion and ordered snapshots under the same short guard. Validate the inputs before any change. Removing a missing key has no effect. External native code reading the OS environment does not see subsequent Tsonic changes.

A worker starts with a copy of its parent's selected environment or its own explicit one. In common:process/launch choose the current snapshot only if no environment is supplied. Always submit a complete array, selecting PATH from that same array, retaining an empty PATH and using the fallback only when absent. Filter both reserved worker entries in one place. Bind the real inherited channel at launch. Clear reserved entries from the executor on verified adoption. Never mutate the operating system environment.

Check duplicate keys, empty and absent keys, embedded equals signs, replacement order, deletion and reinsertion, an explicitly empty child environment, an overridden PATH, worker isolation and unchanged host state. Check that launch and worker code no longer enumerate host variables separately.

## 20. Machine query

MachineQuery is a closed union of the three empty nominal classes
ReadCapacity, ReadBootTime and ReadLoad. Pass a value of the selected
class. Each result has its own nonempty field set, Capacity, BootTime
or Load. Check the matching arm before reading it. Use the same
alternatives at the Rust service boundary. Check all three requests and
the refusal of a mismatched result.

### Signal delivery on Rust

A listener can receive one wake for several signals. Each signal number
uses its own pipe. The next subscription drains old bytes first. A
handler already running when the last listener leaves can still write
after that drain. For example, a new SIGINT listener can wake once for
a SIGINT that arrived before it subscribed. That write cannot wake a
SIGTERM listener. Closing a subscription restores the former disposition
after the last read claim retires. Until then a second registration can
fail with EBUSY. If restoration fails the slot stays reserved.
