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
            thread.publish(new(0, 1), () => order.Add(1));
            using var owner = new Executor();
            owner.enter(caller =>
            {
                Check(ReferenceEquals(caller, owner));
                using var first = Loop.executor<int, int>(caller, 1);
                first.publish(new(0, 2), () => { order.Add(2); throw new IOException("last"); });
                using var second = Loop.executor<int, int>(caller, 2);
                second.publish(new(0, 3), () => { order.Add(3); throw new IOException("retire"); });
                using var existing = Loop.executor<int, int>(caller, 1);
                Check(existing.current()!.value() == 2);
            });
            try { owner.close(); throw new Exception("Cleanup failure was lost"); }
            catch (IOException error) when (error.Message == "last") { }
            owner.close();
            using var next = new Executor();
            next.enter(caller =>
            {
                using var vacant = Loop.executor<int, int>(caller, 1);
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
            entry.publish(new(0, 0), () => { ended = true; throw new Exception("cleanup"); });
            throw new IOException("job");
        });
        try { worker.join(); throw new Exception("Thread cleanup failure was lost"); }
        catch (Exception error) when (error.Message == "cleanup") { }
        Check(ended);
    }

    private static void SubmittedJob()
    {
        using var done = new ManualResetEventSlim();
        int calls = 0;
        Threads.submit(() =>
        {
            if (Thread.CurrentThread.IsThreadPoolThread) Interlocked.Increment(ref calls);
            done.Set();
        });
        Check(done.Wait(TimeSpan.FromSeconds(10)) && calls == 1);
    }

    private static void BoundedJoins()
    {
        var order = new List<int>();
        using var group = new Group();
        Func<Action>? first = () => () => { order.Add(1); throw new IOException("first"); };
        Func<Action>? second = () => () => { order.Add(2); throw new IOException("second"); };
        Func<Action>? third = () => () => order.Add(3);
        group.spawn(new Tsonic.Native.BoundedJob(ref first));
        group.spawn(new Tsonic.Native.BoundedJob(ref second));
        group.spawn(new Tsonic.Native.BoundedJob(ref third));
        try { group.Dispose(); throw new Exception("Join failure was lost"); }
        catch (IOException error) when (error.Message == "second") { }
        Check(order.Count == 3 && order[0] == 1 && order[1] == 2 && order[2] == 3);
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
        Check(port.isSocket() && ReferenceEquals(port.socket(), socket) && !socket.SafeHandle.IsClosed);
        try { port.file(); throw new Exception("File access to socket"); }
        catch (InvalidOperationException) { }
        port.Dispose();
        Check(socket.SafeHandle.IsClosed);

        using var handle = new Microsoft.Win32.SafeHandles.SafeFileHandle(0, ownsHandle: false);
        var disk = Io.adoptFile(handle);
        using var file = disk.acquire();
        Io.close(disk);
        Check(!file.isSocket() && ReferenceEquals(file.file(), handle) && !handle.IsClosed);
        try { file.socket(); throw new Exception("Socket access to file"); }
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
        Check(first.enter() && first.Identity == 0);
        using var worker = Threads.start(() =>
        {
            Check(first.enter());
            try { changed.notifyOne(); }
            finally { first.leave(); }
        });
        Check(changed.wait(first) && !first.enter() && first.Identity != 0);
        first.leave();
        worker.join();
        Check(other.enter());
        Check(!changed.wait(other) && !other.enter() && other.Identity == 0);
        other.leave();
    }

    private static void TextWords()
    {
        const string units = "A\uD83D\uDE00";
        Check(Hash.unitWord(units, 0) == 0xD83D0041U);
        Check(Hash.unitWord(units, 1) == 0xDE00D83DU);
        Check(Hash.unitWord(units, 2) == 0xDE00U);
        Check(Hash.unitWord(units, 3) == 0);
        Check(Hash.unitWord(units, uint.MaxValue) == 0);
        Check(Hash.unitWord("", 0) == 0);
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
        TextWords();
    }
}
