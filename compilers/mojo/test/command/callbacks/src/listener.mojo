from tsonic_runtime.fault import Failure
from .ticks import Tick


def listen[F: Tick, //](var f: F) raises Failure:
    try:
        f.invoke()
    finally:
        f^.end()
