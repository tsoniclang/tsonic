using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class MutexSample
{

    public static uint Sample(uint n)
    {
        object gate = new();
        uint x = 0;
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            lock (gate) { sum += ++x; }
        }
        return sum;
    }
}
