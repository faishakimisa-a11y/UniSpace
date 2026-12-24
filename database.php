<?php
// Local XAMPP defaults. Keep private overrides in local.php or environment variables.
function database(): PDO
{
    $config = [
        'host' => getenv('UNISPACE_DB_HOST') ?: '127.0.0.1',
        'port' => getenv('UNISPACE_DB_PORT') ?: '3306',
        'user' => getenv('UNISPACE_DB_USER') ?: 'root',
        'password' => getenv('UNISPACE_DB_PASSWORD') === false ? '' : getenv('UNISPACE_DB_PASSWORD')
    ];
    if (is_file(__DIR__ . '/local.php')) {
        $config = array_replace($config, require __DIR__ . '/local.php');
    }
    $dsn = "mysql:host={$config['host']};port={$config['port']};dbname=unispace;charset=utf8mb4";
    $pdo = new PDO($dsn, $config['user'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
    $pdo->exec("SET time_zone = '+08:00'");
    return $pdo;
}

function query(PDO $pdo, string $sql, array $values = []): PDOStatement
{
    $stmt = $pdo->prepare($sql);
    $stmt->execute($values);
    return $stmt;
}
