// Estado global de la aplicación
let calendarData = { semana: [] };
let use12HourFormat = false; // false = 24h, true = 12h

// Referencias DOM
const calendarGrid = document.getElementById('calendarGrid');
const completedCountEl = document.getElementById('completedCount');
const pendingCountEl = document.getElementById('pendingCount');
const progressPercentEl = document.getElementById('progressPercent');
const progressBarEl = document.getElementById('progressBar');
const refreshBtn = document.getElementById('refreshBtn');
const timeFormatBtn = document.getElementById('timeFormatBtn');
const timeFormatLabel = document.getElementById('timeFormatLabel');
const toastContainer = document.getElementById('toastContainer');

// Nombre de la cookie para guardar el estado de las tareas
const COOKIE_NAME = 'calendario_panes_tasks';
const COOKIE_TIMEFORMAT = 'calendario_panes_timeformat';

// Funciones de manejo de cookies
function setCookie(name, value, days = 365) {
    const expires = new Date();
    expires.setTime(expires.getTime() + (days * 24 * 60 * 60 * 1000));
    document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires.toUTCString()};path=/;SameSite=Lax`;
}

function getCookie(name) {
    const nameEQ = `${name}=`;
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
        cookie = cookie.trim();
        if (cookie.indexOf(nameEQ) === 0) {
            return decodeURIComponent(cookie.substring(nameEQ.length));
        }
    }
    return null;
}

function loadTaskStatesFromCookie() {
    const cookieValue = getCookie(COOKIE_NAME);
    if (cookieValue) {
        try {
            return JSON.parse(cookieValue);
        } catch (e) {
            console.warn('Error parseando cookie de tareas:', e);
            return {};
        }
    }
    return {};
}

function saveTaskStatesToCookie(states) {
    setCookie(COOKIE_NAME, JSON.stringify(states));
}

// Cargar preferencia de formato de hora desde cookie
function loadTimeFormatPreference() {
    const cookieValue = getCookie(COOKIE_TIMEFORMAT);
    if (cookieValue !== null) {
        use12HourFormat = cookieValue === 'true';
    }
    updateTimeFormatButton();
}

// Guardar preferencia de formato de hora en cookie
function saveTimeFormatPreference() {
    setCookie(COOKIE_TIMEFORMAT, use12HourFormat.toString());
}

// Actualizar texto del botón de formato
function updateTimeFormatButton() {
    if (timeFormatLabel) {
        timeFormatLabel.textContent = use12HourFormat ? '24h' : '12h';
    }
    if (timeFormatBtn) {
        timeFormatBtn.title = use12HourFormat ? 'Cambiar a formato 24h' : 'Cambiar a formato 12h (AM/PM)';
    }
}

// Formatear hora a 12h con AM/PM
function formatTime12h(time24) {
    const [hours, minutes] = time24.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const hours12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
    return `${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

// Formatear fecha: de "2024-12-02" a "Lun 2 Dic"
function formatDate(fechaStr) {
    const date = new Date(fechaStr + 'T00:00:00');
    const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${dias[date.getDay()]} ${date.getDate()} ${meses[date.getMonth()]}`;
}

// Convertir hora del servidor (UTC-4) a otras zonas horarias
function convertTimeZones(serverTime) {
    // serverTime formato: "13:30" (hora en UTC-4)
    const [hours, minutes] = serverTime.split(':').map(Number);
    
    // Convertir sumando/restando horas directamente (más simple y correcto)
    // Servidor: UTC-4 (hora original)
    // Panamá: UTC-5 = UTC-4 - 1 hora
    // México: UTC-6 = UTC-4 - 2 horas
    // Chile: UTC-3 = UTC-4 + 1 hora
    // España: UTC+1 = UTC-4 + 5 horas
    
    const addHours = (h, m, offset) => {
        let totalMinutes = h * 60 + m + offset * 60;
        // Normalizar a 24h
        totalMinutes = ((totalMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
        const newH = Math.floor(totalMinutes / 60);
        const newM = totalMinutes % 60;
        const time24 = `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
        
        // Aplicar formato 12h si está activado
        return use12HourFormat ? formatTime12h(time24) : time24;
    };
    
    return {
        servidor: addHours(hours, minutes, 0),  // UTC-4 (Servidor)
        panama: addHours(hours, minutes, -1),   // UTC-4 → UTC-5 = -1h
        mexico: addHours(hours, minutes, -2),   // UTC-4 → UTC-6 = -2h
        chile: addHours(hours, minutes, 1),     // UTC-4 → UTC-3 = +1h
        españa: addHours(hours, minutes, 5)     // UTC-4 → UTC+1 = +5h
    };
}

