#nullable enable
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

internal interface Source<T> where T : unmanaged
{
    Flow? Worker { get; }
    void Request();
    bool Read(out T item);
    void Close();
}

internal abstract class Iterator<T> : Source<T> where T : unmanaged
{
    private IEnumerator<T>? iterator;
    private bool more;
    protected bool Interrupted;
    public Flow? Worker => null;
    protected abstract IEnumerator<T> Produce();

    internal Cursor<T> Start() => new(this);

    public void Request()
    {
        iterator ??= Produce();
        more = iterator.MoveNext();
    }

    public bool Read(out T item)
    {
        item = more ? iterator!.Current : default;
        return more;
    }

    public void Close()
    {
        Interrupted = true;
        if (iterator == null)
        {
            iterator = Produce();
            // The generated Start runs its close edge and stops right here.
            if (iterator.MoveNext()) throw new InvalidOperationException("Unopened sequence yielded");
        }
        iterator.Dispose();
    }
}

internal readonly struct Turn<T> where T : unmanaged
{
    internal readonly Cursor<T> Rest;
    internal readonly T Item;
    internal bool More => Rest.Live;
    internal Turn(Cursor<T> rest, T item) { Rest = rest; Item = item; }
}

internal struct Cursor<T> where T : unmanaged
{
    private GCHandle root;
    internal Cursor(Source<T> producer) => root = GCHandle.Alloc(producer);
    internal readonly bool Live => root.IsAllocated;
    private readonly Source<T> Source => (Source<T>)root.Target!;

    internal Cursor<T> Take()
    {
        var saved = this;
        this = default;
        return saved;
    }

    internal void Set(Cursor<T> next)
    {
        End();
        this = next;
    }

    internal void End()
    {
        if (!Live) return;
        var source = Source;
        root.Free();
        source.Close();
    }

    private Source<T> Begin()
    {
        var source = Source;
        try { source.Request(); }
        catch { root.Free(); throw; }
        return source;
    }

    internal Turn<T> Next() => Receive(Begin());

    internal Advance<T> Next(Flow owner)
    {
        var source = Begin();
        return new(owner, Take(), source);
    }

    internal Turn<T> Receive(Source<T> source)
    {
        try
        {
            if (source.Read(out var item)) return new(Take(), item);
            return default;
        }
        finally { if (Live) root.Free(); }
    }

    internal void Forget() => root.Free();
}
