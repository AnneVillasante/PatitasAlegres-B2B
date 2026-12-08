const express = require("express");
const cors = require("cors");
const xml2js = require("xml2js");
const path = require("path");
const fs = require("fs");

const app = express();
const corsAllowedOrigins = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || "http://localhost:8085,http://127.0.0.1:8085")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || corsAllowedOrigins.has(origin));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "SOAPAction", "Accept"],
  maxAge: 600
}));
app.use(express.json());
app.use(express.text({ type: ["text/xml", "application/xml", "application/soap+xml"] }));

const padron = {
  "71234567": { dni: "71234567", nombres: "SUEMY ANNE KATRINA", apellidoPaterno: "VILLASANTE", apellidoMaterno: "VILLASANTE", estado: "ACTIVO", ubigeo: "040101" },
  "72345678": { dni: "72345678", nombres: "ANA MARIA", apellidoPaterno: "VILLASANTE", apellidoMaterno: "VILLASANTE", estado: "ACTIVO", ubigeo: "040101" },
  "45678912": { dni: "45678912", nombres: "CARLOS ALBERTO", apellidoPaterno: "MENDOZA", apellidoMaterno: "QUISPE", estado: "ACTIVO", ubigeo: "040109" },
  "12345678": { dni: "12345678", nombres: "MARIA FERNANDA", apellidoPaterno: "TORRES", apellidoMaterno: "LOPEZ", estado: "ACTIVO", ubigeo: "150101" },
  "87654321": { dni: "87654321", nombres: "LUCIA FERNANDA", apellidoPaterno: "GOMEZ", apellidoMaterno: "CRUZ", estado: "ACTIVO", ubigeo: "150101" },
  "00000000": { dni: "00000000", nombres: "CIUDADANO", apellidoPaterno: "OBSERVADO", apellidoMaterno: "PRUEBA", estado: "RESTRINGIDO", ubigeo: "000000" },
  "73043321": { dni: "73043321", nombres: "ANA GABRIELA", apellidoPaterno: "VILLASANTE", apellidoMaterno: "MAMANI", estado: "ACTIVO", ubigeo: "040101" },
  "72960013": { dni: "72960013", nombres: "LUIS FERNANDO", apellidoPaterno: "TORRES", apellidoMaterno: "PAREDES", estado: "ACTIVO", ubigeo: "040102" },
  "41890838": { dni: "41890838", nombres: "VALERIA SOFIA", apellidoPaterno: "HUAMAN", apellidoMaterno: "ZEGARRA", estado: "ACTIVO", ubigeo: "040103" },
  "47379402": { dni: "47379402", nombres: "JUAN DIEGO", apellidoPaterno: "RODRIGUEZ", apellidoMaterno: "VALDIVIA", estado: "ACTIVO", ubigeo: "040104" },
  "47542351": { dni: "47542351", nombres: "ANA LUCIA", apellidoPaterno: "PAREDES", apellidoMaterno: "DIAZ", estado: "ACTIVO", ubigeo: "040107" },
  "72615594": { dni: "72615594", nombres: "LUIS MIGUEL", apellidoPaterno: "CASTILLO", apellidoMaterno: "VILLASANTE", estado: "ACTIVO", ubigeo: "040109" },
  "71781618": { dni: "71781618", nombres: "CAMILA ANDREA", apellidoPaterno: "CORNEJO", apellidoMaterno: "FLORES", estado: "ACTIVO", ubigeo: "040110" },
  "43959310": { dni: "43959310", nombres: "JOSE ANTONIO", apellidoPaterno: "APAZA", apellidoMaterno: "SALAZAR", estado: "ACTIVO", ubigeo: "040112" },
  "41413164": { dni: "41413164", nombres: "DANIELA PAOLA", apellidoPaterno: "ALVAREZ", apellidoMaterno: "APAZA", estado: "ACTIVO", ubigeo: "040116" },
  "48525534": { dni: "48525534", nombres: "PEDRO PABLO", apellidoPaterno: "CARPIO", apellidoMaterno: "BEGAZO", estado: "ACTIVO", ubigeo: "040117" },
  "72928327": { dni: "72928327", nombres: "CLAUDIA PATRICIA", apellidoPaterno: "BUSTAMANTE", apellidoMaterno: "ORTEGA", estado: "ACTIVO", ubigeo: "040122" },
  "46483503": { dni: "46483503", nombres: "MIGUEL ANGEL", apellidoPaterno: "DIAZ", apellidoMaterno: "QUISPE", estado: "ACTIVO", ubigeo: "040126" },
  "71564139": { dni: "71564139", nombres: "ROSA MARIA", apellidoPaterno: "SILVA", apellidoMaterno: "RODRIGUEZ", estado: "ACTIVO", ubigeo: "040129" },
  "44376724": { dni: "44376724", nombres: "JORGE LUIS", apellidoPaterno: "NUÑEZ", apellidoMaterno: "VARGAS", estado: "ACTIVO", ubigeo: "150101" },
  "74388496": { dni: "74388496", nombres: "CARMEN ELENA", apellidoPaterno: "QUISPE", apellidoMaterno: "TICONA", estado: "ACTIVO", ubigeo: "150131" },
  "46532871": { dni: "46532871", nombres: "DIEGO ARMANDO", apellidoPaterno: "MAMANI", apellidoMaterno: "BUSTAMANTE", estado: "ACTIVO", ubigeo: "150122" },
  "71122691": { dni: "71122691", nombres: "LUCIA FERNANDA", apellidoPaterno: "GARCIA", apellidoMaterno: "SOTO", estado: "ACTIVO", ubigeo: "150130" },
  "46697848": { dni: "46697848", nombres: "ANDRES FELIPE", apellidoPaterno: "CONDORI", apellidoMaterno: "LOPEZ", estado: "ACTIVO", ubigeo: "150140" },
  "70184514": { dni: "70184514", nombres: "SOFIA ALEJANDRA", apellidoPaterno: "SALAZAR", apellidoMaterno: "CONDORI", estado: "ACTIVO", ubigeo: "040101" },
  "47270482": { dni: "47270482", nombres: "FERNANDO JOSE", apellidoPaterno: "RAMOS", apellidoMaterno: "CORNEJO", estado: "ACTIVO", ubigeo: "040102" },
  "73489325": { dni: "73489325", nombres: "PAOLA ANDREA", apellidoPaterno: "GUTIERREZ", apellidoMaterno: "FERNANDEZ", estado: "ACTIVO", ubigeo: "040103" },
  "75880957": { dni: "75880957", nombres: "RICARDO MANUEL", apellidoPaterno: "TICONA", apellidoMaterno: "ROJAS", estado: "ACTIVO", ubigeo: "040104" },
  "70154303": { dni: "70154303", nombres: "GABRIELA", apellidoPaterno: "VALDIVIA", apellidoMaterno: "NUÑEZ", estado: "ACTIVO", ubigeo: "040107" },
  "72171822": { dni: "72171822", nombres: "RODRIGO ALEJANDRO", apellidoPaterno: "PORTUGAL", apellidoMaterno: "HUAMAN", estado: "ACTIVO", ubigeo: "040109" },
  "29824896": { dni: "29824896", nombres: "NATALIA", apellidoPaterno: "ROJAS", apellidoMaterno: "DELGADO", estado: "ACTIVO", ubigeo: "040110" },
  "40834657": { dni: "40834657", nombres: "SEBASTIAN", apellidoPaterno: "ORTEGA", apellidoMaterno: "GUTIERREZ", estado: "ACTIVO", ubigeo: "040112" },
  "48133150": { dni: "48133150", nombres: "FIORELLA", apellidoPaterno: "CRUZ", apellidoMaterno: "CARPIO", estado: "ACTIVO", ubigeo: "040116" },
  "41930103": { dni: "41930103", nombres: "DANIEL EDUARDO", apellidoPaterno: "MENDOZA", apellidoMaterno: "MORALES", estado: "ACTIVO", ubigeo: "040117" },
  "72051834": { dni: "72051834", nombres: "MILAGROS", apellidoPaterno: "LOPEZ", apellidoMaterno: "MENDOZA", estado: "ACTIVO", ubigeo: "040122" },
  "29382997": { dni: "29382997", nombres: "CHRISTIAN DAVID", apellidoPaterno: "FLORES", apellidoMaterno: "GARCIA", estado: "ACTIVO", ubigeo: "040126" },
  "41763116": { dni: "41763116", nombres: "JESSICA", apellidoPaterno: "CHAVEZ", apellidoMaterno: "CASTILLO", estado: "ACTIVO", ubigeo: "040129" },
  "45667010": { dni: "45667010", nombres: "MARCO ANTONIO", apellidoPaterno: "DELGADO", apellidoMaterno: "CCAMA", estado: "ACTIVO", ubigeo: "150101" },
  "46513338": { dni: "46513338", nombres: "KAREN LISSETH", apellidoPaterno: "VARGAS", apellidoMaterno: "PORTUGAL", estado: "ACTIVO", ubigeo: "150131" },
  "48262473": { dni: "48262473", nombres: "OSCAR ENRIQUE", apellidoPaterno: "ZEGARRA", apellidoMaterno: "SILVA", estado: "ACTIVO", ubigeo: "150122" },
  "72781080": { dni: "72781080", nombres: "BRENDA", apellidoPaterno: "CCAMA", apellidoMaterno: "TORRES", estado: "ACTIVO", ubigeo: "150130" },
  "72326773": { dni: "72326773", nombres: "HECTOR RAUL", apellidoPaterno: "FERNANDEZ", apellidoMaterno: "CHAVEZ", estado: "ACTIVO", ubigeo: "150140" },
  "46026064": { dni: "46026064", nombres: "XIMENA", apellidoPaterno: "BEGAZO", apellidoMaterno: "RAMOS", estado: "ACTIVO", ubigeo: "040101" },
  "48468723": { dni: "48468723", nombres: "VICTOR HUGO", apellidoPaterno: "LUNA", apellidoMaterno: "ALVAREZ", estado: "ACTIVO", ubigeo: "040102" },
  "43309805": { dni: "43309805", nombres: "ARIANA", apellidoPaterno: "MORALES", apellidoMaterno: "LUNA", estado: "ACTIVO", ubigeo: "040103" },
  "71097882": { dni: "71097882", nombres: "RENZO GABRIEL", apellidoPaterno: "SOTO", apellidoMaterno: "CRUZ", estado: "ACTIVO", ubigeo: "040104" },
  "71812191": { dni: "71812191", nombres: "STEFANY", apellidoPaterno: "VILLASANTE", apellidoMaterno: "MAMANI", estado: "ACTIVO", ubigeo: "040107" },
  "41619399": { dni: "41619399", nombres: "KEVIN ALEXANDER", apellidoPaterno: "TORRES", apellidoMaterno: "PAREDES", estado: "ACTIVO", ubigeo: "040109" },
  "71916998": { dni: "71916998", nombres: "MELISSA", apellidoPaterno: "HUAMAN", apellidoMaterno: "ZEGARRA", estado: "ACTIVO", ubigeo: "040110" },
  "44435346": { dni: "44435346", nombres: "BRYAN STEVEN", apellidoPaterno: "RODRIGUEZ", apellidoMaterno: "VALDIVIA", estado: "ACTIVO", ubigeo: "040112" },
  "74475107": { dni: "74475107", nombres: "KATHERINE", apellidoPaterno: "PAREDES", apellidoMaterno: "DIAZ", estado: "RESTRINGIDO", ubigeo: "040116" },
  "73183842": { dni: "73183842", nombres: "JEAN PIERRE", apellidoPaterno: "CASTILLO", apellidoMaterno: "VILLASANTE", estado: "FALLECIDO", ubigeo: "040117" }
};

