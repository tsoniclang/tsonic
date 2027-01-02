#nullable enable
using System;

namespace Tsonic.Runtime;

// A managed location survives movement by the collector. The getter is
// closed over the selected owner and already evaluated positions.
internal abstract class Location<T>
{
    internal abstract ref T Value { get; }
}

internal class Cell<T> : Location<T>
{
    internal T value;
    internal Cell(T initial) => value = initial;
    internal override ref T Value => ref value;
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
    internal T Read<T>() => payload is Location<T> location ? location.Value : (T)payload;
    internal Loan<T> Place<T>() => new((Location<T>)payload);
    internal ref T As<T>() => ref ((Location<T>)payload).Value;
}

// Copies of this descriptor preserve object identity. Only checked moves
// transfer a language end. The collector owns the object's lifetime.
internal struct Owner
{
    internal object? Identity { get; private set; }
    internal static Owner Create<T>() where T : struct => new() { Identity = new Cell<T>(new T()) };
    internal readonly Loan<T> Place<T>() => new((Cell<T>)Identity!);
    internal readonly ref T Data<T>() => ref ((Cell<T>)Identity!).Value;
    internal readonly bool Same(in Owner other) => ReferenceEquals(Identity, other.Identity);
    internal Owner Take()
    {
        var value = this;
        this = default;
        return value;
    }
    internal void End() => this = default;
}

// The struct with the fields of a shared object ends it through its handle.
internal interface OwnedValue
{
    static abstract void Release(ref Owner value, object? caller = null);
}

internal struct OwnedItems<T> : Items<Owner> where T : struct, OwnedValue
{
    private object? caller;
    public readonly bool Releases => true;
    public readonly bool Called => true;
    public void Enter(object caller) => this.caller = caller;
    public readonly Owner Copy(Owner value) => throw new System.InvalidOperationException("Copy of a value that only moves");
    public readonly void Release(ref Owner value) => T.Release(ref value, caller);
}
