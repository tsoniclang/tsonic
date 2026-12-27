using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// A live value reads initialized UTF-16 units [first, first + units)
// within Capacity. A null block denotes empty text. A literal, counted
// claim or loan from a live owner protects every read. Writers use fresh
// storage or an exclusive destination and initialize all units before
// publishing the new range. Never retain Data across growth or End.
internal partial struct Text
{
    private unsafe TextBlock* block;
    private uint first;
    private uint units;
    private unsafe readonly char* Data => block == null ? null : TextBlock.Data(block) + first;

    // A generated literal lives as long as the application.
    internal static Text Literal(string source)
    {
        if (source.Length == 0) return default;
        uint size = (uint)source.Length;
        unsafe
        {
            var value = new Text { block = TextBlock.Create(size, true), units = size };
            source.AsSpan().CopyTo(new Span<char>(value.Data, source.Length));
            return value;
        }
    }

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal readonly Text Copy()
    {
        unsafe { TextBlock.Keep(block); }
        return this;
    }

    internal Text Take()
    {
        Text result = this;
        this = default;
        return result;
    }

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal void End()
    {
        unsafe { TextBlock.Release(block); }
        this = default;
    }

    internal void Set(Text next)
    {
        End();
        this = next;
    }

    internal readonly bool Counted { get { unsafe { return TextBlock.Counted(block); } } }
    internal static bool IsEmpty(Text value) => value.units == 0;
    internal static uint Units(Text value) => value.units;
    internal static uint Width(uint code) => code < 0x10000 ? 1u : 2u;

    internal static uint CodeAt(Text value, uint index)
    {
        unsafe
        {
            uint first = value.Data[index];
            if (first < 0xd800 || first >= 0xdc00) return first;
            return 0x10000u + ((first - 0xd800u) << 10) + value.Data[index + 1] - 0xdc00u;
        }
    }

    internal readonly bool TryNextScalar(ref uint offset, out uint scalar)
    {
        if (offset == units) { scalar = default; return false; }
        scalar = CodeAt(this, offset);
        offset += Width(scalar);
        return true;
    }

    internal static uint CharacterCount(Text value)
    {
        uint count = 0;
        for (uint i = 0; i < value.units; i += Width(CodeAt(value, i))) ++count;
        return count;
    }

    private static ReadOnlySpan<char> BorrowedUnits(Text text)
    {
        if (text.units > int.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        unsafe { return new ReadOnlySpan<char>(text.Data, (int)text.units); }
    }

    // Three bytes per UTF-16 unit cover the worst case. A pair stays together.
    private static ReadOnlySpan<char> EncodingWindow(Text text, uint offset)
    {
        const uint max = int.MaxValue / 3;
        text.first += offset;
        text.units -= offset;
        if (text.units > max)
        {
            text.units = max;
            if (char.IsHighSurrogate(BorrowedUnits(text)[^1])) --text.units;
        }
        return BorrowedUnits(text);
    }

    internal static uint ByteCount(Text value)
    {
        ulong bytes = 0;
        for (uint i = 0; i < value.units;)
        {
            var part = EncodingWindow(value, i);
            bytes += (uint)System.Text.Encoding.UTF8.GetByteCount(part);
            i += (uint)part.Length;
        }
        if (bytes > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        return (uint)bytes;
    }
}
