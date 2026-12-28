# C# platform operations

Use the [private provider contract](../common/LLD.md) and the C# target
reader. A package contains ordinary ets source. The selected .NET members
supply the boundary facts. Keep a missing capability visible to selection.
Never add an unchecked declaration to force a package to link.

## 1. Basic operations

The [catalogue](../common/contracts/floor.json) owns signatures and effects.
Close each type at its actual use. The following cases exercise operations
that already have a language form. Each case is an ets program.

| Operation | C# target form | Evidence |
| --- | --- | --- |
| new, reserve, push, pop | Empty list, reserve, add with transfer and remove at count minus one | storage checks count, order, nullable removal, empty failure and owned elements |
| view, replace | Bounded slice and exchange of a staged owner | storage checks endpoints, refusal before mutation and both resulting owners |
| equal, step, part | Exact key equality and native text positions | text checks decomposed spelling, astral values, end, mixed origins and reversed bounds |
| load, store, compareExchange | Atomic word and aliases of its shared cell | sharing checks matching and mismatching expected values |
| newMutex, lock, unlock | Scoped acquisition and implicit release | sharing checks reentry and reacquisition after unwinding and after normal release |
| hash | Selected map key policy | keys uses equal text from distinct sources, different texts and growth |
| bits, fromBits | BitConverter with matching signedness and width | words checks signed zero, subnormals and NaN payloads without a numeric conversion |
| builder, appendScalar, finish | An owned text accumulator. Validate scalar range before Char.ConvertFromUtf32 and append. Transfer the last value once. | builder checks invalid values and content after refusal |
| now | Stopwatch.GetTimestamp and Frequency with separate seconds and remainder | clock checks a nondecreasing interval |

Worker delivery needs checked sendability and ownership of the request.
Keep a distinct executor identity through suspension. A clock value or a
thread address cannot stand for one. A wait registration owns its generation
and interest until retirement. A task discard must still observe a late error
or release the late value. These are requirements on the selected runtime
operations, never extra public exports from the library.

## 2. Files

Use [fs](../common/contracts/fs.json) in platform:fs. Keep file validation
and encoding names with the public provider. Use the original paths for IO.

* Rename follows the selection and race rules in the common design.
* File.ReadAllBytes, WriteAllBytes and AppendAllBytes own the full operation.
  Copy a CLR result once through toList. A byte slice lends through the call.
  Write text with the UTF-8, no-preamble overloads. Pass a complete byte
  buffer and the validated encoding to common:buffer.decodeBytes.
* Copy file content through File.Copy. Never open the destination for
  truncation before the source is identified. Use File.Open in Open mode for
  truncate. The stream owns an existing file until release on both exits.
* Query the final link before following it. Use FileInfo.LinkTarget for
  stored text and File.CreateSymbolicLink for a verbatim target. Delete
  a link as an entry. Directory removal must check the final link.
* Directory listings take one snapshot of immediate names. Respect hidden
  files and retain the enumeration order. Return one name for each entry.
  Resolve path components in order, expanding relative link targets in the
  directory of the link before interpreting any later parent component.
  Bound resolution and fail on missing or non-directory intermediate names.
* Use the shared copy traversal. Compare device and inode before copying
  contents. A path comparison cannot identify hard links. Follow the common
  policy for links, replacement, recursion and preservation of timestamps.

The shared node provider submits file operations through common:tasks/blocking.
The C# package exposes synchronous file operations once. For
[watches](../common/contracts/fs/watch.json) queue the event and name
together. Retire and wake before releasing registration resources.
Callbacks from an arbitrary thread cannot enter a program-local closure.

## 3. Host failures

Use the common FailureReport and HostFailure values at the selected boundary.
Retain the signed CLR code unchanged. When a typed Win32Exception provides a
native code, use it instead of the wrapper HRESULT. Interpret errno only for
a known Unix native origin and Win32 codes only for a Win32 origin. Preserve
zero. Classify unknown codes as Other. An ordinary Error carries no detail.
Do not parse localized messages. A caught language failure keeps its initial
report when rethrown. Replacing a pending failure installs the new report.

