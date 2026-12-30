# Rust endpoints and borrowed descriptors

Part of the [Rust platform design](LLD.md).

## 7. Endpoint lifetime

The addressable type of `src/io.ts` is one ordinary library identity
handle. Copying it keeps the same retirement state. Acquire a short
claim on the open owner under its lock before a system operation. Drop
the lock before any blocking work. Close removes the owner under the same
lock, retires registrations and disallows new acquisitions. Outstanding
claims keep the owner alive. The last claim releases an owned descriptor,
never a borrowed standard descriptor. No operation turns an external
number into an owner. The common broker owns readiness. The reference flag lives in the common source.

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
on the declarations in `src/io.ts`. Every library may declare these roles. Check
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

`io.close` takes the open value once and invalidates the registration.
The common broker holds a lease through each wait and retires the
interest on close or cancellation before giving up the lease. The
third input of suspend reads the ordinary reference flag on the
owner thread. A change affects existing waits as well as new waits.
The Rust endpoint supplies neither a second interest table nor an
executor reference flag.
Check a renamed declaration, a wrong role, an expired loan, a second
close and two overlapping claims that outlive retirement.

## 12. Transfers

In `src/io.ts` keep a lease until after each operation, on either
outcome. For an owned endpoint the lease lends its original File to Read
or Write, or to FileExt read_at or write_at for an explicit offset.
Reject negative offsets with EINVAL. Preserve the underlying append
mode. Acquire no second handle and make no temporary change of offset. The caller supplies an already initialized exclusive byte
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

Use one libc poll in native/descriptor.rs for both endpoint and descriptor
waits. It borrows initialized rows in input order. Preserve duplicate
rows, including both directions on an ordinary file. All leases outlive the wait. Compute a single
saturating deadline, round a positive remainder up to milliseconds and
honor the original timeout on the first call. After EINTR retry even if
the remainder is zero. Keep negative waits indefinite. Check every
nonzero returned event mask, including descriptor errors. Test §8 with
multiple claims on one endpoint and a partial read into a larger buffer.

## 15. Calls on a borrowed descriptor

The callers of the generated service retain ownership and a live lease
through the entire call. Expose these six ordinary functions from
`src/descriptor.ts`. No function adopts, closes, duplicates, seeks on
or saves a descriptor. Reject a negative descriptor before polling.
A descriptor has meaning only in the same process.

* statFile(fd) uses fstat on a zero-initialized native stat with all
  fields valid. It observes the open file even after rename or unlink.
  On success return mode, size, mtime seconds, mtime nanoseconds,
  device, inode, atime seconds and atime nanoseconds as eight int64
  values in the same order as statNumbers. Never inspect a failed output.
* readSome(fd, data) and writeSome(fd, data) perform sequential I/O.
  readAt(fd, data, position) and writeAt(fd, data, position) preserve
  the cursor. Use the caller's initialized mutable slice for reads and
  a read slice for writes. Return zero for an empty request or EOF.
  Return null only for WouldBlock. Keep any short count.
* waitReady(fds, writing, milliseconds) borrows each descriptor. Return
  indices in input order including repeated descriptors. Reject empty
  or mismatched arrays and apply §12 to interruption and timeout.

`src/descriptor/calls.ts` binds borrowed transfers to
`src/native/descriptor.rs`. Keep the single poll and the four borrowed
transfers together there. These are the only five libc calls in this file.
Dispatch owned endpoint operations on the live File. Only for a borrowed
standard stream or a descriptor opened by the service caller, use one
of the four isolated libc transfers in that file. The kernel validates
the number. Lend exactly the selected slice and check the count before
conversion. Never make a File from the borrowed number. The endpoint
path passes the live lease slice through the wait. Resolve each number
once in the corresponding typed call. Allocate just the poll rows and result in the wait itself.
Use the target's actual width for the descriptor count. Preserve the
endpoint path's native error on WouldBlock. Capture the OS error
before converting it or dropping a lease.

Check the two transfer modes against a shared cursor, a suffix slice
with untouched tail, empty buffers, a nonblocking pipe, a closed peer,
a renamed then unlinked file and a repeated fd polled for both modes.
The caller must be able to use and close the original after every exit.

### 9.1. Broker functions

Expose acquire(port), descriptor(lease) and same(left, right) from
platform:io. Use the existing acquire and descriptor operations and
the endpoint handle's identity comparison. Preserve ownership on
acquisition and automatic release. Reuse these operations in the
service bridge and synchronous poll. Keep release at the service
boundary. Do not expose a second lease end to common source.

In src/native/io.rs implement PartialEq for Endpoint with Arc::ptr_eq
on the shared retirement state. Never acquire a lease to compare two
handles. A copy stays equal after close. Separate registrations of
the same standard descriptor are distinct before and after close.
Check both cases in the native module.

### 9.2. Private Rust File operations

Keep the platform's native File type outside the reachable members of
Endpoint and Lease. In src/io.ts declare two free functions. Bind
adopt(file: owned<File>): Endpoint to io.adopt. It consumes exactly
one File and cannot fail. Bind file(lease: Lease): borrow<File, lease>
to io.file. Its result borrows only that argument. It still fails on
a standard stream. Both remain callable on any thread without reentry.
Only Rust supplier code uses them. Common waits need neither operation.
Check both native roles, all adoption and loan sites and a common
executor selection without File in its exposed endpoint types.
