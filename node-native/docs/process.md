# Process, machine and terminal operations

Follow the [common design](../../common/LLD.md#minimum-platform-contract). All files below are relative to node-native/src unless a package is named. Keep public signatures and module identity. Only a reached machine operation supplies a reason for a private contract. Use the same common instance as the stream, event, file and worker owners.

## 1. System context

system/context.ts serves process, paths, OS queries, child launch and workers. Keep the distinction between a missing environment key and an empty value. Return the actual working directory. Program startup owns worker adoption and the current program identity. Read the identity repeatedly and transfer the inherited channel once. Do not let a second predicate independently select the main thread.

In system/host.ts expose the actual system selector to common:process/tables. In os/constants.ts return the ordered signal and errno maps directly. Keep aliases and canonical reverse lookup order. Keep the six public priority values in the public provider. No intermediate parallel arrays or opaque table handle.

## 2. Process

process.ts owns the public calls and events. In process/values.ts retain the public records, range checks and warning options. Use process/environment.ts for the distinction between an inherited environment and a supplied map, including an empty one. Validate before changing any name or value. Read arguments and the executable from the actual invocation. The program executor owns its exit code, listeners, monotonic clock and identity. Keep exit, abort and credential changes restricted to the first thread of the main program.

Use one processNumber selector for self and parent. Use identityNumber for real or effective user or group. Resolve account names before changing credentials. Preserve supplementary group order and apply a whole list once. Use the OS for actual credentials, process title, mask, priority, resource observations and signal delivery. Use one nullable environment write to distinguish set from removal. Never infer ownership of a process from its numeric id alone.

Use process/observations.ts for CPU, usage, age and memory. Use common:process/procfs for Linux counters, the current file reader for bytes, and common:process/memory for controller selection. Read only the required files and take a single scale observation for a calculation. Convert only a missing optional file to absence. Propagate a malformed reading, permission failure and overflow. Combine the visible hierarchy, address space cap and system availability. Only unbounded constrained memory becomes zero. Keep measured runtime memory fields distinct from RSS. Obtain the actual per-thread or process CPU counters as requested.

## 3. Operating system

os.ts builds the public values in os/values.ts. Select fields from one kernelSnapshot in the order system, node, release, version and machine. Keep target architecture separate. Obtain the account fallback for HOME from the same account query as userInfo. Honor an explicit empty HOME. Keep temporary directory precedence and the root slash. Resolve a missing pid to zero only in the overload that omits it. Validate a priority before changing it.

In os/observations.ts read Linux uptime, loads, memory and CPU files through the same byte reader as process. Use the shared procfs and CPU interpreters. Demand a direct observation on systems without the Linux files. Use common:process/snapshots for CPU, account and interface values. Validate owner indices, families and counter counts before exposing any part of an observation. Sort names once for the public view and preserve the host order within each interface.

## 4. Terminal

tty.ts exports the public stream classes from process/streams.ts. isatty and all standard stream predicates use a single terminal query. A valid terminal may have no window size. Read both dimensions from one observation. Keep ANSI formatting, color policy and resize comparison in process/native.ts. Register event subscriptions through process/events.ts and the common event owner. Keep text decoder state on each input handle with common:text/utf8. Decode across byte boundaries, finish once on EOF and never close a borrowed standard descriptor. Use the shared endpoint for actual input, output and readiness. Keep partial write responsibility with the byte operation. Report stream errors once and rethrow the same error.

## 5. Verification

Check empty variables, invalid names, a worker trying to exit, an exit status change in a listener, identity selector order, an unbounded limit versus zero headroom, malformed counters, command names containing a closing parenthesis, signal aliases on Linux and Darwin, sparse CPU numbers, ordered interfaces, pipes, resize, split UTF-8 and final decoding. Group the compile. Run public cases with the full library verification. The OS, executor, worker adoption and endpoint contracts remain open until their owners supply the actual implementation.
