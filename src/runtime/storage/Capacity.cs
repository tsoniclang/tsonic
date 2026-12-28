using System;

namespace Tsonic.Generated;

internal static class Capacity
{
    internal static int Length(ulong count)
    {
        if (count > (uint)Array.MaxLength) Environment.FailFast("Tsonic storage exhausted");
        return (int)count;
    }

    internal static uint Grow(uint capacity, ulong required)
    {
        uint limit = (uint)Array.MaxLength;
        if (required > limit) Environment.FailFast("Tsonic storage exhausted");
        return (uint)Math.Min(limit, Math.Max(required, Math.Max(4UL, capacity * 2UL)));
    }
}
