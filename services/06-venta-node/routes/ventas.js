
const express = require("express");

const PROPIETARIOS_API_URL =
    process.env.PROPIETARIOS_API_URL || "http://127.0.0.1:8003";
const ESB_SUNAT_URL =
    process.env.ESB_SUNAT_URL || "http://127.0.0.1:8290/services/SunatProxy";

function escaparXml(valor) {
    return String(valor == null ? "" : valor)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function leerCampoXml(xml, nombre) {
    const coincidencia = xml.match(new RegExp(
        `<(?:[\\w.-]+:)?${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${nombre}\\s*>`,
        "i"
    ));
    if (!coincidencia) return "";
    return coincidencia[1]
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&")
        .trim();
}

async function emitirComprobanteSunat(venta) {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:sun="http://clinica.com/sunat">
            <soapenv:Header/>
            <soapenv:Body>
                <sun:EmitirComprobanteRequest>
                    <sun:tipo>${escaparXml(venta.tipoComprobante)}</sun:tipo>
                    <sun:total>${escaparXml(venta.total)}</sun:total>
                    <sun:dni>${escaparXml(venta.documentoComprobante)}</sun:dni>
                    <sun:clienteNombre>${escaparXml(venta.nombreComprobante)}</sun:clienteNombre>
                    <sun:codigoVenta>${escaparXml(venta.codigoVenta)}</sun:codigoVenta>
                </sun:EmitirComprobanteRequest>
            </soapenv:Body>
        </soapenv:Envelope>`;

    let response;
    try {
        response = await fetch(ESB_SUNAT_URL, {
            method: "POST",
            headers: {
                "Content-Type": "text/xml; charset=utf-8",
                Accept: "text/xml",
                SOAPAction: "urn:EmitirComprobante"
            },
            body: xml,
            signal: AbortSignal.timeout(10000)
        });
    } catch (error) {
        throw new Error(`No se pudo conectar con SunatProxy: ${error.message}`);
    }

    const body = await response.text();
    const aceptado = leerCampoXml(body, "aceptado");
    const comprobante = leerCampoXml(body, "comprobante");
    const hashCdr = leerCampoXml(body, "hashCdr");

    if (!response.ok || aceptado.toLowerCase() !== "true" || !comprobante || !hashCdr) {
        const mensaje = leerCampoXml(body, "faultstring") ||
            leerCampoXml(body, "mensaje") ||
            `SunatProxy respondió HTTP ${response.status} sin un CDR aceptado.`;
        throw new Error(mensaje);
    }

    return {
        comprobante,
        hashCdr,
        subtotal: leerCampoXml(body, "subtotal"),
        igv: leerCampoXml(body, "igv"),
        total: leerCampoXml(body, "total"),
        mensaje: leerCampoXml(body, "mensaje")
    };
}

async function validarDocumentoComprobante(tipo, documento) {
    const esFactura = tipo === "FACTURA";
    const proxy = esFactura ? "SunatProxy" : "ReniecProxy";
    const operacion = esFactura ? "consultarRucRequest" : "consultarDniRequest";
    const campo = esFactura ? "ruc" : "dni";
    const namespace = esFactura ? "sun" : "ren";
    const uri = esFactura ? "http://clinica.com/sunat" : "http://clinica.com/reniec";
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:${namespace}="${uri}">
          <soapenv:Header/><soapenv:Body>
            <${namespace}:${operacion}><${namespace}:${campo}>${escaparXml(documento)}</${namespace}:${campo}></${namespace}:${operacion}>
          </soapenv:Body>
        </soapenv:Envelope>`;

    let response;
    try {
        response = await fetch(
            `${ESB_SUNAT_URL.replace(/\/SunatProxy\/?$/, "")}/${proxy}`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "text/xml; charset=utf-8",
                    Accept: "text/xml"
                },
                body: xml,
                signal: AbortSignal.timeout(10000)
            }
        );
    } catch (error) {
        throw new Error(`No se pudo consultar ${proxy}: ${error.message}`);
    }

    const body = await response.text();
    const encontrado = leerCampoXml(body, "encontrado");
    const estado = leerCampoXml(body, "estado").toUpperCase();
    const condicion = leerCampoXml(body, "condicion").toUpperCase();
    if (!response.ok || encontrado.toLowerCase() !== "true") {
        throw new Error(leerCampoXml(body, "mensaje") || `${campo.toUpperCase()} no encontrado.`);
    }
    if (esFactura && (estado !== "ACTIVO" || condicion !== "HABIDO")) {
        throw new Error("El RUC debe estar ACTIVO y HABIDO para emitir factura.");
    }
}

