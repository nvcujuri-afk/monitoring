/**
 * राष्ट्रिय सतर्कता केन्द्र (National Vigilance Centre - NVC)
 * Google Sheets Database & Web App Backend (Google Apps Script - Code.gs)
 *
 * प्रयोग गर्ने तरिका (Setup Instructions):
 * १. Google Sheets मा नयाँ Spreadsheet खोल्नुहोस् (वा अवस्थित Spreadsheet खोल्नुहोस्)।
 * २. मेनुबाट Extensions -> Apps Script मा जानुहोस्।
 * ३. त्यहाँ भएको कोड हटाई यो सम्पूर्ण Code.gs पेस्ट गर्नुहोस् र Save गर्नुहोस्।
 * ४. Function सूचीबाट setupSheet छानी Run गर्नुहोस् र मागिएको अनुमति दिनुहोस्।
 *    पुरानो AttendanceDetail data भए timestamp मिलेका विवरण पनि यही function ले migrate गर्छ।
 * ५. (ऐच्छिक - AI सारांशका लागि) Project Settings -> Script Properties मा
 *    Key: GEMINI_API_KEY र Value: तपाईंको Gemini API Key राख्नुहोस्।
 * ६. Deploy -> New deployment -> Select type: Web app छान्नुहोस्:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * ७. Deploy गरेपछि प्राप्त Web App URL कपी गरी वेब एपको "प्रणाली सेटिङ्गस्" मा राख्नुहोस्।
 */

const SHEET_NAMES = {
  SURVEY: 'Survey',
  MONITORING: 'Monitoring',
  ATTENDANCE: 'Attendance',
  ATTENDANCE_DETAILS: 'AttendanceDetails',
  PROJECT: 'ProjectMonitoring',
  SCHEDULE: 'ScheduleMonitoring',
  USERS: 'Users',
  AUDIT: 'AuditLog',
  AI_SUMMARY: 'AISummary'
};

const SHEET_HEADERS = {
  Survey: [
    'timestamp', 'survey_date', 'pradesh', 'jilla', 'sthaaniya_taha', 'gender',
    'karyalay_1', 'karyalay_2', 'karyalay_3', 'mukhya_karyalay',
    'janakari_chha', 'samay_janakari', 'kaam_bhayeko',
    'karan_kagajat', 'karan_karmachari', 'karan_na', 'karan_ghus',
    'sahayog_parera', 'helper_type', 'ghus_parera', 'ghus_diye_kaslai',
    'main_satisfaction', 'santushti_positive', 'santushti_negative', 'satisfaction_flag',
    'sujhaw', 'ramro_karyalay', 'weak_karyalay',
    'suchana_hak', 'ujuri_gareko', 'sunuwai_sahabhagi',
    'bikas_janakari', 'bikas_sahabhagi', 'gunastar', 'suchana_pati',
    'yojana_santushti', 'asantushti_karan_yojana', 'asantushti_karan_other'
  ],
  Monitoring: [
    'timestamp', 'm_date', 'm_pradesh', 'm_jilla', 'm_sthaaniya', 'm_office',
    'm_main_services',
    'm_q1', 'm_q2', 'm_q3', 'm_q4', 'm_q5', 'm_q6',
    'm_q7', 'm_q8', 'm_q9', 'm_q10', 'm_q11', 'm_q12',
    'f_1', 'f_2', 'f_3', 'f_4', 'f_5', 'f_6', 'f_7', 'f_8', 'f_9', 'f_10',
    'm_problems', 'm_measures',
    'd_total', 'd_working', 'd_vacant', 'd_pending', 'd_excess',
    'm_comment', 'monitor_name', 'monitor_rank'
  ],
  Attendance: [
    'timestamp', 'pradesh', 'jilla', 'sthaaniya', 'office', 'date', 'time', 'phone',
    'total_staff', 'working_staff', 'vacant_staff',
    'monitor_name', 'monitor_rank', 'a_office_officer', 'a_office_rank', 'rows'
  ],
  AttendanceDetails: [
    'attendance_timestamp', 'date', 'pradesh', 'jilla', 'sthaaniya', 'office', 'time',
    'category', 'rank', 'symbol', 'name', 'extra'
  ],
  ProjectMonitoring: [
    'timestamp', 'pm_project_name', 'pm_pradesh', 'pm_jilla', 'pm_sthaaniya_taha', 'pm_ward_no',
    'pm_implementing_agency', 'pm_contractor_name', 'pm_agreement_no',
    'pm_agreement_date', 'pm_start_date', 'pm_expected_end_date',
    'pm_approved_cost', 'pm_spent_amount', 'pm_physical_progress',
    'pm_monitoring_date', 'pm_monitoring_team',
    'pm_obj_1', 'pm_obj_1_remark', 'pm_obj_2', 'pm_obj_2_remark',
    'pm_obj_3', 'pm_obj_3_remark', 'pm_obj_4', 'pm_obj_4_remark',
    'pm_quality_1', 'pm_quality_1_remark', 'pm_quality_2', 'pm_quality_2_remark',
    'pm_quality_3', 'pm_quality_3_remark', 'pm_quality_4', 'pm_quality_4_remark',
    'pm_economic_1', 'pm_economic_1_remark', 'pm_economic_2', 'pm_economic_2_remark',
    'pm_economic_3', 'pm_economic_3_remark', 'pm_economic_4', 'pm_economic_4_remark',
    'pm_achievement_1', 'pm_achievement_1_remark', 'pm_achievement_2', 'pm_achievement_2_remark',
    'pm_achievement_3', 'pm_achievement_3_remark', 'pm_achievement_4', 'pm_achievement_4_remark',
    'pm_procurement_1', 'pm_procurement_1_remark', 'pm_procurement_2', 'pm_procurement_2_remark',
    'pm_procurement_3', 'pm_procurement_3_remark',
    'pm_overall_remark', 'pm_recommendation'
  ],
  ScheduleMonitoring: [
    'timestamp', 'sched_type', 'sched_pradesh', 'sched_jilla', 'sched_sthaaniya',
    'sched_office', 'sched_date', 'sched_time', 'sched_assigned_to',
    'sched_repeat', 'sched_priority', 'sched_remark',
    'sched_status', 'sched_completed_date'
  ],
  Users: [
    'username', 'password', 'fullName', 'email', 'mobile', 'role',
    'ministry', 'province', 'district', 'localLevel', 'officeName',
    'status', 'mustChangePassword', 'resetRequested', 'createdAt', 'updatedAt'
  ],
  AuditLog: ['timestamp', 'username', 'action', 'details'],
  AISummary: ['timestamp', 'type', 'summary', 'suggestions', 'kpis', 'raw_json']
};

