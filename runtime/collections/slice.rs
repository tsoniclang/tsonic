use crate::{Failure, fault, list};

#[inline]
pub fn check(index: u32, count: u32, place: &'static str) -> Result<(), Failure> {
    if index < count { Ok(()) } else { Err(fault::bounds(place)) }
}

#[inline]
pub fn split_check(index: u32, count: u32, place: &'static str) -> Result<(), Failure> {
    if index <= count { Ok(()) } else { Err(fault::bounds(place)) }
}

#[inline]
fn range(start: u32, end: u32, len: usize, place: &'static str) -> Result<std::ops::Range<usize>, Failure> {
    if start > end { return Err(fault::wrongorder(place)); }
    split_check(end, list::count(len), place)?;
    Ok(start as usize..end as usize)
}

#[inline]
pub fn length<T>(items: &[T]) -> u32 { list::count(items.len()) }

/// # Safety
/// The list header must be live and no operation may resize it during the loan.
#[inline]
pub unsafe fn list<T>(items: *const Vec<T>) -> *const [T] {
    let header = unsafe { &*items };
    core::ptr::slice_from_raw_parts(header.as_ptr(), header.len())
}

/// # Safety
/// The header must be writable and the list cannot resize during the loan.
#[inline]
pub unsafe fn list_mut<T>(items: *mut Vec<T>) -> *mut [T] {
    let header = unsafe { &mut *items };
    core::ptr::slice_from_raw_parts_mut(header.as_mut_ptr(), header.len())
}

// Empty<T> has no inline T and can be less aligned than T.
#[inline]
pub fn empty<T>(_: *const crate::Empty<T>) -> *const [T] {
    core::ptr::slice_from_raw_parts(core::ptr::dangling::<T>(), 0)
}

#[inline]
pub fn empty_mut<T>(items: *mut crate::Empty<T>) -> *mut [T] { empty(items).cast_mut() }

#[inline]
pub fn whole<T>(items: *const [T]) -> *const [T] { items }
#[inline]
pub fn whole_mut<T>(items: *mut [T]) -> *mut [T] { items }

#[inline]
fn region<T>(items: *const [T], start: usize, end: usize) -> *const [T] {
    core::ptr::slice_from_raw_parts(items.cast::<T>().wrapping_add(start), end - start)
}

#[inline]
pub fn part<T>(items: *const [T], start: u32, end: u32, place: &'static str) -> Result<*const [T], Failure> {
    let bounds = range(start, end, items.len(), place)?;
    Ok(region(items, bounds.start, bounds.end))
}

#[inline]
pub fn part_mut<T>(items: *mut [T], start: u32, end: u32, place: &'static str) -> Result<*mut [T], Failure> {
    part(items, start, end, place).map(|p| p.cast_mut())
}

#[inline]
pub fn from<T>(items: *const [T], start: u32, place: &'static str) -> Result<*const [T], Failure> {
    split_check(start, list::count(items.len()), place)?;
    Ok(region(items, start as usize, items.len()))
}

#[inline]
pub fn from_mut<T>(items: *mut [T], start: u32, place: &'static str) -> Result<*mut [T], Failure> {
    from(items, start, place).map(|p| p.cast_mut())
}

#[inline]
pub fn split<T>(items: *const [T], at: u32, place: &'static str) -> Result<(*const [T], *const [T]), Failure> {
    split_check(at, list::count(items.len()), place)?;
    Ok(halves(items, at))
}

#[inline]
pub fn split_mut<T>(items: *mut [T], at: u32, place: &'static str) -> Result<(*mut [T], *mut [T]), Failure> {
    split_check(at, list::count(items.len()), place)?;
    Ok(halves_mut(items, at))
}

#[inline]
pub fn halves<T>(items: *const [T], at: u32) -> (*const [T], *const [T]) {
    (region(items, 0, at as usize), region(items, at as usize, items.len()))
}

#[inline]
pub fn halves_mut<T>(items: *mut [T], at: u32) -> (*mut [T], *mut [T]) {
    let (left, right) = halves(items, at);
    (left.cast_mut(), right.cast_mut())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ordering_precedes_bounds() {
        assert_eq!(part(&[1][..], 3, 2, "p").unwrap_err().message().as_str(), "The end is before the start");
        assert!(part(&[1][..], 1, 1, "p").unwrap().is_empty());
        assert!(check(1, 1, "p").is_err());
        assert!(part(&[1][..], 0, 2, "p").is_err());
    }
}

#[cfg(test)]
mod views {
    use super::*;

    #[test]
    fn split_retains_two_disjoint_mutable_regions() {
        let mut source = [1, 2, 3];
        let (a, b) = split_mut(&mut source[..], 1, "p").unwrap();
        // SAFETY: neither region overlaps the other and the array remains in place.
        unsafe {
            (&mut *a)[0] = 4;
            (&mut *b)[1] = 6;
        }
        assert_eq!(source, [4, 2, 6]);
        assert!(split(&source[..], 3, "p").is_ok());
        assert!(split(&source[..], 4, "p").is_err());
    }
}
