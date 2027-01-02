#nullable enable
using System;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

// The package owns registration, questions and detach. A gate takes only
// the returned stop action. Delivery and close consume it exclusively.
internal sealed class Registration : Gate
{
    private Action<Callable>? cancel;
    private Callable? stop;
    private Fault? outcome;

    private Registration(Flow owner) : base(owner) {}

    public Registration GetAwaiter() => this;
    public bool IsCompleted => false;
    protected override void Register() {}

    private void Deliver(Fault? error)
    {
        if (closing || cancel == null) { return; }
        cancel = null;
        var token = Transfer.Take(ref stop);
        try { Callable.End(ref token); }
        catch (Fault failure) { error = failure; }
        if (closing) { return; }
        outcome = error;
        Signal();
    }

    public Unit GetResult()
    {
        if (closing)
        {
            var invoke = cancel;
            cancel = null;
            var token = Transfer.Take(ref stop);
            try
            {
                try { invoke?.Invoke(token!); }
                finally { Callable.End(ref token); }
            }
            catch (Fault problem) { throw new Closed(problem); }
            throw new Closed(failure);
        }
        if (outcome != null) { throw outcome; }
        return default;
    }

    private async Task<Unit> Begin(Func<Action<Fault?>, Callable> install, Action<Callable> invoke)
    {
        stop = install(Deliver);
        cancel = invoke;
        return await this;
    }

    internal static Job<Unit, PlainItems<Unit>> Start(Func<Action<Fault?>, Callable> install, Action<Callable> invoke)
    {
        var frame = new Execution<Unit, PlainItems<Unit>>();
        var wait = new Registration(frame);
        return frame.Attach(wait.Begin(install, invoke));
    }
}
