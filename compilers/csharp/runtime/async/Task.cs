#nullable enable
using System;

namespace Tsonic.Runtime;

// A job owns one observation right. The waiting body, a root,
// or the releasing thread takes the only observation right.
internal partial struct Job<T, Policy> where T : struct where Policy : struct, ReleaseItem<T>
{
    private Execution<T, Policy>? execution;
    internal Job(Execution<T, Policy> body) => execution = body;
    internal Job<T, Policy> Take()
    {
        var saved = this;
        this = default;
        return saved;
    }

    internal void Set(Job<T, Policy> value)
    {
        try { End(); }
        finally { this = value; }
    }

    private Execution<T, Policy> Detach()
    {
        var body = execution ?? throw new InvalidOperationException("Task already consumed");
        body.CheckOwner();
        body.Retire();
        execution = null;
        return body;
    }

    internal void End()
    {
        if (execution != null) Detach().Close();
    }

    internal Wait<T, Policy> Wait(Flow caller, bool turnRequired = false) => new(caller, Detach(), turnRequired);
    internal Job<T, Policy> Retain(Action<Root, bool> admit)
    {
        var body = execution ?? throw new InvalidOperationException("Task already consumed");
        try { body.Retain(admit); }
        catch (Exception failure)
        {
            var outcome = failure as Fault;
            try { End(); }
            catch (Fault release) { outcome = release; }
            if (outcome == null) { throw; }
            return new Execution<T, Policy>().Attach(System.Threading.Tasks.Task.FromException<T>(outcome));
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
