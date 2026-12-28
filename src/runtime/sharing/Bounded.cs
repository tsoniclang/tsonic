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

internal interface Protection
{
    WaitSet Condition();
    void Wait(WaitSet condition);
}

public readonly ref struct Mutex<T>
{
    private readonly Protection source;
    internal Mutex(Protection source) => this.source = source;
    public WaitSet Condition() => source.Condition();
}

public readonly ref struct Guard<T>
{
    private readonly Protection source;
    internal Guard(Protection source) => this.source = source;
    public void Wait(WaitSet condition) => source.Wait(condition);
}

// LLD 5a. The identity space is shared by all closed payloads and policies.
// A condition never keeps a cell, its value or any waiter past the wait.
public sealed class WaitSet
{
    private static long last;
    internal readonly long Identity;
    internal readonly object Gate = new();

    internal WaitSet(ref long identity)
    {
        Identity = Interlocked.Read(ref identity);
        while (Identity == 0)
        {
            long previous = Interlocked.Read(ref last);
            if (previous == long.MaxValue)
            {
                Identity = Interlocked.Read(ref identity);
                if (Identity == 0) throw new OverflowException("Mutex identities exhausted");
                break;
            }
            long next = previous + 1;
            if (Interlocked.CompareExchange(ref last, next, previous) == previous)
            {
                long installed = Interlocked.CompareExchange(ref identity, next, 0);
                Identity = installed == 0 ? next : installed;
            }
            else Identity = Interlocked.Read(ref identity);
        }
    }

    public void Signal() { lock (Gate) Monitor.Pulse(Gate); }
    public void SignalAll() { lock (Gate) Monitor.PulseAll(Gate); }
}