// Calcular fechas de la semana actual (Lunes a Domingo)
function getCurrentWeekDates() {
    const today = new Date();
    const currentDay = today.getDay(); // 0=Dom, 1=Lun, ..., 6=Sáb
    const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay; // Días hasta el lunes actual
    
    const monday = new Date(today);
    monday.setDate(today.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);
    
    const dates = [];
    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    
    for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setDate(monday.getDate() + i);
        dates.push({
            iso: date.toISOString().split('T')[0], // "2026-12-07"
            display: `${dias[i]} ${date.getDate()} ${meses[date.getMonth()]}`, // "Lun 7 Dic"
            dayName: dias[i]
        });
    }
    return dates;
}

// Cargar datos JSON y actualizar fechas a la semana actual
async function loadCalendarData() {
    try {
        const response = await fetch('data.json');
        if (!response.ok) throw new Error('No se pudo cargar el archivo data.json');
        calendarData = await response.json();
        
        // Reemplazar fechas hardcodeadas con la semana actual
        const currentWeek = getCurrentWeekDates();
        calendarData.semana.forEach((diaObj, index) => {
            if (currentWeek[index]) {
                diaObj.fecha = currentWeek[index].iso;        // Para formatDate()
                diaObj.fechaDisplay = currentWeek[index].display; // Formato ya listo "Lun 7 Dic"
                diaObj.dia = currentWeek[index].dayName;      // Nombre del día actualizado
            }
        });
        
        // Actualizar indicador de semana en el header
        const weekIndicator = document.getElementById('weekIndicator');
        if (weekIndicator && currentWeek.length >= 7) {
            const start = currentWeek[0].display; // "Lun 7 Dic"
            const end = currentWeek[6].display;   // "Dom 13 Dic"
            weekIndicator.textContent = `Semana del ${start.split(' ')[1]} al ${end.split(' ')[1]} de ${end.split(' ')[2]}`;
        }
        
        renderCalendar();
        updateStats();
        showToast('¡Calendario de los Panes cargado con éxito!', 'success');
    } catch (error) {
        console.error('Error cargando datos:', error);
        showToast('Error al cargar data.json', 'error');
    }
}

