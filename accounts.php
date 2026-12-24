<?php
function checkIdentity(): array
{
    $name = field('name');
    $id = strtoupper(field('id'));
    $email = strtolower(field('email'));
    if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
        fail('Enter a name with 2 to 100 characters.', 422, 'name');
    }
    if (!preg_match('/^[A-Z0-9-]{3,30}$/D', $id)) {
        fail('Use 3 to 30 letters, digits or hyphens.', 422, 'id');
    }
    if (strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail('Enter a valid email address.', 422, 'email');
    }
    return [$name, $id, $email];
}

function newPasswordHash(): string
{
    $password = field('password', false);
    if (mb_strlen($password) < 8 || strlen($password) > 72) {
        fail('Use at least 8 characters and at most 72 bytes.', 422, 'password');
    }
    if ($password !== field('confirm', false)) {
        fail('The passwords do not match.', 422, 'confirm');
    }
    return password_hash($password, PASSWORD_DEFAULT);
}

function registerUser(PDO $pdo): void
{
    [$name, $id, $email] = checkIdentity();
    $hash = newPasswordHash();
    query($pdo, 'INSERT INTO users (full_name, student_id, email, password_hash)
                 VALUES (?, ?, ?, ?)', [$name, $id, $email, $hash]);
    changeSession((int) $pdo->lastInsertId());
}

function login(PDO $pdo): void
{
    $email = strtolower(field('email'));
    $password = field('password', false);
    $user = query($pdo, 'SELECT id, password_hash FROM users WHERE email = ?', [$email])->fetch();
    if (!$user || strlen($password) > 72 || !password_verify($password, $user['password_hash'])) {
        fail('Incorrect email or password.', 401, 'password');
    }
    changeSession((int) $user['id']);
}

function editProfile(PDO $pdo, int $userId): void
{
    [$name, $studentId, $email] = checkIdentity();
    $hash = query($pdo, 'SELECT password_hash FROM users WHERE id = ?', [$userId])->fetchColumn();
    $current = field('current', false);
    if (!$hash || strlen($current) > 72 || !password_verify($current, $hash)) {
        fail('Enter your current password to save these changes.', 422, 'current');
    }
    if (field('password', false) !== '' || field('confirm', false) !== '') {
        $hash = newPasswordHash();
    }
    query($pdo, 'UPDATE users SET full_name = ?, student_id = ?, email = ?, password_hash = ?
                 WHERE id = ?', [$name, $studentId, $email, $hash, $userId]);
    changeSession($userId);
}

function accountDetails(PDO $pdo, int $userId): array
{
    $user = query($pdo, "SELECT full_name AS name, student_id AS id, email,
        DATE_FORMAT(created_at, '%M %Y') AS joined FROM users WHERE id = ?", [$userId])->fetch();
    if (!$user) {
        changeSession(null);
        fail('Please sign in again.', 401);
    }
    return $user;
}
