/**
 * Pure Vanilla UI Helpers: Inline SVG Icons, Toast Stack, Custom Accessible Modals,
 * Loading Overlay, Settings Persistence, Word Counters & Web Speech Voice Input
 */

import { toNepaliDigits } from './nepali-calendar.js';

export const SETTINGS_STORAGE_KEY = 'nsc_settings';
export const DEFAULT_SETTINGS = {
    theme: 'default',
    darkMode: false,
    autoRefresh: false
};

export let appSettings = { ...DEFAULT_SETTINGS };

const ICON_PATHS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    survey: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6"/><path d="M9 16h4"/>',
    monitoring: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h1"/><path d="M14 9h1"/><path d="M9 13h1"/><path d="M14 13h1"/><path d="M10 21v-4h4v4"/>',
    attendance: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/>',
    project: '<path d="M2 20h20"/><path d="M5 20V8l7-5 7 5v12"/><path d="M9 14l2 2 4-4"/>',
    schedule: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    audit: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
    sparkles: '<path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3z"/><path d="M5 19l1 3 1-3 3-1-3-1-1-3-1 3-3 1 3 1z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>',
    filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'
};

export function icon(name, size = 16, cls = '') {
    const body = ICON_PATHS[name] || ICON_PATHS.chart;
    return `<svg class="svg-icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function countWords(str) {
    return String(str || '').trim().split(/\s+/).filter(Boolean).length;
}

export function showToast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
        <span class="toast-icon">${icon(type === 'success' ? 'check' : type === 'error' || type === 'warning' ? 'alert' : 'sparkles', 16)}</span>
        <span class="toast-msg">${escapeHtml(message)}</span>
        <button type="button" class="toast-close" aria-label="बन्द गर्नुहोस्">${icon('close', 14)}</button>
    `;
    toast.querySelector('.toast-close').onclick = () => toast.remove();
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-leaving');
        setTimeout(() => toast.remove(), 220);
    }, duration);
}

export function showLoading(text = 'डाटा लोड हुँदैछ, कृपया प्रतीक्षा गर्नुहोस्...') {
    const overlay = document.getElementById('loadingOverlay');
    if (!overlay) return;
    const textEl = overlay.querySelector('.loading-text');
    if (textEl) textEl.textContent = text;
    overlay.style.display = 'flex';
}

export function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'none';
}

export function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
}

export function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.style.display = 'none';
    const anyOpen = Array.from(document.querySelectorAll('.modal-overlay')).some(m => m.style.display === 'flex');
    if (!anyOpen) document.body.classList.remove('modal-open');
}

export function showAlertModal({ title = 'जानकारी', message = '', html = '', type = 'info', confirmText = 'ठीक छ' } = {}) {
    return new Promise(resolve => {
        const modal = document.getElementById('appDialogModal');
        if (!modal) {
            resolve();
            return;
        }
        const titleEl = modal.querySelector('#appDialogTitle');
        const bodyEl = modal.querySelector('#appDialogBody');
        const confirmBtn = modal.querySelector('#appDialogConfirm');
        const cancelBtn = modal.querySelector('#appDialogCancel');
        const badgeEl = modal.querySelector('#appDialogTypeBadge');

        if (titleEl) titleEl.textContent = title;
        if (bodyEl) {
            if (html) bodyEl.innerHTML = html;
            else bodyEl.textContent = message;
        }
        if (badgeEl) {
            badgeEl.className = `dialog-status-badge status-${type}`;
            badgeEl.innerHTML = icon(type === 'success' ? 'check' : type === 'error' || type === 'warning' ? 'alert' : 'sparkles', 18);
        }
        if (confirmBtn) {
            confirmBtn.textContent = confirmText;
            confirmBtn.className = `btn ${type === 'error' ? 'btn-danger' : 'btn-primary'}`;
        }
        if (cancelBtn) cancelBtn.style.display = 'none';

        const cleanup = () => {
            closeModal('appDialogModal');
            resolve();
        };
        confirmBtn.onclick = cleanup;
        modal.querySelector('#appDialogClose').onclick = cleanup;
        openModal('appDialogModal');
    });
}

export function showConfirmModal({ title = 'निश्चय गर्नुहोस्', message = '', confirmText = 'हो, अगाडि बढ्नुहोस्', cancelText = 'रद्द गर्नुहोस्', danger = false } = {}) {
    return new Promise(resolve => {
        const modal = document.getElementById('appDialogModal');
        if (!modal) {
            resolve(false);
            return;
        }
        const titleEl = modal.querySelector('#appDialogTitle');
        const bodyEl = modal.querySelector('#appDialogBody');
        const confirmBtn = modal.querySelector('#appDialogConfirm');
        const cancelBtn = modal.querySelector('#appDialogCancel');
        const badgeEl = modal.querySelector('#appDialogTypeBadge');

        if (titleEl) titleEl.textContent = title;
        if (bodyEl) bodyEl.textContent = message;
        if (badgeEl) {
            badgeEl.className = `dialog-status-badge status-${danger ? 'error' : 'warning'}`;
            badgeEl.innerHTML = icon('alert', 18);
        }
        if (confirmBtn) {
            confirmBtn.textContent = confirmText;
            confirmBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
        }
        if (cancelBtn) {
            cancelBtn.style.display = 'inline-flex';
            cancelBtn.textContent = cancelText;
        }

        const finish = (val) => {
            closeModal('appDialogModal');
            resolve(val);
        };
        confirmBtn.onclick = () => finish(true);
        cancelBtn.onclick = () => finish(false);
        modal.querySelector('#appDialogClose').onclick = () => finish(false);
        openModal('appDialogModal');
    });
}

