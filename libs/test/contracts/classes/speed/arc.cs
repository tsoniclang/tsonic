using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class ArcSample
{
    private sealed record Box(uint Value);
    public static uint Sample(uint n)
    {
        var root = new Box(1);
        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            var alias = root;
            var weak = new WeakReference<Box>(alias);
            if (!weak.TryGetTarget(out var strong)) throw new InvalidOperationException();
            sum += strong.Value * i;
            GC.KeepAlive(root);
        }
        return sum;
    }
}
