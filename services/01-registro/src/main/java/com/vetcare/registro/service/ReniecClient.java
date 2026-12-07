package com.vetcare.registro.service;

import java.io.IOException;
import java.io.StringReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;

@Component
public class ReniecClient {

    private final HttpClient httpClient = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(4))
        .build();

    @Value("${reniec.esb-url:http://localhost:8290/services/ReniecProxy}")
    private String endpoint;

    public void validarDni(String dni) {
        if (dni == null || !dni.matches("\\d{8}")) {
            throw new IllegalArgumentException("El DNI debe contener exactamente 8 dígitos.");
        }

        String soap = """
            <?xml version="1.0" encoding="UTF-8"?>
            <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ren="http://clinica.com/reniec">
              <soapenv:Header/>
              <soapenv:Body><ren:consultarDniRequest><ren:dni>%s</ren:dni></ren:consultarDniRequest></soapenv:Body>
            </soapenv:Envelope>
            """.formatted(dni);

        HttpRequest request = HttpRequest.newBuilder(URI.create(endpoint))
            .timeout(Duration.ofSeconds(8))
            .header("Content-Type", "text/xml; charset=utf-8")
            .header("Accept", "text/xml")
            .header("SOAPAction", "urn:consultarDni")
            .POST(HttpRequest.BodyPublishers.ofString(soap))
            .build();

        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            Document document = parse(response.body());
            String message = firstText(document, "mensaje");

            if (response.statusCode() >= 500 || !firstText(document, "faultstring").isEmpty()) {
                throw new ReniecServiceException(message.isEmpty()
                    ? "El servicio RENIEC no está disponible."
                    : message);
            }
            if (response.statusCode() >= 400 || !"true".equalsIgnoreCase(firstText(document, "encontrado"))) {
                throw new IllegalArgumentException(message.isEmpty()
                    ? "DNI no encontrado en el padrón RENIEC."
                    : message);
            }
            if (!"ACTIVO".equalsIgnoreCase(firstText(document, "estado"))) {
                throw new IllegalArgumentException("El DNI no tiene estado ACTIVO en RENIEC.");
            }
        } catch (IOException e) {
            throw new ReniecServiceException("No se pudo conectar con ReniecProxy.", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ReniecServiceException("Se interrumpió la consulta a ReniecProxy.", e);
        } catch (ParserConfigurationException | SAXException e) {
            throw new ReniecServiceException("ReniecProxy devolvió una respuesta XML inválida.", e);
        }
    }

    private Document parse(String xml) throws ParserConfigurationException, IOException, SAXException {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        return factory.newDocumentBuilder().parse(new InputSource(new StringReader(xml)));
    }

    private String firstText(Document document, String localName) {
        var elements = document.getElementsByTagNameNS("*", localName);
        return elements.getLength() == 0 ? "" : elements.item(0).getTextContent().trim();
    }
}
