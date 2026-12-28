#nullable enable
using System;
using System.Numerics;

namespace Tsonic.Runtime;

// Keep the source domain even when a native handle has a scalar CLR type.
internal readonly struct Managed
{
    private readonly object? payload;
    private readonly bool handle;
    private Managed(object? payload, bool handle = false)
    {
        this.payload = payload;
        this.handle = handle;
    }

    internal object? Value => payload is Text t ? Text.Export(t) : payload;

    internal static Managed Wrap(object? item) => item switch
    {
        string text => WrapText(Text.Import(text)),
        null or bool or sbyte or byte or short or ushort or int or uint or long or ulong or Int128 or UInt128
            or Half or BFloat or float or double => new(item),
        _ => new(item, true)
    };

    internal static Managed? Optional(object? item) => item is null ? null : Wrap(item);
    internal static Managed WrapHandle(Managed item) => item;
    internal static Managed Absent() => default;
    internal static Managed WrapText(Text text) => new(text);

    internal bool Same(Managed other) => handle && other.handle && ReferenceEquals(payload, other.payload);
    internal static Text? AsText(Managed item) => item.payload is Text value ? value : null;
    internal static bool? AsTruth(Managed item) => item.payload as bool?;
    internal static bool IsAbsent(Managed item) => item.payload == null;

    internal static T? AsNumber<T>(Managed item) where T : struct, INumber<T> => item.payload switch
    {
        sbyte n => Exact<long,T>(n), short n => Exact<long,T>(n),
        int n => Exact<long,T>(n), long n => Exact<long,T>(n),
        byte n => Exact<ulong,T>(n), ushort n => Exact<ulong,T>(n),
        uint n => Exact<ulong,T>(n), ulong n => Exact<ulong,T>(n),
        Int128 n => Exact<Int128,T>(n), UInt128 n => Exact<UInt128,T>(n),
        Half n => Floating<T>((double)n), BFloat n => Floating<T>(n),
        float n => Floating<T>(n), double n => Floating<T>(n),
        _ => null
    };

    private static T? Floating<T>(double n) where T : struct, INumber<T>
    {
        if ((!double.IsFinite(n) || n == 0 && double.IsNegative(n)) && typeof(T) != typeof(double) && typeof(T) != typeof(float) && typeof(T) != typeof(Half))
            return null;
        return Exact<double, T>(n);
    }

    // Compare in the source domain. In particular, never round a uint64
    // to double before deciding whether a floating destination is exact.
    private static T? Exact<S, T>(S n) where S : INumber<S> where T : struct, INumber<T>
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