/* ==================== HTTP ENTRY POINTS ==================== */

function doGet(e) {
  const params = parseQueryParams_(e && e.parameter ? e.parameter : {});
  return jsonResponse_(handleRequest_(params));
}

function doPost(e) {
  let params = {};
  try {
    if (e && e.postData && e.postData.contents) {
      params = JSON.parse(e.postData.contents);
    } else if (e && e.parameter) {
      params = parseQueryParams_(e.parameter);
    }
  } catch (err) {
    return jsonResponse_({ status: 'error', message: 'अवैध JSON अनुरोध: ' + err.message });
  }
  return jsonResponse_(handleRequest_(params));
}

function parseQueryParams_(raw) {
  const out = {};
  Object.keys(raw || {}).forEach(k => {
    const val = raw[k];
    if (typeof val === 'string' && (val.startsWith('{') || val.startsWith('['))) {
      try {
        out[k] = JSON.parse(val);
        return;
      } catch (ignore) {}
    }
    out[k] = val;
  });
  return out;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ==================== MAIN ROUTER ==================== */

function handleRequest_(params) {
  const action = String(params.action || '').trim();
  const type = String(params.type || '').trim();

  try {
    // Health check / setup verification
    if (action === 'ping') {
      const ss = getSpreadsheet_();
      ensureAllSheets_(ss);
      return {
        status: 'success',
        spreadsheetName: ss.getName(),
        sheets: Object.values(SHEET_NAMES),
        message: 'Google Sheet डाटाबेस सफलतापूर्वक जडान भयो।'
      };
    }

    // Auth & User Management
    if (action === 'check_login') return handleLogin_(params);
    if (action === 'signup') return handleSignup_(params);
    if (action === 'forgot_password') return handleForgotPassword_(params);
    if (action === 'change_password') return handleChangePassword_(params);
    if (action === 'get_all_users') return handleGetAllUsers_();
    if (action === 'get_pending_registrations') return handleGetPendingUsers_();
    if (action === 'get_password_reset_requests') return handleGetResetRequests_();
    if (action === 'approve_user') return handleApproveUser_(params);
    if (action === 'reject_user') return handleRejectUser_(params);
    if (action === 'approve_password_reset') return handleApprovePasswordReset_(params);
    if (action === 'reject_password_reset') return handleRejectPasswordReset_(params);
    if (action === 'create_user') return handleCreateUser_(params);
    if (action === 'update_user') return handleUpdateUser_(params);
    if (action === 'delete_user') return handleDeleteUser_(params);

    // Audit Log
    if (action === 'get_audit_log') return handleGetAuditLog_();
    if (action === 'clear_audit_log') return handleClearAuditLog_(params);

    // Schedules
    if (action === 'get_schedules') return handleGetSchedules_(params);
    if (action === 'update_schedule_status') return handleUpdateScheduleStatus_(params);
    if (action === 'delete_schedule') return handleDeleteRecord_({ type: 'schedule-monitoring', timestamp: params.timestamp });

    // Record Delete
    if (action === 'delete') return handleDeleteRecord_(params);

    // AI Analysis & Save Summary
    if (action === 'analyze') return handleAnalyze_(params);
    if (action === 'save_ai_summary') return handleSaveAiSummary_(params);

    // Form Submissions (Create or Update by editTimestamp)
    if (type) {
      return handleFormSubmission_(params);
    }

    // Default GET: Return Dashboard Datasets
    return handleGetDashboardData_(params);
  } catch (err) {
    return { status: 'error', message: err.message || String(err) };
  }
}

/* ==================== SPREADSHEET HELPERS ==================== */

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet_(name) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(name);
  const defaultHeaders = SHEET_HEADERS[name] || [];

  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (defaultHeaders.length) {
      sheet.appendRow(defaultHeaders);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, defaultHeaders.length).setFontWeight('bold');
    }
    if (name === SHEET_NAMES.USERS) {
      seedDefaultAdmin_(sheet);
    }
  } else if (sheet.getLastRow() === 0 && defaultHeaders.length) {
    sheet.appendRow(defaultHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, defaultHeaders.length).setFontWeight('bold');
    if (name === SHEET_NAMES.USERS) {
      seedDefaultAdmin_(sheet);
    }
  }
  return sheet;
}

function ensureAllSheets_() {
  Object.values(SHEET_NAMES).forEach(name => getOrCreateSheet_(name));
}

function setupSheet() {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    ensureAllSheets_();
    const legacyImport = migrateLegacyAttendanceDetail_();
    PropertiesService.getScriptProperties().deleteProperty('attendance_details_backfilled_v1');
    ensureAttendanceDetailsBackfilled_(getOrCreateSheet_(SHEET_NAMES.ATTENDANCE_DETAILS));
    legacyImport.records.forEach(replaceAttendanceDetailsWithoutLock_);
    Logger.log(
      'Legacy AttendanceDetail import: ' + legacyImport.importedEntries +
      ' employee rows imported; ' + legacyImport.skippedRows + ' rows skipped because timestamp did not match.'
    );
  } finally {
    lock.releaseLock();
  }
  Logger.log('All sheets are ready.');
}

function seedDefaultAdmin_(usersSheet) {
  const now = new Date().toISOString();
  usersSheet.appendRow([
    'admin',
    hashPassword_('nvc123'),
    'System Administrator',
    'admin@nvc.gov.np',
    '',
    'admin',
    'प्रधानमन्त्री तथा मन्त्रिपरिषद्को कार्यालय',
    'बागमती प्रदेश',
    'काठमाडौं',
    'काठमाडौँ महानगरपालिका',
    'राष्ट्रिय सतर्कता केन्द्र',
    'active',
    'false',
    'false',
    now,
    now
  ]);
}

