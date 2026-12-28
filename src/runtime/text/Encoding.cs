using System;
using System.Buffers;
using System.Text;
using System.Text.Unicode;

namespace Tsonic.Generated;

// A partial scalar at a window boundary starts the next window.
internal partial struct Text
{
    internal static Text? FromBytes(Slice<byte> source)
    {
        uint size = source.Count();
        if (size == 0) return default(Text);
        var result = Allocate(size, out var destination);
        var status = Utf8.ToUtf16(source.ReadOnlySpan(), destination, out _, out int written,
            replaceInvalidSequences: false, isFinalBlock: true);
        if (status != OperationStatus.Done) return null;
        result.units = (uint)written;
        return result;
    }

    internal static ListBlock<byte, PlainItems<byte>> ToBytes(Text source)
    {
        var bytes = ListBlock<byte, PlainItems<byte>>.Create(ByteCount(source));
        uint next = 0;
        for (uint i = 0; i < source.units;)
        {
            var part = EncodingWindow(source, i);
            uint size = Math.Min(bytes.Count() - next, int.MaxValue);
            var target = bytes.Part().Window(next, next + size).Span();
            next += (uint)Encoding.UTF8.GetBytes(part, target);
            i += (uint)part.Length;
        }
        return bytes;
    }
}
