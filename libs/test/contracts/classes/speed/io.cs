using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class IoSample
{

    public static uint Sample(uint n)
    {

        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            using var lease = new Microsoft.Win32.SafeHandles.SafeFileHandle((nint)1, false);
            sum += (uint)lease.DangerousGetHandle() * i;
        }
        return sum;
    }
}
