using System;
using System.Collections.Generic;

namespace Tsonic.Generated;

internal unsafe partial struct Owner
{
    internal readonly nint Identity => (nint)pointer;
    static partial void Forget(nint address) => HandleCell.Forget(address);
}

// The weak entry survives a transfer into Tsonic. Free removes it before
// reuse of the address. Only native ownership, never a weak entry, permits access.
internal sealed class HandleCell
{
    private static readonly Dictionary<nint, WeakReference<object>> publicOwners = new();
    private Owner slot;
    private int loans;

    internal static void Forget(nint address)
    {
        lock (publicOwners) publicOwners.Remove(address);
    }

    internal static T Receive<T>(Owner value, Func<T> create, Func<T, HandleCell> cell) where T : class
    {
        lock (publicOwners)
        {
            nint key = value.Identity;
            if (key == 0) throw new InvalidOperationException("Empty reference");
            T target;
            if (publicOwners.TryGetValue(key, out var weak) && weak.TryGetTarget(out var live)) target = (T)live;
            else
            {
                target = create();
                publicOwners[key] = new WeakReference<object>(target);
            }
            var state = cell(target);
            if (state.slot.Identity == 0) state.slot = Owner.Create<Owner>();
            else if (state.Value.Identity != 0) throw new InvalidOperationException("Duplicate owner");
            state.Value = value;
            return target;
        }
    }

    private ref Owner Value => ref slot.Data<Owner>();

    internal Lease Acquire(bool exclusive)
    {
        lock (publicOwners)
        {
            if (loans < 0 || (exclusive && loans != 0)) throw new InvalidOperationException("Reference in use");
            if (slot.Identity == 0 || Value.Identity == 0) throw new ObjectDisposedException("Reference");
            var lease = new Lease(this);
            loans = exclusive ? -1 : checked(loans + 1);
            return lease;
        }
    }

    internal Owner Detach()
    {
        lock (publicOwners)
        {
            if (loans != 0) throw new InvalidOperationException("Reference in use");
            if (slot.Identity == 0) return default;
            var value = Value.Take();
            slot.End();
            return value;
        }
    }

    internal sealed class Lease : IDisposable
    {
        private readonly HandleCell state;
        internal Lease(HandleCell state) => this.state = state;
        internal ref Owner Value => ref state.Value;
        internal Owner Take()
        {
            lock (publicOwners) return Value.Take();
        }
        public void Dispose()
        {
            lock (publicOwners)
            {
                if (state.loans > 0) --state.loans;
                else state.loans = 0;
                if (state.loans == 0 && Value.Identity == 0) state.slot.End();
            }
        }
    }
}
