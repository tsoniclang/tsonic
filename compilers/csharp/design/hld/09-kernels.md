# 9. GPU support

The device contract rejects GPU package imports during resolution. For published
programs apply [the selection contract](../../../shared/design/lld/program/targets/publication/select.ts).
C# has no device provider. Before Supply refuse the first selected demand
for Placement, DeviceCode or Device with CSHARP_LINK at its origin. For
`gpu.each(n,step)` this is the host launch. Return no project. Only a
writer of device code needs the corresponding plan in `selection.facts.kernels`.

An unselected launch makes no request. Capability describes a feature
already checked by shared. It requires no device link. An independent host
use still goes through Supply. No device bodies, bindings, captures or
plans need CLR storage. See [part 10](10-target-access.md) for CPU vectors.

## Source case

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Kernel launch | `launch(kernel)` | Launch, fixed function, device entry, captures, access and feature plan | Refuse at the launch with CSHARP_LINK. There is no C# device entry. |
