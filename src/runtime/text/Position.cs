using System;

namespace Tsonic.Generated;

internal readonly record struct Position(Text Source, uint Offset);

internal partial struct Text
{
    internal static Position Start(Text value) => new(value, 0);
    internal static Position Finish(Text value) => new(value, value.units);

    internal static uint Offset16(Text value, Position at, uint site)
    {
        if (!Equal(value, at.Source)) throw Fault.At(site, Messages.Foreign);
        return at.Offset;
    }

    internal static bool Equal(Position left, Position right, uint site) =>
        left.Offset == Offset16(left.Source, right, site);

    internal static int Compare(Position left, Position right, uint site) =>
        left.Offset.CompareTo(Offset16(left.Source, right, site));

    internal static uint Offset8(Text value, Position at, uint site) =>
        SliceByteCount(value, 0, Offset16(value, at, site), site);

    internal static Position? At8(Text value, uint bytes)
    {
        uint offset = 0;
        while (bytes != 0)
        {
            if (!value.TryNextScalar(ref offset, out uint code)) return null;
            uint width = (uint)new System.Text.Rune((int)code).Utf8SequenceLength;
            if (bytes < width) return null;
            bytes -= width;
        }
        return new Position(value, offset);
    }

    internal static Position? At16(Text value, uint offset)
    {
        if (offset > value.units) return null;
        if (offset < value.units && char.IsLowSurrogate(value.Data[(int)offset])) return null;
        return new Position(value, offset);
    }

    internal static Position? Next(Position value)
    {
        if (value.Offset == value.Source.units) return null;
        return new Position(value.Source, value.Offset + Width(CodeAt(value.Source, value.Offset)));
    }

    internal static Position? Previous(Position value)
    {
        if (value.Offset == 0) return null;
        uint offset = value.Offset - 1;
        if (char.IsLowSurrogate(value.Source.Data[(int)offset])) --offset;
        return new Position(value.Source, offset);
    }

    internal static uint? Code(Position value) =>
        value.Offset == value.Source.units ? null : CodeAt(value.Source, value.Offset);

    internal static Position? After(Position at, Text part) =>
        Matches(at.Source, at.Offset, part) ? new Position(at.Source, at.Offset + part.units) : null;

    internal static Position? Find(Text source, Text part, Position start, uint site) =>
        Locate(source, part, Offset16(source, start, site));

    internal static Position? Find(Text source, Text part) => Locate(source, part, 0);

    private static Position? Locate(Text source, Text part, uint start)
    {
        int match = source.Data[(int)start..].IndexOf(part.Data);
        return match < 0 ? null : new Position(source, start + (uint)match);
    }

    internal static Position? FindLast(Text source, Text part)
    {
        int match = source.Data.LastIndexOf(part.Data);
        return match < 0 ? null : new Position(source, (uint)match);
    }

    internal static uint SliceByteCount(Text source, Position start, uint site) =>
        SliceByteCount(source, Offset16(source, start, site), source.units, site);

    internal static uint SliceByteCount(Text source, Position start, Position end, uint site) =>
        SliceByteCount(source, Offset16(source, start, site), Offset16(source, end, site), site);

    private static uint SliceByteCount(Text source, uint first, uint last, uint site)
    {
        if (last < first) throw Fault.At(site, Messages.Order);
        source.first += first;
        source.units = last - first;
        if (source.units > int.MaxValue / 3) return ByteCount(source);
        return (uint)System.Text.Encoding.UTF8.GetByteCount(source.Data);
    }

    internal static Text Slice(Text source, Position start, uint site) =>
        Portion(source, Offset16(source, start, site), source.units);

    internal static Text Slice(Text source, Position start, Position end, uint site)
    {
        uint first = Offset16(source, start, site);
        uint last = Offset16(source, end, site);
        if (last < first) throw Fault.At(site, Messages.Order);
        return Portion(source, first, last);
    }
}
