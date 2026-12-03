package com.clinica.pagos.dto;

import java.math.BigDecimal;

import com.clinica.pagos.entity.TipoVenta;
import jakarta.validation.constraints.*;

public record PagoRequest(
    @NotNull @Positive Integer idPropietario,
    @NotNull TipoVenta tipoVenta,
    @NotNull @Positive Integer idReferencia,
    @NotNull @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal monto,
    @NotNull @Positive Integer idMetodo,
    @Pattern(regexp = "PEN|USD") String moneda
) {}