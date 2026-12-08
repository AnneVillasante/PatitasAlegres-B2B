const PERFIL_API = "http://127.0.0.1:5000/perfil";
const MASCOTAS_API = "http://127.0.0.1:8004/api/mascotas";
const tokenPerfil = localStorage.getItem("patitasAlegreToken");
const usuarioSesion = JSON.parse(localStorage.getItem("vetcare_usuario") || "{}");
const perfilForm = document.getElementById("perfilForm");
const perfilMensaje = document.getElementById("perfilMensaje");
const registrarMascota = document.getElementById("registrarMascota");
const mascotaFields = document.getElementById("mascotaFields");
const especieMascota = document.getElementById("especieMascota");
const continuarDashboard = document.getElementById("continuarDashboard");
let perfilGuardado = false;

function mostrarMensaje(texto, tipo) {
    perfilMensaje.textContent = texto;
    perfilMensaje.className = tipo ? `alert alert-${tipo}` : "";
}

async function cargarEspecies() {
    const respuesta = await fetch(`${MASCOTAS_API}/especies`, {
        headers: { Accept: "application/json" }
    });
    if (!respuesta.ok) {
        throw new Error("No se pudieron cargar las especies para la mascota.");
    }

    const especies = await respuesta.json();
    especies.forEach(especie => {
        const opcion = new Option(especie.nombre, especie.idEspecie);
        especieMascota.add(opcion);
    });
}

async function guardarMascota(perfil) {
    let propietario;
    try {
        propietario = await PatitasAPI.consultarPropietario(perfil.dni);
    } catch (error) {
        if (!/propietario no encontrado/i.test(error.message)) {
            throw error;
        }
        propietario = await PatitasAPI.registrarPropietario({
            dni: perfil.dni,
            nombres: perfil.nombre_completo,
            apellidos: "",
            email: usuarioSesion.email || "",
            direccion: perfil.direccion
        });
    }

    const idPropietario = Number(
        propietario.id_propietario || propietario.idPropietario
    );
    if (!Number.isInteger(idPropietario) || idPropietario <= 0) {
        throw new Error("El servicio de propietarios no devolvió un identificador válido.");
    }

    const respuesta = await fetch(MASCOTAS_API, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
        },
        body: JSON.stringify({
            idPropietario,
            idEspecie: Number(especieMascota.value),
            nombre: document.getElementById("nombreMascota").value.trim(),
            sexo: document.getElementById("sexoMascota").value
        })
    });
    if (!respuesta.ok) {
        const detalle = await respuesta.text();
        throw new Error(detalle || `No se pudo registrar la mascota (HTTP ${respuesta.status}).`);
    }
}

registrarMascota.addEventListener("change", () => {
    mascotaFields.hidden = !registrarMascota.checked;
    document.getElementById("nombreMascota").required = registrarMascota.checked;
    especieMascota.required = registrarMascota.checked;
    document.getElementById("sexoMascota").required = registrarMascota.checked;
});

document.getElementById("cerrarSesion").addEventListener("click", () => {
    localStorage.removeItem("patitasAlegreToken");
    localStorage.removeItem("vetcare_rol");
    localStorage.removeItem("vetcare_usuario");
    window.location.replace("index.html");
});

continuarDashboard.addEventListener("click", () => {
    window.location.assign("dashboard.html");
});

perfilForm.addEventListener("submit", async event => {
    event.preventDefault();
    const boton = document.getElementById("guardarPerfil");
    boton.disabled = true;
    continuarDashboard.hidden = true;
    mostrarMensaje("Verificando identidad y guardando tus datos...", "info");

    const perfil = {
        nombre_completo: document.getElementById("nombreCompleto").value.trim(),
        dni: document.getElementById("dni").value.trim(),
        direccion: document.getElementById("direccion").value.trim()
    };

    try {
        const respuesta = await fetch(PERFIL_API, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${tokenPerfil}`,
                "Content-Type": "application/json",
                Accept: "application/json"
            },
            body: JSON.stringify(perfil)
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || `No se pudo guardar el perfil (HTTP ${respuesta.status}).`);
        }
        perfilGuardado = true;

        const usuarioActualizado = {
            ...usuarioSesion,
            perfil_completo: true,
            nombre_completo: perfil.nombre_completo,
            dni: perfil.dni,
            direccion: perfil.direccion
        };
        localStorage.setItem("vetcare_usuario", JSON.stringify(usuarioActualizado));

        if (registrarMascota.checked) {
            await guardarMascota(perfil);
            mostrarMensaje("Perfil y mascota registrados correctamente. Abriendo el panel...", "success");
        } else {
            mostrarMensaje("Perfil completado. Abriendo el panel...", "success");
        }

        window.setTimeout(() => window.location.assign("dashboard.html"), 700);
    } catch (error) {
        console.error("No se pudo completar el perfil:", error);
        mostrarMensaje(error.message || "No se pudo completar el perfil.", "danger");
        continuarDashboard.hidden = !perfilGuardado;
    } finally {
        boton.disabled = false;
    }
});

async function iniciarCompletarPerfil() {
    if (!tokenPerfil || !usuarioSesion.id) {
        window.location.replace("index.html");
        return;
    }
    if (usuarioSesion.rol === "ADMIN") {
        window.location.replace("dashboard.html");
        return;
    }

    try {
        const respuesta = await fetch(PERFIL_API, {
            headers: { Authorization: `Bearer ${tokenPerfil}`, Accept: "application/json" }
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || "No se pudo recuperar el perfil.");
        }
        if (datos.perfil) {
            document.getElementById("nombreCompleto").value = datos.perfil.nombre_completo || "";
            document.getElementById("dni").value = datos.perfil.dni || "";
            document.getElementById("direccion").value = datos.perfil.direccion || "";
        }
    } catch (error) {
        mostrarMensaje(error.message, "danger");
        document.getElementById("guardarPerfil").disabled = true;
    }

    try {
        await cargarEspecies();
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

iniciarCompletarPerfil();
