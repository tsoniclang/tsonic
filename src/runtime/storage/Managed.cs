#nullable enable
using System;
using System.Numerics;

namespace Tsonic.Generated;

// Only CLR handles and Unknown cross this boundary. A null root denotes
// an absent object inside Unknown. Optionality outside it uses a union tag.
internal struct Managed : StoredValue<Managed>
{
    private Root<object>? root;
    internal readonly object? Value => root?.Value;
    internal static Managed Wrap(object? item) => item is null ? default : new() { root = new Root<object>(item) };
    internal static Managed? Optional(object? item) => item is null ? null : Wrap(item);
    internal static Managed WrapHandle(Managed item) => item;
    internal static Managed Absent() => default;
    internal static Managed WrapText(Text text)
    {
        try { return Wrap(Text.Export(text)); }
        finally { text.End(); }
    }

    internal readonly bool Same(Managed other) => ReferenceEquals(Value, other.Value);
    internal readonly Managed Copy() => new() { root = root?.Copy() };
    internal Managed Take() { var old = this; this = default; return old; }
    internal void Set(Managed value) { End(); this = value; }
    internal void End() { root?.End(); root = null; }
    public static Managed Duplicate(Managed value) => value.Copy();
    public static void Release(ref Managed value) => value.End();

    internal static Text? AsText(Managed item) => Text.ImportOptional(item.Value as string);
    internal static bool? AsTruth(Managed item) => item.Value as bool?;
    internal static bool IsAbsent(Managed item) => item.Value is null;

    internal static T? AsNumber<T>(Managed item) where T : unmanaged, INumber<T> => item.Value switch
    {
        sbyte n => Exact<long, T>(n), byte n => Exact<long, T>(n),
        short n => Exact<long, T>(n), ushort n => Exact<long, T>(n),
        int n => Exact<long, T>(n), uint n => Exact<long, T>(n),
        long n => Exact<long, T>(n), ulong n => Exact<ulong, T>(n),
        Half n => Floating<T>((double)n), BFloat n => Floating<T>(n),
        float n => Floating<T>(n), double n => Floating<T>(n),
        _ => null
    };

    private static T? Floating<T>(double n) where T : unmanaged, INumber<T>
    {
        if ((!double.IsFinite(n) || n == 0 && double.IsNegative(n)) && typeof(T) != typeof(double) && typeof(T) != typeof(float) && typeof(T) != typeof(Half))
            return null;
        return Exact<double, T>(n);
    }

    // Compare in the source domain. In particular, never round a uint64
    // to double before deciding whether a floating destination is exact.
    private static T? Exact<S, T>(S n) where S : INumber<S> where T : unmanaged, INumber<T>
    {
        try
        {
            T result = T.CreateChecked(n);
            return S.CreateChecked(result).Equals(n) ? result : null;
        }
        catch (OverflowException) { return null; }
    }

    internal static BFloat? AsBrain(Managed item)
    {
        if (AsNumber<double>(item) is not double n) return null;
        var result = SmallFloat.ToBFloat(n);
        return ((double)result).Equals(n) ? result : null;
    }
}
