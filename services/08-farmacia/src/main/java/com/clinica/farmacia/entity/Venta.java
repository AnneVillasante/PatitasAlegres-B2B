package com.clinica.farmacia.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

@Entity
@Table(name = "ventas_farmacia")
public class Venta {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_venta")
    private Integer id;

    @Column(name = "codigo_venta", unique = true, length = 20)
    private String codigoVenta;

    @Column(name = "id_propietario", nullable = false)
    private Integer idPropietario;

    @Column(name = "id_mascota")
    private Integer idMascota;

    @Column(name = "id_receta")
    private Integer idReceta;

    @Column(precision = 10, scale = 2)
    private BigDecimal total;

    @Column(name = "documento_comprobante", length = 11)
    private String documentoComprobante;

    @Column(name = "nombre_comprobante", length = 150)
    private String nombreComprobante;

    @Column(name = "tipo_comprobante", length = 20)
    private String tipoComprobante;

    @Column(name = "comprobante_sunat", length = 30)
    private String comprobanteSunat;

    @Column(name = "hash_cdr", length = 128)
    private String hashCdr;

    @Column(precision = 10, scale = 2)
    private BigDecimal subtotal;

    @Column(precision = 10, scale = 2)
    private BigDecimal igv;

    @Column(name = "estado_comprobante", length = 20)
    private String estadoComprobante;

    @Column(name = "mensaje_comprobante", length = 500)
    private String mensajeComprobante;

    @Column(length = 20)
    private String estado;

    @Column(name = "fecha_venta", updatable = false)
    private LocalDateTime fechaVenta;

    @OneToMany(mappedBy = "venta", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private List<DetalleVenta> detalles = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        fechaVenta = LocalDateTime.now();
    }

    public Integer getId() {
        return id;
    }

    public String getCodigoVenta() {
        return codigoVenta;
    }

    public void setCodigoVenta(String codigoVenta) {
        this.codigoVenta = codigoVenta;
    }

    public Integer getIdPropietario() {
        return idPropietario;
    }

    public void setIdPropietario(Integer idPropietario) {
        this.idPropietario = idPropietario;
    }

    public Integer getIdMascota() {
        return idMascota;
    }

    public void setIdMascota(Integer idMascota) {
        this.idMascota = idMascota;
    }

    public Integer getIdReceta() {
        return idReceta;
    }

    public void setIdReceta(Integer idReceta) {
        this.idReceta = idReceta;
    }

    public BigDecimal getTotal() {
        return total;
    }

    public void setTotal(BigDecimal total) {
        this.total = total;
    }

    public String getDocumentoComprobante() {
        return documentoComprobante;
    }

    public void setDocumentoComprobante(String documentoComprobante) {
        this.documentoComprobante = documentoComprobante;
    }

    public String getNombreComprobante() {
        return nombreComprobante;
    }

    public void setNombreComprobante(String nombreComprobante) {
        this.nombreComprobante = nombreComprobante;
    }

    public String getTipoComprobante() {
        return tipoComprobante;
    }

    public void setTipoComprobante(String tipoComprobante) {
        this.tipoComprobante = tipoComprobante;
    }

    public String getComprobanteSunat() {
        return comprobanteSunat;
    }

    public void setComprobanteSunat(String comprobanteSunat) {
        this.comprobanteSunat = comprobanteSunat;
    }

    public String getHashCdr() {
        return hashCdr;
    }

    public void setHashCdr(String hashCdr) {
        this.hashCdr = hashCdr;
    }

    public BigDecimal getSubtotal() {
        return subtotal;
    }

    public void setSubtotal(BigDecimal subtotal) {
        this.subtotal = subtotal;
    }

    public BigDecimal getIgv() {
        return igv;
    }

    public void setIgv(BigDecimal igv) {
        this.igv = igv;
    }

    public String getEstadoComprobante() {
        return estadoComprobante;
    }

    public void setEstadoComprobante(String estadoComprobante) {
        this.estadoComprobante = estadoComprobante;
    }

    public String getMensajeComprobante() {
        return mensajeComprobante;
    }

    public void setMensajeComprobante(String mensajeComprobante) {
        this.mensajeComprobante = mensajeComprobante;
    }

    public String getEstado() {
        return estado;
    }

    public void setEstado(String estado) {
        this.estado = estado;
    }

    public LocalDateTime getFechaVenta() {
        return fechaVenta;
    }

    public List<DetalleVenta> getDetalles() {
        return detalles;
    }

    public void setDetalles(List<DetalleVenta> detalles) {
        this.detalles = detalles;
    }
}
