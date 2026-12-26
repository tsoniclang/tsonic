# 9. C# target scope

C# has no GPU support. A package that does not list C# as a target
fails the ordinary package check at import. The backend has no device
provider, shader generation, launch adapter or separate GPU diagnostic.
CPU vector operations are specified in [part 10](10-target-access.md).
