<?php
require __DIR__ . '/vendor/autoload.php';

Dotenv\Dotenv::createImmutable(__DIR__)->safeLoad();

$pdo = App\Config\Database::conectar();

echo "===== TABLAS EXISTENTES =====\n";

$tablas = $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);

foreach ($tablas as $tabla) {
    echo "\nTABLA: $tabla\n";

    $columnas = $pdo->query("DESCRIBE `$tabla`")->fetchAll(PDO::FETCH_ASSOC);

    foreach ($columnas as $columna) {
        echo $columna['Field'] . " | " .
             $columna['Type'] . " | " .
             $columna['Null'] . " | " .
             $columna['Key'] . "\n";
    }
}
