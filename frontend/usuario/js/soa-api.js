const SOA_CONFIG = {
    ESB_BASE: "http://localhost:8290/services",
    SERVICES: {
        registro: "http://localhost:8001",
        auth: "http://localhost:5000",
        propietarios: "http://localhost:8003",
        mascotas: "http://localhost:8004",
        personal: "http://localhost:8005",
        venta: "http://localhost:3000",
        citas: "http://localhost:8007",
        farmacia: "http://localhost:8008",
        notificaciones: "http://localhost:8010",
        reniec: "http://localhost:9001",
        sunat: "http://localhost:9002"
    },
    PROXIES: [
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

    async consultarReniec(dni) {
        const documento = String(dni || "").trim();
        if (!/^\d{8}$/.test(documento)) {
            throw new Error("El DNI debe contener exactamente 8 dígitos.");
        }

        const xml = `<ren:consultarDniRequest xmlns:ren="http://clinica.com/reniec"><ren:dni>${documento}</ren:dni></ren:consultarDniRequest>`;
        const response = await this.soapRequest("ReniecProxy", "", xml);
        if (this.getXmlValue(response, "encontrado") === "false") {
            throw new Error(this.getXmlValue(response, "mensaje") || "DNI no encontrado.");
        }

        return this.getXmlFields(response, "consultarDniResponse");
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
