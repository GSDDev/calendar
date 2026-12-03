// Estado global de la aplicación
let calendarData = { semana: [] };

// Referencias DOM
const calendarGrid = document.getElementById('calendarGrid');
const completedCountEl = document.getElementById('completedCount');
const pendingCountEl = document.getElementById('pendingCount');
const progressPercentEl = document.getElementById('progressPercent');
const progressBarEl = document.getElementById('progressBar');
const refreshBtn = document.getElementById('refreshBtn');
const toastContainer = document.getElementById('toastContainer');

// Nombre de la cookie para guardar el estado de las tareas
const COOKIE_NAME = 'calendario_panes_tasks';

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

// Cargar datos JSON
async function loadCalendarData() {
    try {
        const response = await fetch('data.json');
        if (!response.ok) throw new Error('No se pudo cargar el archivo data.json');
        calendarData = await response.json();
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
        card.className = `day-card ${index === 0 ? 'today' : ''}`;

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
                    <span class="day-date">${diaObj.fecha}</span>
                </div>
                <span style="font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">${completedTasks}/${totalTasks}</span>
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
                        <span class="task-time">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                            ${tarea.hora}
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

// Botón de actualización
refreshBtn.addEventListener('click', () => {
    loadCalendarData();
});

// Inicializar al cargar la página
document.addEventListener('DOMContentLoaded', () => {
    loadCalendarData();
});