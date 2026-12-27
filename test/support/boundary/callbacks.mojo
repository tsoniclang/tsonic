from std.os import abort

trait Transform(Callback):
    def invoke(self, mut loop: Loop, value: String) raises Failure -> String:
        ...


trait Tick(Callback):
    def invoke(self, mut loop: Loop) raises Failure:
        ...


def twice[F: Tick, //](mut loop: Loop, f: F):
    try:
        f.invoke(loop)
        f.invoke(loop)
    except failure:
        abort(failure.text)


def invoke[F: Get, //](mut loop: Loop, var f: F) raises Failure -> Int32:
    try:
        return f.invoke(loop)
    finally:
        f^.end(loop)


def transform[F: Transform, //](mut loop: Loop, values: Span[String, _], var f: F) raises Failure -> List[String]:
    var output = List[String]()
    try:
        for value in values:
            output.append(f.invoke(loop, value))
    finally:
        f^.end(loop)
    return output^
