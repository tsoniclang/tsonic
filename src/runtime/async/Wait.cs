#nullable enable
using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal abstract class Gate : ICriticalNotifyCompletion
{
    private readonly Flow owner;
    private Action? continuation;
    protected bool closing;
    internal bool ClosingChild;
    internal virtual Flow? Child => null;
    protected Gate(Flow owner) => this.owner = owner;
    protected abstract void Register();
    protected void Signal() => Resume(false);

    public void OnCompleted(Action next) => UnsafeOnCompleted(next);

    public void UnsafeOnCompleted(Action next)
    {
        if (owner.Current != null || owner.Dispatcher != Loop.Current) throw new InvalidOperationException();
        owner.Current = this;
        continuation = next;
        Register();
    }

    internal void Resume(bool close)
    {
        if (owner.Current != this) return;
        owner.Current = null;
        closing = close;
        if (close) owner.Interrupted = true;
        var next = continuation!;
        continuation = null;
        next();
        owner.Notify();
    }
}

internal sealed class Wait<T, Policy> : Gate
    where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    private readonly Execution<T, Policy> child;
    private readonly bool pending;
    internal override Flow Child => child;

    internal Wait(Flow owner, Execution<T, Policy> child) : base(owner)
    {
        this.child = child;
        pending = !child.Ready;
    }

    public Wait<T, Policy> GetAwaiter() => this;
    public bool IsCompleted => !pending;
    protected override void Register() => child.Listen(Signal);

    public T GetResult()
    {
        if (closing)
        {
            child.Recipient = null;
            throw new Closed(child.Discard(ClosingChild));
        }
        return child.Read();
    }
}
