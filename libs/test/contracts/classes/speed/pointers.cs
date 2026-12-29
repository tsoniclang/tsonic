using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class PointersSample
{

    public static unsafe uint Sample(uint n)
    {

        uint sum = 0;
        for (uint i = 1; i <= n; ++i)
        {
            uint* p = (uint*)System.Runtime.InteropServices.NativeMemory.Alloc(sizeof(uint));
            try { *p = i; sum += *p; }
            finally { System.Runtime.InteropServices.NativeMemory.Free(p); }
        }
        return sum;
    }
}