const archivoCiudadanos = path.resolve(
  process.env.RENIEC_DATA_FILE || path.join(__dirname, "data", "ciudadanos.json")
);

function cargarCiudadanos() {
  if (!fs.existsSync(archivoCiudadanos)) return [];
  const ciudadanos = JSON.parse(fs.readFileSync(archivoCiudadanos, "utf8"));
  if (!Array.isArray(ciudadanos) || ciudadanos.some(persona =>
    !persona || typeof persona.dni !== "string" || !/^\d{8}$/.test(persona.dni)
  )) {
    throw new Error(`El archivo de ciudadanos RENIEC no contiene una lista válida: ${archivoCiudadanos}`);
  }
  return ciudadanos;
}

const ciudadanosNuevos = cargarCiudadanos();
for (const persona of ciudadanosNuevos) padron[persona.dni] = persona;

function representarPersona(persona) {
  return {
    dni: persona.dni,
    nombres: persona.nombres || "",
    apellidoPaterno: persona.apellidoPaterno || "",
    apellidoMaterno: persona.apellidoMaterno || "",
    apellidos: [persona.apellidoPaterno, persona.apellidoMaterno].filter(Boolean).join(" "),
    fechaNacimiento: persona.fechaNacimiento || "",
    direccion: persona.direccion || "",
    ubigeo: persona.ubigeo || "",
    estadoCivil: persona.estadoCivil || "",
    estado: persona.estado || "ACTIVO",
    fuente: "SIMULACION LOCAL - NO OFICIAL"
  };
}

