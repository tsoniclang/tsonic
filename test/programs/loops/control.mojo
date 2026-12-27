# Negative controls for the macOS thread checker. Each mode must produce its own diagnostic.
from std.atomic import Atomic, Ordering
from std.ffi import external_call
from std.memory.alloc import unsafe_alloc
from std.sys import argv

comptime Raw = Pointer[NoneType, MutUntrackedOrigin]


struct Input:
    var block: Pointer[Int, MutUntrackedOrigin]
    var ready: Atomic[Int32]

    def __init__(out self):
        self.block = unsafe_alloc[Int](1)
        self.block[] = 0
        self.ready = Atomic[Int32](0)


def worker(at: Raw) abi(.c) -> Raw:
    var input = at.unsafe_bitcast[Input]()
    # A relaxed flag fixes the order in the release case without synchronizing the writes.
    var mode = input[].ready.load[ordering=Ordering.relaxed]()
    while mode == 0:
        mode = input[].ready.load[ordering=Ordering.relaxed]()
    if mode == 1:
        input[].block[] = 1
    else:
        print(input[].block[])
    return at


def main() raises:
    var released = argv()[1] == "released"
    var input = Input()
    var at = Pointer(to=input).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()
    var thread: UInt64 = 0
    if external_call["pthread_create", Int32](Pointer(to=thread), Int(0), worker, at) != 0:
        raise Error("pthread_create")
    if released:
        input.block.unsafe_free()
        input.ready.store[ordering=Ordering.relaxed](2)
    else:
        input.ready.store[ordering=Ordering.relaxed](1)
        input.block[] = 2
    if external_call["pthread_join", Int32](thread, Int(0)) != 0:
        raise Error("pthread_join")
    if not released:
        input.block.unsafe_free()
