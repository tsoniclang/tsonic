# Rust suppliers for platform contracts

## Text units

In `src/text.ts`, pair each native text declaration with a private
ordinary function for mandatory evaluation. Count UTF-8 bytes.
Walk scalars in the private functions. At runtime check the endpoints
without scanning the prefix. Follow the [text boundary contract](../../../../docs/language/BOUNDARIES.md#text-operations-during-evaluation)
for valid ranges, absence and both fault texts.

Use `Text::range` for slicing and `char::from_u32` for construction.
Translate `None` to the appropriate `Failure` at the native operation.

## 1. Admission

Read the selected module and checked signature against its row in
`common/contracts`. Only production users or a compiler provision can
introduce a row. Each exported function has that row's exact name,
parameter modes, generic constraints, escaping behavior, thread, failure
and result. Keep helpers private. Plain types belong with their operation.
Use one Rust supplier for the language and for its host library. A native
Rust program calls it directly. No host table, serialization, common
dependency or scheduler participates in that call.

Use Tsonic with described safe Rust calls. Resolve the standard library
first. A crate that links C or assembly needs the core decision for the
particular use, including its resolved dependencies. Record an unavailable
operation at the boundary. Never substitute a different observation,
fabricate a value, add an unchecked cast or discard an error to close a
row. Compiler-owned execution operations belong with their runtime.

For the identity operation of an allocation handle, compare the two
allocation pointers with `ptr_eq`. Implement `PartialEq` without bounds
on the header or payload. Neither value is inspected by this operation.

## 2. Numeric values, time and diagnostics

Use `std::primitive::f64` operations in `src/math.ts`. Preserve argument
order for atan2, signed zeros, infinities and NaNs. Use ln, ln_1p and
exp_m1 directly. No policy for Math belongs here.

Bind `src/clock.ts` to the Rust clock in `src/native/clock.rs`.
Read wall time with SystemTime on either side of UNIX_EPOCH. Apply the
sign to the full nanosecond magnitude before checking the int64 range,
including its negative endpoint. Measure elapsed time from one shared
Instant origin initialized before the first interval reading. Use the
same origin on all threads and for every deadline. The absolute origin
of a monotonic interval is private. Preserve the overflow failure.
Check both signs, the signed limits and a pair of elapsed readings.

In `src/diagnostics.ts` use the executing target's forced backtrace.
Return the complete native display text as a single string. Formatting
and placement in a console record belong to the caller. Do not send a
stack query to a different process or a service.

For a restored failure, expose its stored kind and native code through
the same fault operation as local I/O. Return numeric codes and names
separately. An absent detail stays absent. Classify only local I/O here.

## 3. Program and process

`src/system/host.ts` declares a total boolean with the
`target.linux` role. Only read imports used by the selected system.
A local name cannot select a branch. Test an imported alias on both
systems and an unrelated function named linux. `src/system/context.ts`
reads the current directory when asked and the original environment
once at program start. Preserve OS order, duplicates, empty values and
equals signs within values. Reject invalid text. Never mutate the OS
environment. Parent adoption belongs to the endpoint protocol.

`src/process.ts` reads the OS argument vector including the invocation
name. Preserve the argument conversion used by Rust programs. Read the
executable path independently and require valid UTF-8. Use the system
directory change and the two distinct process termination operations.
Observe the current parent at the call. Select credentials by user/group
and real/effective. Keep group order. Use account lookup for names.
Each change uses the exact matching kernel operation. Check signal zero
as an existence observation. Observe the file mask as in §S1.

Resources contains signed user and system CPU microseconds and the
fourteen remaining signed counters in public order for a process. Use
null for the latter on a thread reading. Normalize peak RSS to KiB once.
TaskInfo holds start epoch microseconds, virtual bytes and resident bytes
from the same Darwin observation. A finite address limit is in bytes.
In `src/process/native.ts` a nonterminal is absent. A terminal can have
an unknown size. Preserve and restore the original input modes.

## 4. OS observations

In `src/os.ts` return the Rust architecture spelling. Common normalizes
the program name once. Propagate
failure of the available CPU count. Take all five kernel names from one
uname observation. Read or set scheduling priority as requested.

Use plain records for the checked query alternatives Capacity, BootTime
and Load. A load observation includes the common scale. VmPages retains
the actual page size. Common owns each conversion, the Linux kernel
file readers and the choice of observation. Return account fields in one
lookup and per-processor times in milliseconds. Interfaces holds a name
list and rows referencing it by index, with the original netmask, link
address, loopback bit and optional IPv6 scope. No sorting in the supplier.

## 5. Checks

Check each complete group with the shared compiler. Resolve descriptions
and compare all selected signatures at the target build. Check negative
zero, non-finite results, small log1p and expm1, both clock endpoints,
negative fractional time and a monotonic pair. Compare argument zero
and executable independently, repeated environment keys, embedded equals,
invalid paths, CPU allowance, process and thread counters, terminal size
absence and restoration, both system query paths and IPv6 scope against
the host. A missing binding remains a failed check.

## 6. Files and open owners

`src/fs.ts` owns the typed filesystem operations. A path operation uses
the supplied path once. Use std::fs for metadata (follow or link), link
target, file and empty directory removal, hard link, single rename and
anchored remove_dir_all on the supported Unix systems. No retry by
copying. Use the Unix standard extensions for symlink, chown or lchown,
directory mode and file permissions. A value of -1 in an owner field denotes the
unchanged component. Use the open file directly for stat, mode, truncate
and sync. Do not reopen it by path.

Preserve the exact eight words of metadata including signed seconds and
device and inode bits. Directory listing acquires the OS entry name
and its type from the same entry. Use 1, 2, 4, 6, 8, 10 and 12 for
FIFO, character device, directory, block device, file, link and socket.
Use zero for other file kinds. Reject invalid UTF-8 before returning a
link or a listing. Move parallel names and kinds out together.

A system permissions query needs OS access, including ACLs. Setting both
file times uses one OS operation with the caller's follow flag, preserving
each seconds and nanoseconds pair. For either current-time sentinel
sample once at millisecond resolution before applying both times. Keep
the exact filesystem count and type words. No substitute using owner bits,
a reopened file, a metadata test or a recursive walk by path.

Configure OpenOptions from independent read, write, create, truncate,
append, exclusive and synchronized bits. Apply the requested mode at
creation, before umask. Only the synchronized case needs O_SYNC.
Move the resulting file directly into its endpoint. Failures leave no
published endpoint. Keep the std::io::Error on the error path.

## 7. Endpoint lifetime

See [endpoint lifetime, checks and roles](descriptors.md#7-endpoint-lifetime) for §§7–9.

## 10. Executor roles and system calls

The executor reserves storage through `platform:loop`. Common owns
typed initialization, recursive creation checks and the waiting time
reported by `common:tasks`. Common owns alarms,
including zero-delay turns, cancellation and liveness.
`diagnostics.stack` selects Rust's own display as in §2. Use the
ordinary runtime facts, including later failure and cancellation
for each task. Verify identical behavior with renamed declarations.

The native `Executor` in `src/native/loop.rs` may clone its existing
`Rc` to retain the caller's slot table across a Rust suspension. Every
reference sees the same entries on the same thread. The source owner
remains noncopyable. Only the driver closes it, once, after retirement.
A reservation of a thread or an executor publishes one cleanup job that
takes the executor as its one input. Closing an executor passes that
executor to each job after it refuses new initializations. The end of a
thread passes a new unused executor, which a job of a thread never reads.
Check that a native clone sees a slot published through the original
and that a single close retires that slot once.

Each reserve overload derives the key from the closed allocation type.
Only the private binding takes a numeric key. Check the typed cell for
vacancy before publication in any scope.
The native process table checks the Rust type of every published
allocation under its language type key. It accepts only Send + Sync
process roots. Keep local entries inside the actual thread or executor
table. Hold the reserved typed cell until publication or rollback. Never
recover an allocation by casting an untyped pointer. Retire detached
jobs once in reverse order after releasing the table borrow.

Lock.enter returns a Grant borrowing that exact Lock. The grant alone
holds the standard mutex guard. The lock has no stored grant. Move the
guard into the condition wait and restore it before returning, including
poison recovery. Keep the holder marker clear while unlocked. A failed
identity check retains the guard. Before taking the guard, resolve the
lock identity under its grant. Reuse an installed number even when the
process sequence has reached its last value. If no new number remains,
return a failure without changing the grant or enrolling the waiter.
Only Drop releases the acquisition, on the acquiring thread. When the
guard is present, clear the holder under the lock and set the option
to None in place. Avoid moving the guard out to end it. Mark the drop
method inline across the provider crate boundary.

For the scalar credential queries call the matching libc getuid,
geteuid, getgid or getegid from a safe Tsonic function. Each accepts
no argument, accesses no user memory, has no failure result and
returns the current numeric identity. Check all four choices against
the calling process. Restrict each unsafe acknowledgement to that call.
Read other system data only through checked declarations. No hand-coded
native package or unreviewed pointer conversion.

## 11F. Opening files and observing paths

In src/fs.ts give OpenOptions the seven bits of the fs contract, in
order read, write, create, truncate, append, create_new and O_SYNC.
Set the creation mode before open. Move the resulting File into one
Endpoint as in §9. Hold one lease for each File operation. Share the
metadata conversion of §6. Reject a negative truncation length before
conversion. Use set_len, sync_all and set_permissions. For a path use
std::fs::set_permissions with the same Permissions::from_mode.

Use CString for each libc path so an embedded zero fails before entry.
Use access for the exact mode. Use statfs with one mutable result record
and expose only type, block size, blocks, free blocks, available blocks,
files and free files, in that order. Set both times with utimensat at
AT_FDCWD. Use AT_SYMLINK_NOFOLLOW only when changing the link itself.
Validate both pairs. For [0, -1] take one real clock sample shared across
the pair of times, rounded down to a millisecond, even before the epoch.
Keep the initialized two-element timespec array alive until return.

Only the native call needs unsafe. Each pointer is a loan for the call,
including the terminating zero for text. On failure take last_os_error
immediately and throw that native error. Verify §8, access denied, a
missing path, an embedded zero, equal sampled times, a negative second,
invalid fractions, the volume counters and the original OS error number.
The checked descriptions of the Unix extensions and libc record loans
must be available to build these functions.

## 11. Clock, credentials, process signals and limits

Use `libc` from rust-lang for the individual OS operations below.
Use part 6A of the Rust writer. Keep each unsafe acknowledgement
inside the typed function with its exact arguments. No pointer is
retained. On the documented failure return capture last_os_error
immediately and throw that native error. Preserve kind and number.

* kill takes an exact pid and signal including zero. Return true on
  success. A failed call is an error. Keep user validation in common.
* setuid, seteuid, setgid and setegid each receive one numeric identity.
  Keep real and effective changes separate. Check the result of each.
* getgroups with capacity zero reports the count. Supply an initialized
  mutable gid range of the checked count on the second call. Never
  expose unwritten entries. A smaller result shrinks the list. A
  concurrent growth can fail. setgroups reads the whole ordered vector
  once. initgroups reads a live CString and the supplied extra group.
* getrlimit reads the address-space limit into one initialized rlimit.
  Infinity gives null. Reject a finite value outside the signed range.
* A priority read clears the calling thread's errno immediately before
  getpriority. A result of -1 fails only with nonzero errno. A change
  calls setpriority once. Never read the priority back to infer success.
* Use the file mask operations and Darwin restriction of §S1.

Check both identities, zero groups, concurrent group changes, a missing
process, a permission error, negative priority, a finite zero limit,
infinity and overflow. Observe clock behavior under §5. Run credential,
signal and mask changes only in isolated child processes.

## 12. Transfers

See [transfers and borrowed descriptors](descriptors.md#12-transfers) for §§12 and 15.

## N1. Network records and name service

Use the data of libs/common/design/LLD-network.md §6.3 in src/network/types.ts.
The platform has no dependency on common. Keep the representation in
one place per selected supplier. The immutable options carry no policy.
Packet carries its sender and the count written into the caller’s byte slice.

Share one conversion between name service and sockets. Form a zeroed
sockaddr_in or sockaddr_in6 for a numeric host. Use the Rust IP parsers
and formatters. Keep the port and address bytes in network order, the
IPv6 scope in host order. A Unix address uses the offset of sun_path
plus the actual UTF-8 byte count and a terminator for a filesystem path.
Preserve every byte of a Linux abstract name including its leading zero.
Reject oversized names, embedded path zeros, unsupported families and
invalid UTF-8. An unnamed Unix socket has empty text. Set the Darwin
length fields. Use the native field types and sizes for the selected OS.

Restrict record loans to the call. An output address has initialized
sockaddr_storage capacity and a mutable length initialized to that
capacity. Check the reported length and family before projecting the
matching record. A short Unix result exposes only the returned path
bytes. Never publish native storage, pointers, padding or a borrowed name.

In address.ts call if_nametoindex for a named scope. Build CStrings
for the host and decimal port. Translate 0, 4, 6 to the system families
and 8, 16, 32 to AI_V4MAPPED, AI_ALL, AI_ADDRCONFIG. Set the socket
kind and AI_NUMERICSERV. Walk getaddrinfo results in order, copying
each address during the loan. Release the entire successful list once
in finally, even on conversion failure. For getnameinfo require the host
name and allow the system service or decimal fallback. Decode both
bounded zero-terminated results before returning. Keep resolver codes
separate from errno. Capture last_os_error immediately on EAI_SYSTEM
or a failed interface query. Common owns blocking and name policy.

Check both families, a named zone, scopes on reply, the three hint bits,
reverse lookup without a name, an unknown service, a zero-length local
address, maximum abstract and pathname lengths and failing conversion
halfway through a list. The checked Rust writer needs the linked record
and bounded variant loan facts, including the OS-specific layout.

## N2. Sockets and options

In src/network/socket.ts create the requested stream or datagram, and
accept into a fresh owner. Linux uses SOCK_NONBLOCK and SOCK_CLOEXEC
on creation and accept4. On Darwin set close-on-exec and nonblocking
before publication and suppress SIGPIPE on the socket. Move each fresh
descriptor into a File immediately. On setup failure Rust drops the
File. Never adopt an observed descriptor. Use §9 leases throughout a
call, including conversion of a returned value and option sequences.
No target wait, task or private identity table belongs here.

Bind, listen and shut down writing directly. Accept returns null on
would-block. Stream connect returns false only for pending connection
and true on immediate success. After readiness read SO_ERROR once.
Throw its value as the original I/O error. A datagram sets a peer by
connect or clears it with AF_UNSPEC. Read local or peer name with N1.
Receive one packet into the caller’s nonempty mutable slice via one
recvmsg iovec. Check MSG_TRUNC and the count before returning the
sender and count, including an empty payload. Reject truncation. Send exactly the data
slice with or without a destination and fail a short successful count.
Return null on receive or false on send only for would-block. All other
errors preserve the native cause. Common owns retries and waiting.

Use typed options in options.ts. Distinguish address and port reuse,
IPv6-only, TCP no-delay, reset by enabled zero linger, keepalive with
idle delay in whole seconds, broadcast, send and receive capacity.
Read the actual kernel capacity. Choose IPv4 or IPv6 for hop limits,
multicast loopback and membership from the socket family. Use the
IPv4 local address or IPv6 interface scope for group membership. Never
silently substitute the default for a requested specific interface.
Check option lengths and integer ranges. Retain no pointers.

Check connect in both completion modes including refused connections,
read after half-close, empty accept, descriptor retirement, failed setup,
peer disconnect, empty and maximum packets, short writes, both buffer
directions, multicast families and rejected interface selectors. The
writer must select the platform-specific declarations before linking.

## 13. Resource and time observations

Use the declared program thread requirement for process changes.
Common checks the worker identity. Use one getrusage for all process
counters.
Select RUSAGE_THREAD for Linux threads. Darwin uses thread_info on
the current pthread's borrowed Mach thread port. Keep the validated
foreign count in integer units. No acquired send right. Read Darwin
start and sizes from one zero-initialized proc_taskallinfo with the
exact output size. Check all scale operations and signed conversions.
Reject unavailable Darwin-only queries on Linux. Resolve OS-specific
items only in their selected compile-time branches.

Use uname on an initialized native record. Read each bounded name
through its first zero and validate UTF-8. For systemQuery on Darwin
use sysctlbyname with one typed value for hw.memsize or kern.boottime.
Check the exact returned byte size. Read load averages as in §S1. Decode no fixed host fields by guessed byte offsets.

In date.ts convert signed milliseconds to floor seconds. For an instant
use the host's reentrant local time conversion with one initialized
record. Use its actual offset and its abbreviation for that instant.
Keep any returned view within its lifetime. Format the zone abbreviation
with a literal prefix. Pass the UTF-8 bytes of _%Z to the new CString constructor
without a terminator. An empty abbreviation differs from an insufficient
buffer. For a wall clock evaluate the possible offsets on either side
of the local transition. Check each by converting the candidate instant
back to the requested wall time. Use the earlier instant for a repeated
time. For an omitted local time use the offset in force before the gap.
Preserve the one calendar policy in common.

Check CPU and task values against the selected OS, including peak RSS
units. Exercise short native records, unrepresentable time fields,
pre-epoch milliseconds, fixed-zone times, half-hour and full-hour
transitions, forward gaps and backward overlaps. Check the chosen
abbreviation as well as the numeric offset.

## N1–N2. Native limits and system selection

Use system/host.linux() for both layouts and system-specific calls.
Select only the live imports for the target. For service output use 32
bytes, the NI_MAXSERV size on Linux and Darwin. The Linux libc crate
does not export that constant. Treat a size error as a failed lookup.

Hold one lease through each option operation. Reuse always enables
SO_REUSEADDR and additionally SO_REUSEPORT when requested. For an enabled
keepalive delay of at least a second, use its whole seconds, one-second
probes and ten attempts. Use TCP_KEEPIDLE on Linux and TCP_KEEPALIVE on
Darwin. Set IPv4 multicast hops and loopback as bytes. Other integer
options take an int. For IPv6 prefer the supplied interface index, use
zero for an absent or unspecified selector, otherwise match the local
address in getifaddrs and obtain the index there. Free that list on all
exits. Distinguish missing interfaces from permission failures.
A packet may fill the supplied buffer exactly. Check that all native record
sizes fit the option or address length before making the call.

## 14. Explicit raw addresses

Use the one opaque nominal runtime type `pointer.Pointer` and its
closed operations `pointer.offset`, `pointer.read`, `pointer.write`,
`pointer.heapAllocate`, `pointer.freeBlock` and `pointer.copyPrefix`.
The three loan bridges remain with common. Check [pointer design
§§2–4](../../../packages/pointers/design/LLD.md) and the exact six rows, including
the conditions of the receiver methods. Reject any missing role or
incompatible identity before generating code. The writer owns the
closed Rust element layout. No allocator callback or container policy
belongs in the writer. Never expose these operations through the host.

For mappedAddress, common checks for zero before the call. Recover the
address with exposed provenance and return the platform's non-null
Pointer<u8>. Use the checked NonNull constructor. No reference or
access to the mapped storage is needed to construct the pointer.

Use the layout of T for displacement and allocation. Check the array
layout before allocation. Preserve pointer provenance, support zero
length and zero-sized elements with a non-dereferenced aligned sentinel,
and keep address operations outside the ordinary safe module tree.
Test address stability, empty ranges, initialized prefix copies, a
failed growth and an aliasing replacement against the cases in §6 of
the pointer design. Check that the handle is neither Send nor Sync.

## W1. Filesystem notifications

Use the ownership described in libs/common/design/LLD.md, Filesystem watch ownership.
In common/src/fs/source.rust.ts the public port owns the one nonblocking notification
descriptor. Keep the registration index behind a mutex in Watch. Hold a
lease on the port throughout a poll. Open every descriptor into a File
immediately. Finish initialization before publishing the port. A failed
setup drops all owners. Never retain a borrowed descriptor.

Index native identifiers and relative paths together. Subscribe to a
directory before walking it. Use a work list for recursive registration
and removal. Skip child links. Descendants report names relative to the
root. Use the supplied basename when the root has no reported name.
Report a name change as rename and data or attribute changes as change.
Reject invalid UTF-8. Treat root loss, malformed records and overflow as
failures. Retiring a known child removes its descendants too.

On Linux open inotify with nonblocking and close-on-exec flags. Register
one root plus subdirectories for recursion. Add a newly arrived subtree
and detach a departed one. For a single reader, start read with one
event header. On EINVAL increase capacity by exactly one header up to
the header plus NAME_MAX and its terminator. The first successful buffer
has less than one header left. A second event stays ready in the kernel.
Check the length before reading the name. Ignore only notifications of
already withdrawn registrations. Return null on would-block.

On Darwin open kqueue close-on-exec. Keep each EVFILT_VNODE file open
with O_EVTONLY for the lifetime of its registration. Register directories
and the observed files. Ask kevent for one event at zero timeout.
Reconcile the direct children of a changed directory by name and file
identity. Keep unchanged registrations. Descend only for recursive
watches. A directory notification can coalesce changes and carries no
child name. Use the known relative name when unique, otherwise the
directory name. Report revoke, loss of the root and EV_ERROR. Release
the child files when their registrations disappear.

Check both systems with nested additions and removals, simultaneous
changes, a non-ASCII name, an unnamed file change, a moved subtree,
full kernel queue, a waiting close, failed setup and descriptor counts.
Native mutable outputs and system branch selection require compiler
support. No claim of one notification per write.

## P1. Launch, signal and collect one child

Use std::process::Command with the Plan of common/src/process/launch.ts.
Keep the file, arguments, optional cwd, three standard modes, detached
flag and optional worker link. Clear the inherited environment. Install
the supplied entries in order into Command's map. Repeated keys retain
their final value and native enumeration may be sorted. Search with
Command using the resulting PATH. Do not rewrite the environment to
insert a default PATH. The current plan supplies no user or group fields.

Use standard library pipes. Keep only the parent end nonblocking. Move
the opposite end into Stdio. Set the appropriate Command stream
immediately and return only the parent's File. Leave no moved-out
record fields at cleanup. Inherit and null use their Stdio operations.
Only with a channel, duplicate it close-on-exec above descriptors 0 to
3, retain the owner across spawn, and append TSONIC_PARENT_PID and
TSONIC_PARENT_FD for the calling process and descriptor 3. Use a single
[pre_exec](https://doc.rust-lang.org/std/os/unix/process/trait.CommandExt.html#tymethod.pre_exec)
only for detaching or passing a channel. Capture only integer and boolean
values. Call setsid if detached and dup2 for the channel. On failure
return the native I/O error directly. This path must have no allocation,
formatting, lock, Tsonic runtime entry or cleanup after fork. Refuse to
link if the callback conversion cannot establish that property. Close
all local pipe ends on failed spawn. Propagate the original native
failure, including its kind and number, to common. No conversion to
text in this supplier. Launch represents success only. Keep the Handle
on the shared owner. Signal and reap borrow it.

Publish pid, the three optional parent endpoints, an exit endpoint
and a shared Handle only together. On Linux use a pidfd for read
readiness. On Darwin register EVFILT_PROC for NOTE_EXIT on a kqueue.
If the child has already exited before registration, collect it once
and expose a readable EOF port with its saved status. A failure after
a successful launch must transfer responsibility to a reaper before
propagating. Never retry a successful launch.

Keep the child state, monitor setup and file handoff shared by the
local and service launchers in common/child_process/files.ts. Serialize
signaling and waitpid for this child only. The local handle in
common/child_process/system.rust.ts and the service handle in
common/child_process/bridge.ts each own their child's mutex directly. Keep
command setup and the OS monitor in the provider. Pass each environment
entry to the common splitter. During monitor setup let common record early
completion before constructing an EOF port. Common is the sole reaper. Check with WNOHANG before a
signal, save early status and never send after retirement. Keep the
kernel child identity until collection. Return false on absence, raise
other errors. Retry EINTR. Publish the actual exit code or the negative
signal once. On last drop of an unreaped owner transfer its pid to a
detached waiter. If creation of that thread fails, collect synchronously.
No per-child thread on the ordinary path. No private executor.

Check missing and denied executables, cwd and path order, duplicates,
null bytes, each stream mode, session separation, channel inheritance,
exit before registration, concurrent signal and collection, abandonment,
pipe and monitor exhaustion and collection after an exit signal.
The writer needs target-only imports and the direct native error return.

## P2. Local worker channels and rights

Use UnixStream.pair in worker_threads/native.ts. Destructure the entire
pair into two owners before moving either one. Set each nonblocking
with set_nonblocking(true). Both owners start close-on-exec. Move each
through OwnedFd into File and then once into its endpoint under §9.
No duplicate, raw adoption or partial tuple survives. Both ends close
on failed setup. The borrowed descriptor passed in an SCM_RIGHTS message
has a different lifetime. Keep its actual owner live through sendmsg.
Packet contains count and handles. Common owns framing, the sent
offset and the right to transfer each endpoint.

A sendmsg uses one iovec over the given byte slice. Acquire a lease on
the port and on every endpoint in order before constructing SCM_RIGHTS.
Keep those leases alive through return. Reject rights without payload.
Use the system CMSG_LEN for the header length and CMSG_SPACE for the
aligned, initialized control area. Copy the exact descriptor array into
CMSG_DATA. A positive count commits the rights once with the first byte.
Retry interruption only before progress. Return zero for would-block and
null for a broken pipe. Suppress SIGPIPE. No service or receipt on the
direct Rust path.

Borrow a nonempty exclusive byte slice for one recvmsg iovec.
Return only the initialized prefix count with the handles. No payload
allocation or copy belongs here. Keep the suffix intact. Use initialized
storage aligned for cmsghdr. Reserve room for 253 descriptors on both hosts. Check every returned length,
header and descriptor boundary before reading. Traverse with the system
[control message operations](https://man7.org/linux/man-pages/man3/cmsg.3.html).
Take ownership of all delivered rights before reporting truncation,
unexpected control data or a later close-on-exec failure. Use
MSG_CMSG_CLOEXEC on Linux and set the flag on Darwin before publication.
Drop all unpublished files on failure. No endpoint escapes until the
packet is complete. Null means would-block. EOF returns zero and no handles.
Check prefix writes on a subslice, an exact fit and an untouched suffix.

No pointer field survives the operation or its backing allocation. The writer must check
the nested, call-local iovec and control loans and distinguish a kernel
read from a kernel write. Check simultaneous payload and rights, partial
send, empty input, interruption, EOF, a retired right, truncated control
data and a failing descriptor setup without leaks.

## S1. OS, account and terminal suppliers

Complete §§3, 4, 11 and 13 with the following operations. Keep native
records, codes and pointers private. Only the common values, endpoints
or a typed native failure reach a caller. Select target-only imports
through system/host.linux(). A Darwin observation on Linux fails.

* Use uname for five bounded names. Read a process priority with errno
  cleared on this thread and capture it immediately on -1. Return the
  requested priority after a successful set. Read the Linux mask from
  the [Umask field](https://man7.org/linux/man-pages/man2/umask.2.html)
  in /proc/self/status. Follow §S1.2 for the lock and macOS behavior.
* Use getpwuid_r for the account and getpwnam_r or getgrnam_r for
  name lookup. Retry ERANGE with a larger live buffer. Reject a null
  result on success as an unknown account. Copy the name, home and
  optional shell before releasing that buffer. Preserve numeric IDs.
* Copy getifaddrs in two passes inside one loan. Index names in first
  observation order and obtain hardware addresses from AF_PACKET on
  Linux or AF_LINK on Darwin. Read only returned bytes after the Darwin
  link name. Validate lengths. Use a second pass for IP rows and masks,
  including a short Darwin mask with implicit zero suffix. Preserve
  loopback, scope and original row order. Free the list in finally.
* Read Darwin hw.memsize and kern.boottime as in §13. Require all
  three getloadavg values. Scale the exact binary values by 2^32,
  checking range and exact conversion. Use the program's one Mach
  host port, initialized once. A consistent snapshot with all three
  free, inactive and purgeable counts needs
  host_statistics64 and page size from sysconf. For processor rows
  check the returned integer count, convert ticks through _SC_CLK_TCK
  to milliseconds and emit zero for the separate IRQ column which
  Darwin includes in other states. Read model and frequency in Hz from
  sysctl, convert speed to MHz. Release the allocated processor array
  on every exit. Retain the one host port for the process lifetime. Do not guess a missing speed.
* Use isatty and TIOCGWINSZ. A nonterminal is absent. A terminal with
  no dimensions has unknown size. Use a single program slot for the
  original stdin termios. Serialize mode changes. Apply cfmakeraw to a
  copy. Save the original only after a successful enable. Restore it on
  disable and shutdown. A failed restore keeps the saved attributes.
* A signal subscription must restore the old disposition on endpoint
  retirement. See §S4 for ownership and delivery.
* In system/context.ts accept only an inherited, open Unix stream
  above the standard streams. Verify the actual parent and its peer
  PID with SO_PEERCRED on Linux or LOCAL_PEERPID on Darwin. Check the
  parent again before committing. A mismatch leaves the descriptor
  untouched. Prevent further inheritance before adopting it once.
  Channel EOF reports loss of the parent. No separate death watch.

Check the five names, priorities including -1, original and changed
masks, present and missing accounts, UTF-8 names, loopback, IPv6
scopes, hardware addresses, CPU and VM units, a pipe, a terminal with
no size, repeated mode changes and restoration. Verify native failures
including failing cleanup.

### N2. Socket module exports

Define bufferSize and setOption directly in network/socket.ts with
the other contract rows. This module acquires and holds the endpoint
lease. options.ts handles the typed option operation on that borrowed
descriptor. It owns the native option sizes, keys and conversions.
The demand check must find all thirteen functions in the contract
module without following re-exports.

## S2. Projected calls in process, files, sockets and workers

Convert ArgsOs, VarsOs and ReadDir explicitly with sequence(). Project
PathBuf via as_path() and OsString via as_os_str() before reading text.
Preserve the selected UTF-8 policy. Give the CString constructor the UTF-8 byte list
without a terminator. Propagate its interior-zero error before the call.

Use the actual target integer widths for mode and address family. On
Linux the input widths are 32 and 16. On Darwin they are 16 and 8.
Only the nine permission bits enter umask. Pass name bytes with a
checked length into the Unix address array without assuming signed
c_char. Type the large bounds at 64 bits before comparison or arithmetic.

Each unsafe arrow acknowledges one projected operation. Keep the control
flow, tests, ownership and cleanup in ordinary source. Use separate
calls to set and restore the Darwin mask with no intervening work.
The [native preparation](child-service.md#preparation-before-spawn)
owns the two post-fork calls and their immediate error checks. A native record or
pointer output stays inside its backing owner's lifetime. Only its
projected use may cross into the next checked call. Copy account and
address data before buffer growth or release. On every exit retire the
resolver, interface or processor allocation in finally. The check of
these loans, platform branches and native throws remains required in
the compiler. A single expression does not itself establish safety.

Check the import graph, projection shapes, long bounds, empty and
non-ASCII input, embedded zeros, targets with distinct alias widths,
group lookups, short worker reads and failed cleanup.

## S3. Initializing native records

Allocate each nominal rlimit, timespec, iovec, membership and linger
value by a single acknowledged std::mem::zeroed call. These C records
contain integers, fixed arrays or nullable raw addresses. All their
zero bit patterns are valid before use. The zeroed pointer fields are
never dereferenced. Fill each required input before calling the system.
For output records consume fields only after success. A timeout of zero
and a zero linger duration are intentional. Keep structural literals
for Tsonic records. Check normalized negative timestamps, empty vectors,
IPv4 and IPv6 memberships, the nonblocking watch timeout and failed
resource queries. Other native classes require their own justification.

## S4. Signal subscriptions

The signal handler lives in `libs/platform/rust/src/native/native.rs`. The signal
functions install and restore a disposition. The C handler can
interrupt any thread. Save and restore errno. Use a checked slot lookup,
an acquire load and one nonblocking one-byte write. Never allocate, lock,
retry, unwind or enter generated code in the handler. Use SA_RESTART,
SA_ONSTACK and a full handler mask. Publish the writer with release
ordering before sigaction. A failed syscall returns its OS error.

In common/process/subscriptions.ts validate 0 < number < 128 before indexing
or calling install. The OS rejects uncatchable numbers. Serialize
registration with a process slot and mutex. In process/signals.ts
open, drain, install and restore the native stream pair on request. Keep
one slot per number. Create a UnixStream pair on first use. Keep both ends
nonblocking, close-on-exec and live until process exit. No write can
reach a recycled descriptor. Reject a second owner with EBUSY.
Clone the reader and drain it on the registering thread under §S4.6.
Only then install. Record ownership only on success.

The endpoint adopts only File. The permanent reader is never offered
as an endpoint. See §S4.1 for subscription retirement.

A full stream already contains a wake. Repeated notifications can coalesce.
A handler entered before restoration can finish after the next drain
and wake a later subscription to the same signal. Check invalid numbers,
two distinct signals, duplicate ownership, last release with a live read,
immediate reuse, concurrent delivery, saturation and restoration failure
in isolated children. Crate projection, endpoint payload binding and
Darwin execution still require integration checks.

### S4.1. Restore at subscription close

Keep the owned Previous in the permanent slot. Its presence means
busy. Start empty and publish only after successful installation.
Return the drained clone through OwnedFd as one owned File. Endpoint
adoption, file(lease) and descriptor access use that same type. Existing
leases keep the File alive through logical close. No lease owns the
disposition or performs a fallible release. Standard numbers stay borrowed.

On the last subscription call process.releaseSignal(number) once from
common after requesting endpoint close, even if close throws. Validate
the number as at registration. Hold the same process guard for restore.
Clear the saved action only on success. Propagate the OS failure with
the slot still busy. Reject an empty slot. Check late release of a
prior read lease after reinstallation, without disturbing the new owner.

### S2.1. Descriptor and account imports

Use the single platform wait in native/descriptor.rs. Convert the row count
to the selected libc nfds_t without truncation. Each
setgroups call takes the slice beginning at zero. Both calls preserve
the empty list. Keep all passwd and group pointer outputs in the
dedicated system/accounts module. Import this module last in process.ts
and os.ts. Only accountNumber and accountDetails need the lookups.
Selection of other operations must not require the private pointer
projections. Verify this in the target reader independently of import
order. Do not invent an account result when projection is unavailable.

### S2.2. Owned CString constructor

Give the Rust CString constructor the UTF-8 bytes of the native string.
Use it for account and group names, file paths, host, service and zone
names and sysctl keys. The constructor takes the owned UTF-8 list. Keep
the resulting CString alive through each native use. An embedded zero
fails before any observation or mutation of the OS.

### S4.2. Resolve the signal module

Import `../native` from process/signals.ts. In src/native.ts, re-export Previous
and bind install and restore from `./native/lib.rs`. Read the crate through
the ordinary Rust reader. Install
takes two int32 values and returns Previous. This opaque owner holds
the exact libc sigaction, including private fields. Store it once in
the process slot. Restore borrows Previous for the call only and passes
a reference to its sole private field. Keep the owner on failure. Both operations may fail
with their native OS error. Neither re-enters Tsonic. The serialized
caller owns the checks and lifetimes of §S4. Expose only the two functions and the opaque
type to rustdoc. Keep the handler private and its bytes unchanged.

Use src/native/lib.rs as the library root of the platform_rust crate. Its
Cargo.toml selects the 2024 edition and libc 0.2. Ship the manifest
and the offline Cargo.lock with the package. The rule on the Tsonic
prepare wrapper states the spawn condition. Check the 61 lines and the approved
digest of src/native/native.rs. No extra native module for signals. Check offline build,
the inventory and selection of install, restore and prepare by the writer.

### S2.3. Operation selection and nullable OS errors

Use explicit system branches for inotify versus kqueue and for
Linux-only control-message sizes and flags. Read raw_os_error once.
Narrow a present code before comparing it with an OS constant.
Absence never identifies a retry, a missing watch, a finished child
or a terminal without dimensions. Propagate the original error in
that case. Apply the rule to files, sockets, workers, child status,
signals, terminals and priorities. Check both platforms separately.

### S2.4. Mutable drain and projected statfs

Take the signal drain slice directly from the mutable byte list on each
read. Keep the count from that same list and end the loan after each
call. Check for a missing raw error code before testing EINTR and
WouldBlock. On both hosts use the projected statfs type for storage
and statfs_ for the operation. The separate type and operation names
follow Rust 6C §4. Preserve OS failure before reading the output.

### S4.3. Process lifetime storage

Use `slot(process, make)` from common:threads. Initialize
one shared value per closed type for the process. Publish only a
successful construction. Serialize initialization across executors.
Do not release that reference on executor exit. A module-level runtime
constructor is invalid. Use a private signal table type and a private
Darwin host type so no other caller can select either slot by accident.
The former owns the mutex and permanent stream ends. In
common/os/host.rust.ts group interface names in encounter order. The
provider reads addresses under the getifaddrs lease and asks for their
group index. The private Darwin host type in that same module keeps one
Mach host port for the VM snapshot and per-processor tick counts. Keep
sysctl for physical memory, boot time, processor model and frequency.
Verify runtime selection and the lifetime across two executors.

#### Process slot bounds

Require both Send and Sync on T. A process slot can outlive
its creator and lend the shared value to another thread. Initialize
synchronously on the winning thread. Reject recursion on that thread
before waiting. Drop a failed attempt and permit a later retry.

### S2.5. Socket address extent and storage

Use sun_path.slice(0).len() for the fixed array extent in both
directions. It comes from the selected libc declaration. Keep the
header separate from the pathname and preserve a full abstract name.
Check the terminator before copying a filesystem name.

Give name lookup and socket calls the same initialized sockaddr_storage
and exact family length. Copy the initialized family record into it
only after checking capacity. Lend that storage through one call. An
IPv6 or Unix address will not fit in a standalone sockaddr. A language
union also has no C address layout. For disconnect use the same storage
with AF_UNSPEC and the size of the empty base record. Keep the existing
status and errno checks. Selection requires a compatible call-only
projection by the reader. No truncated record or unchecked alias.

### S4.4. Safe stream pair and descriptor duplication

Keep the signal slot's UnixStream pair together for the process.
Set both ends nonblocking before publication. Clone the reader with
try_clone. Pass only the writer descriptor to install. Use the
opaque disposition of §S4.2. Read pending bytes up to WouldBlock before installation,
retry EINTR and propagate every other failure. Keep both permanent
ends live, including on restore failure. Convert an owned stream
through OwnedFd to File for the unchanged lease projection. No raw
adoption, fcntl or changes to thread evidence for that work.

For a child pipe destructure both owners. Convert each through OwnedFd
to File without a duplicate. Give the child side to Stdio. Return the
parent side. For the exit marker retain the reader and drop its writer.
Use [channel duplication](child-service.md#channel-duplication) for a
borrowed number. Keep the duplicate above 3 open until spawn returns.
Otherwise dup2(3, 3) would leave close-on-exec set. Keep the ordinary
pipe for child stdio. Its nonblocking parent still needs fcntl where
the standard pipe has no equivalent. Use the same checked owner
conversion on the readable child exit marker. Release all temporary
owners on any failure. Check duplicate ownership, WouldBlock, reuse
and child descriptor 3 with the real standard library.

### S4.5. Safe signal drain

Read a mutable clone of the UnixStream through std::io::Read. Use
the call-only code function from common for a caught Error. Retry
EINTR, return on EAGAIN or EWOULDBLOCK and rethrow the original error
on any other result, including null. Fail on EOF before installation.
Move the drained owner through OwnedFd into File. Keep this entire
path free of raw descriptor calls. The approved handler is unchanged.

### S1.1. Terminal query and teardown

Keep TIOCGWINSZ as a closed ioctl call with a mutable winsize output.
It needs a record address for the whole call, never a promoted integer.
The reader must offer that overload. Check the status before reading
either dimension. Preserve absence separately from a size of zero.

First distinguish a null query from explicit disable. Save the initial
state only after enable succeeds. Use one restore operation for disable
and shutdown. Retry tcsetattr on EINTR and retain the saved record on
failure. An explicit disable propagates the original OS error. The final
slot drop makes one last restoration attempt. It has no caller left to
receive an error. It cannot throw under the failure model. The concurrency contract disallows an
explicit finish obligation in a Mutex. Check the two failure paths
separately, together with repeated enable, query and disable.

### S2.6. Typed address at a native call

Give Pointer<T> its checked pointer.cast operation under language part
14. A read receiver changes only the element type to U extends Plain.
Keep provenance, const restrictions and the original owner. No access
or size proof follows from a cast. Bind pointer.address on a mutable
slice and separately on a read slice for private callers under §P4.5. Do not import common from
platform. No new pointer identity, address arithmetic through integers,
or native helper.

Use the full sockaddr_storage extent for both directions. Its hidden
padding prevents a Plain claim. Supply initialized aligned words for
the two supported 64-bit ABIs. Check size and alignment before taking
the address. Cast that live address to sockaddr at the native call,
pass the exact input length or initialized output capacity and check
the reported length before decoding. Keep the words stationary through
the last access. For a native family record use a checked copy of its
extent. Never read an oversized record through a shorter reference.
Check IPv4, IPv6, Unix, AF_UNSPEC and a too-short output separately.

#### S2.6.1. Address lists and borrowed output

For getaddrinfo and getifaddrs pass a null-initialized optional
Pointer output. The successful head owns the list until the matching
free in finally. Check each current pointer before reading one node.
Read only the confirmed address family and extent. Never retain a
borrow after advancing or free the cursor separately. Read a full
sockaddr header only from storage known to hold one. Pass the live
aligned array address for a name output, including descriptor checks
in system/context. On short or oversized output refuse before access.

### S4.6. Register on the calling thread

The process slot owns the permanent stream pair and saved action.
Slot.open checks availability, initializes on demand and returns a
cloned read stream. No classifier reaches a shared type or its methods.
In the free registration function on the calling thread hold one guard
across open, drain, install and publication. Classify only read errors.
Propagate creation, clone and installation errors unchanged. Save the
previous action after install succeeds. Only the File passes to the
endpoint. Restore as in §S4.1. Check the shared Send and Sync obligations unchanged.

### S2.7. Account records with bounded text

In system/accounts.ts give each lookup a single initialized record
in fixed storage. Pass the element itself by mutable loan and a
null-initialized optional Pointer output of its exact type. On ERANGE
discard the attempt before growing the byte list. On any other error
propagate its code. Reject a null result as missing and a different
address as an invalid reply. Compare against the address of that same
element. Read fields only from the owned record.

Keep the successful buffer live and stationary through all text copies.
For each non-null character address compare it with addresses of bytes
inside the buffer. Never subtract unrelated pointers or dereference
the returned address. At the matching index use CStr.from_bytes_until_nul
on the bounded suffix and require UTF-8. Refuse absence of a terminator,
an outside pointer or missing name or directory. Preserve the existing
null or empty shell rule. Check numeric and named lookup, retry, a
missing account, mismatch and the first and last possible terminator.

### S1.2. File creation mask

In common/process/host.rust.ts use one process mutex with a private payload type for the Tsonic
getter and setter. Hold it from before reading or replacing the mask
through the final restore so a reader cannot lose another Tsonic
caller's update. Linux reads /proc/self/status without mutation.

On macOS a read sets 0077 and immediately restores the previous value.
Foreign code creating a file concurrently can observe 0077. The lock
covers only callers of our getter and setter. The temporary value
excludes group and other permissions but may allow owner bits blocked
by a stricter mask. Keep both calls adjacent with no allocation or
fallible work between them. Check concurrent reads and replacements
in isolation. Check the native macOS operation on that host.

### S2.8. Standard calls and borrowed numbers

Use safe standard functions on actual owners. The shared I/O entry
points also accept borrowed standard descriptors. io.file fails for
that case. A borrowed integer in §15 has no owner to lend as File.
Do not adopt, duplicate, reopen or buffer one to obtain a method.
Keep read, write, pread, pwrite and fstat there. The owned filesystem
entry already uses File.metadata. Keep the direct termios, address,
readiness, signal and process calls where standard methods do not
preserve all flags, status, selector, extent or concurrency rules.
Report each remaining worker use for independent thread evidence.
Check the pair, descriptor flags, ownership and EOF with a child pipe.

#### Account field slices and optional shell

Pass buffer.slice(0) for each of username, home and shell. Keep the
same start address and limit for all three. A missing shell is null.
Check that case before testing an empty string. Return null for either.
Keep all lookup and decoding failures. Check process and account roots
together with a missing, empty and populated shell.

## P3. Service endpoint and lease roots

Use src/bridge/io.ts for the real Endpoint and Lease in src/io.ts.
Give service:io standard(fd), close(port), acquire(port), release(lease),
descriptor(lease), read(port, data, position), write(port, data, position)
and waitReady(ports, writing, milliseconds). Keep the public order, slice
modes, optional positions, one-transfer results and native errors. Supply
the descriptor only from a live lease. The broker keeps the lease to
detach. Never adopt the observed number.

Use host §Typed resource leases. close and release each take one read
input. The service removes the matching slot and generation and waits
for its call loans. close calls the endpoint's logical close. release
requires no second physical call. The service drops the removed Lease
after its retirement entry returns. No extra resource class or identity
map. A late lease end cannot close a recycled descriptor. Check opening,
short transfers, two directions, cross-kind rejection, close under an
outstanding lease and stale release in both service forms. Keep actual
resource bindings and consumer integration open until those checks pass.

## P4. Fresh files for transfer

Open into a File once, under the same flags, creation mode and error
path as §7. Use one inner pair routine that returns two connected File
owners after configuring both. Keep the registered signal reader as
a File until the caller chooses its destination. The ordinary public
entry adopts the result as Endpoint. Only bridge/transfer.ts consumes
a fresh File with into_raw_fd for a C# transfer. Do no fallible work
after that conversion. For a pair prepare both owners first. Never
detach an existing endpoint. Check failed open, failed pair setup,
close-on-exec, order and adoption cleanup. Preserve the existing service
resource path for Mojo and the direct path for Rust. Transfer results
require the checked fixed reply guard in the service.

### P4.1. Bounded channel rights and signal handoff

Use the same send and receive operations as P2 in bridge/transfer.ts.
Borrow the sending port and every descriptor only for sendmsg. Reject
a negative descriptor and more than 253 rights before submission on
either system. Direct Rust holds the leases through the inner call.
Receive on the borrowed channel into the caller's slice. Keep the
full Darwin control area so truncation or excess rights can still be
retired. Acquire every delivered File before checking the final count,
truncation and flags. Refuse over 253 with all owners still local.

The direct result adopts the Files in delivery order. The transfer
reply is null on retry or a fixed Packet with count in bytes, used
in descriptors and handles as int32[253]. Initialize unused slots to
-1. Check capacity and finish all fallible preparation before handing
off any number. Fill backwards from the last owner to preserve order.
No allocation or fallible operation belongs after handoff starts.
Require a complete guarded fixed reply for success. A failed status
transfers no rights. Test no payload, EOF, would-block, first and last
slot, truncation, excess, malformed control and cleanup on failed adoption.

The service producer's signalSource(number) supplies the common numeric
classifier to the transfer helper. Call process.signalFile before
into_raw_fd. Keep the classifier local and synchronous. No callback
on the wire. Retire the disposition with releaseSignal under S4.1.
Check acquisition and cleanup through the installed producer and C#
consumer when the projection and guards are available.

### P4.2. Independent transfer roots

Keep only open in bridge/transfer.ts. Import only fs for that entry.
Put channelPair, sendHandles and receiveHandles in bridge/rights.ts,
and signalSource in bridge/signal.ts. All share the §P4 owners and
§P4.1 admission rules. Service selection joins the checked exports under
transfer. Opening a file requires neither a signal hook nor a rights
operation. Verify separate selection before checking all roots together.

### P4.3. Worker buffers under the call

Give each iovec its own slice from zero over the original payload.
Borrow the aligned control words at element zero and cast that address
to bytes. No address on a zero control length. Keep the words and
payload stationary through the last control access. No whole-buffer
move from the caller. On direct reception remove the next file from
the front of the bounded packet and adopt it once. Preserve order
without a second reversal. Check partial writes, simultaneous handles
and an untouched receive suffix. Use the projected pointer fields in P4.4.

### S2.9. Socket lengths and family records

Use one initialized uint32 cell and lend its full slice to native
socklen_t outputs. Validate its returned value before decoding. Keep
the full aligned sockaddr capacity even for the peer address ignored
by accept. Pass pointers to actual option storage. Restrict the local
setsockopt helper to Plain layouts, with the selected type's byte size.
Give recvmsg a fresh writable payload slice and its original extent.

Use the typed read and write of the family record on checked storage.
Check room and alignment before a whole record access. The storage is
zero-initialized even for a short Unix name. Validate the reported
length before reading any name byte. Add the optional trailing byte
in uint32. Copy the exact UTF-8 prefix as bytes, independent of the
target's char signedness. Use copyPrefix on the checked resolver row.
Keep the allocation until the last copy. Compare IPv6 addresses by
their sixteen octets without a wider integer type. Do not copy across
a short Darwin interface record. Check loopback on both families,
a multibyte path, abstract names, invalid extents and option size.
Reader projection of native traits and pointer fields stays separate.

### P4.4. One vector and bounded control records

For network receive and both worker operations keep a single initialized
iovec in a stationary one-element array. Its base points to the original
nonempty byte slice. Use the full slice count. Reads into it need a write
loan. Sending retains only a read loan. Give the address of element zero
to msg_iov. No pointer escapes the operation.

Send one complete zero-initialized cmsghdr through the first non-null
header pointer. Use CMSG_LEN for its valid bytes. Receive by reading
each present header before examining its fields. Validate against the
remaining CMSG_SPACE. Require CMSG_DATA for every nonempty rights body.
It starts at an int32 boundary on both hosts. Write each source descriptor
once in order. Read each delivered int32 into an owner before reporting
truncation. Reserve enough owners even for a full trailing alignment word.
Enforce the 253 cap separately from aligned capacity. Test counts 0, 1,
253 and overflow, short control, and datagram suffix preservation.

### S2.10. IPv6 conversion and sends with no rights

Pass the sixteen octets directly to Ipv6Addr.from in socket and
interface conversion. The reader owns the Rust value copy for this
fixed array. Read the port and scope from the same checked record.
Test a scoped address with nonzero last octet.

Keep the existing ordinary write for channel frames without rights,
including every short send suffix. Only the first write carrying rights
needs sendmsg. Network send uses send or sendto with a read slice.
Both retain the original length and permit no kernel write. A worker
operation with an empty list can use send with the same retry and
SIGPIPE handling and no control buffer.

### S1.3. Interface and file watch indices

Use language Map and Set for the name to index mapping in interfaces
and the two watch maps, retired identifiers and scan membership. Every
key here is a text or integer. Keep observation order in lists. An
entry owns the subscription. Borrow it on a read, replace its children
through the live indexed place, and take it once on removal. Preserve
ESTALE for a missing directory or reused identifier. Check repeated
interface names, same-path replacement, recursive detach and late
IN_IGNORED.

Read the Linux event header by copying exactly the checked prefix
into one initialized aligned inotify_event cell. No typed read over
a potentially unaligned byte list. Validate the announced length
before reading a name. Keep capacity growth and one-event reads as
in §W1. Test a header alone, a truncated name and successive events.

### S1.4. Native interface records and child status

Read the target architecture through the projected constant accessor.
Use the returned parallelism count directly. Before getpriority write
zero to the present errno cell on this thread. A negative one is a
priority when errno remains zero. Check an unavailable cell.

Pass a nullable pointer slot to getifaddrs. Keep the head through both
passes and free the exact list on every exit. Read each current node
before following next. Read a name byte at a time only through its NUL,
at most IF_NAMESIZE bytes, and validate UTF-8. Read the family at the
two-byte prefix. Use typed reads for a known complete address. On
Darwin validate the declared length first. Copy only the reported mask
prefix into an initialized full record. Copy the link header separately
before checking the hardware bytes. Keep the fixed Linux address bound.
Verify a short mask, empty list, missing mask, loopback and IPv6 scope.

Borrow the optional environment through Command construction. Supply
the signed flags argument to fcntl. Give waitpid an initialized one-cell
status slice. Interpret it only when waitpid returns this child. Keep
the original direct child callback, reaper and pidfd requirements of
§P1. Check interruption, a running child, normal exit and signal exit.

### P1.1. Abandoned child collection

Use the same waitpid loop as ordinary collection. Only abandonment
waits with flags zero. Retry EINTR. In this mode ECHILD means the
kernel has no remaining child to reap. A different pid, a zero
blocking result or another error breaks the collection guarantee.
The detached closure owns only the pid and cannot return a failure.
Catch at the abandoned collection boundary and terminate with an
explanation through damaged in platform:diagnostics. Use the same
boundary synchronously if the thread cannot start. Leave ordinary
nonblocking errors, including ECHILD, visible to the live owner.

Check interruption before completion, ECHILD in both modes, an
unexpected result, a failed thread start and an unrelated wait error.

### P4.5. Read address of the outgoing rights payload

Declare readAddress<T extends Plain>(source: Slice<T>): Pointer<T>
with pointer.address and a read input. Use it only on the nonempty
outgoing payload of sendRights. Take the address of the actual first
element of that view. Preserve its offset, length and owner. No write
through the resulting pointer, a cast or an iovec. Keep the bytes
stationary through sendmsg. No pointer is retained. The control words,
vector storage and incoming payload still use mutable address.
Check a nonzero slice offset, no data copy, a read-only sender and an
exclusive receiver. Neither form can consume the slice.

### S2.11. Worker calls to libc

Use ordinary imports from libc in each calling module under the module, external and library contracts. Select the installed function and its types together. Keep
the call in unsafe when it has a residual condition. The caller answers
for that thread, storage, count, lifetime and all documented conditions.
Do not attach a second declaration or contract to an installed name.
One Rust operation can run on any thread. Transfer, sharing and lifetime
checks on the actual arguments and results still apply.

* Bind the exact projection for zone conversion with caller storage,
  a borrowed transfer, path and time operations, name and interface
  lists, a reentrant account lookup, a process or machine observation,
  terminal size or a child wait.
  Check the selected installation and its count, clock and resource
  widths. No wider generic. Bind only the writable winsize for ioctl.
* Establish at each call the conditions on live storage, bounds,
  rights and retained results. Keep unsafe at the call. Preserve every
  write mode and escape restriction. Keep the host return value and
  errno test, including retries, before other calls. Never infer a
  memory guarantee from thread permission. Use caller-local outputs
  and free only the original resolver or interface list, once.
* Compare both selected reader projections. Reject wrong widths, a
  record of the same shape, a lost writable input, or a different
  overload. Check that unrelated imports retain their thread limit.

#### S2.11.1. Reentry at worker calls

Synchronous libc calls for transfers, poll, time conversion, path and
process queries, child waits and the paired lookup and release calls
take no Tsonic callback. Native signal delivery posts to the owner.
Keep possible reentry whenever the installed reader cannot exclude it.
Never use unsafe to discard the reader's failure or reentry facts.

#### S2.11.2. System-specific worker declarations

Use the selected libc width of the resource selector. Pass RLIMIT_AS directly to getrlimit on both systems. Keep
the fixed-system choices at the calls whose names differ. Require each
active name and explicit re-export. Omit only imports whose uses the
shared system choice has proved inactive.

Bind only the three inotify calls on Linux. On Darwin use the queue
constructor and close-on-exec operation, thread and host rights,
three load samples, system limits and the process and memory queries.
No callback enters Tsonic during the listed synchronous operations.
Use a single initialized output record for each of thread_info,
host_statistics64 and proc_pidinfo. Check word capacity before
exposing the first two as writable int32 addresses. Pass the byte
extent of the task record to the third. Keep the record and count
alive for the entire call and check status and returned length
before reading any field. Do not substitute a field layout or a
numeric address for a missing projection.

Compare every signature with both selected readers where applicable.
Check the inactive arm, a live conflicting declaration, the last word
of each output and a short result. Keep system calls needing nullable
buffers or an address conversion open until checked.

#### S2.11.3. Darwin processor storage and queue events

Keep the actual address returned by host_processor_info. Use separate
one-element outputs for processor and word counts. Check the non-null
result, processor count times CPU_STATE_MAX in 64 bits and each field
offset before reading. Read ticks as unsigned 32 bit words. Release
the original mapping exactly once in finally, including a length error.
Call munmap with the original pointer and the returned word count times
four bytes. Keep errno on failure. The two calls run synchronously
without Tsonic callbacks. The Darwin implementation uses the current
map and mach_vm_deallocate in [XNU](https://github.com/apple-oss-distributions/xnu/blob/main/bsd/kern/kern_mman.c#L1062-L1091).
Verify repeated snapshots, accounting and release on a Mac before
claiming runtime equivalence. No pointer to integer conversion.

For a watch import the projected kevent_ call beside the kevent
record. One change and no output registers. No changes and one writable
event reads. Keep the zero timeout, interruption retry and EV_ERROR
checks. Give exactly the declared count for each initialized range.
Use the same installed function for child registration with its own
arguments and caller obligations.

#### S2.11.4. Selecting the socket accept operation

Use a statement branch on system/host.linux() for the accept call.
Only the Linux arm names accept4, SOCK_NONBLOCK and SOCK_CLOEXEC.
Darwin calls accept and sets the descriptor flags in publish before
exposing the socket. Preserve one lease, one writable address and
length, one call and one shared result path. Return null only for
a would-block error. Check resolution with both native descriptions.

#### S2.11.5. Detached child result

Capture the abandoned process number by value in the reaper.
Call `spawn<void>` from the platform thread module and end the
handle immediately. A refused start runs collection on the
current thread. Preserve the interrupted wait retry and the
damaged path for any unexpected collection failure.

#### S2.11.6. System imports by caller

* process selects getrlimit once and keeps the four Darwin thread
  and task calls under the system choice.
* fs/events imports the three Linux inotify calls and the Darwin
  kqueue, fcntl and kevent operations. Keep the record in type position.
  fs imports the projected statfs_ call beside the statfs record.
* os imports the six Darwin load, host and processor operations. The
  clock, date, descriptor, process, system, network, file and child
  modules import the libc operations they call directly. Preserve
  local readFd and writeFd names where needed.

Check the Linux and Darwin projections at the calling modules. Exercise
a program with no imports, the event type alone, both function and type
of the same name and the combined system selection. Check all 45 prior
call signatures, counting the two getrlimit widths separately.

#### S2.11.7. Darwin system query buffers

For hw.memsize, hw.cpufrequency and kern.boottime the caller owns
one initialized value of the requested plain type in fixed storage. Pass its writable byte address
and one writable uint64 holding the exact byte count to sysctlbyname.
Read the typed value in the caller only after success and an exact size
match. Plain storage does not imply a generic copy. Keep the native
timeval layout. Never let the pointer escape. Convert the returned
frequency from Hz to MHz and check the range before narrowing.

For the CPU brand first query the byte count with null output. Reject
an empty or oversized answer before allocating. Take the address of
the filled-size buffer only after resizing. Validate the returned length,
terminator and UTF-8 before decoding. All three calls have a null new
value and zero new length. Report the OS error immediately on failure.
Check the Darwin signatures and Linux selection separately. The value
and memory checks on a real Mac remain open.

## Thread operations

The attributed declarations in `src/threads.ts` provide the dedicated handle, start and
join declared in the [shared contract](../../../common/design/LLD-tasks.md#writer-contract).
Applications use [`common:threads`](../../../common/README.md#running-work-on-another-thread). The writer uses Rust's thread builder for each dedicated start. A pooled job runs on the executor worker pool.

In src/native/threads.rs dedicated start consumes one Send + 'static
FnOnce returning Result<(), Failure>. Run the job inside the native
panic boundary. Always call endthread after the job returns, on success
and failure. A failure of endthread supersedes the job failure just as
a failing finally does. Preserve that result in the existing join handle.
The generated adapter owns the rejection path of a failed spawn.
Test a successful job and a failing job with a failing slot retirement.

A job of the pool reports nothing. Its caller has gone on, and the
completion callback inside the job takes the result and the error of the
work. The binding still admits a job that fails, because a checked void
function can fail. Such a failure has no receiver. The worker panics with
its text inside `tsonic_runtime::native`, which aborts the process. No
program and no driver may rely on it.

## Borrowed text search and ordering

The handwritten expressions are
~~~rust
let suffix = text.get(from..)?;
let relative = match part.as_bytes() {
    [byte] => suffix.find(char::from(*byte)),
    _ => suffix.find(part),
}?;
let hit = from + relative;
let order = left.cmp(right);
~~~

Use these str operations in platform:text. A single UTF-8 byte is one
ASCII character. Use the standard character search for it and the
standard substring search for every other pattern, including empty. No text is copied or retained.
Offsets are UTF-8 bytes. A bad boundary or miss gives absence. The
empty pattern matches any valid boundary including the end. Convert
the absolute byte offset to the language width. Lexicographic UTF-8
order equals scalar order, including proper prefixes. Report minus one,
zero or one. Evaluation counts UTF-8 widths and compares scalar values.
