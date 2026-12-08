/**
 * VetCare - Panel de Control y Logs en Vivo de Servicios SOA
 * Consume el orquestador Docker 12-soa-monitor (/api/soa en Nginx 8085 o :8098 en dev local).
 */
(function () {
    if (!("switch" in HTMLInputElement.prototype)) {
        document.documentElement.classList.add("no-native-switch");
    }

    const SOA_MONITOR_API =
        window.location.port === "8085"
            ? "/api/soa"
            : "http://127.0.0.1:8098/api/soa";

    const CATEGORY_ORDER = [
        { id: "core", label: "Microservicios Core" },
        { id: "esb", label: "Bus ESB & Adaptador SOA" },
        { id: "pseudo", label: "Pseudoservicios B2B" },
        { id: "infra", label: "Infraestructura" }
    ];

    const state = {
        services: [],
        category: "all",
        selectedServiceId: "svc-auth",
        busyServices: new Set(),
        loadingList: false,
        loadingLogs: false,
        rawLines: [],
        logFilter: "",
        logTail: 150,
        autoLogs: true,
        statusTimer: null,
        logsTimer: null
    };

    function getAuthHeaders(extra = {}) {
        const token = localStorage.getItem("patitasAlegreToken");
        return {
            Accept: "application/json",
            ...extra,
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        };
    }

    function showErrorBanner(message) {
        const banner = document.getElementById("soaErrorBanner");
        if (!banner) return;
        if (!message) {
            banner.hidden = true;
            banner.textContent = "";
            return;
        }
        banner.textContent = message;
        banner.hidden = false;
    }

    async function apiFetch(path, options = {}) {
        const resp = await fetch(`${SOA_MONITOR_API}${path}`, {
            ...options,
            headers: getAuthHeaders(options.headers || {})
        });
        let data = {};
        try {
            data = await resp.json();
        } catch (_e) {
            data = {};
        }
        if (!resp.ok || data.ok === false) {
            throw new Error(data.mensaje || `HTTP ${resp.status}`);
        }
        return data;
    }

    function updateSummary(summary) {
        const elOnline = document.getElementById("soaCountOnline");
        const elDegraded = document.getElementById("soaCountDegraded");
        const elStopped = document.getElementById("soaCountStopped");
        const elTotal = document.getElementById("soaCountTotal");
        if (elOnline) elOnline.textContent = `Activos: ${summary.online}`;
        if (elDegraded) elDegraded.textContent = `Degradados: ${summary.degraded}`;
        if (elStopped) elStopped.textContent = `Apagados: ${summary.stopped}`;
        if (elTotal) elTotal.textContent = `Total: ${summary.total}`;
    }

    function formatStatusDetail(svc) {
        if (svc.uiState === "online") {
            const parts = [svc.stateLabel];
            if (svc.httpStatus) parts.push(`HTTP ${svc.httpStatus}`);
            if (svc.ms != null) parts.push(`${svc.ms} ms`);
            else if (svc.statusText) parts.push(svc.statusText);
            return parts.join(" · ");
        }
        if (svc.uiState === "degraded" || svc.uiState === "starting") {
            return `${svc.stateLabel} · ${svc.probeDetail || svc.statusText}`;
        }
        return `${svc.stateLabel} · ${svc.statusText}`;
    }

    function createServiceCard(svc) {
        const li = document.createElement("li");
        li.className = "soa-service";
        if (svc.id === state.selectedServiceId) {
            li.classList.add("selected");
        }
        li.dataset.service = svc.id;
        li.dataset.state = svc.uiState;

        const top = document.createElement("div");
        top.className = "soa-service-top";

        const identity = document.createElement("div");
        identity.className = "soa-service-identity";

        const nameEl = document.createElement("div");
        nameEl.className = "soa-service-name";
        const dot = document.createElement("span");
        dot.className = "soa-dot";
        dot.setAttribute("aria-hidden", "true");
        const nameText = document.createElement("span");
        nameText.textContent = svc.name;
        nameEl.append(dot, nameText);

        const metaEl = document.createElement("div");
        metaEl.className = "soa-service-meta";
        const portText = svc.port ? `:${svc.port}` : "interno";
        metaEl.textContent = `${svc.tech} · ${svc.container} (${portText})`;

        identity.append(nameEl, metaEl);
        top.append(identity);

        const statusEl = document.createElement("div");
        statusEl.className = "soa-service-status";
        statusEl.textContent = formatStatusDetail(svc);

        const controls = document.createElement("div");
        controls.className = "soa-service-controls";

        const isBusy = state.busyServices.has(svc.id);
        const notFound = svc.dockerState === "not_found";

        // Accessible HTML switch
        const switchLabel = document.createElement("label");
        switchLabel.className = "soa-switch-label" + (isBusy ? " busy" : "");

        const switchInput = document.createElement("input");
        switchInput.type = "checkbox";
        switchInput.setAttribute("switch", "");
        switchInput.setAttribute("role", "switch");
        switchInput.checked = Boolean(svc.running);
        switchInput.disabled = isBusy || notFound;
        switchInput.setAttribute(
            "aria-label",
            `${svc.running ? "Apagar" : "Encender"} ${svc.name}`
        );
        switchInput.addEventListener("change", () => {
            const action = switchInput.checked ? "start" : "stop";
            controlService(svc, action, switchInput);
        });

        const switchText = document.createElement("span");
        switchText.textContent = isBusy
            ? "Aplicando..."
            : svc.running
              ? "Encendido"
              : "Apagado";

        switchLabel.append(switchInput, switchText);

        const actionGroup = document.createElement("div");
        actionGroup.className = "soa-action-group";

        const restartBtn = document.createElement("button");
        restartBtn.type = "button";
        restartBtn.className = "soa-icon-btn";
        restartBtn.textContent = "↻";
        restartBtn.title = `Reiniciar ${svc.name}`;
        restartBtn.setAttribute("aria-label", `Reiniciar ${svc.name}`);
        restartBtn.disabled = isBusy || notFound;
        restartBtn.addEventListener("click", () => controlService(svc, "restart"));

        const logsBtn = document.createElement("button");
        logsBtn.type = "button";
        logsBtn.className = "soa-icon-btn" + (svc.id === state.selectedServiceId ? " activo" : "");
        logsBtn.textContent = "Logs";
        logsBtn.disabled = notFound;
        logsBtn.addEventListener("click", () => selectServiceForLogs(svc.id));

        actionGroup.append(restartBtn, logsBtn);
        controls.append(switchLabel, actionGroup);

        li.append(top, statusEl, controls);
        return li;
    }

    function renderServices() {
        const container = document.getElementById("soaServicesGroups");
        if (!container) return;
        container.innerHTML = "";

        const visible =
            state.category === "all"
                ? state.services
                : state.services.filter((s) => s.category === state.category);

        if (visible.length === 0) {
            const p = document.createElement("p");
            p.className = "soa-monitor-updated";
            p.textContent = "No hay servicios en esta categoría.";
            container.append(p);
            return;
        }

        const groupsToRender =
            state.category === "all"
                ? CATEGORY_ORDER
                : CATEGORY_ORDER.filter((g) => g.id === state.category);

        groupsToRender.forEach((group) => {
            const items = visible.filter((s) => s.category === group.id);
            if (!items.length) return;

            const wrapper = document.createElement("div");
            const heading = document.createElement("h3");
            heading.className = "soa-group-title";
            heading.textContent = `${group.label} (${items.length})`;

            const list = document.createElement("ul");
            list.className = "soa-service-list";
            items.forEach((svc) => list.append(createServiceCard(svc)));

            wrapper.append(heading, list);
            container.append(wrapper);
        });
    }

    async function controlService(svc, action, switchInput) {
        if (svc.critical && action === "stop") {
            const ok = window.confirm(
                `¿Seguro que deseas apagar ${svc.name} (${svc.container})? Los microservicios que dependen de la base de datos dejarán de responder hasta que lo enciendas nuevamente.`
            );
            if (!ok) {
                if (switchInput) switchInput.checked = true;
                return;
            }
        }

        state.busyServices.add(svc.id);
        renderServices();

        try {
            const res = await apiFetch(`/services/${encodeURIComponent(svc.id)}/${action}`, {
                method: "POST"
            });

            if (window.PatitasUX && typeof window.PatitasUX.toast === "function") {
                window.PatitasUX.toast("Control SOA", "success", res.mensaje);
            }

            // Seleccionar este servicio en el panel de logs para ver el arranque/apagado
            state.selectedServiceId = svc.id;
            await refreshServices(true);
            await loadSelectedLogs(true);
        } catch (error) {
            if (switchInput) {
                switchInput.checked = Boolean(svc.running);
            }
            if (window.PatitasUX && typeof window.PatitasUX.toast === "function") {
                window.PatitasUX.toast("Error de control SOA", "error", error.message);
            }
            showErrorBanner(`No se pudo ejecutar "${action}" en ${svc.name}: ${error.message}`);
        } finally {
            state.busyServices.delete(svc.id);
            renderServices();
        }
    }

    async function selectServiceForLogs(serviceId) {
        state.selectedServiceId = serviceId;
        renderServices();
        await loadSelectedLogs(true);
    }

    function renderLogsOutput() {
        const output = document.getElementById("soaLogsOutput");
        const countEl = document.getElementById("soaLogsLineCount");
        if (!output) return;

        const filter = state.logFilter.trim().toLowerCase();
        const filtered = filter
            ? state.rawLines.filter((l) => l.text.toLowerCase().includes(filter))
            : state.rawLines;

        const wasNearBottom =
            output.scrollHeight - output.scrollTop - output.clientHeight < 40;

        output.innerHTML = "";
        if (!filtered.length) {
            const empty = document.createElement("span");
            empty.className = "soa-log-empty";
            empty.textContent = filter
                ? "Ninguna línea coincide con el filtro."
                : "Sin registros recientes para este contenedor.";
            output.append(empty);
        } else {
            const frag = document.createDocumentFragment();
            filtered.forEach((line) => {
                const span = document.createElement("span");
                span.className = `soa-log-line ${line.stream === "stderr" ? "stderr" : "stdout"}`;
                span.textContent = line.text;
                frag.append(span);
            });
            output.append(frag);
        }

        if (countEl) {
            countEl.textContent = filter
                ? `${filtered.length} de ${state.rawLines.length} líneas`
                : `${state.rawLines.length} líneas`;
        }

        if (wasNearBottom) {
            output.scrollTop = output.scrollHeight;
        }
    }

    async function loadSelectedLogs(force = false) {
        if (typeof obtenerRolActual === "function" && obtenerRolActual() !== "ADMIN") return;
        if (!state.selectedServiceId) return;
        if (state.loadingLogs && !force) return;

        state.loadingLogs = true;
        const titleEl = document.getElementById("soaLogsTitle");
        const subEl = document.getElementById("soaLogsSubtitle");
        const updatedEl = document.getElementById("soaLogsUpdated");

        const svc = state.services.find((s) => s.id === state.selectedServiceId);
        if (titleEl && svc) titleEl.textContent = `Logs: ${svc.name}`;
        if (subEl && svc) subEl.textContent = `${svc.container} · ${svc.statusText}`;

        try {
            const data = await apiFetch(
                `/services/${encodeURIComponent(state.selectedServiceId)}/logs?tail=${state.logTail}&timestamps=1`
            );
            state.rawLines = Array.isArray(data.lines) ? data.lines : [];
            if (titleEl) titleEl.textContent = `Logs: ${data.serviceName}`;
            if (subEl && data.service) {
                subEl.textContent = `${data.container} · ${data.service.stateLabel} (${data.service.statusText})`;
            }
            if (updatedEl) {
                updatedEl.textContent = `Actualizado: ${new Date().toLocaleTimeString("es-PE")}`;
            }
            renderLogsOutput();
        } catch (error) {
            state.rawLines = [{ stream: "stderr", text: `[Monitor] ${error.message}` }];
            renderLogsOutput();
        } finally {
            state.loadingLogs = false;
        }
    }

    async function refreshServices(silent = false) {
        if (typeof obtenerRolActual === "function" && obtenerRolActual() !== "ADMIN") return;
        if (state.loadingList && !silent) return;
        state.loadingList = true;

        const statusLabel = document.getElementById("estadoActualizacionSOA");
        if (statusLabel && !silent) {
            statusLabel.textContent = "Consultando estado real de contenedores y endpoints...";
        }

        try {
            const data = await apiFetch("/services");
            showErrorBanner("");
            state.services = data.services || [];
            updateSummary(
                data.summary || { total: state.services.length, online: 0, degraded: 0, stopped: 0 }
            );

            if (
                state.services.length &&
                !state.services.some((s) => s.id === state.selectedServiceId)
            ) {
                state.selectedServiceId = state.services[0].id;
            }

            renderServices();

            if (statusLabel) {
                statusLabel.textContent = `Última comprobación real (Docker + HTTP): ${new Date().toLocaleTimeString("es-PE")}.`;
            }
        } catch (error) {
            showErrorBanner(
                `No se pudo conectar con el servicio de control SOA (${SOA_MONITOR_API}): ${error.message}. Verifica que hayas iniciado sesión como ADMIN y que el contenedor soa-monitor esté activo.`
            );
            if (statusLabel) {
                statusLabel.textContent = "Error al consultar estado de servicios SOA.";
            }
        } finally {
            state.loadingList = false;
        }
    }

    function bindEvents() {
        document.querySelectorAll("[data-soa-filter]").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.category = btn.dataset.soaFilter || "all";
                document.querySelectorAll("[data-soa-filter]").forEach((b) => {
                    b.classList.toggle("activo", b === btn);
                });
                renderServices();
            });
        });

        const searchInput = document.getElementById("soaLogsSearch");
        if (searchInput) {
            searchInput.addEventListener("input", () => {
                state.logFilter = searchInput.value;
                renderLogsOutput();
            });
        }

        const tailSelect = document.getElementById("soaLogsTail");
        if (tailSelect) {
            tailSelect.addEventListener("change", () => {
                state.logTail = Number(tailSelect.value) || 150;
                loadSelectedLogs(true);
            });
        }

        const autoCheckbox = document.getElementById("soaLogsAutoRefresh");
        if (autoCheckbox) {
            autoCheckbox.checked = state.autoLogs;
            autoCheckbox.addEventListener("change", () => {
                state.autoLogs = autoCheckbox.checked;
                configureLogPolling();
            });
        }

        const refreshLogsBtn = document.getElementById("soaLogsRefreshBtn");
        if (refreshLogsBtn) {
            refreshLogsBtn.addEventListener("click", () => loadSelectedLogs(true));
        }

        const copyLogsBtn = document.getElementById("soaLogsCopyBtn");
        if (copyLogsBtn) {
            copyLogsBtn.addEventListener("click", async () => {
                const text = state.rawLines.map((l) => l.text).join("\n");
                try {
                    await navigator.clipboard.writeText(text);
                    if (window.PatitasUX && typeof window.PatitasUX.toast === "function") {
                        window.PatitasUX.toast("Logs copiados", "info", "Se copiaron al portapapeles.");
                    }
                } catch (_err) {
                    // Fallback silencioso si el navegador bloquea clipboard sin HTTPS
                }
            });
        }
    }

    function configureLogPolling() {
        if (state.logsTimer) {
            window.clearInterval(state.logsTimer);
            state.logsTimer = null;
        }
        if (state.autoLogs) {
            state.logsTimer = window.setInterval(() => {
                if (!document.hidden) {
                    loadSelectedLogs(false);
                }
            }, 3500);
        }
    }

    async function init() {
        if (typeof obtenerRolActual === "function" && obtenerRolActual() !== "ADMIN") return;
        bindEvents();
        await refreshServices(false);
        await loadSelectedLogs(true);

        if (state.statusTimer) window.clearInterval(state.statusTimer);
        state.statusTimer = window.setInterval(() => {
            if (!document.hidden) {
                refreshServices(true);
            }
        }, 12000);

        configureLogPolling();
    }

    window.SOAMonitor = {
        init,
        refresh: () => refreshServices(false),
        refreshLogs: () => loadSelectedLogs(true)
    };
    window.verificarServiciosSOA = () => refreshServices(false);
})();
