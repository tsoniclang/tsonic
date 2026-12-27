from tsonic_runtime.block import Address
from tsonic_runtime.callback import Called
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop
from .ticks import Tick


def notify[F: Tick](at: Address, mut loop: Loop) raises Failure:
    at.unsafe_bitcast[F]()[].invoke(loop)


def listen[F: Tick, //](mut loop: Loop, var f: F) raises Failure:
    var listener = Called[def(Address, mut Loop) raises Failure thin -> None](f^, notify[F])
    try:
        listener.call(listener.at, loop)
    finally:
        listener.finish(listener.at, loop)