The C# writer must bind the checked common declaration and the record
constructor before enabling hostFailure. A lookup by exception object, a
second error slot or an imported ambient last error cannot supply the proof.

## 4. File operations on .NET

* Use host:fs for one metadata observation including device and inode, a
  directory page with exact file kinds, exclusive single-directory creation,
  owner changes, hard links, unlink and recursive removal. Force suppresses
  only absence. Never follow the final link in a removal. Keep path text and
  the follow flag unchanged. Make a missing result optional only for a typed
  NotFound. Keep names and kinds paired in the original enumeration order.
* For recursive creation walk the supplied path in order. Remember the first
  directory created by this call. On AlreadyExists require a directory.
  For temporary creation draw six characters uniformly from a 62-character
  alphabet with RandomNumberGenerator.GetInt32. Create at the supplied prefix
  and retry only on a classified collision. Directory.CreateTempSubdirectory
  cannot express an arbitrary parent.
* Change mode through UnixFileMode constructed from the checked integral
  representation. For a referent set UTC access time then UTC write time
  using DateTime ticks from UnixEpoch. Each time is a signed int64 second
  and a normalized int64 nanosecond part. Convert the seconds exactly,
  then add the fractional ticks by integer division. Reject a fraction
  outside 0 through 999999999. Precision is 100 ns. The first
  change may remain if the second fails. A link itself needs selected
  no-follow support. Never silently change its referent.
* FileSystemWatcher receives a directory and optional basename. Pair a
  name with its change or rename before posting it. A rename includes the
  old and new names that match. Skip unrelated basenames and preserve
  relative names for subtree watches. Deliver overflow and terminal errors
  through the same port. Use a checked sendable producer, a single consumer
  and a retirement signal that resolves an outstanding wait even on close.
  Do not access program-thread fields from the callback.

## 5. Selected host results

Use only the [selected host entries](../host/LLD.md) with the same verified
source and ABI on both sides. Missing exports are link errors. A status of
zero is success. On failure reconstruct the common failure and ignore the
output range. Fixed numbers use one exact caller-owned output range.

For a directory page Rust enumerates once. Its successful reply supplies
a generation-checked token and the byte count. Acquire exactly that much
storage, then take once. Release the live token on abandonment. Consume
each little-endian uint64 length, kind byte and UTF-8 name within bounds.
Reject invalid kinds, lengths, Unicode and trailing partial entries before
publishing either vector. Do not expose a Rust allocation or retain the
caller's buffer. Validate ranges and platform sizes at the ABI boundary.
A host call needs its own approved description and generated binding.

## 6. Processes and system information

Use the process, process/native, os, system/context, system/host and
child_process/system contracts. Keep validation and public result types in
node-native. Use one observation per result. A failed query cannot supply
a successful zero reading. Propagate host failures and dispose temporary
Process handles on both exits. Acquire no privilege to read a metric.

* Environment owns the process identifier, arguments, machine name, working
  directory and environment. Keep missing distinct from empty. Snapshot
  keys before iteration. Give child creation a private environment copy.
  An ordinary launch exposes the executable followed by the full argument
  vector. A managed worker needs its verified entry identity before stripping
  launch arguments. Keep the worker channel single-use. Never trust a string
  in the environment or an argument alone to establish worker identity.
* Process.GetCurrentProcess supplies start time, CPU time and resident bytes.
  Use Stopwatch ticks and Frequency for monotonic nanoseconds. Scale the
  remainder separately. Anchor process age once to the UTC start time and
  advance on the monotonic clock. CPU times use microseconds. A request for
  thread time needs its own clock. Report the larger of committed GC memory
  and live bytes as heap capacity. External and array-buffer counters cover
  allocations held outside the managed heap.
