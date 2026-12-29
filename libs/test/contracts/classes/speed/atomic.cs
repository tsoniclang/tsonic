using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class AtomicSample
{

    public static uint Sample(uint n)
    {
        int x = 1;
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            sum += (uint)(Interlocked.Increment(ref x) - 1);
        }
        return sum;
    }
}
