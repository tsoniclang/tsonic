from std.ffi import external_call
from std.time import perf_counter_ns
from tsonic_runtime.fault import Failure


def delivered():
    external_call["tsonic_pending_turn", NoneType]()


def unknown(count: Int32) -> Int32:
    return Int32(external_call["tsonic_unknown", Int](Int(count)))


struct Sample(Movable):
    var best: UInt
    var start: UInt
    var before: Int
    var turns: Int
    var made: Int
    var answer: Int64

    def __init__(out self):
        self.best = UInt.max
        self.start = 0
        self.before = 0
        self.turns = 0
        self.made = 0
        self.answer = 0

    def begin(mut self):
        self.turns = external_call["tsonic_pending_turns", Int]()
        self.before = external_call["tsonic_blocks_made", Int]()
        self.start = UInt(perf_counter_ns())

    def finish(mut self, result: Int64, expected: Int64, turns: Int32) raises Failure:
        self.best = min(self.best, UInt(perf_counter_ns()) - self.start)
        self.made = external_call["tsonic_blocks_made", Int]() - self.before
        self.answer = result
        if external_call["tsonic_pending_turns", Int]() - self.turns != Int(turns):
            raise Failure("wrong clock turns", "measure")
        if expected >= 0 and result != expected:
            raise Failure("wrong sequence sum", "measure")

    def show(self, name: String):
        print(name, self.best, self.made, self.answer)
