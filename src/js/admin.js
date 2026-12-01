/**
 * Authentication Flow (Login, Signup Request, Forgot Password, Change Password),
 * Admin User Management, Audit Log Viewer & Settings Panel
 */

import {
    PROVINCE, populateProvinceSelect, populateMinistrySelect,
    updateDistrictSelect, updateMunicipalitySelect, findProvinceIdByNameOrId
} from './metadata.js';
import { toNepaliDigits } from './nepali-calendar.js';
import {
    getDataScriptUrl, getAuthScriptUrl, STORAGE_KEYS, appState,
    requestAppsScript, saveUserSession, getCurrentUserSession,
    clearUserSession, syncPendingData, updatePendingSyncUI
} from './api.js';
import {
    appSettings, saveAppSettings, icon, escapeHtml, showToast,
    showLoading, hideLoading, openModal, closeModal, showConfirmModal, showAlertModal
} from './ui.js';

let authSuccessCallback = null;
let auditCurrentPage = 1;
const AUDIT_PER_PAGE = 20;

export function initAuth(onAuthSuccess) {
    authSuccessCallback = onAuthSuccess;

    // Show/hide password buttons
    document.querySelectorAll('[data-toggle-pw]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.togglePw);
            if (!target) return;
            target.type = target.type === 'password' ? 'text' : 'password';
            btn.classList.toggle('is-active', target.type === 'text');
        });
    });

    // Restore remembered username
    const remUser = localStorage.getItem('login_username');
    const remFlag = localStorage.getItem('login_remember') === 'true';
    const userInput = document.getElementById('loginUsername');
    const remCheck = document.getElementById('rememberMe');
    if (remFlag && remUser && userInput) {
        userInput.value = remUser;
        if (remCheck) remCheck.checked = true;
    }

    // Signup cascades
    populateMinistrySelect(document.getElementById('signupMinistry'));
    const sProv = document.getElementById('signupProvince');
    const sDist = document.getElementById('signupDistrict');
    const sLoc = document.getElementById('signupLocalLevel');
    populateProvinceSelect(sProv);
    sProv?.addEventListener('change', () => updateDistrictSelect(sProv, sDist, sLoc));
    sDist?.addEventListener('change', () => updateMunicipalitySelect(sProv, sDist, sLoc));

    // Auth modal triggers
    document.getElementById('openSignupModalBtn')?.addEventListener('click', () => openModal('signupModal'));
    document.getElementById('openForgotModalBtn')?.addEventListener('click', () => openModal('forgotModal'));
    document.getElementById('closeSignupModalBtn')?.addEventListener('click', () => closeModal('signupModal'));
    document.getElementById('closeForgotModalBtn')?.addEventListener('click', () => closeModal('forgotModal'));
    document.getElementById('closeAuthChangePwBtn')?.addEventListener('click', () => closeModal('authChangePasswordModal'));

    document.getElementById('loginForm')?.addEventListener('submit', handleLoginSubmit);
    document.getElementById('signupForm')?.addEventListener('submit', handleSignupSubmit);
    document.getElementById('forgotForm')?.addEventListener('submit', handleForgotSubmit);
    document.getElementById('authChangePasswordForm')?.addEventListener('submit', handleForcedChangePassword);
}

