from std.memory import MaybeUninit, Pointer as Raw, unsafe_memcpy
from std.memory.alloc import unsafe_alloc
from std.sys import size_of


@fieldwise_init
struct Pointer[T: Movable & Deinitable](ImplicitlyCopyable, Identifiable):
    var data: Raw[Self.T, MutUntrackedOrigin]

    def __is__(self, other: Self) -> Bool:
        return self.data == other.data

    def offset(self, delta: Int64) -> Self:
        return Self(self.data.unsafe_offset(Int(delta)))

    def read(self) -> Self.T:
        var result = MaybeUninit[Self.T]()
        unsafe_memcpy(dest=result.unsafe_ptr(), src=self.data, count=1)
        return result^.unsafe_assume_init()

    def write(self, value: Self.T):
        unsafe_memcpy(dest=self.data, src=Raw(to=value), count=1)


def pointer[T: Movable & Deinitable, //](source: Span[T, MutUnsafeAnyOrigin]) -> Pointer[T]:
    return Pointer[T](source.unsafe_ptr().unsafe_origin_cast[MutUntrackedOrigin]())


def heapAllocate[T: Movable & Deinitable](count: UInt32) raises -> Pointer[T]:
    comptime if size_of[T]() > 0:
        if Int(count) > Int.max // size_of[T]():
            raise Error("The allocation is too large")
        if count != 0:
            return Pointer[T](unsafe_alloc[T](Int(count)))
    return Pointer[T](Raw[T, MutUntrackedOrigin].unsafe_dangling())


def freeBlock[T: Movable & Deinitable, //](first: Pointer[T], count: UInt32):
    comptime if size_of[T]() > 0:
        if count != 0:
            first.data.unsafe_free()


def copyPrefix[T: Movable & Deinitable, //](target: Pointer[T], source: Pointer[T], count: UInt32):
    unsafe_memcpy(dest=target.data, src=source.data, count=Int(count))


def view[T: Movable & Deinitable, //](first: Pointer[T], count: UInt32) -> Span[T, ImmUnsafeAnyOrigin]:
    return Span[T, ImmUnsafeAnyOrigin](
        unsafe_ptr=first.data.unsafe_mut_cast[False]().unsafe_origin_cast[ImmUnsafeAnyOrigin](), length=Int(count)
    )


def edit[T: Movable & Deinitable, //](
    mut first: Pointer[T], start: UInt32, count: UInt32
) -> Span[T, MutUnsafeAnyOrigin]:
    var data = first.data.unsafe_offset(Int(start))
    return Span[T, MutUnsafeAnyOrigin](
        unsafe_ptr=data.unsafe_origin_cast[MutUnsafeAnyOrigin](), length=Int(count)
    )
