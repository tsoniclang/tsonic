from callback import Callback
from tsonic_runtime.fault import Failure


trait Tick(Callback):
    def invoke(self, x: Int) raises Failure -> Int:
        ...


def tick[F: Tick, //](f: F, x: Int) raises Failure -> Int:
    return f.invoke(x)


def finish[F: Tick, //](var f: F) raises Failure:
    f^.end()
