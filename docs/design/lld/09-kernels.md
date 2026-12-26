# 9. GPU support

C# has no GPU support. A package that does not list C# as a target
fails the ordinary package check at import. The backend has no device
provider, shader generation, launch adapter or separate GPU diagnostic.
CPU vector operations are specified in [part 10](10-target-access.md).

For a checked program, inspect the reached external contracts before
projecting public signatures or resolving suppliers. A kernel parameter
or a device-site request gives CSHARP_LINK at the use with the message
“C# does not support GPU kernel launches. Use Mojo for GPU execution.”
