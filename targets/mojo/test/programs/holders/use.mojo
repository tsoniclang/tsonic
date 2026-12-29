from std.ffi import external_call
from tsonic_frames import newloop
from tsonic_program.app.main import run as exercise
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import finish
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Work


@fieldwise_init
struct Check(Work):
    comptime Result = Int32
    var caller: UInt64
    var which: Int32

    def run(deinit self) raises -> Int32:
        if self.caller == external_call["pthread_self", UInt64]():
            raise Error("holder stayed on caller")
        var loop = newloop()
        try:
            try:
                return finish(exercise(loop, self.which), loop, "holder")
            finally:
                loop^.end()
        except failure:
            raise Error(failure.text)


def main():
    var loop = Loop()
    try:
        var caller = external_call["pthread_self", UInt64]()
        try:
            for i in range(6):
                var next = loop.work(Check(caller, Int32(i)))
                print(loop.finish(next^, "holder"))
        finally:
            loop^.end()
    except failure:
        print(failure.text)
