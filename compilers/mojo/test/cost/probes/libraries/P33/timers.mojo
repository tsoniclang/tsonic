from callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop


trait Tick(Callback):
    def invoke(self, mut loop: Loop, x: Int) raises Failure -> Int:
        ...


def tick[F: Tick, //](mut loop: Loop, f: F, x: Int) raises Failure -> Int:
    return f.invoke(loop, x)


def finish[F: Tick, //](mut loop: Loop, var f: F) raises Failure:
    f^.end(loop)
