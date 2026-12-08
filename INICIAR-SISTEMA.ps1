$ErrorActionPreference = "Continue"

$root = $PSScriptRoot
$jdk = "C:\Program Files\Eclipse Adoptium\jdk-25.0.5.10002-hotspot"

$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;$env:Path"

function PortOpen([int]$port) {
    return [bool](Test-NetConnection 127.0.0.1 -Port $port -InformationLevel Quiet -WarningAction SilentlyContinue)
}

function Start-One($name, $folder, $port, $command) {
    if (PortOpen $port) {
        Write-Host "$name : puerto $port ya activo. Se omite." -ForegroundColor Yellow
        return
    }

    $path = Join-Path $root $folder

    if (-not (Test-Path $path)) {
        Write-Host "$name : carpeta no encontrada. Se omite." -ForegroundColor Red
        return
    }

    $line = "Set-Location '$path'; `$env:JAVA_HOME='$jdk'; `$env:Path='$jdk\bin;' + `$env:Path; $command"
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($line))

    Start-Process powershell.exe -ArgumentList @(
        '-NoExit',
        '-ExecutionPolicy', 'Bypass',
        '-EncodedCommand', $encoded
    ) -WindowStyle Normal | Out-Null

    Write-Host "$name : proceso lanzado en puerto $port." -ForegroundColor Green
}

Write-Host "`n========== PATITAS ALEGRES ==========" -ForegroundColor Cyan
Write-Host "Preparando infraestructura y microservicios..." -ForegroundColor White

# Docker: no reinicia ni elimina contenedores existentes.
$containers = @(docker ps --format '{{.Names}}' 2>$null)

foreach ($container in @("clinica-mysql", "clinica-activemq", "clinica-adminer")) {
    if ($container -notin $containers) {
        Write-Host "Iniciando infraestructura Docker y Adminer..." -ForegroundColor Yellow
        Push-Location $root
        docker compose up -d mysql activemq adminer
        Pop-Location
        break
    }
}

# Python
Start-One "02-Auth" "services\02-auth" 5000 'if (Test-Path .\.venv\Scripts\python.exe) { .\.venv\Scripts\python.exe app.py } else { py app.py }'
Start-One "05-Personal" "services\05-personal" 8005 'if (Test-Path .\.venv\Scripts\python.exe) { .\.venv\Scripts\python.exe app.py } else { py app.py }'
Start-One "11-SOAP Adapter" "services\11-soap-adapter" 8099 'py app.py'

# PHP
Start-One "03-Propietarios" "services\03-propietarios" 8003 'php -S 127.0.0.1:8003 -t public'
Start-One "07-Citas" "services\07-citas" 8007 'php -S 127.0.0.1:8007 -t public'
Start-One "10-Notificaciones" "services\10-notificaciones" 8010 'php -S 127.0.0.1:8010 -t public public/index.php'

# Listener STOMP
$listener = Get-CimInstance Win32_Process -Filter "Name = 'php.exe'" |
    Where-Object { $_.CommandLine -like '*listener.php*' }

if (-not $listener) {
    $listenerPath = Join-Path $root "services\10-notificaciones"
    if (Test-Path "$listenerPath\bin\listener.php") {
        $line = "Set-Location '$listenerPath'; php bin/listener.php"
        $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($line))
        Start-Process powershell.exe -ArgumentList @(
            '-NoExit', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded
        ) -WindowStyle Normal | Out-Null
        Write-Host "Listener STOMP lanzado." -ForegroundColor Green
    }
} else {
    Write-Host "Listener STOMP ya activo." -ForegroundColor Yellow
}

# Node
Start-One "06-Venta" "services\06-venta-node" 3000 'npm start'

# Java 25
Start-One "01-Registro" "services\01-registro" 8080 '.\mvnw.cmd spring-boot:run'
Start-One "04-Mascotas" "services\04-mascotas" 8004 '.\mvnw.cmd spring-boot:run -Dspring-boot.run.arguments=--server.port=8004'
Start-One "08-Farmacia" "services\08-farmacia" 8008 '.\mvnw.cmd spring-boot:run'
Start-One "09-Pagos" "services\09-pagos" 8009 'mvn spring-boot:run'

# Frontend
Start-One "Dashboard web" "frontend\usuario" 8085 'php -S 127.0.0.1:8085'

Write-Host "`nWSO2: se conserva el contenedor existente." -ForegroundColor Green

Write-Host "`nEsperando el inicio de los servicios..." -ForegroundColor Cyan
Start-Sleep -Seconds 20

Write-Host "`n========== ESTADO DE PUERTOS ==========" -ForegroundColor Cyan

$ports = @(3000,5000,8003,8004,8005,8007,8008,8009,8010,8080,8081,8085,8099,8290)

foreach ($port in $ports) {
    $state = if (PortOpen $port) { "ACTIVO" } else { "PENDIENTE / REVISAR" }
    $color = if ($state -eq "ACTIVO") { "Green" } else { "Yellow" }
    Write-Host ("Puerto {0}: {1}" -f $port, $state) -ForegroundColor $color
}

Write-Host "`nAbriendo dashboard..." -ForegroundColor Cyan

if (Test-Path (Join-Path $root "frontend\usuario\dashboard.html")) {
    Start-Process "http://127.0.0.1:8085/dashboard.html"
} else {
    Write-Host "No se encontro dashboard.html." -ForegroundColor Red
}

Write-Host "`nInicio solicitado. Revisa las ventanas de los servicios que presenten errores." -ForegroundColor Green
