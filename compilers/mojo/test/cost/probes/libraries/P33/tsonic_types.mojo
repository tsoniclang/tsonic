from timers import Tick
from tsonic_runtime.fault import Failure


@fieldwise_init
struct Function(Tick, not Deinitable):
    var n: Int

    @no_inline
    def call(self, x: Int) -> Int:
        return (x * 13) ^ self.n

    def invoke(self, x: Int) raises Failure -> Int:
        return self.call(x)

    def end(deinit self) raises Failure:
        print("end", self.n)
