using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class CheckedSample
{

    public static uint Sample(uint n)
    {

        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            sum = checked(sum + i);
        }
        return sum;
    }
}
