using System;
using System.Buffers;
using System.Text;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

// Give Rune one scalar at a time. The native input can be longer than an SDK span.
// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    internal static Text? FromBytes(Slice<byte> source)
    {
        uint size = source.Count();
        if (size == 0) return default(Text);
        Text result = default;
        // The new block reserves one UTF-16 unit per input byte.
        unsafe { result.block = TextBlock.Create(size, false); }
        uint next = 0;
        while (next < size)
        {
            int count = (int)Math.Min(4u, size - next);
            // count is capped at the remaining bytes of this live slice.
            var data = MemoryMarshal.CreateReadOnlySpan(ref source.At(next), count);
            if (Rune.DecodeFromUtf8(data, out Rune rune, out int read) != OperationStatus.Done)
            {
                result.End();
                return null;
            }
            int width = rune.Utf16SequenceLength;
            // Each UTF-8 sequence yields at most its byte count in UTF-16 units.
            unsafe { rune.EncodeToUtf16(new Span<char>(result.Data + result.units, width)); }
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
            // ByteCount reserved the exact sum of these scalar widths.
            var data = MemoryMarshal.CreateSpan(ref bytes.At(next), rune.Utf8SequenceLength);
            next += (uint)rune.EncodeToUtf8(data);
            i += (uint)rune.Utf16SequenceLength;
        }
        return bytes;
    }
}
