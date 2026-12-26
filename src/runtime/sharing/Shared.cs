namespace Tsonic.Generated;

// Each live handle holds a strong claim. A Data loan ends before the
// handle is released. LastValue is reserved for the final cleanup path.
internal unsafe struct Shared<T, Policy> : StoredValue<Shared<T, Policy>> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    public static Shared<T, Policy> Duplicate(Shared<T, Policy> value) => value.Copy();
    public static void Release(ref Shared<T, Policy> value) => value.End();

    private Block<T>* block;

    internal Shared(Block<T>* owned) => block = owned;
    internal static Shared<T, Policy> Create(T value, bool cross) => new(Block<T>.Create(value, cross));

    internal readonly ref T Data => ref block->Value;
    internal readonly bool Cross => block->Cross;
    internal readonly bool Same(Shared<T, Policy> other) => block == other.block;

    internal readonly Shared<T, Policy> Copy()
    {
        block->Strong.Keep(block->Cross);
        return this;
    }

    internal readonly Weak<T, Policy> Weaken()
    {
        block->Weak.Keep(block->Cross);
        return new Weak<T, Policy>(block);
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
        if (block != null && block->Strong.Last(block->Cross)) return true;
        block = null;
        return false;
    }

    internal readonly ref T LastValue => ref block->Value;

    internal void FinishLast()
    {
        var old = block;
        block = null;
        Block<T>.DropWeak(old);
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
internal unsafe struct Weak<T, Policy> : StoredValue<Weak<T, Policy>> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    public static Weak<T, Policy> Duplicate(Weak<T, Policy> value) => value.Copy();
    public static void Release(ref Weak<T, Policy> value) => value.End();

    private Block<T>* block;

    internal Weak(Block<T>* owned) => block = owned;

    internal readonly Weak<T, Policy> Copy()
    {
        block->Weak.Keep(block->Cross);
        return this;
    }

    internal readonly Shared<T, Policy>? Upgrade() =>
        block->Strong.Keep(block->Cross) ? new Shared<T, Policy>(block) : null;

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
        var old = block;
        block = null;
        Block<T>.DropWeak(old);
    }
}
