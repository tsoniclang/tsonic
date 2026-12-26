#nullable enable
using System;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

// Move-only, with a synchronous platform release. Clear the handle before
// entering Dispose so cleanup cannot run twice if the provider reenters.
internal struct Foreign
{
    private GCHandle root;

    // A GC handle keeps the supplier alive. Address<Text> must also keep
    // its physical location across compacting collections and owner moves.
    private sealed class Owner(IDisposable item)
    {
        internal readonly IDisposable Item = item;
        private System.Collections.Generic.Dictionary<string, nint>? loans;

        internal Address<Text> Borrow(string value)
        {
            loans ??= new(StringComparer.Ordinal);
            if (!loans.TryGetValue(value, out var address))
            {
                // The owner keeps a stable native address until transfer or release.
                unsafe
                {
                    var cell = (Text*)NativeMemory.AllocZeroed((nuint)sizeof(Text));
                    try
                    {
                        *cell = Text.Import(value);
                        address = (nint)cell;
                        loans.Add(value, address);
                    }
                    catch
                    {
                        cell->End();
                        NativeMemory.Free(cell);
                        throw;
                    }
                }
            }
            // The owner keeps a stable native address until transfer or release.
            unsafe { return Address.Of(in *(Text*)address); }
        }

        internal void Release()
        {
            if (loans == null) return;
            foreach (var address in loans.Values)
            {
                // The owner keeps a stable native address until transfer or release.
                unsafe { ((Text*)address)->End(); }
                // The owner keeps a stable native address until transfer or release.
                unsafe { NativeMemory.Free((void*)address); }
            }
            loans = null;
        }
    }

    private readonly Owner Target => (Owner)root.Target!;
    internal readonly Address<Text> Borrow(string value) => Target.Borrow(value);

    internal static Foreign Create(IDisposable value)
    {
        ArgumentNullException.ThrowIfNull(value);
        try { return new Foreign { root = GCHandle.Alloc(new Owner(value)) }; }
        catch { value.Dispose(); throw; }
    }

    internal static Foreign? Optional(IDisposable? value) => value == null ? null : Create(value);

    internal readonly T As<T>() where T : class, IDisposable => (T)Target.Item;

    // The generated adapter holds the object in a managed local.
    internal void Detach()
    {
        Target.Release();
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
        var item = Target.Item;
        Detach();
        item.Dispose();
    }

    internal void Set(Foreign next)
    {
        End();
        this = next;
    }
}
