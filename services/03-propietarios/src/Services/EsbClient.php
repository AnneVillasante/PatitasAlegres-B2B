<?php

namespace App\Services;

use InvalidArgumentException;
use RuntimeException;
use SimpleXMLElement;

class EsbClient
{
    private string $baseUrl;

    public function __construct()
    {
        $this->baseUrl = rtrim($_ENV['ESB_URL'] ?? 'http://localhost:8290/services', '/');
    }

    public function enviar(string $proxyName, string $xmlPayload, string $soapAction = '', bool $aceptarErrorHttp = false): string
    {
        $url = "{$this->baseUrl}/{$proxyName}";
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $xmlPayload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: text/xml; charset=utf-8',
                "SOAPAction: {$soapAction}",
            ],
            CURLOPT_TIMEOUT => 30,
        ]);

        $respuesta = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($respuesta === false) {
            throw new RuntimeException("Error de conexión al ESB: {$error}");
        }
        if ($httpCode >= 400 && !$aceptarErrorHttp) {
            throw new RuntimeException("ESB respondió con HTTP {$httpCode}");
        }

        return $respuesta;
    }

    public function consultarDni(string $dni): array
    {
        if (!preg_match('/^\d{8}$/', $dni)) {
            throw new InvalidArgumentException('El DNI debe contener exactamente 8 dígitos');
        }

        $dniXml = htmlspecialchars($dni, ENT_XML1, 'UTF-8');
        $soap = <<<XML
            <?xml version="1.0" encoding="UTF-8"?>
            <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ren="http://clinica.com/reniec">
                <soapenv:Header/>
                <soapenv:Body><ren:consultarDniRequest><ren:dni>{$dniXml}</ren:dni></ren:consultarDniRequest></soapenv:Body>
            </soapenv:Envelope>
            XML;

        try {
            $respuesta = $this->enviar('ReniecProxy', $soap, 'urn:consultarDni', true);
        } catch (RuntimeException $exception) {
            throw new ReniecServiceException('No se pudo consultar ReniecProxy', 0, $exception);
        }

        libxml_use_internal_errors(true);
        $xml = simplexml_load_string($respuesta);
        if (!$xml instanceof SimpleXMLElement) {
            libxml_clear_errors();
            throw new ReniecServiceException('ReniecProxy devolvió una respuesta XML inválida');
        }
        libxml_clear_errors();

        $errorServicio = $this->valorXml($xml, 'faultstring');
        if ($errorServicio !== '') {
            throw new ReniecServiceException($errorServicio);
        }
        if ($this->valorXml($xml, 'consultarDniResponse') === '') {
            throw new ReniecServiceException('ReniecProxy no devolvió una respuesta de consulta de DNI');
        }
        if (strtolower($this->valorXml($xml, 'encontrado')) !== 'true') {
            throw new InvalidArgumentException(
                $this->valorXml($xml, 'mensaje') ?: 'DNI no encontrado en el padrón RENIEC'
            );
        }

        $identidad = [
            'dni' => $this->valorXml($xml, 'dni'),
            'nombres' => $this->valorXml($xml, 'nombres'),
            'apellidoPaterno' => $this->valorXml($xml, 'apellidoPaterno'),
            'apellidoMaterno' => $this->valorXml($xml, 'apellidoMaterno'),
            'apellidos' => $this->valorXml($xml, 'apellidos'),
            'direccion' => $this->valorXml($xml, 'direccion'),
            'estado' => $this->valorXml($xml, 'estado'),
        ];
        if (strtoupper($identidad['estado']) !== 'ACTIVO') {
            throw new InvalidArgumentException('El DNI no tiene estado ACTIVO en RENIEC');
        }

        return $identidad;
    }

    private function valorXml(SimpleXMLElement $xml, string $nombre): string
    {
        $resultado = $xml->xpath('//*[local-name()="' . $nombre . '"]');
        return $resultado ? trim((string) $resultado[0]) : '';
    }
}
