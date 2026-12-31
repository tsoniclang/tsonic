#nullable enable
using System;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

// A job owns one observation right. The waiting body, a root,
// or the releasing thread takes the only observation right.
internal partial struct Job<T, Policy> where T : struct where Policy : struct, ReleaseItem<T>
{
    private Execution<T, Policy>? execution;
    private Task<T>? completed;
    private readonly int owner;
    private readonly Policy policy;

    internal Job(Execution<T, Policy> body) => execution = body;
    internal Job(Task<T> task, Policy policy = default)
    {
        if (!task.IsCompleted) throw new InvalidOperationException("Pending task without an execution");
        completed = task;
        owner = Environment.CurrentManagedThreadId;
        this.policy = policy;
    }

    internal Job<T, Policy> Take()
    {
        var saved = this;
        this = default;
        return saved;
    }

    private Job<T, Policy> Consume()
    {
        if (execution is { } flow)
        {
            flow.CheckOwner();
            flow.Retire();
        }
        else
        {
            if (completed == null) throw new InvalidOperationException("Task already consumed");
            Flow.CheckOwner(owner);
        }
        return Take();
    }

    // Publication and background roots drive their own flow.
    private Execution<T, Policy> Detach()
    {
        var job = Consume();
        return job.execution ?? new(job.completed!, job.policy);
    }

    internal void End()
    {
        if (execution == null && completed == null) return;
        var job = Consume();
        if (job.execution is { } flow) flow.Close();
        else if (Execution<T, Policy>.Discard(job.completed!, job.policy, false) is Fault failure) throw failure;
    }

    private Task<T> TakeForWait(out Flow? pending)
    {
        var job = Consume();
        pending = job.execution is { Ready: false } child ? child : null;
        return job.completed ?? job.execution!.Body;
    }

    internal T ReadReady()
    {
        var task = TakeForWait(out var pending);
        if (pending != null) throw new InvalidOperationException("Incomplete immediate task");
        return task.GetAwaiter().GetResult();
    }

    internal Wait<T> Wait(Flow caller)
    {
        var task = TakeForWait(out var pending);
        return new(task, pending == null ? null : new ChildGate(caller, pending));
    }

    internal Wait<T> Wait<U, Release>(ref Execution<U, Release>? caller)
        where U : struct where Release : struct, ReleaseItem<U>
    {
        var task = TakeForWait(out var pending);
        return new(task, pending == null ? null : new ChildGate(caller ??= new(), pending));
    }

    internal Job<T, Policy> Retain(Action<Root, bool> admit)
    {
        if (completed != null) return Consume();
        var body = execution ?? throw new InvalidOperationException("Task already consumed");
        try { body.Retain(admit); }
        catch (Exception failure)
        {
            var outcome = failure as Fault;
            try { End(); }
            catch (Fault release) { outcome = release; }
            if (outcome == null) { throw; }
            return new(Task.FromException<T>(outcome));
        }
        return Take();
    }

    internal Root Background(Action<Root, bool> admit)
    {
        var work = Detach();
        bool consumed = false;
        bool? Poll(Wake wake)
        {
            bool? ready = work.Poll(wake);
            if (ready != true) { return ready; }
            consumed = true;
            work.Finish();
            return true;
        }
        void End()
        {
            if (!consumed) { work.Close(); }
        }
        var root = new Root(Poll, End);
        root.Start(admit, false);
        return root;
    }
}