async function handleLoginSubmit(e) {
    e.preventDefault();
    const username = document.getElementById('loginUsername')?.value.trim() || '';
    const password = document.getElementById('loginPassword')?.value || '';
    const remember = document.getElementById('rememberMe')?.checked || false;

    if (!username || !password) {
        showToast('कृपया युजरनेम र पासवर्ड प्रविष्ट गर्नुहोस्।', 'warning');
        return;
    }

    const btn = document.getElementById('loginBtn');
    if (btn) btn.disabled = true;
    showLoading('प्रमाणिकरण गरिँदैछ...');

    try {
        let user = null;
        try {
            const res = await requestAppsScript(
                { action: 'check_login', username, password },
                { url: getAuthScriptUrl(), method: 'GET', timeoutMs: 22000 }
            );
            if (res && res.status === 'success' && res.user) {
                user = res.user;
            } else if (res && res.status === 'error') {
                // Local superadmin emergency fallback when offline or sheet empty
                if (username === 'admin' && password === 'nvc123') {
                    user = { username: 'admin', role: 'admin', fullName: 'System Administrator', mustChangePassword: false };
                } else {
                    throw new Error(res.message || 'अवैध युजरनेम वा पासवर्ड।');
                }
            }
        } catch (netErr) {
            if (username === 'admin' && password === 'nvc123') {
                user = { username: 'admin', role: 'admin', fullName: 'System Administrator', mustChangePassword: false };
            } else {
                throw netErr;
            }
        }

        if (!user) throw new Error('लगइन असफल भयो।');

        if (remember) {
            localStorage.setItem('login_remember', 'true');
            localStorage.setItem('login_username', username);
        } else {
            localStorage.removeItem('login_remember');
            localStorage.removeItem('login_username');
        }

        if (user.mustChangePassword === true || user.mustChangePassword === 'true') {
            hideLoading();
            sessionStorage.setItem('pendingPasswordChangeUser', JSON.stringify(user));
            openModal('authChangePasswordModal');
            showToast('सुरक्षाका लागि कृपया पहिले पासवर्ड परिवर्तन गर्नुहोस्।', 'warning');
            return;
        }

        saveUserSession(user);
        showToast('सफलतापूर्वक लगइन भयो।', 'success');
        if (typeof authSuccessCallback === 'function') authSuccessCallback(user);
    } catch (err) {
        showToast(err.message || 'युजरनेम वा पासवर्ड मिलेन।', 'error');
    } finally {
        hideLoading();
        if (btn) btn.disabled = false;
    }
}

async function handleSignupSubmit(e) {
    e.preventDefault();
    const provId = document.getElementById('signupProvince')?.value || '';
    const payload = {
        action: 'signup',
        fullName: document.getElementById('signupFullName')?.value.trim() || '',
        email: document.getElementById('signupEmail')?.value.trim() || '',
        mobile: document.getElementById('signupMobile')?.value.trim() || '',
        ministry: document.getElementById('signupMinistry')?.value || '',
        province: PROVINCE[provId] || provId,
        district: document.getElementById('signupDistrict')?.value || '',
        localLevel: document.getElementById('signupLocalLevel')?.value || '',
        office: document.getElementById('signupOffice')?.value.trim() || ''
    };

    showLoading('दर्ता अनुरोध पठाइँदैछ...');
    try {
        const res = await requestAppsScript(payload, { url: getDataScriptUrl(), timeoutMs: 25000 });
        if (res && res.status === 'success') {
            closeModal('signupModal');
            e.target.reset();
            showAlertModal({
                title: 'दर्ता अनुरोध सफल',
                message: res.message || 'तपाईंको अनुरोध एडमिन स्वीकृतिको लागि पठाइएको छ।',
                type: 'success'
            });
        } else {
            throw new Error(res?.message || 'दर्ता अनुरोध पठाउन समस्या भयो।');
        }
    } catch (err) {
        showToast(err.message || 'दर्ता अनुरोध असफल भयो।', 'error');
    } finally {
        hideLoading();
    }
}

async function handleForgotSubmit(e) {
    e.preventDefault();
    const username = document.getElementById('forgotUsername')?.value.trim() || '';
    if (!username) return;
    showLoading('अनुरोध पठाइँदैछ...');
    try {
        const res = await requestAppsScript({ action: 'forgot_password', username });
        if (res && res.status === 'success') {
            closeModal('forgotModal');
            e.target.reset();
            showAlertModal({
                title: 'पासवर्ड रिसेट अनुरोध',
                message: res.message || 'अस्थायी पासवर्ड अनुरोध एडमिन समक्ष पठाइएको छ।',
                type: 'success'
            });
        } else {
            throw new Error(res?.message || 'प्रयोगकर्ता फेला परेन।');
        }
    } catch (err) {
        showToast(err.message || 'अनुरोध असफल भयो।', 'error');
    } finally {
        hideLoading();
    }
}

