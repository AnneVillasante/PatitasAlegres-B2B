package com.clinica.pagos.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PagoFalloRequest(
    @NotBlank @Size(max = 200) String motivo
) {}