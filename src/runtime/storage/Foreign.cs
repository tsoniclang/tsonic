#nullable enable
using System;
using System.Collections.Generic;

namespace Tsonic.Generated;

// A supplier owns its immutable borrowed text snapshots until detachment.
// Reentrant disposal cannot observe a second live owner.
internal struct Foreign
{
    private sealed class Resource(IDisposable item)
    {
        internal readonly IDisposable Item = item;
        private Dictionary<string, Cell<Text>>? loans;

        internal Loan<Text> Borrow(string value)
        {
            loans ??= new(StringComparer.Ordinal);
            if (!loans.TryGetValue(value, out var cell))
            {
                cell = new(Text.Import(value));
                loans.Add(value, cell);
            }
            return new(cell);
        }
    }

    private Resource? resource;
    internal readonly Loan<Text> Borrow(string value) => resource!.Borrow(value);

    internal static Foreign Create(IDisposable value)
    {
        ArgumentNullException.ThrowIfNull(value);
        try { return new Foreign { resource = new(value) }; }
        catch { value.Dispose(); throw; }
    }

    internal static Foreign? Optional(IDisposable? value) => value == null ? null : Create(value);
    internal readonly T As<T>() where T : class, IDisposable => (T)resource!.Item;
    internal void Detach() => resource = null;
    internal Foreign Take()
    {
        var old = this;
        this = default;
        return old;
    }

    internal void End()
    {
        if (resource == null) return;
        var item = resource.Item;
        Detach();
        try { item.Dispose(); }
        catch (Exception error) when (Fault.Capture(error, out var fault)) { throw fault; }
    }

    internal void Set(Foreign next)
    {
        End();
        this = next;
    }
}
