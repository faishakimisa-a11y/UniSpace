<?php
date_default_timezone_set('Asia/Kuala_Lumpur');
ini_set('display_errors', '0');
ini_set('session.use_strict_mode', '1');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
session_name('unispace_session');
session_set_cookie_params([
    'path' => dirname($_SERVER['SCRIPT_NAME']) . '/',
    'httponly' => true, 'samesite' => 'Lax',
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'
]);
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));

function respond(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function fail(string $message, int $status = 422, string $field = ''): void
{
    respond(['error' => $message, 'field' => $field], $status);
}

function field(string $key, bool $trim = true): string
{
    $value = $_POST[$key] ?? '';
    if (!is_string($value) || !preg_match('//u', $value) || str_contains($value, "\0")) {
        fail('Please check your input.', 422, $key);
    }
    return $trim ? trim($value) : $value;
}

function checkPost(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        fail('This action requires POST.', 405);
    }
    if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
        fail('Your session changed. Refresh this page and try again.', 403);
    }
}

function changeSession(?int $userId): void
{
    session_regenerate_id(true);
    $_SESSION = ['csrf' => bin2hex(random_bytes(32))];
    if ($userId !== null) {
        $_SESSION['user_id'] = $userId;
    }
}
