from std.sys import size_of


def listMemory[T: Movable & Deinitable](count: UInt32, kind: UInt8) raises -> List[T]:
    comptime if size_of[T]() > 0:
        if Int(count) > Int.max // size_of[T]():
            raise Error("The list is too large")
    return List[T](unsafe_uninit_length=Int(count))


def arrayMemory[T: Movable & Deinitable, N: Int](count: UInt32, kind: UInt8) -> Array[T, N]:
    return Array[T, N](uninitialized=True)
