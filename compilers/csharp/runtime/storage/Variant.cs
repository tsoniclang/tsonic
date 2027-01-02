namespace Tsonic.Runtime;

// A union whose struct only the caller knows: in type Pair<A, B> = One<A> | One<B> | Bad the types One<int> | One<string>
// of Pair<int, string> and Pair<string, int> are one. The struct answers for each of its alternatives.
internal interface IVariant<TUnion> where TUnion : struct, IVariant<TUnion>
{
    uint Tag { get; }
    static abstract UnionLoan From(Loan<TUnion> place);
    static abstract UnionLoan Snapshot(in TUnion value);
}

internal interface IArm<TUnion, T> where TUnion : struct, IVariant<TUnion>
{
    static abstract uint Number { get; }
    static abstract ref T Item(ref TUnion union);
    static abstract ref readonly T Read(in TUnion union);
    static abstract TUnion Of(T item);
}

// The struct of such a union if the arguments leave one alternative: for T = U = Bad, T | U | Bad is a Bad.
internal struct Only<T>(T item) : IVariant<Only<T>>, IArm<Only<T>, T>, IStored<Only<T>>
{
    internal T Item = item;
    internal uint Tag = 1U;
    readonly uint IVariant<Only<T>>.Tag => Tag;
    static UnionLoan IVariant<Only<T>>.From(Loan<Only<T>> place) =>
        place.Value.Tag == 0U ? default : UnionLoan.Of(1U, Loan.Field(place, static owner => ref owner.Value.Item));
    static UnionLoan IVariant<Only<T>>.Snapshot(in Only<T> value) =>
        value.Tag == 0U ? default : UnionLoan.Of(1U, Loan.Snapshot(value.Item));
    static uint IArm<Only<T>, T>.Number => 1U;
    static ref T IArm<Only<T>, T>.Item(ref Only<T> union) => ref union.Item;
    static ref readonly T IArm<Only<T>, T>.Read(in Only<T> union) => ref union.Item;
    static Only<T> IArm<Only<T>, T>.Of(T item) => new(item);
    readonly void IStored<Only<T>>.Release(ref Only<T> value, object? caller)
    {
        if (value.Tag != 0U) Ask.End(ref value.Item, caller);
        value = default;
    }
    readonly Only<T> IStored<Only<T>>.Copy(in Only<T> value) => value.Tag == 0U ? default : new(Ask.Copy(in value.Item));
}

internal static class Variant
{
    internal static bool Is<TUnion, T>(in TUnion union) where TUnion : struct, IVariant<TUnion>, IArm<TUnion, T> => union.Tag == TUnion.Number;
    internal static ref T Item<TUnion, T>(ref TUnion union) where TUnion : struct, IVariant<TUnion>, IArm<TUnion, T> => ref TUnion.Item(ref union);
    internal static ref readonly T Read<TUnion, T>(in TUnion union) where TUnion : struct, IVariant<TUnion>, IArm<TUnion, T> => ref TUnion.Read(in union);
    internal static TUnion Of<TUnion, T>(T item) where TUnion : struct, IVariant<TUnion>, IArm<TUnion, T> => TUnion.Of(item);
}

internal readonly partial struct UnionLoan
{
    internal static UnionLoan From<TUnion>(Loan<TUnion> place) where TUnion : struct, IVariant<TUnion> => TUnion.From(place);
    internal static UnionLoan Snapshot<TUnion>(in TUnion value) where TUnion : struct, IVariant<TUnion> => TUnion.Snapshot(in value);
}
