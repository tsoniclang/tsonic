using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class OwnershipSample
{

    public static uint Sample(uint n)
    {
        uint a = 0;
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            uint old = a;
            a = i;
            sum += old;
        }
        return sum + a;
    }
}
