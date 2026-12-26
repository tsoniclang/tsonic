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
    // Claims protect the native cell. The GCHandle is released before freeing its storage.
    private unsafe Cell* cell;

    internal Root(T value, bool literal = false)
    {
        var handle = GCHandle.Alloc(value);
        unsafe
        {
            cell = Allocation.Create<Cell>(1);
            cell->Handle = handle;
            cell->Claims = literal ? -1 : 1;
        }
    }

    internal readonly T Value { get { unsafe { return (T)cell->Handle.Target!; } } }

    internal readonly Root<T> Copy()
    {
        unsafe
        {
            if (cell != null && Volatile.Read(ref cell->Claims) != -1 && Interlocked.Increment(ref cell->Claims) <= 1)
                Environment.FailFast("Tsonic storage exhausted");
        }
        return this;
    }

    internal void End()
    {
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
