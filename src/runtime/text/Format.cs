using System;
using System.Globalization;
using System.Numerics;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    [InlineArray(32)]
    private struct Characters { private char first; }

    internal struct Part
    {
        internal Text Source;
        internal uint Size;
        private Characters formatted;
        private bool integer, negative;
        private ulong bits;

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
            part.integer = true;
            part.negative = T.IsNegative(value);
            part.bits = ulong.CreateTruncating(value);
            part.Size = Width(value);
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

        // The text owner keeps the UTF-16 range live for this operation.
        internal unsafe readonly void Write(char* address)
        {
            if (integer)
            {
                if (negative) WriteInteger(address, unchecked((long)bits), Size);
                else WriteInteger(address, bits, Size);
                return;
            }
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

    private static uint Width<T>(T value) where T : IBinaryInteger<T>
    {
        bool negative = T.IsNegative(value);
        ulong bits = ulong.CreateTruncating(value);
        ulong magnitude = negative ? unchecked(0UL - bits) : bits;
        uint digits = negative ? 2U : 1U;
        for (; magnitude >= 10; magnitude /= 10) ++digits;
        return digits;
    }

    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe static void WriteInteger<T>(char* next, T value, uint digits) where T : IBinaryInteger<T>
    {
        if (!value.TryFormat(new Span<char>(next, (int)digits), out int written, default, CultureInfo.InvariantCulture)
            || written != digits) throw new System.Diagnostics.UnreachableException();
    }

    internal static Text Integer<T>(ReadOnlySpan<Text> before, T value, ReadOnlySpan<Text> after)
        where T : IBinaryInteger<T>
    {
        uint digits = Width(value);
        ulong units = (uint)digits;
        foreach (ref readonly Text item in before) units += item.units;
        foreach (ref readonly Text item in after) units += item.units;
        if (units > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            var result = new Text { block = TextBlock.Create((uint)units, false), units = (uint)units };
            char* next = WriteTexts(result.Data, before);
            WriteInteger(next, value, digits);
            WriteTexts(next + digits, after);
            return result;
        }
    }

    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe static char* WriteTexts(char* next, ReadOnlySpan<Text> texts)
    {
        foreach (ref readonly Text item in texts)
        {
            ulong bytes = (ulong)item.units * sizeof(char);
            if (bytes != 0) Buffer.MemoryCopy(item.Data, next, bytes, bytes);
            next += item.units;
            TextBlock.Release(item.block);
        }
        return next;
    }

    internal static Text Single(Part part)
    {
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { if (part.Source.block != null) return part.Source; }
        if (part.Size == 0) return default;
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            var result = new Text { block = TextBlock.Create(part.Size, false), units = part.Size };
            part.Write(result.Data);
            return result;
        }
    }

    // Both inputs have already been evaluated and own their references.
    internal static Text Append(Text prefix, Text suffix, ref Text destination)
    {
        destination.End();
        Text result = Grow(prefix, suffix);
        suffix.End();
        return result;
    }

    internal static Text Extend(Text suffix, ref Text destination)
    {
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { if (destination.block == suffix.block) return Append(destination.Take(), suffix.Copy(), ref destination); }
        return Grow(destination.Take(), suffix);
    }

    private static Text Grow(Text prefix, Text suffix)
    {
        if (suffix.units == 0) return prefix;
        uint size = prefix.units + suffix.units;
        if (size < prefix.units) Environment.FailFast("Tsonic storage exhausted");
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            bool unique = prefix.first == 0 && prefix.block != suffix.block && TextBlock.Unique(prefix.block);
            if (!unique || prefix.block->Capacity < size) Reserve(ref prefix, size, unique);
        }
        ulong bytes = (ulong)suffix.units * sizeof(char);
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { Buffer.MemoryCopy(suffix.Data, prefix.Data + prefix.units, bytes, bytes); }
        prefix.units = size;
        return prefix;
    }

    private static void Reserve(ref Text prefix, uint needed, bool unique)
    {
        uint size = (uint)Math.Min(uint.MaxValue, Math.Max(needed, (ulong)prefix.units * 2));
        if (unique) { unsafe { /* The text owner keeps the UTF-16 range live for this operation. */ prefix.block = TextBlock.Resize(prefix.block, size); } return; }
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            var next = TextBlock.Create(size, false);
            ulong bytes = (ulong)prefix.units * sizeof(char);
            if (bytes != 0) Buffer.MemoryCopy(prefix.Data, next->Data, bytes, bytes);
            TextBlock.Release(prefix.block);
            prefix.first = 0;
            prefix.block = next;
        }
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
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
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
}
