#nullable enable
using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Runtime;

internal abstract class Gate : ICriticalNotifyCompletion
{
    internal readonly Flow Owner;
    private Action? continuation;
    private Wake? waiting;
    private bool signalled;
    protected bool closing;
    protected Fault? failure;
    internal Gate? Parent;
    internal virtual Flow? Child => null;
    protected virtual Flow? TakeOutstanding() => null;
    protected Gate(Flow owner) => Owner = owner;
    protected virtual void Register() {}

    internal virtual bool? Arm(Wake wake)
    {
        if (signalled) { return true; }
        waiting = wake;
        return false;
    }

    protected void Signal()
    {
        Owner.CheckOwner();
        if (closing || signalled) { return; }
        signalled = true;
        waiting?.Post();
    }

    public void OnCompleted(Action next) => UnsafeOnCompleted(next);

    public void UnsafeOnCompleted(Action next)
    {
        Owner.CheckOwner();
        if (Owner.Current != null) { throw new InvalidOperationException(); }
        Owner.Current = this;
        continuation = next;
        Register();
    }

    internal void Resume()
    {
        if (Owner.Current != this) { return; }
        Parent = null;
        waiting = null;
        signalled = false;
        Owner.Current = null;
        Continue();
    }

    internal Flow? BeginClose(Gate? parent)
    {
        Owner.Current = null;
        Owner.Interrupted = closing = true;
        Parent = parent;
        waiting = null;
        return TakeOutstanding();
    }

    internal Fault? FinishClose(Fault? error)
    {
        Parent = null;
        failure = error;
        Continue();
        if (!Owner.Ready) throw new InvalidOperationException("Suspension during close");
        return Owner.Discard(true);
    }

    private void Continue()
    {
        var next = continuation!;
        continuation = null;
        next();
    }
}

internal sealed class ChildGate(Flow owner, Flow child) : Gate(owner)
{
    internal override Flow Child => child;
    protected override Flow TakeOutstanding() => child;
    internal Closed? Interruption => closing ? new Closed(failure) : null;
}

internal readonly struct Wait<T, Policy>(Flow owner, Execution<T, Policy> child) : ICriticalNotifyCompletion
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private readonly ChildGate? gate = child.Ready ? null : new(owner, child);
    public Wait<T, Policy> GetAwaiter() => this;
    public bool IsCompleted => gate == null;
    public void OnCompleted(Action next) => UnsafeOnCompleted(next);
    public void UnsafeOnCompleted(Action next) =>
        (gate ?? throw new InvalidOperationException("Wait already complete")).UnsafeOnCompleted(next);

    public T GetResult()
    {
        if (gate?.Interruption is Closed close) throw close;
        return child.Read();
    }
}
