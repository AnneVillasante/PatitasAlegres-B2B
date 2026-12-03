package com.clinica.pagos.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.clinica.pagos.entity.EstadoPago;
import com.clinica.pagos.entity.TipoVenta;

public record PagoResponse(
    Integer idPago,
    String codigoPago,
    Integer idPropietario,
    TipoVenta tipoVenta,
    Integer idReferencia,
    BigDecimal monto,
    String moneda,
    String metodoPago,
    EstadoPago estado,
    String motivoFallo,
    LocalDateTime fechaCreacion,
    LocalDateTime fechaConfirmacion
) {}