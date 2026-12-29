using System.Collections.Generic;
public static class AllocationCounts
{
    public sealed class Local { public uint Value; }
    public sealed class Shared { public uint Value; }
    public sealed class Protected { public readonly object Gate = new(); public uint Value; }
    public static Local LocalOwner(uint n) => new() { Value = n };
    public static Shared SharedOwner(uint n) => new() { Value = n };
    public static Protected Mutex(uint n) => new() { Value = n };
    public static Dictionary<uint, uint> Table(uint n)
    {
        var result = new Dictionary<uint, uint>(1000);
        for (uint i = 0; i < 1000; ++i) result[i] = unchecked(n + i);
        return result;
    }
}
