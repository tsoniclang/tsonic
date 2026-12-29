#nullable enable
using System;
using System.Threading;

namespace Tsonic.Runtime;

// Only this right crosses to the producer. In particular the dispatch
// function is static and carries neither the root nor an executor.
internal sealed class Wake
{
    private readonly Lock gate = new();
    private Binding token;
    private Action<Binding>? notify;

    internal void Install(Binding right, Action<Binding> send)
    {
        token = right;
        notify = send;
    }

    internal void Post()
    {
        lock (gate) { notify?.Invoke(token); }
    }

    internal void End()
    {
        Binding owned;
        lock (gate)
        {
            notify = null;
            owned = token.Take();
        }
        owned.End();
    }
}

// One pair of rights for the entire lifetime of a package frame.
internal sealed class Root(Func<Wake, bool?> poll, Action close)
{
    internal readonly Wake Wake = new();
    private Binding stop;
    private Action<Binding>? cancel;
    private bool ended;

    internal void Start(Action<Root, bool> admit, bool independent)
    {
        try { admit(this, independent); }
        catch
        {
            End();
            throw;
        }
    }

    internal void Install(Binding stop, Action<Binding> cancel, Binding wake, Action<Binding> notify)
    {
        this.stop = stop;
        this.cancel = cancel;
        Wake.Install(wake, notify);
    }

    internal bool? Poll() => ended ? true : poll(Wake);

    internal Binding TakeStop()
    {
        cancel = null;
        return stop.Take();
    }

    internal void Stop()
    {
        var invoke = cancel;
        if (invoke == null) { return; }
        cancel = null;
        var token = stop.Take();
        try { invoke(token); }
        finally { token.End(); }
    }

    internal void End()
    {
        if (ended) { return; }
        ended = true;
        cancel = null;
        try { close(); }
        finally
        {
            try { stop.End(); }
            finally { Wake.End(); }
        }
    }
}