async function emitirYGuardarComprobante(pool, venta) {
    if (venta.comprobanteSunat && venta.hashCdr) {
        return {
            comprobante: venta.comprobanteSunat,
            hashCdr: venta.hashCdr,
            subtotal: venta.subtotal,
            igv: venta.igv,
            total: venta.total,
            mensaje: "El comprobante ya estaba emitido."
        };
    }

    await pool.query(
        `UPDATE ventas_accesorios
         SET estado_comprobante = 'EMITIENDO', mensaje_comprobante = NULL
         WHERE id_venta = ? AND estado = 'PAGADA'`,
        [venta.idVenta]
    );

    try {
        const cdr = await emitirComprobanteSunat(venta);
        await pool.query(
            `UPDATE ventas_accesorios
             SET comprobante_sunat = ?, hash_cdr = ?, subtotal = ?, igv = ?,
                 estado_comprobante = 'ACEPTADO', mensaje_comprobante = ?
             WHERE id_venta = ? AND estado = 'PAGADA'`,
            [
                cdr.comprobante,
                cdr.hashCdr,
                cdr.subtotal || null,
                cdr.igv || null,
                cdr.mensaje || "Comprobante aceptado por el simulador SUNAT.",
                venta.idVenta
            ]
        );
        return cdr;
    } catch (error) {
        await pool.query(
            `UPDATE ventas_accesorios
             SET estado_comprobante = 'PENDIENTE', mensaje_comprobante = ?
             WHERE id_venta = ? AND estado = 'PAGADA'`,
            [error.message.slice(0, 500), venta.idVenta]
        );
        throw error;
    }
}

