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
