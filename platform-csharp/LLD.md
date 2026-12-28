# C# platform operations

Follow the [minimum platform contract](../common/LLD.md#minimum-platform-contract).
The platform owns .NET calls and the representations those calls require.
Shared code owns public policy and combinations. A missing capability stays
open. Never introduce an unchecked declaration to force a link.

## 1. Machine operations

The [floor](../common/contracts/floor.json) is separate from the suppliers.
Storage, slicing, transfer, map keys, text positions, atomics and scoped
locking already have language forms. Exercise these in common verification.
Scalar construction belongs in common:text/builder. The C# cases here cover
BitConverter with matching width and signedness, including NaN payloads,
and the selected monotonic clock. Do not duplicate either implementation
in its case.

## 2. Files

Follow the [common filesystem design](../common/LLD.md#file-operations-through-private-providers).

* Pass unmodified paths. Rename uses Directory.Move on directories and
  File.Replace for an existing file or File.Move for an absent one. Never
  retry an attempted move. A race can fail. Keep this selection local
  because the three .NET operations have different preconditions.
* Read a file with File.ReadAllBytes. Convert the returned array to an
  owned list once. Lend the byte slice to File.WriteAllBytes or AppendAllBytes
  through return. The provider owns text encoding and decoding.
* Expose File.Copy only to the shared caller after its device and inode
  checks. The raw call must never accept a path alias as a distinct file.
  File.Open with Open mode and SetLength truncate an existing file. Dispose
  the stream on both exits.
* Use FileInfo.LinkTarget and File.CreateSymbolicLink for verbatim targets.
  Directory.Delete can remove a final link. Refuse that case before
  requesting nonrecursive directory removal.
* Use host:fs directly for metadata, directory pages, creation of one
  directory, unlink, recursive removal, ownership and hard links. Re-export
  the selected entries without a second function. Keep no-follow policy
  and all inputs of the raw call intact. Filesystem actions remain synchronous.
* The shared provider uses the raw calls for optional metadata, a list of
  names, path traversal, directory creation with parents, temporary names,
  recursive copy and blocking task submission. Keep the final link visible
  until traversal chooses to follow it. Process relative link targets before
  interpreting subsequent parent components. Publish only successful results.

## 3. Host failures

Use the common FailureReport and HostFailure values at the selected boundary.
Retain the signed CLR code unchanged. For a typed Win32Exception prefer its
native code over the wrapper HRESULT. Interpret errno only for a known Unix
origin and Win32 codes only for a Win32 origin. Preserve zero and classify
unknown codes as Other. Keep an ordinary Error distinct. Never parse localized
messages. A rethrow keeps the report. Replacement installs the new report.
Bind the checked common declaration and constructor before enabling projection.
Do not introduce an ambient error slot or a lookup by exception identity.

## 4. Unix mode and time

File.SetUnixFileMode takes a checked UnixFileMode built from the exact
underlying integer type. For a referent set access then modification UTC
time. The first change may remain if the second fails. A link itself needs
selected no-follow support. Never change its referent as a substitute.

## 5. Selected host results

Use only the [selected host entries](../host/LLD.md) with verified source and
ABI on both sides. Missing exports are link errors. Zero status is success.
On failure reconstruct the common failure and ignore output. Fixed numbers
use one exact caller-owned output range.

For a directory page Rust enumerates once. Its successful reply supplies
a generation-checked token and byte count. Acquire exactly that much storage,
then take once. Release the live token on abandonment. Check little-endian
uint64 lengths, kinds, strict UTF-8 names and exact end before publication.
Never expose a Rust allocation or retain the caller's buffer. Verify ranges
and platform sizes. Each entry needs its own approved generated binding.

## 6. Processes and system information

Use [process primitives](../common/LLD.md#process-primitives). Environment
supplies raw process identity, argument vector and executable path. Use one
nullable setter for an environment value or removal. Distinguish absence
from empty text. ProcessStartInfo provides a typed key snapshot. End its
enumerator on both exits. Directory owns the current folder. Use
RuntimeInformation for process architecture, OperatingSystem for the OS,
Environment for available processors and TickCount64 for uptime. Use
Stopwatch frequency and separate whole and remainder to scale monotonic
nanoseconds without multiplying the entire timestamp.

The provider owns worker entry, status, child plan, pipe selection and
collection. Use ProcessStartInfo.ArgumentList and a private environment
at the actual launch. Stage all redirects before Start. A successful child
owns the process and transferred pipes through draining and exit. Keep
signal termination distinct from ordinary exit. A forced kill cannot
implement arbitrary signals. Open work includes pipe transfer, exact
termination, OS credentials, peer verification, resource measurements
and a single kernel snapshot. Never return a fabricated counter.

### 6.1. Shared time requests

Use the [exact file time contract](../common/LLD.md#exact-file-times).
Validate four signed words with common:fs/times.validatePairs before writing.
When either fraction requests now, sample DateTimeOffset.UtcNow once in
Unix milliseconds for both. Preserve pre-epoch seconds. Add whole 100 ns
ticks from the normalized fraction. Form both DateTime values before writing.
Report unavailable no-follow support explicitly.

## 7. Network calls

Shared code owns address and packet records, parsing, protocol state,
retry, order, cancellation policy and limits. Use IPAddress, IPEndPoint
and UnixDomainSocketEndPoint only at the call. Use NetworkInterface for
scope. A managed Socket owns one nonblocking identity. Dispose it if setup
fails. Use BCL endpoint queries, bind, listen, accept, poll, shutdown and
option calls. Preserve address and port reuse separately. Close each owner
once. Preserve partial writes, empty datagrams and EOF. A readiness wait
must survive a close race and retain pending failures. Only a typed native
code can establish would-block. Bind common stream operations after their
handle and lifetime contracts are available. No duplicated timers, resolver
state, defaults, protocol codecs or private native methods.
