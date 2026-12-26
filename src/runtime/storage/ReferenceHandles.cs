using System;
using System.Collections.Generic;

namespace Tsonic.Generated;

internal unsafe partial struct Owner
{
    static partial void Forget(nint address) => ReferenceHandles.Forget(address);
}

// Only reference identities survive a transfer. Remove the weak entry
// before a freed address can be reused by a different object.
internal static class ReferenceHandles
{
    private static readonly Dictionary<nint, WeakReference<object>> owners = new();
    internal static object Gate => owners;

    internal static void Forget(nint address)
    {
        lock (owners) owners.Remove(address);
    }

    internal static T Receive<T>(Owner value, Func<T> create, Func<T, HandleCell<Owner>> cell) where T : class
    {
        lock (owners)
        {
            nint key = value.Identity;
            if (key == 0) throw new InvalidOperationException("Empty reference");
            T target;
            if (owners.TryGetValue(key, out var weak) && weak.TryGetTarget(out var live)) target = (T)live;
            else
            {
                target = create();
                owners[key] = new WeakReference<object>(target);
            }
            cell(target).Attach(value);
            return target;
        }
    }
}