export function loadAppSettings() {
    try {
        const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (saved) {
            appSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
        }
    } catch {
        appSettings = { ...DEFAULT_SETTINGS };
    }
    applyAppSettings(false);
    return appSettings;
}

export function saveAppSettings(triggerRefresh = true) {
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(appSettings));
    } catch {
        // ignore storage quota errors
    }
    applyAppSettings(triggerRefresh);
}

export function applyAppSettings(triggerRefresh = true) {
    const isDark = Boolean(appSettings.darkMode);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-color-theme', appSettings.theme || 'default');
    document.body.classList.toggle('dark-mode', isDark);

    const headerDarkBtn = document.getElementById('headerDarkToggle');
    if (headerDarkBtn) {
        headerDarkBtn.innerHTML = icon(isDark ? 'sun' : 'moon', 16);
        headerDarkBtn.title = isDark ? 'उज्यालो मोड (Light)' : 'अँध्यारो मोड (Dark)';
    }

    const themeSelects = [document.getElementById('settingsThemeSelect'), document.getElementById('themeSelector')];
    themeSelects.forEach(sel => {
        if (sel) sel.value = appSettings.theme || 'default';
    });

    const darkSwitch = document.getElementById('settingsDarkMode');
    if (darkSwitch) darkSwitch.checked = isDark;

    const autoRefreshSwitch = document.getElementById('settingsAutoRefresh');
    if (autoRefreshSwitch) autoRefreshSwitch.checked = Boolean(appSettings.autoRefresh);

    const autoRefreshToggle = document.getElementById('autoRefreshToggle');
    if (autoRefreshToggle) {
        autoRefreshToggle.classList.toggle('is-active', Boolean(appSettings.autoRefresh));
        autoRefreshToggle.setAttribute('aria-pressed', String(Boolean(appSettings.autoRefresh)));
    }

    if (triggerRefresh && typeof window.onSettingsUpdated === 'function') {
        window.onSettingsUpdated();
    }
}

export function initVoiceAndCounters(root = document) {
    // Word counters
    root.querySelectorAll('textarea[data-max-words]').forEach(area => {
        if (area.dataset.counterBound) return;
        area.dataset.counterBound = '1';
        const max = Number(area.dataset.maxWords || 100);
        const counterId = area.dataset.counterId;
        const counterEl = counterId ? document.getElementById(counterId) : null;

        const update = () => {
            const words = countWords(area.value);
            if (words > max) {
                const truncated = area.value.trim().split(/\s+/).slice(0, max).join(' ');
                area.value = truncated + ' ';
            }
            if (counterEl) {
                const cur = Math.min(words, max);
                counterEl.textContent = `${toNepaliDigits(cur)} / ${toNepaliDigits(max)} शब्द`;
                counterEl.classList.toggle('is-limit', cur >= max);
            }
        };
        area.addEventListener('input', update);
        update();
    });

    // Clear input buttons
    root.querySelectorAll('[data-clear-target]').forEach(btn => {
        if (btn.dataset.clearBound) return;
        btn.dataset.clearBound = '1';
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.clearTarget);
            if (!target) return;
            target.value = '';
            target.dispatchEvent(new Event('input', { bubbles: true }));
            target.focus();
        });
    });

    // Voice typing (Web Speech API - ne-NP)
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    root.querySelectorAll('[data-voice-target]').forEach(btn => {
        if (btn.dataset.voiceBound) return;
        btn.dataset.voiceBound = '1';
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.voiceTarget);
            if (!target) return;
            if (!SpeechRec) {
                showToast('तपाईंको ब्राउजरमा आवाजबाट टाइप गर्ने सुविधा उपलब्ध छैन।', 'warning');
                return;
            }
            const recognition = new SpeechRec();
            recognition.lang = 'ne-NP';
            recognition.interimResults = false;
            btn.classList.add('is-listening');
            showToast('बोल्नुहोस्... आवाज रेकर्ड हुँदैछ', 'info', 2500);

            recognition.onresult = (event) => {
                const transcript = event.results[0]?.[0]?.transcript || '';
                if (transcript) {
                    const existing = target.value.trim();
                    target.value = existing ? `${existing} ${transcript}` : transcript;
                    target.dispatchEvent(new Event('input', { bubbles: true }));
                }
            };
            recognition.onerror = () => {
                btn.classList.remove('is-listening');
                showToast('आवाज पहिचान गर्न समस्या भयो।', 'error');
            };
            recognition.onend = () => {
                btn.classList.remove('is-listening');
            };
            recognition.start();
        });
    });
}

export function animateCounter(el, target) {
    if (!el || isNaN(target)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || target === 0) {
        el.textContent = toNepaliDigits(target);
        return;
    }
    const duration = 380;
    const start = performance.now();
    const step = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(target * eased);
        el.textContent = toNepaliDigits(current);
        if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
