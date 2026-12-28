# Rust suppliers for platform contracts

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

## 2. Numeric values, time and diagnostics

Use `std::primitive::f64` operations in `src/math.ts`. Preserve argument
order for atan2, signed zeros, infinities and NaNs. Use ln, ln_1p and
exp_m1 directly. No policy for Math belongs here.

In `src/clock.ts` read a normalized seconds and nanoseconds pair from
the real-time Unix clock or the one stable monotonic clock. Reject a
fraction outside 0 through 999999999 and an out-of-range signed result.
For negative seconds, combine the fraction with the preceding second
before subtraction so the minimum representable result is valid.
In `src/diagnostics.ts` use the executing target's forced backtrace.
Return the complete native display text as a single string. Formatting
and placement in a console record belong to the caller. Do not send a
stack query to a different process or a service.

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

The addressable type of `src/io.ts` is one ordinary library identity
handle. Copying it keeps the same retirement state. Acquire a short
claim on the open owner under its lock before a system operation. Drop
the lock before any blocking work. Close removes the owner under the same
lock, retires registrations and disallows new acquisitions. Outstanding
claims keep the owner alive. The last claim releases an owned descriptor,
never a borrowed standard descriptor. No operation turns an external
number into an owner. Readiness and reference state stay at the executor.

A nonempty read and every write attempt one transfer. Use explicit-offset operations for
positioned I/O, retaining the shared position. Preserve short transfers,
end of file and the two error kinds for the common caller. Do not turn
every failure into a retry. A synchronous multi-port poll holds claims
through the final check, retries interruption against the same monotonic
deadline and returns all indices including hangup and error conditions.

## 8. File and endpoint checks

Compare positive and negative timestamps and identity from a path, its
link and an open file after rename. Verify exclusive creation against an
existing target, write alone without truncation, no-follow changes, and
recursive removal under replacement. Check invalid names without partial
publication. Exercise positioned I/O beside the sequential cursor, two
copies racing close, one retired registration beside a new descriptor,
unaffected standard streams, empty and short transfers, interrupted waits
and multiple ready ports in input order.

## 9. Declaring the I/O roles

Use ordinary declarations with runtime keys on the type and operations
in `src/io.rules.json`. Every library may declare these roles. Check
the complete nominal types, modes and effects with the same rules.
A spelling, path, package or prefix never selects an operation.

`io.endpoint` is an implicitly copied identity. Its Rust representation
shares one registration via Arc. `io.adopt` moves a File into that
registration. Sockets and pipes use the same owned File conversion.
`io.standard` accepts 0, 1 or 2 and borrows the selected standard
stream. `io.acquire` returns an owning `io.lease` or fails on a retired
registration. The lease has platform release. Reading its descriptor retains no
loan of the receiver. The lease keeps a claim on the resource, independent of
the guard protecting the registration. `io.file` returns a read loan
of the File from that lease and fails on a borrowed standard stream.
`io.descriptor` observes its number while the lease lives. Never retain
the number beyond the last use of the lease.

`io.close` takes the open value once, invalidates the registration
and wakes its waiters as specified in §7. `io.ready` creates one
cancellable interest in the requested direction. `io.reference`
adjusts executor liveness for present and future interests. Both
operations use the registration itself. Close and cancellation retire
the corresponding interest before the last lease can disappear.
Check a renamed declaration, a wrong role, an expired loan, a second
close and two overlapping claims that outlive retirement.

## 10. Executor roles and system calls

Bind `loop.slot` by the closed nominal payload type on the current
executor. Initialize once, diagnose recursive creation, clear a failing
initialization and release on shutdown. The callback runs only while
creating. The result provides no callback to the executor. Bind
`loop.idle` to cumulative waiting nanoseconds. Bind `timer.start` to a
cancellable alarm including the zero-delay turn and liveness flag.
`diagnostics.stack` selects Rust's own display as in §2. Use the
ordinary runtime facts, including later failure and cancellation
for each task. Verify identical behavior with renamed declarations.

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

