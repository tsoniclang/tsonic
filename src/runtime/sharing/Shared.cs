namespace Tsonic.Generated;

// Each live handle holds a strong claim. A Data loan ends before the
// handle is released. LastValue is reserved for the final cleanup path.
internal struct Shared<T, Policy> : StoredValue<Shared<T, Policy>> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    public static Shared<T, Policy> Duplicate(Shared<T, Policy> value) => value.Copy();
    public static void Release(ref Shared<T, Policy> value) => value.End();

    // The retained control block has a stable native address.
    private unsafe Block<T>* block;

    // The retained control block has a stable native address.
    internal unsafe Shared(Block<T>* owned) => block = owned;
    // The retained control block has a stable native address.
    internal static Shared<T, Policy> Create(T value, bool cross) { unsafe { return new(Block<T>.Create(value, cross)); } }

    // The retained control block has a stable native address.
    internal readonly ref T Data { get { unsafe { return ref block->Value; } } }
    // The retained control block has a stable native address.
    internal readonly bool Cross { get { unsafe { return block->Cross; } } }
    // The retained control block has a stable native address.
    internal readonly bool Same(Shared<T, Policy> other) { unsafe { return block == other.block; } }

    internal readonly Shared<T, Policy> Copy()
    {
        // The retained control block has a stable native address.
        unsafe { block->Strong.Keep(block->Cross); }
        return this;
    }

    internal readonly Weak<T, Policy> Weaken()
    {
        // The retained control block has a stable native address.
        unsafe { block->Weak.Keep(block->Cross); }
        // The retained control block has a stable native address.
        unsafe { return new Weak<T, Policy>(block); }
    }

    internal Shared<T, Policy> Take()
    {
        var old = this;
        this = default;
        return old;
    }

    internal void Set(Shared<T, Policy> next)
    {
        End();
        this = next;
    }

    // The final strong claim holds one implicit weak claim while the
    // payload is being released, including across a pending child.
    internal bool BeginLast()
    {
        // The retained control block has a stable native address.
        unsafe { if (block != null && block->Strong.Last(block->Cross)) return true; }
        // The retained control block has a stable native address.
        unsafe { block = null; }
        return false;
    }

    // The retained control block has a stable native address.
    internal readonly ref T LastValue { get { unsafe { return ref block->Value; } } }

    internal void FinishLast()
    {
        // The retained control block has a stable native address.
        unsafe
        {
            var old = block;
            block = null;
            Block<T>.DropWeak(old);
        }
    }

    internal void End()
    {
        if (!BeginLast()) return;
        try { Policy.End(ref LastValue); }
        finally { FinishLast(); }
    }
}

// A weak claim protects the header only. Upgrade must acquire a strong
// claim before any read of Value and cannot revive a zero count.
internal struct Weak<T, Policy> : StoredValue<Weak<T, Policy>> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    public static Weak<T, Policy> Duplicate(Weak<T, Policy> value) => value.Copy();
    public static void Release(ref Weak<T, Policy> value) => value.End();

    // The retained control block has a stable native address.
    private unsafe Block<T>* block;

    // The retained control block has a stable native address.
    internal unsafe Weak(Block<T>* owned) => block = owned;

    internal readonly Weak<T, Policy> Copy()
    {
        // The retained control block has a stable native address.
        unsafe { block->Weak.Keep(block->Cross); }
        return this;
    }

    // The retained control block has a stable native address.
    internal readonly Shared<T, Policy>? Upgrade() { unsafe { return block->Strong.Keep(block->Cross) ? new Shared<T, Policy>(block) : null; } }

    internal Weak<T, Policy> Take()
    {
        var old = this;
        this = default;
        return old;
    }

    internal void Set(Weak<T, Policy> next)
    {
        End();
        this = next;
    }

    internal void End()
    {
        // The retained control block has a stable native address.
        unsafe
        {
            var old = block;
            block = null;
            Block<T>.DropWeak(old);
        }
    }
}
