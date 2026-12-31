#nullable enable
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Net.Sockets;
using System.Threading;
using Tsonic.Platform;

internal static class Services
{
    private static void Check(bool value, [System.Runtime.CompilerServices.CallerLineNumber] int line = 0)
    {
        if (!value) throw new InvalidOperationException($"Service case at {line}");
    }

    private static void ProcessRoot()
    {
        using var reserved = Loop.process<int, string>(0);
        Check(reserved.current() == null);
        try
        {
            using var duplicate = Loop.process<int, string>(0);
            throw new Exception("Recursive initializer returned");
        }
        catch (InvalidOperationException) { }
        using var started = new ManualResetEventSlim();
        var value = new Allocation<int, string>(3, "kept");
        using var worker = Threads.start(() =>
        {
            started.Set();
            using var retry = Loop.process<int, string>(0);
            Check(retry.current() == null);
            retry.publish(value);
        });
        started.Wait();
        reserved.Dispose();
        worker.join();
        using var read = Loop.process<int, string>(0);
        Check(ReferenceEquals(read.current(), value));
        using var other = Loop.process<int, string>(uint.MaxValue);
        Check(other.current() == null);
        other.publish(new(4, "other"));
        Loop.endthread();
        using var later = Loop.process<int, string>(0);
        Check(later.current()!.value() == "kept");
    }

    private static void LocalSlots()
    {
        var order = new List<int>();
        using var worker = Threads.start(() =>
        {
            using var thread = Loop.thread<int, int>(1);
            thread.publish(new(0, 1), _ => order.Add(1));
            using var owner = new Executor();
            owner.enter(caller =>
            {
                Check(ReferenceEquals(caller, owner));
                using var first = Loop.executor<int, int>(1, caller);
                first.publish(new(0, 2), _ => { order.Add(2); throw new IOException("last"); });
                using var second = Loop.executor<int, int>(2, caller);
                second.publish(new(0, 3), _ => { order.Add(3); throw new IOException("retire"); });
                using var existing = Loop.executor<int, int>(1, caller);
                Check(existing.current()!.value() == 2);
            });
            try { owner.close(); throw new Exception("Cleanup failure was lost"); }
            catch (IOException error) when (error.Message == "last") { }
            owner.close();
            using var next = new Executor();
            next.enter(caller =>
            {
                using var vacant = Loop.executor<int, int>(1, caller);
                Check(vacant.current() == null);
                using var same = Loop.thread<int, int>(1);
                Check(same.current()!.value() == 1);
            });
        });
        worker.join();
        Check(order.Count == 3 && order[0] == 3 && order[1] == 2 && order[2] == 1);
        using var separate = Loop.thread<int, int>(1);
        Check(separate.current() == null);
        separate.Dispose();
        Loop.endthread();
    }

    private static void ThrowingJob()
    {
        bool ended = false;
        using var worker = Threads.start(() =>
        {
            using var entry = Loop.thread<int, int>(4);
            entry.publish(new(0, 0), _ => { ended = true; throw new Exception("cleanup"); });
            throw new IOException("job");
        });
        try { worker.join(); throw new Exception("Thread cleanup failure was lost"); }
        catch (Exception error) when (error.Message == "cleanup") { }
        Check(ended);
    }

