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

    internal static uint Offset16(Text value, Position at)
    {
        Text other = at.Source;
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            if (value.units != other.units || (value.Data != other.Data && Compare(value, other) != 0))
                throw new Fault(Messages.Foreign);
        }
        return at.Offset;
    }

    internal static int Compare(Position left, Position right) =>
        left.Offset.CompareTo(Offset16(left.Source, right));

    internal static Position? At16(Text value, uint offset)
    {
        if (offset > value.units) return null;
        // The text owner keeps the UTF-16 range live for this operation.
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
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { if (char.IsLowSurrogate(value.Source.Data[offset])) --offset; }
        return new Position(value.Source, offset);
    }

    internal static uint? Code(Position value) =>
        value.Offset == value.Source.units ? null : CodeAt(value.Source, value.Offset);

    internal static Position? After(Position at, Text part) =>
        Matches(at.Source, at.Offset, part) ? new Position(at.Source, at.Offset + part.units) : null;

    internal static Position? Find(Text source, Text part, Position start) =>
        Locate(source, part, Offset16(source, start));

    internal static Position? Find(Text source, Text part)
    {
        if (part.units != 1 || source.units > int.MaxValue) return Locate(source, part, 0);
        // The text owner keeps the UTF-16 range live for this operation.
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
            // The text owner keeps the UTF-16 range live for this operation.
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
            // The text owner keeps the UTF-16 range live for this operation.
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

    internal static uint SliceByteCount(Text source, Position start) =>
        SliceByteCount(source, Offset16(source, start), source.units);

    internal static uint SliceByteCount(Text source, Position start, Position end) =>
        SliceByteCount(source, Offset16(source, start), Offset16(source, end));

    private static uint SliceByteCount(Text source, uint first, uint last)
    {
        if (last < first) throw new Fault(Messages.Order);
        source.first += first;
        source.units = last - first;
        if (source.units > int.MaxValue / 3) return ByteCount(source);
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { return (uint)System.Text.Encoding.UTF8.GetByteCount(new ReadOnlySpan<char>(source.Data, (int)source.units)); }
    }

    internal static Text Slice(Text source, Position start) =>
        Portion(source, Offset16(source, start), source.units);

    internal static Text Slice(Text source, Position start, Position end) =>
        Portion(source, Offset16(source, start), Offset16(source, end));
}
