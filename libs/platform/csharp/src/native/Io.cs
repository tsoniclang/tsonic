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
    private readonly IDisposable resource;
    private bool closed;
    private uint readers;

    internal Endpoint(Socket socket) => resource = socket;
    internal Endpoint(SafeFileHandle file) => resource = file;

    public Lease acquire()
    {
        lock (gate)
        {
            if (closed) throw new ObjectDisposedException(nameof(Endpoint));
            uint after = checked(readers + 1);
            Lease lease = resource is Socket socket
                ? new SocketLease(this, socket)
                : new FileLease(this, (SafeFileHandle)resource);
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
        resource.Dispose();
    }

    internal void Close()
    {
        lock (gate)
        {
            if (closed) throw new ObjectDisposedException(nameof(Endpoint));
            closed = true;
            if (readers != 0) return;
        }
        resource.Dispose();
    }
}

// LLD §16. The concrete state owns exactly the field it can lend.
internal sealed class SocketLease(Endpoint endpoint, Socket value) : Lease(endpoint, value.SafeHandle)
{
    internal readonly Socket Resource = value;
}

internal sealed class FileLease(Endpoint endpoint, SafeFileHandle value) : Lease(endpoint, value)
{
    internal readonly SafeFileHandle Resource = value;
}

public abstract class Lease : Owner
{
    private Endpoint? owner;
    private readonly SafeHandle handle;

    private protected Lease(Endpoint endpoint, SafeHandle handle)
    {
        this.handle = handle;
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

    public bool isSocket() => this is SocketLease;
    public static ref readonly Socket socket(Lease input)
    {
        if (input.owner is null || input is not SocketLease lease)
        {
            throw new InvalidOperationException();
        }
        return ref lease.Resource;
    }

    public static ref readonly SafeFileHandle file(Lease input)
    {
        if (input.owner is null || input is not FileLease lease)
        {
            throw new InvalidOperationException();
        }
        return ref lease.Resource;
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
