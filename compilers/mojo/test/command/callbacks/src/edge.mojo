from tsonic_runtime.fault import Failure
from .ticks import Tick


trait MapOne(Movable):
    def invoke(self, n: Int32) raises Failure -> Int32:
        ...


def apply[F: MapOne, //](f: F, n: Int32) raises Failure -> Int32:
    return f.invoke(n)


def log(n: Int32):
    print(n)


struct Registry(Movable):
    var count: UInt32

    def __init__(out self):
        self.count = 0

    def __deinit__(deinit self):
        print("state", self.count)


def cancel[F: Tick, //](var f: F) raises Failure:
    f^.end()


def submit[F: Tick, //](mut registry: Registry, var f: F) raises Failure:
    registry.count += 1
    f^.end()
