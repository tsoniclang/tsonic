using System;

namespace Tsonic.Generated;

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    // Language errors have no destructor. Freeze the message in the managed exception.
    // Chunks preserve messages beyond one CLR string, including UTF-16 pairs across a split.
    internal static Fault Error(Text source)
    {
        const uint chunk = 1u << 20;
        try
        {
            if (source.units == 0) return new Fault(string.Empty);
            // The text owner keeps the UTF-16 range live for this operation.
            unsafe { if (source.units <= chunk) return new Fault(new string(source.Data, 0, (int)source.units)); }
            var parts = new string[(source.units - 1) / chunk + 1];
            uint start = 0;
            for (int i = 0; i < parts.Length; ++i)
            {
                uint length = Math.Min(chunk, source.units - start);
                // The text owner keeps the UTF-16 range live for this operation.
                unsafe { parts[i] = new string(source.Data + start, 0, (int)length); }
                start += length;
            }
            return new Fault(parts);
        }
        finally { source.End(); }
    }

    internal static Text ErrorText(Fault error)
    {
        var parts = error.Chunks;
        ulong length = 0;
        if (parts == null) length = (uint)error.Message.Length;
        else foreach (string part in parts) length += (uint)part.Length;
        if (length == 0) return default;
        if (length > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            var text = new Text { block = TextBlock.Create((uint)length, false), units = (uint)length };
            if (parts == null) error.Message.AsSpan().CopyTo(new Span<char>(text.Data, (int)length));
            else
            {
                uint start = 0;
                foreach (string part in parts)
                {
                    part.AsSpan().CopyTo(new Span<char>(text.Data + start, part.Length));
                    start += (uint)part.Length;
                }
            }
            return text;
        }
    }
}
