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
    bool MoveNext(out T item)
    {
        Request();
        return Read(out item);
    }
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
    private GCHandle<Source<T>> root;
    internal Cursor(Source<T> producer) => root = new(producer);
    internal readonly bool Live => root.IsAllocated;
    private readonly Source<T> Source => root.Target!;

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
        root.Dispose();
        source.Close();
    }

    private Source<T> Begin()
    {
        var source = Source;
        try { source.Request(); }
        catch { root.Dispose(); throw; }
        return source;
    }

    // Only synchronous, plain elements enter the provider ABI.
    internal IEnumerator<T> Publish() => new Published(Take());

    internal static Cursor<T> Import(IEnumerator<T> iterator)
    {
        ArgumentNullException.ThrowIfNull(iterator);
        if (iterator is Published own) return own.Detach();
        try { return new Cursor<T>(new Imported(iterator)); }
        catch { iterator.Dispose(); throw; }
    }

    private sealed class Published(Cursor<T> initial) : IEnumerator<T>
    {
        private Cursor<T> cursor = initial;
        public T Current { get; private set; }
        object System.Collections.IEnumerator.Current => Current;
        public bool MoveNext()
        {
            if (!cursor.Live) return false;
            var turn = cursor.Next();
            cursor = turn.Rest;
            Current = turn.Item;
            return turn.More;
        }

        internal Cursor<T> Detach() => cursor.Take();
        public void Reset() => throw new NotSupportedException();
        public void Dispose() => cursor.End();
    }

    private sealed class Imported(IEnumerator<T> iterator) : Source<T>
    {
        private bool closed;
        private bool more;
        private T current;
        public Flow? Worker => null;
        public void Request() => more = MoveNext(out current);
        public bool MoveNext(out T item)
        {
            try
            {
                if (iterator.MoveNext()) { item = iterator.Current; return true; }
                item = default;
                Close();
                return false;
            }
            catch { Close(); throw; }
        }
        public bool Read(out T item)
        {
            item = current;
            return more;
        }
        public void Close()
        {
            if (closed) return;
            closed = true;
            iterator.Dispose();
        }
    }

    internal bool MoveNext(out T item)
    {
        bool more = false;
        try { return more = Source.MoveNext(out item); }
        finally { if (!more) root.Dispose(); }
    }

    internal Turn<T> Next() => MoveNext(out var item) ? new(Take(), item) : default;

    internal Advance<T> Next(Flow owner)
    {
        var source = Begin();
        return new(owner, Take(), source);
    }

    internal Turn<T> Receive(Source<T> source) =>
        Read(source, out var item) ? new(Take(), item) : default;

    private bool Read(Source<T> source, out T item)
    {
        bool more = false;
        try { return more = source.Read(out item); }
        finally { if (!more) root.Dispose(); }
    }

    internal void Forget() => root.Dispose();
}