async function handleForcedChangePassword(e) {
    e.preventDefault();
    const pendingRaw = sessionStorage.getItem('pendingPasswordChangeUser');
    const pendingUser = pendingRaw ? JSON.parse(pendingRaw) : null;
    if (!pendingUser) return;

    const currentPassword = document.getElementById('authCurrentPassword')?.value || '';
    const newPassword = document.getElementById('authNewPassword')?.value || '';
    const confirmPassword = document.getElementById('authConfirmPassword')?.value || '';

    if (newPassword !== confirmPassword || newPassword.length < 6) {
        showToast('नयाँ पासवर्ड कम्तीमा ६ अक्षरको र दुवै बक्समा समान हुनुपर्छ।', 'warning');
        return;
    }

    showLoading('पासवर्ड परिवर्तन गरिँदैछ...');
    try {
        const res = await requestAppsScript({
            action: 'change_password',
            username: pendingUser.username,
            currentPassword,
            newPassword
        });
        if (res && res.status === 'success') {
            pendingUser.mustChangePassword = false;
            sessionStorage.removeItem('pendingPasswordChangeUser');
            saveUserSession(pendingUser);
            closeModal('authChangePasswordModal');
            e.target.reset();
            showToast('पासवर्ड परिवर्तन भयो।', 'success');
            if (typeof authSuccessCallback === 'function') authSuccessCallback(pendingUser);
        } else {
            throw new Error(res?.message || 'हालको पासवर्ड मिलेन।');
        }
    } catch (err) {
        showToast(err.message || 'पासवर्ड परिवर्तन असफल भयो।', 'error');
    } finally {
        hideLoading();
    }
}

