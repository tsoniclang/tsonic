from std.time import perf_counter_ns
from std.memory import unsafe_memcpy
from std.memory.alloc import unsafe_alloc

comptime Address = Pointer[UInt32, MutUntrackedOrigin]


struct Arena(Movable):
    var first: Address

    def __init__(out self):
        self.first = unsafe_alloc[UInt32](4095)
        self.first[] = 1

    def allocate(self, count: UInt32) raises -> Address:
        var start = self.first[]
        if count > 4095 - start:
            raise Error("Arena full")
        self.first[] = start + count
        return self.first.unsafe_offset(Int(start))

    def used(self) -> UInt32:
        return self.first[]

    def __deinit__(deinit self):
        self.first.unsafe_free()


struct Values(Movable):
    var data: Address
    var count: UInt32
    var capacity: UInt32

    def __init__(out self):
        self.data = Address.unsafe_dangling()
        self.count = 0
        self.capacity = 0

    def add(mut self, arena: Arena, value: UInt32) raises:
        if self.count == self.capacity:
            if self.count == UInt32.max:
                raise Error("The list is too large")
            var n = UInt32(1) if self.count == 0 else self.count * 2
            if self.count > UInt32.max // 2:
                n = UInt32.max
            var data = arena.allocate(n)
            if self.count != 0:
                unsafe_memcpy(dest=data, src=self.data, count=Int(self.count))
            self.data = data
            self.capacity = n
        self.data[unsafe_offset=Int(self.count)] = value
        self.count += 1


def batch(seed: UInt32) raises -> UInt32:
    var arena = Arena()
    var left = Values()
    var right = Values()
    for i in range(1024):
        left.add(arena, seed + UInt32(i))
        right.add(arena, seed + 1024 - UInt32(i))
    var total = UInt32(0)
    for i in range(Int(left.count)):
        total += left.data[unsafe_offset=i]
    for i in range(Int(right.count)):
        total += right.data[unsafe_offset=i]
    return total + arena.used()


def bench(name: String) raises -> Tuple[Int, UInt32]:
    if name != "arena":
        raise Error("Unknown arena case")
    var total = UInt32(0)
    var start = perf_counter_ns()
    for i in range(256):
        total += batch(UInt32(i))
    return (Int(perf_counter_ns() - start), total)
