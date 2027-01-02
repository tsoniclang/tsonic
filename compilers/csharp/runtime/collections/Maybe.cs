#nullable enable
using System.Diagnostics.CodeAnalysis;
using System.Runtime.CompilerServices;

namespace Tsonic.Runtime;

// The `T | null` of a parameter, and of every T that C# cannot make nullable itself.
internal struct Maybe<T>
{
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

internal struct MaybeItems<T, Policy> : Items<Maybe<T>> where Policy : struct, Items<T>
{
    private Policy policy;
    public readonly bool Releases => default(Policy).Releases;
    public readonly bool Called => default(Policy).Called;
    public void Enter(object caller)
    {
        var next = policy;
        next.Enter(caller);
        policy = next;
    }
    public readonly Maybe<T> Copy(Maybe<T> value) => value.HasValue ? new(default(Policy).Copy(value.Item)) : default;
    internal static Maybe<T> Read(in T value) => Absent.Is(in value) ? default : new(default(Policy).Copy(value));

    public void Release(ref Maybe<T> value)
    {
        if (value.HasValue) policy.Release(ref value.Leave());
        value = default;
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

    internal static void End<T, Policy>(ref T value) where Policy : struct, ReleaseItem<T> =>
        default(Policy).Release(ref value);

    internal static void End<T, Policy>(ref T value, object? caller) where Policy : struct, ReleaseItem<T> =>
        For<T, Policy>(caller).Release(ref value);

    // The policy for an end that runs on behalf of this caller.
    internal static Policy For<T, Policy>(object? caller) where Policy : struct, ReleaseItem<T>
    {
        Policy policy = default;
        if (policy.Called && caller != null) policy.Enter(caller);
        return policy;
    }
}
