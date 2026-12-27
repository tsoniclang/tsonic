# Tsonic for C#

The compiler needs Linux x64 with glibc 2.38 or later, or Apple silicon with macOS 14.0 or later.
The application also needs a compatible .NET runtime. The provider libraries c-ares and nghttp2 require glibc 2.25 and 2.17 respectively on Linux. Both libraries and libcrypto target macOS 11.0 on Apple silicon.

Install `tsonic` and `@tsonic/csharp` with optional dependencies enabled.
Run `npx tsonic new csharp` and follow the printed platform setup.
Run `npx tsonic build` to generate source, then `dotnet build -c Release` to compile it.
