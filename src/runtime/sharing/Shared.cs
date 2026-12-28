#nullable enable

namespace Tsonic.Generated;

// Only a last-owner effect needs a count. Plain shared values have
// one reference to a cell whose field remains stable during collection.
internal readonly struct Shared<T> where T : struct
{
    private sealed class Cell(T value)
    {
        internal T Value = value;
    }

    private readonly Cell cell;
    internal Shared(T value) => cell = new(value);
    internal ref T Data => ref cell.Value;
    internal bool Same(Shared<T> other) => cell == other.cell;
}

internal sealed class Counted<T>(T value, bool cross) where T : struct
{
    internal Count Strong = new();
    internal readonly bool Cross = cross;
    internal T Value = value;
    internal bool Keep() => Strong.Keep(Cross);
}

internal struct Shared<T, Policy> : StoredValue<Shared<T, Policy>>
    where T : struct where Policy : struct, ReleaseItem<T>
{
    public static Shared<T, Policy> Duplicate(Shared<T, Policy> value) => value.Copy();
    public static void Release(ref Shared<T, Policy> value) => value.End();

    private Counted<T>? cell;

    internal Shared(Counted<T> owned) => cell = owned;
    internal static Shared<T, Policy> Create(T value, bool cross) => new(new Counted<T>(value, cross));
    internal readonly ref T Data => ref cell!.Value;
    internal readonly bool Same(Shared<T, Policy> other) => cell == other.cell;

    internal readonly Shared<T, Policy> Copy()
    {
        if (!cell!.Keep()) throw new System.InvalidOperationException("Copy after last owner");
        return this;
    }

    internal readonly Weak<T, Policy> Weaken() => new(cell!);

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

    internal bool BeginLast()
    {
        if (cell != null && cell.Strong.Last(cell.Cross)) return true;
        cell = null;
        return false;
    }

    internal readonly ref T LastValue => ref cell!.Value;

    internal void FinishLast()
    {
        cell!.Value = default;
        cell = null;
    }

    internal void End()
    {
        if (!BeginLast()) return;
        try { Policy.End(ref LastValue); }
        finally { FinishLast(); }
    }
}

// A weak descriptor holds the header. Only acquiring a positive count
// permits access to the payload. The collector never decides visibility.
internal readonly struct Weak<T, Policy>(Counted<T> cell)
    where T : struct where Policy : struct, ReleaseItem<T>
{
    internal Shared<T, Policy>? Upgrade() => cell.Keep() ? new Shared<T, Policy>(cell) : null;
}
