#nullable enable
using System.Collections.Generic;
using System.Runtime.CompilerServices;

namespace Tsonic.Runtime;

// A number or a flag that is known at compile time: struct Number4 : Number<uint>.
internal interface Number<T>
{
    T Value { get; }
}

// A type with an end or with a copy of its own. Each type answers for itself, so a generic body asks T.
internal interface IStored<T>
{
    void Release(ref T value, object? caller);
    // A type that only moves answers with Ask.Moved.
    T Copy(in T value);
}

// An object with an end: a function value.
internal abstract class Ended
{
    internal abstract void Finish(object? caller);
}

internal static class Ask
{
    private const MethodImplOptions inline = MethodImplOptions.AggressiveInlining;

    // The checker admits no copy of a value that only moves.
    internal static T Moved<T>() => throw new System.InvalidOperationException("Copy of a value that only moves");

    [MethodImpl(inline)]
    internal static bool Stored<T>() => default(T) is IStored<T>;

    // A number, a text and an object of .NET have no end.
    [MethodImpl(inline)]
    internal static bool Releases<T>() => Stored<T>() || (!typeof(T).IsValueType && typeof(T) != typeof(string));

    [MethodImpl(inline)]
    internal static void End<T>(ref T value, object? caller = null)
    {
        if (default(T) is IStored<T>) ((IStored<T>)default(T)!).Release(ref value, caller);
        else if (!typeof(T).IsValueType && value is Ended) Finish(ref value, caller);
    }

    // The object leaves its place first. A second end finds nothing.
    private static void Finish<T>(ref T value, object? caller)
    {
        var item = (Ended)(object)value!;
        value = default!;
        item.Finish(caller);
    }

    [MethodImpl(inline)]
    internal static T Copy<T>(in T value) => default(T) is IStored<T> ? ((IStored<T>)default(T)!).Copy(in value) : value;

    [MethodImpl(inline)]
    internal static bool Same<T>(in T left, in T right)
    {
        if (typeof(T) == typeof(double)) return (double)(object)left! == (double)(object)right!;
        if (typeof(T) == typeof(float)) return (float)(object)left! == (float)(object)right!;
        if (left is string a && right is string b) return string.Equals(a, b);
        return EqualityComparer<T>.Default.Equals(left, right);
    }
}
