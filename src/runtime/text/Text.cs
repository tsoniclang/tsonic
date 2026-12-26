using System;

namespace Tsonic.Generated;

internal unsafe partial struct Text
{
    private TextBlock* block;
    private uint first;
    private uint units;
    private readonly char* Data => block == null ? null : block->Data + first;

    // A generated literal lives as long as the application.
    internal static Text Literal(string source)
    {
        if (source.Length == 0) return default;
        uint size = (uint)source.Length;
        var value = new Text { block = TextBlock.Create(size, true), units = size };
        source.AsSpan().CopyTo(new Span<char>(value.Data, source.Length));
        return value;
    }

    internal readonly Text Copy()
    {
        TextBlock.Keep(block);
        return this;
    }

    internal Text Take()
    {
        Text result = this;
        this = default;
        return result;
    }

    internal void End()
    {
        TextBlock.Release(block);
        this = default;
    }

    internal void Set(Text next)
    {
        End();
        this = next;
    }

    // Each part is transferred after all operand expressions have been evaluated.
    internal static Text Concat(ReadOnlySpan<Text> parts)
    {
        if (parts.IsEmpty) return default;
        ulong total = 0;
        foreach (ref readonly Text part in parts) total += part.units;
        if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        Text prefix = parts[0];
        if (total == 0) return default;
        uint size = (uint)total;
        bool reuse = prefix.first == 0 && TextBlock.Unique(prefix.block) && prefix.block->Capacity >= size;
        ulong doubled = (ulong)prefix.units * 2;
        uint reserve = (uint)Math.Min(uint.MaxValue, Math.Max(total, doubled));
        var output = new Text { block = reuse ? prefix.block : TextBlock.Create(reserve, false), units = size };
        uint next = reuse ? prefix.units : 0;
        for (int i = reuse ? 1 : 0; i < parts.Length; ++i)
        {
            Text part = parts[i];
            ulong bytes = (ulong)part.units * sizeof(char);
            if (bytes != 0) Buffer.MemoryCopy(part.Data, output.Data + next, bytes, bytes);
            next += part.units;
            part.End();
        }
        return output;
    }

    internal static bool IsEmpty(Text value) => value.units == 0;
    internal static uint Units(Text value) => value.units;
    internal static uint Width(uint code) => code < 0x10000 ? 1u : 2u;

    internal static uint CodeAt(Text value, uint index)
    {
        uint first = value.Data[index];
        if (first < 0xd800 || first >= 0xdc00) return first;
        return 0x10000u + ((first - 0xd800u) << 10) + value.Data[index + 1] - 0xdc00u;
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
