#nullable enable
using System;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

// Move-only, with a synchronous platform release. Clear the handle before
// entering Dispose so cleanup cannot run twice if the provider reenters.
internal struct Foreign
{
    private GCHandle root;

    internal static Foreign Create(IDisposable value)
    {
        ArgumentNullException.ThrowIfNull(value);
        try { return new Foreign { root = GCHandle.Alloc(value) }; }
        catch { value.Dispose(); throw; }
    }

    internal static Foreign? Optional(IDisposable? value) => value == null ? null : Create(value);

    internal readonly T As<T>() where T : class, IDisposable => (T)root.Target!;

    // The generated adapter holds the object in a managed local.
    internal void Detach()
    {
        root.Free();
        root = default;
    }

    internal Foreign Take()
    {
        var old = this;
        this = default;
        return old;
    }

    internal void End()
    {
        if (!root.IsAllocated) return;
        var item = (IDisposable)root.Target!;
        Detach();
        item.Dispose();
    }

    internal void Set(Foreign next)
    {
        End();
        this = next;
    }
}
