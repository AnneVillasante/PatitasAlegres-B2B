const SOA_CONFIG = {
    ESB_BASE: "http://localhost:8290/services",
    SERVICES: {
        registro: "http://localhost:8080",
        auth: "http://localhost:5000",
        propietarios: "http://localhost:8003",
        mascotas: "http://localhost:8004",
        personal: "http://localhost:8005",
        venta: "http://localhost:3000",
        citas: "http://localhost:8007",
        farmacia: "http://localhost:8008",
        notificaciones: "http://localhost:8010",
        reniec: "http://localhost:9001"
    },
    PROXIES: [
        "RegistroProxy",
        "PropietariosProxy",
        "VentaProxy",
        "FarmaciaProxy",
        "ReniecProxy",
        "SunatProxy",
        "NotificacionesProxy"
    ]
};

const PatitasAPI = {
    async request(url, options = {}) {
        const inicio = performance.now();
        const headers = new Headers(options.headers || {});
        headers.set("Accept", headers.get("Accept") || "application/json");
        if (options.body && !headers.has("Content-Type")) {
            headers.set("Content-Type", "application/json");
        }

        const response = await fetch(url, { ...options, headers });
        const text = await response.text();
        let data = text;
        if (text) {
            try {
                data = JSON.parse(text);
            } catch (error) {
                data = text;
            }
        } else {
            data = null;
        }

        if (!response.ok) {
            throw new Error(this.getErrorMessage(data, `HTTP ${response.status}`));
        }

        return {
            data,
            status: response.status,
            ms: Math.round(performance.now() - inicio)
        };
    },

    async requestXml(url, options = {}) {
        const inicio = performance.now();
        const headers = new Headers(options.headers || {});
        headers.set("Accept", headers.get("Accept") || "application/xml");
        if (options.body && !headers.has("Content-Type")) {
            headers.set("Content-Type", "application/xml; charset=utf-8");
        }

        const response = await fetch(url, { ...options, headers });
        const text = await response.text();
        const document = new DOMParser().parseFromString(text, "application/xml");
        if (document.querySelector("parsererror")) {
            throw new Error("El servicio devolvió una respuesta XML inválida.");
        }

        const message = this.getXmlValue(document, "mensaje");
        if (!response.ok) {
            throw new Error(message || `HTTP ${response.status}`);
        }
        if (this.getXmlValue(document, "ok") === "false") {
            throw new Error(message || "El servicio rechazó la solicitud.");
        }

        return {
            document,
            status: response.status,
            ms: Math.round(performance.now() - inicio)
        };
    },

    async soapRequest(proxyName, soapAction, xmlBody) {
        if (!SOA_CONFIG.PROXIES.includes(proxyName)) {
            throw new Error("El proxy SOAP solicitado no está configurado.");
        }

        const envelope = `<?xml version="1.0" encoding="UTF-8"?>
            <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
                <soapenv:Header/>
                <soapenv:Body>${xmlBody}</soapenv:Body>
            </soapenv:Envelope>`;
        const response = await fetch(`${SOA_CONFIG.ESB_BASE}/${proxyName}`, {
            method: "POST",
            headers: {
                "Content-Type": "text/xml; charset=UTF-8",
                "Accept": "text/xml",
                "SOAPAction": soapAction || ""
            },
            body: envelope
        });
        const text = await response.text();
        const document = new DOMParser().parseFromString(text, "application/xml");
        if (document.querySelector("parsererror")) {
            throw new Error("WSO2 devolvió una respuesta SOAP/XML inválida.");
        }

        const message = this.getXmlValue(document, "mensaje") ||
            this.getXmlValue(document, "faultstring");
        if (!response.ok) {
            throw new Error(message || `WSO2 respondió HTTP ${response.status}.`);
        }
        if (this.getXmlValue(document, "ok") === "false") {
            throw new Error(message || "WSO2 rechazó la solicitud SOAP.");
        }

        return document;
    },

    async crearCita(datos) {
        const campos = [
            ["dniPropietario", datos.dni_propietario],
            ["idPropietario", datos.id_propietario],
            ["idMascota", datos.id_mascota],
            ["idVeterinario", datos.id_veterinario],
            ["id_tipo", datos.id_tipo],
            ["fecha", datos.fecha],
            ["hora", datos.hora],
            ["motivo", datos.motivo]
        ];
        const body = `<crearCitaRequest>${campos.map(([nombre, valor]) =>
            `<${nombre}>${this.escapeXml(valor)}</${nombre}>`
        ).join("")}</crearCitaRequest>`;
        const { document } = await this.requestXml(
            `${SOA_CONFIG.SERVICES.citas}/citas/crear`,
            { method: "POST", body }
        );
        const estado = this.getXmlValue(document, "estado");
        const mensaje = this.getXmlValue(document, "mensaje");
        if (estado.toUpperCase() === "FALLIDO") {
            throw new Error(mensaje || "El servicio rechazó la cita.");
        }

        return {
            codigo: this.getXmlValue(document, "codigo_cita") ||
                this.getXmlValue(document, "codigo"),
            estado,
            mensaje
        };
    },

    async listarProductosAccesorios() {
        return this.soapRequest(
            "VentaProxy",
            "",
            '<ven:listarProductosRequest xmlns:ven="http://clinica.com/venta"/>'
        );
    },

    async crearVentaAccesorios(datos) {
        const items = (datos.productos || []).map(item =>
            `<ven:item><ven:idProducto>${this.escapeXml(item.idProducto)}</ven:idProducto><ven:cantidad>${this.escapeXml(item.cantidad)}</ven:cantidad></ven:item>`
        ).join("");
        const body = `<ven:iniciarVentaRequest xmlns:ven="http://clinica.com/venta"><ven:dni>${this.escapeXml(datos.dni)}</ven:dni><ven:documentoCliente>${this.escapeXml(datos.documentoCliente)}</ven:documentoCliente><ven:clienteNombre>${this.escapeXml(datos.clienteNombre)}</ven:clienteNombre><ven:tipoComprobante>${this.escapeXml(datos.tipoComprobante)}</ven:tipoComprobante>${items}</ven:iniciarVentaRequest>`;
        return this.soapRequest("VentaProxy", "", body);
    },

    async confirmarPagoAccesorios(idVenta) {
        const body = `<ven:confirmarPagoRequest xmlns:ven="http://clinica.com/venta"><ven:idVenta>${this.escapeXml(idVenta)}</ven:idVenta></ven:confirmarPagoRequest>`;
        return this.soapRequest("VentaProxy", "", body);
    },

    async reintentarComprobanteAccesorios(idVenta) {
        const body = `<ven:emitirComprobanteRequest xmlns:ven="http://clinica.com/venta"><ven:idVenta>${this.escapeXml(idVenta)}</ven:idVenta></ven:emitirComprobanteRequest>`;
        return this.soapRequest("VentaProxy", "", body);
    },

    async consultarVentaAccesorios(idVenta) {
        const body = `<ven:consultarVentaRequest xmlns:ven="http://clinica.com/venta"><ven:idVenta>${this.escapeXml(idVenta)}</ven:idVenta></ven:consultarVentaRequest>`;
        return this.soapRequest("VentaProxy", "", body);
    },

    async listarProductosFarmacia() {
        const body = '<far:listarProductosFarmaciaRequest xmlns:far="http://clinica.com/farmacia"/>';
        return this.soapRequest("FarmaciaProxy", "", body);
    },

    async iniciarVentaFarmacia(datos) {
        const campos = [
            ["idPropietario", datos.idPropietario],
            ["idMascota", datos.idMascota],
            ["idReceta", datos.idReceta],
            ["tipoComprobante", datos.tipoComprobante],
            ["documentoCliente", datos.documentoCliente],
            ["clienteNombre", datos.clienteNombre]
        ].filter(([, valor]) => valor != null && valor !== "");
        const items = (datos.items || []).map(item =>
            `<far:item><far:idProducto>${this.escapeXml(item.idProducto)}</far:idProducto><far:cantidad>${this.escapeXml(item.cantidad)}</far:cantidad></far:item>`
        ).join("");
        const body = `<far:iniciarVentaFarmaciaRequest xmlns:far="http://clinica.com/farmacia">${campos.map(([nombre, valor]) =>
            `<far:${nombre}>${this.escapeXml(valor)}</far:${nombre}>`
        ).join("")}${items}</far:iniciarVentaFarmaciaRequest>`;
        return this.soapRequest("FarmaciaProxy", "", body);
    },

    async consultarVentaFarmacia(codigoVenta) {
        const body = `<far:consultarVentaFarmaciaRequest xmlns:far="http://clinica.com/farmacia"><far:codigoVenta>${this.escapeXml(codigoVenta)}</far:codigoVenta></far:consultarVentaFarmaciaRequest>`;
        return this.soapRequest("FarmaciaProxy", "", body);
    },

    async consultarReniec(dni) {
        const documento = String(dni || "").trim();
        if (!/^\d{8}$/.test(documento)) {
            throw new Error("El DNI debe contener exactamente 8 dígitos.");
        }

        const xml = `<ren:consultarDniRequest xmlns:ren="http://clinica.com/reniec"><ren:dni>${documento}</ren:dni></ren:consultarDniRequest>`;
        const response = await this.soapRequest("ReniecProxy", "urn:consultarDni", xml);
        if (this.getXmlValue(response, "encontrado") === "false") {
            throw new Error(this.getXmlValue(response, "mensaje") || "DNI no encontrado.");
        }

        return this.getXmlFields(response, "consultarDniResponse");
    },

    async registrarCliente(datos) {
        const campos = [
            ["username", datos.username],
            ["email", datos.email],
            ["password", datos.password]
        ];
        const xml = `<reg:registrarUsuarioRequest xmlns:reg="http://clinica.com/registro">${campos.map(([nombre, valor]) =>
            `<reg:${nombre}>${this.escapeXml(valor)}</reg:${nombre}>`
        ).join("")}</reg:registrarUsuarioRequest>`;
        const response = await this.soapRequest("RegistroProxy", "urn:registrarUsuario", xml);
        return this.getXmlFields(response, "registrarUsuarioResponse");
    },

    async registrarPropietario(datos) {
        const campos = [
            ["dni", datos.dni],
            ["nombres", datos.nombres],
            ["apellidos", datos.apellidos],
            ["telefono", datos.telefono],
            ["email", datos.email],
            ["direccion", datos.direccion]
        ];
        const xml = `<pro:registrarPropietarioRequest xmlns:pro="http://clinica.com/propietarios">${campos.map(([nombre, valor]) =>
            `<pro:${nombre}>${this.escapeXml(valor)}</pro:${nombre}>`
        ).join("")}</pro:registrarPropietarioRequest>`;
        const response = await this.soapRequest("PropietariosProxy", "urn:registrarPropietario", xml);
        return this.getXmlFields(response, "registrarPropietarioResponse");
    },

    async consultarPropietario(dni) {
        const xml = `<pro:consultarPropietarioRequest xmlns:pro="http://clinica.com/propietarios"><pro:dni>${this.escapeXml(dni)}</pro:dni></pro:consultarPropietarioRequest>`;
        const response = await this.soapRequest("PropietariosProxy", "urn:consultarPropietario", xml);
        return this.getXmlFields(response, "consultarPropietarioResponse");
    },

    async actualizarPropietario(datos) {
        const campos = [
            ["dni", datos.dni],
            ["nombres", datos.nombres],
            ["apellidos", datos.apellidos],
            ["telefono", datos.telefono],
            ["email", datos.email],
            ["direccion", datos.direccion]
        ];
        const xml = `<pro:actualizarPropietarioRequest xmlns:pro="http://clinica.com/propietarios">${campos.map(([nombre, valor]) =>
            `<pro:${nombre}>${this.escapeXml(valor)}</pro:${nombre}>`
        ).join("")}</pro:actualizarPropietarioRequest>`;
        const response = await this.soapRequest("PropietariosProxy", "urn:actualizarPropietario", xml);
        return this.getXmlFields(response, "actualizarPropietarioResponse");
    },

    async consultarSunat(ruc) {
        const documento = String(ruc || "").trim();
        if (!/^\d{11}$/.test(documento)) {
            throw new Error("El RUC debe contener exactamente 11 dígitos.");
        }

        const xml = `<sun:consultarRucRequest xmlns:sun="http://clinica.com/sunat"><sun:ruc>${documento}</sun:ruc></sun:consultarRucRequest>`;
        const response = await this.soapRequest("SunatProxy", "", xml);
        if (this.getXmlValue(response, "encontrado") === "false") {
            throw new Error(this.getXmlValue(response, "mensaje") || "RUC no encontrado.");
        }

        return this.getXmlFields(response, "consultarRucResponse");
    },

    async consultarComprobanteSunat(serie, numero) {
        const serieNormalizada = String(serie || "").trim().toUpperCase();
        const numeroNormalizado = String(numero || "").trim();
        if (!/^(B001|F001)$/.test(serieNormalizada) || !/^\d{6,8}$/.test(numeroNormalizado)) {
            throw new Error("Ingresa una serie válida y un correlativo de 6 a 8 dígitos.");
        }

        const xml = `<sun:consultarComprobanteRequest xmlns:sun="http://clinica.com/sunat"><sun:serie>${serieNormalizada}</sun:serie><sun:numero>${numeroNormalizado}</sun:numero></sun:consultarComprobanteRequest>`;
        const response = await this.soapRequest("SunatProxy", "urn:consultarComprobante", xml);
        if (this.getXmlValue(response, "encontrado") !== "true") {
            throw new Error(this.getXmlValue(response, "mensaje") || "Comprobante no encontrado.");
        }

        return this.getXmlFields(response, "consultarComprobanteResponse");
    },

    async enviarNotificacion(datos) {
        const idPropietario = Number(datos.idPropietario);
        if (!Number.isInteger(idPropietario) || idPropietario <= 0) {
            throw new Error("El ID del propietario debe ser un entero positivo.");
        }
        if (!String(datos.destinatario || "").trim() || !String(datos.mensaje || "").trim()) {
            throw new Error("El destinatario y el mensaje son obligatorios.");
        }

        const campos = [
            ["idPropietario", idPropietario],
            ["destinatario", datos.destinatario],
            ["canal", datos.canal || "EMAIL"],
            ["tipo", datos.tipo || "CONFIRMACION_CITA"],
            ["mensaje", datos.mensaje]
        ];
        const xml = `<not:enviarNotificacionRequest xmlns:not="http://clinica.com/notificaciones">${campos.map(([nombre, valor]) =>
            `<not:${nombre}>${this.escapeXml(valor)}</not:${nombre}>`
        ).join("")}</not:enviarNotificacionRequest>`;
        const response = await this.soapRequest("NotificacionesProxy", "", xml);
        return this.getXmlFields(response, "enviarNotificacionResponse");
    },

    async checkService(url, options = {}) {
        const inicio = performance.now();
        const controller = new AbortController();
        const { timeoutMs = 3000, ...requestOptions } = options;
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        const headers = new Headers(requestOptions.headers || {});
        if (requestOptions.body && !headers.has("Content-Type")) {
            headers.set("Content-Type", "application/xml; charset=utf-8");
        }
        try {
            const response = await fetch(url, {
                ...requestOptions,
                headers,
                signal: controller.signal
            });
            return {
                available: response.status < 500,
                status: response.status,
                ms: Math.round(performance.now() - inicio)
            };
        } catch (error) {
            return {
                available: false,
                status: null,
                ms: Math.round(performance.now() - inicio)
            };
        } finally {
            clearTimeout(timeout);
        }
    },

    getXmlValue(document, name) {
        const element = Array.from(document.getElementsByTagName("*"))
            .find(item => item.localName === name);
        return element ? element.textContent.trim() : "";
    },

    getXmlFields(document, rootName) {
        const root = Array.from(document.getElementsByTagName("*"))
            .find(item => item.localName === rootName);
        if (!root) {
            throw new Error(`La respuesta no contiene ${rootName}.`);
        }

        return Array.from(root.children).reduce((fields, element) => {
            fields[element.localName] = element.textContent.trim();
            return fields;
        }, {});
    },

    getErrorMessage(data, fallback) {
        if (data && typeof data === "object") {
            return data.mensaje || data.message || fallback;
        }
        return fallback;
    },

    escapeXml(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&apos;");
    }
};
