#nullable enable
using System;

namespace Tsonic.Generated;

internal static class ManagedArrays
{
    internal static ListBlock<Managed, PlainItems<Managed>> Import<T>(T[] source)
    {
        ArgumentNullException.ThrowIfNull(source);
        var result = ListBlock<Managed, PlainItems<Managed>>.Create((uint)source.Length);
        try
        {
            for (uint i = 0; i < source.Length; ++i)
            {
                ArgumentNullException.ThrowIfNull(source[i]);
                result.Element(i) = Managed.Wrap(source[i]);
            }
            return result.Take();
        }
        finally { result.End(); }
    }

    internal static T[] Export<T>(ListBlock<Managed, PlainItems<Managed>> source)
    {
        var result = new T[Capacity.Length(source.Count())];
        for (uint i = 0; i < result.Length; ++i) result[i] = (T)source.Element(i).Value!;
        return result;
    }
}
