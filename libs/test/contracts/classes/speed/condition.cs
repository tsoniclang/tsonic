using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class ConditionSample
{

    public static uint Sample(uint n)
    {
        object gate = new();
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            lock (gate) { Monitor.Pulse(gate); }
            sum += i;
        }
        return sum;
    }
}
