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
    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe TextBlock* block;
    private uint first;
    private uint units;
    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe readonly char* Data => block == null ? null : block->Data + first;

    // A generated literal lives as long as the application.
    internal static Text Literal(string source)
    {
        if (source.Length == 0) return default;
        uint size = (uint)source.Length;
        // The text owner keeps the UTF-16 range live for this operation.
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
        // The text owner keeps the UTF-16 range live for this operation.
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
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { TextBlock.Release(block); }
        this = default;
    }

    internal void Set(Text next)
    {
        End();
        this = next;
    }

    // The text owner keeps the UTF-16 range live for this operation.
    internal readonly bool Counted { get { unsafe { return TextBlock.Counted(block); } } }
    internal static bool IsEmpty(Text value) => value.units == 0;
    internal static uint Units(Text value) => value.units;
    internal static uint Width(uint code) => code < 0x10000 ? 1u : 2u;

    internal static uint CodeAt(Text value, uint index)
    {
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            uint first = value.Data[index];
            if (first < 0xd800 || first >= 0xdc00) return first;
            return 0x10000u + ((first - 0xd800u) << 10) + value.Data[index + 1] - 0xdc00u;
        }
    }

    internal static uint CharacterCount(Text value)
    {
        uint count = 0;
        for (uint i = 0; i < value.units; i += Width(CodeAt(value, i))) ++count;
        return count;
    }

    internal static uint ByteCount(Text value)
    {
        ulong bytes = 0;
        for (uint i = 0; i < value.units;)
        {
            uint code = CodeAt(value, i);
            bytes += code <= 0x7f ? 1u : code <= 0x7ff ? 2u : code <= 0xffff ? 3u : 4u;
            i += Width(code);
        }
        if (bytes > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        return (uint)bytes;
    }
}
