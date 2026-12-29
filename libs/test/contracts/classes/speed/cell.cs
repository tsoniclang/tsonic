using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class CellSample
{
    private sealed class Cell { public uint Value; }
    public static uint Sample(uint n)
    {
        var c = new Cell();
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            c.Value = i;
            sum += c.Value;
        }
        return sum;
    }
}