/* ==================== ADMIN & UTILITY TABS ==================== */
export function initAdminPanels() {
    // Users Management
    document.getElementById('loadUsersBtn')?.addEventListener('click', loadAllUsers);
    document.getElementById('loadPendingRegBtn')?.addEventListener('click', loadPendingRegistrations);
    document.getElementById('loadResetReqBtn')?.addEventListener('click', loadPasswordResets);
    document.getElementById('openCreateUserModalBtn')?.addEventListener('click', () => openUserFormModal(null));
    document.getElementById('closeUserFormModalBtn')?.addEventListener('click', () => closeModal('userFormModal'));
    document.getElementById('userSearchInput')?.addEventListener('input', renderUsersTable);
    document.getElementById('userForm')?.addEventListener('submit', handleUserFormSubmit);

    // User form province/district cascade
    const uProv = document.getElementById('ufProvince');
    const uDist = document.getElementById('ufDistrict');
    const uLoc = document.getElementById('ufLocalLevel');
    populateProvinceSelect(uProv);
    populateMinistrySelect(document.getElementById('ufMinistry'));
    uProv?.addEventListener('change', () => updateDistrictSelect(uProv, uDist, uLoc));
    uDist?.addEventListener('change', () => updateMunicipalitySelect(uProv, uDist, uLoc));

    // Audit Log
    document.getElementById('loadAuditLogBtn')?.addEventListener('click', loadAuditLog);
    document.getElementById('auditSearchInput')?.addEventListener('input', () => {
        auditCurrentPage = 1;
        renderAuditLogTable();
    });
    document.getElementById('clearAuditLogBtn')?.addEventListener('click', clearAuditLog);

    // Settings
    document.getElementById('settingsThemeSelect')?.addEventListener('change', (e) => {
        appSettings.theme = e.target.value;
        saveAppSettings(true);
    });
    document.getElementById('settingsDarkMode')?.addEventListener('change', (e) => {
        appSettings.darkMode = e.target.checked;
        saveAppSettings(true);
    });
    document.getElementById('settingsAutoRefresh')?.addEventListener('change', (e) => {
        appSettings.autoRefresh = e.target.checked;
        saveAppSettings(true);
    });
    document.getElementById('manualSyncBtn')?.addEventListener('click', async () => {
        showLoading('अफलाइन डाटा सिङ्क हुँदैछ...');
        const res = await syncPendingData();
        hideLoading();
        if (res.synced === 0 && res.remaining === 0) {
            showToast('सिङ्क गर्न बाँकी कुनै डाटा छैन।', 'info');
        }
    });
    document.getElementById('clearCacheBtn')?.addEventListener('click', async () => {
        const ok = await showConfirmModal({
            title: 'स्थानीय क्यास सफा गर्नुहोस्',
            message: 'के तपाईं स्थानीय क्यास सफा गरी सर्भरबाट ताजा डाटा लोड गर्न चाहनुहुन्छ?',
            confirmText: 'सफा गर्नुहोस्',
            cancelText: 'रद्द'
        });
        if (!ok) return;
        [STORAGE_KEYS.SURVEY, STORAGE_KEYS.MONITORING, STORAGE_KEYS.ATTENDANCE, STORAGE_KEYS.PROJECT, STORAGE_KEYS.SCHEDULES].forEach(k => localStorage.removeItem(k));
        showToast('स्थानीय क्यास सफा गरियो।', 'success');
        if (typeof window.refreshAllDashboardData === 'function') window.refreshAllDashboardData();
    });

    // Google Sheet / Apps Script URL Settings
    const dataUrlInput = document.getElementById('dataScriptUrlInput');
    const authUrlInput = document.getElementById('authScriptUrlInput');
    if (dataUrlInput) dataUrlInput.value = localStorage.getItem('nvc_data_script_url') || '';
    if (authUrlInput) authUrlInput.value = localStorage.getItem('nvc_auth_script_url') || '';

    document.getElementById('saveAndTestScriptUrlBtn')?.addEventListener('click', async () => {
        const dUrl = dataUrlInput?.value.trim() || '';
        const aUrl = authUrlInput?.value.trim() || '';
        if (dUrl) localStorage.setItem('nvc_data_script_url', dUrl);
        else localStorage.removeItem('nvc_data_script_url');
        if (aUrl) localStorage.setItem('nvc_auth_script_url', aUrl);
        else localStorage.removeItem('nvc_auth_script_url');

        showLoading('Google Sheet जडान परीक्षण गरिँदैछ...');
        try {
            const res = await requestAppsScript({ action: 'ping' }, { url: getDataScriptUrl(), method: 'GET', timeoutMs: 20000 });
            if (res && res.status === 'success') {
                showToast(`जडान सफल भयो: ${res.spreadsheetName || 'Google Sheet'}`, 'success', 4500);
                if (typeof window.refreshAllDashboardData === 'function') window.refreshAllDashboardData({ silent: true });
            } else {
                throw new Error(res?.message || 'जडान परीक्षण असफल भयो।');
            }
        } catch (err) {
            showToast(err.message || 'Apps Script URL जडान हुन सकेन। Deployment अनुमति (Anyone) जाँच गर्नुहोस्।', 'error', 5000);
        } finally {
            hideLoading();
        }
    });

    document.getElementById('resetScriptUrlBtn')?.addEventListener('click', () => {
        localStorage.removeItem('nvc_data_script_url');
        localStorage.removeItem('nvc_auth_script_url');
        if (dataUrlInput) dataUrlInput.value = '';
        if (authUrlInput) authUrlInput.value = '';
        showToast('डिफल्ट Google Apps Script URL पुनर्स्थापना गरियो।', 'info');
    });

    // Dashboard Change Password
    document.getElementById('dashboardChangePasswordForm')?.addEventListener('submit', handleDashboardChangePassword);
    updatePendingSyncUI();
}

