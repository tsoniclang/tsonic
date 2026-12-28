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
In `src/diagnostics.ts` read structured frames in stack order. Exclude
the capture frame, preserve available file and line, remove line breaks
and return only one entry per frame. A formatted backtrace is insufficient.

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
