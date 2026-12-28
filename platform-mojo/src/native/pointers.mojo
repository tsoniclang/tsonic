from std.memory.alloc import unsafe_alloc
from std.sys import size_of
from tsonic_runtime.fault import Failure


def allocate[T: AnyType](count: UInt32) raises Failure -> Pointer[T, MutUntrackedOrigin]:
    comptime stride = size_of[T]()
    if count == 0 or stride == 0:
        return Pointer[T, MutUntrackedOrigin].unsafe_dangling()
    if stride > 0x7fff_ffff_ffff_ffff // Int(count):
        raise Failure("Allocation is too large", "")
    # Positive representable size and the element's own alignment.
    return unsafe_alloc[T](Int(count))


def free[T: AnyType](first: Pointer[T, MutUntrackedOrigin], count: UInt32):
    if count != 0 and size_of[T]() != 0:
        # The raw owner supplies the original base and count once.
        first.unsafe_free()


def view[T: AnyType](first: Pointer[T, MutUntrackedOrigin], count: UInt32) -> Span[T, origin_of(first)]:
    # The grant covers exactly this initialized prefix until the loan ends.
    var address = first.unsafe_mut_cast[False]().unsafe_origin_cast[origin_of(first)]()
    return Span(unsafe_ptr=address, length=Int(count))


def edit[T: AnyType](mut first: Pointer[T, MutUntrackedOrigin], count: UInt32) -> Span[T, origin_of(first)]:
    # The caller excludes every other use for the full span lifetime.
    return Span(unsafe_ptr=first.unsafe_origin_cast[origin_of(first)](), length=Int(count))
