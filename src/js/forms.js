/**
 * Interactive Form Controllers (Survey, Monitoring, Attendance, Project Monitoring, Schedule)
 * Draft Auto-Save, Live Calculations, Dynamic Rows, Record Edit Modal, Delete & Schedule CRUD
 */

import {
    PROVINCE, populateProvinceSelect, updateDistrictSelect, updateMunicipalitySelect,
    findProvinceIdByDistrict, findProvinceIdByNameOrId, getVal
} from './metadata.js';
import {
    toNepaliDigits, getTodayNepaliFormatted, getStandardDate, estimateCurrentBsDate,
    parseNepaliDateString, initNepaliDatePickers
} from './nepali-calendar.js';
import {
    appState, requestAppsScript, addToPendingSync, saveDashboardCache,
    fetchAllDashboardData, fetchSchedules, shouldShowRecordForCurrentUser,
    isAdminRole, getCurrentUserSession, normalizeAttendanceCategory
} from './api.js';
import {
    icon, escapeHtml, showToast, showLoading, hideLoading,
    openModal, closeModal, showConfirmModal, showAlertModal, initVoiceAndCounters
} from './ui.js';

const DRAFT_KEYS = {
    survey: 'nsc_draft_survey',
    monitoring: 'nsc_draft_monitoring',
    attendance: 'nsc_draft_attendance',
    project: 'nsc_draft_project'
};

let onDataMutatedCallback = null;

export function initForms(onMutated) {
    onDataMutatedCallback = onMutated;

    bindCascadeSelects('pradesh', 'jilla', 'sthaaniya_taha');
    bindCascadeSelects('m_pradesh', 'm_jilla', 'm_sthaaniya');
    bindCascadeSelects('a_pradesh', 'a_jilla', 'a_sthaaniya');
    bindCascadeSelects('pm_pradesh', 'pm_jilla', 'pm_sthaaniya_taha');
    bindCascadeSelects('sched_pradesh', 'sched_jilla', 'sched_sthaaniya');

    initSurveyFormLogic();
    initMonitoringFormLogic();
    initAttendanceFormLogic();
    initProjectMonitoringFormLogic();
    initScheduleFormLogic();

    setDefaultFormDates();
    initNepaliDatePickers();
    initVoiceAndCounters();
    setupDraftPersistence();
}

function bindCascadeSelects(pId, dId, lId) {
    const pEl = document.getElementById(pId);
    const dEl = document.getElementById(dId);
    const lEl = document.getElementById(lId);
    if (!pEl || !dEl) return;

    populateProvinceSelect(pEl);
    pEl.addEventListener('change', () => updateDistrictSelect(pEl, dEl, lEl));
    dEl.addEventListener('change', () => updateMunicipalitySelect(pEl, dEl, lEl));
}

function setDefaultFormDates() {
    const today = getTodayNepaliFormatted();
    ['survey_date', 'm_date', 'a_date', 'pm_monitoring_date', 'sched_date'].forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.value) el.value = today;
    });
}

function getProvinceNameFromSelect(selectId) {
    const el = document.getElementById(selectId);
    if (!el || !el.value) return '';
    return PROVINCE[el.value] || el.value;
}

function setCascadeValues(pId, dId, lId, pVal, dVal, lVal) {
    const pEl = document.getElementById(pId);
    const dEl = document.getElementById(dId);
    const lEl = document.getElementById(lId);
    if (!pEl) return;

    const resolvedPId = findProvinceIdByNameOrId(pVal) || findProvinceIdByDistrict(dVal);
    pEl.value = resolvedPId;
    updateDistrictSelect(pEl, dEl, lEl);
    if (dEl && dVal) {
        dEl.value = dVal;
        updateMunicipalitySelect(pEl, dEl, lEl);
    }
    if (lEl && lVal) {
        lEl.value = lVal;
    }
}

/* ==================== 1. SURVEY FORM ==================== */
function initSurveyFormLogic() {
    const form = document.getElementById('surveyForm');
    if (!form) return;

    const toggleSection = (radioName, matchVal, targetId) => {
        const target = document.getElementById(targetId);
        if (!target) return;
        const checked = form.querySelector(`input[name="${radioName}"]:checked`)?.value || '';
        target.style.display = checked === matchVal ? '' : 'none';
    };

    const syncConditionals = () => {
        toggleSection('kaam_bhayeko', 'भएन', 'survey-failure-reasons-row');
        toggleSection('sahayog_parera', 'पर्‍यो', 'survey-helper-type-row');
        toggleSection('ghus_parera', 'पर्‍यो', 'survey-bribe-target-row');
        toggleSection('main_satisfaction', 'सन्तुष्ट', 'positive-reasons-section');
        toggleSection('main_satisfaction', 'असन्तुष्ट', 'negative-reasons-section');
        toggleSection('yojana_santushti', 'असन्तुष्ट', 'survey-yojana-dissatisfaction-row');

        const posOther = document.getElementById('pos_other_cb')?.checked;
        const posWrap = document.getElementById('pos_other_wrapper');
        if (posWrap) posWrap.style.display = posOther ? 'flex' : 'none';

        const negOther = document.getElementById('neg_other_cb')?.checked;
        const negWrap = document.getElementById('neg_other_wrapper');
        if (negWrap) negWrap.style.display = negOther ? 'flex' : 'none';

        const yojOther = document.getElementById('yojana_other_cb')?.checked;
        const yojWrap = document.getElementById('yojana_other_wrapper');
        if (yojWrap) yojWrap.style.display = yojOther ? 'flex' : 'none';
    };

    form.addEventListener('change', syncConditionals);
    syncConditionals();

    const submitBtn = document.getElementById('submitSurvey');
    if (submitBtn) {
        submitBtn.addEventListener('click', () => handleSurveySubmit(form));
    }
}

