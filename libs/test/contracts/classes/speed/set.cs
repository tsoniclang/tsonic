using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class SetSample
{

    public static uint Sample(uint n)
    {
        var seen = new HashSet<uint>();
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            seen.Add(i);
            if (seen.Contains(i)) sum += i;
        }
        return sum;
    }
}
