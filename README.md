# Tsonic C# target

This repository contains the design for generating C# for user-owned .NET 11 SDK
projects from Tsonic, with a managed library or a native application as
the result. The first compiler slices are under construction. The sources can be
checked with the existing JavaScript host. Generated application tests,
self-build and distribution are pending. Install Tsonic libraries through
npm. Their SDK projects declare native .NET dependencies for NuGet.

- [High-level design](docs/design/HLD.md) and [low-level design by subject](docs/design/HLD.md#2-direction-and-owners)
- [Command, settings and installation](docs/design/lld/07-command.md)
- [Native C# files](docs/design/lld/06-libraries.md) and [SDK output](docs/design/lld/01-output.md)
- [Library plan](docs/libraries.md) and [C# target scope](docs/design/lld/09-kernels.md)
- [Shared specification coverage](docs/design/coverage.md) and [decisions](docs/decisions.md)
- [Work plan](docs/work.md) and [tests and self-build](docs/design/lld/08-tests.md)
- [Trial measurements and limits](docs/design/measurements.md)

Tsonic owns native storage for lists, text and objects.
