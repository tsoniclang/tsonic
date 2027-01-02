#nullable enable
using System;
using System.Threading;

namespace Tsonic.Runtime;

// A task that nobody waits for goes on in the background.
internal interface ITask<T>
{
    void Background(ref T value, Action<Root, bool> admit);
}

// Only this right crosses to the producer. In particular the dispatch
// function is static and carries neither the root nor an executor.
internal sealed class Wake
{
    private readonly Lock gate = new();
    private Callable? token;
    private Action<Callable>? notify;

    internal void Install(Callable right, Action<Callable> send)
    {
        token = right;
        notify = send;
    }

    internal void Post()
    {
        lock (gate) { notify?.Invoke(token!); }
    }

    internal void End()
    {
        Callable? owned;
        lock (gate)
        {
            notify = null;
            owned = Transfer.Take(ref token);
        }
        Callable.End(ref owned);
    }
}

// One pair of rights for the entire lifetime of a package frame.
internal sealed class Root(Func<Wake, bool?> poll, Action close)
{
    internal readonly Wake Wake = new();
    private Callable? stop;
    private Action<Callable>? cancel;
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

    internal void Install(Callable stop, Action<Callable> cancel, Callable wake, Action<Callable> notify)
    {
        this.stop = stop;
        this.cancel = cancel;
        Wake.Install(wake, notify);
    }

    internal bool? Poll() => ended ? true : poll(Wake);

    internal Callable TakeStop()
    {
        cancel = null;
        return Transfer.Take(ref stop)!;
    }

    internal void Stop()
    {
        var invoke = cancel;
        if (invoke == null) { return; }
        cancel = null;
        var token = Transfer.Take(ref stop);
        try { invoke(token!); }
        finally { Callable.End(ref token); }
    }

    internal void End()
    {
        if (ended) { return; }
        ended = true;
        cancel = null;
        try { close(); }
        finally
        {
            try { Callable.End(ref stop); }
            finally { Wake.End(); }
        }
    }
}
