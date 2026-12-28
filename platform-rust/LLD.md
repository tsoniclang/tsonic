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

`src/system/host.ts` reads the target OS. `src/system/context.ts`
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
as an existence observation. Keep the process mask unchanged on a read.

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

Read and write attempt one transfer. Use explicit-offset operations for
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
registration. The lease keeps a claim on the resource, independent of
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

## 11. Opening files and observing paths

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
* Change a file mask only on a request to set it. Reading must not
  temporarily alter the permissions of files another thread can create.

Check both identities, zero groups, concurrent group changes, a missing
process, a permission error, negative priority, a finite zero limit,
infinity and overflow. Observe clock behavior under §5. Run credential,
signal and mask changes only in isolated child processes.

## 12. Transfers

In `src/io.ts` keep a lease until after each system call, on either
outcome. The caller supplies an already initialized exclusive byte
slice to read or pread and a read slice to write or pwrite. Select the
offset variant only on an explicit position. Use exactly the slice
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
