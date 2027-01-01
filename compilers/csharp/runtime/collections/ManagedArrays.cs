#nullable enable
using System;

namespace Tsonic.Runtime;

internal static class ManagedArrays
{
    internal static ListBlock<object, PlainItems<object>> Import<T>(T[] source)
    {
        ArgumentNullException.ThrowIfNull(source);
        var result = ListBlock<object, PlainItems<object>>.Create((uint)source.Length);
        try
        {
            for (uint i = 0; i < source.Length; ++i)
            {
                result.Element(i) = Managed.Required(source[i]);
            }
            return result.Take();
        }
        finally { result.End(); }
    }

    internal static T[] Export<T>(ListBlock<object, PlainItems<object>> source)
    {
        var result = new T[Capacity.Length(source.Count())];
        for (uint i = 0; i < result.Length; ++i) result[i] = (T)source.Element(i);
        return result;
    }
}
