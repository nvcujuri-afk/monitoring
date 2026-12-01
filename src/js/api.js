/**
 * National Vigilance Centre (राष्ट्रिय सतर्कता केन्द्र)
 * Apps Script API Client, Local Storage Cache, Offline Sync Queue, Session & RBAC Helpers
 */

import { PROVINCE, getVal, findProvinceIdByNameOrId } from './metadata.js';
import { showToast } from './ui.js';

export const DATA_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbz40byrKkc4Q0sdydfRCoYKdrHCpzpxWTjQvTcEkiPZo_WhBqUzeaW_Wr18ksi1_PhZ/exec';
export const AUTH_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbz40byrKkc4Q0sdydfRCoYKdrHCpzpxWTjQvTcEkiPZo_WhBqUzeaW_Wr18ksi1_PhZ/exec';

export function getDataScriptUrl() {
    const custom = localStorage.getItem('nvc_data_script_url') || '';
    return custom.trim() || DATA_SCRIPT_URL;
}

export function getAuthScriptUrl() {
    const customAuth = localStorage.getItem('nvc_auth_script_url') || '';
    if (customAuth.trim()) return customAuth.trim();
    const customData = localStorage.getItem('nvc_data_script_url') || '';
    if (customData.trim()) return customData.trim();
    return AUTH_SCRIPT_URL;
}

export const STORAGE_KEYS = {
    SURVEY: 'surveyData_nsc_full',
    MONITORING: 'monitoringData_nsc',
    ATTENDANCE: 'attendanceData_nsc',
    PROJECT: 'projectMonitoringData_nsc',
    SCHEDULES: 'scheduleMonitoringData_nsc',
    USERS: 'usersData_nsc',
    AUDIT: 'auditLogData_nsc',
    PENDING_SYNC: 'nsc_pending_sync',
    DISMISSED_ALERTS: 'nsc_dismissed_vacancy_alerts'
};

export const appState = {
    allSubmissions: [],
    allMonitorings: [],
    allAttendance: [],
    allProjects: [],
    allSchedules: [],
    allUsers: [],
    pendingRegistrations: [],
    passwordResets: [],
    auditLogs: [],
    filteredSubmissions: [],
    filteredMonitorings: [],
    filteredAttendance: [],
    filteredProjects: [],
    currentDashboardView: 'survey',
    currentPage: 1,
    itemsPerPage: 20,
    monitoringSelectedField: 'm_q1',
    currentTableData: [],
    currentTableType: 'survey',
    currentSort: { key: '', dir: 'desc' },
    activeTagFilter: '',
    showAllVacancyAlerts: false,
    chartDisplayMode: 'count', // 'count' | 'percent'
    globalChartType: 'auto',   // 'auto' | 'bar' | 'horizontalBar' | 'pie' | 'doughnut' | 'line'
    lastAiSummaryPayload: null,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSyncing: false
};

