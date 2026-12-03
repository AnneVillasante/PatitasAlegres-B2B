<?php

namespace App\Config;

use App\Controllers\CitaController;

class Rutas
{
    private array $mapa = [
        'POST /citas/crear' => ['CitaController', 'crear'],
        'POST /citas/consultar' => ['CitaController', 'consultar'],
        'POST /citas/listar' => ['CitaController', 'listarPorPropietario'],
        'POST /citas/cancelar' => ['CitaController', 'cancelar'],
    ];

    public function despachar(): void
    {
        $origenesPermitidos = array_filter(array_map(
            'trim',
            explode(',', ($_ENV['CORS_ALLOWED_ORIGINS'] ?? $_SERVER['CORS_ALLOWED_ORIGINS'] ?? 'http://localhost:5000,http://127.0.0.1:5000,http://localhost:5500,http://127.0.0.1:5500,http://localhost:5173,http://127.0.0.1:5173'))
        ));
        $origen = $_SERVER['HTTP_ORIGIN'] ?? '';

        if ($origen !== '' && in_array($origen, $origenesPermitidos, true)) {
            header("Access-Control-Allow-Origin: {$origen}");
            header("Vary: Origin");
        }
        header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
        header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
            if ($origen !== '' && !in_array($origen, $origenesPermitidos, true)) {
                http_response_code(403);
                exit;
            }
            http_response_code(204);
            exit;
        }

        $metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $clave = "{$metodo} {$uri}";

        if (!isset($this->mapa[$clave])) {
            http_response_code(404);
            header('Content-Type: text/xml; charset=utf-8');
            echo '<?xml version="1.0" encoding="UTF-8"?><error><codigo>404</codigo><mensaje>Ruta no encontrada</mensaje></error>';
            return;
        }

        [$controllerName, $metodoName] = $this->mapa[$clave];
        $controllerClass = "App\\Controllers\\{$controllerName}";
        (new $controllerClass())->$metodoName();
    }
}
