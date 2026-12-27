from tsonic_runtime.unknown import Unknown, absentvalue


struct Store(Defaultable, Movable):
    var values: Dict[String, Unknown]

    def __init__(out self):
        self.values = {}


def readUnknown(mut store: Store, key: String) -> Unknown:
    return store.values.get(key, absentvalue())


def writeUnknown(mut store: Store, key: String, value: Unknown):
    store.values[key] = value
