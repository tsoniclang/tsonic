from std.os import abort
from tsonic_runtime.fault import Failure


@fieldwise_init
struct HostFailure[K: Copyable, C: Copyable](Copyable, Movable):
    var kind: Self.K
    var nativeCode: Self.C


def message(error: Failure) -> String:
    return error.text.copy()


def host_failure(error: Failure) -> type_of(error.detail):
    return error.detail.copy()


def damaged(message: String) -> Never:
    abort(message)


def stack() -> String:
    return Error("").get_stack_trace().or_else(String())
