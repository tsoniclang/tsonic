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
  Write text with the UTF-8, no-preamble overloads. Decode a single complete
  byte buffer. Preserve a BOM as input data. Use Latin1 and ASCII byte
  semantics, optional base64 padding and lowercase hexadecimal.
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
* Recursive removal does not follow a final link. Force suppresses missing
  entries only. A missing path and a permission failure cannot be distinguished
  by an existence predicate. Use the selected failure detail for this decision.
* Exact Unix metadata and effective access require evidence from the selected
  platform operation. FileAttributes alone does not classify devices, pipes
  and sockets. Do not infer effective access from mode bits.

For [tasks](../common/contracts/fs/promises.json) use the platform operation
that completes asynchronously, or submit an owned request under the common
worker contract. No blocking fallback on the executor. For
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

* Pair names and kinds in the order returned by one GetFileSystemInfos call.
  Identify the final link before testing for a directory. Use code zero when
  the platform cannot distinguish a regular file from another entry. A future
  selected metadata operation can supply exact kinds without a second listing.
* For a prefix under the system temporary directory pass its leaf to
  Directory.CreateTempSubdirectory. Preserve the caller's spelling of the
  prefix. Check the six-character suffix. The Unix implementation supplies
  six characters. For another parent use exclusive single-directory creation
  in that parent with a generated suffix. Reuse the same operation as
  makeFolder. Moving a temporary directory from another filesystem cannot
  guarantee this contract.
* Change mode through UnixFileMode constructed from the checked integral
  representation. For a referent set UTC access time then UTC write time
  using DateTime ticks from UnixEpoch. Precision is 100 ns. The first
  change may remain if the second fails. A link itself needs selected
  no-follow support. Never silently change its referent.
* Probe attributes before unlinking since File.Delete accepts absence. A
  concurrent removal after this probe can also succeed. Use File.Delete on
  links and Directory.Delete with the requested recursion on real folders.
  Suppress only a classified NotFound on forced removal.
* FileSystemWatcher receives a directory and optional basename. Pair a
  name with its change or rename before posting it. A rename includes the
  old and new names that match. Skip unrelated basenames and preserve
  relative names for subtree watches. Deliver overflow and terminal errors
  through the same port. Use a checked sendable producer, a single consumer
  and a retirement signal that resolves an outstanding wait even on close.
  Do not access program-thread fields from the callback.
