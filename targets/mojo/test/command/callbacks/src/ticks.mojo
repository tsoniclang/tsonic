from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop


trait Tick(Callback):
    def invoke(self, mut loop: Loop) raises Failure:
        ...
