using System;

namespace Tsonic.Generated;

// Local native declarations use explicitly copied arrays. A described
// CLR array with managed identity uses its own provider type.
internal static class Arrays
{
    internal static T[] Export<T>(ListBlock<T, PlainItems<T>> source) where T : unmanaged =>
        source.Part().ReadOnlySpan().ToArray();

    internal static ListBlock<T, PlainItems<T>> Import<T>(T[] input) where T : unmanaged
    {
        ArgumentNullException.ThrowIfNull(input);
        var result = ListBlock<T, PlainItems<T>>.Create((uint)input.Length);
        input.AsSpan().CopyTo(result.Part().Span());
        return result;
    }
}
