# Mojo design coverage

Use the [Mojo design](HLD.md) for the target boundary, the
[writer entry map](hld/writer.md#body-entries) for every body,
[the forty decisions](hld/body-answers.md) for the fields and
[the fourteen readings](hld/body-readings.md) for the output.
The following index names evidence for the implementation. It records no test result.

| Shared responsibility | Native design | Evidence |
| --- | --- | --- |
| Closed demand, exports, attributes, locations and output | [1](hld/01-output.md) | declaration and entry identities, module paths, selected symbols and source locations |
| Scalar, aggregate, constant and packed representations | [2](hld/02-values.md), [2A](hld/02a-alternatives.md) | typed tags, field offsets, active moves, complete and partial construction |
| Grants, holes, saved projections and release order | [3](hld/03-loans-and-releases.md), [3A](hld/03a-projections.md) | retained origins, selected indices, error paths and deep release traces |
| Typed expressions, statements, calls, control and failures | [4](hld/04-functions.md) | single evaluation, selected body identities, branch and handler traces, original fault locations |
| Frames, launch, suspension, bounded jobs and retirement | [5](hld/05-tasks-and-threads.md), [executor contracts](lowering-tasks.md) | generation and cancellation, executor arguments, delivery and close |
| Native evidence, ABI and lifetime | [6](hld/06-libraries.md), [6A](hld/06a-boundaries.md), [provider contracts](lowering.md) | module identity, width, origin, argument order and transfer acceptance |
| Package and application construction | [7](hld/07-command.md) | source resolution, installed libraries, command and self-build |
| Testing and admissions | [8](hld/08-tests.md), [8A](hld/08a-dependencies.md) | inventories, fixtures and [measurements](measurements.md) |
| Kernel submission and device operations | [9](hld/09-kernels.md) | selected device methods, fault isolation and host publication |
| Machine actions and driver inputs | [10](hld/10-machine.md) | typed carrier, shape refusal, atomic orders, selected service ids and plain jobs |