function sheetToObjects_(sheetName, options) {
  const opts = options || {};
  const sheet = getOrCreateSheet_(sheetName);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const headers = values[0].map(h => String(h || '').trim());
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const rowArr = values[i];
    if (rowArr.every(cell => cell === '' || cell === null || cell === undefined)) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      if (!h) return;
      let val = rowArr[idx];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      if (opts.parseJsonFields && opts.parseJsonFields.indexOf(h) !== -1 && typeof val === 'string') {
        try {
          val = val ? JSON.parse(val) : [];
        } catch (ignore) {
          val = [];
        }
      }
      obj[h] = val;
    });
    rows.push(obj);
  }
  return rows;
}

function upsertRowByTimestamp_(sheetName, payload, keyField) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sheet = getOrCreateSheet_(sheetName);
    const lastCol = Math.max(1, sheet.getLastColumn());
    let headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h || '').trim());

    const ignoredKeys = { action: true, type: true, editTimestamp: true, queuedAt: true };
    const cleanPayload = {};
    Object.keys(payload).forEach(k => {
      if (ignoredKeys[k]) return;
      const v = payload[k];
      cleanPayload[k] = (v !== null && typeof v === 'object') ? JSON.stringify(v) : (v === undefined ? '' : v);
    });

    // Auto-add any new field columns cleanly
    Object.keys(cleanPayload).forEach(k => {
      if (headers.indexOf(k) === -1) {
        headers.push(k);
        sheet.getRange(1, headers.length).setValue(k).setFontWeight('bold');
      }
    });

    const editKey = payload.editTimestamp ? String(payload.editTimestamp) : '';
    const matchColIdx = headers.indexOf(keyField || 'timestamp');

    if (editKey && matchColIdx !== -1) {
      cleanPayload[keyField || 'timestamp'] = editKey;
      const allData = sheet.getDataRange().getValues();
      for (let r = 1; r < allData.length; r++) {
        const cellVal = allData[r][matchColIdx] instanceof Date
          ? allData[r][matchColIdx].toISOString()
          : String(allData[r][matchColIdx] || '');
        if (cellVal === editKey) {
          const updatedRow = headers.map((h, ci) =>
            Object.prototype.hasOwnProperty.call(cleanPayload, h) ? cleanPayload[h] : allData[r][ci]
          );
          sheet.getRange(r + 1, 1, 1, headers.length).setValues([updatedRow]);
          return { updated: true, timestamp: editKey };
        }
      }
    }

    const rowValues = headers.map(h =>
      Object.prototype.hasOwnProperty.call(cleanPayload, h) ? cleanPayload[h] : ''
    );
    sheet.appendRow(rowValues);
    return { updated: false, timestamp: cleanPayload[keyField || 'timestamp'] || '' };
  } finally {
    lock.releaseLock();
  }
}

function deleteRowByField_(sheetName, fieldName, matchValue) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const sheet = getOrCreateSheet_(sheetName);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return false;
    const headers = data[0].map(h => String(h || '').trim());
    const colIdx = headers.indexOf(fieldName);
    if (colIdx === -1) return false;

    const target = String(matchValue || '').trim();
    for (let r = data.length - 1; r >= 1; r--) {
      const val = data[r][colIdx] instanceof Date ? data[r][colIdx].toISOString() : String(data[r][colIdx] || '').trim();
      if (val === target) {
        sheet.deleteRow(r + 1);
        return true;
      }
    }
    return false;
  } finally {
    lock.releaseLock();
  }
}

/* ==================== DASHBOARD DATA & FORMS ==================== */

function getSheetByRecordType_(type) {
  switch (String(type || '').trim()) {
    case 'survey': return SHEET_NAMES.SURVEY;
    case 'monitoring': return SHEET_NAMES.MONITORING;
    case 'attendance': return SHEET_NAMES.ATTENDANCE;
    case 'project-monitoring': return SHEET_NAMES.PROJECT;
    case 'schedule-monitoring': return SHEET_NAMES.SCHEDULE;
    default: return '';
  }
}

function handleGetDashboardData_(params) {
  const user = params.user_session || null;
  const survey = filterByUserRole_(sheetToObjects_(SHEET_NAMES.SURVEY), user, 'survey').reverse();
  const monitoring = filterByUserRole_(sheetToObjects_(SHEET_NAMES.MONITORING), user, 'monitoring').reverse();
  const attendance = filterByUserRole_(
    attendanceRecordsForDashboard_(),
    user,
    'attendance'
  ).reverse();
  const projectMonitoring = filterByUserRole_(sheetToObjects_(SHEET_NAMES.PROJECT), user, 'project-monitoring').reverse();

  return {
    status: 'success',
    survey: survey,
    monitoring: monitoring,
    attendance: attendance,
    projectMonitoring: projectMonitoring
  };
}

function attendanceRecordsForDashboard_() {
  const records = sheetToObjects_(SHEET_NAMES.ATTENDANCE, { parseJsonFields: ['rows'] });
  const recordsByTimestamp = new Map();
  const recordsWithoutTimestamp = [];

  records.forEach(record => {
    const key = normalizeAttendanceTimestampKey_(record.timestamp);
    if (!key) {
      recordsWithoutTimestamp.push(record);
      return;
    }
    if (!recordsByTimestamp.has(key)) recordsByTimestamp.set(key, record);
  });

  sheetToObjects_(SHEET_NAMES.ATTENDANCE_DETAILS).forEach(detail => {
    const key = normalizeAttendanceTimestampKey_(detail.attendance_timestamp);
    if (!key) return;

    let record = recordsByTimestamp.get(key);
    if (!record) {
      record = { timestamp: key, rows: [] };
      recordsByTimestamp.set(key, record);
    }
    if (!Array.isArray(record.rows)) record.rows = [];

    ['date', 'pradesh', 'jilla', 'sthaaniya', 'office', 'time'].forEach(field => {
      if (!record[field] && detail[field]) record[field] = detail[field];
    });

    const entry = {
      category: detail.category || '',
      rank: detail.rank || '',
      symbol: detail.symbol || '',
      name: detail.name || '',
      extra: detail.extra || ''
    };
    if (!Object.keys(entry).some(field => String(entry[field]).trim())) return;
    if (!record.rows.some(existing => existing && sameAttendanceDetail_(existing, entry))) {
      record.rows.push(entry);
    }
  });

  return Array.from(recordsByTimestamp.values()).concat(recordsWithoutTimestamp);
}

