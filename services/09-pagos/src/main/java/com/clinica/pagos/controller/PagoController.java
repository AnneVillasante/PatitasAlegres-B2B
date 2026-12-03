package com.clinica.pagos.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import com.clinica.pagos.dto.*;
import com.clinica.pagos.service.PagoService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/pagos")
public class PagoController {

    private final PagoService pagoService;

    public PagoController(PagoService pagoService) {
        this.pagoService = pagoService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PagoResponse registrar(@Valid @RequestBody PagoRequest request) {
        return pagoService.registrar(request);
    }

    @GetMapping("/{codigo}")
    public PagoResponse buscar(@PathVariable String codigo) {
        return pagoService.buscarPorCodigo(codigo);
    }

    @GetMapping("/propietario/{idPropietario}")
    public List<PagoResponse> listarPorPropietario(
            @PathVariable Integer idPropietario) {
        return pagoService.listarPorPropietario(idPropietario);
    }

    @PostMapping("/{codigo}/confirmar")
    public PagoResponse confirmar(@PathVariable String codigo) {
        return pagoService.confirmar(codigo);
    }

    @PostMapping("/{codigo}/fallar")
    public PagoResponse fallar(
            @PathVariable String codigo,
            @Valid @RequestBody PagoFalloRequest request) {
        return pagoService.fallar(codigo, request.motivo());
    }
}