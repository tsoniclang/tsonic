from std.ffi import external_call
from std.time import perf_counter_ns


def copied(address: Int) raises -> String:
    if not address:
        raise Error("json-c text")
    var data = Pointer[UInt8, ImmUnsafeAnyOrigin](unsafe_from_address=address)
    var size = external_call["strlen", Int](data)
    return String(from_utf8=Span[UInt8, ImmUnsafeAnyOrigin](unsafe_ptr=data, length=size))


@fieldwise_init
struct Item(Copyable, Movable):
    var number: UInt32
    var name: String

    def check(self) raises -> Int:
        if self.number != 1234 or self.name != "sapphires":
            raise Error("item")
        return Int(self.number)

    def object(self) raises -> Int:
        var obj = external_call["json_object_new_object", Int]()
        var number = external_call["json_object_new_int64", Int](Int64(self.number))
        var name = external_call["json_object_new_string_len", Int](
            self.name.as_bytes().unsafe_ptr(), Int32(len(self.name.as_bytes()))
        )
        if obj == 0 or number == 0 or name == 0:
            raise Error("json-c allocation")
        if external_call["json_object_object_add", Int32](obj, "id\0".as_bytes().unsafe_ptr(), number):
            raise Error("id")
        if external_call["json_object_object_add", Int32](obj, "name\0".as_bytes().unsafe_ptr(), name):
            raise Error("name")
        return obj


def parse_item(obj: Int) raises -> Item:
    var number = external_call["json_object_object_get", Int](obj, "id\0".as_bytes().unsafe_ptr())
    var name = external_call["json_object_object_get", Int](obj, "name\0".as_bytes().unsafe_ptr())
    if external_call["json_object_get_type", Int32](number) != 3:
        raise Error("number type")
    if external_call["json_object_get_type", Int32](name) != 6:
        raise Error("name type")
    var value = external_call["json_object_get_int64", Int64](number)
    if value < 0 or value > 4294967295:
        raise Error("number range")
    return Item(UInt32(value), copied(external_call["json_object_get_string", Int](name)))


def document(source: String) raises -> Int:
    var obj = external_call["json_tokener_parse", Int](source.as_bytes().unsafe_ptr())
    if not obj:
        raise Error("invalid JSON")
    return obj


def parse_one(source: String) raises -> Item:
    var obj = document(source)
    var item = parse_item(obj)
    _ = external_call["json_object_put", Int32](obj)
    return item^


def parse_list(source: String) raises -> List[Item]:
    var obj = document(source)
    if external_call["json_object_get_type", Int32](obj) != 5:
        raise Error("list type")
    var count = external_call["json_object_array_length", Int](obj)
    var result = List[Item](capacity=count)
    for i in range(count):
        result.append(parse_item(external_call["json_object_array_get_idx", Int](obj, i)))
    _ = external_call["json_object_put", Int32](obj)
    return result^


def write(obj: Int) raises -> String:
    var data = copied(external_call["json_object_to_json_string_ext", Int](obj, Int32(0)))
    _ = external_call["json_object_put", Int32](obj)
    return data^


def write_list(items: List[Item]) raises -> String:
    var obj = external_call["json_object_new_array_ext", Int](Int32(len(items)))
    if not obj:
        raise Error("list")
    for item in items:
        if external_call["json_object_array_add", Int32](obj, item.object()):
            raise Error("append")
    return write(obj)


def bench(name: String) raises -> Tuple[Int, Int]:
    var source = open("list.json", "r").read()
    var text = String('{"id":1234,"name":"sapphires"}')
    var one = text + "\0"
    var many = source + "\0"
    var item = parse_one(one)
    var items = parse_list(many)
    var total = 0
    var start = perf_counter_ns()
    if name == "parseClass":
        for _ in range(20000):
            total += parse_one(one).check()
    elif name == "writeClass":
        for _ in range(20000):
            var value = write(item.object())
            if value != text:
                raise Error("item text")
            total += len(value.as_bytes())
    elif name == "parseList":
        for _ in range(256):
            var batch = parse_list(many)
            if len(batch) != 128:
                raise Error("list count")
            for entry in batch:
                total += entry.check()
    elif name == "writeList":
        for _ in range(256):
            var value = write_list(items)
            if value != source:
                raise Error("list text")
            total += len(value.as_bytes())
    else:
        raise Error("unknown JSON case")
    return (Int(perf_counter_ns() - start), total)
