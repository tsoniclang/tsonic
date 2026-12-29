// A copied Allocation is an identity only. The library owns both lifetimes.
use std::alloc::{Layout, alloc, dealloc};
use std::io;
use std::mem::MaybeUninit;
use std::ptr::{NonNull, addr_of};

struct Pair<H, T> {
    header: H,
    value: MaybeUninit<T>,
}

pub struct Allocation<H, T>(NonNull<Pair<H, T>>);

impl<H, T> Copy for Allocation<H, T> {}
impl<H, T> Clone for Allocation<H, T> {
    fn clone(&self) -> Self { *self }
}

impl<H, T> PartialEq for Allocation<H, T> {
    fn eq(&self, other: &Self) -> bool { self.ptr_eq(other) }
}

// SAFETY: transfer requires both owners to permit transfer and shared access.
unsafe impl<H: Send + Sync, T: Send + Sync> Send for Allocation<H, T> {}
// SAFETY: all mutation or retirement behind copies requires the raw author's exclusion proof.
unsafe impl<H: Send + Sync, T: Send + Sync> Sync for Allocation<H, T> {}

impl<H, T> Allocation<H, T> {
    fn layout() -> Layout {
        let layout = Layout::new::<Pair<H, T>>();
        // Even a pair of zero-sized values has a distinct live identity.
        if layout.size() == 0 { Layout::from_size_align(1, layout.align()).unwrap() } else { layout }
    }

    pub fn new(header: H, value: T) -> io::Result<Self> {
        // SAFETY: the layout is nonempty and has the alignment of Pair.
        let ptr = NonNull::new(unsafe { alloc(Self::layout()) }.cast::<Pair<H, T>>())
            .ok_or(io::ErrorKind::OutOfMemory)?;
        // SAFETY: exclusive fresh allocation, both fields initialized before exposure.
        unsafe { ptr.write(Pair { header, value: MaybeUninit::new(value) }) };
        Ok(Self(ptr))
    }

    pub fn ptr_eq(&self, other: &Self) -> bool { self.0 == other.0 }

    /// # Safety
    /// Keep the header live and shared for this loan.
    pub unsafe fn header(&self) -> &H {
        // SAFETY: borrow only the live field, including after take.
        unsafe { &(*self.0.as_ptr()).header }
    }

    /// # Safety
    /// The payload remains initialized and shared for this loan.
    pub unsafe fn value(&self) -> &T {
        // SAFETY: the payload cannot be taken during this loan.
        unsafe { (*self.0.as_ptr()).value.assume_init_ref() }
    }

    /// # Safety
    /// Take once after every payload loan and before release.
    pub unsafe fn take(&self) -> T {
        // SAFETY: read only the initialized payload, leaving the header in place.
        unsafe { addr_of!((*self.0.as_ptr()).value).read().assume_init() }
    }

    /// # Safety
    /// Release once after take and after the final access through every copy.
    pub unsafe fn release(&self) -> H {
        // SAFETY: the header remains live and this is the final use of this allocation.
        let header = unsafe { addr_of!((*self.0.as_ptr()).header).read() };
        // SAFETY: same address and layout used by new, with neither field still owned.
        unsafe { dealloc(self.0.as_ptr().cast(), Self::layout()) };
        header
    }

    pub(crate) fn erased(self) -> NonNull<()> { self.0.cast() }
    pub(crate) fn from_slot(ptr: NonNull<()>) -> Self { Self(ptr.cast()) }
}