function persistirCiudadanos() {
  const directorio = path.dirname(archivoCiudadanos);
  const temporal = `${archivoCiudadanos}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(directorio, { recursive: true });
    fs.writeFileSync(temporal, JSON.stringify(ciudadanosNuevos, null, 2), "utf8");
    fs.renameSync(temporal, archivoCiudadanos);
  } catch (error) {
    try { if (fs.existsSync(temporal)) fs.unlinkSync(temporal); } catch (_cleanupError) { /* conservar error original */ }
    throw error;
  }
}

function findValue(value, localName) {
  if (!value || typeof value !== "object") return undefined;
  for (const [key, child] of Object.entries(value)) {
    if (key.split(":").pop() === localName) {
      return typeof child === "object" && child._ !== undefined ? String(child._).trim() : String(child).trim();
    }
    const found = findValue(child, localName);
    if (found !== undefined) return found;
  }
  return undefined;
}

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[char]));
}

app.get("/health", (_req, res) => res.json({ service: "pseudo-reniec", status: "UP", registros:Object.keys(padron).length }));

app.get("/api/reniec/dni", (_req, res) => res.json({
  total: Object.keys(padron).length,
  documentos: Object.values(padron).map(representarPersona)
}));

app.get("/api/reniec/dni/:dni", (req, res) => {
  if (!/^\d{8}$/.test(req.params.dni)) {
    return res.status(400).json({ encontrado: false, codigoRespuesta: "400", mensaje: "DNI inválido: debe contener 8 dígitos" });
  }
  const persona = padron[req.params.dni];
  if (!persona) return res.status(404).json({ encontrado: false, codigoRespuesta: "404", mensaje: "Ciudadano no encontrado en RENIEC" });
  res.json({ encontrado: true, codigoRespuesta: "200", datos: representarPersona(persona) });
});

app.post("/api/reniec/consultar", (req, res) => {
  const dni = String((req.body || {}).dni || "").trim();
  if (!/^\d{8}$/.test(dni)) {
    return res.status(400).json({ encontrado: false, codigoRespuesta: "400", mensaje: "DNI inválido: debe contener 8 dígitos" });
  }

  const persona = padron[dni];
  if (!persona) {
    return res.status(404).json({ encontrado: false, codigoRespuesta: "404", mensaje: "Ciudadano no encontrado en RENIEC" });
  }
  return res.json({ encontrado: true, codigoRespuesta: "200", data: representarPersona(persona) });
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get(["/api/reniec/ciudadanos", "/api/reniec/personas"], (_req, res) => {
  res.json(Object.values(padron).map(representarPersona));
});

app.post(["/api/reniec/ciudadanos", "/api/reniec/personas"], (req, res) => {
  const { dni, nombres, apellidoPaterno, apellidoMaterno, fechaNacimiento, direccion, ubigeo, estadoCivil, estado } = req.body || {};
  if (typeof dni !== "string" || !/^\d{8}$/.test(dni) || typeof nombres !== "string" || !nombres.trim()) {
    return res.status(400).json({ error: "El DNI (8 dígitos) y los nombres son obligatorios." });
  }
  if (padron[dni]) {
    return res.status(409).json({ error: `El DNI ${dni} ya existe en RENIEC.` });
  }

  const nuevoRegistro = {
    dni,
    nombres: nombres.trim().toUpperCase(),
    apellidoPaterno: typeof apellidoPaterno === "string" ? apellidoPaterno.trim().toUpperCase() : "",
    apellidoMaterno: typeof apellidoMaterno === "string" ? apellidoMaterno.trim().toUpperCase() : "",
    fechaNacimiento: typeof fechaNacimiento === "string" ? fechaNacimiento.trim() : "",
    direccion: typeof direccion === "string" ? direccion.trim() : "",
    ubigeo: typeof ubigeo === "string" && /^\d{6}$/.test(ubigeo) ? ubigeo : "",
    estadoCivil: typeof estadoCivil === "string" ? estadoCivil.trim().toUpperCase() : "",
    estado: typeof estado === "string" && estado.trim() ? estado.trim().toUpperCase() : "ACTIVO"
  };
  try {
    ciudadanosNuevos.push(nuevoRegistro);
    persistirCiudadanos();
    padron[dni] = nuevoRegistro;
  } catch (error) {
    ciudadanosNuevos.pop();
    return res.status(500).json({ error: `No se pudo persistir el ciudadano: ${error.message}` });
  }

  res.status(201).json({ mensaje: "Ciudadano registrado correctamente", data: representarPersona(nuevoRegistro) });
});

app.post("/ws/reniec", async (req, res) => {
  try {
    const parsed = await xml2js.parseStringPromise(req.body, { explicitArray: false, ignoreAttrs: true });
    const dni = findValue(parsed, "dni");

    res.set("Content-Type", "text/xml; charset=utf-8");
    if (!/^\d{8}$/.test(dni || "")) {
      return res.status(400).send('<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ren="http://clinica.com/reniec"><soapenv:Body><ren:consultarDniResponse><ren:codigoRespuesta>400</ren:codigoRespuesta><ren:encontrado>false</ren:encontrado><ren:mensaje>DNI invalido: debe contener 8 digitos</ren:mensaje></ren:consultarDniResponse></soapenv:Body></soapenv:Envelope>');
    }

    const persona = padron[dni];
    if (!persona) {
      return res.status(404).send(`<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ren="http://clinica.com/reniec"><soapenv:Body><ren:consultarDniResponse><ren:codigoRespuesta>404</ren:codigoRespuesta><ren:encontrado>false</ren:encontrado><ren:mensaje>Ciudadano no encontrado en RENIEC: ${escapeXml(dni)}</ren:mensaje></ren:consultarDniResponse></soapenv:Body></soapenv:Envelope>`);
    }

    const identidad = representarPersona(persona);
    res.status(200).send(`<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ren="http://clinica.com/reniec"><soapenv:Body><ren:consultarDniResponse><ren:codigoRespuesta>200</ren:codigoRespuesta><ren:encontrado>true</ren:encontrado><ren:dni>${identidad.dni}</ren:dni><ren:nombres>${escapeXml(identidad.nombres)}</ren:nombres><ren:apellidoPaterno>${escapeXml(identidad.apellidoPaterno)}</ren:apellidoPaterno><ren:apellidoMaterno>${escapeXml(identidad.apellidoMaterno)}</ren:apellidoMaterno><ren:apellidos>${escapeXml(identidad.apellidos)}</ren:apellidos><ren:fechaNacimiento>${escapeXml(identidad.fechaNacimiento)}</ren:fechaNacimiento><ren:direccion>${escapeXml(identidad.direccion)}</ren:direccion><ren:ubigeo>${escapeXml(identidad.ubigeo)}</ren:ubigeo><ren:estadoCivil>${escapeXml(identidad.estadoCivil)}</ren:estadoCivil><ren:estado>${escapeXml(identidad.estado)}</ren:estado><ren:fuente>${escapeXml(identidad.fuente)}</ren:fuente></ren:consultarDniResponse></soapenv:Body></soapenv:Envelope>`);
  } catch (error) {
    res.status(400).type("xml").send(`<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ren="http://clinica.com/reniec"><soapenv:Body><soapenv:Fault><faultcode>soapenv:Client</faultcode><faultstring>Error procesando XML en PseudoRENIEC: ${escapeXml(error.message)}</faultstring></soapenv:Fault></soapenv:Body></soapenv:Envelope>`);
  }
});

const port = Number(process.env.PORT || 9001);
if (require.main === module) {
  app.listen(port, "0.0.0.0", () => console.log(`[PseudoRENIEC] http://0.0.0.0:${port}`));
}

module.exports = app;
