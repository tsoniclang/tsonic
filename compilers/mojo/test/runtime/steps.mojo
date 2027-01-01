from tsonic_runtime.block import Releases, addressof, placeat, steplist
from tsonic_runtime.fault import Failure
from tsonic_runtime.place import forget


def visit(mut releases: Releases[Int], executor: Int) raises Failure:
    var value = placeat[Int](releases.at)
    if releases.part == 0:
        releases.again(1)
        if value == 2:
            raise Failure("middle", "visit")
        if value == 1:
            raise Failure("last", "visit")
    else:
        # The test checks that both failing steps resumed in order.
        print(executor + value)


def elements(mut releases: Releases[Int], executor: Int) raises Failure:
    steplist(placeat[List[Int]](releases.at), releases, visit)


def release(var values: List[Int]) raises Failure:
    var releases = Releases[Int](addressof(values), elements)
    try:
        releases.run(10)
    finally:
        forget(values^)


def main() raises:
    try:
        release(List[Int]())
    except failure:
        raise Error(failure.text)
    print("empty")
    try:
        var values: List[Int] = [1, 2, 3]
        release(values^)
    except failure:
        if failure.text != "last":
            raise Error(failure.text)
        print(failure.text)
        return
    raise Error("lost failure")