* Use OperatingSystem and RuntimeInformation for OS and architecture.
  Report process and OS architecture separately, including a translated
  process. Use Environment.ProcessorCount for available parallelism and
  TickCount64 for uptime in seconds. Use kernel information for exact
  release and version strings. On Linux read kernel text, memory and load
  counters in procfs. Pass them to the common process parser and use
  common:process/memory for cgroup membership and ancestor limits.
  Shared process code owns worker greeting, error and signal tables, and
  CPU and interface page types.
  Preserve the distinct finite-zero and unlimited cases.
* Write a complete UTF-8 sequence to the selected standard stream through
  Console.OpenStandardOutput or OpenStandardError. Close only the acquired
  wrapper. Observe redirection separately on each standard descriptor.
  Console dimensions alone cannot implement descriptor-specific queries.
* Use ProcessStartInfo.ArgumentList without a shell for child setup.
  Keep the plan local, distinguish an empty environment from inheritance
  and stage all redirects before Start. A successful child owns its process
  and pipes through draining and exit. Preserve binary output and limits.
  Drain both pipes concurrently with input. Completion, cancellation and
  launch failure each retire their own resources once. Keep termination
  by signal distinct from ordinary exit. A forced kill cannot implement a
  request for another signal.

Still open are POSIX credentials, process masks, exact system and thread
resource usage, worker entry and status, signal and error tables, OS title,
priority, terminal size, detached sessions and pipe ownership with the stream
provider. Use the selected service for each missing operation only after its
individual decision. Never add a local native method to bridge a gap.

### 6.1. Shared time requests

Read the four words of the [exact file time contract](../common/LLD.md#exact-file-times)
only after common:fs/times.validatePairs succeeds. If either fraction requests
now, sample DateTimeOffset.UtcNow once in Unix milliseconds, then construct
one UTC DateTime at that millisecond for both requests. Interpret signed
seconds independently of the fraction. Form both DateTime values before
either write. Explicitly reject the unsupported no-follow route.

## 7. Network calls

Follow the [network contracts](../common/contracts/network) and keep the
provider thin. Shared code owns validation independent of the OS, defaults,
retry loops, ordering, protocol parsing, limits and waits across operations.
Only an individual OS or CLR operation and its representation cross here.

* Represent an address by the managed endpoint. Use IPAddress.TryParse and
  IPEndPoint for numeric hosts, retaining scope on IPv6. Pass the endpoint
  as EndPoint to Socket. Reject forms admitted by the CLR but outside
  the caller's grammar, including abbreviated and non-decimal IPv4. Print
  IP addresses without a zone, preserve the original Unix path including
  a leading zero, and respect the two Unix path capacities. Select a scope
  from a matching NetworkInterface and its IPv6 interface index.
* Use one managed Socket per live identity. Stage nonblocking mode before
  publication. Dispose on failure during setup and on close. Identity and
  closure are shared by all copies. Use the BCL endpoint query, Bind,
  Listen, Poll, Accept, Shutdown and option methods. Keep local and peer,
  IPv4 and IPv6, broadcast and loopback, and receive and send distinct.
  Use the OS-specific raw socket option numbers only to distinguish address
  reuse from port reuse where the BCL combines them. Pass one managed
  integer in native byte order. Never expose a descriptor.
* Preserve short writes and empty datagrams. A stream read that succeeds
  with no data is EOF. Classify a would-block result only from the typed
  host failure. A readiness operation must survive a close race and observe
  a terminal failure. No spinning, blocking on the program thread or retrying
  an operation after a partial transfer. Release a cancelled accept result.
* DNS with flags, service lookup, exact Unix endpoint cleanup, datagram
  membership, typed socket failures and source registration require separate
  evidence. Keep these open when the available platform operation cannot
  implement the contract. No platform-local DNS codec, timer, pool,
  cancellation state machine or default settings.
