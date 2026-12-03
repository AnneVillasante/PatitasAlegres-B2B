<?php
require __DIR__ . '/vendor/autoload.php';

$dotenv = Dotenv\Dotenv::createImmutable(__DIR__);
$dotenv->safeLoad();

try {
    $pdo = App\Config\Database::conectar();
    echo "CONEXION MYSQL: CORRECTA\n";
    echo "BASE DE DATOS: " . $pdo->query("SELECT DATABASE()")->fetchColumn() . "\n";
    echo "VERSION MYSQL: " . $pdo->query("SELECT VERSION()")->fetchColumn() . "\n";
} catch (Throwable $e) {
    echo "ERROR DE CONEXION: " . $e->getMessage() . "\n";
    exit(1);
}