// Renderizar calendario dinámico
function renderCalendar() {
    calendarGrid.innerHTML = '';

    // Cargar estados guardados en cookie
    const savedStates = loadTaskStatesFromCookie();

    calendarData.semana.forEach((diaObj, index) => {
        const card = document.createElement('div');
        card.className = `day-card`;

        // Contar tareas completadas en este día (desde cookie)
        let completedTasks = 0;
        diaObj.tareas.forEach(tarea => {
            if (savedStates[tarea.id]) completedTasks++;
        });
        const totalTasks = diaObj.tareas.length;

        card.innerHTML = `
            <div class="day-header">
                <div>
                    <h2 class="day-title">${diaObj.dia}</h2>
                    <span class="day-date">${diaObj.fechaDisplay || formatDate(diaObj.fecha)}</span>
                </div>
                <span class="task-counter">${completedTasks}/${totalTasks}</span>
            </div>
            <div class="tasks-list" id="taskList-${index}">
                ${diaObj.tareas.length === 0 ? `
                    <div class="empty-tasks">
                        <span>Sin eventos programados</span>
                    </div>
                ` : ''}
            </div>
        `;

        const taskListEl = card.querySelector(`#taskList-${index}`);
        
        diaObj.tareas.forEach(tarea => {
            const isCompleted = savedStates[tarea.id] === true;
            const timeZones = convertTimeZones(tarea.hora);
            const taskItem = document.createElement('div');
            taskItem.className = `task-item ${isCompleted ? 'completed' : ''}`;
            taskItem.dataset.id = tarea.id;

            taskItem.innerHTML = `
                <div class="task-checkbox">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                </div>
                <div class="task-content">
                    <span class="task-name">${tarea.nombre}</span>
                    <div class="task-meta">
                        <span class="task-time servidor" title="Horario Servidor (UTC-4)">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                            <span class="time-label">Serv:</span> ${timeZones.servidor}
                        </span>
                        <span class="task-time panama" title="Horario Panamá (UTC-5)">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                            <span class="time-label">Pan:</span> ${timeZones.panama}
                        </span>
                        <span class="task-time mexico" title="Horario México (UTC-6)">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                            <span class="time-label">Mex:</span> ${timeZones.mexico}
                        </span>
                        <span class="task-time chile" title="Horario Chile (UTC-3)">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                            <span class="time-label">Chi:</span> ${timeZones.chile}
                        </span>
                        <span class="task-time españa" title="Horario España (UTC+1)">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                            <span class="time-label">Esp:</span> ${timeZones.españa}
                        </span>
                    </div>
                </div>
            `;

            taskItem.addEventListener('click', () => toggleTask(tarea.id));
            taskListEl.appendChild(taskItem);
        });

        calendarGrid.appendChild(card);
    });
}

// Marcar / desmarcar tarea
function toggleTask(taskId) {
    const savedStates = loadTaskStatesFromCookie();
    const newState = !savedStates[taskId];
    
    savedStates[taskId] = newState;
    saveTaskStatesToCookie(savedStates);
    
    renderCalendar();
    updateStats();
    
    // Encontrar el nombre de la tarea para el toast
    let tareaNombre = '';
    calendarData.semana.forEach(dia => {
        dia.tareas.forEach(tarea => {
            if (tarea.id === taskId) {
                tareaNombre = tarea.nombre;
            }
        });
    });
    
    const estadoStr = newState ? 'completada ✅' : 'pendiente';
    showToast(`Evento "${tareaNombre}" marcado como ${estadoStr}`, 'success');
}

// Limpiar todas las marcas (botón refresh)
function clearAllMarks() {
    // Borrar la cookie
    document.cookie = `${COOKIE_NAME}=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/;SameSite=Lax`;
    renderCalendar();
    updateStats();
    showToast('Todas las marcas han sido eliminadas', 'success');
}

// Actualizar estadísticas globales
function updateStats() {
    const savedStates = loadTaskStatesFromCookie();
    let total = 0;
    let completed = 0;

    calendarData.semana.forEach(dia => {
        dia.tareas.forEach(tarea => {
            total++;
            if (savedStates[tarea.id]) completed++;
        });
    });

    const pending = total - completed;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    completedCountEl.textContent = completed;
    pendingCountEl.textContent = pending;
    progressPercentEl.textContent = `${percent}%`;
    progressBarEl.style.width = `${percent}%`;
}

// Mostrar notificación Toast
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
            <polyline points="22 4 12 14.01 9 11.01"></polyline>
        </svg>
        <span>${message}</span>
    `;

    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'toastOut 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Botón de limpiar marcas
refreshBtn.addEventListener('click', () => {
    clearAllMarks();
});

// Botón de cambiar formato de hora (12h/24h)
timeFormatBtn.addEventListener('click', () => {
    use12HourFormat = !use12HourFormat;
    saveTimeFormatPreference();
    updateTimeFormatButton();
    renderCalendar(); // Re-render para actualizar todas las horas
    showToast(`Formato cambiado a ${use12HourFormat ? '12h (AM/PM)' : '24h'}`, 'success');
});

// Inicializar al cargar la página
document.addEventListener('DOMContentLoaded', () => {
    loadTimeFormatPreference();
    loadCalendarData();
});