async function handleSurveySubmit(form) {
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const fd = new FormData(form);
    const getChecked = name => Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map(el => el.value);
    const mainSat = fd.get('main_satisfaction') || '';
    const posReasons = getChecked('santushti_positive');
    const negReasons = getChecked('santushti_negative');
    const posOther = fd.get('santushti_positive_other_val') || '';
    const negOther = fd.get('santushti_negative_other_val') || '';

    const payload = {
        type: 'survey',
        timestamp: new Date().toISOString(),
        survey_date: getStandardDate(fd.get('survey_date')) || getTodayNepaliFormatted(),
        pradesh: getProvinceNameFromSelect('pradesh'),
        jilla: fd.get('jilla') || '',
        sthaaniya_taha: fd.get('sthaaniya_taha') || '',
        gender: fd.get('gender') || '',
        karyalay_1: fd.get('karyalay_1') || '',
        karyalay_2: fd.get('karyalay_2') || '',
        karyalay_3: fd.get('karyalay_3') || '',
        mukhya_karyalay: fd.get('mukhya_karyalay') || '',
        janakari_chha: fd.get('janakari_chha') || '',
        samay_janakari: fd.get('samay_janakari') || '',
        kaam_bhayeko: fd.get('kaam_bhayeko') || '',
        karan_kagajat: fd.get('karan_kagajat') || '',
        karan_karmachari: fd.get('karan_karmachari') || '',
        karan_na: fd.get('karan_na') || '',
        karan_ghus: fd.get('karan_ghus') || '',
        sahayog_parera: fd.get('sahayog_parera') || '',
        helper_type: getChecked('helper_type').join(', '),
        ghus_parera: fd.get('ghus_parera') || '',
        ghus_diye_kaslai: getChecked('ghus_diye_kaslai').join(', '),
        main_satisfaction: mainSat,
        santushti_positive: [...posReasons, posOther ? `अन्य: ${posOther}` : ''].filter(Boolean).join(', '),
        santushti_negative: [...negReasons, negOther ? `अन्य: ${negOther}` : ''].filter(Boolean).join(', '),
        satisfaction_flag: mainSat,
        sujhaw: fd.get('sujhaw') || '',
        ramro_karyalay: fd.get('ramro_karyalay') || '',
        weak_karyalay: fd.get('weak_karyalay') || '',
        suchana_hak: fd.get('suchana_hak') || '',
        ujuri_gareko: fd.get('ujuri_gareko') || '',
        sunuwai_sahabhagi: fd.get('sunuwai_sahabhagi') || '',
        bikas_janakari: fd.get('bikas_janakari') || '',
        bikas_sahabhagi: fd.get('bikas_sahabhagi') || '',
        gunastar: fd.get('gunastar') || '',
        suchana_pati: fd.get('suchana_pati') || '',
        yojana_santushti: fd.get('yojana_santushti') || '',
        asantushti_karan_yojana: getChecked('asantushti_karan_yojana').join(', '),
        asantushti_karan_other: fd.get('asantushti_karan_other') || ''
    };

    const editTs = form.dataset.editTimestamp || '';
    if (editTs) payload.editTimestamp = editTs;

    await submitFormWithOfflineFallback(payload, () => {
        if (editTs) {
            const idx = appState.allSubmissions.findIndex(r => String(r.timestamp) === String(editTs));
            if (idx >= 0) appState.allSubmissions[idx] = { ...appState.allSubmissions[idx], ...payload, timestamp: editTs };
            delete form.dataset.editTimestamp;
        } else {
            appState.allSubmissions.unshift(payload);
        }
        clearDraft('survey');
        form.reset();
        setDefaultFormDates();
        initSurveyFormLogic();
    });
}

/* ==================== 2. MONITORING FORM ==================== */
function initMonitoringFormLogic() {
    const form = document.getElementById('monitoringForm');
    if (!form) return;

    const totalEl = form.querySelector('input[name="d_total"]');
    const workEl = form.querySelector('input[name="d_working"]');
    const vacEl = form.querySelector('input[name="d_vacant"]');
    const autoCalc = () => {
        const t = Number(totalEl?.value || 0);
        const w = Number(workEl?.value || 0);
        if (totalEl?.value !== '' && workEl?.value !== '' && vacEl) {
            vacEl.value = String(Math.max(0, t - w));
        }
    };
    totalEl?.addEventListener('input', autoCalc);
    workEl?.addEventListener('input', autoCalc);

    // Sync top & bottom monitor name/rank
    const topName = document.getElementById('m_monitor_name');
    const botName = form.querySelector('input[name="monitor_name"]');
    const topRank = document.getElementById('m_monitor_designation');
    const botRank = form.querySelector('input[name="monitor_rank"]');
    if (topName && botName) {
        topName.addEventListener('input', () => { botName.value = topName.value; });
        botName.addEventListener('input', () => { topName.value = botName.value; });
    }
    if (topRank && botRank) {
        topRank.addEventListener('input', () => { botRank.value = topRank.value; });
        botRank.addEventListener('input', () => { topRank.value = botRank.value; });
    }

    const submitBtn = document.getElementById('submitMonitoring');
    if (submitBtn) {
        submitBtn.addEventListener('click', () => handleMonitoringSubmit(form));
    }
}