* clock_gettime writes one initialized timespec. Use CLOCK_REALTIME
  for epoch time, CLOCK_MONOTONIC for intervals. Check §2 bounds.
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

In `src/io.ts` keep a lease until after each system call, on either
outcome. The caller supplies an already initialized exclusive byte
slice to read or pread and a read slice to write or pwrite. Select the
offset variant only on an explicit position. Return zero for a read
of zero capacity before acquiring a lease. Read into the caller's slice
directly and return only the count. Preserve the tail on a short read.
Keep WouldBlock as native failure for common to translate into a retry.
Use exactly the slice
count as bytes, starting at its actual first element, including for a
subslice. A nonnegative return is the count transferred. Propagate
errors immediately as in §11. No loop, seek, resizing of a borrowed
buffer, decoding of a status string or buffering of standard streams.

poll takes initialized descriptors and requested directions from live
leases in the same order. All leases outlive the wait. Compute a single
saturating deadline, round a positive remainder up to milliseconds and
honor the original timeout on the first call. After EINTR retry even if
the remainder is zero. Keep negative waits indefinite. Check every
nonzero returned event mask, including descriptor errors. Test §8 with
multiple claims on one endpoint and a partial read into a larger buffer.

## N1. Network records and name service

Use the data of common/LLD-network.md §6.3 in src/network/types.ts.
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
with a literal prefix so an empty abbreviation differs from an insufficient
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
§§2–4](../pointers/docs/design.md) and the exact six rows, including
the conditions of the receiver methods. Reject any missing role or
incompatible identity before generating code. The writer owns the
closed Rust element layout. No allocator callback or container policy
belongs in the writer. Never expose these operations through the host.

Use the layout of T for displacement and allocation. Check the array
layout before allocation. Preserve pointer provenance, support zero
length and zero-sized elements with a non-dereferenced aligned sentinel,
and keep address operations outside the ordinary safe module tree.
Test address stability, empty ranges, initialized prefix copies, a
failed growth and an aliasing replacement against the cases in §6 of
the pointer design. Check that the handle is neither Send nor Sync.

## W1. Filesystem notifications

Use the ownership described in common/LLD.md, Filesystem watch ownership.
In src/fs/watch.ts the public port owns the one nonblocking notification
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

Serialize signaling and waitpid for this child only. The supplier is
the sole reaper of its launched children. Check with WNOHANG before a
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

Use libc socketpair in worker_threads/native.ts. UnixStream::pair
returns two owned fields. Moving either out leaves a hole at cleanup
under ownership §3. Copying descriptors just to split the tuple adds
two unnecessary duplicate and close pairs. Instead use an initialized
two-integer output, then adopt both newly created descriptors into
Files before any fallible setup. Set SOCK_NONBLOCK and SOCK_CLOEXEC
at creation on Linux. Set close-on-exec and nonblocking on Darwin
before publication. Move the Files once into endpoints as in §9. Packet contains count and handles. Common owns
framing, the sent offset and the right to transfer each endpoint.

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
storage aligned for cmsghdr. Reserve room for [Linux's 253 descriptors](https://man7.org/linux/man-pages/man7/unix.7.html)
or a full 64 KiB control area on Darwin. Check every returned length,
header and descriptor boundary before reading. Traverse with the system
[control message operations](https://man7.org/linux/man-pages/man3/cmsg.3.html).
Take ownership of all delivered rights before reporting truncation,
unexpected control data or a later close-on-exec failure. Use
MSG_CMSG_CLOEXEC on Linux and set the flag on Darwin before publication.
Drop all unpublished files on failure. No endpoint escapes until the
packet is complete. Null means would-block. EOF returns zero and no handles.
Check prefix writes on a subslice, an exact fit and an untouched suffix.

No pointer field survives the unsafe call scope. The writer must check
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
  in /proc/self/status. On Darwin a read sets 0077 and immediately
  restores the previous value in the same unsafe scope. This is a
  platform difference. Concurrent creation can observe the temporary
  mask. It excludes group and other permissions but can relax owner
  bits of a stricter mask. The operation is not atomic across threads.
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
  retirement. Its endpoint payload is still under review.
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
