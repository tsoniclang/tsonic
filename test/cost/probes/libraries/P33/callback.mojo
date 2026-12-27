from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop


trait Callback(Movable):
    def end(deinit self, mut loop: Loop) raises Failure:
        ...
