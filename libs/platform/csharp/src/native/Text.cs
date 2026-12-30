#nullable enable
using System;
using System.Text;

namespace Tsonic.Platform;

public static class Text
{
    public static uint unitLength(string text) => (uint)text.Length;

    public static uint utf8Length(string text) => (uint)Encoding.UTF8.GetByteCount(text);

    public static uint? scalarAt(string text, uint offset) =>
        offset < text.Length && Rune.TryGetRuneAt(text, (int)offset, out Rune scalar)
            ? (uint)scalar.Value : null;

    public static string sliceUnits(string text, uint first, uint last)
    {
        if (first > last || last > text.Length ||
            (first < text.Length && char.IsLowSurrogate(text[(int)first])) ||
            (last < text.Length && char.IsLowSurrogate(text[(int)last])))
            throw new ArgumentOutOfRangeException();
        return text[(int)first..(int)last];
    }

    public static string scalarText(uint code) => new Rune(code).ToString();
}
