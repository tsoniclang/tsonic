#nullable enable
using System;
using System.Threading;

namespace Tsonic.Native;

// LLD 6. The SDK inspects this source with the provider before the rest of
// the application exists. The generated assembly compiles the same file.
public abstract class Owner : IDisposable
{
    public abstract void Dispose();
}

public interface IHostFailure
{
    uint? Kind { get; }
    int? Number { get; }
    string? Code { get; }
    string? Place { get; }
}

// Copies still refer to the one claim on the caller's stack. Only managed
// environments, never these references, are handed to a worker.
public readonly ref struct ScopeBody<T> where T : Owner
{
    private readonly ref Action<T>? invoke;
    internal ScopeBody(ref Action<T>? invoke) => this.invoke = ref invoke;

    public void Invoke(T group)
    {
        ArgumentNullException.ThrowIfNull(group);
        var body = Interlocked.Exchange(ref invoke, null) ?? throw new InvalidOperationException();
        body(group);
    }
}

public readonly ref struct BoundedJob
{
    private readonly ref Func<Action>? submit;
    internal BoundedJob(ref Func<Action>? submit) => this.submit = ref submit;

    public Action Start()
    {
        var start = Interlocked.Exchange(ref submit, null) ?? throw new InvalidOperationException();
        return start();
    }
}