export async function loadAllUsers() {
    showLoading('प्रयोगकर्ता विवरण लोड हुँदैछ...');
    try {
        const res = await requestAppsScript({ action: 'get_all_users' }, { method: 'GET', timeoutMs: 25000 });
        appState.allUsers = Array.isArray(res?.users) ? res.users : [];
        renderUsersTable();
    } catch {
        showToast('प्रयोगकर्ता सूची लोड गर्न सकिएन।', 'error');
    } finally {
        hideLoading();
    }
}

async function loadPendingRegistrations() {
    showLoading('दर्ता अनुरोध लोड हुँदैछ...');
    try {
        const res = await requestAppsScript({ action: 'get_pending_registrations' }, { method: 'GET', timeoutMs: 25000 });
        appState.pendingRegistrations = Array.isArray(res?.users) ? res.users : [];
        renderPendingRegistrations();
    } catch {
        showToast('दर्ता अनुरोध लोड गर्न सकिएन।', 'error');
    } finally {
        hideLoading();
    }
}

async function loadPasswordResets() {
    showLoading('पासवर्ड रिसेट अनुरोध लोड हुँदैछ...');
    try {
        const res = await requestAppsScript({ action: 'get_password_reset_requests' }, { method: 'GET', timeoutMs: 25000 });
        appState.passwordResets = Array.isArray(res?.users) ? res.users : [];
        renderPasswordResets();
    } catch {
        showToast('पासवर्ड रिसेट सूची लोड गर्न सकिएन।', 'error');
    } finally {
        hideLoading();
    }
}

function renderUsersTable() {
    const container = document.getElementById('usersTableContainer');
    if (!container) return;
    const search = (document.getElementById('userSearchInput')?.value || '').trim().toLowerCase();
    const list = appState.allUsers.filter(u => !search || JSON.stringify(u).toLowerCase().includes(search));

    if (!list.length) {
        container.innerHTML = `<div class="muted-text">कुनै प्रयोगकर्ता फेला परेन।</div>`;
        return;
    }

    container.innerHTML = `
        <div class="table-scroll">
            <table class="data-table">
                <thead>
                    <tr><th>युजरनेम</th><th>पूरा नाम</th><th>भूमिका</th><th>कार्यक्षेत्र</th><th>स्थिति</th><th>कार्य</th></tr>
                </thead>
                <tbody>
                    ${list.map(u => `
                        <tr>
                            <td><strong>${escapeHtml(u.username)}</strong><div class="cell-sub">${escapeHtml(u.email || '')}</div></td>
                            <td>${escapeHtml(u.fullName || '—')}</td>
                            <td><span class="status-badge badge-info">${escapeHtml(u.role || 'user')}</span></td>
                            <td>${escapeHtml([u.province, u.district, u.localLevel].filter(Boolean).join(' / ') || 'केन्द्रीय')}</td>
                            <td><span class="status-badge ${u.status === 'active' ? 'badge-success' : 'badge-warning'}">${escapeHtml(u.status || 'active')}</span></td>
                            <td>
                                <div class="row-actions">
                                    <button type="button" class="btn-icon-sm edit-user-btn" data-user="${escapeHtml(u.username)}" title="सम्पादन">${icon('edit', 14)}</button>
                                    ${u.username !== 'admin' ? `<button type="button" class="btn-icon-sm btn-danger-ghost delete-user-btn" data-user="${escapeHtml(u.username)}" title="हटाउनुहोस्">${icon('trash', 14)}</button>` : ''}
                                </div>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.edit-user-btn').forEach(btn => {
        btn.onclick = () => {
            const u = appState.allUsers.find(x => x.username === btn.dataset.user);
            if (u) openUserFormModal(u);
        };
    });
    container.querySelectorAll('.delete-user-btn').forEach(btn => {
        btn.onclick = async () => {
            const uname = btn.dataset.user;
            const ok = await showConfirmModal({
                title: 'प्रयोगकर्ता हटाउनुहोस्',
                message: `के तपाईं प्रयोगकर्ता "${uname}" लाई हटाउन निश्चित हुनुहुन्छ?`,
                confirmText: 'हटाउनुहोस्',
                cancelText: 'रद्द',
                danger: true
            });
            if (!ok) return;
            await requestAppsScript({ action: 'delete_user', username: uname, adminUsername: getCurrentUserSession()?.username || 'admin' });
            showToast('प्रयोगकर्ता हटाइयो।', 'success');
            loadAllUsers();
        };
    });
}

