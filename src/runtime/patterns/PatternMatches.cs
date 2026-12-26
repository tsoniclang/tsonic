#nullable enable
using System;

namespace Tsonic.Generated;

internal partial struct Pattern
{
    internal static ListBlock<Text, TextItems> Divide(Text source, Pattern pattern)
    {
        ListBlock<Text, TextItems> parts = default;
        uint size = Text.Units(source), start = 0, at = 0;
        if (size == 0 && Test(pattern, source)) return parts;
        while (at < size && pattern.code.Value.Search(source, at) is { } result)
        {
            var range = result.Positions[0]!.Value;
            if (range.First == size) break;
            if (range.Last == start)
            {
                at += Text.Width(Text.CodeAt(source, at));
                continue;
            }
            parts.Add(Text.Section(source, new(start, range.First)));
            start = at = range.Last;
        }
        parts.Add(Text.Section(source, new(start, size)));
        return parts;
    }

    internal static Text Swap(Text source, Pattern pattern, Text value) =>
        Replace(source, pattern, false, value, null);

    internal static Text SwapAll(Text source, Pattern pattern, Text value) =>
        Replace(source, pattern, true, value, null);

    private static Text Replace(Text source, Pattern pattern, bool all, Text value, Func<Hit, Text>? rewrite)
    {
        uint start = 0, at = 0;
        ListBlock<Text, TextItems> pieces = default;
        try
        {
            while (pattern.code.Value.Search(source, at) is { } result)
            {
                var range = result.Positions[0]!.Value;
                if (start < range.First) pieces.Add(Text.Section(source, new(start, range.First)));
                if (rewrite == null) pieces.Add(value.Copy());
                else
                {
                    var hit = new Hit(source, result);
                    try { pieces.Add(rewrite(hit)); }
                    finally { hit.End(); }
                }
                start = range.Last;
                if (!all || !Advance(source, range, out at)) break;
            }
            if (start < Text.Units(source)) pieces.Add(Text.Section(source, new(start, Text.Units(source))));
            return Text.Join(pieces, default);
        }
        finally { pieces.End(); }
    }
}
