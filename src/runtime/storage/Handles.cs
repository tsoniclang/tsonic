using System;

namespace Tsonic.Generated;

internal partial struct Owner
{
    // The owner keeps a stable native address until transfer or release.
    internal readonly nint Identity { get { unsafe { return (nint)pointer; } } }
}

// An occupied slot can contain the all-zero value. The allocation itself
// records occupancy, independently of the representation of T.
internal sealed class HandleCell<T>(string name, object? sharedGate = null) where T : unmanaged
{
    private readonly object gate = sharedGate ?? new object();
    private Owner slot;
    private int loans;
    private ref T Value => ref slot.Data<T>();

    internal void Attach(T value)
    {
        lock (gate)
        {
            if (slot.Identity != 0) throw new InvalidOperationException("Duplicate owner");
            slot = Owner.Create<T>();
            Value = value;
        }
    }

    internal Lease Acquire(bool exclusive)
    {
        lock (gate)
        {
            if (slot.Identity == 0) throw new ObjectDisposedException(name);
            if (loans < 0 || (exclusive && loans != 0)) throw new InvalidOperationException(name + " in use");
            var lease = new Lease(this);
            loans = exclusive ? -1 : checked(loans + 1);
            return lease;
        }
    }

    private T Take()
    {
        T value = Value;
        slot.End();
        return value;
    }

    internal bool Detach(out T value)
    {
        lock (gate)
        {
            if (slot.Identity == 0) { value = default; return false; }
            if (loans != 0) throw new InvalidOperationException(name + " in use");
            value = Take();
            return true;
        }
    }

    internal sealed class Lease(HandleCell<T> state) : IDisposable
    {
        internal ref T Value => ref state.Value;
        internal T Take()
        {
            lock (state.gate) return state.Take();
        }
        public void Dispose()
        {
            lock (state.gate)
            {
                if (state.loans > 0) --state.loans;
                else state.loans = 0;
            }
        }
    }
}
