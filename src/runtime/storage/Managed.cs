#nullable enable
using System;
using System.Numerics;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

// The tag selects one unmanaged payload. Only a foreign object has a CLR
// root. Optionality outside Unknown uses the enclosing union's tag.
[StructLayout(LayoutKind.Explicit)]
internal struct Managed : StoredValue<Managed>
{
    private enum Kind : byte { Absent, Handle, Text, Truth, I8, U8, I16, U16, I32, U32, I64, U64, F16, BF16, F32, F64 }
    [FieldOffset(0)] private Kind tag;
    [FieldOffset(8)] private Root<object> root;
    [FieldOffset(8)] private Text text;
    [FieldOffset(8)] private bool truth;
    [FieldOffset(8)] private long signed;
    [FieldOffset(8)] private ulong natural;
    [FieldOffset(8)] private Half half;
    [FieldOffset(8)] private BFloat brain;
    [FieldOffset(8)] private float single;
    [FieldOffset(8)] private double real;

    // Boxing belongs only to the object boundary. Retain the original numeric domain.
    internal readonly object? Value => tag switch
    {
        Kind.Absent => null, Kind.Handle => root.Value, Kind.Text => Text.Export(text), Kind.Truth => truth,
        Kind.I8 => (sbyte)signed, Kind.U8 => (byte)natural,
        Kind.I16 => (short)signed, Kind.U16 => (ushort)natural,
        Kind.I32 => (int)signed, Kind.U32 => (uint)natural,
        Kind.I64 => signed, Kind.U64 => natural,
        Kind.F16 => half, Kind.BF16 => brain, Kind.F32 => single, Kind.F64 => real,
        _ => throw new InvalidOperationException()
    };

    internal static Managed Wrap(object? item) => item switch
    {
        null => default, string s => WrapText(Text.Import(s)), bool b => Wrap(b),
        sbyte n => Wrap(n), byte n => Wrap(n), short n => Wrap(n), ushort n => Wrap(n),
        int n => Wrap(n), uint n => Wrap(n), long n => Wrap(n), ulong n => Wrap(n),
        Half n => Wrap(n), BFloat n => Wrap(n), float n => Wrap(n), double n => Wrap(n),
        _ => new() { tag = Kind.Handle, root = new Root<object>(item) }
    };

    internal static Managed Wrap(bool b) => new() { tag = Kind.Truth, truth = b };
    internal static Managed Wrap(sbyte n) => new() { tag = Kind.I8, signed = n };
    internal static Managed Wrap(byte n) => new() { tag = Kind.U8, natural = n };
    internal static Managed Wrap(short n) => new() { tag = Kind.I16, signed = n };
    internal static Managed Wrap(ushort n) => new() { tag = Kind.U16, natural = n };
    internal static Managed Wrap(int n) => new() { tag = Kind.I32, signed = n };
    internal static Managed Wrap(uint n) => new() { tag = Kind.U32, natural = n };
    internal static Managed Wrap(long n) => new() { tag = Kind.I64, signed = n };
    internal static Managed Wrap(ulong n) => new() { tag = Kind.U64, natural = n };
    internal static Managed Wrap(Half n) => new() { tag = Kind.F16, half = n };
    internal static Managed Wrap(BFloat n) => new() { tag = Kind.BF16, brain = n };
    internal static Managed Wrap(float n) => new() { tag = Kind.F32, single = n };
    internal static Managed Wrap(double n) => new() { tag = Kind.F64, real = n };
    internal static Managed? Optional(object? item) => item is null ? null : Wrap(item);
    internal static Managed WrapHandle(Managed item) => item;
    internal static Managed Absent() => default;
    internal static Managed WrapText(Text text) => new() { tag = Kind.Text, text = text };

    internal readonly bool Same(Managed other) => tag == Kind.Handle && other.tag == Kind.Handle
        && ReferenceEquals(root.Value, other.root.Value);
    internal readonly Managed Copy()
    {
        var result = this;
        if (tag == Kind.Text) result.text = text.Copy();
        if (tag == Kind.Handle) result.root = root.Copy();
        return result;
    }
    internal Managed Take() { var old = this; this = default; return old; }
    internal void Set(Managed value) { End(); this = value; }
    internal void End()
    {
        if (tag == Kind.Text) text.End();
        if (tag == Kind.Handle) root.End();
        this = default;
    }
    public static Managed Duplicate(Managed value) => value.Copy();
    public static void Release(ref Managed value) => value.End();

    internal static Text? AsText(Managed item) => item.tag == Kind.Text ? item.text.Copy() : null;
    internal static bool? AsTruth(Managed item) => item.tag == Kind.Truth ? item.truth : null;
    internal static bool IsAbsent(Managed item) => item.tag == Kind.Absent;

    internal static T? AsNumber<T>(Managed item) where T : unmanaged, INumber<T> => item.tag switch
    {
        Kind.I8 or Kind.I16 or Kind.I32 or Kind.I64 => Exact<long, T>(item.signed),
        Kind.U8 or Kind.U16 or Kind.U32 or Kind.U64 => Exact<ulong, T>(item.natural),
        Kind.F16 => Floating<T>((double)item.half), Kind.BF16 => Floating<T>(item.brain),
        Kind.F32 => Floating<T>(item.single), Kind.F64 => Floating<T>(item.real),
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
