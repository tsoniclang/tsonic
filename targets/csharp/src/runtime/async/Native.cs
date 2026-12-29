#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

// Providers may use this registration when abandoned results admit
// disposal after the owning thread has exited. A late callback keeps
// only the recipient, never the interrupted frame or its loans.
internal sealed class Native<T> : Gate
{
    private sealed class Recipient
    {
        private readonly Events events;
        private readonly Action<T> dispose;
        private readonly Func<Task, T> read;
        internal readonly Task Operation;
        internal Action? resume;
        private int claimed;
        internal Recipient(Task operation, Func<Task, T> read, Action<T> dispose)
        {
            this.read = read;
            this.dispose = dispose;
            Operation = operation;
            events = Loop.Current.Events;
        }

        internal T Read() => read(Operation);

        internal void Completed()
        {
            if (!events.Post(Deliver)) Deliver();
        }

        internal bool Detach()
        {
            Interlocked.Exchange(ref resume, null);
            if (!Operation.IsCompleted) return false;
            if (Interlocked.Exchange(ref claimed, 1) != 0) return true;
            if (Operation.IsCompletedSuccessfully) dispose(Read());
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
                try { dispose(Read()); }
                catch (Exception error) when (Fault.Capture(error, out var fault)) { Uncaught.Print(fault); }
            }
            else _ = Operation.Exception;
        }
    }

    private readonly Recipient recipient;
    private readonly Action cancel;
    private readonly Events? producer;

    internal Native(Flow caller, Task<T> operation, Action cancel, Action<T> dispose, Events? producer = null)
        : this(caller, operation, static task => ((Task<T>)task).GetAwaiter().GetResult(), cancel, dispose)
    {
        this.producer = producer;
    }

    internal Native(Flow caller, Task operation)
        : this(caller, operation, static task => { task.GetAwaiter().GetResult(); return default!; },
            static () => {}, static _ => {}) {}

    private Native(Flow caller, Task operation, Func<Task, T> read, Action cancel, Action<T> dispose) : base(caller)
    {
        this.cancel = cancel;
        recipient = new(operation, read, dispose);
    }

    public Native<T> GetAwaiter() => this;
    public bool IsCompleted => recipient.Operation.IsCompleted;

    protected override void Register()
    {
        recipient.resume = Signal;
        _ = recipient.Operation.ContinueWith(static (_, state) => ((Recipient)state!).Completed(),
            recipient, CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
    }

    public T GetResult()
    {
        // The single consumer either takes the answer or detaches.
        // Completion after detachment may only retire its own result.
        producer?.Complete();
        if (!closing) return recipient.Read();
        try { if (!recipient.Detach()) cancel(); }
        catch (Exception error) when (Fault.Capture(error, out var fault)) { throw new Closed(fault); }
        throw new Closed();
    }
}