    private static void SubmittedJob()
    {
        using var ready = new CountdownEvent(4);
        using var done = new CountdownEvent(6);
        using var one = new ManualResetEventSlim();
        using var others = new ManualResetEventSlim();
        using var queued = new CountdownEvent(2);
        int ends = 0, order = 0, first = 0;
        var timeout = TimeSpan.FromSeconds(10);
        for (int i = 0; i < 4; i++)
        {
            bool chosen = i == 0;
            Threads.submit(() =>
            {
                Check(Thread.CurrentThread.IsBackground && !Thread.CurrentThread.IsThreadPoolThread);
                using var slot = Loop.thread<int, int>(7);
                int id = Environment.CurrentManagedThreadId;
                if (chosen) first = id;
                slot.publish(new(0, id), _ => Interlocked.Increment(ref ends));
                ready.Signal();
                Check((chosen ? one : others).Wait(timeout));
                done.Signal();
            });
        }
        Check(ready.Wait(timeout));
        for (int i = 1; i <= 2; i++)
        {
            int expected = i;
            Threads.submit(() =>
            {
                using var slot = Loop.thread<int, int>(7);
                Check(Environment.CurrentManagedThreadId == first && slot.current()?.value() == first);
                Check(Interlocked.Increment(ref order) == expected);
                queued.Signal();
                done.Signal();
            });
        }
        one.Set();
        Check(queued.Wait(timeout));
        others.Set();
        Check(done.Wait(timeout) && ends == 0 && order == 2);
    }

    private static void BoundedJoins()
    {
        using var secondEnded = new ManualResetEventSlim();
        var order = new List<int>();
        int ended = 0;
        Action Start(int index)
        {
            var worker = Threads.start(() =>
            {
                if (index == 1) Check(secondEnded.Wait(TimeSpan.FromSeconds(10)));
                try { throw new IOException($"worker {index}"); }
                finally
                {
                    Interlocked.Increment(ref ended);
                    if (index == 2) secondEnded.Set();
                }
            });
            return () =>
            {
                using (worker)
                {
                    order.Add(index);
                    worker.join();
                }
            };
        }
        int observed = 0;
        Action<Group>? body = group =>
        {
            Func<Action>? first = () => Start(1);
            Func<Action>? second = () => Start(2);
            group.spawn(new Tsonic.Native.BoundedJob(ref first));
            group.spawn(new Tsonic.Native.BoundedJob(ref second));
            try { throw new IOException("body"); }
            finally { Interlocked.Increment(ref ended); }
        };
        try
        {
            Threads.scope(new Tsonic.Native.ScopeBody<Group>(ref body));
            throw new Exception("Join failure was lost");
        }
        catch (IOException error) when (++observed == 1 && ended == 3 && error.Message == "worker 1") { }
        Check(observed == 1 && ended == 3 && order.Count == 2 && order[0] == 1 && order[1] == 2);
    }

    private static void Faults()
    {
        Check(Diagnostics.fault(new Exception("plain")) == null);
        var native = new SocketException((int)SocketError.ConnectionRefused);
        var error = new Exception("preserved", native);
        using var first = Diagnostics.fault(error);
        using var again = Diagnostics.fault(error);
        Check(first != null && first.kind() == 20 && first.code() == native.NativeErrorCode);
        Check(again != null && again.kind() == 20 && again.name() == null);
        using var zero = Diagnostics.fault(new Exception("plain", new Win32Exception(0)));
        Check(zero != null && zero.code() == 0 && zero.kind() == 0);
        using var other = Diagnostics.fault(new Exception("plain", new Exception("unknown")));
        Check(other != null && other.code() == null && other.kind() == 0);
        using var missing = Diagnostics.fault(new Exception("plain", new FileNotFoundException()));
        Check(missing?.kind() == 1);
        using var folder = Diagnostics.fault(new Exception("plain", new IOException("plain", 20)));
        Check(folder?.kind() == 2 && folder.code() == 20);
        foreach (var (number, kind) in new[] { (31, 10U), (16, 11U), (26, 11U), (40, 0U), (62, 0U) })
        {
            using var fault = Diagnostics.fault(new Exception("host", new IOException("number", number)));
            Check(fault?.kind() == kind && fault.code() == number);
        }
        CheckTyped(new DirectoryNotFoundException(), 1);
        CheckTyped(new UnauthorizedAccessException(), 3);
        CheckTyped(new PathTooLongException(), 12);
    }

    private static void CheckTyped(Exception cause, uint kind)
    {
        using var fault = Diagnostics.fault(new Exception("host", cause));
        Check(fault?.kind() == kind && fault.code() is null);
    }

