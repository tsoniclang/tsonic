# Darwin. An os_unfair_lock has one word and needs no separate storage.
from std.ffi import external_call
from std.atomic import Atomic
from .mutex import Lock, cell
from .place import lendstate


struct Unfair(Lock):
    var owner: Atomic[UInt64]
    var lock: Atomic[UInt32]

    def __init__(out self):
        self.owner = Atomic[UInt64](0)
        self.lock = Atomic[UInt32](0)

    def held(self, thread: UInt64) -> Bool:
        return cell(self.owner).load() == thread

    def enter(ref self, thread: UInt64):
        external_call["os_unfair_lock_lock", NoneType](lendstate(self.lock))
        cell(self.owner).store(thread)

    def leave(ref self):
        cell(self.owner).store(0)
        external_call["os_unfair_lock_unlock", NoneType](lendstate(self.lock))