function renderPendingRegistrations() {
    const container = document.getElementById('pendingRequestsContainer');
    if (!container) return;
    const list = appState.pendingRegistrations;
    if (!list.length) {
        container.innerHTML = `<div class="muted-text">कुनै विचाराधीन दर्ता अनुरोध छैन।</div>`;
        return;
    }
    container.innerHTML = list.map(u => `
        <div class="request-row">
            <div>
                <strong>${escapeHtml(u.fullName || u.username)}</strong> <span class="muted-text">(${escapeHtml(u.email || u.username)})</span>
                <div class="cell-sub">${escapeHtml([u.officeName, u.district, u.province].filter(Boolean).join(' • '))}</div>
            </div>
            <div class="row-actions">
                <button type="button" class="btn btn-primary btn-sm approve-reg-btn" data-user="${escapeHtml(u.username)}">स्वीकृत</button>
                <button type="button" class="btn btn-danger btn-sm reject-reg-btn" data-user="${escapeHtml(u.username)}">अस्वीकृत</button>
            </div>
        </div>
    `).join('');

    container.querySelectorAll('.approve-reg-btn').forEach(b => {
        b.onclick = async () => {
            showLoading('स्वीकृत गरिँदैछ...');
            const res = await requestAppsScript({ action: 'approve_user', username: b.dataset.user });
            hideLoading();
            showToast(res?.message || 'प्रयोगकर्ता स्वीकृत भयो।', res?.status === 'error' ? 'error' : 'success');
            loadPendingRegistrations();
            loadAllUsers();
        };
    });
    container.querySelectorAll('.reject-reg-btn').forEach(b => {
        b.onclick = async () => {
            await requestAppsScript({ action: 'reject_user', username: b.dataset.user });
            showToast('अनुरोध अस्वीकृत गरियो।', 'info');
            loadPendingRegistrations();
        };
    });
}

function renderPasswordResets() {
    const container = document.getElementById('pendingRequestsContainer');
    if (!container) return;
    const list = appState.passwordResets;
    if (!list.length) {
        container.innerHTML = `<div class="muted-text">कुनै पासवर्ड रिसेट अनुरोध छैन।</div>`;
        return;
    }
    container.innerHTML = list.map(u => `
        <div class="request-row">
            <div>
                <strong>${escapeHtml(u.fullName || u.username)}</strong> <span class="muted-text">(${escapeHtml(u.email || u.username)})</span>
            </div>
            <div class="row-actions">
                <button type="button" class="btn btn-primary btn-sm approve-reset-btn" data-user="${escapeHtml(u.username)}">अस्थायी पासवर्ड पठाउनुहोस्</button>
                <button type="button" class="btn btn-danger btn-sm reject-reset-btn" data-user="${escapeHtml(u.username)}">अस्वीकृत</button>
            </div>
        </div>
    `).join('');

    container.querySelectorAll('.approve-reset-btn').forEach(b => {
        b.onclick = async () => {
            showLoading('प्रक्रिया हुँदैछ...');
            const res = await requestAppsScript({ action: 'approve_password_reset', username: b.dataset.user });
            hideLoading();
            showToast(res?.message || 'पासवर्ड रिसेट स्वीकृत भयो।', res?.status === 'error' ? 'error' : 'success');
            loadPasswordResets();
        };
    });
    container.querySelectorAll('.reject-reset-btn').forEach(b => {
        b.onclick = async () => {
            await requestAppsScript({ action: 'reject_password_reset', username: b.dataset.user });
            showToast('अनुरोध अस्वीकृत गरियो।', 'info');
            loadPasswordResets();
        };
    });
}

