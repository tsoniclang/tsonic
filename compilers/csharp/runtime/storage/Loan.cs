#nullable enable
using System;

namespace Tsonic.Runtime;

// A managed location survives movement by the collector. The getter is
// closed over the selected owner and already evaluated positions.
internal abstract class Location<T>
{
    internal abstract ref T Value { get; }
}

internal class Cell<T> : Location<T>, IShared<Cell<T>>
{
    internal T value;
    internal Cell(T initial) => value = initial;
    internal override ref T Value => ref value;

    void IShared<Cell<T>>.Release(ref Owner<Cell<T>> owner, object? caller)
    {
        if (default(T) is OwnedValue<T>) ((OwnedValue<T>)default(T)!).Release(ref owner, caller);
        else owner = default;
    }
}

internal delegate ref T Getter<T>();

internal readonly struct Loan<T>
{
    private sealed class Projection(Getter<T> read) : Location<T>
    {
        internal override ref T Value => ref read();
    }

    internal readonly Location<T> Source;
    internal Loan(Location<T> source) => Source = source;
    internal Loan(Getter<T> read) => Source = new Projection(read);
    internal ref T Value => ref Source.Value;

    // The place of a stored loan of `T | null`.
    internal ref readonly T OrAbsent()
    {
        if (Source is null) return ref Absent.Of<T>();
        return ref Source.Value;
    }
}

internal delegate ref T Project<in P, T>(P owner);
internal delegate ref T Indexed<in P, T>(P owner, uint index);

internal static class Loan
{
    private sealed class Path<P,T>(P owner, Project<P,T> project) : Location<T>
    {
        internal override ref T Value => ref project(owner);
    }

    private sealed class Item<P,T>(P owner, uint index, Indexed<P,T> project) : Location<T>
    {
        internal override ref T Value => ref project(owner, index);
    }

    internal static Loan<T> Field<P,T>(Loan<P> place, Project<Location<P>,T> project) =>
        new(new Path<Location<P>,T>(place.Source, project));
    internal static Loan<T> From<P,T>(P owner, Project<P,T> project) => new(new Path<P,T>(owner, project));
    internal static Loan<T> Index<P,T>(P owner, uint index, Indexed<P,T> project) => new(new Item<P,T>(owner, index, project));
    internal static Loan<T> Of<T>(Location<T> source) => new(source);
    internal static Loan<T> Of<T>(Getter<T> read) => new(read);
    internal static Loan<T> Snapshot<T>(T value) => new(new Cell<T>(value));
}

// Only an immutable scalar with no observable origin uses Scalar.
// An arm loan always carries the actual typed field, never a layout cast.
internal readonly partial struct UnionLoan
{
    internal static readonly byte Absent = 0;
    internal readonly uint Tag;
    private readonly object payload;
    private UnionLoan(uint tag, object value) { Tag = tag; payload = value; }
    internal static UnionLoan Of<T>(uint tag, Loan<T> place) => new(tag, place.Source);
    internal static UnionLoan Scalar<T>(uint tag, T value) => new(tag, value!);
    internal UnionLoan Renumber(uint from, uint to) => Tag == from ? new(to, payload) : this;
    // The alternatives of a union without a family are told apart by their type.
    internal bool Holds<T>() =>
        payload is Location<T> or T || (default(T) is IAlternatives<T> && ((IAlternatives<T>)default(T)!).Has(this));
    internal UnionLoan Renumber<T>(uint to) => Holds<T>() ? new(to, payload) : this;
    internal T Read<T>() => payload is Location<T> location ? location.Value : View<T>();
    internal Loan<T> Place<T>() => new(Located<T>());
    internal ref T As<T>() => ref Located<T>().Value;
    // The loan of a T. A T that is a union itself gives its alternative.
    internal static UnionLoan Any<T>(Loan<T> place) =>
        default(T) is IAlternatives<T> ? ((IAlternatives<T>)default(T)!).Lend(place) : Of(1U, place);
    private Location<T> Located<T>() => payload as Location<T> ?? new Cell<T>(View<T>());
    private T View<T>() => default(T) is IAlternatives<T> ? ((IAlternatives<T>)default(T)!).View(this) : (T)payload;
}

// A union that is the argument for one alternative of another union: LostOrTorn for E in string | E. The loan has a Lost or
// a Torn, and the view of it as a LostOrTorn owns nothing.
internal interface IAlternatives<T>
{
    bool Has(UnionLoan union);
    UnionLoan Lend(Loan<T> place);
    T View(UnionLoan union);
}

// Copies of this handle preserve object identity. Only checked moves
// transfer a language end. The collector owns the object's lifetime.
// The object answers its own end, so a struct can hold a handle to its own type.
internal struct Owner<C> : IStored<Owner<C>> where C : class, IShared<C>
{
    internal C? Identity;
    internal readonly bool Same(in Owner<C> other) => ReferenceEquals(Identity, other.Identity);
    internal Owner<C> Take()
    {
        var value = this;
        this = default;
        return value;
    }
    internal void End(object? caller = null) => Identity?.Release(ref this, caller);
    readonly void IStored<Owner<C>>.Release(ref Owner<C> value, object? caller) => value.End(caller);
    readonly Owner<C> IStored<Owner<C>>.Copy(in Owner<C> value) => value;
}

// The object behind a handle.
internal interface IShared<C> where C : class, IShared<C>
{
    void Release(ref Owner<C> value, object? caller);
}

// The struct with the fields of a shared object ends it through its handle.
internal interface OwnedValue<T>
{
    void Release(ref Owner<Cell<T>> value, object? caller);
}

internal static class Owner
{
    internal static Owner<Cell<T>> Create<T>() where T : struct => new() { Identity = new Cell<T>(new T()) };
    internal static Loan<T> Place<T>(this in Owner<Cell<T>> owner) => new(owner.Identity!);
    internal static ref T Data<T>(this in Owner<Cell<T>> owner) => ref owner.Identity!.value;
}
