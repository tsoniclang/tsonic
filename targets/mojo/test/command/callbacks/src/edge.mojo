from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Handler, Loop
from .ticks import Tick


trait MapOne(Callback):
    def invoke(self, mut loop: Loop, n: Int32) raises Failure -> Int32:
        ...


def apply[F: MapOne, //](mut loop: Loop, f: F, n: Int32) raises Failure -> Int32:
    return f.invoke(loop, n)


def log(n: Int32):
    print(n)


struct Registry(Defaultable, Movable):
    def __init__(out self):
        pass

    def __deinit__(deinit self):
        print("state")


@fieldwise_init
struct Job[F: Tick](Handler, not Deinitable):
    var f: Self.F
    var fails: Bool

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        self.f.invoke(loop)
        return None

    def end(deinit self, mut loop: Loop) raises Failure:
        self.f^.end(loop)
        if self.fails:
            raise Failure("end failed", "edge.mojo")


def cancel[F: Tick, //](mut loop: Loop, var f: F):
    loop.cancel(loop.call(0, Job[F](f^, False)))


def submit[F: Tick, //](mut loop: Loop, mut registry: Registry, var f: F):
    _ = loop.call(0, Job[F](f^, False))
