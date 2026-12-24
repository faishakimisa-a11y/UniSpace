<?php
function bookingDate($value): string
{
    if (!is_string($value) || !preg_match('/^\d{4}-\d\d-\d\d$/D', $value)
        || !checkdate((int) substr($value, 5, 2), (int) substr($value, 8, 2), (int) substr($value, 0, 4))
        || $value < date('Y-m-d')) {
        fail('Choose a valid date from today onwards.', 422, 'date');
    }
    return $value;
}

function chosenFacility(PDO $pdo): string
{
    $id = field('facility');
    if (!query($pdo, 'SELECT id FROM facilities WHERE id = ?', [$id])->fetchColumn()) {
        fail('Choose a space in the catalogue.', 422, 'facility');
    }
    return $id;
}

// Only send the hours that can be booked. Other students' details stay private.
function availability(PDO $pdo, string $date): array
{
    $start = $date === date('Y-m-d') ? max(9, (int) date('G') + 1) : 9;
    $hours = $start > 16 ? [] : range($start, 16);
    $free = [];
    foreach ($pdo->query('SELECT id FROM facilities')->fetchAll(PDO::FETCH_COLUMN) as $id) {
        $free[$id] = $hours;
    }
    $rows = query($pdo, "SELECT facility_id, slot_hour FROM reservations
                         WHERE booking_date = ? AND status = 'Confirmed'", [$date]);
    foreach ($rows as $row) {
        $id = $row['facility_id'];
        $free[$id] = array_values(array_diff($free[$id], [(int) $row['slot_hour']]));
    }
    return $free;
}

function reserve(PDO $pdo, int $userId): void
{
    $facility = chosenFacility($pdo);
    $date = bookingDate(field('date'));
    $hour = filter_var(field('hour'), FILTER_VALIDATE_INT);
    $note = field('note');
    if ($hour === false || $hour < 9 || $hour > 16 ||
        ($date === date('Y-m-d') && $hour <= (int) date('G'))) {
        fail('Choose a future starting time between 9 am and 4 pm.', 422, 'hour');
    }
    if (mb_strlen($note) > 300) {
        fail('Use a note of 300 characters or fewer.', 422, 'note');
    }
    // A unique key decides which request succeeds if two students click together.
    query($pdo, 'INSERT INTO reservations (user_id, facility_id, booking_date, slot_hour, note)
                 VALUES (?, ?, ?, ?, ?)', [$userId, $facility, $date, $hour, $note]);
}

function cancelBooking(PDO $pdo, int $userId): void
{
    $id = filter_var(field('booking'), FILTER_VALIDATE_INT);
    if (!$id || $id < 1) {
        fail('Select a valid reservation.');
    }
    $query = query($pdo, "UPDATE reservations SET status = 'Cancelled', cancelled_at = NOW()
        WHERE id = ? AND user_id = ? AND status = 'Confirmed'
        AND TIMESTAMP(booking_date, MAKETIME(slot_hour, 0, 0)) > NOW()", [$id, $userId]);
    if ($query->rowCount() !== 1) {
        fail('This reservation is unavailable for cancellation.', 404);
    }
}

function setFavourite(PDO $pdo, int $userId): void
{
    $facility = chosenFacility($pdo);
    $save = field('save');
    if ($save === '1') {
        query($pdo, 'INSERT IGNORE INTO favourites (user_id, facility_id) VALUES (?, ?)', [$userId, $facility]);
    } elseif ($save === '0') {
        query($pdo, 'DELETE FROM favourites WHERE user_id = ? AND facility_id = ?', [$userId, $facility]);
    } else {
        fail('Choose whether to save this space.');
    }
}

function dashboard(PDO $pdo, int $userId): array
{
    $user = accountDetails($pdo, $userId);
    $spaces = $pdo->query('SELECT id, name, category, building, capacity, amenities, photo
                           FROM facilities ORDER BY display_order')->fetchAll();
    $bookings = query($pdo, 'SELECT id, facility_id AS facilityId, booking_date AS date,
        slot_hour AS hour, status, note FROM reservations WHERE user_id = ?
        ORDER BY booking_date, slot_hour, id', [$userId])->fetchAll();
    $favourites = query($pdo, 'SELECT facility_id FROM favourites WHERE user_id = ?',
                        [$userId])->fetchAll(PDO::FETCH_COLUMN);
    return [
        'user' => $user, 'facilities' => $spaces, 'reservations' => $bookings,
        'favourites' => $favourites, 'today' => date('Y-m-d'), 'hour' => (int) date('G'),
        'tomorrow' => date('Y-m-d', strtotime('tomorrow')),
        'available' => availability($pdo, date('Y-m-d')), 'csrf' => $_SESSION['csrf']
    ];
}
