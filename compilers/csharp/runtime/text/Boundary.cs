#nullable enable
using System;

namespace Tsonic.Runtime;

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
        if (text.backing is string value && text.first == 0 && value.Length == text.units) return value;
        try { return new string(text.Data); }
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
        char[]? repaired = null;
        for (int i = 0; i < value.Length; ++i)
        {
            if (!char.IsSurrogate(value[i])) continue;
            if (char.IsSurrogatePair(value, i)) { ++i; continue; }
            if (!replace) throw new InvalidOperationException("Malformed native text");
            repaired ??= value.ToCharArray();
            repaired[i] = '\ufffd';
        }
        return Literal(repaired == null ? value : new string(repaired));
    }

    internal static Fault Snapshot(Exception exception, string? site = null)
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
        return new Fault(FromString(message ?? exception.GetType().Name, true), exception, site);
    }
}