function openUserFormModal(user) {
    const form = document.getElementById('userForm');
    if (!form) return;
    form.reset();
    const isEdit = Boolean(user);
    form.dataset.mode = isEdit ? 'edit' : 'create';
    document.getElementById('userFormTitle').textContent = isEdit ? 'प्रयोगकर्ता सम्पादन' : 'नयाँ प्रयोगकर्ता थप्नुहोस्';
    const unameEl = document.getElementById('ufUsername');
    const pwGroup = document.getElementById('ufPasswordGroup');
    if (unameEl) unameEl.readOnly = isEdit;
    if (pwGroup) pwGroup.style.display = isEdit ? 'none' : 'block';

    if (user) {
        unameEl.value = user.username || '';
        document.getElementById('ufFullName').value = user.fullName || '';
        document.getElementById('ufEmail').value = user.email || '';
        document.getElementById('ufMobile').value = user.mobile || '';
        document.getElementById('ufRole').value = user.role || 'user';
        document.getElementById('ufMinistry').value = user.ministry || '';
        document.getElementById('ufOfficeName').value = user.officeName || '';
        document.getElementById('ufStatus').value = user.status || 'active';

        const pId = findProvinceIdByNameOrId(user.province);
        const pEl = document.getElementById('ufProvince');
        const dEl = document.getElementById('ufDistrict');
        const lEl = document.getElementById('ufLocalLevel');
        pEl.value = pId;
        updateDistrictSelect(pEl, dEl, lEl);
        if (user.district) {
            dEl.value = user.district;
            updateMunicipalitySelect(pEl, dEl, lEl);
        }
        if (user.localLevel) lEl.value = user.localLevel;
    }
    openModal('userFormModal');
}

async function handleUserFormSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const isEdit = form.dataset.mode === 'edit';
    const pId = document.getElementById('ufProvince')?.value || '';
    const userData = {
        username: document.getElementById('ufUsername')?.value.trim(),
        password: document.getElementById('ufPassword')?.value || '',
        fullName: document.getElementById('ufFullName')?.value.trim(),
        email: document.getElementById('ufEmail')?.value.trim(),
        mobile: document.getElementById('ufMobile')?.value.trim(),
        role: document.getElementById('ufRole')?.value || 'user',
        ministry: document.getElementById('ufMinistry')?.value || '',
        province: PROVINCE[pId] || pId,
        district: document.getElementById('ufDistrict')?.value || '',
        localLevel: document.getElementById('ufLocalLevel')?.value || '',
        officeName: document.getElementById('ufOfficeName')?.value.trim(),
        status: document.getElementById('ufStatus')?.value || 'active'
    };

    showLoading('सुरक्षित गरिँदैछ...');
    try {
        const res = await requestAppsScript({
            action: isEdit ? 'update_user' : 'create_user',
            username: userData.username,
            adminUsername: getCurrentUserSession()?.username || 'admin',
            userData
        });
        if (res?.status === 'error') throw new Error(res.message);
        closeModal('userFormModal');
        showToast(isEdit ? 'प्रयोगकर्ता विवरण अद्यावधिक भयो।' : 'नयाँ प्रयोगकर्ता सिर्जना भयो।', 'success');
        loadAllUsers();
    } catch (err) {
        showToast(err.message || 'कार्य असफल भयो।', 'error');
    } finally {
        hideLoading();
    }
}

/* ==================== AUDIT LOG ==================== */
export async function loadAuditLog() {
    showLoading('अडिट लग लोड हुँदैछ...');
    try {
        const res = await requestAppsScript({ action: 'get_audit_log' });
        appState.auditLogs = Array.isArray(res?.logs) ? res.logs : [];
        auditCurrentPage = 1;
        renderAuditLogTable();
    } catch {
        showToast('अडिट लग लोड गर्न सकिएन।', 'error');
    } finally {
        hideLoading();
    }
}

