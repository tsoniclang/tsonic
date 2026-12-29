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

internal sealed class Wait<T, Policy> : Gate
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private readonly Execution<T, Policy> child;
    private readonly bool pending;
    internal override Flow Child => child;
    protected override Flow TakeOutstanding() => child;

    internal Wait(Flow owner, Execution<T, Policy> child, bool turnRequired) : base(owner)
    {
        this.child = child;
        // Even a ready child may have to return control to the owner.
        // Poll then delivers it through this gate, with close still possible.
        pending = turnRequired || !child.Ready;
    }

    public Wait<T, Policy> GetAwaiter() => this;
    public bool IsCompleted => !pending;

    public T GetResult()
    {
        if (closing) throw new Closed(failure);
        return child.Read();
    }
}
