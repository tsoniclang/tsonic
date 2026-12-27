#nullable enable
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Tsonic.Generated;

internal readonly struct Unit {}

// The generated body starts before Attach. Its first incomplete wait
// installs Current. A resume returns only at the next wait or completion.
internal abstract class Flow
{
    internal readonly Loop Dispatcher = Loop.Current;
    internal Gate? Current;
    internal bool Interrupted;
    internal Action? Recipient;
    internal abstract bool Ready { get; }
    internal virtual bool Available => Ready;
    internal abstract void Finish();
    internal abstract Fault? Discard(bool interrupted);

    internal void Notify()
    {
        if (!Available || Recipient == null) return;
        var signal = Recipient;
        Recipient = null;
        Dispatcher.Events.Post(signal);
    }

    internal void Listen(Action signal)
    {
        if (Recipient != null || Loop.Current != Dispatcher) throw new InvalidOperationException();
        Recipient = signal;
        Notify();
    }

    internal void Close()
    {
        bool interrupted = !Ready;
        if (interrupted)
        {
            var chain = new Stack<Gate>();
            for (Flow? cursor = this; cursor != null && !cursor.Ready;)
            {
                var gate = cursor.Current ?? throw new InvalidOperationException("Task without a pending operation");
                gate.ClosingChild = gate.Child is { Ready: false };
                chain.Push(gate);
                cursor = gate.Child;
            }
            while (chain.TryPop(out var gate)) gate.Resume(true);
        }
        var error = Discard(interrupted);
        if (error != null) throw error;
    }
}

internal class Execution<T, Policy> : Flow
    where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    private Task<T> body = null!;
    internal override bool Ready => body.IsCompleted;

    protected void SetBody(Task<T> value) => body = value;

    internal Job<T, Policy> Attach(Task<T> value)
    {
        body = value;
        return new(this);
    }

    internal T Read() => body.GetAwaiter().GetResult();

    internal override void Finish()
    {
        T result = Read();
        Policy.End(ref result);
    }

    internal override Fault? Discard(bool interrupted)
    {
        T result;
        try { result = Read(); }
        catch (Closed close) { return close.Failure; }
        catch (Fault error) { return interrupted ? error : null; }
        try { Policy.End(ref result); }
        catch (Fault error) { return error; }
        return null;
    }
}
