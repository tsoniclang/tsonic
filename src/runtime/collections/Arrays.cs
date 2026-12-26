using System;

namespace Tsonic.Generated;

// Local native declarations use explicitly copied arrays. A described
// CLR array with managed identity uses its own provider type.
internal static class Arrays
{
    internal static T[] Export<T>(ListBlock<T, PlainItems<T>> source) where T : unmanaged =>
        source.Part().ReadOnlySpan().ToArray();

    internal static ListBlock<T, PlainItems<T>> Import<T>(T[] input, uint? extent = null) where T : unmanaged
    {
        ArgumentNullException.ThrowIfNull(input);
        if (extent.HasValue && input.Length != extent.Value)
            throw new InvalidOperationException("Native array length differs from declared extent");
        var result = ListBlock<T, PlainItems<T>>.Create((uint)input.Length);
        input.AsSpan().CopyTo(result.Part().Span());
        return result;
    }
}
