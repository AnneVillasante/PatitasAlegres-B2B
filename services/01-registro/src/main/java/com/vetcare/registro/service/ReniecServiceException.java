package com.vetcare.registro.service;

public class ReniecServiceException extends RuntimeException {

    public ReniecServiceException(String message, Throwable cause) {
        super(message, cause);
    }

    public ReniecServiceException(String message) {
        super(message);
    }
}
