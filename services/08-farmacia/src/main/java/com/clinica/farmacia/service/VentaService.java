
package com.clinica.farmacia.service;

import com.clinica.farmacia.dto.VentaDTO;
import com.clinica.farmacia.entity.DetalleVenta;
import com.clinica.farmacia.entity.Producto;
import com.clinica.farmacia.entity.Venta;
import com.clinica.farmacia.eventos.EventoPublisher;
import com.clinica.farmacia.repository.ProductoRepository;
import com.clinica.farmacia.repository.VentaRepository;
import com.clinica.farmacia.validators.VentaValidator;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.Map;

@Service
public class VentaService {

    private static final Logger log = LoggerFactory.getLogger(VentaService.class);

    private final VentaRepository ventaRepository;
    private final ProductoRepository productoRepository;
    private final VentaValidator validator;
    private final EventoPublisher eventoPublisher;
    private final EsbClient esbClient;

    public VentaService(
            VentaRepository ventaRepository,
            ProductoRepository productoRepository,
            VentaValidator validator,
            EventoPublisher eventoPublisher,
            EsbClient esbClient) {

        this.ventaRepository = ventaRepository;
        this.productoRepository = productoRepository;
        this.validator = validator;
        this.eventoPublisher = eventoPublisher;
        this.esbClient = esbClient;
    }

    @Transactional
    public Venta iniciarVenta(VentaDTO ventaDTO) {

        validator.validarInicioVenta(ventaDTO);

        // Evitar productos repetidos en una misma solicitud.
        Set<Integer> productosProcesados = new HashSet<>();

        for (VentaDTO.ItemDTO item : ventaDTO.getItems()) {
            if (!productosProcesados.add(item.getIdProducto())) {
                throw new IllegalArgumentException(
                        "El producto ID " + item.getIdProducto()
                        + " está repetido en la venta.");
            }
        }

        Venta venta = new Venta();
        venta.setCodigoVenta(generarCodigoVenta());
        venta.setIdPropietario(ventaDTO.getIdPropietario());
        venta.setIdMascota(ventaDTO.getIdMascota());
        venta.setIdReceta(ventaDTO.getIdReceta());
        venta.setEstado("PENDIENTE_PAGO");
        if (ventaDTO.getDocumentoCliente() != null
                && !ventaDTO.getDocumentoCliente().isBlank()) {
            String documento = ventaDTO.getDocumentoCliente().trim();
            venta.setDocumentoComprobante(documento);
            venta.setNombreComprobante(ventaDTO.getClienteNombre().trim());
            venta.setTipoComprobante(ventaDTO.getTipoComprobante() == null
                    || ventaDTO.getTipoComprobante().isBlank()
                            ? (documento.length() == 8 ? "BOLETA" : "FACTURA")
                            : ventaDTO.getTipoComprobante().trim().toUpperCase());
            venta.setEstadoComprobante("PENDIENTE_PAGO");
        } else {
            venta.setEstadoComprobante("NO_EMITIDO");
        }

        List<DetalleVenta> detalles = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;

        for (VentaDTO.ItemDTO itemDTO : ventaDTO.getItems()) {

            Optional<Producto> resultado =
                    productoRepository.findConStockSuficiente(
                            itemDTO.getIdProducto(),
                            itemDTO.getCantidad(),
              	            LocalDate.now());

            Producto producto = resultado.orElseThrow(
                    () -> new IllegalArgumentException(
                            "Producto inexistente, inactivo o sin stock suficiente. ID: "
                                    + itemDTO.getIdProducto()));

            // Descontar inventario dentro de la transacción.
            producto.setStock(
                    producto.getStock() - itemDTO.getCantidad());

            DetalleVenta detalle = new DetalleVenta();
            detalle.setVenta(venta);
            detalle.setProducto(producto);
            detalle.setCantidad(itemDTO.getCantidad());
            detalle.setPrecioUnitario(producto.getPrecio());

            BigDecimal subtotal = producto.getPrecio()
                    .multiply(BigDecimal.valueOf(itemDTO.getCantidad()));

            detalle.setSubtotal(subtotal);

            detalles.add(detalle);
            total = total.add(subtotal);
        }

        venta.setDetalles(detalles);
        venta.setTotal(total);

        Venta guardada = ventaRepository.save(venta);

        eventoPublisher.publicarVentaIniciada(guardada);

        return guardada;
    }

    @Transactional
    public void confirmarPago(String codigoVenta) {

        Venta venta = buscar(codigoVenta);

        if ("PENDIENTE_PAGO".equals(venta.getEstado())) {
            venta.setEstado("PAGADA");
            ventaRepository.save(venta);
        } else if (!"PAGADA".equals(venta.getEstado())) {
            return;
        }

        if (venta.getDocumentoComprobante() != null
                && !venta.getDocumentoComprobante().isBlank()
                && !"ACEPTADO".equals(venta.getEstadoComprobante())) {
            emitirComprobante(venta);
        }

        eventoPublisher.publicarVentaCompletada(venta);
    }

    private void emitirComprobante(Venta venta) {
        venta.setEstadoComprobante("EMITIENDO");
        venta.setMensajeComprobante(null);
        ventaRepository.save(venta);

        try {
            Map<String, String> cdr = esbClient.emitirComprobante(
                    venta.getCodigoVenta(),
                    venta.getTipoComprobante(),
                    venta.getDocumentoComprobante(),
                    venta.getNombreComprobante(),
                    venta.getTotal());
            venta.setComprobanteSunat(cdr.get("comprobante"));
            venta.setHashCdr(cdr.get("hashCdr"));
            venta.setSubtotal(new BigDecimal(cdr.get("subtotal")));
            venta.setIgv(new BigDecimal(cdr.get("igv")));
            venta.setEstadoComprobante("ACEPTADO");
            venta.setMensajeComprobante(cdr.get("mensaje"));
        } catch (RuntimeException e) {
            venta.setEstadoComprobante("PENDIENTE");
            venta.setMensajeComprobante(e.getMessage());
            log.error("La venta {} está pagada, pero SUNAT no emitió el comprobante",
                    venta.getCodigoVenta(), e);
        }
        ventaRepository.save(venta);
    }

    @Transactional(readOnly = true)
    public Venta buscar(String codigoVenta) {

        return ventaRepository.findByCodigoVenta(codigoVenta)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Venta no encontrada: " + codigoVenta));
    }

    @Transactional(readOnly = true)
    public List<Venta> listarPorPropietario(Integer idPropietario) {

        return ventaRepository
                .findByIdPropietarioOrderByFechaVentaDesc(idPropietario);
    }

    private String generarCodigoVenta() {

        return "VFA-" + LocalDateTime.now().getYear() + "-"
                + UUID.randomUUID()
                        .toString()
                        .substring(0, 8)
                        .toUpperCase();
    }
}

