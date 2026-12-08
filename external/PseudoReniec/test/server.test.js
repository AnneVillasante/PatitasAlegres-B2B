const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pseudo-reniec-"));
const dataFile = path.join(directory, "ciudadanos.json");
let port;
let server;

async function startService() {
  process.env.RENIEC_DATA_FILE = dataFile;
  const serverPath = path.join(__dirname, "..", "server.js");
  delete require.cache[require.resolve(serverPath)];
  const app = require(serverPath);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  port = server.address().port;
}

async function stopService() {
  if (!server) return;
  const currentServer = server;
  server = undefined;
  await new Promise((resolve, reject) => {
    currentServer.close((error) => error ? reject(error) : resolve());
  });
}

before(async () => {
  await startService();
});

after(async () => {
  await stopService();
  fs.rmSync(directory, { recursive: true, force: true });
});

test("expone el padrón, valida DNI en REST y devuelve identidad SOAP", async () => {
  const base = `http://127.0.0.1:${port}`;
  let response = await fetch(`${base}/api/reniec/ciudadanos`);
  assert.equal(response.status, 200);
  const citizens = await response.json();
  assert.ok(citizens.length >= 50);
  assert.ok(citizens.some((person) => person.dni === "72345678"));
  assert.ok(citizens.every((person) => /^\d{8}$/.test(person.dni)));

  response = await fetch(`${base}/api/reniec/consultar`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dni: "12345678" })
  });
  assert.equal(response.status, 200);
  const identity = await response.json();
  assert.equal(identity.codigoRespuesta, "200");
  assert.equal(identity.data.nombres, "MARIA FERNANDA");

  response = await fetch(`${base}/api/reniec/consultar`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dni: "123" })
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).codigoRespuesta, "400");

  response = await fetch(`${base}/api/reniec/consultar`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dni: "99999999" })
  });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).codigoRespuesta, "404");

  const soap = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ren="http://clinica.com/reniec"><soapenv:Body><ren:consultarDniRequest><ren:dni>12345678</ren:dni></ren:consultarDniRequest></soapenv:Body></soapenv:Envelope>`;
  response = await fetch(`${base}/ws/reniec`, {
    method: "POST",
    headers: { "content-type": "text/xml", "soapaction": "urn:consultarDni" },
    body: soap
  });
  assert.equal(response.status, 200);
  const xml = await response.text();
  assert.match(xml, /<ren:codigoRespuesta>200<\/ren:codigoRespuesta>/);
  assert.match(xml, /<ren:apellidoPaterno>TORRES<\/ren:apellidoPaterno>/);
  assert.match(xml, /<ren:direccion>/);
  assert.match(xml, /<ren:estadoCivil>/);
});

test("permite CORS del frontend para REST y el preflight SOAP sin abrir otros origenes", async () => {
  const base = `http://127.0.0.1:${port}`;
  let response = await fetch(`${base}/api/reniec/dni/12345678`, {
    headers: { origin: "http://localhost:8085" }
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:8085");

  response = await fetch(`${base}/ws/reniec`, {
    method: "OPTIONS",
    headers: {
      origin: "http://localhost:8085",
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type,soapaction,accept"
    }
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:8085");
  assert.match(response.headers.get("access-control-allow-headers"), /soapaction/i);
  assert.match(response.headers.get("access-control-allow-methods"), /POST/);

  response = await fetch(`${base}/ws/reniec`, {
    method: "OPTIONS",
    headers: {
      origin: "https://untrusted.example",
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type,soapaction"
    }
  });

  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("persiste altas del portal y rechaza DNIs inválidos o duplicados", async () => {
  let base = `http://127.0.0.1:${port}`;
  const citizen = {
    dni: "87654322",
    nombres: "CIUDADANO NUEVO",
    apellidoPaterno: "PRUEBA",
    apellidoMaterno: "RENIEC",
    direccion: "AREQUIPA",
    ubigeo: "040101",
    estadoCivil: "SOLTERO"
  };
  let response = await fetch(`${base}/api/reniec/ciudadanos`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(citizen)
  });
  assert.equal(response.status, 201);
  assert.equal(fs.existsSync(dataFile), true);

  response = await fetch(`${base}/api/reniec/ciudadanos`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(citizen)
  });
  assert.equal(response.status, 409);

  await stopService();
  await startService();
  base = `http://127.0.0.1:${port}`;
  response = await fetch(`${base}/api/reniec/consultar`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dni: citizen.dni })
  });
  assert.equal(response.status, 200);
  const persisted = await response.json();
  assert.equal(persisted.data.apellidoMaterno, "RENIEC");
});
