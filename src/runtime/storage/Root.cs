using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace Tsonic.Generated;

// Each copy owns a claim. Only the final release frees the strong root.
internal struct Root<T> where T : class
{
    private struct Cell
    {
        internal GCHandle Handle;
        internal long Claims;
    }
    // The owner keeps a stable native address until transfer or release.
    private unsafe Cell* cell;

    internal Root(T value, bool literal = false)
    {
        var handle = GCHandle.Alloc(value);
        // The owner keeps a stable native address until transfer or release.
        unsafe { cell = Allocation.Create<Cell>(1); }
        // The owner keeps a stable native address until transfer or release.
        unsafe { cell->Handle = handle; }
        // The owner keeps a stable native address until transfer or release.
        unsafe { cell->Claims = literal ? -1 : 1; }
    }

    // The owner keeps a stable native address until transfer or release.
    internal readonly T Value { get { unsafe { return (T)cell->Handle.Target!; } } }

    internal readonly Root<T> Copy()
    {
        // The owner keeps a stable native address until transfer or release.
        unsafe
        {
            if (cell != null && Volatile.Read(ref cell->Claims) != -1 && Interlocked.Increment(ref cell->Claims) <= 1)
                Environment.FailFast("Tsonic storage exhausted");
        }
        return this;
    }

    internal void End()
    {
        // The owner keeps a stable native address until transfer or release.
        unsafe
        {
            var old = cell;
            cell = null;
            if (old == null || Volatile.Read(ref old->Claims) == -1 || Interlocked.Decrement(ref old->Claims) != 0) return;
            old->Handle.Free();
            Allocation.Free(old);
        }
    }
}
