#nullable enable
using System;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32.SafeHandles;
using Tsonic.Native;

namespace Tsonic.Platform;

// One identity across copies. Close seals admission. A lease retains
// both the managed resource and the corresponding OS handle.
public sealed class Endpoint
{
    private readonly object gate = new();
    private readonly Socket? socket;
    private readonly SafeFileHandle? file;
    private bool closed;
    private uint readers;

    internal Endpoint(Socket socket) => this.socket = socket;
    internal Endpoint(SafeFileHandle file) => this.file = file;

    public Lease acquire()
    {
        lock (gate)
        {
            if (closed) throw new ObjectDisposedException(nameof(Endpoint));
            uint after = checked(readers + 1);
            var lease = new Lease(this, socket, file);
            readers = after;
            return lease;
        }
    }

    internal void Release()
    {
        lock (gate)
        {
            if (--readers != 0 || !closed) return;
        }
        Retire();
    }

    internal void Close()
    {
        lock (gate)
        {
            if (closed) return;
            closed = true;
            if (readers != 0) return;
        }
        Retire();
    }

    private void Retire()
    {
        if (socket is not null) socket.Dispose();
        else file!.Dispose();
    }
}

public sealed class Lease : Owner
{
    private Endpoint? owner;
    private readonly SafeHandle handle;
    private readonly Socket? network;
    private readonly SafeFileHandle? disk;

    internal Lease(Endpoint endpoint, Socket? socket, SafeFileHandle? file)
    {
        network = socket;
        disk = file;
        handle = socket is null ? file! : socket.SafeHandle;
        bool acquired = false;
        try { handle.DangerousAddRef(ref acquired); }
        catch
        {
            if (acquired) handle.DangerousRelease();
            throw;
        }
        owner = endpoint;
    }

    public int descriptor()
    {
        ObjectDisposedException.ThrowIf(owner is null, this);
        return handle.DangerousGetHandle().ToInt32();
    }

    public bool isSocket() => network is not null;
    public ref readonly Socket socket()
    {
        if (owner is null || network is null) throw new InvalidOperationException();
        return ref network;
    }

    public ref readonly SafeFileHandle file()
    {
        if (owner is null || disk is null) throw new InvalidOperationException();
        return ref disk;
    }

    public override void Dispose()
    {
        var endpoint = Interlocked.Exchange(ref owner, null);
        if (endpoint is null) return;
        try { handle.DangerousRelease(); }
        finally { endpoint.Release(); }
    }
}

public static class Io
{
    public static Endpoint standard(int fd)
    {
        if ((uint)fd > 2) throw new ArgumentOutOfRangeException(nameof(fd));
        return new Endpoint(new SafeFileHandle(fd, ownsHandle: false));
    }

    public static Endpoint adoptSocket(Socket value) => new(value);
    public static Endpoint adoptFile(SafeFileHandle value) => new(value);
    public static void close(Endpoint port) => port.Close();
}
