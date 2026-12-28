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

    private bool installed, sleeping, signalled;

    private void Pulse()
    {
        if (sleeping && !signalled)
        {
            signalled = true;
            WakeDescriptors();
        }
        Monitor.Pulse(ready);
    }

    partial void OpenDescriptors(ref bool installed);
    partial void WakeDescriptors();
    partial void CloseDescriptors();
    partial void WaitDescriptors(int timeout, uint depth, ref bool polled);
    partial void Expire(ref int timeout);

    private bool Poll(int timeout)
    {
        if (!installed) return false;
        uint depth = (uint)ready.Count;
        sleeping = timeout != 0;
        Monitor.Exit(ready);
        try
        {
            bool polled = false;
            WaitDescriptors(timeout, depth, ref polled);
            return polled;
        }
        finally
        {
            Monitor.Enter(ready);
            sleeping = signalled = false;
        }
    }

    internal bool Next(bool required = true)
    {
        Action resume;
        lock (ready)
        {
            if (!installed) OpenDescriptors(ref installed);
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
                if (ready.Count != 0)
                {
                    if (Poll(0)) Expire(ref timeout);
                    if (microtasks.Count != 0) continue;
                }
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
                if (!Poll(timeout) && ready.Count == 0 && microtasks.Count == 0 &&
                    (required || operations != 0)) Monitor.Wait(ready, timeout);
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
        finally
        {
            try { CloseDescriptors(); }
            catch (Exception error) when (error is not OutOfMemoryException) { first ??= error; }
        }
        if (first != null) System.Runtime.ExceptionServices.ExceptionDispatchInfo.Throw(first);
    }
}
