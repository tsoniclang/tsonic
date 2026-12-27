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
            part.Size = DecimalWidth(value);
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

    internal static uint DecimalWidth<T>(T value) where T : IBinaryInteger<T>
    {
        bool negative = T.IsNegative(value);
        ulong bits = ulong.CreateTruncating(value);
        ulong magnitude = negative ? unchecked(0UL - bits) : bits;
        uint digits = negative ? 2U : 1U;
        for (; magnitude >= 10; magnitude /= 10) ++digits;
        return digits;
    }

    private unsafe static void WriteInteger<T>(char* next, T value, uint digits) where T : IBinaryInteger<T>
    {
        if (!value.TryFormat(new Span<char>(next, (int)digits), out int written, default, CultureInfo.InvariantCulture)
            || written != digits) throw new System.Diagnostics.UnreachableException();
    }

    internal static Text Integer<T>(ReadOnlySpan<Text> before, T value, ReadOnlySpan<Text> after)
        where T : IBinaryInteger<T>
    {
        uint digits = DecimalWidth(value);
        ulong units = (uint)digits;
        foreach (ref readonly Text item in before) units += item.units;
        foreach (ref readonly Text item in after) units += item.units;
        if (units > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        unsafe
        {
            var result = new Text { block = TextBlock.Create((uint)units, false), units = (uint)units };
            char* next = WriteTexts(result.Data, before);
            WriteInteger(next, value, digits);
            WriteTexts(next + digits, after);
            return result;
        }
    }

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
        unsafe { if (part.Source.block != null) return part.Source; }
        if (part.Size == 0) return default;
        unsafe
        {
            var result = new Text { block = TextBlock.Create(part.Size, false), units = part.Size };
            part.Write(result.Data);
            return result;
        }
    }

    // Replace receives one prepared text. Its claim protects every
    // suffix unit, including a range in the destination's own block.
    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal static void Extend(ref Text prefix, Text suffix)
    {
        unsafe
        {
            if (suffix.units != 0)
            {
                ulong size = (ulong)prefix.units + suffix.units;
                bool unique = prefix.first == 0 && TextBlock.Unique(prefix.block);
                if (!unique || prefix.block->Capacity < size) Reserve(ref prefix, size, unique);
                ulong bytes = (ulong)suffix.units * sizeof(char);
                // A nonempty source owns a block. Reserve leaves a
                // private destination starting at zero, even for a view.
                Buffer.MemoryCopy(TextBlock.Data(suffix.block) + suffix.first, TextBlock.Data(prefix.block) + prefix.units, bytes, bytes);
                prefix.units = (uint)size;
            }
            TextBlock.Release(suffix.block);
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void Reserve(ref Text prefix, ulong needed, bool unique)
    {
        if (needed > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        uint size = (uint)Math.Min(uint.MaxValue, Math.Max(needed, (ulong)prefix.units * 2));
        if (unique) { unsafe { prefix.block = TextBlock.Resize(prefix.block, size); } return; }
        unsafe
        {
            var next = TextBlock.Create(size, false);
            ulong bytes = (ulong)prefix.units * sizeof(char);
            if (bytes != 0) Buffer.MemoryCopy(prefix.Data, TextBlock.Data(next), bytes, bytes);
            TextBlock.Release(prefix.block);
            prefix.first = 0;
            prefix.block = next;
        }
    }

    internal static Text Concat(ReadOnlySpan<Part> parts)
    {
        ulong total = 0;
        foreach (ref readonly Part part in parts) total += part.Size;
        if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        Text result = default;
        unsafe { if (total != 0) result.block = TextBlock.Create((uint)total, false); }
        foreach (ref readonly Part part in parts)
        {
            unsafe { part.Write(result.Data + result.units); }
            result.units += part.Size;
        }
        return result;
    }
}
