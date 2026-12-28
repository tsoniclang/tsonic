#![forbid(unsafe_code)]

// Storage exhaustion is terminal. Check even zero-sized elements and native lists.
#[inline]
pub fn count(length: usize) -> u32 {
    u32::try_from(length).unwrap_or_else(|_| std::process::abort())
}

#[inline]
pub fn reserve<T>(items: &mut Vec<T>, total: u32) {
    if items.capacity() < total as usize {
        items.try_reserve(total as usize - items.len()).unwrap_or_else(|_| std::process::abort());
    }
}

#[inline]
fn grow<T>(items: &mut Vec<T>, extra: usize) {
    let needed = items.len().checked_add(extra).unwrap_or_else(|| std::process::abort());
    reserve(items, count(needed));
}

#[inline]
pub fn add<T>(items: &mut Vec<T>, item: T) {
    grow(items, 1);
    items.push(item);
}

// Core checks the insertion point before the value is consumed.
#[inline]
pub fn insert<T>(items: &mut Vec<T>, index: u32, item: T) {
    grow(items, 1);
    items.insert(index as usize, item);
}

pub fn resize<T: Clone>(items: &mut Vec<T>, length: u32, value: impl std::borrow::Borrow<T>) {
    reserve(items, length);
    items.resize_with(length as usize, || value.borrow().clone());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fresh_spread_requests_only_the_final_size() {
        for kind in 0..3 {
            let mut values = Vec::new();
            match kind {
                0 => spread_slice(&mut values, 1, &[1u8, 2]),
                1 => spread_array(&mut values, 1, [1u8, 2]),
                _ => spread_list(&mut values, 3, Vec::<u8>::new()),
            }
            assert_eq!(values.capacity(), 3);
            let allocation = values.as_ptr();
            while values.len() < 3 { let n = values.len() as u8; add(&mut values, n + 1); }
            assert_eq!(values.as_ptr(), allocation);
            assert_eq!(values, [1, 2, 3]);
        }
    }

    #[test]
    fn total_reserve_and_moves() {
        let mut v = vec![1, 2];
        reserve(&mut v, 8);
        let address = v.as_ptr();
        spread_array(&mut v, 0, [3, 4]);
        spread_list(&mut v, 0, vec![5]);
        spread_slice(&mut v, 0, &[6, 7]);
        add(&mut v, 8);
        assert_eq!(v.as_ptr(), address);
        assert_eq!(v, [1, 2, 3, 4, 5, 6, 7, 8]);
    }
}

// A loan of the vector header does not borrow the range of live elements.
#[allow(clippy::ptr_arg)]
#[inline]
pub fn length<T>(items: &Vec<T>) -> u32 { count(items.len()) }

#[inline]
pub fn pop<T>(items: &mut Vec<T>) -> Option<T> { items.pop() }

#[inline]
pub fn remove<T>(items: &mut Vec<T>, index: u32, place: &'static str) -> Result<T, crate::Failure> {
    crate::slice::check(index, length(items), place)?;
    Ok(items.remove(index as usize))
}

#[inline]
pub fn exchange<T>(items: &mut [T], first: u32, second: u32, place: &'static str) -> Result<(), crate::Failure> {
    let size = count(items.len());
    crate::slice::check(first, size, place)?;
    crate::slice::check(second, size, place)?;
    items.swap(first as usize, second as usize);
    Ok(())
}

#[inline]
pub fn clear<T>(items: &mut Vec<T>) {
    items.drain(..).rev().for_each(drop);
}

#[inline]
fn spread<T>(items: &mut Vec<T>, now: usize, later: u32) {
    let extra = now.checked_add(later as usize).unwrap_or_else(|| std::process::abort());
    if items.capacity() == 0 {
        count(extra);
        items.try_reserve_exact(extra).unwrap_or_else(|_| std::process::abort());
    } else {
        grow(items, extra);
    }
}

