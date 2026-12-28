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
