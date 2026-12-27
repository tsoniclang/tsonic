using System;
using System.Threading;

namespace Tsonic.Generated;

internal struct Count
{
    private long value;

    internal void Initialize() => value = 1;

    // Increment only a live count. In particular, zero strong owners is irreversible.
    internal bool Keep(bool cross)
    {
        if (!cross)
        {
            if (value == 0) return false;
            if (value == long.MaxValue) Environment.FailFast("Tsonic storage exhausted");
            ++value;
            return true;
        }
        long old = Volatile.Read(ref value);
        while (old != 0)
        {
            if (old == long.MaxValue) Environment.FailFast("Tsonic storage exhausted");
            long seen = Interlocked.CompareExchange(ref value, old + 1, old);
            if (seen == old) return true;
            old = seen;
        }
        return false;
    }

    internal bool Last(bool cross) => (cross ? Interlocked.Decrement(ref value) : --value) == 0;
}
