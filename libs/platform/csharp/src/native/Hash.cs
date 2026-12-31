using System;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;

namespace Tsonic.Platform;

public static class Hash
{
    private static readonly ulong seed = BitConverter.ToUInt64(RandomNumberGenerator.GetBytes(sizeof(ulong)));
    public static ulong processSeed() => seed;

    // LLD §16. Preserve native UTF-16 code units even inside a pair.
    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    public static uint unitWord(ReadOnlySpan<char> text, uint offset)
    {
        if (offset >= (uint)text.Length) return 0;
        int index = (int)offset;
        uint low = text[index];
        return index + 1 < text.Length ? low | ((uint)text[index + 1] << 16) : low;
    }
}
