# One address for the counts and the value, even for two empty types.
from std.sys import align_of, size_of
from std.memory.alloc import unsafe_alloc


@fieldwise_init
struct _Owners[H: Movable, T: Movable](Movable, Deinitable where conforms_to(H, Deinitable) and conforms_to(T, Deinitable)):
    var head: Self.H
    var body: Self.T


struct Allocation[H: Movable, T: Movable](ImplicitlyCopyable, Movable, Identifiable):
    comptime Storage = _Owners[Self.H, Self.T]
    var _at: Pointer[Self.Storage, MutUntrackedOrigin]

    def __init__(out self, var header: Self.H, var value: Self.T):
        # Only a zero-sized allocation needs a separate identity byte.
        comptime if size_of[Self.Storage]() == 0:
            self._at = unsafe_alloc[UInt8](1, alignment=align_of[Self.Storage]()).unsafe_bitcast[Self.Storage]()
        else:
            self._at = unsafe_alloc[Self.Storage](1)
        self._at.unsafe_write(Self.Storage(header^, value^))

    @always_inline
    def header(self) -> ref[origin_of(self)] Self.H:
        # The header remains live after take until the final release.
        return Pointer(to=self._at[].head).unsafe_mut_cast[False]().unsafe_origin_cast[origin_of(self)]()[]

    @always_inline
    def value(self) -> ref[origin_of(self)] Self.T:
        # The raw caller excludes the last take for the duration of this loan.
        return Pointer(to=self._at[].body).unsafe_mut_cast[False]().unsafe_origin_cast[origin_of(self)]()[]

    def ptrEq(self, other: Self) -> Bool:
        return self._at == other._at

    def __is__(self, other: Self) -> Bool:
        return self.ptrEq(other)

    def take(self) -> Self.T:
        # The library performs this transition once, after all strong loans.
        return Pointer(to=self._at[].body).unsafe_take_pointee()

    def release(self) -> Self.H:
        # Both slots are empty before the matching free. No implicit end.
        var result = Pointer(to=self._at[].head).unsafe_take_pointee()
        comptime if size_of[Self.Storage]() == 0:
            self._at.unsafe_bitcast[UInt8]().unsafe_free()
        else:
            self._at.unsafe_free()
        return result^
