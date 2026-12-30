# Tsonic for C#

The compiler needs Linux x64 with glibc 2.38 or later, or Apple silicon with macOS 14.0 or later.
The application also needs a compatible .NET runtime.

Install `tsonic` and `@tsonic/csharp` with optional dependencies enabled.
Run `npx tsonic new csharp` and follow the printed platform setup.
Run `npx tsonic build` to generate source, then the `dotnet build` command it prints to compile it.
