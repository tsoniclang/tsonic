#nullable enable
using System;

namespace Tsonic.Generated;

internal sealed class HandleCell<T>(string name, object? sharedGate = null) where T : struct
{
    private readonly object gate = sharedGate ?? new object();
    private T value;
    private bool occupied;
    private int loans;

    internal void Attach(T next)
    {
        lock (gate)
        {
            if (occupied) throw new InvalidOperationException("Duplicate owner");
            value = next;
            occupied = true;
        }
    }

    internal Lease Acquire(bool exclusive)
    {
        lock (gate)
        {
            if (!occupied) throw new ObjectDisposedException(name);
            if (loans < 0 || (exclusive && loans != 0)) throw new InvalidOperationException(name + " in use");
            var lease = new Lease(this);
            loans = exclusive ? -1 : checked(loans + 1);
            return lease;
        }
    }

    private T Take()
    {
        T previous = value;
        occupied = false;
        value = default;
        return previous;
    }

    internal bool Detach(out T result)
    {
        lock (gate)
        {
            if (!occupied) { result = default; return false; }
            if (loans != 0) throw new InvalidOperationException(name + " in use");
            result = Take();
            return true;
        }
    }

    internal sealed class Lease(HandleCell<T> state) : IDisposable
    {
        private bool disposed;
        internal ref T Value
        {
            get
            {
                if (disposed || !state.occupied) throw new ObjectDisposedException(nameof(Lease));
                return ref state.value;
            }
        }

        internal T Take()
        {
            lock (state.gate)
            {
                if (disposed || !state.occupied || state.loans != -1) throw new InvalidOperationException("Exclusive lease required");
                return state.Take();
            }
        }

        public void Dispose()
        {
            lock (state.gate)
            {
                if (disposed) return;
                disposed = true;
                if (state.loans > 0) --state.loans;
                else state.loans = 0;
            }
        }
    }
}
