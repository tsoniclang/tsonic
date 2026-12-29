# Mojo design coverage

The [high-level design](HLD.md) sets the boundary. This index locates the native decisions, generated-source checks and program observations. It records no test result.

| Shared responsibility | Native design | Evidence |
| --- | --- | --- |
| Closed demand, exports, attributes, locations and output | [1](lld/01-output.md) | declaration and entry identities, module paths, selected symbols and source locations |
| Scalar, aggregate, constant and packed representations | [2](lld/02-values.md), [2A](lld/02a-alternatives.md) | typed tags, field offsets, active moves, complete and partial construction |
| Grants, holes, saved projections and release order | [3](lld/03-loans-and-releases.md), [3A](lld/03a-projections.md) | retained origins, selected indices, error paths and deep release traces |
| Operations, ordinary instances, calls, control and failures | [4](lld/04-functions.md) | single evaluation, closed clone ids, branch and handler traces, original fault locations |
| Frames, launch, suspension, bounded jobs and retirement | [5](lld/05-tasks-and-threads.md) | generation and cancellation, executor arguments, delivery and close |
| Native evidence, ABI and lifetime | [6](lld/06-libraries.md), [6A](lld/06a-boundaries.md) | module identity, width, origin, argument order and transfer acceptance |
| Package and application construction | [7](lld/07-command.md) | source resolution, installed libraries, command and self-build |
| Testing and admissions | [8](lld/08-tests.md), [8A](lld/08a-dependencies.md) | inventories, fixtures and [measurements](measurements.md) |
| Kernel submission and device operations | [9](lld/09-kernels.md) | selected device methods, fault isolation and host publication |
| Machine actions and driver inputs | [10](lld/10-machine.md) | typed carrier, shape refusal, atomic orders, selected service ids and plain jobs |
