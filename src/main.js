/**
 * Application Entry Point
 * Coordinates Auth State vs Workspace Shell, RBAC Navigation, Nepali Real-Time Clock,
 * Sidebar Collapse/Drawer, Tab Routing, Auto-Refresh & Global Event Listeners
 */

import {
    BS_MONTHS, BS_DAYS_NP, estimateCurrentBsDate, toNepaliDigits
} from './js/nepali-calendar.js';
import {
    appState, getCurrentUserSession, clearUserSession, isAdminRole,
    fetchAllDashboardData, fetchSchedules, loadCachedDashboardData,
    syncPendingData, updatePendingSyncUI
} from './js/api.js';
import { initForms, renderScheduleList } from './js/forms.js';
import { initDashboard, applyDashboardFilters } from './js/dashboard.js';
import { initPptxReport } from './js/pptx.js';
import { rerenderAllCharts } from './js/charts.js';
import { initAuth, initAdminPanels, loadAllUsers, loadAuditLog } from './js/admin.js';
import {
    appSettings, loadAppSettings, saveAppSettings, icon,
    showToast, showConfirmModal, closeModal
} from './js/ui.js';

let autoRefreshTimer = null;
let clockInterval = null;

document.addEventListener('DOMContentLoaded', () => {
    loadAppSettings(false);
    initAuth(onUserAuthenticated);
    initAdminPanels();
    initForms(() => {
        applyDashboardFilters();
        renderScheduleList();
    });
    initDashboard();
    initPptxReport();
    initShellControls();
    initRealtimeClock();
    initConnectivityWatchers();

    window.onSettingsUpdated = () => {
        rerenderAllCharts();
        configureAutoRefresh();
    };

    window.refreshAllDashboardData = refreshAllDashboardData;
    window.switchAppTab = switchAppTab;

    const existingUser = getCurrentUserSession();
    if (existingUser) {
        onUserAuthenticated(existingUser);
    } else {
        showAuthView();
    }
});

function showAuthView() {
    const authView = document.getElementById('auth-view');
    const appView = document.getElementById('app-view');
    if (authView) authView.style.display = 'grid';
    if (appView) appView.style.display = 'none';
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
    }
}

function showAppView(user) {
    const authView = document.getElementById('auth-view');
    const appView = document.getElementById('app-view');
    if (authView) authView.style.display = 'none';
    if (appView) appView.style.display = 'flex';

    applyRoleVisibility(user);
    loadCachedDashboardData();
    applyDashboardFilters();
    renderScheduleList();
    switchAppTab('dashboard-tab');
    refreshAllDashboardData({ silent: true });
    configureAutoRefresh();
}

function onUserAuthenticated(user) {
    showAppView(user);
}

function setMobileSidebarOpen(open) {
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const toggle = document.getElementById('mobileSidebarToggle');

    if (open) {
        sidebar?.classList.remove('is-collapsed');
    } else {
        sidebar?.classList.toggle('is-collapsed', localStorage.getItem('nvc_sidebar_collapsed') === 'true');
    }
    sidebar?.classList.toggle('is-mobile-open', open);
    backdrop?.classList.toggle('is-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.setAttribute('aria-label', open ? 'साइडबार बन्द गर्नुहोस्' : 'साइडबार खोल्नुहोस्');
}

function applyRoleVisibility(user) {
    const role = String(user?.role || 'user').toLowerCase().trim();
    const isAdmin = isAdminRole(role);

    document.querySelectorAll('.admin-only').forEach(el => {
        el.style.display = isAdmin ? '' : 'none';
    });

    const nameEl = document.getElementById('userNameDisplay');
    const roleEl = document.getElementById('userRoleDisplay');

    const roleLabel = isAdmin ? 'प्रशासक (Admin)'
        : role === 'province_admin' ? 'प्रदेश प्रशासक'
        : role === 'district_admin' ? 'जिल्ला प्रशासक'
        : 'स्थानीय प्रयोगकर्ता';

    if (nameEl) nameEl.textContent = user.fullName || user.username || 'प्रयोगकर्ता';
    if (roleEl) roleEl.textContent = roleLabel;
}

export function switchAppTab(tabId) {
    document.querySelectorAll('.app-panel').forEach(p => {
        p.classList.toggle('is-active', p.id === tabId);
    });
    document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.tab === tabId);
    });

    // Close mobile sidebar after selection
    setMobileSidebarOpen(false);

    if (tabId === 'dashboard-tab') {
        requestAnimationFrame(() => rerenderAllCharts());
    } else if (tabId === 'schedule-tab') {
        fetchSchedules().then(renderScheduleList);
    } else if (tabId === 'user-management-tab') {
        loadAllUsers();
    } else if (tabId === 'audit-log-tab') {
        loadAuditLog();
    }
}

