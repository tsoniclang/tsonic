from std.ffi import ErrNo
from std.os import abort
from tsonic_runtime.fault import Failure


# common/LLD-text-and-graphs. Mojo reports POSIX numbers. EWOULDBLOCK
# is the same ErrNo as EAGAIN on both supported platforms.
def _kind(code: ErrNo) -> UInt32:
    if code == ErrNo.ENOENT:
        return 1
    if code == ErrNo.ENOTDIR:
        return 2
    if code == ErrNo.EACCES or code == ErrNo.EPERM:
        return 3
    if code == ErrNo.EEXIST:
        return 4
    if code == ErrNo.EISDIR:
        return 5
    if code == ErrNo.ENOTEMPTY:
        return 6
    if code == ErrNo.EINVAL:
        return 7
    if code == ErrNo.EROFS:
        return 8
    if code == ErrNo.EXDEV:
        return 9
    if code == ErrNo.EMLINK:
        return 10
    if code == ErrNo.EBUSY or code == ErrNo.ETXTBSY:
        return 11
    if code == ErrNo.ENAMETOOLONG:
        return 12
    if code == ErrNo.ENOSPC:
        return 13
    if code == ErrNo.EMFILE:
        return 14
    if code == ErrNo.ENFILE:
        return 15
    if code == ErrNo.ENOBUFS:
        return 16
    if code == ErrNo.ENOMEM:
        return 17
    if code == ErrNo.EAFNOSUPPORT:
        return 18
    if code == ErrNo.EADDRNOTAVAIL:
        return 19
    if code == ErrNo.ECONNREFUSED:
        return 20
    if code == ErrNo.EAGAIN:
        return 21
    if code == ErrNo.EPIPE:
        return 22
    return 0


@fieldwise_init
struct Fault(Movable):
    var _kind_number: UInt32
    var _code: Optional[Int32]
    var _name: Optional[String]

    def kind(self) -> UInt32:
        return self._kind_number

    def code(self) -> Optional[Int32]:
        return self._code

    def name(self) -> Optional[String]:
        return self._name.copy()


def claim(mut error: Failure) -> Bool:
    return error.claim()


def fault(error: Failure) -> Optional[Fault]:
    if error.kind:
        return Fault(error.kind.value(), error.code, error.name.copy())
    if error.number:
        var number = error.number.value()
        return Fault(_kind(number), Int32(number.value), None)
    if error.cause:
        return Fault(0, None, None)
    return None


def damaged(message: String) -> Never:
    abort(message)


def stack() -> String:
    return Error("").get_stack_trace().or_else(String())
