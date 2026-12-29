from tsonic_runtime.fault import Failure


@fieldwise_init
struct Opaque(Movable):
    pass


def opaque() raises Opaque:
    raise Opaque()


def signal() raises Failure:
    raise Failure("hook", "library.ts:4:9")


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
