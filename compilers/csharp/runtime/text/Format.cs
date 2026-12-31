using System;
using System.Globalization;
using System.Numerics;
using System.Runtime.CompilerServices;

namespace Tsonic.Runtime;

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
        private UInt128 bits;

        public static implicit operator Part(Text text) => Of(text);
        public static implicit operator Part(string text) => Of(Text.Literal(text));

        internal static Part Of(Text text) => new() { Source = text, Size = text.units };

        internal static Part Character(uint code)
        {
            Part part = default;
            part.Size = (uint)new System.Text.Rune((int)code).EncodeToUtf16(part.formatted);
            return part;
        }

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
            part.bits = UInt128.CreateTruncating(value);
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

        internal readonly void Write(Span<char> address)
        {
            if (integer)
            {
                if (negative) WriteInteger(address, unchecked((Int128)bits), Size);
                else WriteInteger(address, bits, Size);
                return;
            }
            if (Source.units == 0)
            {
                for (int i = 0; i < Size; ++i) address[i] = formatted[i];
                return;
            }
            Source.Data.CopyTo(address);
        }
    }

    internal static uint DecimalWidth<T>(T value) where T : IBinaryInteger<T>
    {
        bool negative = T.IsNegative(value);
        UInt128 bits = UInt128.CreateTruncating(value);
        UInt128 magnitude = negative ? unchecked(UInt128.Zero - bits) : bits;
        uint digits = negative ? 2U : 1U;
        for (; magnitude > ulong.MaxValue; magnitude /= 10) ++digits;
        for (ulong tail = (ulong)magnitude; tail >= 10; tail /= 10) ++digits;
        return digits;
    }

    private static void WriteInteger<T>(Span<char> next, T value, uint digits) where T : IBinaryInteger<T>
    {
        if (!value.TryFormat(next[..(int)digits], out int written, default, CultureInfo.InvariantCulture)
            || written != digits) throw new System.Diagnostics.UnreachableException();
    }

    internal static Text Integer<T>(ReadOnlySpan<Text> before, T value, ReadOnlySpan<Text> after)
        where T : IBinaryInteger<T>
    {
        uint digits = DecimalWidth(value);
        ulong units = (uint)digits;
        foreach (ref readonly Text item in before) units += item.units;
        foreach (ref readonly Text item in after) units += item.units;
        var result = Allocate(units, out var destination);
        var next = WriteTexts(destination, before);
        WriteInteger(next, value, digits);
        WriteTexts(next[(int)digits..], after);
        return result;
    }

    private static Span<char> WriteTexts(Span<char> next, ReadOnlySpan<Text> texts)
    {
        foreach (ref readonly Text item in texts)
        {
            item.Data.CopyTo(next);
            next = next[(int)item.units..];
        }
        return next;
    }

    internal static Text Single(Part part)
    {
        if (part.Source.units != 0 || part.Size == 0) return part.Source;
        var result = Allocate(part.Size, out var destination);
        part.Write(destination);
        return result;
    }

    internal static void Extend(ref Text prefix, Text suffix)
    {
        if (suffix.units == 0) return;
        if (prefix.units == 0) { prefix = suffix; return; }
        int end = (int)(prefix.first + prefix.units);
        if (prefix.backing is Buffer buffer && buffer.Reserve(end, (int)suffix.units))
        {
            suffix.Data.CopyTo(buffer.Data.AsSpan(end, (int)suffix.units));
            prefix.units += suffix.units;
            return;
        }

        var result = Allocate((ulong)prefix.units + suffix.units, out var destination, prefix.units * 2UL);
        prefix.Data.CopyTo(destination);
        suffix.Data.CopyTo(destination[(int)prefix.units..]);
        prefix = result;
    }

    internal static Text Concat(params ReadOnlySpan<Part> parts)
    {
        ulong total = 0;
        foreach (ref readonly Part part in parts) total += part.Size;
        var result = Allocate(total, out var destination);
        foreach (ref readonly Part part in parts)
        {
            part.Write(destination[..(int)part.Size]);
            destination = destination[(int)part.Size..];
        }
        return result;
    }
}