export function getCurrentUserSession() {
    try {
        if (sessionStorage.getItem('isLoggedIn') !== 'true') return null;
        const raw = sessionStorage.getItem('loggedInUser');
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export function saveUserSession(user) {
    sessionStorage.setItem('isLoggedIn', 'true');
    sessionStorage.setItem('loggedInUser', JSON.stringify(user));
    sessionStorage.setItem('loginTime', new Date().toISOString());
}

export function clearUserSession() {
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('loggedInUser');
    sessionStorage.removeItem('loginTime');
    localStorage.removeItem('login_remember');
    localStorage.removeItem('login_username');
}

export function getCurrentUserVisibilityContext() {
    const user = getCurrentUserSession();
    if (!user) return { role: 'guest', province: '', district: '', localLevel: '' };
    const role = String(user.role || 'user').toLowerCase().trim();
    return {
        role,
        username: user.username || '',
        fullName: user.fullName || '',
        province: String(user.province || '').trim(),
        district: String(user.district || '').trim(),
        localLevel: String(user.localLevel || '').trim()
    };
}

export function isAdminRole(role) {
    const r = String(role || '').toLowerCase().trim();
    return r === 'admin' || r === 'superadmin';
}

export function normalizeProvinceValue(val) {
    if (!val) return '';
    const s = String(val).trim();
    if (PROVINCE[s]) return PROVINCE[s];
    const id = findProvinceIdByNameOrId(s);
    return id ? PROVINCE[id] : s;
}

export function shouldShowRecordForCurrentUser(record, type = 'survey') {
    const ctx = getCurrentUserVisibilityContext();
    if (isAdminRole(ctx.role) || ctx.role === 'guest') return true;

    let pVal = '';
    let dVal = '';
    let lVal = '';

    if (type === 'monitoring') {
        pVal = getVal(record, 'm_pradesh', 'प्रदेश');
        dVal = getVal(record, 'm_jilla', 'जिल्ला');
        lVal = getVal(record, 'm_sthaaniya', 'स्थानीय तह');
    } else if (type === 'attendance') {
        pVal = getVal(record, 'pradesh', 'प्रदेश');
        dVal = getVal(record, 'jilla', 'जिल्ला');
        lVal = getVal(record, 'sthaaniya', 'स्थानीय तह');
    } else if (type === 'project-monitoring') {
        pVal = getVal(record, 'pm_pradesh', 'प्रदेश');
        dVal = getVal(record, 'pm_jilla', 'जिल्ला');
        lVal = getVal(record, 'pm_sthaaniya_taha', 'स्थानीय तह');
    } else if (type === 'schedule-monitoring') {
        pVal = record.sched_pradesh || '';
        dVal = record.sched_jilla || '';
        lVal = record.sched_sthaaniya || '';
    } else {
        pVal = getVal(record, 'pradesh', 'प्रदेश');
        dVal = getVal(record, 'jilla', 'जिल्ला');
        lVal = getVal(record, 'sthaaniya_taha', 'स्थानीय तह');
    }

    if (ctx.role === 'province_admin' && ctx.province) {
        const rp = normalizeProvinceValue(pVal);
        const cp = normalizeProvinceValue(ctx.province);
        return rp === cp;
    }
    if (ctx.role === 'district_admin' && ctx.district) {
        return String(dVal).trim() === ctx.district;
    }
    if ((ctx.role === 'user' || ctx.role === 'local_level_user') && ctx.localLevel) {
        return String(lVal).trim() === ctx.localLevel;
    }
    return true;
}

export function isCountableAttendanceEntry(row) {
    if (!row || typeof row !== 'object') return false;
    const rank = String(row.rank || '').trim();
    const symbol = String(row.symbol || '').trim();
    const name = String(row.name || '').trim();
    const hasVal = v => v !== '' && v !== '0' && v !== '-' && v !== 'छैन';
    return hasVal(rank) || hasVal(symbol) || hasVal(name);
}

export function normalizeAttendanceCategory(category) {
    const value = String(category || '').trim();
    const aliases = {
        'अनुपस्थित': 'अनुपस्थित/ढिला',
        'ढिला आउने': 'अनुपस्थित/ढिला',
        'अनुपस्थित/ढिला आउने': 'अनुपस्थित/ढिला',
        'अनुगमन मितिमा अनुपस्थित/ढिला': 'अनुपस्थित/ढिला',
        'अनुगमन मितिमा अनुपस्थित/ढिला आउने': 'अनुपस्थित/ढिला',
        'अघिल्लो मितिमा अनुपस्थित/ढिला': 'अघिल्लो मितिमा अनुपस्थित',
        'अघिल्लो मितिमा अनुपस्थित/ढिला आउने': 'अघिल्लो मितिमा अनुपस्थित',
        'हाजिर भई कार्यकक्षमा नभेटिएको': 'कार्यकक्षमा नभेटिएको',
        'पोशाक नलगाएका': 'तोकिएको पोशाक नलगाएको',
        'बिदा / काज': '',
        'अन्य': ''
    };
    return Object.prototype.hasOwnProperty.call(aliases, value) ? aliases[value] : value;
}

export function normalizeMonitoringRecord(rec) {
    if (!rec || typeof rec !== 'object') return rec;
    const copy = { ...rec };
    if (copy.m_pradesh && PROVINCE[String(copy.m_pradesh).trim()]) {
        copy.m_pradesh = PROVINCE[String(copy.m_pradesh).trim()];
    }
    if (!copy.monitor_name && copy.m_monitor_name) copy.monitor_name = copy.m_monitor_name;
    if (!copy.monitor_rank && copy.m_monitor_designation) copy.monitor_rank = copy.m_monitor_designation;
    return copy;
}

export async function requestAppsScript(payload = {}, options = {}) {
    const {
        url = getDataScriptUrl(),
        method = 'POST',
        timeoutMs = 30000
    } = options;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        if (method === 'GET') {
            const params = new URLSearchParams();
            Object.entries(payload).forEach(([k, v]) => {
                if (v !== undefined && v !== null) {
                    params.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
                }
            });
            const reqUrl = params.toString() ? `${url}?${params.toString()}` : url;
            const res = await fetch(reqUrl, { method: 'GET', signal: controller.signal });
            const text = await res.text();
            try { return JSON.parse(text); } catch { return { raw: text, status: res.ok ? 'success' : 'error' }; }
        }

        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload),
                signal: controller.signal
            });
            const text = await res.text();
            try { return JSON.parse(text); } catch { return { raw: text, status: text.startsWith('Error') ? 'error' : 'success' }; }
        } catch (postErr) {
            // Fallback to GET query if CORS/network rejects POST preflight
            if (postErr.name === 'AbortError') throw postErr;
            const params = new URLSearchParams();
            Object.entries(payload).forEach(([k, v]) => {
                if (v !== undefined && v !== null) {
                    params.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
                }
            });
            const res = await fetch(`${url}?${params.toString()}`, { method: 'GET', signal: controller.signal });
            const text = await res.text();
            try { return JSON.parse(text); } catch { return { raw: text, status: text.startsWith('Error') ? 'error' : 'success' }; }
        }
    } finally {
        clearTimeout(timer);
    }
}

