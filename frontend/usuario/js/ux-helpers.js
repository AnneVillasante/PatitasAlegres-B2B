(function () {
    const mensajesPorControl = new WeakMap();
    const colores = {
        success: { icon: "✔", label: "Éxito" },
        error: { icon: "✖", label: "Error" },
        warning: { icon: "⚠", label: "Atención" },
        info: { icon: "ℹ", label: "Información" },
        soa: { icon: "⚡", label: "Servicio" }
    };

    function instalarEstilos() {
        if (document.getElementById("patitas-ux-styles")) return;
        const style = document.createElement("style");
        style.id = "patitas-ux-styles";
        style.textContent = `
            .patitas-toast-container{position:fixed;top:20px;right:20px;z-index:9999;display:grid;gap:9px;width:min(360px,calc(100vw - 32px))}
            .patitas-toast{display:flex;gap:10px;padding:12px 14px;border:1px solid #d5dfd0;border-left:4px solid #3b82f6;border-radius:8px;background:#fff;color:#263238;box-shadow:0 8px 22px #19315524;animation:patitas-toast-enter .2s ease-out}
            .patitas-toast-success{border-left-color:#16834b}.patitas-toast-error{border-left-color:#c62828}.patitas-toast-warning{border-left-color:#b7791f}.patitas-toast-soa{border-left-color:#7c3aed}
            .patitas-toast-icon{font-weight:800}.patitas-toast-title{font-weight:700}.patitas-toast-detail{margin-top:3px;color:#59665a;font-size:11.5px}
            .patitas-toast-hide{opacity:0;transform:translateX(12px);transition:.2s ease}
            .ux-validation-message{display:block;margin:4px 0 0;color:#a12b25;font-size:12px}
            input.field-valid,select.field-valid,textarea.field-valid{border-color:#16834b!important}
            input.field-invalid,select.field-invalid,textarea.field-invalid{border-color:#c62828!important}
            button:disabled{cursor:wait;opacity:.72}
            .ux-empty-state{padding:18px;border:1px dashed #b8c9b3;border-radius:8px;background:#f8fbf6;color:#59665a;text-align:center}
            .ux-empty-state a{color:#193155;font-weight:700}
            .ux-service-status{padding:9px 12px;margin:12px 0;border-radius:8px;background:#eef5eb;color:#59665a;font-size:12px}
            .ux-service-status[data-state="online"]{background:#eaf7ee;color:#176b42}
            .ux-service-status[data-state="error"]{background:#fff0ef;color:#a12b25}
            .ux-section-title{margin:18px 0 10px;padding-bottom:6px;border-bottom:1px solid #d5dfd0;color:#193155;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}
            .ux-character-count{display:block;margin-top:3px;color:#59665a;font-size:11px;text-align:right}
            .ux-strength{height:5px;margin-top:6px;overflow:hidden;border-radius:5px;background:#e2e8e0}
            .ux-strength span{display:block;width:0;height:100%;transition:width .2s,background .2s}
            .spinner-inline{display:inline-block;width:13px;height:13px;border:2px solid #ffffff70;border-top-color:currentColor;border-radius:50%;animation:patitas-spin .7s linear infinite;vertical-align:-2px}
            @keyframes patitas-spin{to{transform:rotate(360deg)}}@keyframes patitas-toast-enter{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:translateX(0)}}
            @media(prefers-reduced-motion:reduce){.patitas-toast,.spinner-inline{animation:none}.patitas-toast-hide{transition:none}}
        `;
        document.head.appendChild(style);
    }

    function obtenerContenedorToasts() {
        let container = document.getElementById("patitas-toast-container");
        if (!container) {
            container = document.createElement("div");
            container.id = "patitas-toast-container";
            container.className = "patitas-toast-container";
            container.setAttribute("aria-live", "polite");
            container.setAttribute("aria-atomic", "false");
            document.body.appendChild(container);
        }
        return container;
    }

    function mensajeValidacion(control) {
        if (control.validity.valueMissing) return "Completa este campo.";
        if (control.validity.typeMismatch) return "Ingresa un valor con el formato correcto.";
        if (control.validity.patternMismatch) return control.title || "Revisa el formato indicado.";
        if (control.validity.tooShort) return `Ingresa al menos ${control.minLength} caracteres.`;
        if (control.validity.tooLong) return `No superes los ${control.maxLength} caracteres.`;
        if (control.validity.rangeUnderflow) return `El valor mínimo permitido es ${control.min}.`;
        if (control.validity.rangeOverflow) return `El valor máximo permitido es ${control.max}.`;
        if (control.validity.badInput) return "Ingresa un valor válido.";
        return "Revisa este campo.";
    }

    function mostrarValidacion(control, forzar = false) {
        const opcionalVacio = !control.required && !control.value;
        if (opcionalVacio) {
            control.classList.remove("field-valid", "field-invalid");
            control.removeAttribute("aria-invalid");
            const existente = mensajesPorControl.get(control);
            if (existente) existente.remove();
            mensajesPorControl.delete(control);
            return;
        }

        if (!forzar && !control.dataset.uxTouched) return;
        const valido = control.validity.valid;
        control.classList.toggle("field-valid", valido);
        control.classList.toggle("field-invalid", !valido);
        control.setAttribute("aria-invalid", String(!valido));

        let mensaje = mensajesPorControl.get(control);
        if (!mensaje) {
            mensaje = document.createElement("small");
            mensaje.className = "ux-validation-message";
            control.insertAdjacentElement("afterend", mensaje);
            mensajesPorControl.set(control, mensaje);
        }
        mensaje.textContent = valido ? "" : mensajeValidacion(control);
        mensaje.hidden = valido;
    }

    function enlazarValidacion() {
        document.querySelectorAll("form").forEach(form => {
            form.querySelectorAll("input,select,textarea").forEach(control => {
                if (control.type === "hidden" || control.disabled || control.dataset.uxValidationBound) return;
                control.dataset.uxValidationBound = "true";
                control.addEventListener("blur", () => {
                    control.dataset.uxTouched = "true";
                    mostrarValidacion(control, true);
                });
                control.addEventListener("input", () => mostrarValidacion(control));
                control.addEventListener("change", () => mostrarValidacion(control));
                control.addEventListener("invalid", () => {
                    control.dataset.uxTouched = "true";
                    mostrarValidacion(control, true);
                });
            });
            if (!form.dataset.uxResetBound) {
                form.dataset.uxResetBound = "true";
                form.addEventListener("reset", () => {
                    window.setTimeout(() => {
                        form.querySelectorAll("input,select,textarea").forEach(control => {
                            control.classList.remove("field-valid", "field-invalid");
                            control.removeAttribute("aria-invalid");
                            delete control.dataset.uxTouched;
                            const mensaje = mensajesPorControl.get(control);
                            if (mensaje) mensaje.remove();
                            mensajesPorControl.delete(control);
                        });
                        form.querySelectorAll(".ux-validation-message").forEach(message => message.remove());
                    }, 0);
                });
            }
        });
    }

    instalarEstilos();

    window.PatitasUX = {
        toast(mensaje, tipo = "info", detalle = "") {
            const tipoSeguro = Object.prototype.hasOwnProperty.call(colores, tipo) ? tipo : "info";
            const estilo = colores[tipoSeguro];
            const toast = document.createElement("div");
            toast.className = `patitas-toast patitas-toast-${tipoSeguro}`;
            toast.setAttribute("role", tipoSeguro === "error" ? "alert" : "status");

            const icono = document.createElement("span");
            icono.className = "patitas-toast-icon";
            icono.setAttribute("aria-label", estilo.label);
            icono.textContent = estilo.icon;

            const contenido = document.createElement("div");
            const titulo = document.createElement("div");
            titulo.className = "patitas-toast-title";
            titulo.textContent = mensaje;
            contenido.appendChild(titulo);

            if (detalle) {
                const descripcion = document.createElement("div");
                descripcion.className = "patitas-toast-detail";
                descripcion.textContent = detalle;
                contenido.appendChild(descripcion);
            }

            toast.append(icono, contenido);
            obtenerContenedorToasts().appendChild(toast);
            window.setTimeout(() => {
                toast.classList.add("patitas-toast-hide");
                window.setTimeout(() => toast.remove(), 250);
            }, 4000);
        },

        enlazarValidacion,

        async conCarga(button, loadingText, operation) {
            this.setLoading(button, true, loadingText);
            try {
                return await operation();
            } finally {
                this.setLoading(button, false);
            }
        },

        setLoading(button, isLoading, loadingText = "Procesando...") {
            if (!button) return;

            if (isLoading) {
                if (!Object.prototype.hasOwnProperty.call(button.dataset, "originalText")) {
                    button.dataset.originalText = button.textContent.trim();
                    button.dataset.originalDisabled = String(button.disabled);
                }
                button.disabled = true;
                button.setAttribute("aria-busy", "true");
                button.replaceChildren();
                const spinner = document.createElement("span");
                spinner.className = "spinner-inline";
                spinner.setAttribute("aria-hidden", "true");
                button.append(spinner, document.createTextNode(` ${loadingText}`));
                return;
            }

            button.disabled = button.dataset.originalDisabled === "true";
            button.removeAttribute("aria-busy");
            button.textContent = button.dataset.originalText;
            delete button.dataset.originalText;
            delete button.dataset.originalDisabled;
        },

        marcarCampo(input, esValido, mensaje = "") {
            const wrapper = input.closest(".field-group") || input.parentElement;
            if (!wrapper) return;

            let helper = wrapper.querySelector(".field-helper");
            if (!helper) {
                helper = document.createElement("small");
                helper.className = "field-helper";
                wrapper.appendChild(helper);
            }

            input.classList.toggle("field-valid", esValido);
            input.classList.toggle("field-invalid", !esValido);
            input.setAttribute("aria-invalid", String(!esValido));
            helper.textContent = mensaje;
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", enlazarValidacion, { once: true });
    } else {
        enlazarValidacion();
    }
})();
