using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class IndexSample
{

    public static uint Sample(uint n)
    {
        uint[] row = { 4, 5, 1 };
        const int at = 2;
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            sum += row[at] * i;
        }
        return sum;
    }
}