export function loadCachedDashboardData() {
    try {
        const s = JSON.parse(localStorage.getItem(STORAGE_KEYS.SURVEY) || '[]');
        const m = JSON.parse(localStorage.getItem(STORAGE_KEYS.MONITORING) || '[]');
        const a = JSON.parse(localStorage.getItem(STORAGE_KEYS.ATTENDANCE) || '[]');
        const p = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROJECT) || '[]');
        const sc = JSON.parse(localStorage.getItem(STORAGE_KEYS.SCHEDULES) || '[]');

        appState.allSubmissions = Array.isArray(s) ? s : [];
        appState.allMonitorings = Array.isArray(m) ? m.map(normalizeMonitoringRecord) : [];
        appState.allAttendance = Array.isArray(a) ? a : [];
        appState.allProjects = Array.isArray(p) ? p : [];
        appState.allSchedules = Array.isArray(sc) ? sc : [];
    } catch {
        // ignore invalid cache
    }
}

export function saveDashboardCache() {
    try {
        localStorage.setItem(STORAGE_KEYS.SURVEY, JSON.stringify(appState.allSubmissions));
        localStorage.setItem(STORAGE_KEYS.MONITORING, JSON.stringify(appState.allMonitorings));
        localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(appState.allAttendance));
        localStorage.setItem(STORAGE_KEYS.PROJECT, JSON.stringify(appState.allProjects));
        localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify(appState.allSchedules));
    } catch {
        // ignore storage quota errors
    }
}

export function getPendingSyncQueue() {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.PENDING_SYNC);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

export function addToPendingSync(record) {
    const queue = getPendingSyncQueue();
    queue.push({ ...record, queuedAt: new Date().toISOString() });
    try {
        localStorage.setItem(STORAGE_KEYS.PENDING_SYNC, JSON.stringify(queue));
    } catch {
        // ignore
    }
    updatePendingSyncUI();
}

export function updatePendingSyncUI() {
    const count = getPendingSyncQueue().length;
    const badge = document.getElementById('pendingSyncBadge');
    const settingsCount = document.getElementById('pendingSyncCount');
    if (badge) {
        badge.textContent = String(count);
        badge.style.display = count > 0 ? 'inline-flex' : 'none';
    }
    if (settingsCount) {
        settingsCount.textContent = String(count);
    }
}

export async function syncPendingData() {
    const queue = getPendingSyncQueue();
    if (!queue.length || !navigator.onLine || appState.isSyncing) return { synced: 0, remaining: queue.length };

    appState.isSyncing = true;
    const remaining = [];
    let synced = 0;

    for (const item of queue) {
        try {
            const res = await requestAppsScript(item, { timeoutMs: 25000 });
            if (res && res.status === 'error') {
                remaining.push(item);
            } else {
                synced++;
            }
        } catch {
            remaining.push(item);
        }
    }

    try {
        localStorage.setItem(STORAGE_KEYS.PENDING_SYNC, JSON.stringify(remaining));
    } catch {
        // ignore
    }
    appState.isSyncing = false;
    updatePendingSyncUI();

    if (synced > 0) {
        showToast(`${synced} वटा अफलाइन रेकर्डहरू सफलतापूर्वक सिङ्क गरियो।`, 'success');
    }
    return { synced, remaining: remaining.length };
}

export async function fetchAllDashboardData({ silent = false } = {}) {
    const user = getCurrentUserSession();
    const payload = user ? { user_session: user } : {};

    try {
        const res = await requestAppsScript(payload, { method: 'GET', timeoutMs: 35000 });
        if (res && (Array.isArray(res.survey) || Array.isArray(res.surveyData) || Array.isArray(res.monitoring))) {
            const sData = res.survey || res.surveyData || [];
            const mData = res.monitoring || res.monitoringData || [];
            const aData = res.attendance || res.attendanceData || [];
            const pData = res.projectMonitoring || res.projectMonitoringData || [];

            appState.allSubmissions = Array.isArray(sData) ? sData : [];
            appState.allMonitorings = Array.isArray(mData) ? mData.map(normalizeMonitoringRecord) : [];
            appState.allAttendance = Array.isArray(aData) ? aData : [];
            appState.allProjects = Array.isArray(pData) ? pData : [];
            saveDashboardCache();
            return { ok: true, fromCache: false };
        }
        throw new Error('Invalid dashboard response');
    } catch (err) {
        loadCachedDashboardData();
        if (!silent) {
            showToast('सञ्चार जडान नहुँदा स्थानीय क्यासबाट तथ्याङ्क देखाइएको छ।', 'warning');
        }
        return { ok: false, fromCache: true, error: err };
    }
}

export async function fetchSchedules() {
    try {
        const res = await requestAppsScript({ action: 'get_schedules' }, { method: 'POST', timeoutMs: 25000 });
        if (res && Array.isArray(res.schedules)) {
            appState.allSchedules = res.schedules;
            saveDashboardCache();
            return res.schedules;
        }
    } catch {
        // fallback to cache
    }
    return appState.allSchedules;
}
