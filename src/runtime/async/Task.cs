#nullable enable
using System;

namespace Tsonic.Runtime;

// A job owns one observation right. The waiting body, the dispatcher,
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
        End();
        this = value;
    }

    private Execution<T, Policy> Detach()
    {
        var body = execution ?? throw new InvalidOperationException("Task already consumed");
        if (body.Dispatcher != Loop.Current) throw new InvalidOperationException("Task on a different thread");
        execution = null;
        return body;
    }

    internal void End()
    {
        if (execution != null) Detach().Close();
    }

    internal Wait<T, Policy> Wait(Flow caller) => new(caller, Detach());
    internal void Background() => global::Tsonic.Runtime.Background.Start(Detach());
    internal Action StartBackground() => global::Tsonic.Runtime.Background.Start(Detach());
    internal void Join() => Loop.Current.Join(Detach());
}
