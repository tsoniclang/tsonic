#nullable enable
using System;
using System.Collections.Generic;
using System.Numerics;

namespace Tsonic.Generated;

internal readonly record struct Extent(uint First, uint Last);

internal sealed partial class PatternProgram
{
    private abstract record Node;
    private sealed record Alternatives(Node[] Choices) : Node;
    private sealed record Series(Node[] Items) : Node;
    private sealed record Letter(Func<uint, bool> Includes) : Node;
    private sealed record Edge(char Kind) : Node;
    private sealed record Capture(int Index, Node Body) : Node;
    private sealed record Reference(int Index, string? Name) : Node;
    private sealed record Assertion(bool Negative, bool Back, Node Body) : Node;
    private sealed record Repeat(Node Body, BigInteger Min, BigInteger? Max, bool Greedy, int First, int Count) : Node;

    private readonly Node root;
    private readonly bool fold;
    private readonly bool lines;
    private readonly int groups;
    private readonly Dictionary<string, int> names;
    internal PatternProgram(string source, bool ignoreCase, bool multiline, bool dotAll)
    {
        var build = new Builder(source, ignoreCase, dotAll);
        root = build.Expression();
        groups = build.Groups;
        names = build.Names;
        fold = ignoreCase;
        lines = multiline;
    }

    internal sealed class Result
    {
        internal readonly Extent?[] Positions;
        private readonly Dictionary<string, int> names;

        internal Result(Extent?[] positions, Dictionary<string, int> names)
        {
            Positions = positions;
            this.names = names;
        }

        internal Extent? Group(uint index, uint site)
        {
            if (index >= Positions.Length) throw Fault.At(site, Messages.Group);
            return Positions[index];
        }

        internal Extent? Group(Text name, uint site)
        {
            if (!names.TryGetValue(Text.GroupName(name, site), out int index)) throw Fault.At(site, Messages.Group);
            return Positions[index];
        }
    }
}

internal partial struct Pattern
{
    private Root<PatternProgram> code;
    internal Pattern(string source, bool ignoreCase, bool multiline, bool dotAll, bool literal = false) =>
        code = new(new PatternProgram(source, ignoreCase, multiline, dotAll), literal);
    internal readonly Pattern Copy() => new() { code = code.Copy() };
    internal Pattern Take() { var old = this; this = default; return old; }
    internal void End() => code.End();
    internal void Set(Pattern value) { End(); this = value; }
}

internal struct Hit
{
    private Text source;
    private Root<PatternProgram.Result> data;
    internal Hit(Text source, PatternProgram.Result result)
    {
        this.source = source.Copy();
        data = new(result);
    }
    internal readonly Hit Copy() => new() { source = source.Copy(), data = data.Copy() };
    internal Hit Take() { var old = this; this = default; return old; }
    internal void End() { data.End(); source.End(); }
    internal void Set(Hit value) { End(); this = value; }

    private readonly Extent Range => data.Value.Positions[0]!.Value;
    internal readonly Text Value() => Text.Section(source, Range);
    internal readonly Position Start() => new(source, Range.First);
    internal readonly Position EndPosition() => new(source, Range.Last);
    private readonly Text? Part(Extent? span) => span is Extent e ? Text.Section(source, e) : null;
    private readonly Position? At(Extent? span, bool last) =>
        span is Extent e ? new Position(source, last ? e.Last : e.First) : null;
    internal readonly Text? Group(uint i, uint site) => Part(data.Value.Group(i, site));
    internal readonly Text? Group(Text name, uint site) => Part(data.Value.Group(name, site));
    internal readonly Position? First(uint i, uint site) => At(data.Value.Group(i, site), false);
    internal readonly Position? First(Text name, uint site) => At(data.Value.Group(name, site), false);
    internal readonly Position? Last(uint i, uint site) => At(data.Value.Group(i, site), true);
    internal readonly Position? Last(Text name, uint site) => At(data.Value.Group(name, site), true);
}

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    internal static Text Section(Text text, Extent range) => Portion(text, range.First, range.Last);
    internal static uint Before(Text text, uint index) { unsafe { return index - (char.IsLowSurrogate(text.Data[index - 1]) ? 2u : 1u); } }
    internal static string GroupName(Text text, uint site)
    {
        if (text.units > int.MaxValue) throw Fault.At(site, Messages.Group);
        unsafe { return text.units == 0 ? "" : new string(text.Data, 0, (int)text.units); }
    }
}
