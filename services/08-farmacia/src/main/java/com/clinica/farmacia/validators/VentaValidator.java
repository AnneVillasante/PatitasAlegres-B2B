package com.clinica.farmacia.validators;

import org.springframework.stereotype.Component;

import com.clinica.farmacia.dto.VentaDTO;

@Component
public class VentaValidator {

    public void validarInicioVenta(VentaDTO ventaDTO) {
        if (ventaDTO == null || ventaDTO.getIdPropietario() == null || ventaDTO.getIdPropietario() <= 0) {
            throw new IllegalArgumentException("El id del propietario es obligatorio");
        }
        if (ventaDTO.getItems() == null || ventaDTO.getItems().isEmpty()) {
            throw new IllegalArgumentException("La venta debe tener al menos un item");
        }
        for (VentaDTO.ItemDTO item : ventaDTO.getItems()) {
            if (item == null || item.getIdProducto() == null || item.getIdProducto() <= 0
                    || item.getCantidad() == null || item.getCantidad() <= 0) {
                throw new IllegalArgumentException("Cada item debe tener un id de producto y una cantidad válida");
            }
        }

        String documento = ventaDTO.getDocumentoCliente();
        String nombre = ventaDTO.getClienteNombre();
        if ((documento == null || documento.isBlank()) != (nombre == null || nombre.isBlank())) {
            throw new IllegalArgumentException("Documento y nombre del cliente deben enviarse juntos");
        }
        if (documento != null && !documento.isBlank()) {
            String documentoLimpio = documento.trim();
            String tipoEsperado = documentoLimpio.matches("\\d{8}") ? "BOLETA" :
                    documentoLimpio.matches("\\d{11}") ? "FACTURA" : "";
            if (tipoEsperado.isEmpty()) {
                throw new IllegalArgumentException("El documento debe ser DNI de 8 dígitos o RUC de 11");
            }
            if (ventaDTO.getTipoComprobante() != null
                    && !tipoEsperado.equalsIgnoreCase(ventaDTO.getTipoComprobante().trim())) {
                throw new IllegalArgumentException("El tipo de comprobante no corresponde al documento");
            }
            if (nombre.trim().length() > 150) {
                throw new IllegalArgumentException("El nombre del cliente admite hasta 150 caracteres");
            }
        }
    }
}
