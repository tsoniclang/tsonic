from tsonic_runtime.events import Uncaught, onuncaught, unhandled
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop


@fieldwise_init
struct Opaque(Movable):
    pass


def opaque() raises Opaque:
    raise Opaque()


@fieldwise_init
struct Listener(Uncaught, not Deinitable):
    def call(self, mut loop: Loop, failure: Failure, task: Bool) raises Failure -> Bool:
        print("offered", failure.text)
        raise Failure("hook", "library.ts:4:9")

    def end(deinit self, mut loop: Loop) raises Failure:
        pass


def signal(mut loop: Loop) raises Failure:
    onuncaught(loop, Listener())
    unhandled(loop, Failure("listener", "library.ts:1:3"), False)


def inspect(failure: Failure):
    print(failure.text, failure.place, failure.offered())


def forward(var failure: Failure) -> Failure:
    return failure^


def inspectMaybe(failure: Optional[Pointer[Failure, ImmUnsafeAnyOrigin]]):
    if failure is None:
        print("none")
    else:
        inspect(failure.unsafe_value()[])


def forwardMaybe(var failure: Optional[Failure]) -> Optional[Failure]:
    return failure^
