#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Register = System.Action<System.Action, System.Action>;

namespace Tsonic.Generated;

internal sealed partial class Loop : SynchronizationContext, IServiceProvider
{
    private readonly CancellationTokenSource ending = new();
    private readonly CancellationToken end;
    private Loop() => end = ending.Token;
    internal CancellationToken Ending => end;

    private Action? beforeExit;
    private Action? exit;
    private Fault? failure;
    private bool exiting;
    private bool notifying;

    public object? GetService(Type serviceType)
    {
        if (serviceType == typeof(CancellationToken)) return end;
        if (serviceType == typeof(Func<long>)) return (Func<long>)Events.IdleNanoseconds;
        if (serviceType == typeof(Register)) return (Register)Install;
        if (serviceType == typeof(Action<int>)) return (Action<int>)ExitNow;
        return null;
    }

    private void Install(Action before, Action last)
    {
        if (current != this || exiting) throw new InvalidOperationException("Registration requires the live program thread");
        if (exit != null) throw new InvalidOperationException("Program lifecycle handlers already registered");
        ArgumentNullException.ThrowIfNull(before);
        ArgumentNullException.ThrowIfNull(last);
        (beforeExit, exit) = (before, last);
    }

    private void ExitNow(int code)
    {
        if (current != this) throw new InvalidOperationException("Exit requires the program thread");
        Environment.ExitCode = code;
        try { NotifyExit(); }
        finally { Environment.Exit(Environment.ExitCode); }
    }

    private void NotifyExit()
    {
        if (exiting) return;
        exiting = true;
        exit?.Invoke();
    }

    static partial void Dispatch(ErrorValue error, bool task, ref bool accepted);

    internal void Report(Fault error, bool task = false)
    {
        bool accepted = false;
        try { Dispatch(ErrorValue.Hold(error), task, ref accepted); }
        catch (Exception e) when (Fault.Capture(e, out var refused)) { error = refused; }
        if (accepted) return;
        failure = error;
        Environment.ExitCode = 1;
    }

    internal void Reject(Fault error) => Report(error, true);

    private bool Required()
    {
        if (Publications.Count != 0) return true;
        while (Background.Count != 0)
        {
            foreach (var work in Background)
            {
                var gate = work.Current;
                while (gate?.Child is Flow child) gate = child.Current;
                if (gate is not Registration { HasQuestion: true }) return true;
            }
            if (Ask() is bool answer) return answer;
        }
        return false;
    }

    // A live question can change the set. Do not hold an iterator over a call.
    private bool? Ask()
    {
        var pending = new List<Flow>(Background);
        foreach (var work in pending)
        {
            if (!Background.Contains(work)) continue;
            var gate = work.Current;
            while (gate?.Child is Flow child) gate = child.Current;
            if (gate == null || gate.Referenced && Background.Contains(work)) return true;
        }
        if (Publications.Count != 0) return true;
        int remaining = 0;
        foreach (var work in pending)
            if (Background.Contains(work)) remaining++;
        return remaining == Background.Count ? false : null;
    }

    private void Drain(Action entry)
    {
        bool first = true, notified = false;
        while (true)
        {
            try
            {
                if (first) { first = false; entry(); }
                if (failure != null) throw failure;
                bool required = Required();
                if (failure != null) throw failure;
                if (exiting && !required) return;
                if (Events.Next(required))
                {
                    notified = false;
                    continue;
                }
                if (notified || beforeExit == null)
                {
                    NotifyExit();
                    continue;
                }
                notified = true;
                notifying = true;
                try { beforeExit(); }
                finally { notifying = false; }
            }
            catch (Exception e) when (failure == null && Fault.Capture(e, out var fault))
            {
                Report(fault);
            }
        }
    }

    public override SynchronizationContext CreateCopy() => this;
    public override void OperationStarted() => Events.Start();
    public override void OperationCompleted() => Events.Complete();

    public override void Send(SendOrPostCallback callback, object? state)
    {
        if (current != this || end.IsCancellationRequested)
            throw new NotSupportedException("Send requires the live program thread");
        callback(state);
    }

    public override void Post(SendOrPostCallback callback, object? state)
    {
        ArgumentNullException.ThrowIfNull(callback);
        // Cancellation owns provider cleanup. Never dispose a foreign caller's state.
        Events.Post(() => { if (!end.IsCancellationRequested) callback(state); }, external: true, reopen: current == this && notifying);
    }

    [ThreadStatic] private static Loop? current;
    internal new static Loop Current => current ?? throw new InvalidOperationException("Call this entry inside Host.Run");
    internal void CheckContext()
    {
        if (SynchronizationContext.Current != this)
            throw new InvalidOperationException("Restore the Host.Run synchronization context before calling this entry");
    }
    internal readonly Events Events = new();
    internal readonly Slots Slots = new();
    internal readonly Dictionary<Flow, Action> Publications = new();
    internal readonly HashSet<Flow> Background = new();

    internal static void Run(Action entry)
    {
        if (current != null) throw new InvalidOperationException("Nested dispatcher");
        var previous = SynchronizationContext.Current;
        var loop = current = new Loop();
        SetSynchronizationContext(loop);
        try { loop.RunEntry(entry); }
        finally
        {
            current = null;
            SetSynchronizationContext(previous);
            loop.ending.Dispose();
        }
    }

    private void RunEntry(Action entry)
    {
        try { Drain(entry); }
        finally
        {
            try
            {
                try
                {
                    CloseRemaining();
                    NotifyExit();
                }
                finally
                {
                    CloseRemaining();
                    Events.EndAdmission();
                    ending.Cancel();
                }
            }
            finally
            {
                try { CloseRemaining(); }
                finally
                {
                    try { Events.Finish(); }
                    finally { Slots.Close(); }
                }
            }
        }
    }

    internal static int MainProgram(Action entry)
    {
        try { Run(entry); return Environment.ExitCode; }
        catch (Exception error) when (error is not OutOfMemoryException) { Uncaught.Print(error); return 1; }
    }

    // A callback can also fail while the entry is actively waiting. An
    // accepted callback failure must not unwind the entry's own wait.
    private void Pump()
    {
        if (failure != null) throw failure;
        try { Events.Next(); }
        catch (Exception e) when (failure == null && Fault.Capture(e, out var fault))
        {
            Report(fault);
        }
        if (failure != null) throw failure;
    }

    internal void Join(Flow main)
    {
        try { while (!main.Ready) Pump(); }
        catch
        {
            try { main.Close(); }
            catch (Fault error) { Uncaught.Print(error); }
            throw;
        }
        main.Finish();
    }

    internal void Join(Task task)
    {
        if (!task.IsCompleted)
        {
            task.ConfigureAwait(false).GetAwaiter().UnsafeOnCompleted(() => Events.Post(static () => {}));
            while (!task.IsCompleted) Pump();
        }
        task.GetAwaiter().GetResult();
    }

    private void CloseRemaining()
    {
        while (Publications.Count != 0 || Background.Count != 0)
        {
            if (Publications.Count != 0)
            {
                using var readers = Publications.GetEnumerator();
                readers.MoveNext();
                var (flow, cancel) = readers.Current;
                Publications.Remove(flow);
                flow.Recipient = null;
                try { flow.Close(); }
                catch (Fault error) { Uncaught.Print(error); }
                finally { cancel(); }
                continue;
            }
            using var items = Background.GetEnumerator();
            items.MoveNext();
            var item = items.Current;
            Background.Remove(item);
            item.Recipient = null;
            try { item.Close(); }
            catch (Fault error) { Uncaught.Print(error); }
        }
    }
}
