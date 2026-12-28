#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;
using System.Diagnostics;

namespace Tsonic.Generated;

// Only the dispatch thread consumes actions. An event racing the end of
// the loop either enters the final drain or retains its disposal duty.
internal sealed partial class Events
{
    private readonly Queue<Action> ready = new();
    private readonly Queue<Action> microtasks = new();
    private bool stopped;
    private bool ending;
    private int operations;
    private int batch = -1;
    private long waited;
    internal long IdleNanoseconds() =>
        checked((long)((Int128)Interlocked.Read(ref waited) * 1_000_000_000 / Stopwatch.Frequency));

    internal void Start()
    {
        lock (ready)
        {
            if (ending) throw new InvalidOperationException("Dispatcher ended");
            batch = -1;
            checked { operations++; }
        }
    }

    internal void Complete()
    {
        lock (ready)
        {
            if (operations == 0) throw new InvalidOperationException("Unmatched operation");
            if (--operations == 0) Pulse();
        }
    }

    internal void EndAdmission()
    {
        lock (ready) ending = true;
    }

    internal bool Post(Action resume, bool external = false, bool reopen = false)
    {
        lock (ready)
        {
            if (stopped || external && ending) return false;
            if (reopen) batch = -1;
            ready.Enqueue(resume);
            Pulse();
            return true;
        }
    }

    internal void Microtask(Action callback)
    {
        lock (ready)
        {
            if (stopped || ending) throw new Fault("Dispatcher ended");
            microtasks.Enqueue(callback);
            Pulse();
        }
    }

    private void Pulse()
    {
        WakeDescriptors();
        Monitor.Pulse(ready);
    }

    partial void WakeDescriptors();
    partial void CloseDescriptors();
    partial void PollDescriptors(int timeout, ref bool polled);
    partial void Expire(ref int timeout);

    internal bool Next(bool required = true)
    {
        Action resume;
        lock (ready)
        {
            if (required || operations != 0) batch = -1;
            while (true)
            {
                int timeout = Timeout.Infinite;
                Expire(ref timeout);
                if (microtasks.Count != 0)
                {
                    resume = microtasks.Dequeue();
                    break;
                }
                bool polled = false;
                if (ready.Count != 0) PollDescriptors(0, ref polled);
                if (!required && operations == 0)
                {
                    // Capture pending reports once. A repeating source cannot
                    // prolong an otherwise finished program by refilling ready.
                    if (batch < 0) batch = ready.Count;
                    if (batch == 0) return false;
                    --batch;
                }
                if (ready.Count != 0)
                {
                    resume = ready.Dequeue();
                    break;
                }
                long start = Stopwatch.GetTimestamp();
                PollDescriptors(timeout, ref polled);
                if (!polled) Monitor.Wait(ready, timeout);
                Interlocked.Add(ref waited, Stopwatch.GetTimestamp() - start);
            }
        }
        resume();
        return true;
    }

    internal void Finish()
    {
        lock (ready) stopped = true;
        Exception? first = null;
        try
        {
            while (microtasks.TryDequeue(out var next) || ready.TryDequeue(out next))
            {
                try { next(); }
                catch (Exception error) when (error is not OutOfMemoryException)
                {
                    first ??= error;
                }
            }
        }
        finally { CloseDescriptors(); }
        if (first != null) System.Runtime.ExceptionServices.ExceptionDispatchInfo.Throw(first);
    }
}
