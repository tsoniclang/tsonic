#nullable enable
using System;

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

    internal static string Export(Text text)
    {
        try { return new string(BorrowedUnits(text)); }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }

    internal static Text? ImportOptional(string? value) => value == null ? null : Import(value);

    internal static Text Import(string? value)
    {
        if (value == null) throw new InvalidOperationException("Native text was null");
        return FromString(value, false);
    }

    private static Text FromString(string value, bool replace)
    {
        if (value.Length == 0) return default;
        uint size = (uint)value.Length;
        unsafe
        {
            var result = new Text { block = TextBlock.Create(size, false), units = size };
            var units = new Span<char>(result.Data, value.Length);
            value.AsSpan().CopyTo(units);
            for (int i = 0; i < units.Length; ++i)
            {
                if (!char.IsSurrogate(units[i])) continue;
                if (char.IsSurrogatePair(value, i)) { ++i; continue; }
                if (replace) { units[i] = '\ufffd'; continue; }
                result.End();
                throw new InvalidOperationException("Malformed native text");
            }
            return result;
        }
    }

    internal static Fault Snapshot(Exception exception)
    {
        if (exception is Fault fault) return fault;
        // A throwing filter would skip the language handler altogether.
        string? message;
        try { message = exception.Message; }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
        catch (Exception) { message = null; }
        return new Fault(FromString(message ?? exception.GetType().Name, true), exception);
    }
}
