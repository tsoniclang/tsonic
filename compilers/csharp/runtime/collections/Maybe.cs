#nullable enable
using System.Diagnostics.CodeAnalysis;
using System.Runtime.CompilerServices;

namespace Tsonic.Runtime;

// The `T | null` of a parameter, and of every T that C# cannot make nullable itself.
internal partial struct Maybe<T> : IStored<Maybe<T>>, System.IEquatable<Maybe<T>>
{
    void IStored<Maybe<T>>.Release(ref Maybe<T> value, object? caller)
    {
        if (value.HasValue) Ask.End(ref value.Leave(), caller);
        value = default;
    }
    Maybe<T> IStored<Maybe<T>>.Copy(in Maybe<T> value) => value.HasValue ? new(Ask.Copy(in value.item)) : default;
    public readonly bool Equals(Maybe<T> other) => HasValue == other.HasValue && (!HasValue || Ask.Same(in item, in other.item));

    private T item;
    internal bool HasValue { get; private set; }

    internal Maybe(T value)
    {
        item = value;
        HasValue = true;
    }

    [UnscopedRef]
    internal ref T Value => ref item;

    [UnscopedRef]
    internal readonly ref readonly T Item => ref item;

    // The place of a value that ends now. It is absent from here on, so nothing ends it a second time.
    [UnscopedRef]
    internal ref T Leave()
    {
        HasValue = false;
        return ref item;
    }
}

internal static class Maybe
{
    internal static Maybe<T> From<T>(T? value) where T : struct => value is { } item ? new(item) : default;
    internal static Maybe<T> From<T>(T? value) where T : class => value is null ? default : new(value);
    // The value behind a read loan that can be absent.
    internal static Maybe<T> Read<T>(in T lent) => Absent.Is(in lent) ? default : new(lent);
    internal static T? Nullable<T>(this in Maybe<T> value) where T : struct => value.HasValue ? value.Item : null;
    internal static T? Reference<T>(this in Maybe<T> value) where T : class => value.HasValue ? value.Item : null;

    internal static ref readonly T Place<T>(in Maybe<T> value)
    {
        if (value.HasValue) return ref value.Item;
        return ref Absent.Of<T>();
    }

    // The same place for a loan, which can write.
    internal static ref T Reach<T>(ref Maybe<T> value)
    {
        if (value.HasValue) return ref value.Value;
        return ref Unsafe.NullRef<T>();
    }
}

// A read loan of `T | null` is a reference to the T, or no reference.
internal static class Absent
{
    internal static ref readonly T Of<T>() => ref Unsafe.NullRef<T>();
    internal static bool Is<T>(in T value) => Unsafe.IsNullRef(in value);
    internal static T? Read<T>(in T value) where T : struct => Is(in value) ? null : value;
    internal static T? Reference<T>(in T value) where T : class => Is(in value) ? null : value;

    internal static ref readonly T Place<T>(in T? value) where T : struct
    {
        if (value.HasValue) return ref System.Nullable.GetValueRefOrDefaultRef(in value);
        return ref Of<T>();
    }

    internal static ref readonly T Place<T>(in T? value) where T : class
    {
        if (value is null) return ref Of<T>();
        return ref value!;
    }
}

internal static class Transfer
{
    internal static T Take<T>(ref T value)
    {
        var result = value;
        value = default!;
        return result;
    }
}
