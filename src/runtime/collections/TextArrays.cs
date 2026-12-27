using System;

#nullable enable
namespace Tsonic.Generated;

internal static class TextArrays
{
    internal static string[] Export(ListBlock<Text, TextItems> source) => Export(source.Part());

    internal static string[] Export(Slice<Text> source)
    {
        var result = new string[Allocation.Length(source.Count())];
        for (uint i = 0; i < result.Length; i++) result[i] = Text.Export(source.Element(i));
        return result;
    }

    internal static Fixed<Text, V0<Text>> Empty(string[] source)
    {
        ArgumentNullException.ThrowIfNull(source);
        return Fixed<Text, V0<Text>>.Create((uint)source.Length);
    }

    internal static OwnedFixed<Text, S, TextItems> FixedImport<S>(string[] source) where S : unmanaged
    {
        ArgumentNullException.ThrowIfNull(source);
        var result = OwnedFixed<Text, S, TextItems>.Create((uint)source.Length);
        try
        {
            for (uint i = 0; i < source.Length; ++i) result.Element(i) = Text.Import(source[i]);
            return result.Take();
        }
        finally { result.End(); }
    }

    internal static ListBlock<Text, TextItems>? ImportOptional(string[]? input) =>
        input is null ? null : Import(input);

    internal static ListBlock<Text, TextItems> Import(string[] input, uint? extent = null)
    {
        ArgumentNullException.ThrowIfNull(input);
        if (extent.HasValue && input.Length != extent.Value)
            throw new InvalidOperationException("Native array length differs from declared extent");
        ListBlock<Text, TextItems> result = default;
        try
        {
            foreach (string part in input) result.Add(Text.Import(part));
            return result.Take();
        }
        finally { result.End(); }
    }
}
