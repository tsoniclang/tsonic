from std.ffi import external_call
from std.os import abort
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending


def tick(mut loop: Loop) -> Pending[NoneType]:
    var pending = loop.sleep(0)
    if pending.ready(loop):
        abort("tick must be pending on return")
    external_call["tsonic_pending_turn", NoneType]()
    return pending^
