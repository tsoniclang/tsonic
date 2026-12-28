using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class ThreadsSample
{

    public static uint Sample(uint n)
    {

        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            uint input = i;
            uint result = 0;
            var job = new Thread(() => result = input);
            job.Start();
            job.Join();
            sum += result;
        }
        return sum;
    }
}
