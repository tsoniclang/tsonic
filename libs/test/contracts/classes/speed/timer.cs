using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class TimerSample
{

    public static async Task<uint> Sample(uint n)
    {

        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            await Task.Delay(1);
            sum += i;
        }
        return sum;
    }
}
