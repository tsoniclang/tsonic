#nullable enable
using System;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace Tsonic.Generated;

// A handle copy preserves identity. Only a lease gives access to the resource.
internal sealed class LocalEndpoint
{
    private readonly Cell<Managed> resource;
    private int active;
    private bool closed;
    private volatile bool referenced = true;

    internal bool Referenced() => referenced;
    internal void Reference(bool enabled) => referenced = enabled;

    private LocalEndpoint(Managed value) => resource = new(value);
    internal static Managed Adopt(Managed value) => Managed.Wrap(new LocalEndpoint(value));

    internal static Managed Standard(int fd)
    {
        if ((uint)fd > 2) throw new Fault("Invalid standard descriptor");
        return Adopt(Managed.Wrap(new SafeFileHandle(fd, ownsHandle: false)));
    }

    private SafeHandle Handle => resource.Value.Value is Socket socket
        ? socket.SafeHandle : (SafeFileHandle)resource.Value.Value!;

    internal Lease Acquire()
    {
        lock (resource)
        {
            if (closed) throw new Fault("Endpoint is closed");
            int next = checked(active + 1);
            var lease = new Lease(this, Handle);
            active = next;
            return lease;
        }
    }

    private void Release()
    {
        lock (resource)
        {
            if (--active != 0 || !closed) return;
        }
        DisposeResource();
    }

    internal void Close()
    {
        lock (resource)
        {
            if (closed) return;
            closed = true;
            if (active != 0) return;
        }
        DisposeResource();
    }

    private void DisposeResource()
    {
        var item = (IDisposable)resource.Value.Value!;
        resource.Value = default;
        item.Dispose();
    }

    internal sealed class Lease : IDisposable
    {
        private LocalEndpoint? owner;
        private readonly SafeHandle handle;

        internal Lease(LocalEndpoint endpoint, SafeHandle handle)
        {
            bool acquired = false;
            try { handle.DangerousAddRef(ref acquired); }
            catch
            {
                if (acquired) handle.DangerousRelease();
                throw;
            }
            this.handle = handle;
            owner = endpoint;
        }

        private LocalEndpoint Owner => owner ?? throw new Fault("Endpoint lease is closed");
        internal Loan<Managed> File() => new(Owner.resource);

        internal UnionLoan File(uint socket, uint file)
        {
            var value = File();
            return UnionLoan.Of(value.Value.Value is Socket ? socket : file, value);
        }

        internal int Descriptor()
        {
            _ = Owner;
            // Only Unix file descriptors. The live owner holds this SafeHandle
            // reference until the last verified use of this lease.
            return handle.DangerousGetHandle().ToInt32();
        }

        public void Dispose()
        {
            var endpoint = Interlocked.Exchange(ref owner, null);
            if (endpoint == null) return;
            try { handle.DangerousRelease(); }
            finally { endpoint.Release(); }
        }
    }
}
