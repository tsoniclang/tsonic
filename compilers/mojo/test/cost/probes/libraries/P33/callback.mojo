from tsonic_runtime.fault import Failure


trait Callback(Movable):
    def end(deinit self) raises Failure:
        ...
