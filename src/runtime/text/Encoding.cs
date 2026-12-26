using System;
using System.Buffers;
using System.Text;

namespace Tsonic.Generated;

// Give Rune one scalar at a time. The native input can be longer than an SDK span.
// Raw access follows the initialized range and owner rules in text/Text.cs.
internal unsafe partial struct Text
{
    internal static Text? FromBytes(Slice<byte> source)
    {
        uint size = source.Count();
        if (size == 0) return default(Text);
        var result = new Text { block = TextBlock.Create(size, false) };
        uint next = 0;
        while (next < size)
        {
            int count = (int)Math.Min(4u, size - next);
            var data = new ReadOnlySpan<byte>(System.Runtime.CompilerServices.Unsafe.AsPointer(ref source.At(next)), count);
            if (Rune.DecodeFromUtf8(data, out Rune rune, out int read) != OperationStatus.Done)
            {
                result.End();
                return null;
            }
            int width = rune.Utf16SequenceLength;
            rune.EncodeToUtf16(new Span<char>(result.Data + result.units, width));
            result.units += (uint)width;
            next += (uint)read;
        }
        return result;
    }

    internal static ListBlock<byte, PlainItems<byte>> ToBytes(Text source)
    {
        var bytes = ListBlock<byte, PlainItems<byte>>.Create(ByteCount(source));
        uint next = 0;
        for (uint i = 0; i < source.units;)
        {
            var rune = new Rune((int)CodeAt(source, i));
            var data = new Span<byte>(System.Runtime.CompilerServices.Unsafe.AsPointer(ref bytes.At(next)), rune.Utf8SequenceLength);
            next += (uint)rune.EncodeToUtf8(data);
            i += (uint)rune.Utf16SequenceLength;
        }
        return bytes;
    }
}
