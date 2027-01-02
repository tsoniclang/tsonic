using System;

#nullable enable
namespace Tsonic.Runtime;

// Local native declarations use explicitly copied arrays. A described
// CLR array with managed identity uses its own provider type.
internal static class Arrays
{
    internal readonly ref struct Input(Slice<byte> source)
    {
        private readonly Slice<byte> value = source;
        public static implicit operator byte[](Input input) => Export(input.value);
        public static implicit operator ReadOnlySpan<byte>(Input input) => input.value.ReadOnlySpan();
    }

    internal static T[][] Export<T, Policy>(Slice<ListBlock<T, Policy>> source)
        where T : struct where Policy : struct, Items<T>
    {
        var parts = source.ReadOnlySpan();
        var result = new T[parts.Length][];
        for (int i = 0; i < parts.Length; ++i) result[i] = Export(parts[i]);
        return result;
    }

    internal static T[] Export<T, Policy>(ListBlock<T, Policy> source)
        where T : struct where Policy : struct, Items<T> => Export(source.Part());

    private static T[] Export<T>(Slice<T> source) where T : struct => source.ReadOnlySpan().ToArray();

    internal static T[]? CopyOptional<T>(T[]? input, uint? extent = null) where T : struct =>
        input is null ? null : Copy(input, extent);

    // The list that adopts the copy is its only owner.
    internal static T[] Copy<T>(T[] input, uint? extent = null) where T : struct
    {
        ArgumentNullException.ThrowIfNull(input);
        if (extent.HasValue && input.Length != extent.Value)
            throw new InvalidOperationException("Native array length differs from declared extent");
        return input.AsSpan().ToArray();
    }
}
