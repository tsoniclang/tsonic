using System;

#nullable enable
namespace Tsonic.Runtime;

internal static class TextArrays
{
    internal static string[] Export<Policy>(ListBlock<string, Policy> source) where Policy : struct, Items<string> =>
        Export(source.Part());

    internal static string[] Export(ReadOnlySpan<string> source) => source.ToArray();

    internal static Fixed<string, V0<string>> Empty(string[] source)
    {
        ArgumentNullException.ThrowIfNull(source);
        return Fixed<string, V0<string>>.Create((uint)source.Length);
    }

    internal static Fixed<string, S> FixedImport<S>(string[] source) where S : struct, Extent<string,S>
    {
        ArgumentNullException.ThrowIfNull(source);
        var result = Fixed<string, S>.Create((uint)source.Length);
        for (uint i = 0; i < source.Length; ++i) S.Write(ref result.Data)[(int)i] = StringBoundary.Import(source[i]);
        return result;
    }

    internal static string[]? CopyOptional(string[]? input, uint? extent = null) =>
        input is null ? null : Copy(input, extent);

    internal static string[] Copy(string[] input, uint? extent = null)
    {
        ArgumentNullException.ThrowIfNull(input);
        if (extent.HasValue && input.Length != extent.Value)
            throw new InvalidOperationException("Native array length differs from declared extent");
        var result = new string[input.Length];
        for (int i = 0; i < input.Length; ++i) result[i] = StringBoundary.Import(input[i]);
        return result;
    }
}
