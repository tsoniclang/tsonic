using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class ChannelSample
{

    public static async Task<uint> Sample(uint n)
    {
        var c = System.Threading.Channels.Channel.CreateBounded<uint>(1);
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            await c.Writer.WriteAsync(i);
            sum += await c.Reader.ReadAsync();
        }
        return sum;
    }
}