module.exports = function (pool) {
    const router = express.Router();

    // Consulta al microservicio 03 usando XML.
    async function consultarPropietario(dni) {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
            <consultarPropietario>
                <dni>${dni}</dni>
            </consultarPropietario>`;

        let response;

        try {
            response = await fetch(
                `${PROPIETARIOS_API_URL}/propietarios/consultar`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/xml; charset=utf-8"
                    },
                    body: xml,
                    signal: AbortSignal.timeout(5000)
                }
            );
        } catch {
            const error = new Error(
                "No se pudo comunicar con el servicio de propietarios"
            );
            error.status = 502;
            throw error;
        }

        const contenido = await response.text();

        if (response.status === 404) {
            const error = new Error("Propietario no encontrado");
            error.status = 404;
            throw error;
        }

        if (!response.ok) {
            const error = new Error(
                "El servicio de propietarios rechazó la consulta"
            );
            error.status = 502;
            throw error;
        }

        const campo = (nombre) => {
            const patron = new RegExp(
                `<${nombre}>([\\s\\S]*?)</${nombre}>`,
                "i"
            );
            const coincidencia = contenido.match(patron);

            if (!coincidencia) return null;

            return coincidencia[1]
                .replace(/&amp;/g, "&")
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&quot;/g, '"')
                .replace(/&apos;/g, "'");
        };

        const propietario = {
            id: Number(campo("id_propietario")),
            dni: campo("dni"),
            nombres: campo("nombres"),
            apellidos: campo("apellidos"),
            estado: campo("estado")
        };

        if (!propietario.id || !propietario.dni || !propietario.estado) {
            const error = new Error(
                "Respuesta inválida del servicio de propietarios"
            );
            error.status = 502;
            throw error;
        }

        if (propietario.estado !== "ACTIVO") {
            const error = new Error("El propietario no está activo");
            error.status = 409;
            throw error;
        }

        return propietario;
    }

    function manejarError(res, error) {
        console.error("Error en ventas:", error.message);

        return res.status(error.status || 500).json({
            mensaje: error.status ? error.message : "Error interno en ventas"
        });
    }

    // POST /api/ventas
    // Registra una venta pendiente de pago.
    router.post("/", async (req, res) => {
        const {
            dni,
            productos,
            documentoCliente,
            clienteNombre,
            tipoComprobante
        } = req.body;

        if (!/^\d{8}$/.test(String(dni || ""))) {
            return res.status(400).json({
                mensaje: "Debes proporcionar un DNI válido de 8 dígitos"
            });
        }

        const documento = String(documentoCliente || dni).trim();
        const tipoCalculado = documento.length === 8 ? "BOLETA" :
            documento.length === 11 ? "FACTURA" : "";
        const tipoSolicitado = String(tipoComprobante || tipoCalculado).trim().toUpperCase();
        if (!tipoCalculado || !/^\d+$/.test(documento) || tipoSolicitado !== tipoCalculado) {
            return res.status(400).json({
                mensaje: "El comprobante requiere DNI de 8 dígitos para boleta o RUC de 11 para factura"
            });
        }

        if (!Array.isArray(productos) || productos.length === 0) {
            return res.status(400).json({
                mensaje: "Debes incluir al menos un producto"
            });
        }

        // Agrupa productos repetidos.
        const cantidades = new Map();

        for (const item of productos) {
            const id = Number(item.idProducto);
            const cantidad = Number(item.cantidad);

            if (
                !Number.isSafeInteger(id) || id <= 0 ||
                !Number.isSafeInteger(cantidad) || cantidad <= 0
            ) {
                return res.status(400).json({
                    mensaje: "Cada producto debe tener un ID y cantidad válidos"
                });
            }

            const nuevaCantidad = (cantidades.get(id) || 0) + cantidad;

            if (!Number.isSafeInteger(nuevaCantidad)) {
                return res.status(400).json({
                    mensaje: "Cantidad de productos fuera de rango"
                });
            }

            cantidades.set(id, nuevaCantidad);
        }

        let conexion;

        try {
            const propietario = await consultarPropietario(String(dni));
            if (tipoCalculado === "FACTURA") {
                await validarDocumentoComprobante(tipoCalculado, documento);
            } else if (documento !== String(dni)) {
                await validarDocumentoComprobante(tipoCalculado, documento);
            }
            const nombre = String(
                clienteNombre ||
                (documento === String(dni)
                    ? `${propietario.nombres || ""} ${propietario.apellidos || ""}`
                    : "")
            ).trim();
            if (!nombre) {
                return res.status(400).json({
                    mensaje: "No se pudo obtener el nombre del cliente para el comprobante"
                });
            }

            conexion = await pool.getConnection();
            await conexion.beginTransaction();

            const lineas = [];
            let totalCentimos = 0;

            for (const [idProducto, cantidad] of
                [...cantidades.entries()].sort((a, b) => a[0] - b[0])) {

                const [filas] = await conexion.query(
                    `SELECT id_producto, nombre, precio, estado
                     FROM productos_accesorios
                     WHERE id_producto = ?
                     FOR UPDATE`,
                    [idProducto]
                );

                if (filas.length === 0) {
                    const error = new Error(
                        `No existe el producto ${idProducto}`
                    );
                    error.status = 404;
                    throw error;
                }

                const producto = filas[0];

                if (producto.estado !== "ACTIVO") {
                    const error = new Error(
                        `El producto ${producto.nombre} no está activo`
                    );
                    error.status = 409;
                    throw error;
                }

                const precioCentimos = Math.round(
                    Number(producto.precio) * 100
                );

                const subtotalCentimos = precioCentimos * cantidad;

                if (!Number.isSafeInteger(subtotalCentimos)) {
                    const error = new Error("Importe fuera de rango");
                    error.status = 400;
                    throw error;
                }

                totalCentimos += subtotalCentimos;

                if (!Number.isSafeInteger(totalCentimos)) {
                    const error = new Error("Total de venta fuera de rango");
                    error.status = 400;
                    throw error;
                }

                lineas.push({
                    idProducto,
                    cantidad,
                    precioCentimos,
                    subtotalCentimos
                });
            }

            const total = (totalCentimos / 100).toFixed(2);

            const [resultado] = await conexion.query(
                `INSERT INTO ventas_accesorios
                    (id_propietario, total, estado, documento_comprobante,
                     nombre_comprobante, tipo_comprobante, estado_comprobante)
                 VALUES (?, ?, 'PENDIENTE_PAGO', ?, ?, ?, 'NO_EMITIDO')`,
                [propietario.id, total, documento, nombre, tipoCalculado]
            );

            const idVenta = resultado.insertId;
            const codigoVenta =
                `VEN-${new Date().getFullYear()}-${String(idVenta).padStart(6, "0")}`;

            await conexion.query(
                `UPDATE ventas_accesorios
                 SET codigo_venta = ?
                 WHERE id_venta = ?`,
                [codigoVenta, idVenta]
            );

            for (const linea of lineas) {
                await conexion.query(
                    `INSERT INTO detalle_venta_accesorios
                        (id_venta, id_producto, cantidad,
                         precio_unitario, subtotal)
                     VALUES (?, ?, ?, ?, ?)`,
                    [
                        idVenta,
                        linea.idProducto,
                        linea.cantidad,
                        (linea.precioCentimos / 100).toFixed(2),
                        (linea.subtotalCentimos / 100).toFixed(2)
                    ]
                );
            }

            await conexion.commit();

            return res.status(201).json({
                mensaje: "Venta registrada correctamente",
                venta: {
                    idVenta,
                    codigoVenta,
                    idPropietario: propietario.id,
                    documentoComprobante: documento,
                    nombreComprobante: nombre,
                    tipoComprobante: tipoCalculado,
                    total,
                    estado: "PENDIENTE_PAGO"
                }
            });

        } catch (error) {
            if (conexion) await conexion.rollback();
            return manejarError(res, error);
        } finally {
            if (conexion) conexion.release();
        }
    });

    // GET /api/ventas
    router.get("/", async (req, res) => {
        try {
            const [ventas] = await pool.query(`
                SELECT
                    id_venta AS idVenta,
                    codigo_venta AS codigoVenta,
                    id_propietario AS idPropietario,
                    total,
                    estado,
                    comprobante_sunat AS comprobanteSunat,
                    estado_comprobante AS estadoComprobante,
                    fecha_venta AS fechaVenta
                FROM ventas_accesorios
                ORDER BY id_venta DESC
            `);

            return res.json(ventas);
        } catch (error) {
            return manejarError(res, error);
        }
    });

    // GET /api/ventas/:id
    router.get("/:id", async (req, res) => {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "ID de venta inválido"
            });
        }

        try {
            const [ventas] = await pool.query(
                `SELECT
                    id_venta AS idVenta,
                    codigo_venta AS codigoVenta,
                    id_propietario AS idPropietario,
                    total,
                    estado,
                    documento_comprobante AS documentoComprobante,
                    nombre_comprobante AS nombreComprobante,
                    tipo_comprobante AS tipoComprobante,
                    comprobante_sunat AS comprobanteSunat,
                    hash_cdr AS hashCdr,
                    subtotal,
                    igv,
                    estado_comprobante AS estadoComprobante,
                    mensaje_comprobante AS mensajeComprobante,
                    fecha_venta AS fechaVenta
                 FROM ventas_accesorios
                 WHERE id_venta = ?`,
                [id]
            );

            if (ventas.length === 0) {
                return res.status(404).json({
                    mensaje: "Venta no encontrada"
                });
            }

            const [detalles] = await pool.query(
                `SELECT
                    d.id_producto AS idProducto,
                    p.nombre,
                    d.cantidad,
                    d.precio_unitario AS precioUnitario,
                    d.subtotal
                 FROM detalle_venta_accesorios d
                 INNER JOIN productos_accesorios p
                    ON p.id_producto = d.id_producto
                 WHERE d.id_venta = ?`,
                [id]
            );

            return res.json({
                ...ventas[0],
                detalles
            });

        } catch (error) {
            return manejarError(res, error);
        }
    });

    // PATCH /api/ventas/:id/pagar
    router.patch("/:id/pagar", async (req, res) => {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "ID de venta inválido"
            });
        }

        let conexion;

        try {
            conexion = await pool.getConnection();
            await conexion.beginTransaction();

            const [ventas] = await conexion.query(
                `SELECT id_venta, codigo_venta, estado, documento_comprobante,
                        nombre_comprobante, tipo_comprobante, total,
                        comprobante_sunat, hash_cdr, subtotal, igv
                 FROM ventas_accesorios
                 WHERE id_venta = ?
                 FOR UPDATE`,
                [id]
            );

            if (ventas.length === 0) {
                const error = new Error("Venta no encontrada");
                error.status = 404;
                throw error;
            }

            if (ventas[0].estado !== "PENDIENTE_PAGO") {
                const error = new Error(
                    "La venta no está pendiente de pago"
                );
                error.status = 409;
                throw error;
            }

            const [detalles] = await conexion.query(
                `SELECT id_producto, cantidad
                 FROM detalle_venta_accesorios
                 WHERE id_venta = ?
                 ORDER BY id_producto`,
                [id]
            );

            if (detalles.length === 0) {
                const error = new Error("La venta no tiene productos");
                error.status = 409;
                throw error;
            }

            for (const detalle of detalles) {
                const [productos] = await conexion.query(
                    `SELECT nombre, stock, estado
                     FROM productos_accesorios
                     WHERE id_producto = ?
                     FOR UPDATE`,
                    [detalle.id_producto]
                );

                if (productos.length === 0) {
                    const error = new Error(
                        `No existe el producto ${detalle.id_producto}`
                    );
                    error.status = 409;
                    throw error;
                }

                const producto = productos[0];

                if (producto.estado !== "ACTIVO") {
                    const error = new Error(
                        `El producto ${producto.nombre} está inactivo`
                    );
                    error.status = 409;
                    throw error;
                }

                if (Number(producto.stock) < detalle.cantidad) {
                    const error = new Error(
                        `Stock insuficiente para ${producto.nombre}`
                    );
                    error.status = 409;
                    throw error;
                }

                await conexion.query(
                    `UPDATE productos_accesorios
                     SET stock = stock - ?
                     WHERE id_producto = ?`,
                    [detalle.cantidad, detalle.id_producto]
                );
            }

            await conexion.query(
                `UPDATE ventas_accesorios
                 SET estado = 'PAGADA'
                 WHERE id_venta = ?`,
                [id]
            );

            await conexion.commit();

            const venta = {
                idVenta: id,
                codigoVenta: ventas[0].codigo_venta,
                documentoComprobante: ventas[0].documento_comprobante,
                nombreComprobante: ventas[0].nombre_comprobante,
                tipoComprobante: ventas[0].tipo_comprobante,
                total: ventas[0].total,
                comprobanteSunat: ventas[0].comprobante_sunat,
                hashCdr: ventas[0].hash_cdr,
                subtotal: ventas[0].subtotal,
                igv: ventas[0].igv
            };

            try {
                const comprobante = await emitirYGuardarComprobante(pool, venta);
                return res.json({
                    mensaje: "Pago confirmado y comprobante aceptado por el simulador SUNAT",
                    idVenta: id,
                    estado: "PAGADA",
                    comprobante
                });
            } catch (error) {
                console.error("Pago confirmado; emisión SUNAT pendiente:", error.message);
                return res.status(202).json({
                    mensaje: "Pago confirmado. El comprobante quedó pendiente de emisión.",
                    idVenta: id,
                    estado: "PAGADA",
                    estadoComprobante: "PENDIENTE",
                    advertencia: error.message
                });
            }

        } catch (error) {
            if (conexion) await conexion.rollback();
            return manejarError(res, error);
        } finally {
            if (conexion) conexion.release();
        }
    });

    // POST /api/ventas/:id/comprobante
    // Reintenta la emisión solamente para una venta ya pagada.
    router.post("/:id/comprobante", async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID de venta inválido" });
        }

        try {
            const [ventas] = await pool.query(
                `SELECT id_venta AS idVenta, codigo_venta AS codigoVenta,
                        documento_comprobante AS documentoComprobante,
                        nombre_comprobante AS nombreComprobante,
                        tipo_comprobante AS tipoComprobante, total, estado,
                        comprobante_sunat AS comprobanteSunat, hash_cdr AS hashCdr,
                        subtotal, igv
                 FROM ventas_accesorios
                 WHERE id_venta = ?`,
                [id]
            );
            const venta = ventas[0];
            if (!venta) return res.status(404).json({ mensaje: "Venta no encontrada" });
            if (venta.estado !== "PAGADA") {
                return res.status(409).json({
                    mensaje: "Solo se emite comprobante para ventas pagadas"
                });
            }

            const comprobante = await emitirYGuardarComprobante(pool, venta);
            return res.json({
                mensaje: "Comprobante aceptado por el simulador SUNAT",
                idVenta: id,
                comprobante
            });
        } catch (error) {
            return manejarError(res, error);
        }
    });

    // PATCH /api/ventas/:id/cancelar
    router.patch("/:id/cancelar", async (req, res) => {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "ID de venta inválido"
            });
        }

        let conexion;

        try {
            conexion = await pool.getConnection();
            await conexion.beginTransaction();

            const [ventas] = await conexion.query(
                `SELECT id_venta, estado
                 FROM ventas_accesorios
                 WHERE id_venta = ?
                 FOR UPDATE`,
                [id]
            );

            if (ventas.length === 0) {
                const error = new Error("Venta no encontrada");
                error.status = 404;
                throw error;
            }

            const estado = ventas[0].estado;

            if (estado === "CANCELADA") {
                const error = new Error("La venta ya está cancelada");
                error.status = 409;
                throw error;
            }

            if (estado === "PAGADA") {
                const [detalles] = await conexion.query(
                    `SELECT id_producto, cantidad
                     FROM detalle_venta_accesorios
                     WHERE id_venta = ?
                     ORDER BY id_producto`,
                    [id]
                );

                for (const detalle of detalles) {
                    await conexion.query(
                        `UPDATE productos_accesorios
                         SET stock = stock + ?
                         WHERE id_producto = ?`,
                        [detalle.cantidad, detalle.id_producto]
                    );
                }
            }

            await conexion.query(
                `UPDATE ventas_accesorios
                 SET estado = 'CANCELADA'
                 WHERE id_venta = ?`,
                [id]
            );

            await conexion.commit();

            return res.json({
                mensaje: "Venta cancelada correctamente",
                idVenta: id,
                estado: "CANCELADA"
            });

        } catch (error) {
            if (conexion) await conexion.rollback();
            return manejarError(res, error);
        } finally {
            if (conexion) conexion.release();
        }
    });

    return router;
};