function filterByUserRole_(records, user, type) {
  if (!user || !user.role) return records;
  const role = String(user.role || '').toLowerCase().trim();
  if (role === 'admin' || role === 'superadmin') return records;

  return records.filter(rec => {
    let p = '', d = '', l = '';
    if (type === 'monitoring') {
      p = rec.m_pradesh || ''; d = rec.m_jilla || ''; l = rec.m_sthaaniya || '';
    } else if (type === 'attendance') {
      p = rec.pradesh || ''; d = rec.jilla || ''; l = rec.sthaaniya || '';
    } else if (type === 'project-monitoring') {
      p = rec.pm_pradesh || ''; d = rec.pm_jilla || ''; l = rec.pm_sthaaniya_taha || '';
    } else if (type === 'schedule-monitoring') {
      p = rec.sched_pradesh || ''; d = rec.sched_jilla || ''; l = rec.sched_sthaaniya || '';
    } else {
      p = rec.pradesh || ''; d = rec.jilla || ''; l = rec.sthaaniya_taha || '';
    }
    if (role === 'province_admin' && user.province) return String(p).trim() === String(user.province).trim();
    if (role === 'district_admin' && user.district) return String(d).trim() === String(user.district).trim();
    if ((role === 'user' || role === 'local_level_user') && user.localLevel) return String(l).trim() === String(user.localLevel).trim();
    return true;
  });
}

function handleFormSubmission_(params) {
  const type = String(params.type || '').trim();
  const sheetName = getSheetByRecordType_(type);
  if (!sheetName) {
    return { status: 'error', message: 'अमान्य फारम प्रकार: ' + type };
  }
  if (!params.timestamp) {
    params.timestamp = new Date().toISOString();
  }
  const submission = type === 'attendance'
    ? Object.assign({}, params, { editTimestamp: params.editTimestamp || params.timestamp })
    : params;
  const result = upsertRowByTimestamp_(sheetName, submission, 'timestamp');
  if (type === 'attendance') {
    replaceAttendanceDetails_(Object.assign({}, params, { timestamp: result.timestamp }));
  }
  appendAuditLog_(
    params.submittedBy || params.monitor_name || 'system',
    result.updated ? 'UPDATE_' + type.toUpperCase() : 'SUBMIT_' + type.toUpperCase(),
    'Timestamp: ' + result.timestamp
  );
  return {
    status: 'success',
    updated: result.updated,
    timestamp: result.timestamp,
    message: 'तथ्याङ्क Google Sheet मा सफलतापूर्वक सुरक्षित गरियो।'
  };
}

function handleDeleteRecord_(params) {
  const type = String(params.type || '').trim();
  const timestamp = String(params.timestamp || '').trim();
  const sheetName = getSheetByRecordType_(type);
  if (!sheetName || !timestamp) {
    return { status: 'error', message: 'मेटाउन आवश्यक विवरण अपुग छ।' };
  }
  const deleted = deleteRowByField_(sheetName, 'timestamp', timestamp);
  if (deleted) {
    if (type === 'attendance') deleteAttendanceDetails_(timestamp);
    appendAuditLog_('admin', 'DELETE_' + type.toUpperCase(), 'Deleted timestamp: ' + timestamp);
    return { status: 'success', message: 'रेकर्ड हटाइयो।' };
  }
  return { status: 'error', message: 'रेकर्ड फेला परेन।' };
}

function attendanceDetailRows_(record) {
  let entries = record.rows;
  if (typeof entries === 'string') {
    try {
      entries = JSON.parse(entries);
    } catch (ignore) {
      entries = [];
    }
  }
  if (!Array.isArray(entries)) return [];

  const timestamp = normalizeAttendanceTimestampKey_(record.timestamp);
  return entries
    .filter(entry => entry && typeof entry === 'object')
    .filter(entry => [entry.category, entry.rank, entry.symbol, entry.name, entry.extra]
      .some(value => String(value || '').trim()))
    .map(entry => [
      timestamp,
      record.date || '',
      record.pradesh || '',
      record.jilla || '',
      record.sthaaniya || '',
      record.office || '',
      record.time || '',
      entry.category || '',
      entry.rank || '',
      entry.symbol || '',
      entry.name || '',
      entry.extra || ''
    ]);
}

function ensureAttendanceDetailsBackfilled_(sheet) {
  const properties = PropertiesService.getScriptProperties();
  const migrationKey = 'attendance_details_backfilled_v1';
  if (properties.getProperty(migrationKey) === 'true') return;

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(header => String(header || '').trim());
  const timestampCol = headers.indexOf('attendance_timestamp');
  if (timestampCol === -1) throw new Error('AttendanceDetails मा attendance_timestamp स्तम्भ भेटिएन।');

  const existingTimestamps = new Set(
    values.slice(1).map(row => normalizeAttendanceTimestampKey_(row[timestampCol])).filter(Boolean)
  );
  const oldRecords = sheetToObjects_(SHEET_NAMES.ATTENDANCE, { parseJsonFields: ['rows'] });
  const rowsToAdd = oldRecords
    .filter(record => !existingTimestamps.has(normalizeAttendanceTimestampKey_(record.timestamp)))
    .flatMap(attendanceDetailRows_);

  if (rowsToAdd.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAdd.length, rowsToAdd[0].length).setValues(rowsToAdd);
  }
  properties.setProperty(migrationKey, 'true');
}

function replaceAttendanceDetails_(record) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    replaceAttendanceDetailsWithoutLock_(record);
  } finally {
    lock.releaseLock();
  }
}

function replaceAttendanceDetailsWithoutLock_(record) {
  const sheet = getOrCreateSheet_(SHEET_NAMES.ATTENDANCE_DETAILS);
  ensureAttendanceDetailsBackfilled_(sheet);

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(header => String(header || '').trim());
  const timestampCol = headers.indexOf('attendance_timestamp');
  if (timestampCol === -1) throw new Error('AttendanceDetails मा attendance_timestamp स्तम्भ भेटिएन।');

  const timestamp = normalizeAttendanceTimestampKey_(record.timestamp);
  for (let row = values.length - 1; row >= 1; row--) {
    if (normalizeAttendanceTimestampKey_(values[row][timestampCol]) === timestamp) {
      sheet.deleteRow(row + 1);
    }
  }

  const detailRows = attendanceDetailRows_(record);
  if (detailRows.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, detailRows.length, detailRows[0].length).setValues(detailRows);
  }
}

