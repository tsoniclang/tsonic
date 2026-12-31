#nullable enable
using System;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

internal readonly struct Unit {}

// The generated body starts before Attach. Its first incomplete wait
// installs Current. A resume returns only at the next wait or completion.
internal abstract class Flow
{
    private readonly int owner = Environment.CurrentManagedThreadId;
    internal Gate? Current;
    internal bool Interrupted;
    internal abstract bool Ready { get; }
    internal virtual bool Available => Ready;
    internal abstract void Finish();
    internal abstract Fault? Discard(bool interrupted);

    internal void CheckOwner() => CheckOwner(owner);
    internal static void CheckOwner(int thread)
    {
        if (Environment.CurrentManagedThreadId != thread)
        {
            throw new InvalidOperationException("Task on a different thread");
        }
    }

    // Climb back through waiting gates iteratively. A resumed method may
    // immediately park on a different child or enter a foreign wait.
    internal bool? Poll(Wake wake)
    {
        CheckOwner();
        Flow active = this;
        Gate? parent = null;
        while (true)
        {
            if (active.Available)
            {
                if (parent == null) { return true; }
                var waiter = parent;
                parent = waiter.Parent;
                active = waiter.Owner;
                waiter.Resume();
                continue;
            }
            var gate = active.Current ?? throw new InvalidOperationException("Task without a pending operation");
            if (gate.Child is Flow child)
            {
                gate.Parent = parent;
                parent = gate;
                active = child;
                continue;
            }
            bool? ready = gate.Arm(wake);
            if (ready != true) { return ready; }
            gate.Resume();
        }
    }

    internal void Close()
    {
        // Enter each close at its parked instruction. Its first action
        // owns the child, if any. The parked gates themselves link the
        // pending suffixes so closing a long chain uses bounded stack.
        Flow? next = this;
        Gate? pending = null;
        while (next != null && !next.Ready)
        {
            var active = next.Current ?? throw new InvalidOperationException("Task without a pending operation");
            next = active.BeginClose(pending);
            pending = active;
        }
        Fault? error = next?.Discard(false);
        while (pending != null)
        {
            var active = pending;
            pending = active.Parent;
            error = active.FinishClose(error);
        }
        if (error != null) throw error;
    }
}

internal class Execution<T, Policy>(Policy policy = default) : Flow
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private Policy release = policy;
    internal void Release(ref T result) => release.Release(ref result);
    internal Task<T> Body { get; private set; } = null!;
    internal override bool Ready => Body.IsCompleted;

    // The call to the local async function is evaluated before its caller
    // reads the execution it may have created at its first pending wait.
    internal static Job<T, Policy> Start(Task<T> task, Execution<T, Policy>? flow, Policy policy = default)
    {
        if (flow == null) return new(task, policy);
        flow.release = policy;
        return flow.Attach(task);
    }

    internal Execution(Task<T> completed, Policy policy) : this(policy) => Body = completed;
    private Root? registration;

    // This root drives a pending job without consuming its outcome.
    internal void Retain(Action<Root, bool> admit)
    {
        CheckOwner();
        if (Ready || registration != null) { return; }
        var root = new Root(Poll, Retired);
        registration = root;
        root.Start(admit, false);
    }

    private void Retired() => registration = null;

    internal void Retire()
    {
        if (registration is not Root root) { return; }
        try { root.Stop(); }
        finally { root.End(); }
    }

    protected void SetBody(Task<T> value) => Body = value;

    internal Job<T, Policy> Attach(Task<T> value)
    {
        Body = value;
        return new(this);
    }

    internal T Read() => Body.GetAwaiter().GetResult();

    internal override void Finish()
    {
        T result = Read();
        Release(ref result);
    }

    internal override Fault? Discard(bool interrupted) => Discard(Body, release, interrupted);

    internal static Fault? Discard(Task<T> task, Policy policy, bool interrupted)
    {
        T result;
        try { result = task.GetAwaiter().GetResult(); }
        catch (Closed close) { return close.Failure; }
        catch (Fault error) { return interrupted ? error : null; }
        try { policy.Release(ref result); }
        catch (Fault error) { return error; }
        return null;
    }
}
