# Rust completion plan

Use the [coverage table](design/coverage.md) for language decisions and
[part 1](design/lld/01-output.md) for source ownership. The checks below
use one frozen set of compiler, runtime and library revisions. Record each
host, toolchain, command, case inventory and result separately. An earlier
run provides no result for a changed input.

## Implementation

1. Resolve shared model gaps at the shared owner. Check external field
   visibility, identity of aligned record aliases, and the origins of
   independent public loans. Refuse a boundary that cannot preserve its
   lifetime. Do not infer declaration facts from source spelling.
2. Check native declarations before emission. Include callback retention,
   trait requirements, generic fields, the exported C symbol namespace and
   collisions with native link inputs. Use the contracts in
   [part 6](design/lld/06-libraries.md).
3. Reconcile the library entries for CPU vectors, memory and pointers
   with the published package inventory. Verify allocator selection, lane
   meanings, ownership of partially constructed values and their release.
   Follow the [library plan](libraries.md) for globals, Node and typed JSON.
4. Review refusal sites against the current shared specification. Resolve
   temporary refusals at their owning layer. GPU imports have a permanent
   [target refusal](design/lld/09-kernels.md).

## Verification

Run the groups in [part 8](design/lld/08-tests.md) when the test hold ends.

1. Build the API, runtime and command from a clean stage. Check layers,
   inventory, selection, output, native links and the command contract.
2. Compare every callable case in debug and both release panic profiles.
   Include both entry conventions, conditional cleanup, handlers, suspended
   calls, sequences, cancellation and shutdown. Reconcile the runner's
   counts with the complete shared corpus.
3. Exercise the native runtime and generated clients with both Miri models.
   Cover replaced providers, active loans, retained callbacks, iterator
   frames, partial release and cross-thread wakeups. Run kernel descriptor
   checks on their actual hosts.
4. Compare installed globals, Node and package clients, handbook programs,
   pattern operations, numeric formatting, refusal sites and library outputs.
   Check the examples against the same package versions users install.
5. Measure generated code against the matching handwritten implementations.
   Record absolute times and allocations alongside ratios. Revisit map
   updates, removal and sequence stepping using the actual emitted programs.

## Distribution

Follow [part 7](design/lld/07-command.md) for the bootstrap, the locked
native generations and the npm packages. Compare generation outputs, peak
memory and elapsed time. Verify notices, editor declarations, binaries,
runtime lookup and a new client after installation on Linux x64 and macOS
ARM64. Keep Linux ARM64 separate until its host row is ready.
