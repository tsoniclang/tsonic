using System;

#nullable enable
namespace Tsonic.Generated;

internal static class TextArrays
{
    internal static string[] Export(ListBlock<Text, PlainItems<Text>> source) => Export(source.Part());

    internal static string[] Export(ReadOnlySpan<Text> source)
    {
        var result = new string[Capacity.Length(source.Count())];
        for (uint i = 0; i < result.Length; i++) result[i] = Text.Export(source.Element(i));
        return result;
    }

    internal static Fixed<Text, V0<Text>> Empty(string[] source)
    {
        ArgumentNullException.ThrowIfNull(source);
        return Fixed<Text, V0<Text>>.Create((uint)source.Length);
    }

    internal static Fixed<Text, S> FixedImport<S>(string[] source) where S : struct, Extent<Text,S>
    {
        ArgumentNullException.ThrowIfNull(source);
        var result = Fixed<Text, S>.Create((uint)source.Length);
        for (uint i = 0; i < source.Length; ++i) S.Write(ref result.Data)[(int)i] = Text.Import(source[i]);
        return result;
    }

    internal static ListBlock<Text, PlainItems<Text>>? ImportOptional(string[]? input) =>
        input is null ? null : Import(input);

    internal static ListBlock<Text, PlainItems<Text>> Import(string[] input, uint? extent = null)
    {
        ArgumentNullException.ThrowIfNull(input);
        if (extent.HasValue && input.Length != extent.Value)
            throw new InvalidOperationException("Native array length differs from declared extent");
        ListBlock<Text, PlainItems<Text>> result = default;
        foreach (string part in input) result.Add(Text.Import(part));
        return result;
    }
}
