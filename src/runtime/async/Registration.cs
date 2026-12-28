#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Generated;

// A retained resume function keeps the ticket, never a retired frame.
internal sealed class Registration : Gate
{
    private sealed class Ticket
    {
        private Action<Fault?>? complete;
        internal Ticket(Action<Fault?> complete) => this.complete = complete;
        internal void Send(Fault? error) => Interlocked.Exchange(ref complete, null)?.Invoke(error);
        internal bool Pending => Volatile.Read(ref complete) != null;
        internal void Revoke() => Interlocked.Exchange(ref complete, null);
    }

    private readonly Events events;
    private readonly Ticket ticket;
    private Func<bool>? referenced;
    private Action? detach;
    private Action? release;
    private Fault? outcome;

    private Registration(Flow owner, Action detach, Func<bool>? referenced) : base(owner)
    {
        events = owner.Dispatcher.Events;
        ticket = new(Post);
        this.detach = detach;
        this.referenced = referenced;
    }

    internal bool HasQuestion => referenced != null && ticket.Pending;
    internal override bool Referenced
    {
        get
        {
            var query = referenced;
            if (query == null || !ticket.Pending) return true;
            try { return query() || !ticket.Pending; }
            catch (Fault error) { ticket.Send(error); return true; }
        }
    }
    public Registration GetAwaiter() => this;
    public bool IsCompleted => false;
    protected override void Register() {}

    private void Post(Fault? error)
    {
        events.Post(() =>
        {
            if (detach == null) return;
            outcome = error;
            Signal();
        });
    }

    private void Retire(bool registered = true)
    {
        ticket.Revoke();
        referenced = null;
        var stop = detach;
        var end = release;
        detach = release = null;
        try { if (registered) stop?.Invoke(); }
        finally { end?.Invoke(); }
    }

    public Unit GetResult()
    {
        try { Retire(); }
        catch (Fault problem) when (closing) { throw new Closed(problem); }
        if (closing) throw new Closed(failure);
        if (outcome != null) throw outcome;
        return default;
    }

    private async Task<Unit> Begin(Action<Action<Fault?>> register)
    {
        try { register(ticket.Send); }
        catch (Fault)
        {
            try { Retire(false); }
            catch (Fault) { /* The registration failure wins. */ }
            throw;
        }
        return await this;
    }

    internal static Job<Unit, PlainItems<Unit>> Start(Action<Action<Fault?>> register, Action detach,
        Func<bool>? referenced = null, Action? release = null)
    {
        var frame = new Execution<Unit, PlainItems<Unit>>();
        var wait = new Registration(frame, detach, referenced) { release = release };
        return frame.Attach(wait.Begin(register));
    }
}
