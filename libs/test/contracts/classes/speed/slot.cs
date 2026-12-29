using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class SlotSample
{

    public static uint Sample(uint n)
    {
        using var root = new ThreadLocal<uint>(() => 1u);
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            sum += root.Value * i;
        }
        return sum;
    }
}
