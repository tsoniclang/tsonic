# a result that arrives on another thread wakes the thread that drives main; and a lock that knows its owner
from std.ffi import external_call
from std.atomic import Atomic
from std.memory.alloc import unsafe_alloc
from std.time import perf_counter_ns
comptime U = MutUnsafeUntrackedOrigin
comptime Raw = Pointer[UInt64, U]
struct Wake(Movable):        # one for each driving thread
    var lock: Raw            # pthread_mutex_t, pthread_cond_t
    var condition: Raw
    var rings: UInt32
    def __init__(out self):
        self.lock = unsafe_alloc[UInt64](8).unsafe_origin_cast[U](); self.condition = unsafe_alloc[UInt64](8).unsafe_origin_cast[U](); self.rings = 0
        for i in range(8): self.lock.unsafe_offset(i)[] = 0; self.condition.unsafe_offset(i)[] = 0
    def ring(mut self):
        _ = external_call["pthread_mutex_lock", Int32](self.lock); self.rings += 1
        _ = external_call["pthread_cond_signal", Int32](self.condition); _ = external_call["pthread_mutex_unlock", Int32](self.lock)
    def wait(mut self):
        _ = external_call["pthread_mutex_lock", Int32](self.lock)
        while self.rings == 0: _ = external_call["pthread_cond_wait", Int32](self.condition, self.lock)
        self.rings = 0
        _ = external_call["pthread_mutex_unlock", Int32](self.lock)
    def forget(deinit self): self.lock.unsafe_free(); self.condition.unsafe_free()
struct Pending(Movable):     # the block of a result that a library gives later
    var state: Atomic[Int32] # 0 open, 1 ready
    var value: Int32
    var wake: Pointer[Wake, U]
    def __init__(out self, wake: Pointer[Wake, U]): self.state = Atomic[Int32](0); self.value = 0; self.wake = wake
def worker(arg: Pointer[NoneType, U]) abi(.c) -> Pointer[NoneType, U]:
    var p = arg.unsafe_bitcast[Pending]()
    p[].value = 42
    p[].state.store[ordering=.release](1)
    p[].wake[].ring()
    return arg
struct Lock(Movable):
    var owner: Atomic[Int]
    def __init__(out self): self.owner = Atomic[Int](0)
    def take(mut self) -> Bool:       # False: this thread has it already
        var me = external_call["pthread_self", Int]()
        while True:
            var seen = 0
            if self.owner.compare_exchange(seen, me): return True
            if seen == me: return False
            _ = external_call["sched_yield", Int32]()
    def give(mut self): self.owner.store(0)
def main():
    var wake = Wake()
    var at = Pointer(to=wake).unsafe_origin_cast[U]()
    var t = perf_counter_ns()
    for i in range(1000):
        var pending = Pending(at)
        var p = Pointer(to=pending).unsafe_origin_cast[U]()
        var thread: UInt64 = 0
        _ = external_call["pthread_create", Int32](Pointer(to=thread), Int(0), worker, p.unsafe_bitcast[NoneType]())
        while p[].state.load[ordering=.acquire]() == 0: at[].wait()
        if p[].value != 42: print("wrong")
        _ = external_call["pthread_join", Int32](thread, Int(0))
        _ = pending^
    print("1000 results from other threads, us each", Float64(perf_counter_ns() - t) / 1e6)
    var lock = Lock()
    print("lock", lock.take(), "again", lock.take())
    lock.give()
    t = perf_counter_ns()
    for _ in range(100_000_000): _ = lock.take(); lock.give()
    print("take and give", Float64(perf_counter_ns() - t) / 1e8, "ns")
    wake^.forget()
