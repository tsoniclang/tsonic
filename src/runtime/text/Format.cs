using System;
using System.Globalization;
using System.Numerics;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal unsafe partial struct Text
{
    [InlineArray(32)]
    private struct Characters { private char first; }

    internal struct Part
    {
        internal Text Source;
        internal uint Size;
        private Characters formatted;

        internal static Part Of(Text text) => new() { Source = text, Size = text.units };

        internal static Part Of(bool value)
        {
            Part part = default;
            var text = value ? "true" : "false";
            text.AsSpan().CopyTo(part.formatted);
            part.Size = (uint)text.Length;
            return part;
        }

        internal static Part Of<T>(T value) where T : IBinaryInteger<T>
        {
            Part part = default;
            if (!value.TryFormat(part.formatted, out int size, default, CultureInfo.InvariantCulture))
                throw new System.Diagnostics.UnreachableException();
            part.Size = (uint)size;
            return part;
        }

        internal static Part Of(double value) => Real(BitConverter.DoubleToUInt64Bits(value), 52);
        internal static Part Of(float value) => Real(BitConverter.SingleToUInt32Bits(value), 23);
        internal static Part Of(Half value) => Real(BitConverter.HalfToUInt16Bits(value), 10);
        internal static Part Brain(ushort bits) => Real(bits, 7);

        private static Part Real(ulong bits, int width)
        {
            Part part = default;
            part.Size = (uint)NumberText.Write(part.formatted, bits, width);
            return part;
        }

        internal readonly void Write(char* address)
        {
            if (Source.block == null)
            {
                for (int i = 0; i < Size; ++i) address[i] = formatted[i];
                return;
            }
            ulong bytes = (ulong)Size * sizeof(char);
            Buffer.MemoryCopy(Source.Data, address, bytes, bytes);
            TextBlock.Release(Source.block);
        }
    }

    internal static Text Single(Part part)
    {
        if (part.Source.block != null) return part.Source;
        if (part.Size == 0) return default;
        var result = new Text { block = TextBlock.Create(part.Size, false), units = part.Size };
        part.Write(result.Data);
        return result;
    }

    // Both inputs have already been evaluated and own their references.
    internal static Text Append(Text prefix, Text suffix, ref Text destination)
    {
        destination.End();
        ulong total = (ulong)prefix.units + suffix.units;
        if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        if (total == 0) return default;
        if (prefix.first != 0 || !TextBlock.Unique(prefix.block) || prefix.block->Capacity < total)
        {
            uint reserve = (uint)Math.Min(uint.MaxValue, Math.Max(total, (ulong)prefix.units * 2));
            var next = TextBlock.Create(reserve, false);
            ulong bytes = (ulong)prefix.units * sizeof(char);
            if (bytes != 0) Buffer.MemoryCopy(prefix.Data, next->Data, bytes, bytes);
            TextBlock.Release(prefix.block);
            prefix.block = next;
            prefix.first = 0;
        }
        ulong length = (ulong)suffix.units * sizeof(char);
        if (length != 0) Buffer.MemoryCopy(suffix.Data, prefix.Data + prefix.units, length, length);
        suffix.End();
        prefix.units = (uint)total;
        return prefix;
    }

    internal static Text Concat(ReadOnlySpan<Part> parts, ref Text destination)
    {
        // The parts own their text. Other live owners still prevent reuse.
        destination.End();
        return Concat(parts);
    }

    internal static Text Concat(ReadOnlySpan<Part> parts)
    {
        ulong total = 0;
        foreach (ref readonly Part part in parts) total += part.Size;
        if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        if (total == 0) return default;
        Text prefix = parts[0].Source;
        uint size = (uint)total;
        bool reuse = prefix.first == 0 && TextBlock.Unique(prefix.block) && prefix.block->Capacity >= size;
        uint reserve = (uint)Math.Min(uint.MaxValue, Math.Max(total, (ulong)prefix.units * 2));
        var output = new Text { block = reuse ? prefix.block : TextBlock.Create(reserve, false), units = size };
        uint next = reuse ? prefix.units : 0;
        for (int i = reuse ? 1 : 0; i < parts.Length; ++i)
        {
            ref readonly Part part = ref parts[i];
            part.Write(output.Data + next);
            next += part.Size;
        }
        return output;
    }
}
