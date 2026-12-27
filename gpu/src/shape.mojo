from max.gpu.host import DeviceContext, Dim
from max.gpu.host.device_attribute import DeviceAttribute


@fieldwise_init
struct Triple(ImplicitlyCopyable, TrivialRegisterPassable):
    var x: UInt32
    var y: UInt32
    var z: UInt32

    def dim(self) -> Dim:
        return Dim(Int(self.x), Int(self.y), Int(self.z))

    def size(self) raises -> UInt32:
        if self.x == 0 or self.y == 0 or self.z == 0:
            return 0
        var xy = UInt64(self.x) * UInt64(self.y)
        if xy > UInt64(UInt32.max) // UInt64(self.z):
            raise Error("GPU index exceeds uint32")
        return UInt32(xy) * self.z


@fieldwise_init
struct Grid(ImplicitlyCopyable, TrivialRegisterPassable):
    var groups: Triple
    var threads: Triple


@fieldwise_init
struct NativeGrid(ImplicitlyCopyable, TrivialRegisterPassable):
    var groups: Triple
    var threads: Triple
    var extent: Triple

    def validate(self, ctx: DeviceContext[]) raises:
        var device = ctx.device()
        if self.groups.size() == 0 or self.threads.size() == 0:
            raise Error("GPU grid dimensions must be positive")
        _ = self.extent.size()
        if (
            Int(self.groups.x) > Int(device.max_grid_dim_x())
            or Int(self.groups.y) > Int(device.max_grid_dim_y())
            or Int(self.groups.z) > Int(device.max_grid_dim_z())
            or Int(self.threads.x) > device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_X)
            or Int(self.threads.y) > device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Y)
            or Int(self.threads.z) > device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Z)
            or Int(self.threads.size()) > Int(device.max_threads_per_block())
        ):
            raise Error("GPU grid exceeds the limits of this device")


def _axis(groups: UInt32, threads: UInt32) raises -> UInt32:
    if groups == 0 or threads == 0 or groups > UInt32.max // threads:
        raise Error("Invalid GPU grid dimension")
    return groups * threads


def explicit(grid: Grid) raises -> NativeGrid:
    var g = grid.groups
    var t = grid.threads
    return NativeGrid(g, t, Triple(_axis(g.x, t.x), _axis(g.y, t.y), _axis(g.z, t.z)))


def _block(length: UInt32, capacity: UInt32) -> UInt32:
    # Every lane enters the kernel, even in the final group.
    var size = min(length, capacity)
    while length % size != 0:
        size -= 1
    return size


def automatic(extent: Triple, ctx: DeviceContext[]) raises -> NativeGrid:
    var device = ctx.device()
    var maximum = UInt32(device.max_threads_per_block())
    var width = UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_X))
    var height = UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Y))
    var depth = UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Z))
    var x = _block(extent.x, min(width, maximum))
    var y = _block(extent.y, min(height, maximum // x))
    var z = _block(extent.z, min(depth, maximum // (x * y)))
    return NativeGrid(
        Triple(extent.x // x, extent.y // y, extent.z // z),
        Triple(x, y, z),
        extent,
    )


def line(groups: UInt32, threads: UInt32) -> Grid:
    return Grid(Triple(groups, 1, 1), Triple(threads, 1, 1))


def plane(groupsX: UInt32, groupsY: UInt32, threadsX: UInt32, threadsY: UInt32) -> Grid:
    return Grid(Triple(groupsX, groupsY, 1), Triple(threadsX, threadsY, 1))


def space(
    groupsX: UInt32, groupsY: UInt32, groupsZ: UInt32,
    threadsX: UInt32, threadsY: UInt32, threadsZ: UInt32
) -> Grid:
    return Grid(Triple(groupsX, groupsY, groupsZ), Triple(threadsX, threadsY, threadsZ))