async function handleMonitoringSubmit(form) {
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const fd = new FormData(form);
    const payload = {
        type: 'monitoring',
        timestamp: new Date().toISOString(),
        m_date: getStandardDate(fd.get('m_date')) || getTodayNepaliFormatted(),
        m_pradesh: getProvinceNameFromSelect('m_pradesh'),
        m_jilla: fd.get('m_jilla') || '',
        m_sthaaniya: fd.get('m_sthaaniya') || '',
        m_office: fd.get('m_office') || '',
        m_main_services: fd.get('m_main_services') || '',
        m_problems: fd.get('m_problems') || '',
        m_measures: fd.get('m_measures') || '',
        d_total: fd.get('d_total') || '0',
        d_working: fd.get('d_working') || '0',
        d_vacant: fd.get('d_vacant') || '0',
        d_pending: fd.get('d_pending') || '0',
        d_excess: fd.get('d_excess') || '0',
        m_comment: fd.get('m_comment') || '',
        monitor_name: fd.get('monitor_name') || fd.get('m_monitor_name') || '',
        monitor_rank: fd.get('monitor_rank') || fd.get('m_monitor_designation') || ''
    };
    for (let i = 1; i <= 12; i++) payload[`m_q${i}`] = fd.get(`m_q${i}`) || '';
    for (let i = 1; i <= 10; i++) payload[`f_${i}`] = fd.get(`f_${i}`) || '';

    const editTs = form.dataset.editTimestamp || '';
    if (editTs) payload.editTimestamp = editTs;

    await submitFormWithOfflineFallback(payload, () => {
        if (editTs) {
            const idx = appState.allMonitorings.findIndex(r => String(r.timestamp) === String(editTs));
            if (idx >= 0) appState.allMonitorings[idx] = { ...appState.allMonitorings[idx], ...payload, timestamp: editTs };
            delete form.dataset.editTimestamp;
        } else {
            appState.allMonitorings.unshift(payload);
        }
        clearDraft('monitoring');
        form.reset();
        setDefaultFormDates();
    });
}

/* ==================== 3. ATTENDANCE FORM ==================== */
function initAttendanceFormLogic() {
    const form = document.getElementById('attendanceForm');
    if (!form) return;

    const totalEl = form.querySelector('input[name="a_total_staff"]');
    const workEl = form.querySelector('input[name="a_working_staff"]');
    const vacEl = form.querySelector('input[name="a_vacant_staff"]');
    const autoCalc = () => {
        const t = Number(totalEl?.value || 0);
        const w = Number(workEl?.value || 0);
        if (totalEl?.value !== '' && workEl?.value !== '' && vacEl) {
            vacEl.value = String(Math.max(0, t - w));
        }
    };
    totalEl?.addEventListener('input', autoCalc);
    workEl?.addEventListener('input', autoCalc);

    const addBtn = document.getElementById('addAttendanceRowBtn');
    if (addBtn) {
        addBtn.addEventListener('click', () => addAttendanceRow());
    }

    const tbody = document.getElementById('attendanceEntryBody');
    if (tbody && !tbody.children.length) {
        addAttendanceRow();
    }

    const submitBtn = document.getElementById('submitAttendance');
    if (submitBtn) {
        submitBtn.addEventListener('click', () => handleAttendanceSubmit(form));
    }
}

