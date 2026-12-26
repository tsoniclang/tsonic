using System;

#nullable enable
namespace Tsonic.Generated;

// Local native declarations use explicitly copied arrays. A described
// CLR array with managed identity uses its own provider type.
internal static class Arrays
{
    internal readonly ref struct Input(ListBlock<byte, PlainItems<byte>> source)
    {
        private readonly ListBlock<byte, PlainItems<byte>> value = source;
        public static implicit operator byte[](Input input) => Export(input.value);
        public static implicit operator ReadOnlySpan<byte>(Input input) => input.value.Part().ReadOnlySpan();
    }

    internal static T[][] Export<T>(Slice<ListBlock<T, PlainItems<T>>> source) where T : unmanaged
    {
        var parts = source.ReadOnlySpan();
        var result = new T[parts.Length][];
        for (int i = 0; i < parts.Length; ++i) result[i] = Export(parts[i]);
        return result;
    }

    internal static T[] Export<T>(ListBlock<T, PlainItems<T>> source) where T : unmanaged =>
        source.Part().ReadOnlySpan().ToArray();

    internal static ListBlock<T, PlainItems<T>>? ImportOptional<T>(T[]? input, uint? extent = null) where T : unmanaged =>
        input is null ? null : Import(input, extent);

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
