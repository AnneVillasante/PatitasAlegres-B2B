const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { after, before, test } = require("node:test");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pseudo-sunat-"));
const receiptsFile = path.join(directory, "comprobantes.json");
let port;
let processHandle;
let startupError;
let processOutput = "";

async function unusedPort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port: selected } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return selected;
}

async function startService() {
  processHandle = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT: String(port), RECEIPTS_FILE: receiptsFile },
    stdio: ["ignore", "pipe", "pipe"]
  });
  processOutput = "";
  startupError = undefined;
  processHandle.stdout.on("data", (chunk) => { processOutput += chunk.toString(); });
  processHandle.stderr.on("data", (chunk) => { processOutput += chunk.toString(); });
  processHandle.once("error", (error) => { startupError = error; });
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (startupError) throw startupError;
    if (processHandle.exitCode !== null) throw new Error(`PseudoSUNAT terminó con código ${processHandle.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) return;
    } catch (_error) { /* esperar inicio del servidor */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`PseudoSUNAT no inició dentro del tiempo esperado. Salida: ${processOutput}`);
}

async function stopService() {
  if (!processHandle || processHandle.exitCode !== null) return;
  const child = processHandle;
  await new Promise((resolve) => {
    child.once("exit", resolve);
    child.kill();
  });
  processHandle = undefined;
}

before(async () => {
  port = await unusedPort();
  await startService();
});

after(async () => {
  await stopService();
  fs.rmSync(directory, { recursive: true, force: true });
});

test("rechaza ventas inválidas y persiste las emitidas antes de aceptarlas", async () => {
  const base = `http://127.0.0.1:${port}`;
  let response = await fetch(`${base}/api/sunat/comprobante`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tipo: "NOTA", documentoCliente: "12345678", cliente: "Cliente", total: 10 })
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).aceptado, false);

  response = await fetch(`${base}/api/sunat/comprobantes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tipoComprobante: "BOLETA", items: [{ precio: 10, cantidad: 0 }] })
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).aceptado, false);

  response = await fetch(`${base}/api/sunat/comprobantes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tipoComprobante: "BOLETA", items: [{ precio: 10.5, cantidad: 2 }], clienteDoc: "12345678", clienteNombre: "Cliente Demo" })
  });
  assert.equal(response.status, 201);
  const receipt = await response.json();
  assert.equal(receipt.aceptado, true);
  assert.match(receipt.comprobante, /^B001-\d{8}$/);
  assert.equal(fs.existsSync(receiptsFile), true);

  response = await fetch(`${base}/api/sunat/comprobantes?comprobante=${encodeURIComponent(receipt.comprobante)}`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.comprobante, receipt.comprobante);
  const [serie, numero] = receipt.comprobante.split("-");
  response = await fetch(`${base}/api/sunat/comprobantes/${serie}/${numero}`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.comprobante, receipt.comprobante);
  assert.equal((await (await fetch(`${base}/api/sunat/comprobantes`)).json()).length, 1);
});

test("recupera comprobantes tras reinicio y admite la entrada SOAP del WSDL/WSO2", async () => {
  await stopService();
  await startService();
  const base = `http://127.0.0.1:${port}`;
  const existing = JSON.parse(fs.readFileSync(receiptsFile, "utf8"))[0];
  let response = await fetch(`${base}/api/sunat/comprobantes?comprobante=${encodeURIComponent(existing.comprobante)}`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.comprobante, existing.comprobante);

  const soap = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:sun="http://clinica.com/sunat"><soapenv:Body><sun:EmitirComprobanteRequest><sun:tipo>FACTURA</sun:tipo><sun:total>23.60</sun:total><sun:dni>20123456789</sun:dni><sun:clienteNombre>Cliente SOAP</sun:clienteNombre><sun:codigoVenta>venta-4321</sun:codigoVenta></sun:EmitirComprobanteRequest></soapenv:Body></soapenv:Envelope>`;
  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: soap
  });
  assert.equal(response.status, 201);
  const xml = await response.text();
  assert.match(xml, /<sun:aceptado>true<\/sun:aceptado>/);
  assert.match(xml, /<sun:codigoVenta>venta-4321<\/sun:codigoVenta>/);
  assert.match(xml, /F001-00000001/);
  assert.equal(JSON.parse(fs.readFileSync(receiptsFile, "utf8")).length, 2);

  const lookup = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:sun="http://clinica.com/sunat"><soapenv:Body><sun:consultarComprobanteRequest><sun:serie>F001</sun:serie><sun:numero>00000001</sun:numero></sun:consultarComprobanteRequest></soapenv:Body></soapenv:Envelope>`;
  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: lookup
  });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<sun:encontrado>true<\/sun:encontrado>/);

  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: soap
  });
  assert.equal(response.status, 201);
  assert.equal(await response.text(), xml);
  assert.equal(JSON.parse(fs.readFileSync(receiptsFile, "utf8")).length, 2);

  const mismatchedDocument = soap.replace("<sun:tipo>FACTURA</sun:tipo>", "<sun:tipo>BOLETA</sun:tipo>");
  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: mismatchedDocument
  });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /DNI de 8 dígitos para boleta/);
  assert.equal(JSON.parse(fs.readFileSync(receiptsFile, "utf8")).length, 2);

  const inactiveRuc = soap.replace("<sun:dni>20123456789</sun:dni>", "<sun:dni>10439593101</sun:dni>");
  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: inactiveRuc
  });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /ACTIVO y HABIDO/);
  assert.equal(JSON.parse(fs.readFileSync(receiptsFile, "utf8")).length, 2);

  await stopService();
  await startService();
  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: soap
  });
  assert.equal(response.status, 201);
  assert.equal(await response.text(), xml);
  assert.equal(JSON.parse(fs.readFileSync(receiptsFile, "utf8")).length, 2);

  const reusedKeyWithDifferentSale = soap.replace("<sun:total>23.60</sun:total>", "<sun:total>24.60</sun:total>");
  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: reusedKeyWithDifferentSale
  });
  assert.equal(response.status, 409);
  assert.match(await response.text(), /codigoVenta ya fue usado con datos distintos/);
  assert.equal(JSON.parse(fs.readFileSync(receiptsFile, "utf8")).length, 2);

  const invalidSoap = soap.replace("<sun:total>23.60</sun:total>", "<sun:total>0</sun:total>");
  response = await fetch(`${base}/ws/sunat`, {
    method: "POST",
    headers: { "content-type": "text/xml" },
    body: invalidSoap
  });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /soapenv:Fault/);
  assert.equal(JSON.parse(fs.readFileSync(receiptsFile, "utf8")).length, 2);
});
