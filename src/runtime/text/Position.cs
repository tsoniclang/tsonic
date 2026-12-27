using System;

namespace Tsonic.Generated;

internal struct Position
{
    internal Text Source;
    internal uint Offset;

    internal Position(Text text, uint offset)
    {
        Source = text.Copy();
        Offset = offset;
    }

    internal readonly Position Copy() => new(Source, Offset);

    internal Position Take()
    {
        Position saved = this;
        this = default;
        return saved;
    }

    internal void End()
    {
        Source.End();
        Offset = 0;
    }

    internal void Set(Position next)
    {
        End();
        this = next;
    }
}

// Raw access follows the initialized range and owner rules in text/Text.cs.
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

    internal static Position? At16(Text value, uint offset)
    {
        if (offset > value.units) return null;
        unsafe { if (offset < value.units && char.IsLowSurrogate(value.Data[offset])) return null; }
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
        unsafe { if (char.IsLowSurrogate(value.Source.Data[offset])) --offset; }
        return new Position(value.Source, offset);
    }

    internal static uint? Code(Position value) =>
        value.Offset == value.Source.units ? null : CodeAt(value.Source, value.Offset);

    internal static Position? After(Position at, Text part) =>
        Matches(at.Source, at.Offset, part) ? new Position(at.Source, at.Offset + part.units) : null;

    internal static Position? Find(Text source, Text part, Position start, uint site) =>
        Locate(source, part, Offset16(source, start, site));

    internal static Position? Find(Text source, Text part)
    {
        if (part.units != 1 || source.units > int.MaxValue) return Locate(source, part, 0);
        unsafe
        {
            var span = new ReadOnlySpan<char>(source.Data, (int)source.units);
            int at = span.IndexOf(*part.Data);
            return at < 0 ? null : new Position(source, (uint)at);
        }
    }

    private static Position? Locate(Text source, Text part, uint start)
    {
        if (part.units == 0) return new Position(source, start);
        if (part.units > source.units) return null;
        if (source.units - start <= int.MaxValue && part.units <= int.MaxValue)
        {
            unsafe
            {
                var haystack = new ReadOnlySpan<char>(source.Data + start, (int)(source.units - start));
                int match = haystack.IndexOf(new ReadOnlySpan<char>(part.Data, (int)part.units));
                return match < 0 ? null : new Position(source, start + (uint)match);
            }
        }
        for (uint i = start; i <= source.units - part.units; ++i)
            if (Matches(source, i, part)) return new Position(source, i);
        return null;
    }

    internal static Position? FindLast(Text source, Text part)
    {
        if (part.units > source.units) return null;
        if (source.units <= int.MaxValue)
        {
            unsafe
            {
                var haystack = new ReadOnlySpan<char>(source.Data, (int)source.units);
                int match = haystack.LastIndexOf(new ReadOnlySpan<char>(part.Data, (int)part.units));
                return match < 0 ? null : new Position(source, (uint)match);
            }
        }
        uint at = source.units - part.units;
        while (true)
        {
            if (Matches(source, at, part)) return new Position(source, at);
            if (at == 0) return null;
            --at;
        }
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
        unsafe { return (uint)System.Text.Encoding.UTF8.GetByteCount(new ReadOnlySpan<char>(source.Data, (int)source.units)); }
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
