#nullable enable
using System;
using System.Collections.Generic;

namespace Tsonic.Generated;

// The key is the closed program type, not its potentially shared CLR representation.
internal sealed class Slots
{
    private readonly Dictionary<uint, object?> entries = new();
    private readonly Stack<Action> releases = new();
    private bool closed;

    internal T Get<T, Policy>(uint key, Func<T> create) where T : struct where Policy : struct, Items<T>
    {
        if (closed) throw new Fault("Executor storage is closed");
        if (entries.TryGetValue(key, out var existing))
        {
            if (existing == null) throw new Fault("Recursive executor slot creation");
            return Policy.Copy((T)existing);
        }
        entries.Add(key, null);
        T value;
        try { value = create(); }
        catch
        {
            entries.Remove(key);
            throw;
        }
        entries[key] = value;
        if (Policy.Releases) releases.Push(() => Policy.End(ref value));
        return Policy.Copy(value);
    }

    internal void Close()
    {
        closed = true;
        entries.Clear();
        Fault? failure = null;
        while (releases.TryPop(out var end))
        {
            try { end(); }
            catch (Fault error) { failure = error; }
        }
        if (failure != null) throw failure;
    }
}
