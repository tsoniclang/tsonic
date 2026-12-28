#nullable enable
namespace Tsonic.Platform;

// Read grants are checked in ets. Taking T does not retire the weak
// header. Each transfer clears its field before the caller can run an end.
public sealed class Allocation<H, T>(H initialHeader, T initialValue)
{
    private H control = initialHeader;
    private T item = initialValue;

    public ref readonly H header() => ref control;
    public ref readonly T value() => ref item;
    public bool ptrEq(Allocation<H, T> other) => ReferenceEquals(this, other);

    public T take()
    {
        T previous = item;
        item = default!;
        return previous;
    }

    public H release()
    {
        H previous = control;
        control = default!;
        return previous;
    }
}
