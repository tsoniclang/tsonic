# These operations are supplied by the host that created the opaque identity.
comptime _Identity = Pointer[NoneType, MutUntrackedOrigin]
comptime _Action = def(_Identity) thin -> None


@fieldwise_init
struct Handle(Movable):
    var _id: _Identity
    var _retain: _Action
    var _release: _Action

    def clone(self) -> Self:
        self._retain(self._id)
        return Self(self._id, self._retain, self._release)

    def __deinit__(deinit self):
        self._release(self._id)
