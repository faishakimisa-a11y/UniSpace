<?php
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/accounts.php';
require_once __DIR__ . '/bookings.php';

$action = $_GET['action'] ?? 'state';
$reading = in_array($action, ['state', 'slots'], true);
if ($reading && $_SERVER['REQUEST_METHOD'] !== 'GET') {
    fail('Use GET to read data.', 405);
}
if (!$reading) {
    checkPost();
}
if ($action === 'logout') {
    changeSession(null);
    respond(['user' => null, 'csrf' => $_SESSION['csrf']]);
}
$userId = $_SESSION['user_id'] ?? null;
if (!$userId && $action === 'state') {
    respond(['user' => null, 'csrf' => $_SESSION['csrf']]);
}
if (!$userId && !in_array($action, ['register', 'login'], true)) {
    fail('Please sign in first.', 401);
}

try {
    $pdo = database();
    switch ($action) {
        case 'state': break;
        case 'register': registerUser($pdo); break;
        case 'login': login($pdo); break;
        case 'profile': editProfile($pdo, $userId); break;
        case 'slots':
            $date = bookingDate($_GET['date'] ?? '');
            respond(['available' => availability($pdo, $date)]);
            break;
        case 'book': reserve($pdo, $userId); break;
        case 'cancel': cancelBooking($pdo, $userId); break;
        case 'favourite': setFavourite($pdo, $userId); break;
        default: fail('Unknown action.', 404);
    }
    respond(dashboard($pdo, $_SESSION['user_id']), $action === 'register' || $action === 'book' ? 201 : 200);
} catch (PDOException $error) {
    if (($error->errorInfo[1] ?? null) === 1062) {
        if ($action === 'book') {
            fail('This time is already booked. Choose another slot.', 409, 'hour');
        }
        fail('That email or student ID is already registered.', 409, 'email');
    }
    error_log('UniSpace database error code ' . $error->getCode());
    fail('Cannot access UniSpace data. Check MySQL and import unispace.sql.', 503);
} catch (Throwable $error) {
    error_log('UniSpace error in ' . basename($error->getFile()) . ' at line ' . $error->getLine());
    fail('The request could not be completed. Check the PHP error log.', 500);
}
