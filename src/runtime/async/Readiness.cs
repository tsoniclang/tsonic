#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;

namespace Tsonic.Generated;

// The implementation holds the checked set returned by plan.wait.open.
internal interface DescriptorWait : IDisposable
{
    void Change(int descriptor, ulong read, ulong write);
    ListBlock<ulong, PlainItems<ulong>> Sleep(int milliseconds);
    void Wake();
}

internal sealed partial class Events
{
    private sealed class Interest
    {
        internal readonly LocalEndpoint.Lease Lease;
        internal readonly Action<Fault?> Report;
        internal Direction? Group;

        internal Interest(LocalEndpoint endpoint, Action<Fault?> report)
        {
            Lease = endpoint.Acquire(report);
            Report = report;
        }
    }

    private sealed class Direction
    {
        internal readonly HashSet<Interest> Tickets = new();
        internal readonly int Descriptor;
        internal ulong Token;
        internal Direction(int fd) => Descriptor = fd;

        internal void Complete(Fault? failure)
        {
            foreach (var ticket in Tickets)
            {
                ticket.Group = null;
                ticket.Report(failure);
            }
            Tickets.Clear();
        }
    }

    private sealed class Pair
    {
        internal readonly Direction Read, Write;
        internal Pair(int fd) => (Read, Write) = (new(fd), new(fd));
    }

    private readonly Dictionary<int, Pair> pairs = new();
    private readonly Dictionary<ulong, Direction> generations = new();
    private DescriptorWait? driver;
    private ulong serial;
    private bool sleeping, signalled;
    private int budget;

    internal Job<Unit, PlainItems<Unit>> Ready(LocalEndpoint endpoint, bool writing, Func<DescriptorWait> open)
    {
        Interest? item = null;
        void Register(Action<Fault?> report)
        {
            if (ending) throw new Fault("Dispatcher ended");
            driver ??= open();
            item = new Interest(endpoint, report);
            int fd = item.Lease.Descriptor();
            if (!pairs.TryGetValue(fd, out var pair)) pairs.Add(fd, pair = new(fd));
            var group = item.Group = writing ? pair.Write : pair.Read;
            group.Tickets.Add(item);
            Change(group, true);
        }
        void Detach()
        {
            if (item == null) return;
            try
            {
                var group = item.Group;
                item.Group = null;
                if (group != null && group.Tickets.Remove(item)) Change(group, group.Tickets.Count != 0);
            }
            finally { item.Lease.Dispose(); }
        }
        return Registration.Start(Register, Detach, endpoint.Referenced);
    }

    private void Change(Direction group, bool enabled)
    {
        int fd = group.Descriptor;
        var pair = pairs[fd];
        try
        {
            if (enabled && serial == ulong.MaxValue) throw new Fault("Wait token space exhausted");
            generations.Remove(group.Token);
            group.Token = enabled ? ++serial : 0;
            if (enabled) generations.Add(group.Token, group);
            driver!.Change(fd, pair.Read.Token, pair.Write.Token);
            if (pair.Read.Token == 0 && pair.Write.Token == 0) pairs.Remove(fd);
        }
        catch (Fault error)
        {
            Retire(error);
            throw;
        }
    }

    private void Retire(Fault failure)
    {
        var previous = driver;
        driver = null;
        serial = 0;
        generations.Clear();
        try { previous?.Dispose(); }
        finally
        {
            foreach (var pair in pairs.Values)
            {
                pair.Read.Complete(failure);
                pair.Write.Complete(failure);
            }
            pairs.Clear();
        }
    }

    // Only a published post can signal. No wake call outlives the queue
    // lock, so set retirement cannot race a worker using its writer.
    partial void WakeDescriptors()
    {
        if (!sleeping || signalled) return;
        signalled = true;
        try { driver!.Wake(); }
        catch (Exception error) { Environment.FailFast("Executor wake failed", error); }
    }

    private ListBlock<ulong, PlainItems<ulong>> Poll(int timeout)
    {
        sleeping = timeout != 0;
        Monitor.Exit(ready);
        try { return driver!.Sleep(timeout); }
        finally
        {
            Monitor.Enter(ready);
            sleeping = signalled = false;
        }
    }

    partial void PollDescriptors(int timeout, ref bool polled)
    {
        if (pairs.Count == 0) return;
        if (timeout == 0 && budget > 0) { --budget; return; }
        polled = true;
        try
        {
            var answers = Poll(timeout);
            try
            {
                for (uint i = 0; i < answers.Count(); ++i)
                {
                    ulong token = answers.Element(i);
                    if (token == 0 || !generations.TryGetValue(token, out var group)) continue;
                    Change(group, false);
                    group.Complete(null);
                }
            }
            finally { answers.End(); }
        }
        catch (Fault failure)
        {
            if (driver != null) Retire(failure);
        }
        budget = timeout == 0 ? Math.Max(0, ready.Count - 1) : ready.Count;
    }

    partial void CloseDescriptors()
    {
        var previous = driver;
        driver = null;
        try { previous?.Dispose(); }
        finally
        {
            foreach (var pair in pairs.Values)
            {
                foreach (var ticket in pair.Read.Tickets) ticket.Lease.Dispose();
                foreach (var ticket in pair.Write.Tickets) ticket.Lease.Dispose();
            }
            generations.Clear();
            pairs.Clear();
        }
    }
}
