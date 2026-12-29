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
    var _code: Optional[ErrNo]

    def kind(self) -> UInt32:
        return _kind(self._code.value()) if self._code else 0

    def code(self) -> Optional[Int32]:
        if self._code:
            return Int32(self._code.value().value)
        return None

    def name(self) -> Optional[String]:
        return None


def claim(mut error: Failure) -> Bool:
    if error.offered:
        return False
    error.offered = True
    return True


def fault(error: Failure) -> Optional[Fault]:
    if error.number or error.cause:
        return Fault(error.number.copy())
    return None


def damaged(message: String) -> Never:
    abort(message)


def stack() -> String:
    return Error("").get_stack_trace().or_else(String())
