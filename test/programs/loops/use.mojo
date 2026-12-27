# Calls the functions of a library from Mojo, on two threads with a loop each.
from tsonic_frames import newloop
from tsonic_program.app.main import sum, wrong
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import finish
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Work


struct Sum(Work):
    comptime Result = Int32
    var count: Int32

    def __init__(out self, count: Int32):
        self.count = count

    def run(deinit self) raises -> Int32:
        var loop = newloop()
        try:
            try:
                return finish(sum(loop, self.count), loop, "use.mojo")
            finally:
                loop^.end()
        except failure:
            raise Error(failure.text)


def both(mut loop: Loop) raises Failure:
    var first = loop.work(Sum(20))
    var second = loop.work(Sum(21))
    var one: Int32
    try:
        one = loop.finish(first^, "use.mojo")
    except failure:
        second^.close(loop)
        raise failure^
    print(one, loop.finish(second^, "use.mojo"))


def main():
    var loop = newloop()
    try:
        both(loop)
        var names: List[String] = ["only one"]
        print(finish(wrong(loop, names), loop, "use.mojo"))
    except failure:
        print(failure.text, "at", failure.place)
    try:
        loop^.end()
    except failure:
        print(failure.text, "at", failure.place)
