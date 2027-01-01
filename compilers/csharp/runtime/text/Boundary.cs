#nullable enable
using System;

namespace Tsonic.Runtime;

internal static class StringBoundary
{
    internal static string? ImportOptional(string? value) => value == null ? null : Import(value);

    internal static string Import(string? value)
    {
        if (value == null) throw new InvalidOperationException("Native text was null");
        return FromString(value, false);
    }

    private static string FromString(string value, bool replace)
    {
        int first = value.AsSpan().IndexOfAnyInRange('\ud800', '\udfff');
        if (first < 0) return value;
        char[]? repaired = null;
        for (int i = first; i < value.Length; ++i)
        {
            if (!char.IsSurrogate(value[i])) continue;
            if (char.IsSurrogatePair(value, i)) { ++i; continue; }
            if (!replace) throw new InvalidOperationException("Malformed native text");
            repaired ??= value.ToCharArray();
            repaired[i] = '\ufffd';
        }
        return repaired == null ? value : new string(repaired);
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
