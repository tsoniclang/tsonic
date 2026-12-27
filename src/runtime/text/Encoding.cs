using System;
using System.Buffers;
using System.Text;
using System.Text.Unicode;

namespace Tsonic.Generated;

// A partial scalar at a window boundary starts the next window.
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
            uint count = Math.Min(size - next, int.MaxValue);
            var data = source.Window(next, next + count).ReadOnlySpan();
            // Written units never exceed the number of input bytes consumed.
            Span<char> destination;
            unsafe { destination = new Span<char>(result.Data + result.units, (int)count); }
            bool last = next + count == size;
            var status = Utf8.ToUtf16(data, destination, out int read, out int written,
                replaceInvalidSequences: false, isFinalBlock: last);
            if (status != OperationStatus.Done && !(status == OperationStatus.NeedMoreData && !last))
            {
                result.End();
                return null;
            }
            result.units += (uint)written;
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
            var part = EncodingWindow(source, i);
            uint size = Math.Min(bytes.Count() - next, int.MaxValue);
            var target = bytes.Part().Window(next, next + size).Span();
            next += (uint)Encoding.UTF8.GetBytes(part, target);
            i += (uint)part.Length;
        }
        return bytes;
    }
}
