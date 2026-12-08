package com.vetcare.registro.controller;

import com.vetcare.registro.model.Usuario;
import com.vetcare.registro.service.UsuarioService;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RegistroControllerTest {

    @Test
    void registersAccountWithoutRequiringDni() throws Exception {
        UsuarioService usuarioService = mock(UsuarioService.class);
        Usuario usuario = mock(Usuario.class);
        when(usuarioService.registrarCliente("anne", "anne@example.com", "password123"))
            .thenReturn(usuario);
        when(usuario.getIdUsuario()).thenReturn(1);
        when(usuario.getUsername()).thenReturn("anne");
        when(usuario.getEmail()).thenReturn("anne@example.com");
        MockMvc mockMvc = MockMvcBuilders
            .standaloneSetup(new RegistroController(usuarioService))
            .build();

        mockMvc.perform(post("/api/registro")
                .contentType(APPLICATION_JSON)
                .content("""
                    {
                      "username": "anne",
                      "email": "anne@example.com",
                      "password": "password123"
                    }
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.ok").value(true));

        verify(usuarioService).registrarCliente("anne", "anne@example.com", "password123");
    }
}
