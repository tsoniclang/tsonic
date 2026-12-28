using System;
using System.Security.Cryptography;

namespace Tsonic.Platform;

public static class Hash
{
    private static readonly ulong seed = BitConverter.ToUInt64(RandomNumberGenerator.GetBytes(sizeof(ulong)));
    public static ulong processSeed() => seed;
}
