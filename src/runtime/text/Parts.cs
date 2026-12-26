using System;

namespace Tsonic.Generated;

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    internal static ListBlock<Text, TextItems> Split(Text source, Text separator)
    {
        if (separator.units == 0) throw new Fault(Messages.Separator);
        ListBlock<Text, TextItems> result = default;
        uint first = 0;
        for (uint at = 0; at < source.units;)
        {
            if (!Matches(source, at, separator))
            {
                ++at;
                continue;
            }
            result.Add(Portion(source, first, at));
            at += separator.units;
            first = at;
        }
        result.Add(Portion(source, first, source.units));
        return result;
    }

    internal static Text Join(ListBlock<Text, TextItems> values, Text separator) => Join(values.Part(), separator);

    internal static Text Join(Slice<Text> values, Text separator)
    {
        uint count = values.Count();
        if (count == 0) return default;
        ulong total = (ulong)(count - 1) * separator.units;
        for (uint i = 0; i < count; ++i)
        {
            if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
            total += values.At(i).units;
        }
        if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        if (total == 0) return default;
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            var result = new Text { block = TextBlock.Create((uint)total, false), units = (uint)total };
            uint at = 0;
            for (uint i = 0; i < count; ++i)
            {
                if (i != 0) WritePart(result.Data, ref at, separator);
                WritePart(result.Data, ref at, values.At(i));
            }
            return result;
        }
    }

    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe static void WritePart(char* destination, ref uint at, Text part)
    {
        if (part.units == 0) return;
        ulong bytes = (ulong)part.units * sizeof(char);
        Buffer.MemoryCopy(part.Data, destination + at, bytes, bytes);
        at += part.units;
    }
}
