# Tsonic for C# on macOS on Apple silicon

The compiler requires macOS 14.0 or later. The Node launcher requires macOS 13.5 or later.
The c-ares, nghttp2 and libcrypto libraries supplied by the providers target macOS 11.0. Check the .NET runtime requirements separately.

The `@tsonic/csharp` package selects this native compiler automatically.
Install `tsonic` and `@tsonic/csharp` together. Keep optional dependencies enabled.
