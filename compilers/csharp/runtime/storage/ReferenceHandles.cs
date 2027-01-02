using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Runtime;

internal static class ReferenceHandles
{
    private static readonly ConditionalWeakTable<object, object> owners = new();
    internal static object Gate => owners;

    internal static T Receive<T, C>(Owner<C> value, Func<T> create, Func<T, HandleCell<Owner<C>>> cell)
        where T : class where C : class, IShared<C>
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
