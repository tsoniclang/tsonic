using System;

namespace Tsonic.Platform;

public static class Hash
{
    public static uint textHash(ReadOnlySpan<char> text) => unchecked((uint)string.GetHashCode(text));
}
