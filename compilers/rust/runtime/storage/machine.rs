// Part 26. A hole is a MaybeUninit<T>, never a zeroed T. The caller owns
// the live set, cleanup order and all loans. Releasing the box ends no T.
use std::{alloc::Layout, cell::UnsafeCell, mem::MaybeUninit, ptr};

pub type Block<T> = Box<[MaybeUninit<T>]>;

#[inline]
pub fn allocate<T>(count: u32) -> Block<T> {
    let count = count as usize;
    if Layout::array::<T>(count).is_err() {
        use std::io::Write;
        let _ = writeln!(std::io::stderr(), "Block layout exceeds the addressable allocation size");
        std::process::abort();
    }
    Box::<[T]>::new_uninit_slice(count)
}

#[inline]
pub fn capacity<T>(block: &[MaybeUninit<T>]) -> u32 { crate::list::count(block.len()) }

#[inline]
pub fn put<T>(block: &mut [MaybeUninit<T>], index: u32, value: T) {
    block[index as usize].write(value);
}

/// # Safety
/// The slot stays live and unchanged throughout the loan.
#[inline]
pub unsafe fn read<T>(block: &[MaybeUninit<T>], index: u32) -> &T {
    // SAFETY: the caller lends an initialized, stable slot.
    unsafe { block[index as usize].assume_init_ref() }
}

/// # Safety
/// The caller lends the initialized slot exclusively.
#[inline]
pub unsafe fn edit<T>(block: &mut [MaybeUninit<T>], index: u32) -> &mut T {
    // SAFETY: the checked mutable grant excludes other access.
    unsafe { block[index as usize].assume_init_mut() }
}

/// # Safety
/// The caller owns a live slot and treats it as empty from here on.
#[inline]
pub unsafe fn take<T>(block: &mut [MaybeUninit<T>], index: u32) -> T {
    let slot = std::mem::replace(&mut block[index as usize], MaybeUninit::uninit());
    // SAFETY: the removed slot was initialized and is no longer in the block.
    unsafe { slot.assume_init() }
}

#[inline]
fn range(length: usize, start: u32, count: usize) -> usize {
    let start = start as usize;
    assert!(start <= length && count <= length - start);
    start
}

/// # Safety
/// The source is live, the destination empty, and ownership moves to it.
#[inline]
pub unsafe fn transfer<T>(
    to: &mut [MaybeUninit<T>], j: u32, from: &mut [MaybeUninit<T>], i: u32, count: u32,
) {
    let count = count as usize;
    let i = range(from.len(), i, count);
    let j = range(to.len(), j, count);
    if count == 0 { return; }
    // SAFETY: both ranges fit, and the two mutable grants are disjoint.
    unsafe { ptr::copy_nonoverlapping(from.as_ptr().add(i), to.as_mut_ptr().add(j), count) }
}

/// # Safety
/// The source is live. Only the destination outside it must be empty.
/// The source outside the destination becomes holes.
#[inline]
pub unsafe fn slide<T>(block: &mut [MaybeUninit<T>], j: u32, i: u32, count: u32) {
    let count = count as usize;
    let i = range(block.len(), i, count);
    let j = range(block.len(), j, count);
    if i == j || count == 0 { return; }
    let base = block.as_mut_ptr();
    // SAFETY: one exclusive allocation, both ranges fit and copy permits overlap.
    unsafe { ptr::copy(base.add(i), base.add(j), count) }
}

/// # Safety
/// The raw author excludes any simultaneous access for the whole loan.
#[inline]
pub unsafe fn access<T>(cell: &UnsafeCell<T>) -> &mut T {
    // SAFETY: the raw author provides exclusive access for this loan.
    unsafe { &mut *cell.get() }
}

/// # Safety
/// The raw author excludes writers for the whole loan.
#[inline]
pub unsafe fn inspect<T>(cell: &UnsafeCell<T>) -> &T {
    // SAFETY: the raw author excludes writers for this loan.
    unsafe { &*cell.get() }
}
