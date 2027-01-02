#nullable enable
using System;
using System.Diagnostics.CodeAnalysis;

namespace Tsonic.Runtime;

// A native struct with an end stays inline. Its default value has no agreed
// meaning, so a place that gave the struct away never disposes it.
internal struct ForeignValue<T> : IStored<ForeignValue<T>> where T : struct, IDisposable
{
    void IStored<ForeignValue<T>>.Release(ref ForeignValue<T> value, object? caller) => value.End();
    ForeignValue<T> IStored<ForeignValue<T>>.Copy(in ForeignValue<T> value) => Ask.Moved<ForeignValue<T>>();

    private T item;
    private bool held;

    [UnscopedRef] internal ref T Value => ref item;
    [UnscopedRef] internal readonly ref readonly T Read => ref item;

    internal static ForeignValue<T> Create(T value) => new() { item = value, held = true };
    internal static ForeignValue<T>? Optional(T? value) => value is { } item ? Create(item) : null;
    internal void Detach() => this = default;
    internal ForeignValue<T> Take()
    {
        var old = this;
        this = default;
        return old;
    }

    internal void End()
    {
        if (!held) return;
        held = false;
        try { item.Dispose(); }
        catch (Exception error) when (Fault.Capture(error, out var fault)) { throw fault; }
        finally { item = default; }
    }
}
