using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class MapSample
{

    public static uint Sample(uint n)
    {
        var map = new Dictionary<uint, uint>();
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            map[i] = i;
            sum += map[i];
        }
        return sum;
    }
}
