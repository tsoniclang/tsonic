# C# platform operations

## 1. Admission

Start with no suppliers, private host bindings or platform cases. Keep the
package identity for selection. Remove the earlier implementation group
before admitting a new operation. Earlier platform imports and historical
contracts establish no demand.

Trace an operation from a public module or a selected language runtime
through shared ets. Check for an existing operation first. Admit one
minimal system call or exact .NET primitive only against its checked
contract, a recorded reason and a real caller. Applicable consumers include
node:, js:, the language, JSON, memory, SIMD, pointers and GPU. Keep policies,
formats, algorithms, validation and coordination in the shared layer.

Before implementing each requested group, specify its selected .NET calls,
types, effects, ownership, failures, lifetimes and outstanding limitations.
An unavailable operation remains open. No handwritten native bridge or
unchecked declaration. Each generated foreign entry requires its own
decision and proof. A check must reject a supplier or host entry with no
consumer. Remove the last entry and its case when the last consumer goes.

## 2. Direct operations

Keep the package independent of common. Its ETS modules import .NET
metadata, other selected platform definitions and only specifically
approved host bindings. The namespace is platform:. Provide only rows
with a call in the current shared tree. No helper that reimplements
shared policy, no native source files, no unchecked declarations.

Use System.Math for the 19 exact elementary functions, preserving
argument order for Atan2. Use Double.ExpM1 and Double.LogP1 for the two
near-zero functions. Preserve signed zeros, infinities and NaNs. No
composition from Exp or Log for the small-argument functions.

Read UTC ticks at Unix epoch precision and convert the difference to
signed nanoseconds, checking the endpoints before arithmetic. Use
Stopwatch.GetTimestamp and Frequency for monotonic time. Scale whole
seconds and the residual ticks separately with integer arithmetic.
Do not use a floating point conversion of the absolute tick count.

Capture a StackTrace starting after the capture routine. Emit one
innermost-first string per available method with its type and available
source location. Never append line separators. Unavailable debug
information is not a location.

Use OperatingSystem.IsLinux, Directory.GetCurrentDirectory,
RuntimeInformation.ProcessArchitecture and Environment.ProcessorCount
where those are the exact observations requested. Keep host kernel
machine and program architecture distinct. Query the actual executable
independently from the argument vector. Read the launcher's command
line once, including its first entry exactly once. Change directory with
Directory.SetCurrentDirectory. The executor owns initial-thread identity,
local slots, alarm references and lifetime, never a static program-wide
singleton. A value of a .NET enum is compared by value. Unsupported
members, virtual dispatch, enum equality and error projection are
compiler responsibilities. Preserve the full operating system failure.

## 3. Endpoints and network

The value of an Endpoint is the managed identity of its live resource.
Use a Socket for network endpoints, a FileStream with its SafeFileHandle
for open files, and the managed standard stream for a standard descriptor.
Use the same identity across copies. A standard adoption disposes only
its wrapper. Never convert a pointer, a descriptor number or the hash of
an object to an identity. File operations that require a file use its
SafeFileHandle. Do not close and reopen by path.

The network records follow [the exact common shapes](../common/LLD-network.md#63-contract-records).
Convert a validated numeric Address to IPAddress and IPEndPoint with
its scope or to UnixDomainSocketEndPoint with the exact path.
For Unix names read the bytes from the managed SocketAddress after
the two-byte family header on Linux and macOS. Preserve a leading zero
and all abstract bytes. Trim only the terminator of filesystem paths.
Reject invalid UTF-8. Never infer an abstract name from a display prefix. Remove
the scope from numeric text when returning an IPv6 address, preserving
it in scope. The interface name lookup uses the system interfaces and
their IPv6 index. System reverse resolution with service names and
forward resolution with the full hint set need system resolver semantics.
Do not substitute managed DNS for only a subset of the hints.

Publish only a configured nonblocking Socket. Dispose an unreturned
socket after setup failure. Keep listener and accepted identities
separate. Bind, Listen, ConnectAsync, Shutdown(Send), Connect and
Disconnect(true) operate on that same socket. Stream connect cancellation
retires the pending connect. The common owner closes a failed attempt.
An exception during Close cannot restore ownership. Preserve the
underlying cause, including a would-block result. Never infer success
from an earlier poll. For the common poll mixed file and socket sets
must use the same deadline. A thread-blocking wait is not asynchronous
readiness. Wait and reference belong to the executor.

Use managed options for IPv6-only, NoDelay, reset on close, buffer
directions, broadcast, TTL, multicast loopback, keepalive and membership.
Pass the correct address family and interface index. A named IPv6
interface needs its actual index. Use SetRawSocketOption only to set the
two independent address and port reuse flags on the two supported
Unix families. Its payload is the managed native-endian encoding of the
integer 1. No native pointers. Preserve option failures.

For each packet receive, let the BCL write the sender into SocketAddress.
Construct the corresponding endpoint from the filled address. Transfer
exactly the received bytes, including an empty datagram. A short packet
write is a failure. Use a bounded synchronous Span or ReadOnlySpan only
at a checked call with a proven non-retained buffer. No loan survives
the call. Until the reader and writer supply this evidence the binding
is open. The same rule applies to stream and positioned file transfers.

## 4. File operations and environment

Resize and flush an open file via its managed handle. Read a symbolic
link via FileInfo.LinkTarget, preserving relative text. Change permissions
on the path or on the exact open file via File.SetUnixFileMode. Use
File.CreateSymbolicLink for symbolic links. The installed .NET 11
reference assemblies lack a managed hard-link call. That branch of
createLink needs an approved host operation. For removal never substitute recursive deletion
or success on a missing path for an operation that requires the original
error. No check followed by an unprotected operation can implement
exclusive directory creation, anchored removal or an atomic rename.

The initial environment is a single ordered sequence of name=value
entries acquired before user code. An unordered map cannot supply that
order. Never change the process environment to implement per-executor
changes. A worker inherits the parent's current values.

### 3.1. Nonblocking calls

Apply [the shared result rule](../common/LLD-network.md#10-shared-io-results).
A direct managed progress result passes through unchanged. Socket APIs
with no non-throwing equivalent retain the typed exception through the
compiler's failure projection. Accept only publishes a newly configured
socket. ReceiveFrom writes a SocketAddress and a bounded destination.
Send on a connected socket or SendTo with a destination carries exactly
one packet. Stream transfers return the precise count. Standard streams
use the console adoption. Explicit file positions use RandomAccess with
the same file handle and do not alter its offset. No span escapes a call.
