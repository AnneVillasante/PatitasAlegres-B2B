/**
 * VetCare - Sistema de Control de Acceso por Roles (RBAC)
 * Clínica Veterinaria Patitas Alegre
 * 
 * Roles disponibles:
 * 1. ADMIN (Administrador): Acceso completo a todos los módulos.
 * 2. MEDICO (Personal Médico): Expedientes médicos, pacientes, agenda clínica y vademécum.
 * 3. RECEPCIONISTA: Programación de citas, emisión de ventas (tienda/farmacia), notificaciones y clientes.
 * 4. CLIENTE (Propietario): Modo tienda en accesorios y farmacia, citas en modo historial/solicitud.
 */

const ROLES_CONFIG = {
    ADMIN: {
        id: "ADMIN",
        nombre: "Administrador",
        icono: "👑",
        descripcion: "Acceso total a la administración clínica, personal, finanzas y configuración.",
        modulos: ["dashboard", "mascotas", "citas", "historial", "propietarios", "veterinarios", "farmacia", "accesorios", "notificaciones"]
    },
    MEDICO: {
        id: "MEDICO",
        nombre: "Personal Médico",
        icono: "🩺",
        descripcion: "Atención médica veterinaria, historias clínicas, expedientes y prescripción.",
        modulos: ["dashboard", "historial", "mascotas", "citas", "farmacia"]
    },
    RECEPCIONISTA: {
        id: "RECEPCIONISTA",
        nombre: "Recepcionista",
        icono: "📋",
        descripcion: "Programación de citas, emisión de ventas, caja y envío de notificaciones.",
        modulos: ["dashboard", "citas", "accesorios", "farmacia", "notificaciones", "propietarios", "mascotas"]
    },
    CLIENTE: {
        id: "CLIENTE",
        nombre: "Cliente / Propietario",
        icono: "🐾",
        descripcion: "Autoservicio: Tienda de accesorios, farmacia libre y consulta de citas.",
        modulos: ["dashboard", "accesorios", "farmacia", "citas", "mascotas", "historial"]
    }
};

const MENU_ITEMS = [
    { id: "dashboard", href: "dashboard.html", etiqueta: "Inicio" },
    { id: "citas", href: "citas.html", etiqueta: "Citas Médicas" },
    { id: "mascotas", href: "mascotas.html", etiqueta: "Mascotas" },
    { id: "historial", href: "historial.html", etiqueta: "Historia Clínica" },
    { id: "accesorios", href: "accesorios.html", etiqueta: "Tienda" },
    { id: "farmacia", href: "farmacia.html", etiqueta: "Farmacia" },
    { id: "propietarios", href: "propietarios.html", etiqueta: "Propietarios" },
    { id: "veterinarios", href: "veterinarios.html", etiqueta: "Veterinarios" },
    { id: "notificaciones", href: "notificaciones.html", etiqueta: "Notificaciones" }
];

// Obtiene el rol activo en sesión
function obtenerRolActual() {
    const rol = localStorage.getItem("vetcare_rol") || "CLIENTE";
    return Object.prototype.hasOwnProperty.call(ROLES_CONFIG, rol) ? rol : "CLIENTE";
}

// Cambia el rol activo en sesión y recarga la interfaz
function cambiarRol() {
    // El rol se establece únicamente después de validar las credenciales en el backend.
    // No permitir elevar privilegios modificando localStorage desde la interfaz.
    console.warn("El cambio de rol requiere cerrar sesión e iniciar sesión con otra cuenta.");
    return false;
}

// Verifica si el rol actual tiene permiso para ver el módulo
function tienePermiso(moduloId) {
    const rol = obtenerRolActual();
    const config = ROLES_CONFIG[rol] || ROLES_CONFIG.CLIENTE;
    return config.modulos.includes(moduloId);
}

// Inyecta el widget de rol en el encabezado y filtra la barra de navegación
function inicializarRolesUI(moduloActivo) {
    const rolActual = obtenerRolActual();
    const configRol = ROLES_CONFIG[rolActual] || ROLES_CONFIG.CLIENTE;
    const usuarioActual = JSON.parse(localStorage.getItem("vetcare_usuario") || "{}");

    if (rolActual !== "ADMIN" && usuarioActual.perfil_completo === false) {
        window.location.replace("completar-perfil.html");
        return;
    }

    // 1. Verificar si el usuario tiene permiso en esta página
    if (moduloActivo && moduloActivo !== "dashboard" && !tienePermiso(moduloActivo)) {
        bloquearAcceso(moduloActivo, configRol);
        return;
    }

    // 2. Personalizar selector de rol en la barra de navegación o encabezado
    configurarSelectorRol(rolActual, configRol);

    // 3. Renderizar barra de navegación según permisos del rol
    renderizarNavegacionPorRol(moduloActivo, configRol);
}

function configurarSelectorRol(rolActual, configRol) {
    // Mostrar el rol validado durante el login; no ofrecer un selector editable.
    const contenedorAcciones = document.querySelector(".encabezado .acciones") ||
        document.querySelector("header .acciones");

    if (!contenedorAcciones || document.getElementById("rolSesionActual")) return;

    const etiqueta = document.createElement("span");
    etiqueta.id = "rolSesionActual";
    etiqueta.className = "rol-sesion-actual";
    etiqueta.textContent = `${configRol.icono} ${configRol.nombre}`;
    etiqueta.setAttribute("aria-label", `Sesión iniciada como ${configRol.nombre}`);
    contenedorAcciones.insertBefore(etiqueta, contenedorAcciones.firstChild);
}

function renderizarNavegacionPorRol(moduloActivo, configRol) {
    let nav = document.querySelector(".barra-navegacion");
    if (!nav) return;

    nav.innerHTML = "";

    MENU_ITEMS.forEach(item => {
        if (configRol.modulos.includes(item.id)) {
            const enlace = document.createElement("a");
            enlace.href = item.href;
            enlace.textContent = item.etiqueta;

            if (item.id === moduloActivo) {
                enlace.className = "activo";
            }

            // Etiquetas personalizadas por rol
            if (configRol.id === "CLIENTE") {
                if (item.id === "citas") enlace.textContent = "Mis Citas";
                if (item.id === "mascotas") enlace.textContent = "Mis Mascotas";
                if (item.id === "farmacia") enlace.textContent = "Farmacia";
                if (item.id === "accesorios") enlace.textContent = "Tienda";
            }

            nav.appendChild(enlace);
        }
    });
}

function bloquearAcceso(moduloActivo, configRol) {
    const main = document.querySelector("main");
    if (!main) return;

    main.innerHTML = `
        <div class="panel" style="max-width: 600px; margin: 40px auto; text-align: center; padding: 40px 30px;">
            <div style="font-size: 50px; margin-bottom: 15px;">🔒</div>
            <h2>Acceso Restringido por Rol</h2>
            <p style="color: #5b6663; font-size: 15px; margin: 15px 0 25px;">
                El módulo <strong>"${moduloActivo}"</strong> no está disponible para el perfil <strong>${configRol.nombre} (${configRol.icono})</strong>.
            </p>
            <div style="background: #f4f7f6; padding: 15px; border-radius: 8px; margin-bottom: 25px; font-size: 13.5px; text-align: left;">
                <strong>Módulos permitidos para tu perfil:</strong>
                <ul style="margin: 8px 0 0; padding-left: 20px; color: #246b63;">
                    ${configRol.modulos.map(m => `<li>${m}</li>`).join("")}
                </ul>
            </div>
            <a href="dashboard.html" class="btn-vetcare" style="padding: 10px 20px;">
                ← Regresar a mi Panel
            </a>
        </div>
    `;
}
