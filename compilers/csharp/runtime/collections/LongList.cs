#nullable enable
using System;

namespace Tsonic.Runtime;

// A list of fixed length on the heap whose type has the length, for a struct that reads it from there:
//     struct Grid<T, TRows>      Grid<int, LongList<int, Length1000>>
internal struct LongList<T, TLength> : IStored<LongList<T, TLength>>, IRows<LongList<T, TLength>, T>
    where TLength : struct, Number<uint>
{
    internal ListBlock<T> Rows;

    public static uint Length => default(TLength).Value;
    public static implicit operator ListBlock<T>(LongList<T, TLength> list) => list.Rows;
    public static implicit operator LongList<T, TLength>(ListBlock<T> rows) => new() { Rows = rows };

    internal static LongList<T, TLength> Create(uint size) => ListBlock<T>.Create(size);
    internal static LongList<T, TLength> Adopt(T[] items, uint? extent = null) => ListBlock<T>.Adopt(items, extent);
    internal static LongList<T, TLength> Filled(uint size, T seed, object? caller = null) =>
        ListBlock<T>.Filled(size, seed, caller);

    static LongList<T, TLength> IRows<LongList<T, TLength>, T>.Create(scoped ReadOnlySpan<T> items) => Adopt(items.ToArray());
    static LongList<T, TLength> IRows<LongList<T, TLength>, T>.Zero(uint size) => Create(size);
    static Span<T> IRows<LongList<T, TLength>, T>.Part(ref LongList<T, TLength> rows) => rows.Rows.Part();
    static ReadOnlySpan<T> IRows<LongList<T, TLength>, T>.ReadPart(in LongList<T, TLength> rows) => rows.Rows.Part();
    static T IRows<LongList<T, TLength>, T>.TakeAt(ref LongList<T, TLength> rows, uint index) => rows.Rows.TakeAt(index);
    void IStored<LongList<T, TLength>>.Release(ref LongList<T, TLength> value, object? caller) => value.Rows.End(caller);
    LongList<T, TLength> IStored<LongList<T, TLength>>.Copy(in LongList<T, TLength> value) => value.Rows.Copy();

    internal LongList<T, TLength> Initial(uint index, T value, object? caller = null)
    {
        Rows = Rows.Initial(index, value, caller);
        return this;
    }

    internal LongList<T, TLength> Take() => Rows.Take();
    internal readonly LongList<T, TLength> Copy() => Rows.Copy();
    internal void End(object? caller = null) => Rows.End(caller);
    internal void EndRange(uint first, uint end, object? caller = null) => Rows.EndRange(first, end, caller);
    internal void FinishUnpack() => Rows.FinishUnpack();
    internal readonly uint Count() => Rows.Count();
    internal readonly Slice<T> Part() => Rows.Part();
    internal readonly Slice<T> Part(uint start, string? site = null) => Rows.Part(start, site);
    internal readonly Slice<T> Part(uint first, uint end, string? site = null) => Rows.Part(first, end, site);
    internal readonly void Exchange(uint first, uint second, string? site = null) => Rows.Exchange(first, second, site);
    internal readonly ref T At(uint index, string? site = null) => ref Rows.At(index, site);
    internal readonly ref T Element(uint index) => ref Rows.Element(index);
    internal T TakeAt(uint index) => Rows.TakeAt(index);
}
