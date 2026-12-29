using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class AllocationSample
{
    private sealed record Box(uint Header, uint Value);
    public static uint Sample(uint n)
    {

        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            var pair = new Box(0, i);
            sum += pair.Value;
        }
        return sum;
    }
}
