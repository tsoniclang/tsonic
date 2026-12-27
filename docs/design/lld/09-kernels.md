# 9. GPU support

Shared part 25 rejects GPU package imports during resolution. For published
programs apply [shared part 24, Selection](../../../../tsonic/spec/current/lld/24-native-targets.md#2-selection).
Use only `selection.kernels`. Refuse a required launch such as `gpu.each(n,step)`
with CSHARP_LINK at its host operation, or a required device execution
at its use. C# has no device provider. Emit no project on refusal.

Check feature descriptors separately. An unused device row makes no
request. Keep host uses of a provider distinct from device-only uses.
No device bodies, bindings, captures or plans need CLR storage.
CPU vector operations are specified in [part 10](10-target-access.md).
