# Rust completion plan

Use the [coverage table](../design/coverage.md) for language decisions and
[part 1](../design/lld/01-output.md) for source ownership. The checks below
use one frozen set of compiler, runtime and library revisions. Record each
host, toolchain, command, case inventory and result separately. An earlier
run provides no result for a changed input.

## Implementation review

Reviewed against shared a4b93e124. The references below describe source
inspection. Execution of the complete inventory belongs to verification.

- Structural aliases have no distinct layout identity. The approved
  refusal in `src/layout/attributes.ts:47` recommends a separate class.
  The class path checks the Rust alignment limit in the same function.
- `src/emit/adapters/entry.ts:81–113` ties only named providers to a
  result. Unrelated input lifetimes remain independent. See the scalar
  origin case in `test/output/entry.test.mjs` and stored loan cases in
  `test/output/storage.test.mjs`. An opaque result with several loans
  uses their common lifetime. Finer per-field projection needs the shared
  closed positions described in [part 3](../design/lld/03-loans-and-releases.md#public-result-references).
- `reader/overloads.ts:6–26` describes callback retention and calls.
  Shared `signatures/inputs/external.ts:230–256` requires ownership for
  later calls. `command/links.ts` limits temporary adapters to calls
  during the operation. `src/selection/arguments.ts:138` checks native
  traits for closed classes and functions. `reader/native.ts:303`
  substitutes field types and `command/links.ts` uses Field.restricted.
- Shared attribute assembly checks unique C names and generic declarations.
  `src/emit/routine.ts:59` checks the ABI. The command test “private and
  public native C names are reserved before output” covers Rustdoc inputs.
  See [part 2](../design/lld/02-values.md#shared-inputs-and-current-limits)
  for the limits of source inspection.
- The published packages own their Rust implementations. See
  [library sources](libraries.md#cpu-vectors-memory-and-pointers).

## Remaining integration

Review refusal sites when the shared specification changes. GPU imports
have a permanent [target refusal](../design/lld/09-kernels.md).

## Verification

Run the groups in [part 8](../design/lld/08-tests.md) when the test hold ends.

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

Follow [part 7](../design/lld/07-command.md) for the bootstrap, the locked
native generations and the npm packages. Compare generation outputs, peak
memory and elapsed time. Verify notices, editor declarations, binaries,
runtime lookup and a new client after installation on Linux x64 and macOS
ARM64. Keep Linux ARM64 separate until its host row is ready.
