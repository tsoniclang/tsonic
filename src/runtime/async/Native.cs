#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Generated;

// Providers may use this registration when abandoned results admit
// disposal after the owning thread has exited. A late callback keeps
// only the recipient, never the interrupted frame or its loans.
internal sealed class Native<T> : Gate
{
    private sealed class Recipient
    {
        private readonly Events events;
        private readonly Action<T> dispose;
        internal readonly Task<T> Operation;
        internal Action? resume;
        private int claimed;
        internal Recipient(Task<T> operation, Action<T> dispose)
        {
            this.dispose = dispose;
            Operation = operation;
            events = Loop.Current.Events;
        }

        internal void Completed()
        {
            if (!events.Post(Deliver)) Deliver();
        }

        internal bool Detach()
        {
            Interlocked.Exchange(ref resume, null);
            if (!Operation.IsCompleted) return false;
            if (Interlocked.Exchange(ref claimed, 1) != 0) return true;
            if (Operation.IsCompletedSuccessfully) dispose(Operation.Result);
            else _ = Operation.Exception;
            return true;
        }

        private void Deliver()
        {
            if (Interlocked.Exchange(ref claimed, 1) != 0) return;
            var next = Interlocked.Exchange(ref resume, null);
            if (next != null) next();
            else if (Operation.IsCompletedSuccessfully)
            {
                try { dispose(Operation.Result); }
                catch (Fault error) { Uncaught.Print(error); }
            }
            else _ = Operation.Exception;
        }
    }

    private readonly Recipient recipient;
    private readonly Action cancel;

    internal Native(Flow caller, Task<T> operation, Action cancel, Action<T> dispose) : base(caller)
    {
        this.cancel = cancel;
        recipient = new(operation, dispose);
    }

    public Native<T> GetAwaiter() => this;
    public bool IsCompleted => recipient.Operation.IsCompleted;

    protected override void Register()
    {
        recipient.resume = Signal;
        recipient.Operation.ConfigureAwait(false).GetAwaiter().UnsafeOnCompleted(recipient.Completed);
    }

    public T GetResult()
    {
        if (!closing) return recipient.Operation.GetAwaiter().GetResult();
        try { if (!recipient.Detach()) cancel(); }
        catch (Fault error) { throw new Closed(error); }
        throw new Closed();
    }
}
