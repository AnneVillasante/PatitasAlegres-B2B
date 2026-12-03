package com.clinica.pagos.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.clinica.pagos.dto.PagoRequest;
import com.clinica.pagos.dto.PagoResponse;
import com.clinica.pagos.entity.*;
import com.clinica.pagos.repository.*;

@Service
public class PagoService {

    private final PagoRepository pagoRepository;
    private final MetodoPagoRepository metodoPagoRepository;
    private final TransaccionRepository transaccionRepository;

    public PagoService(
            PagoRepository pagoRepository,
            MetodoPagoRepository metodoPagoRepository,
            TransaccionRepository transaccionRepository) {
        this.pagoRepository = pagoRepository;
        this.metodoPagoRepository = metodoPagoRepository;
        this.transaccionRepository = transaccionRepository;
    }

    @Transactional
    public PagoResponse registrar(PagoRequest request) {

        if (request.monto().compareTo(BigDecimal.ZERO) <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "El monto debe ser mayor que cero"
            );
        }

        boolean pagoActivo = pagoRepository.existsByTipoVentaAndIdReferenciaAndEstado(
            request.tipoVenta(), request.idReferencia(), EstadoPago.PENDIENTE
        ) || pagoRepository.existsByTipoVentaAndIdReferenciaAndEstado(
            request.tipoVenta(), request.idReferencia(), EstadoPago.PROCESANDO
        ) || pagoRepository.existsByTipoVentaAndIdReferenciaAndEstado(
            request.tipoVenta(), request.idReferencia(), EstadoPago.CONFIRMADO
        );

        if (pagoActivo) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Ya existe un pago pendiente, en proceso o confirmado para esta referencia"
            );
        }

        MetodoPago metodo = metodoPagoRepository.findById(request.idMetodo())
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "El método de pago no existe"
            ));

        Pago pago = new Pago();
        pago.setCodigoPago(generarCodigo());
        pago.setIdPropietario(request.idPropietario());
        pago.setTipoVenta(request.tipoVenta());
        pago.setIdReferencia(request.idReferencia());
        pago.setMonto(request.monto());
        pago.setMoneda(request.moneda() == null ? "PEN" : request.moneda());
        pago.setMetodoPago(metodo);
        pago.setEstado(EstadoPago.PENDIENTE);

        pago = pagoRepository.saveAndFlush(pago);

        registrarTransaccion(
            pago,
            AccionTransaccion.CREAR,
            "Pago registrado y pendiente de confirmación"
        );

        return convertir(pago);
    }

    @Transactional(readOnly = true)
    public PagoResponse buscarPorCodigo(String codigo) {
        Pago pago = obtenerPorCodigo(codigo);
        return convertir(pago);
    }

    @Transactional(readOnly = true)
    public List<PagoResponse> listarPorPropietario(Integer idPropietario) {
        if (idPropietario == null || idPropietario <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Identificador de propietario inválido"
            );
        }

        return pagoRepository
            .findByIdPropietarioOrderByFechaCreacionDesc(idPropietario)
            .stream()
            .map(this::convertir)
            .toList();
    }

    @Transactional
    public PagoResponse confirmar(String codigo) {
        Pago pago = obtenerPorCodigo(codigo);

        if (pago.getEstado() == EstadoPago.CONFIRMADO) {
            return convertir(pago);
        }

        if (pago.getEstado() != EstadoPago.PENDIENTE
                && pago.getEstado() != EstadoPago.PROCESANDO) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "El pago no puede confirmarse desde el estado " + pago.getEstado()
            );
        }

        pago.setEstado(EstadoPago.CONFIRMADO);
        pago.setFechaConfirmacion(LocalDateTime.now());
        pago.setMotivoFallo(null);

        pagoRepository.save(pago);

        registrarTransaccion(
            pago,
            AccionTransaccion.CONFIRMAR,
            "Pago confirmado en modo de operación del servicio"
        );

        return convertir(pago);
    }

    @Transactional
    public PagoResponse fallar(String codigo, String motivo) {
        Pago pago = obtenerPorCodigo(codigo);

        if (pago.getEstado() == EstadoPago.FALLIDO) {
            return convertir(pago);
        }

        if (pago.getEstado() != EstadoPago.PENDIENTE
                && pago.getEstado() != EstadoPago.PROCESANDO) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "El pago no puede rechazarse desde el estado " + pago.getEstado()
            );
        }

        if (motivo == null || motivo.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Debe indicar el motivo del rechazo"
            );
        }

        pago.setEstado(EstadoPago.FALLIDO);
        pago.setMotivoFallo(motivo.trim());

        pagoRepository.save(pago);

        registrarTransaccion(
            pago,
            AccionTransaccion.FALLAR,
            motivo.trim()
        );

        return convertir(pago);
    }

    private Pago obtenerPorCodigo(String codigo) {
        if (codigo == null || codigo.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Debe indicar el código del pago"
            );
        }

        return pagoRepository.findByCodigoPago(codigo)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Pago no encontrado"
            ));
    }

    private void registrarTransaccion(
            Pago pago,
            AccionTransaccion accion,
            String respuesta) {

        Transaccion transaccion = new Transaccion();
        transaccion.setPago(pago);
        transaccion.setAccion(accion);
        transaccion.setMonto(pago.getMonto());
        transaccion.setRespuestaPasarela(respuesta);

        transaccionRepository.save(transaccion);
    }

    private String generarCodigo() {
        return "PAG-" + UUID.randomUUID()
            .toString().replace("-", "")
            .substring(0, 16).toUpperCase();
    }

    private PagoResponse convertir(Pago pago) {
        String nombreMetodo = pago.getMetodoPago() == null
            ? null : pago.getMetodoPago().getNombre();

        return new PagoResponse(
            pago.getIdPago(),
            pago.getCodigoPago(),
            pago.getIdPropietario(),
            pago.getTipoVenta(),
            pago.getIdReferencia(),
            pago.getMonto(),
            pago.getMoneda(),
            nombreMetodo,
            pago.getEstado(),
            pago.getMotivoFallo(),
            pago.getFechaCreacion(),
            pago.getFechaConfirmacion()
        );
    }
}