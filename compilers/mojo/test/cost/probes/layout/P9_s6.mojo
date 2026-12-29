# ordered map of our own: entries in one block in the order of insertion, a table of positions; against Dict
from std.time import perf_counter_ns
from std.memory import MaybeUninit
from std.bit import count_trailing_zeros
trait Key(Copyable, Deinitable, Movable):
    def code(self) -> UInt64: ...
    def same(self, other: Self) -> Bool: ...
struct Entry[K: Key, V: Movable & Deinitable](Movable):
    var key: Self.K
    var value: Self.V
    var hash: UInt32
    var alive: Bool
    def __init__(out self, var key: Self.K, var value: Self.V, hash: UInt32): self.key = key^; self.value = value^; self.hash = hash; self.alive = True
@fieldwise_init
struct I(Key, ImplicitlyCopyable):
    var v: Int32
    @inline(.always)
    def code(self) -> UInt64:
        var x = UInt64(UInt32(self.v)) * 0x9E3779B97F4A7C15
        return x ^ (x >> 32)
    @inline(.always)
    def same(self, other: Self) -> Bool: return self.v == other.v
struct T(Key, ImplicitlyCopyable):
    var v: String
    def __init__(out self, v: String): self.v = v
    @inline(.always)
    def code(self) -> UInt64: return hash(self.v)
    @inline(.always)
    def same(self, other: Self) -> Bool: return self.v == other.v
struct Map[K: Key, V: Movable & Deinitable](Movable):
    var entries: List[Entry[Self.K, Self.V]]
    var table: List[UInt32]   # 0 empty, 1 removed, else position + 2
    var alive: Int
    def __init__(out self): self.entries = {}; self.table = List[UInt32](length=8, fill=0); self.alive = 0
    @inline(.always)
    def find(self, key: Self.K) -> Int:
        var h = key.code()
        var mask = UInt64(len(self.table) - 1)
        var at = h & mask
        while True:
            var p = self.table.unsafe_get(Int(at))
            if p == 0: return -1
            if p != 1:
                ref e = self.entries.unsafe_get(Int(p - 2))
                if e.hash == UInt32(h >> 32) and e.key.same(key): return Int(p - 2)
            at = (at + 1) & mask
    def rebuild(mut self):
        var size = 8
        while size * 5 < (self.alive + 1) * 10: size *= 2
        var fresh = List[Entry[Self.K, Self.V]](capacity=size)
        self.table = List[UInt32](length=size, fill=0)
        var all = List[Entry[Self.K, Self.V]]()
        swap(all, self.entries)
        for var e in all^:
            if e.alive:
                var at = Int(e.key.code()) & (size - 1)
                while self.table.unsafe_get(at) != 0: at = (at + 1) & (size - 1)
                self.table.unsafe_get(at) = UInt32(len(fresh) + 2)
                fresh.append(e^)
        self.entries = fresh^
    def set(mut self, key: Self.K, var value: Self.V):
        var p = self.find(key)
        if p >= 0:
            self.entries.unsafe_get(p).value = value^
            return
        if (len(self.entries) + 1) * 10 > len(self.table) * 6: self.rebuild()
        var h = key.code()
        var mask = len(self.table) - 1
        var at = Int(h) & mask
        while self.table.unsafe_get(at) > 1: at = (at + 1) & mask
        self.table.unsafe_get(at) = UInt32(len(self.entries) + 2)
        self.entries.append(Entry(key.copy(), value^, UInt32(h >> 32)))
        self.alive += 1
    def remove(mut self, key: Self.K) -> Bool:
        var p = self.find(key)
        if p < 0: return False
        var mask = len(self.table) - 1
        var at = Int(key.code()) & mask
        while self.table.unsafe_get(at) != UInt32(p + 2): at = (at + 1) & mask
        self.table.unsafe_get(at) = 1
        self.entries.unsafe_get(p).alive = False
        self.alive -= 1
        if len(self.entries) > 32 and self.alive * 4 < len(self.entries): self.rebuild()
        return True
def main() raises:
    var n = 100_000
    var keys = List[T]()
    for i in range(n): keys.append(T("key" + String(i)))
    for _ in range(2):
        var t = perf_counter_ns(); var s = 0
        var d = Map[T, Int32]()
        for i in range(n): d.set(keys[i], Int32(i))
        print("insert text", Float64(perf_counter_ns() - t) / Float64(n), end="  ")
        t = perf_counter_ns()
        for i in range(n): s += Int(d.entries.unsafe_get(d.find(keys[i])).value)
        print("find text", Float64(perf_counter_ns() - t) / Float64(n), s, end="  ")
        t = perf_counter_ns()
        for i in range(n):
            if i % 100 != 0: _ = d.remove(keys[i])
        print("remove", Float64(perf_counter_ns() - t) / Float64(n), end="  ")
        t = perf_counter_ns(); s = 0
        for _ in range(1000):
            for i in range(len(d.entries)):
                if d.entries.unsafe_get(i).alive: s += Int(d.entries.unsafe_get(i).value)
        print("loop per item", Float64(perf_counter_ns() - t) / Float64(1000 * d.alive), s)
        t = perf_counter_ns()
        var m = Map[I, Int32]()
        for i in range(n): m.set(I(Int32(i * 7)), Int32(i))
        print("insert int", Float64(perf_counter_ns() - t) / Float64(n), end="  ")
        t = perf_counter_ns(); s = 0
        for i in range(n): s += Int(m.entries.unsafe_get(m.find(I(Int32(i * 7)))).value)
        print("find int", Float64(perf_counter_ns() - t) / Float64(n), s)
    var q = Map[I, Int32]()
    var t = perf_counter_ns()
    for i in range(3_000_000):
        q.set(I(Int32(i)), Int32(i))
        if i >= 10: _ = q.remove(I(Int32(i - 10)))
    print("queue of 10, per step", Float64(perf_counter_ns() - t) / 3e6, q.alive)