function renderAuditLogTable() {
    const container = document.getElementById('auditLogTableContainer');
    if (!container) return;
    const search = (document.getElementById('auditSearchInput')?.value || '').trim().toLowerCase();
    const filtered = appState.auditLogs.filter(l => !search || JSON.stringify(l).toLowerCase().includes(search));
    const totalPages = Math.max(1, Math.ceil(filtered.length / AUDIT_PER_PAGE));
    if (auditCurrentPage > totalPages) auditCurrentPage = totalPages;
    const start = (auditCurrentPage - 1) * AUDIT_PER_PAGE;
    const page = filtered.slice(start, start + AUDIT_PER_PAGE);

    if (!page.length) {
        container.innerHTML = `<div class="muted-text">कुनै अडिट लग अभिलेख छैन।</div>`;
        return;
    }

    container.innerHTML = `
        <div class="table-scroll">
            <table class="data-table">
                <thead><tr><th>समय</th><th>प्रयोगकर्ता</th><th>कार्य</th><th>विवरण</th></tr></thead>
                <tbody>
                    ${page.map(l => `
                        <tr>
                            <td class="mono-num">${escapeHtml(String(l.timestamp || '').slice(0, 19).replace('T', ' '))}</td>
                            <td><strong>${escapeHtml(l.username || '—')}</strong></td>
                            <td><span class="status-badge badge-neutral">${escapeHtml(l.action || '—')}</span></td>
                            <td>${escapeHtml(l.details || '—')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
        <div class="pagination-bar">
            <button type="button" class="btn btn-secondary btn-sm" id="auditPrevBtn" ${auditCurrentPage <= 1 ? 'disabled' : ''}>अघिल्लो</button>
            <span class="mono-num">पृष्ठ ${toNepaliDigits(auditCurrentPage)} / ${toNepaliDigits(totalPages)}</span>
            <button type="button" class="btn btn-secondary btn-sm" id="auditNextBtn" ${auditCurrentPage >= totalPages ? 'disabled' : ''}>अर्को</button>
        </div>
    `;
    container.querySelector('#auditPrevBtn')?.addEventListener('click', () => { auditCurrentPage--; renderAuditLogTable(); });
    container.querySelector('#auditNextBtn')?.addEventListener('click', () => { auditCurrentPage++; renderAuditLogTable(); });
}

async function clearAuditLog() {
    const ok = await showConfirmModal({
        title: 'अडिट लग खाली गर्नुहोस्',
        message: 'के तपाईं सम्पूर्ण अडिट लग मेटाउन निश्चित हुनुहुन्छ?',
        confirmText: 'मेटाउनुहोस्',
        cancelText: 'रद्द',
        danger: true
    });
    if (!ok) return;
    await requestAppsScript({ action: 'clear_audit_log' });
    appState.auditLogs = [];
    renderAuditLogTable();
    showToast('अडिट लग खाली गरियो।', 'success');
}

async function handleDashboardChangePassword(e) {
    e.preventDefault();
    const user = getCurrentUserSession();
    if (!user) return;
    const currentPassword = document.getElementById('dashCurrentPassword')?.value || '';
    const newPassword = document.getElementById('dashNewPassword')?.value || '';
    const confirmPassword = document.getElementById('dashConfirmPassword')?.value || '';

    if (newPassword !== confirmPassword || newPassword.length < 6) {
        showToast('नयाँ पासवर्ड कम्तीमा ६ अक्षरको र दुवै बक्समा मिल्नुपर्छ।', 'warning');
        return;
    }

    showLoading('पासवर्ड अद्यावधिक गरिँदैछ...');
    try {
        const res = await requestAppsScript({
            action: 'change_password',
            username: user.username,
            currentPassword,
            newPassword
        });
        if (res?.status === 'success') {
            e.target.reset();
            showToast('पासवर्ड सफलतापूर्वक परिवर्तन गरियो।', 'success');
        } else {
            throw new Error(res?.message || 'हालको पासवर्ड मिलेन।');
        }
    } catch (err) {
        showToast(err.message || 'पासवर्ड परिवर्तन असफल भयो।', 'error');
    } finally {
        hideLoading();
    }
}