async function refreshAllDashboardData({ silent = false } = {}) {
    const btn = document.getElementById('headerRefreshBtn');
    btn?.classList.add('is-spinning');
    const res = await fetchAllDashboardData({ silent });
    await fetchSchedules();
    applyDashboardFilters();
    renderScheduleList();
    btn?.classList.remove('is-spinning');
    if (!silent && res.ok) {
        showToast('तथ्याङ्क अद्यावधिक गरियो।', 'success');
    }
}

function initShellControls() {
    // Nav tab buttons
    document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
        btn.addEventListener('click', () => switchAppTab(btn.dataset.tab));
    });

    // Sidebar collapse
    const sidebar = document.getElementById('appSidebar');
    const collapseBtn = document.getElementById('desktopSidebarToggle');
    const savedCollapse = localStorage.getItem('nvc_sidebar_collapsed') === 'true';
    if (savedCollapse && sidebar) sidebar.classList.add('is-collapsed');

    collapseBtn?.addEventListener('click', () => {
        if (!sidebar) return;
        const collapsed = sidebar.classList.toggle('is-collapsed');
        localStorage.setItem('nvc_sidebar_collapsed', String(collapsed));
        setTimeout(() => rerenderAllCharts(), 240);
    });

    // Mobile drawer
    const closeMobileBtn = document.getElementById('closeMobileMenuBtn');
    const backdrop = document.getElementById('sidebarBackdrop');
    const mobileToggle = document.getElementById('mobileSidebarToggle');
    mobileToggle?.addEventListener('click', () => {
        setMobileSidebarOpen(!sidebar?.classList.contains('is-mobile-open'));
    });
    closeMobileBtn?.addEventListener('click', () => setMobileSidebarOpen(false));
    backdrop?.addEventListener('click', () => setMobileSidebarOpen(false));

    // Header Actions
    document.getElementById('headerDarkToggle')?.addEventListener('click', () => {
        appSettings.darkMode = !appSettings.darkMode;
        saveAppSettings(true);
    });

    document.getElementById('autoRefreshToggle')?.addEventListener('click', () => {
        appSettings.autoRefresh = !appSettings.autoRefresh;
        saveAppSettings(true);
        showToast(appSettings.autoRefresh ? 'अटो-रिफ्रेस (३० सेकेन्ड) सक्रिय गरियो।' : 'अटो-रिफ्रेस बन्द गरियो।', 'info');
    });

    document.getElementById('headerRefreshBtn')?.addEventListener('click', () => refreshAllDashboardData({ silent: false }));

    // Logout
    document.getElementById('logoutBtn')?.addEventListener('click', async () => {
        const ok = await showConfirmModal({
            title: 'लगआउट गर्नुहोस्',
            message: 'के तपाईं प्रणालीबाट बाहिर निस्कन (लगआउट) चाहनुहुन्छ?',
            confirmText: 'लगआउट',
            cancelText: 'रद्द'
        });
        if (!ok) return;
        clearUserSession();
        showAuthView();
        showToast('सफलतापूर्वक लगआउट भयो।', 'info');
    });

    // Global ESC key closes top-most modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal-overlay').forEach(m => {
                if (m.style.display === 'flex') closeModal(m.id);
            });
        }
    });

    // Backdrop click closes modal
    document.querySelectorAll('.modal-overlay').forEach(m => {
        m.addEventListener('click', (e) => {
            if (e.target === m) closeModal(m.id);
        });
    });
}

function configureAutoRefresh() {
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
    }
    if (appSettings.autoRefresh && getCurrentUserSession()) {
        autoRefreshTimer = setInterval(() => {
            refreshAllDashboardData({ silent: true });
        }, 30000);
    }
}

function initRealtimeClock() {
    const update = () => {
        const now = new Date();
        const bs = estimateCurrentBsDate(now);
        const dateStr = `${toNepaliDigits(bs.year)} ${BS_MONTHS[bs.month - 1]} ${toNepaliDigits(bs.day)}, ${BS_DAYS_NP[now.getDay()]}`;
        const hh = toNepaliDigits(String(now.getHours()).padStart(2, '0'));
        const mm = toNepaliDigits(String(now.getMinutes()).padStart(2, '0'));
        const ss = toNepaliDigits(String(now.getSeconds()).padStart(2, '0'));

        const dateEl = document.getElementById('clockNepaliDate');
        const timeEl = document.getElementById('clockNepaliTime');
        if (dateEl) dateEl.textContent = dateStr;
        if (timeEl) timeEl.textContent = `${hh}:${mm}:${ss}`;
    };
    update();
    if (!clockInterval) clockInterval = setInterval(update, 1000);
}

function initConnectivityWatchers() {
    const badge = document.getElementById('offlineBadge');
    const syncUi = () => {
        const online = navigator.onLine;
        appState.isOnline = online;
        if (badge) badge.style.display = online ? 'none' : 'inline-flex';
        updatePendingSyncUI();
    };
    window.addEventListener('online', () => {
        syncUi();
        syncPendingData().then(res => {
            if (res.synced > 0) refreshAllDashboardData({ silent: true });
        });
    });
    window.addEventListener('offline', syncUi);
    syncUi();
}
