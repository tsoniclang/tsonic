// Storage exhaustion is terminal. Check even zero-sized elements and native lists.
pub fn count(length: usize) -> u32 {
    u32::try_from(length).unwrap_or_else(|_| std::process::abort())
}

pub fn reserve<T>(items: &mut Vec<T>, total: u32) {
    if items.capacity() < total as usize {
        items.try_reserve(total as usize - items.len()).unwrap_or_else(|_| std::process::abort());
    }
}

fn grow<T>(items: &mut Vec<T>, extra: usize) {
    let needed = items.len().checked_add(extra).unwrap_or_else(|| std::process::abort());
    reserve(items, count(needed));
}

pub fn add<T>(items: &mut Vec<T>, item: T) {
    grow(items, 1);
    items.push(item);
}

// Core checks the insertion point before the value is consumed.
pub fn insert<T>(items: &mut Vec<T>, index: u32, item: T) {
    grow(items, 1);
    items.insert(index as usize, item);
}

pub fn resize<T: Clone>(items: &mut Vec<T>, length: u32, value: &T) {
    reserve(items, length);
    items.resize_with(length as usize, || value.clone());
}

#[cfg(test)]
mod tests {
    use super::*;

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
pub fn length<T>(items: &Vec<T>) -> u32 { count(items.len()) }

pub fn pop<T>(items: &mut Vec<T>) -> Option<T> { items.pop() }

pub fn pop_optional<T>(items: &mut Vec<Option<T>>) -> Option<T> { items.pop().flatten() }

pub fn remove<T>(items: &mut Vec<T>, index: u32, place: &'static str) -> Result<T, crate::Failure> {
    crate::slice::check(index, length(items), place)?;
    Ok(items.remove(index as usize))
}

pub fn exchange<T>(items: &mut [T], first: u32, second: u32, place: &'static str) -> Result<(), crate::Failure> {
    let size = count(items.len());
    crate::slice::check(first, size, place)?;
    crate::slice::check(second, size, place)?;
    items.swap(first as usize, second as usize);
    Ok(())
}

pub fn clear<T>(items: &mut Vec<T>) {
    while items.pop().is_some() {}
}

pub fn resize_value<T: Clone>(items: &mut Vec<T>, length: u32, value: T) {
    resize(items, length, &value);
}

fn spread<T>(items: &mut Vec<T>, now: usize, later: u32) {
    grow(items, now.checked_add(later as usize).unwrap_or_else(|| std::process::abort()));
}

pub fn spread_list<T>(items: &mut Vec<T>, later: u32, mut values: Vec<T>) {
    if items.is_empty() && items.capacity() == 0 {
        grow(&mut values, later as usize);
        *items = values;
        return;
    }
    spread(items, values.len(), later);
    items.append(&mut values);
}

pub fn spread_array<T, const N: usize>(items: &mut Vec<T>, later: u32, values: [T; N]) {
    spread(items, N, later);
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
    fn null_element_and_empty_list_both_give_absence() {
        let mut v = vec![Some(12), None];
        assert_eq!(pop_optional(&mut v), None);
        assert_eq!(pop_optional(&mut v), Some(12));
        assert_eq!(pop_optional(&mut v), None);
    }
}

pub fn clear_releasing<T: crate::Release>(items: &mut Vec<T>) {
    while let Some(item) = items.pop() { item.release(); }
}

pub fn resize_releasing<T: crate::Release + Clone>(items: &mut Vec<T>, length: u32, value: &T) {
    while items.len() > length as usize { items.pop().unwrap().release(); }
    resize(items, length, value);
}

#[test]
fn transferred_list_keeps_its_allocation() {
    let source = vec![1u8, 2, 3];
    let address = source.as_ptr();
    let mut target = Vec::new();
    spread_list(&mut target, 0, source);
    assert_eq!(target.as_ptr(), address);
    assert_eq!(target, [1, 2, 3]);
}

pub fn clear_try<T: crate::TryRelease>(items: &mut Vec<T>) -> Result<(), crate::Failure> {
    crate::releases::finish(items.drain(..).rev())
}

pub fn resize_try<T: crate::TryRelease + Clone>(
    items: &mut Vec<T>, length: u32, value: &T,
) -> Result<(), crate::Failure> {
    if (length as usize) < items.len() {
        crate::releases::finish(items.drain(length as usize..).rev())
    } else {
        resize(items, length, value);
        Ok(())
    }
}

// Evaluate the entire suffix before borrowing the destination for a push.
pub fn extend_one<T>(value: T, items: &mut Vec<T>) { add(items, value); }