function normalizeAttendanceTimestampKey_(value) {
  if (value instanceof Date) return value.toISOString();
  const text = String(value || '').trim();
  if (!text) return '';
  const parsed = new Date(text);
  return isNaN(parsed.getTime()) ? text : parsed.toISOString();
}

function normalizeLegacyAttendanceHeader_(value) {
  return String(value || '').replace(/^['"]|['"]$/g, '').trim().toLowerCase();
}

function sameAttendanceDetail_(left, right) {
  return ['category', 'rank', 'symbol', 'name', 'extra'].every(key =>
    String(left[key] || '').trim() === String(right[key] || '').trim()
  );
}

function migrateLegacyAttendanceDetail_() {
  const legacySheet = getSpreadsheet_().getSheetByName('AttendanceDetail');
  if (!legacySheet || legacySheet.getLastRow() <= 1) {
    return { records: [], importedEntries: 0, skippedRows: 0 };
  }

  const legacyValues = legacySheet.getDataRange().getValues();
  const legacyHeaders = legacyValues[0].map(normalizeLegacyAttendanceHeader_);
  const detailCols = {
    timestamp: legacyHeaders.indexOf('timestamp'),
    category: legacyHeaders.indexOf('category'),
    rank: legacyHeaders.indexOf('rank'),
    symbol: legacyHeaders.indexOf('symbol'),
    name: legacyHeaders.indexOf('name'),
    extra: legacyHeaders.indexOf('extra')
  };
  const missingHeaders = Object.keys(detailCols).filter(key => detailCols[key] === -1);
  if (missingHeaders.length) {
    throw new Error('AttendanceDetail मा आवश्यक column छुटेका छन्: ' + missingHeaders.join(', '));
  }

  const attendanceSheet = getOrCreateSheet_(SHEET_NAMES.ATTENDANCE);
  const attendanceValues = attendanceSheet.getDataRange().getValues();
  const attendanceHeaders = attendanceValues[0].map(normalizeLegacyAttendanceHeader_);
  const timestampCol = attendanceHeaders.indexOf('timestamp');
  if (timestampCol === -1) {
    return { records: [], importedEntries: 0, skippedRows: legacyValues.length - 1 };
  }

  let rowsCol = attendanceHeaders.indexOf('rows');
  if (rowsCol === -1) {
    rowsCol = attendanceHeaders.length;
    attendanceSheet.getRange(1, rowsCol + 1).setValue('rows').setFontWeight('bold');
  }

  const parents = new Map();
  const ambiguousTimestamps = new Set();
  for (let row = 1; row < attendanceValues.length; row++) {
    const key = normalizeAttendanceTimestampKey_(attendanceValues[row][timestampCol]);
    if (!key) continue;
    if (parents.has(key)) {
      ambiguousTimestamps.add(key);
      continue;
    }

    let rows = attendanceValues[row][rowsCol];
    if (typeof rows === 'string' && rows.trim()) {
      try {
        rows = JSON.parse(rows);
      } catch (err) {
        throw new Error('Attendance row ' + (row + 1) + ' को rows JSON पढ्न सकिएन।');
      }
    }
    if (!Array.isArray(rows)) {
      if (rows !== '' && rows !== null && rows !== undefined) {
        throw new Error('Attendance row ' + (row + 1) + ' को rows array होइन।');
      }
      rows = [];
    }

    const record = {};
    attendanceHeaders.forEach((header, col) => {
      if (header) record[header] = attendanceValues[row][col];
    });
    record.timestamp = normalizeAttendanceTimestampKey_(attendanceValues[row][timestampCol]);
    record.rows = rows;
    parents.set(key, { rowNumber: row + 1, record: record, changed: false });
  }

  let importedEntries = 0;
  let skippedRows = 0;
  legacyValues.slice(1).forEach(detail => {
    const timestamp = normalizeAttendanceTimestampKey_(detail[detailCols.timestamp]);
    const parent = parents.get(timestamp);
    if (!timestamp || !parent || ambiguousTimestamps.has(timestamp)) {
      skippedRows++;
      return;
    }

    const entry = {
      category: String(detail[detailCols.category] || '').trim(),
      rank: String(detail[detailCols.rank] || '').trim(),
      symbol: String(detail[detailCols.symbol] || '').trim(),
      name: String(detail[detailCols.name] || '').trim(),
      extra: String(detail[detailCols.extra] || '').trim()
    };
    if (parent.record.rows.some(existing => sameAttendanceDetail_(existing, entry))) return;
    parent.record.rows.push(entry);
    parent.changed = true;
    importedEntries++;
  });

  const changedParents = [];
  parents.forEach(parent => {
    if (!parent.changed) return;
    attendanceSheet.getRange(parent.rowNumber, rowsCol + 1).setValue(JSON.stringify(parent.record.rows));
    changedParents.push(parent.record);
  });
  return { records: changedParents, importedEntries: importedEntries, skippedRows: skippedRows };
}

function deleteAttendanceDetails_(timestamp) {
  const sheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.ATTENDANCE_DETAILS);
  if (!sheet || sheet.getLastRow() <= 1) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(header => String(header || '').trim());
    const timestampCol = headers.indexOf('attendance_timestamp');
    if (timestampCol === -1) return;

    const target = String(timestamp || '').trim();
    for (let row = values.length - 1; row >= 1; row--) {
      if (String(values[row][timestampCol] || '').trim() === target) {
        sheet.deleteRow(row + 1);
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/* ==================== SCHEDULE MONITORING ==================== */

function handleGetSchedules_(params) {
  const schedules = sheetToObjects_(SHEET_NAMES.SCHEDULE).reverse();
  return { status: 'success', schedules: schedules };
}

function handleUpdateScheduleStatus_(params) {
  const ts = String(params.timestamp || '').trim();
  if (!ts) return { status: 'error', message: 'Timestamp आवश्यक छ।' };
  const result = upsertRowByTimestamp_(SHEET_NAMES.SCHEDULE, {
    editTimestamp: ts,
    sched_status: params.status || 'सम्पन्न',
    sched_completed_date: params.completed_date || ''
  }, 'timestamp');
  appendAuditLog_('system', 'UPDATE_SCHEDULE_STATUS', ts + ' -> ' + (params.status || 'सम्पन्न'));
  return { status: result.updated ? 'success' : 'error', message: result.updated ? 'स्थिति अद्यावधिक भयो।' : 'तालिका फेला परेन।' };
}

/* ==================== AUTHENTICATION & USERS ==================== */

function hashPassword_(plain) {
  const raw = String(plain || '');
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  const hex = digest.map(b => ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2)).join('');
  return 'sha256:' + hex;
}

function verifyPassword_(plain, stored) {
  const s = String(stored || '');
  if (!s) return false;
  if (s.indexOf('sha256:') === 0) {
    return hashPassword_(plain) === s;
  }
  return String(plain || '') === s;
}

function sanitizeUser_(u) {
  return {
    username: u.username || '',
    fullName: u.fullName || '',
    email: u.email || '',
    mobile: u.mobile || '',
    role: u.role || 'user',
    ministry: u.ministry || '',
    province: u.province || '',
    district: u.district || '',
    localLevel: u.localLevel || '',
    officeName: u.officeName || '',
    status: u.status || 'active',
    mustChangePassword: u.mustChangePassword === true || String(u.mustChangePassword).toLowerCase() === 'true',
    resetRequested: u.resetRequested === true || String(u.resetRequested).toLowerCase() === 'true'
  };
}

function handleLogin_(params) {
  const username = String(params.username || '').trim().toLowerCase();
  const password = String(params.password || '');
  if (!username || !password) {
    return { status: 'error', message: 'युजरनेम र पासवर्ड आवश्यक छ।' };
  }

  const users = sheetToObjects_(SHEET_NAMES.USERS);
  const found = users.find(u =>
    String(u.username || '').trim().toLowerCase() === username ||
    String(u.email || '').trim().toLowerCase() === username
  );

  if (!found || !verifyPassword_(password, found.password)) {
    return { status: 'error', message: 'अवैध युजरनेम वा पासवर्ड।' };
  }
  if (String(found.status || '').toLowerCase() === 'pending') {
    return { status: 'error', message: 'तपाईंको खाता एडमिन स्वीकृतिको प्रतीक्षामा छ।' };
  }
  if (String(found.status || '').toLowerCase() !== 'active') {
    return { status: 'error', message: 'यो प्रयोगकर्ता खाता निष्क्रिय छ।' };
  }

  appendAuditLog_(found.username, 'LOGIN', 'User logged in');
  return { status: 'success', user: sanitizeUser_(found) };
}

function handleSignup_(params) {
  const email = String(params.email || '').trim().toLowerCase();
  const fullName = String(params.fullName || '').trim();
  if (!email || !fullName) {
    return { status: 'error', message: 'पूरा नाम र इमेल आवश्यक छ।' };
  }

  const users = sheetToObjects_(SHEET_NAMES.USERS);
  const exists = users.some(u => String(u.username || '').trim().toLowerCase() === email || String(u.email || '').trim().toLowerCase() === email);
  if (exists) {
    return { status: 'error', message: 'यो इमेलबाट पहिले नै खाता वा अनुरोध दर्ता छ।' };
  }

  const now = new Date().toISOString();
  upsertRowByTimestamp_(SHEET_NAMES.USERS, {
    username: email,
    password: hashPassword_(Math.random().toString(36).slice(-10)),
    fullName: fullName,
    email: email,
    mobile: params.mobile || '',
    role: 'user',
    ministry: params.ministry || '',
    province: params.province || '',
    district: params.district || '',
    localLevel: params.localLevel || '',
    officeName: params.office || params.officeName || '',
    status: 'pending',
    mustChangePassword: 'true',
    resetRequested: 'false',
    createdAt: now,
    updatedAt: now
  }, 'username');

  appendAuditLog_(email, 'SIGNUP_REQUEST', fullName + ' requested registration');
  return { status: 'success', message: 'तपाईंको दर्ता अनुरोध सफलतापूर्वक पठाइएको छ। एडमिन स्वीकृति पछि लगइन गर्न सकिनेछ।' };
}

function handleForgotPassword_(params) {
  const uname = String(params.username || '').trim().toLowerCase();
  const users = sheetToObjects_(SHEET_NAMES.USERS);
  const found = users.find(u =>
    String(u.username || '').trim().toLowerCase() === uname ||
    String(u.email || '').trim().toLowerCase() === uname
  );
  if (!found) {
    return { status: 'error', message: 'प्रयोगकर्ता फेला परेन।' };
  }
  upsertRowByTimestamp_(SHEET_NAMES.USERS, {
    editTimestamp: found.username,
    resetRequested: 'true',
    updatedAt: new Date().toISOString()
  }, 'username');
  appendAuditLog_(found.username, 'FORGOT_PASSWORD_REQUEST', 'Requested temporary password reset');
  return { status: 'success', message: 'पासवर्ड रिसेट अनुरोध एडमिन समक्ष पठाइएको छ।' };
}

function handleChangePassword_(params) {
  const uname = String(params.username || '').trim().toLowerCase();
  const currentPassword = String(params.currentPassword || '');
  const newPassword = String(params.newPassword || '');
  if (newPassword.length < 6) {
    return { status: 'error', message: 'नयाँ पासवर्ड कम्तीमा ६ अक्षरको हुनुपर्छ।' };
  }

  const users = sheetToObjects_(SHEET_NAMES.USERS);
  const found = users.find(u => String(u.username || '').trim().toLowerCase() === uname);
  if (!found || !verifyPassword_(currentPassword, found.password)) {
    return { status: 'error', message: 'हालको पासवर्ड मिलेन।' };
  }

  upsertRowByTimestamp_(SHEET_NAMES.USERS, {
    editTimestamp: found.username,
    password: hashPassword_(newPassword),
    mustChangePassword: 'false',
    resetRequested: 'false',
    updatedAt: new Date().toISOString()
  }, 'username');

  appendAuditLog_(found.username, 'CHANGE_PASSWORD', 'User changed password');
  return { status: 'success', message: 'पासवर्ड सफलतापूर्वक परिवर्तन गरियो।' };
}

function handleGetAllUsers_() {
  const users = sheetToObjects_(SHEET_NAMES.USERS).map(sanitizeUser_);
  return { status: 'success', users: users };
}

function handleGetPendingUsers_() {
  const users = sheetToObjects_(SHEET_NAMES.USERS)
    .filter(u => String(u.status || '').toLowerCase() === 'pending')
    .map(sanitizeUser_);
  return { status: 'success', users: users };
}

function handleGetResetRequests_() {
  const users = sheetToObjects_(SHEET_NAMES.USERS)
    .filter(u => u.resetRequested === true || String(u.resetRequested).toLowerCase() === 'true')
    .map(sanitizeUser_);
  return { status: 'success', users: users };
}

function handleApproveUser_(params) {
  const uname = String(params.username || '').trim();
  const users = sheetToObjects_(SHEET_NAMES.USERS);
  const found = users.find(u => String(u.username || '').trim() === uname);
  if (!found) return { status: 'error', message: 'प्रयोगकर्ता फेला परेन।' };

  const tempPw = 'Nvc@' + Math.floor(1000 + Math.random() * 9000);
  upsertRowByTimestamp_(SHEET_NAMES.USERS, {
    editTimestamp: found.username,
    password: hashPassword_(tempPw),
    status: 'active',
    mustChangePassword: 'true',
    updatedAt: new Date().toISOString()
  }, 'username');

  sendEmailSafely_(
    found.email,
    'राष्ट्रिय सतर्कता केन्द्र - खाता स्वीकृत भयो',
    'नमस्कार ' + (found.fullName || found.username) + ',\n\nतपाईंको खाता स्वीकृत भएको छ।\nयुजरनेम: ' + found.username + '\nअस्थायी पासवर्ड: ' + tempPw + '\n\nकृपया लगइन गरेपछि पासवर्ड परिवर्तन गर्नुहोला।'
  );

  appendAuditLog_('admin', 'APPROVE_USER', 'Approved ' + found.username);
  return { status: 'success', message: 'प्रयोगकर्ता स्वीकृत भयो। अस्थायी पासवर्ड: ' + tempPw };
}

function handleRejectUser_(params) {
  const uname = String(params.username || '').trim();
  deleteRowByField_(SHEET_NAMES.USERS, 'username', uname);
  appendAuditLog_('admin', 'REJECT_USER', 'Rejected registration ' + uname);
  return { status: 'success', message: 'दर्ता अनुरोध अस्वीकृत गरियो।' };
}

function handleApprovePasswordReset_(params) {
  const uname = String(params.username || '').trim();
  const users = sheetToObjects_(SHEET_NAMES.USERS);
  const found = users.find(u => String(u.username || '').trim() === uname);
  if (!found) return { status: 'error', message: 'प्रयोगकर्ता फेला परेन।' };

  const tempPw = 'Nvc@' + Math.floor(1000 + Math.random() * 9000);
  upsertRowByTimestamp_(SHEET_NAMES.USERS, {
    editTimestamp: found.username,
    password: hashPassword_(tempPw),
    mustChangePassword: 'true',
    resetRequested: 'false',
    updatedAt: new Date().toISOString()
  }, 'username');

  sendEmailSafely_(
    found.email,
    'राष्ट्रिय सतर्कता केन्द्र - अस्थायी पासवर्ड',
    'नमस्कार ' + (found.fullName || found.username) + ',\n\nतपाईंको अस्थायी पासवर्ड: ' + tempPw + '\nकृपया लगइन गरी नयाँ पासवर्ड सेट गर्नुहोला।'
  );

  appendAuditLog_('admin', 'APPROVE_PASSWORD_RESET', 'Reset password for ' + found.username);
  return { status: 'success', message: 'पासवर्ड रिसेट स्वीकृत भयो। अस्थायी पासवर्ड: ' + tempPw };
}

function handleRejectPasswordReset_(params) {
  const uname = String(params.username || '').trim();
  upsertRowByTimestamp_(SHEET_NAMES.USERS, {
    editTimestamp: uname,
    resetRequested: 'false',
    updatedAt: new Date().toISOString()
  }, 'username');
  appendAuditLog_('admin', 'REJECT_PASSWORD_RESET', 'Rejected reset for ' + uname);
  return { status: 'success', message: 'पासवर्ड रिसेट अनुरोध अस्वीकृत गरियो।' };
}

function handleCreateUser_(params) {
  const ud = params.userData || {};
  const uname = String(ud.username || params.username || '').trim();
  if (!uname) return { status: 'error', message: 'युजरनेम आवश्यक छ।' };

  const users = sheetToObjects_(SHEET_NAMES.USERS);
  if (users.some(u => String(u.username || '').trim().toLowerCase() === uname.toLowerCase())) {
    return { status: 'error', message: 'यो युजरनेम पहिले नै अवस्थित छ।' };
  }

  const now = new Date().toISOString();
  const rawPw = ud.password ? String(ud.password) : 'Nvc@1234';
  upsertRowByTimestamp_(SHEET_NAMES.USERS, {
    username: uname,
    password: hashPassword_(rawPw),
    fullName: ud.fullName || '',
    email: ud.email || '',
    mobile: ud.mobile || '',
    role: ud.role || 'user',
    ministry: ud.ministry || '',
    province: ud.province || '',
    district: ud.district || '',
    localLevel: ud.localLevel || '',
    officeName: ud.officeName || '',
    status: ud.status || 'active',
    mustChangePassword: ud.password ? 'false' : 'true',
    resetRequested: 'false',
    createdAt: now,
    updatedAt: now
  }, 'username');

  appendAuditLog_(params.adminUsername || 'admin', 'CREATE_USER', 'Created user: ' + uname);
  return { status: 'success', message: 'प्रयोगकर्ता सिर्जना गरियो।' };
}

function handleUpdateUser_(params) {
  const ud = params.userData || {};
  const uname = String(ud.username || params.username || '').trim();
  if (!uname) return { status: 'error', message: 'युजरनेम आवश्यक छ।' };

  const updateObj = {
    editTimestamp: uname,
    fullName: ud.fullName || '',
    email: ud.email || '',
    mobile: ud.mobile || '',
    role: ud.role || 'user',
    ministry: ud.ministry || '',
    province: ud.province || '',
    district: ud.district || '',
    localLevel: ud.localLevel || '',
    officeName: ud.officeName || '',
    status: ud.status || 'active',
    updatedAt: new Date().toISOString()
  };
  if (ud.password) {
    updateObj.password = hashPassword_(ud.password);
  }

  const res = upsertRowByTimestamp_(SHEET_NAMES.USERS, updateObj, 'username');
  appendAuditLog_(params.adminUsername || 'admin', 'UPDATE_USER', 'Updated user: ' + uname);
  return { status: res.updated ? 'success' : 'error', message: res.updated ? 'प्रयोगकर्ता अद्यावधिक भयो।' : 'प्रयोगकर्ता फेला परेन।' };
}

function handleDeleteUser_(params) {
  const uname = String(params.username || '').trim();
  if (!uname || uname === 'admin') {
    return { status: 'error', message: 'मुख्य एडमिन खाता हटाउन मिल्दैन।' };
  }
  const ok = deleteRowByField_(SHEET_NAMES.USERS, 'username', uname);
  appendAuditLog_(params.adminUsername || 'admin', 'DELETE_USER', 'Deleted user: ' + uname);
  return { status: ok ? 'success' : 'error', message: ok ? 'प्रयोगकर्ता हटाइयो।' : 'प्रयोगकर्ता फेला परेन।' };
}

/* ==================== AUDIT LOG ==================== */

function appendAuditLog_(username, action, details) {
  try {
    const sheet = getOrCreateSheet_(SHEET_NAMES.AUDIT);
    sheet.appendRow([new Date().toISOString(), String(username || 'system'), String(action || ''), String(details || '')]);
  } catch (ignore) {}
}

function handleGetAuditLog_() {
  const logs = sheetToObjects_(SHEET_NAMES.AUDIT).reverse().slice(0, 500);
  return { status: 'success', logs: logs };
}

function handleClearAuditLog_() {
  const sheet = getOrCreateSheet_(SHEET_NAMES.AUDIT);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.deleteRows(2, lastRow - 1);
  }
  return { status: 'success', message: 'अडिट लग खाली गरियो।' };
}

/* ==================== AI ANALYSIS & SUMMARY ==================== */

function handleAnalyze_(params) {
  const payload = params.data || {};
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');

  if (apiKey) {
    try {
      const prompt = 'तपाईं नेपाल सरकारको राष्ट्रिय सतर्कता केन्द्र (NVC) को अनुगमन तथा सुशासन विश्लेषक हुनुहुन्छ। ' +
        'तल दिइएको सारांश तथ्याङ्कको आधारमा शुद्ध नेपाली भाषामा वैध JSON मात्र फर्काउनुहोस्: ' +
        '{"summary":"...","suggestions":["..."],"kpis":["..."]}\n\nतथ्याङ्क:\n' + JSON.stringify(payload);

      const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey);
      const resp = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        }),
        muteHttpExceptions: true
      });
      const json = JSON.parse(resp.getContentText());
      const rawText = json && json.candidates && json.candidates[0] &&
        json.candidates[0].content && json.candidates[0].content.parts &&
        json.candidates[0].content.parts[0] ? json.candidates[0].content.parts[0].text : '';

      if (rawText) {
        const parsed = JSON.parse(rawText);
        return { status: 'success', parsed: parsed, raw: rawText };
      }
    } catch (ignore) {}
  }

  // Fallback statistical summary when GEMINI_API_KEY is not configured
  const agg = payload.aggregates || {};
  const type = payload.type || 'survey';
  const loc = agg.location ? agg.location + ' क्षेत्रको ' : '';
  const summaryParts = [];
  if (type === 'survey') {
    summaryParts.push(loc + 'कुल ' + (agg.total || agg.surveys || 0) + ' सेवाग्राही सर्वेक्षणमध्ये ' + (agg.satisfied || 0) + ' जना सन्तुष्ट र ' + (agg.unsatisfied || 0) + ' जना असन्तुष्ट देखिएको छ।');
  } else if (type === 'monitoring') {
    summaryParts.push(loc + 'कुल ' + (agg.total || agg.monitorings || 0) + ' कार्यालय अनुगमनमा ' + (agg.clearCharter || agg.charterClear || 0) + ' कार्यालयमा स्पष्ट नागरिक वडापत्र पाइएको छ।');
  } else if (type === 'attendance') {
    summaryParts.push(loc + 'कुल ' + (agg.visits || 0) + ' हाजिरी अनुगमनमा दरबन्दी ' + (agg.totalStaff || 0) + ' मध्ये कार्यरत ' + (agg.workingStaff || 0) + ' र कैफियतमा ' + (agg.flaggedStaff || 0) + ' कर्मचारी अभिलेख भएका छन्।');
  } else {
    summaryParts.push(loc + 'कुल ' + (agg.totalProjects || 0) + ' आयोजनाको औसत भौतिक प्रगति ' + (agg.avgPhysicalProgress || 0) + '% रहेको छ।');
  }

  const parsedFallback = {
    summary: summaryParts.join(' '),
    suggestions: [
      'नागरिक वडापत्र, सूचना पाटी र उजुरी पेटिकाको नियमित अद्यावधिक र दृश्यता सुनिश्चित गर्ने।',
      'कर्मचारी समयपालना र पोशाक अनुगमनमा देखिएका कैफियतमा तत्काल स्पष्टीकरण र सुधार कारबाही अघि बढाउने।',
      'न्यून प्रगति र रिक्त दरबन्दी उच्च भएका निकायमा प्राथमिकताका साथ अनुगमन र समन्वय गर्ने।'
    ],
    kpis: [
      'सेवा प्रवाह सन्तुष्टि र समयमै काम सम्पन्न दर',
      'कर्मचारी उपस्थिति र रिक्त दरबन्दी अनुपात',
      'आयोजना भौतिक तथा वित्तीय प्रगति सन्तुलन'
    ]
  };
  return { status: 'success', parsed: parsedFallback, raw: parsedFallback.summary };
}

function handleSaveAiSummary_(params) {
  const data = params.data || {};
  const parsed = data.parsed || {};
  const sheet = getOrCreateSheet_(SHEET_NAMES.AI_SUMMARY);
  sheet.appendRow([
    new Date().toISOString(),
    String(params.type || 'survey'),
    String(parsed.summary || data.raw || ''),
    JSON.stringify(parsed.suggestions || []),
    JSON.stringify(parsed.kpis || []),
    JSON.stringify(data)
  ]);
  return { status: 'success', message: 'AI सारांश सुरक्षित गरियो।' };
}

function sendEmailSafely_(to, subject, body) {
  try {
    if (to && String(to).indexOf('@') !== -1) {
      MailApp.sendEmail(String(to).trim(), subject, body);
    }
  } catch (ignore) {}
}
