# Tsonic for C# on Linux x64

The compiler requires glibc 2.38 or later.
The application libraries supplied by `@tsonic/node-csharp` require glibc 2.25 for c-ares and 2.17 for nghttp2. Check the .NET runtime requirements separately.

The `@tsonic/csharp` package selects this native compiler automatically.
Install `tsonic` and `@tsonic/csharp` together. Keep optional dependencies enabled.
