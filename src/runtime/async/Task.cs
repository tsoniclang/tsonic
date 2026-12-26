#nullable enable
using System;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

// A native slot owns exactly one root. The waiting body, the dispatcher,
// or the releasing thread takes the only observation right.
internal partial struct Job<T, Policy> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    private GCHandle root;
    internal Job(Execution<T, Policy> body) => root = GCHandle.Alloc(body);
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
        var body = (Execution<T, Policy>)root.Target!;
        if (body.Dispatcher != Loop.Current) throw new InvalidOperationException("Task on a different thread");
        root.Free();
        return body;
    }

    internal void End()
    {
        if (root.IsAllocated) Detach().Close();
    }

    internal Wait<T, Policy> Wait(Flow caller) => new(caller, Detach());
    internal void Background() => Generated.Background.Start(Detach());
    internal void Join() => Loop.Current.Join(Detach());
}
