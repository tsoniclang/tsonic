from std.sys import argv
from steps import Ticket
from tsonic_frames import newloop
from tsonic_runtime.frame import endframe, finish


def main():
    var loop = newloop()
    try:
        try:
            var task = run(loop, make_ticket())
            if argv()[1] == "close":
                print("waiting", loop.waiting)
                endframe(task^.leave(), loop)
                print("closed", loop.waiting)
            else:
                finish(task^, loop, "client")
                print("returned")
        finally:
            loop^.end()
    except error:
        print("failed", error.text)
