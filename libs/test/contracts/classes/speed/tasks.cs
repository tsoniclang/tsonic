using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class TasksSample
{

    public static async Task<uint> Sample(uint n)
    {

        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            await Task.Yield();
            sum += i;
        }
        return sum;
    }
}
