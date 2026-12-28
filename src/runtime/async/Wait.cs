#nullable enable
using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal abstract class Gate : ICriticalNotifyCompletion
{
    private readonly Flow owner;
    private Action? continuation;
    protected bool closing;
    protected Fault? failure;
    internal Gate? Parent { get; private set; }
    internal virtual bool Referenced => true;
    internal virtual Flow? Child => null;
    protected virtual Flow? TakeOutstanding() => null;
    protected Gate(Flow owner) => this.owner = owner;
    protected abstract void Register();
    protected void Signal() => Resume();

    public void OnCompleted(Action next) => UnsafeOnCompleted(next);

    public void UnsafeOnCompleted(Action next)
    {
        if (owner.Current != null || owner.Dispatcher != Loop.Current) throw new InvalidOperationException();
        owner.Current = this;
        continuation = next;
        Register();
    }

    internal void Resume()
    {
        if (owner.Current != this) return;
        owner.Current = null;
        Continue();
    }

    internal Flow? BeginClose(Gate? parent)
    {
        owner.Current = null;
        owner.Interrupted = closing = true;
        Parent = parent;
        var outstanding = TakeOutstanding();
        if (outstanding != null) outstanding.Recipient = null;
        return outstanding;
    }

    internal Fault? FinishClose(Fault? error)
    {
        Parent = null;
        failure = error;
        Continue();
        if (!owner.Ready) throw new InvalidOperationException("Suspension during close");
        return owner.Discard(true);
    }

    private void Continue()
    {
        var next = continuation!;
        continuation = null;
        next();
        owner.Notify();
    }
}

internal sealed class Wait<T, Policy> : Gate
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private readonly Execution<T, Policy> child;
    private readonly bool pending;
    internal override Flow Child => child;
    protected override Flow TakeOutstanding() => child;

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
        if (closing) throw new Closed(failure);
        return child.Read();
    }
}
