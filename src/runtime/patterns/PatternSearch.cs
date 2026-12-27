#nullable enable
namespace Tsonic.Generated;

internal sealed partial class PatternProgram
{
    internal Result? Search(Text source, uint start)
    {
        var machine = new Machine(this, source);
        while (true)
        {
            var result = machine.Run(start);
            if (result != null || start == Text.Units(source)) return result;
            start += Text.Width(Text.CodeAt(source, start));
        }
    }
}

internal partial struct Pattern
{
    internal static bool Test(Pattern pattern, Text source) =>
        pattern.code.Value.Search(source, 0) != null;

    internal static Hit? Find(Pattern pattern, Text source) => Locate(pattern, source, 0);
    internal static Hit? Find(Pattern pattern, Text source, Position start, uint site) =>
        Locate(pattern, source, Text.Offset16(source, start, site));

    private static Hit? Locate(Pattern pattern, Text source, uint start) =>
        pattern.code.Value.Search(source, start) is { } result ? new Hit(source, result) : null;

    private static bool Advance(Text source, Extent range, out uint at)
    {
        at = range.Last;
        if (at != range.First) return true;
        if (at == Text.Units(source)) return false;
        at += Text.Width(Text.CodeAt(source, at));
        return true;
    }
}
