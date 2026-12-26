#nullable enable
using System;
using System.Text;

namespace Tsonic.Generated;

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    internal readonly ref struct Input(Text source)
    {
        private readonly Text value = source;
        public static implicit operator string(Input input) => Export(input.value);
        public static implicit operator ReadOnlySpan<char>(Input input) => BorrowedUnits(input.value);
    }

    private static ReadOnlySpan<char> BorrowedUnits(Text text)
    {
        if (text.units > int.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { return new ReadOnlySpan<char>(text.Data, (int)text.units); }
    }

    internal static string Export(Text text) => new string(BorrowedUnits(text));

    internal static Text? ImportOptional(string? value) => value == null ? null : Import(value);

    internal static Text Import(string? value)
    {
        if (value == null) throw new InvalidOperationException("Native text was null");
        if (value.Length == 0) return default;
        for (int i = 0; i < value.Length; ++i)
        {
            if (!char.IsSurrogate(value[i])) continue;
            if (!char.IsSurrogatePair(value, i)) throw new InvalidOperationException("Malformed native text");
            i++;
        }
        uint size = (uint)value.Length;
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            var result = new Text { block = TextBlock.Create(size, false), units = size };
            value.AsSpan().CopyTo(new Span<char>(result.Data, value.Length));
            return result;
        }
    }

    internal static Fault Snapshot(Exception exception)
    {
        if (exception is Fault fault) return fault;
        string value = exception.Message;
        var text = new StringBuilder(value.Length);
        foreach (var rune in value.EnumerateRunes()) text.Append(rune.ToString());
        return new Fault(text.ToString());
    }
}