export function addAttendanceRow(prefill = {}) {
    const tbody = document.getElementById('attendanceEntryBody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td>
            <select class="form-control att-row-cat">
                <option value="अनुपस्थित/ढिला">अनुपस्थित/ढिला</option>
                <option value="अघिल्लो मितिमा अनुपस्थित">अघिल्लो मितिमा अनुपस्थित</option>
                <option value="कार्यकक्षमा नभेटिएको">कार्यकक्षमा नभेटिएको</option>
                <option value="तोकिएको पोशाक नलगाएको">तोकिएको पोशाक नलगाएको</option>
            </select>
        </td>
        <td><input type="text" class="form-control att-row-rank" placeholder="पद" value="${escapeHtml(prefill.rank || '')}"></td>
        <td><input type="text" class="form-control att-row-symbol" placeholder="संकेत नं." value="${escapeHtml(prefill.symbol || '')}"></td>
        <td><input type="text" class="form-control att-row-name" placeholder="कर्मचारीको नाम" value="${escapeHtml(prefill.name || '')}"></td>
        <td><input type="text" class="form-control att-row-extra" placeholder="कैफियत / मिति" value="${escapeHtml(prefill.extra || '')}"></td>
        <td class="text-center">
            <button type="button" class="btn btn-danger btn-sm remove-att-row" aria-label="हटाउनुहोस्">${icon('trash', 14)}</button>
        </td>
    `;
    if (prefill.category) tr.querySelector('.att-row-cat').value = normalizeAttendanceCategory(prefill.category);
    tr.querySelector('.remove-att-row').onclick = () => {
        if (tbody.children.length > 1) tr.remove();
        else {
            tr.querySelectorAll('input').forEach(inp => { inp.value = ''; });
        }
    };
    tbody.appendChild(tr);
}

async function handleAttendanceSubmit(form) {
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const fd = new FormData(form);
    const rows = Array.from(document.querySelectorAll('#attendanceEntryBody tr')).map(tr => ({
        category: tr.querySelector('.att-row-cat')?.value || '',
        rank: tr.querySelector('.att-row-rank')?.value.trim() || '',
        symbol: tr.querySelector('.att-row-symbol')?.value.trim() || '',
        name: tr.querySelector('.att-row-name')?.value.trim() || '',
        extra: tr.querySelector('.att-row-extra')?.value.trim() || ''
    })).filter(r => r.rank || r.symbol || r.name || r.extra);

    const payload = {
        type: 'attendance',
        timestamp: new Date().toISOString(),
        pradesh: getProvinceNameFromSelect('a_pradesh'),
        jilla: fd.get('a_jilla') || '',
        sthaaniya: fd.get('a_sthaaniya') || '',
        office: fd.get('a_office') || '',
        date: getStandardDate(fd.get('a_date')) || getTodayNepaliFormatted(),
        time: fd.get('a_time') || '',
        phone: fd.get('a_phone') || '',
        total_staff: fd.get('a_total_staff') || '0',
        working_staff: fd.get('a_working_staff') || '0',
        vacant_staff: fd.get('a_vacant_staff') || '0',
        monitor_name: fd.get('a_monitor_name') || '',
        monitor_rank: fd.get('a_monitor_rank') || '',
        a_office_officer: fd.get('a_office_officer') || '',
        a_office_rank: fd.get('a_office_rank') || '',
        rows
    };

    const editTs = form.dataset.editTimestamp || '';
    if (editTs) payload.editTimestamp = editTs;

    await submitFormWithOfflineFallback(payload, () => {
        if (editTs) {
            const idx = appState.allAttendance.findIndex(r => String(r.timestamp) === String(editTs));
            if (idx >= 0) appState.allAttendance[idx] = { ...appState.allAttendance[idx], ...payload, timestamp: editTs };
            delete form.dataset.editTimestamp;
        } else {
            appState.allAttendance.unshift(payload);
        }
        clearDraft('attendance');
        form.reset();
        const tbody = document.getElementById('attendanceEntryBody');
        if (tbody) {
            tbody.innerHTML = '';
            addAttendanceRow();
        }
        setDefaultFormDates();
    });
}

/* ==================== 4. PROJECT MONITORING FORM ==================== */
function initProjectMonitoringFormLogic() {
    const form = document.getElementById('projectMonitoringForm');
    if (!form) return;

    const costEl = document.getElementById('pm_approved_cost');
    const spentEl = document.getElementById('pm_spent_amount');
    const ratioBadge = document.getElementById('pmFinancialRatioPreview');
    const updateFinancialRatio = () => {
        if (!ratioBadge) return;
        const c = Number(costEl?.value || 0);
        const s = Number(spentEl?.value || 0);
        if (c > 0) {
            const pct = ((s / c) * 100).toFixed(1);
            ratioBadge.textContent = `वित्तीय खर्च अनुपात: ${toNepaliDigits(pct)}%`;
        } else {
            ratioBadge.textContent = '';
        }
    };
    costEl?.addEventListener('input', updateFinancialRatio);
    spentEl?.addEventListener('input', updateFinancialRatio);

    const submitBtn = document.getElementById('submitProjectMonitoring');
    if (submitBtn) {
        submitBtn.addEventListener('click', () => handleProjectSubmit(form));
    }
}

async function handleProjectSubmit(form) {
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const fd = new FormData(form);
    const teamExtra = [];
    for (let i = 1; i <= 3; i++) {
        const n = fd.get(`pm_team_name_${i}`)?.trim();
        const p = fd.get(`pm_team_post_${i}`)?.trim();
        const d = fd.get(`pm_team_date_${i}`)?.trim();
        if (n) teamExtra.push(`${n}${p ? ` (${p})` : ''}${d ? ` [${d}]` : ''}`);
    }
    const teamText = [fd.get('pm_monitoring_team'), ...teamExtra].filter(Boolean).join('; ');

    const payload = {
        type: 'project-monitoring',
        timestamp: new Date().toISOString(),
        pm_project_name: fd.get('pm_project_name') || '',
        pm_pradesh: getProvinceNameFromSelect('pm_pradesh'),
        pm_jilla: fd.get('pm_jilla') || '',
        pm_sthaaniya_taha: fd.get('pm_sthaaniya_taha') || '',
        pm_ward_no: fd.get('pm_ward_no') || '',
        pm_implementing_agency: fd.get('pm_implementing_agency') || '',
        pm_contractor_name: fd.get('pm_contractor_name') || '',
        pm_agreement_no: fd.get('pm_agreement_no') || '',
        pm_agreement_date: getStandardDate(fd.get('pm_agreement_date')),
        pm_start_date: getStandardDate(fd.get('pm_start_date')),
        pm_expected_end_date: getStandardDate(fd.get('pm_expected_end_date')),
        pm_approved_cost: fd.get('pm_approved_cost') || '0',
        pm_spent_amount: fd.get('pm_spent_amount') || '0',
        pm_physical_progress: fd.get('pm_physical_progress') || '0',
        pm_monitoring_date: getStandardDate(fd.get('pm_monitoring_date')) || getTodayNepaliFormatted(),
        pm_monitoring_team: teamText,
        pm_overall_remark: fd.get('pm_overall_remark') || '',
        pm_recommendation: fd.get('pm_recommendation') || ''
    };

    ['obj', 'quality', 'economic', 'achievement'].forEach(group => {
        for (let i = 1; i <= 4; i++) {
            const k = `pm_${group}_${i}`;
            payload[k] = fd.get(k) || '';
            payload[`${k}_remark`] = fd.get(`${k}_remark`) || '';
        }
    });
    for (let i = 1; i <= 3; i++) {
        const k = `pm_procurement_${i}`;
        payload[k] = fd.get(k) || '';
        payload[`${k}_remark`] = fd.get(`${k}_remark`) || '';
    }

    const editTs = form.dataset.editTimestamp || '';
    if (editTs) payload.editTimestamp = editTs;

    await submitFormWithOfflineFallback(payload, () => {
        if (editTs) {
            const idx = appState.allProjects.findIndex(r => String(r.timestamp) === String(editTs));
            if (idx >= 0) appState.allProjects[idx] = { ...appState.allProjects[idx], ...payload, timestamp: editTs };
            delete form.dataset.editTimestamp;
        } else {
            appState.allProjects.unshift(payload);
        }
        clearDraft('project');
        form.reset();
        setDefaultFormDates();
    });
}

/* ==================== SHARED SUBMIT WITH OFFLINE FALLBACK ==================== */
async function submitFormWithOfflineFallback(payload, onLocalUpdate) {
    showLoading('तथ्याङ्क सुरक्षित गरिँदैछ...');
    try {
        if (!navigator.onLine) throw new Error('offline');
        const res = await requestAppsScript(payload, { timeoutMs: 30000 });
        if (res?.status === 'error') {
            showToast(res.message || 'Google Sheet मा तथ्याङ्क सुरक्षित गर्न सकिएन।', 'error');
            return;
        }
        if (!res || res.status !== 'success') {
            throw new Error('Google Sheet बाट मान्य प्रतिक्रिया प्राप्त भएन।');
        }
        onLocalUpdate();
        saveDashboardCache();
        showToast('तथ्याङ्क सफलतापूर्वक सुरक्षित गरियो।', 'success');
        if (typeof onDataMutatedCallback === 'function') onDataMutatedCallback();
        // Background refresh to sync server timestamps
        fetchAllDashboardData({ silent: true }).then(() => {
            if (typeof onDataMutatedCallback === 'function') onDataMutatedCallback();
        });
    } catch {
        onLocalUpdate();
        addToPendingSync(payload);
        saveDashboardCache();
        showToast('अफलाइन/कनेक्सन त्रुटि: डाटा स्थानीय सिङ्क सूचीमा सुरक्षित गरियो।', 'warning', 4500);
        if (typeof onDataMutatedCallback === 'function') onDataMutatedCallback();
    } finally {
        hideLoading();
    }
}

/* ==================== AUTO-SAVE DRAFTS ==================== */
function setupDraftPersistence() {
    const mapping = [
        ['surveyForm', DRAFT_KEYS.survey],
        ['monitoringForm', DRAFT_KEYS.monitoring],
        ['attendanceForm', DRAFT_KEYS.attendance],
        ['projectMonitoringForm', DRAFT_KEYS.project]
    ];

    mapping.forEach(([formId, key]) => {
        const form = document.getElementById(formId);
        if (!form) return;
        let timer = null;
        form.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const data = {};
                const fd = new FormData(form);
                for (const [k, v] of fd.entries()) {
                    if (typeof v === 'string' && v.trim()) {
                        data[k] = data[k] ? (Array.isArray(data[k]) ? [...data[k], v] : [data[k], v]) : v;
                    }
                }
                try {
                    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
                } catch {
                    // ignore
                }
            }, 600);
        });
    });
}

function clearDraft(kind) {
    const key = DRAFT_KEYS[kind];
    if (key) localStorage.removeItem(key);
}

/* ==================== EDIT & DELETE RECORDS ==================== */
export function editRecord(timestamp, type) {
    let record = null;
    if (type === 'survey') record = appState.allSubmissions.find(r => String(r.timestamp) === String(timestamp));
    if (type === 'monitoring') record = appState.allMonitorings.find(r => String(r.timestamp) === String(timestamp));
    if (type === 'attendance') record = appState.allAttendance.find(r => String(r.timestamp) === String(timestamp));
    if (type === 'project-monitoring') record = appState.allProjects.find(r => String(r.timestamp) === String(timestamp));

    if (!record) {
        showToast('सम्पादनका लागि रेकर्ड फेला परेन।', 'error');
        return;
    }

    const tabMap = {
        'survey': 'form-tab',
        'monitoring': 'monitoring-tab',
        'attendance': 'attendance-tab',
        'project-monitoring': 'project-monitoring-tab'
    };

    if (typeof window.switchAppTab === 'function') {
        window.switchAppTab(tabMap[type]);
    }

    if (type === 'survey') {
        const form = document.getElementById('surveyForm');
        if (!form) return;
        form.reset();
        form.dataset.editTimestamp = String(timestamp);
        setCascadeValues('pradesh', 'jilla', 'sthaaniya_taha', getVal(record, 'pradesh'), getVal(record, 'jilla'), getVal(record, 'sthaaniya_taha'));
        Object.entries(record).forEach(([k, v]) => {
            if (!v || ['pradesh', 'jilla', 'sthaaniya_taha'].includes(k)) return;
            const els = form.querySelectorAll(`[name="${k}"]`);
            if (!els.length) return;
            const valStr = String(v);
            if (els[0].type === 'radio') {
                els.forEach(el => { el.checked = el.value === valStr; });
            } else if (els[0].type === 'checkbox') {
                const list = valStr.split(',').map(s => s.trim());
                els.forEach(el => { el.checked = list.includes(el.value); });
            } else {
                els[0].value = valStr;
            }
        });
        form.dispatchEvent(new Event('change'));
    } else if (type === 'monitoring') {
        const form = document.getElementById('monitoringForm');
        if (!form) return;
        form.reset();
        form.dataset.editTimestamp = String(timestamp);
        setCascadeValues('m_pradesh', 'm_jilla', 'm_sthaaniya', getVal(record, 'm_pradesh'), getVal(record, 'm_jilla'), getVal(record, 'm_sthaaniya'));
        Object.entries(record).forEach(([k, v]) => {
            if (!v || ['m_pradesh', 'm_jilla', 'm_sthaaniya'].includes(k)) return;
            const els = form.querySelectorAll(`[name="${k}"]`);
            if (!els.length) return;
            if (els[0].type === 'radio') {
                els.forEach(el => { el.checked = el.value === String(v); });
            } else {
                els[0].value = String(v);
            }
        });
        const topName = document.getElementById('m_monitor_name');
        const topRank = document.getElementById('m_monitor_designation');
        if (topName) topName.value = record.monitor_name || '';
        if (topRank) topRank.value = record.monitor_rank || '';
    } else if (type === 'attendance') {
        const form = document.getElementById('attendanceForm');
        if (!form) return;
        form.reset();
        form.dataset.editTimestamp = String(timestamp);
        setCascadeValues('a_pradesh', 'a_jilla', 'a_sthaaniya', getVal(record, 'pradesh'), getVal(record, 'jilla'), getVal(record, 'sthaaniya'));
        const fieldMap = {
            a_office: record.office,
            a_date: record.date,
            a_time: record.time,
            a_phone: record.phone,
            a_total_staff: record.total_staff,
            a_working_staff: record.working_staff,
            a_vacant_staff: record.vacant_staff,
            a_monitor_name: record.monitor_name,
            a_monitor_rank: record.monitor_rank,
            a_office_officer: record.a_office_officer,
            a_office_rank: record.a_office_rank
        };
        Object.entries(fieldMap).forEach(([n, val]) => {
            const el = form.querySelector(`[name="${n}"]`);
            if (el && val !== undefined) el.value = String(val);
        });
        const tbody = document.getElementById('attendanceEntryBody');
        if (tbody) {
            tbody.innerHTML = '';
            const rows = Array.isArray(record.rows) && record.rows.length ? record.rows : [{}];
            rows.forEach(r => addAttendanceRow(r));
        }
    } else if (type === 'project-monitoring') {
        const form = document.getElementById('projectMonitoringForm');
        if (!form) return;
        form.reset();
        form.dataset.editTimestamp = String(timestamp);
        setCascadeValues('pm_pradesh', 'pm_jilla', 'pm_sthaaniya_taha', getVal(record, 'pm_pradesh'), getVal(record, 'pm_jilla'), getVal(record, 'pm_sthaaniya_taha'));
        Object.entries(record).forEach(([k, v]) => {
            if (!v || ['pm_pradesh', 'pm_jilla', 'pm_sthaaniya_taha'].includes(k)) return;
            const els = form.querySelectorAll(`[name="${k}"]`);
            if (!els.length) return;
            if (els[0].type === 'radio') {
                els.forEach(el => { el.checked = el.value === String(v); });
            } else {
                els[0].value = String(v);
            }
        });
    }

    initVoiceAndCounters();
    showToast('रेकर्ड सम्पादनको लागि फारममा लोड गरियो। अद्यावधिक गरी सुरक्षित गर्नुहोस्।', 'info', 4000);
}

export async function deleteRecord(timestamp, type) {
    const confirmed = await showConfirmModal({
        title: 'रेकर्ड मेटाउनुहोस्',
        message: 'के तपाईं यो रेकर्ड स्थायी रूपमा मेटाउन निश्चित हुनुहुन्छ?',
        confirmText: 'हो, मेटाउनुहोस्',
        cancelText: 'रद्द गर्नुहोस्',
        danger: true
    });
    if (!confirmed) return;

    showLoading('रेकर्ड मेटाइँदैछ...');
    try {
        await requestAppsScript({ action: 'delete', type, timestamp });
        if (type === 'survey') appState.allSubmissions = appState.allSubmissions.filter(r => String(r.timestamp) !== String(timestamp));
        if (type === 'monitoring') appState.allMonitorings = appState.allMonitorings.filter(r => String(r.timestamp) !== String(timestamp));
        if (type === 'attendance') appState.allAttendance = appState.allAttendance.filter(r => String(r.timestamp) !== String(timestamp));
        if (type === 'project-monitoring') appState.allProjects = appState.allProjects.filter(r => String(r.timestamp) !== String(timestamp));
        saveDashboardCache();
        showToast('रेकर्ड सफलतापूर्वक मेटाइयो।', 'success');
        if (typeof onDataMutatedCallback === 'function') onDataMutatedCallback();
    } catch {
        showToast('रेकर्ड मेटाउन समस्या भयो।', 'error');
    } finally {
        hideLoading();
    }
}

/* ==================== 5. SCHEDULE MONITORING ==================== */
function initScheduleFormLogic() {
    const toggle = document.getElementById('scheduleFormToggle');
    const body = document.getElementById('scheduleFormBody');
    const arrow = document.getElementById('scheduleFormArrow');
    if (toggle && body) {
        toggle.onclick = () => {
            const open = body.style.display === 'none' || !body.style.display;
            body.style.display = open ? 'block' : 'none';
            if (arrow) arrow.textContent = open ? '▲' : '▼';
        };
    }

    const submitBtn = document.getElementById('submitSchedule');
    if (submitBtn) {
        submitBtn.addEventListener('click', handleScheduleSubmit);
    }

    ['schedFilterType', 'schedFilterStatus', 'schedSearchInput'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', renderScheduleList);
        document.getElementById(id)?.addEventListener('change', renderScheduleList);
    });
    document.getElementById('refreshSchedulesBtn')?.addEventListener('click', async () => {
        showLoading('अनुगमन तालिका लोड हुँदैछ...');
        await fetchSchedules();
        renderScheduleList();
        hideLoading();
        showToast('अनुगमन तालिका अद्यावधिक भयो।', 'success');
    });
}

async function handleScheduleSubmit() {
    const form = document.getElementById('scheduleForm');
    if (!form) return;
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const payload = {
        type: 'schedule-monitoring',
        timestamp: new Date().toISOString(),
        sched_type: document.getElementById('sched_type')?.value || '',
        sched_pradesh: getProvinceNameFromSelect('sched_pradesh'),
        sched_jilla: document.getElementById('sched_jilla')?.value || '',
        sched_sthaaniya: document.getElementById('sched_sthaaniya')?.value || '',
        sched_office: document.getElementById('sched_office')?.value.trim() || '',
        sched_date: getStandardDate(document.getElementById('sched_date')?.value) || getTodayNepaliFormatted(),
        sched_time: document.getElementById('sched_time')?.value || '',
        sched_assigned_to: document.getElementById('sched_assigned_to')?.value.trim() || '',
        sched_repeat: document.getElementById('sched_repeat')?.value || 'एकपटक',
        sched_priority: document.getElementById('sched_priority')?.value || 'मध्यम',
        sched_remark: document.getElementById('sched_remark')?.value.trim() || '',
        sched_status: 'योजना बनाइएको',
        sched_completed_date: ''
    };

    const editTs = form.dataset.editTimestamp || '';
    if (editTs) payload.editTimestamp = editTs;

    showLoading('तालिका सुरक्षित गरिँदैछ...');
    try {
        await requestAppsScript(payload);
        if (editTs) {
            const idx = appState.allSchedules.findIndex(s => String(s.timestamp) === String(editTs));
            if (idx >= 0) appState.allSchedules[idx] = { ...appState.allSchedules[idx], ...payload, timestamp: editTs };
            delete form.dataset.editTimestamp;
        } else {
            appState.allSchedules.unshift(payload);
        }
        saveDashboardCache();
        form.reset();
        setDefaultFormDates();
        renderScheduleList();
        showToast('अनुगमन तालिका सुरक्षित गरियो।', 'success');
    } catch {
        addToPendingSync(payload);
        appState.allSchedules.unshift(payload);
        saveDashboardCache();
        renderScheduleList();
        showToast('नेटवर्क नहुँदा तालिका स्थानीय रूपमा सुरक्षित गरियो।', 'warning');
    } finally {
        hideLoading();
    }
}

function isScheduleOverdue(sched) {
    if (sched.sched_status === 'सम्पन्न' || sched.sched_status === 'पूरा भएको' || sched.sched_status === 'रद्द') return false;
    const p = parseNepaliDateString(sched.sched_date);
    if (!p) return false;
    const t = estimateCurrentBsDate();
    const sNum = p.year * 10000 + p.month * 100 + p.day;
    const tNum = t.year * 10000 + t.month * 100 + t.day;
    return sNum < tNum;
}

export function renderScheduleList() {
    const listEl = document.getElementById('scheduleListContainer');
    if (!listEl) return;

    const visible = appState.allSchedules.filter(s => shouldShowRecordForCurrentUser(s, 'schedule-monitoring'));

    let completed = 0, planned = 0, overdue = 0, inProgress = 0;
    visible.forEach(s => {
        const st = s.sched_status || 'योजना बनाइएको';
        if (st === 'सम्पन्न' || st === 'पूरा भएको') completed++;
        else if (st === 'चलिरहेको') inProgress++;
        else if (isScheduleOverdue(s)) overdue++;
        else if (st !== 'रद्द') planned++;
    });

    const setStat = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = toNepaliDigits(val);
    };
    setStat('schedTotalCount', visible.length);
    setStat('schedCompletedCount', completed);
    setStat('schedPendingCount', planned);
    setStat('schedOverdueCount', overdue);
    setStat('schedInProgressCount', inProgress);

    const typeFilter = document.getElementById('schedFilterType')?.value || '';
    const statusFilter = document.getElementById('schedFilterStatus')?.value || '';
    const search = (document.getElementById('schedSearchInput')?.value || '').trim().toLowerCase();

    const filtered = visible.filter(s => {
        if (typeFilter && s.sched_type !== typeFilter) return false;
        const st = s.sched_status || 'योजना बनाइएको';
        if (statusFilter === 'ढिला भएको') {
            if (!isScheduleOverdue(s)) return false;
        } else if (statusFilter && st !== statusFilter) {
            return false;
        }
        if (search) {
            const hay = `${s.sched_office} ${s.sched_jilla} ${s.sched_sthaaniya} ${s.sched_assigned_to} ${s.sched_remark}`.toLowerCase();
            if (!hay.includes(search)) return false;
        }
        return true;
    });

    if (!filtered.length) {
        listEl.innerHTML = `<div class="empty-state">${icon('schedule', 28)}<p>कुनै अनुगमन तालिका फेला परेन।</p></div>`;
        return;
    }

    const canManage = isAdminRole(getCurrentUserSession()?.role) || true;

    listEl.innerHTML = `
        <div class="table-scroll">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>अनुगमन प्रकार</th>
                        <th>कार्यालय / आयोजना</th>
                        <th>स्थान</th>
                        <th>मिति र समय</th>
                        <th>अनुगमनकर्ता</th>
                        <th>प्राथमिकता</th>
                        <th>स्थिति</th>
                        <th>कार्य</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map(s => {
                        const overdueFlag = isScheduleOverdue(s);
                        const st = overdueFlag ? 'ढिला भएको' : (s.sched_status || 'योजना बनाइएको');
                        const badgeCls = st === 'सम्पन्न' || st === 'पूरा भएको'
                            ? 'badge-success'
                            : overdueFlag || st === 'रद्द'
                            ? 'badge-danger'
                            : st === 'चलिरहेको'
                            ? 'badge-info'
                            : 'badge-warning';
                        const ts = escapeHtml(String(s.timestamp || ''));
                        return `
                            <tr>
                                <td><strong>${escapeHtml(s.sched_type || '—')}</strong><br><small>${escapeHtml(s.sched_repeat || '')}</small></td>
                                <td>${escapeHtml(s.sched_office || '—')}${s.sched_remark ? `<div class="cell-sub">${escapeHtml(s.sched_remark)}</div>` : ''}</td>
                                <td>${escapeHtml([s.sched_jilla, s.sched_sthaaniya].filter(Boolean).join(', ') || s.sched_pradesh || '—')}</td>
                                <td><span class="mono-num">${escapeHtml(toNepaliDigits(s.sched_date || '—'))}</span>${s.sched_time ? `<div class="cell-sub mono-num">${escapeHtml(s.sched_time)}</div>` : ''}</td>
                                <td>${escapeHtml(s.sched_assigned_to || '—')}</td>
                                <td><span class="status-badge ${s.sched_priority === 'उच्च' ? 'badge-danger' : 'badge-neutral'}">${escapeHtml(s.sched_priority || 'मध्यम')}</span></td>
                                <td><span class="status-badge ${badgeCls}">${escapeHtml(st)}</span></td>
                                <td>
                                    <div class="row-actions">
                                        ${st !== 'सम्पन्न' && st !== 'पूरा भएको' ? `<button type="button" class="btn-icon-sm btn-success-ghost sched-complete-btn" data-ts="${ts}" title="सम्पन्न चिन्ह लगाउनुहोस्">${icon('check', 14)}</button>` : ''}
                                        ${canManage ? `<button type="button" class="btn-icon-sm btn-danger-ghost sched-delete-btn" data-ts="${ts}" title="हटाउनुहोस्">${icon('trash', 14)}</button>` : ''}
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;

    listEl.querySelectorAll('.sched-complete-btn').forEach(btn => {
        btn.onclick = async () => {
            const ts = btn.dataset.ts;
            const today = getTodayNepaliFormatted();
            try {
                await requestAppsScript({ action: 'update_schedule_status', timestamp: ts, status: 'सम्पन्न', completed_date: today });
                const item = appState.allSchedules.find(x => String(x.timestamp) === String(ts));
                if (item) {
                    item.sched_status = 'सम्पन्न';
                    item.sched_completed_date = today;
                }
                saveDashboardCache();
                renderScheduleList();
                showToast('तालिका सम्पन्न रूपमा चिन्ह लगाइयो।', 'success');
            } catch {
                showToast('स्थिति अद्यावधिक गर्न सकिएन।', 'error');
            }
        };
    });

    listEl.querySelectorAll('.sched-delete-btn').forEach(btn => {
        btn.onclick = async () => {
            const ts = btn.dataset.ts;
            const ok = await showConfirmModal({
                title: 'तालिका हटाउनुहोस्',
                message: 'के तपाईं यो अनुगमन तालिका हटाउन चाहनुहुन्छ?',
                confirmText: 'हटाउनुहोस्',
                cancelText: 'रद्द',
                danger: true
            });
            if (!ok) return;
            try {
                await requestAppsScript({ action: 'delete_schedule', timestamp: ts });
                appState.allSchedules = appState.allSchedules.filter(x => String(x.timestamp) !== String(ts));
                saveDashboardCache();
                renderScheduleList();
                showToast('तालिका हटाइयो।', 'success');
            } catch {
                showToast('तालिका हटाउन समस्या भयो।', 'error');
            }
        };
    });
}
