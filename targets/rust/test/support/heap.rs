// Only test clients install this allocator. Its bookkeeping
// performs no allocation and cannot unwind through GlobalAlloc.
use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};

struct Checked;

#[global_allocator]
static ALLOCATOR: Checked = Checked;
static BLOCKS: AtomicUsize = AtomicUsize::new(0);
pub static REQUESTED: AtomicUsize = AtomicUsize::new(0);
pub static ALLOCATIONS: AtomicUsize = AtomicUsize::new(0);
static BYTES: AtomicUsize = AtomicUsize::new(0);

#[cfg(not(miri))]
#[repr(C)]
struct Header {
    size: usize,
    align: usize,
}

#[cfg(not(miri))]
impl Header {
    fn matches(&self, layout: Layout) -> bool {
        self.size == layout.size() && self.align == layout.align()
    }
}

// Layout::extend aligns the payload after at least one Header. The offset
// is a multiple of Header alignment even with extra padding. Store the
// header immediately before the payload and recover the original base
// with the same extended layout when the caller returns that allocation.
#[cfg(not(miri))]
unsafe fn allocate(layout: Layout) -> *mut u8 {
    let Ok((full, offset)) = Layout::new::<Header>().extend(layout) else {
        return std::ptr::null_mut();
    };
    let base = unsafe { System.alloc(full) };
    if base.is_null() {
        return base;
    }
    let value = unsafe { base.add(offset) };
    let header = Header {
        size: layout.size(),
        align: layout.align(),
    };
    unsafe { value.cast::<Header>().sub(1).write(header); }
    value
}

#[cfg(not(miri))]
unsafe fn release(value: *mut u8, layout: Layout) {
    let header = unsafe { value.cast::<Header>().sub(1).read() };
    if !header.matches(layout) {
        std::process::abort();
    }
    let Ok((full, offset)) = Layout::new::<Header>().extend(layout) else {
        std::process::abort();
    };
    unsafe { System.dealloc(value.sub(offset), full); }
}

// SAFETY: System supplies a block aligned for both fields. A successful
// allocate returns the aligned offset, and the GlobalAlloc caller returns
// precisely that allocation and layout once. Each deallocation therefore
// reads its own initialized header and returns the matching base to System.
// No counter operation allocates or unwinds. An invariant failure aborts.
// Miri checks layout and provenance on System itself. A retagged
// deallocation pointer need not have permission to read a prefix.
unsafe impl GlobalAlloc for Checked {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        #[cfg(miri)]
        let value = unsafe { System.alloc(layout) };
        #[cfg(not(miri))]
        let value = unsafe { allocate(layout) };
        if value.is_null() {
            return value;
        }
        // GlobalAlloc's default realloc uses this same path for the new size.
        REQUESTED.fetch_add(layout.size(), Relaxed);
        ALLOCATIONS.fetch_add(1, Relaxed);
        if BLOCKS.fetch_add(1, Relaxed) == usize::MAX
            || BYTES.fetch_add(layout.size(), Relaxed) > usize::MAX - layout.size()
        {
            std::process::abort();
        }
        value
    }

    unsafe fn dealloc(&self, value: *mut u8, layout: Layout) {
        if BLOCKS.fetch_sub(1, Relaxed) == 0
            || BYTES.fetch_sub(layout.size(), Relaxed) < layout.size()
        {
            std::process::abort();
        }
        #[cfg(miri)]
        unsafe { System.dealloc(value, layout); }
        #[cfg(not(miri))]
        unsafe { release(value, layout); }
    }
}

fn live() -> (usize, usize) {
    (BLOCKS.load(Relaxed), BYTES.load(Relaxed))
}

pub fn measure(call: fn()) {
    let before = live();
    call();
    assert_eq!(
        before,
        live(),
        "live blocks and bytes changed after a shared call"
    );
}

#[cfg(all(test, not(miri)))]
mod tests {
    use super::*;

    #[test]
    fn rejects_incorrect_size_and_alignment_without_deallocating() {
        let header = Header { size: 32, align: 8 };
        assert!(header.matches(Layout::from_size_align(32, 8).unwrap()));
        assert!(!header.matches(Layout::from_size_align(31, 8).unwrap()));
        assert!(!header.matches(Layout::from_size_align(32, 16).unwrap()));
    }

    #[test]
    fn system_block_keeps_the_requested_alignment() {
        #[repr(align(256))]
        struct Aligned(u8);
        let object = std::hint::black_box(Box::new(Aligned(37)));
        assert_eq!(object.0, 37);
        assert_eq!(std::ptr::from_ref(&*object).addr() % 256, 0);
    }
}
