#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

// A late callback keeps only the recipient. The operation never holds
// the interrupted frame, its continuation or its loans.
internal sealed class Native<T> : Gate
{
    private sealed class Recipient(Task operation, Func<Task, T> read, Action<T>? dispose, Action<Fault>? report)
    {
        private readonly Lock gate = new();
        private Wake? wake;
        private bool detached;
        internal bool Ready => operation.IsCompleted;
        internal T Read() => read(operation);

        internal void Register()
        {
            _ = operation.ContinueWith(static (_, state) => ((Recipient)state!).Completed(),
                this, CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
        }

        internal bool? Arm(Wake right)
        {
            lock (gate)
            {
                wake = right;
                return Ready ? true : null;
            }
        }

        internal bool Detach()
        {
            lock (gate)
            {
                wake = null;
                if (!Ready)
                {
                    detached = true;
                    return false;
                }
            }
            DisposeResult();
            return true;
        }

        private void DisposeResult()
        {
            if (operation.IsCompletedSuccessfully) { dispose?.Invoke(Read()); }
            else { _ = operation.Exception; }
        }

        private void Completed()
        {
            Wake? right;
            lock (gate)
            {
                right = wake;
                wake = null;
                if (!detached && right == null) { return; }
            }
            if (right != null) { right.Post(); return; }
            try { DisposeResult(); }
            catch (Exception error) when (Fault.Capture(error, out var fault)) { report!(fault); }
        }
    }

    private readonly Recipient recipient;
    private readonly Action cancel;

    internal Native(Flow caller, Task<T> operation, Action cancel, Action<T>? dispose = null,
        Action<Fault>? report = null)
        : this(caller, operation, static task => ((Task<T>)task).GetAwaiter().GetResult(), cancel, dispose, report) {}

    internal Native(Flow caller, Task operation)
        : this(caller, operation, static task => { task.GetAwaiter().GetResult(); return default!; },
            static () => {}, null, null) {}

    private Native(Flow caller, Task operation, Func<Task, T> read, Action cancel,
        Action<T>? dispose, Action<Fault>? report) : base(caller)
    {
        this.cancel = cancel;
        if (dispose != null) { ArgumentNullException.ThrowIfNull(report); }
        recipient = new(operation, read, dispose, report);
    }

    public Native<T> GetAwaiter() => this;
    public bool IsCompleted => recipient.Ready;
    protected override void Register() => recipient.Register();
    internal override bool? Arm(Wake wake) => recipient.Arm(wake);

    public T GetResult()
    {
        if (!closing) { return recipient.Read(); }
        try { if (!recipient.Detach()) { cancel(); } }
        catch (Exception error) when (Fault.Capture(error, out var fault)) { throw new Closed(fault); }
        throw new Closed();
    }
}
