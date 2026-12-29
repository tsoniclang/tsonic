from tsonic_runtime.fault import Failure


trait Tick(Movable):
    def invoke(self) raises Failure:
        ...

    def end(deinit self) raises Failure:
        ...