    private static void DirectoryError(string path, uint kind, int code)
    {
        try { Directory.GetFileSystemEntries(path); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            using var fault = Diagnostics.fault(new Exception("host", error));
            Check(fault?.kind() == kind && (fault.code() == code || fault.code() is null));
            return;
        }
        throw new Exception("Expected a directory error");
    }

    private static void UnixFolders()
    {
        if (!OperatingSystem.IsLinux()) return;
        var root = Directory.CreateTempSubdirectory("lease-");
        try
        {
            DirectoryError(Path.Combine(root.FullName, "absent"), 1, 2);
            DirectoryError(Path.Combine(root.FullName, new string('z', 300)), 12, 36);
            File.SetUnixFileMode(root.FullName, UnixFileMode.None);
            DirectoryError(root.FullName, 3, 13);
        }
        finally
        {
            File.SetUnixFileMode(root.FullName, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
            root.Delete();
        }
    }

    private static void Leases()
    {
        using var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
        var network = Io.adoptSocket(socket);
        using var port = network.acquire();
        Io.close(network);
        Closed(network);
        Check(port.isSocket() && ReferenceEquals(Lease.socket(port), socket) && !socket.SafeHandle.IsClosed);
        try { Lease.file(port); throw new Exception("File access to socket"); }
        catch (InvalidOperationException) { }
        port.Dispose();
        Check(socket.SafeHandle.IsClosed);

        using var handle = new Microsoft.Win32.SafeHandles.SafeFileHandle(0, ownsHandle: false);
        var disk = Io.adoptFile(handle);
        using var file = disk.acquire();
        Io.close(disk);
        Check(!file.isSocket() && ReferenceEquals(Lease.file(file), handle) && !handle.IsClosed);
        try { Lease.socket(file); throw new Exception("Socket access to file"); }
        catch (InvalidOperationException) { }
        file.Dispose();
        Check(handle.IsClosed);
        Closed(disk);
    }

    private static void Closed(Endpoint port)
    {
        try { Io.close(port); throw new Exception("Second close succeeded"); }
        catch (ObjectDisposedException) { }
        try { port.acquire(); throw new Exception("Acquired after close"); }
        catch (ObjectDisposedException) { }
    }

    private static void Condition()
    {
        using var first = new Tsonic.Platform.Lock();
        using var other = new Tsonic.Platform.Lock();
        using var changed = new WaitSet();
        var held = first.enter();
        Check(first.Identity == 0);
        using var worker = Threads.start(() =>
        {
            using var own = first.enter();
            changed.notifyOne();
        });
        Check(changed.wait(ref held) && first.Identity != 0);
        try { first.enter(); throw new Exception("Entered twice"); }
        catch (InvalidOperationException) { }
        held.Dispose();
        worker.join();
        var second = other.enter();
        Check(!changed.wait(ref second) && other.Identity == 0);
        try { other.enter(); throw new Exception("Entered twice after a refused wait"); }
        catch (InvalidOperationException) { }
        second.Dispose();
        using var next = other.enter();
        second.Dispose();
        try { other.enter(); throw new Exception("Old grant released its successor"); }
        catch (InvalidOperationException) { }
        try { changed.wait(ref second); throw new Exception("Waited with an ended grant"); }
        catch (ObjectDisposedException) { }
    }

    private static void TextHash()
    {
        const string units = "A\uD83D\uDE00\0B";
        for (int first = 0; first <= units.Length; first++)
        {
            var part = units.AsSpan(first);
            uint expected = unchecked((uint)StringComparer.Ordinal.GetHashCode(units[first..]));
            Check(Hash.textHash(part) == expected);
            Check(Hash.textHash(part.ToArray()) == expected);
        }
    }

    internal static void Run()
    {
        ProcessRoot();
        LocalSlots();
        ThrowingJob();
        Condition();
        SubmittedJob();
        BoundedJoins();
        Faults();
        UnixFolders();
        Leases();
        TextHash();
    }
}
