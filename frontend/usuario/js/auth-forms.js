
const container = document.getElementById('container');
const registerBtn = document.getElementById('register');
const loginBtn = document.getElementById('login');

// Alternar entre inicio de sesión y registro
registerBtn.addEventListener('click', () => {
    container.classList.add('active');
});

loginBtn.addEventListener('click', () => {
    container.classList.remove('active');
});

// =====================================
// REGISTRO DE CLIENTES: JAVA SPRING BOOT
// =====================================

const formularioRegistro = document.getElementById('registerForm');

formularioRegistro.addEventListener('submit', async (event) => {
    event.preventDefault();

    const username = document.getElementById('nombreRegistro').value.trim();
    const email = document.getElementById('emailRegistro').value.trim();
    const password = document.getElementById('passwordRegistro').value;

    const boton = formularioRegistro.querySelector('button[type="submit"]');

    try {
        await PatitasUX.conCarga(boton, 'Creando cuenta...', async () => {
            const respuesta = await fetch('http://127.0.0.1:8080/api/registro', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    username: username,
                    email: email,
                    password: password
                })
            });

            let datos = {};
            try {
                datos = await respuesta.json();
            } catch (parseError) {
                datos = { mensaje: 'Respuesta inválida del servidor.' };
            }

            if (respuesta.ok && datos.ok) {
                PatitasUX.toast('Cuenta creada correctamente', 'success', 'Ya puedes iniciar sesión.');
                formularioRegistro.reset();

                container.classList.remove('active');

                document.getElementById('emailLogin').value = email;
                document.getElementById('emailLogin').focus();
            } else {
                PatitasUX.toast('No se pudo crear la cuenta', 'error',
                    datos.mensaje || `Error al registrar: Código HTTP ${respuesta.status}`);
            }
        });

    } catch (error) {
        console.error('Error al registrar:', error);
        PatitasUX.toast('No se pudo conectar con el servicio de registro', 'error',
            'Verifica que Spring Boot esté en ejecución en el puerto 8080.');
    }
});

// =====================================
// INICIO DE SESIÓN: PYTHON FLASK
// =====================================

const formularioLogin = document.getElementById('loginForm');

formularioLogin.addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = document.getElementById('emailLogin').value.trim();
    const password = document.getElementById('passwordLogin').value;

    const boton = formularioLogin.querySelector('button[type="submit"]');
    let redireccionando = false;

    try {
        await PatitasUX.conCarga(boton, 'Verificando acceso...', async () => {
            const respuesta = await fetch('http://127.0.0.1:5000/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            });

            let datos = {};
            try {
                datos = await respuesta.json();
            } catch (parseError) {
                datos = { mensaje: 'Respuesta inválida del servidor.' };
            }

            if (respuesta.status === 200 && respuesta.ok && datos.ok) {
                localStorage.setItem('patitasAlegreToken', datos.token);
                const userRol = datos.usuario.rol;
                localStorage.setItem('vetcare_rol', userRol);
                localStorage.setItem('vetcare_usuario', JSON.stringify(datos.usuario || {}));

                PatitasUX.toast('Inicio de sesión correcto', 'success',
                    `Bienvenido/a ${datos.usuario ? datos.usuario.nombre : 'a VetCare'}.`);
                redireccionando = true;
                const destino = userRol !== 'ADMIN' && !datos.usuario.perfil_completo
                    ? "completar-perfil.html"
                    : "dashboard.html";
                window.setTimeout(() => { window.location.href = destino; }, 800);
            } else {
                const mensajeError = datos.mensaje ||
                    (respuesta.status === 401 ? 'Credenciales incorrectas. Verifica tu correo y contraseña.' :
                     respuesta.status === 403 ? 'La cuenta no tiene permisos o está inactiva.' :
                     'Error al iniciar sesión.');

                PatitasUX.toast('No se pudo iniciar sesión', 'error', mensajeError);
                document.getElementById('passwordLogin').value = '';
                document.getElementById('passwordLogin').focus();
            }
        });
        if (redireccionando) PatitasUX.setLoading(boton, true, 'Abriendo el panel...');

    } catch (error) {
        console.error('Error al conectar con Flask:', error);
        PatitasUX.toast('No se pudo conectar con autenticación', 'error',
            'Verifica que el servicio de Python esté en ejecución en el puerto 5000.');
    }
});
