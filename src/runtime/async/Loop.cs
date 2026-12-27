#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Register = System.Action<System.Action, System.Action, System.Func<System.Exception,bool>, System.Func<System.Exception,bool>>;

namespace Tsonic.Generated;

internal sealed class Loop : SynchronizationContext, IServiceProvider
{
    private readonly CancellationTokenSource ending = new();
    private readonly CancellationToken end;
    private Loop() => end = ending.Token;
    internal CancellationToken Ending => end;

    private Action? beforeExit;
    private Action? exit;
    private Func<Exception,bool>? uncaught;
    private Func<Exception,bool>? rejection;
    private bool failed;
    private Exception? offered;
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

    private void Install(Action before, Action last, Func<Exception,bool> error, Func<Exception,bool> rejected)
    {
        if (current != this || exiting) throw new InvalidOperationException("Registration requires the live program thread");
        if (exit != null) throw new InvalidOperationException("Program lifecycle handlers already registered");
        ArgumentNullException.ThrowIfNull(before);
        ArgumentNullException.ThrowIfNull(last);
        ArgumentNullException.ThrowIfNull(error);
        ArgumentNullException.ThrowIfNull(rejected);
        (beforeExit, exit, uncaught, rejection) = (before, last, error, rejected);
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

    private bool Offer(Exception error, bool rejected)
    {
        try
        {
            if (rejected && rejection?.Invoke(error) == true) return true;
            failed = true;
            if (uncaught?.Invoke(error) == true) return true;
            offered = error;
            if (exit != null) Environment.ExitCode = 1;
            return false;
        }
        catch (Exception problem) when (problem is not OutOfMemoryException)
        {
            offered = problem;
            throw;
        }
    }

    internal void Reject(Fault error)
    {
        if (!Offer(error, true)) throw error;
    }

    private void Drain(Action entry)
    {
        bool first = true, notified = false;
        while (true)
        {
            try
            {
                if (first) { first = false; entry(); }
                if (failed) return;
                if (Events.Next(Background.Count != 0 || Publications.Count != 0))
                {
                    notified = false;
                    continue;
                }
                if (notified || beforeExit == null) return;
                notified = true;
                notifying = true;
                try { beforeExit(); }
                finally { notifying = false; }
            }
            catch (Exception e) when (e != offered && e is not OutOfMemoryException)
            {
                if (!Offer(e, false)) throw;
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
    internal new static Loop Current => current ?? throw new InvalidOperationException("Dispatcher required");
    internal readonly Events Events = new();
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
        bool drain = false;
        try
        {
            try
            {
                Drain(entry);
                drain = !failed;
            }
            finally
            {
                if (!drain) CloseRemaining();
                NotifyExit();
            }
            // Ends may post new tasks. Drain those and the work they
            // create, without keeping an idle timer alive.
            while (drain && !failed && (Background.Count != 0 || Publications.Count != 0))
                Events.Next();
        }
        finally
        {
            try
            {
                CloseRemaining();
                Events.EndAdmission();
                ending.Cancel();
            }
            finally
            {
                try { CloseRemaining(); }
                finally { Events.Finish(); }
            }
        }
    }

    internal static int MainProgram(Action entry)
    {
        try { Run(entry); return Environment.ExitCode; }
        catch (Exception error) when (error is not OutOfMemoryException) { Uncaught.Print(error); return 1; }
    }

    internal void Join(Flow main)
    {
        try { while (!main.Ready) Events.Next(); }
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
            while (!task.IsCompleted) Events.Next();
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
