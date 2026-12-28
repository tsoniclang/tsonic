using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal static class ReferenceHandles
{
    private static readonly ConditionalWeakTable<object, object> owners = new();
    internal static object Gate => owners;

    internal static T Receive<T>(Owner value, Func<T> create, Func<T, HandleCell<Owner>> cell) where T : class
    {
        lock (owners)
        {
            var key = value.Identity ?? throw new InvalidOperationException("Empty reference");
            T target = (T)owners.GetValue(key, _ => create());
            cell(target).Attach(value);
            return target;
        }
    }
}
