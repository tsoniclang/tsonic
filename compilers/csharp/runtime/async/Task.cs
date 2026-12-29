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
        execution = null;
        return body;
    }

    internal void End()
    {
        if (execution != null) Detach().Close();
    }

    internal Wait<T, Policy> Wait(Flow caller) => new(caller, Detach());
    internal void Background(Action<Root, bool> admit)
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
        new Root(Poll, End).Start(admit, false);
    }
}