pub fn spread_list<T>(items: &mut Vec<T>, later: u32, mut values: Vec<T>) {
    if items.is_empty() && items.capacity() == 0 {
        spread(&mut values, 0, later);
        *items = values;
        return;
    }
    spread(items, values.len(), later);
    items.append(&mut values);
}

// Both [T; N] and Empty<T> move elements and report the exact length.
pub fn spread_array<T, A>(items: &mut Vec<T>, later: u32, values: A)
where
    A: IntoIterator<Item = T>,
    A::IntoIter: ExactSizeIterator,
{
    let values = values.into_iter();
    spread(items, values.len(), later);
    items.extend(values);
}

pub fn spread_slice<T: Clone>(items: &mut Vec<T>, later: u32, values: &[T]) {
    spread(items, values.len(), later);
    items.extend_from_slice(values);
}

#[cfg(test)]
mod changes {
    use super::*;

    #[test]
    fn spread_reserves_following_items_and_preserves_order() {
        let mut v = vec![1];
        spread_array(&mut v, 4, [2, 3]);
        assert!(v.capacity() >= 7);
        let address = v.as_ptr();
        spread_list(&mut v, 2, vec![4, 5]);
        spread_slice(&mut v, 0, &[6, 7]);
        assert_eq!(address, v.as_ptr());
        assert!(exchange(&mut v, 1, 7, "p").is_err());
        assert!(remove(&mut v, 7, "p").is_err());
        exchange(&mut v, 1, 6, "p").unwrap();
        assert_eq!(remove(&mut v, 1, "p").unwrap(), 7);
        assert_eq!(pop(&mut v), Some(2));
        assert_eq!(v, [1, 3, 4, 5, 6]);
        clear(&mut v);
        assert_eq!(pop(&mut v), None);
    }

    #[test]
    fn empty_spread_keeps_the_prefix_and_reserves_the_suffix() {
        let mut values = vec![String::from("before")];
        spread_array(&mut values, 2, crate::Empty::new());
        assert!(values.capacity() >= 3);
        let previous = values.as_ptr();
        spread_array(&mut values, 0, [String::from("one"), String::from("two")]);
        assert_eq!(previous, values.as_ptr());
        assert_eq!(values, ["before", "one", "two"]);
    }

    #[test]
    fn null_element_and_empty_list_both_give_absence() {
        let mut v = vec![Some(12), None];
        assert_eq!(pop(&mut v).flatten(), None);
        assert_eq!(pop(&mut v).flatten(), Some(12));
        assert_eq!(pop(&mut v).flatten(), None);
    }
}

pub fn clear_releasing<T: crate::Release>(items: &mut Vec<T>) {
    items.drain(..).rev().for_each(T::release);
}

pub fn resize_releasing<T: crate::Release + Clone>(items: &mut Vec<T>, length: u32, value: impl std::borrow::Borrow<T>) {
    if (length as usize) < items.len() {
        items.drain(length as usize..).rev().for_each(T::release);
    } else {
        resize(items, length, value);
    }
}

#[test]
fn transferred_list_keeps_its_allocation() {
    let mut source = Vec::with_capacity(17);
    source.extend([1u8, 2, 3]);
    let address = source.as_ptr();
    let mut target = Vec::new();
    spread_list(&mut target, 0, source);
    assert_eq!(target.as_ptr(), address);
    assert_eq!(target.capacity(), 17);
    assert_eq!(target, [1, 2, 3]);
}

pub fn clear_try<T: crate::TryRelease>(items: &mut Vec<T>) -> Result<(), crate::Failure> {
    crate::releases::finish(items.drain(..).rev())
}

pub fn resize_try<T: crate::TryRelease + Clone>(
    items: &mut Vec<T>, length: u32, value: impl std::borrow::Borrow<T>,
) -> Result<(), crate::Failure> {
    if (length as usize) < items.len() {
        crate::releases::finish(items.drain(length as usize..).rev())
    } else {
        resize(items, length, value);
        Ok(())
    }
}

// Evaluate the entire suffix before borrowing the destination for a push.
#[inline]
pub fn extend_one<T>(value: T, items: &mut Vec<T>) { add(items, value); }
