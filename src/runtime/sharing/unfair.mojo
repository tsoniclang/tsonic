# Darwin. An os_unfair_lock has one word and needs no separate storage.
from std.ffi import external_call
from .mutex import Lock, cell
from .place import lendstate


struct Unfair(Lock):
    var owner: UInt64
    var lock: UInt32

    def __init__(out self):
        self.owner = 0
        self.lock = 0

    def held(self, thread: UInt64) -> Bool:
        return cell(self.owner).load() == thread

    def enter(self, thread: UInt64):
        external_call["os_unfair_lock_lock", NoneType](lendstate(self.lock))
        cell(self.owner).store(thread)

    def leave(self):
        cell(self.owner).store(0)
        external_call["os_unfair_lock_unlock", NoneType](lendstate(self.lock))
