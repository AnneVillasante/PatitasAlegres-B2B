package com.clinica.farmacia.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.w3c.dom.Document;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.StringReader;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class EsbClient {

    @Value("${esb.url}")
    private String esbUrl;

    private final RestTemplate restTemplate;

    public EsbClient(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    public String enviar(String proxyName, String xmlPayload, String soapAction) {
        String url = esbUrl.replaceAll("/$", "") + "/" + proxyName;
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_XML);
        headers.set("SOAPAction", soapAction);

        try {
            ResponseEntity<String> response = restTemplate.exchange(
                    url,
                    HttpMethod.POST,
                    new HttpEntity<>(xmlPayload, headers),
                    String.class
            );
            return response.getBody() == null ? "" : response.getBody();
        } catch (Exception e) {
            throw new RuntimeException("Error al comunicarse con el ESB (" + proxyName + "): " + e.getMessage(), e);
        }
    }

    public Map<String, String> emitirComprobante(
            String codigoVenta,
            String tipo,
            String documentoCliente,
            String clienteNombre,
            BigDecimal total) {
        String solicitud = """
                <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:sun="http://clinica.com/sunat">
                  <soapenv:Header/>
                  <soapenv:Body>
                    <sun:EmitirComprobanteRequest>
                      <sun:tipo>%s</sun:tipo>
                      <sun:total>%s</sun:total>
                      <sun:dni>%s</sun:dni>
                      <sun:clienteNombre>%s</sun:clienteNombre>
                      <sun:codigoVenta>%s</sun:codigoVenta>
                    </sun:EmitirComprobanteRequest>
                  </soapenv:Body>
                </soapenv:Envelope>
                """.formatted(
                escaparXml(tipo),
                total.toPlainString(),
                escaparXml(documentoCliente),
                escaparXml(clienteNombre),
                escaparXml(codigoVenta));

        String respuesta = enviar("SunatProxy", solicitud, "urn:EmitirComprobante");
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setNamespaceAware(true);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            Document documento = factory.newDocumentBuilder()
                    .parse(new InputSource(new StringReader(respuesta)));

            String aceptado = valorXml(documento, "aceptado");
            String comprobante = valorXml(documento, "comprobante");
            String hashCdr = valorXml(documento, "hashCdr");
            String mensaje = valorXml(documento, "mensaje");
            if (!"true".equalsIgnoreCase(aceptado)
                    || comprobante.isBlank()
                    || hashCdr.isBlank()) {
                String fault = valorXml(documento, "faultstring");
                throw new IllegalStateException(
                        fault.isBlank() ? mensaje : fault);
            }

            Map<String, String> resultado = new LinkedHashMap<>();
            resultado.put("comprobante", comprobante);
            resultado.put("hashCdr", hashCdr);
            resultado.put("subtotal", valorXml(documento, "subtotal"));
            resultado.put("igv", valorXml(documento, "igv"));
            resultado.put("total", valorXml(documento, "total"));
            resultado.put("mensaje", mensaje);
            return resultado;
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException(
                    "SunatProxy devolvió una respuesta XML inválida", e);
        }
    }

    private String escaparXml(String valor) {
        return valor.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }

    private String valorXml(Document documento, String nombre) {
        NodeList elementos = documento.getElementsByTagNameNS("*", nombre);
        if (elementos.getLength() == 0) {
            return "";
        }
        return elementos.item(0).getTextContent().trim();
    }
}
