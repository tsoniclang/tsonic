#nullable enable
using System;

namespace Tsonic.Generated;

// A managed location survives movement by the collector. The getter is
// closed over the selected owner and already evaluated positions.
internal abstract class Location<T>
{
    internal abstract ref T Value { get; }
}

internal class Cell<T> : Location<T>
{
    private T value;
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
}

internal static class Loan
{
    internal static Loan<T> Of<T>(Location<T> source) => new(source);
    internal static Loan<T> Of<T>(Getter<T> read) => new(read);
    internal static Loan<T> Snapshot<T>(T value) => new(new Cell<T>(value));
}

// Only an immutable scalar with no observable origin uses Scalar.
// An arm loan always carries the actual typed field, never a layout cast.
internal readonly struct UnionLoan
{
    internal static readonly byte Absent = 0;
    internal readonly uint Tag;
    private readonly object payload;
    private UnionLoan(uint tag, object value) { Tag = tag; payload = value; }
    internal static UnionLoan Of<T>(uint tag, Loan<T> place) => new(tag, place.Source);
    internal static UnionLoan Scalar<T>(uint tag, T value) => new(tag, value!);
    internal T Read<T>() => payload is Location<T> location ? location.Value : (T)payload;
    internal ref T As<T>() => ref ((Location<T>)payload).Value;
}

// Copies of this descriptor preserve object identity. Only checked moves
// transfer a language end. The collector owns the object's lifetime.
internal struct Owner
{
    internal object? Identity { get; private set; }
    internal static Owner Create<T>() where T : struct => new() { Identity = new Cell<T>(new T()) };
    internal readonly ref T Data<T>() => ref ((Cell<T>)Identity!).Value;
    internal readonly bool Same(in Owner other) => ReferenceEquals(Identity, other.Identity);
    internal Owner Take()
    {
        var value = this;
        this = default;
        return value;
    }
    internal void Set(Owner next) => this = next;
    internal void End() => this = default;
}
