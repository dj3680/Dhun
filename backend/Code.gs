/*************************************************
 * Dhun — Backend (Google Apps Script)
 * One spreadsheet tab "Codes" with columns:
 *   code | name | role | active | sessionId | device | createdAt | lastLogin | locked
 *
 * Setup (2 minutes, same as StuDy):
 *  1. Create a Google Sheet (the Codes + UserData tabs, headers and the
 *     admin row are created automatically on first use).
 *  2. Extensions → Apps Script → paste this whole file → Save.
 *  3. Deploy → New deployment → Web app → Execute as: Me,
 *     Who has access: Anyone → Deploy → copy the Web App URL.
 *  4. Paste that URL in the app: Profile → Backend Connection.
 *
 * Rules enforced here (server-side, cannot be bypassed from the app):
 *  - Login succeeds only for an existing, active code.
 *  - Every login creates a fresh sessionId, replacing the old one —
 *    so the previous device is logged out automatically.
 *  - Only a session belonging to an ADMIN code can create / revoke /
 *    kick / delete codes.
 *************************************************/

var TAB = 'Codes';
// Creating or deleting a Dhun ID also needs this password (checked here,
// server-side — the app asks for it and passes it along).
var ADMIN_PWD = '@9588293Dinesh';

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(TAB);
  if (!sh) { sh = ss.insertSheet(TAB); sh.appendRow(['code', 'name', 'role', 'active', 'sessionId', 'device', 'createdAt', 'lastLogin', 'locked']); }
  return sh;
}
function rows_() {
  var sh = sheet_();
  var data = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    out.push({
      row: i + 1,
      code: String(data[i][0]), name: String(data[i][1] || 'User'), role: String(data[i][2] || 'user'),
      active: data[i][3] === true || String(data[i][3]).toUpperCase() === 'TRUE',
      sessionId: String(data[i][4] || ''), device: String(data[i][5] || ''),
      createdAt: Number(data[i][6] || 0), lastLogin: Number(data[i][7] || 0),
      locked: (data[i][8] === undefined || data[i][8] === '') ? true : (data[i][8] === true || String(data[i][8]).toUpperCase() === 'TRUE')
    });
  }
  return out;
}
function find_(code) {
  var rs = rows_();
  for (var i = 0; i < rs.length; i++) if (rs[i].code === String(code)) return rs[i];
  return null;
}
function dataSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('UserData');
  if (!sh) { sh = ss.insertSheet('UserData'); sh.appendRow(['code', 'data', 'updatedAt']); }
  return sh;
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function requireAdmin_(code, sessionId) {
  var rec = find_(code);
  if (!rec || !rec.active || rec.role !== 'admin' || !rec.sessionId || rec.sessionId !== String(sessionId)) return null;
  return rec;
}

function ensureSetup_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(TAB);
  if (!sh) {
    sh = ss.insertSheet(TAB);
    sh.getRange('A:A').setNumberFormat('@');
    sh.appendRow(['code', 'name', 'role', 'active', 'sessionId', 'device', 'createdAt', 'lastLogin', 'locked']);
  }
  if (sh.getLastRow() < 2) {
    var now = new Date().getTime();
    sh.appendRow(['9588293680', 'Dinesh', 'admin', true, '', '', now, 0, true]);
    sh.appendRow(['9000000002', 'User', 'user', true, '', '', now, 0, true]);
  }
  if (!ss.getSheetByName('UserData')) {
    var ud = ss.insertSheet('UserData');
    ud.appendRow(['code', 'data', 'updatedAt']);
  }
}

function doPost(e) {
  try {
    ensureSetup_();
    var body = JSON.parse(e.postData.contents || '{}');
    var action = body.action;
    var sh = sheet_();

    if (action === 'login') {
      var rec = find_(body.code);
      if (!rec) return json_({ ok: false, error: 'Invalid code. Please check and try again.' });
      if (!rec.active) return json_({ ok: false, error: 'This code has been deactivated by the admin.' });
      if (rec.locked && rec.sessionId && String(body.sessionId || '') !== rec.sessionId) {
        return json_({ ok: false, error: 'This Dhun ID is locked to another device. To log in here, first turn OFF "Restrict login to other devices" on that device.' });
      }
      var sid = Utilities.getUuid().replace(/-/g, '') + Date.now().toString(36);
      sh.getRange(rec.row, 5).setValue(sid);                    // sessionId (replaces old → old device dies)
      sh.getRange(rec.row, 6).setValue(String(body.device || ''));
      sh.getRange(rec.row, 8).setValue(Date.now());
      return json_({ ok: true, name: rec.name, role: rec.role, sessionId: sid, locked: rec.locked });
    }

    if (action === 'validate') {
      var v = find_(body.code);
      return json_({ ok: !!(v && v.active && v.sessionId && v.sessionId === String(body.sessionId)), locked: v ? v.locked : true });
    }

    if (action === 'setLocked') {
      var sl = find_(body.code);
      if (!sl || !sl.active || !sl.sessionId || sl.sessionId !== String(body.sessionId)) return json_({ ok: false, error: 'Session expired' });
      sh.getRange(sl.row, 9).setValue(!!body.locked);
      return json_({ ok: true, locked: !!body.locked });
    }

    if (action === 'getData') {
      var g = find_(body.code);
      if (!g || !g.active || !g.sessionId || g.sessionId !== String(body.sessionId)) return json_({ ok: false, error: 'Session expired' });
      var dsh = dataSheet_();
      var dvals = dsh.getDataRange().getValues();
      for (var di = 1; di < dvals.length; di++) {
        if (String(dvals[di][0]) === String(body.code)) {
          try { return json_({ ok: true, data: JSON.parse(dvals[di][1] || 'null') }); }
          catch (e2) { return json_({ ok: true, data: null }); }
        }
      }
      return json_({ ok: true, data: null });
    }

    if (action === 'setData') {
      var s2 = find_(body.code);
      if (!s2 || !s2.active || !s2.sessionId || s2.sessionId !== String(body.sessionId)) return json_({ ok: false, error: 'Session expired' });
      var payload = JSON.stringify(body.data || {});
      if (payload.length > 45000) return json_({ ok: false, error: 'Data too large' });
      var ush = dataSheet_();
      var uvals = ush.getDataRange().getValues();
      for (var ui = 1; ui < uvals.length; ui++) {
        if (String(uvals[ui][0]) === String(body.code)) {
          ush.getRange(ui + 1, 2).setValue(payload);
          ush.getRange(ui + 1, 3).setValue(Date.now());
          return json_({ ok: true });
        }
      }
      ush.appendRow([String(body.code), payload, Date.now()]);
      return json_({ ok: true });
    }

    if (action === 'logout') {
      var l = find_(body.code);
      if (l && l.sessionId === String(body.sessionId)) { sh.getRange(l.row, 5).setValue(''); sh.getRange(l.row, 6).setValue(''); }
      return json_({ ok: true });
    }

    if (action === 'rename') {
      var rn = find_(body.code);
      if (!rn || !rn.active || !rn.sessionId || rn.sessionId !== String(body.sessionId)) return json_({ ok: false, error: 'Session expired' });
      var nm = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!nm) return json_({ ok: false, error: 'Name cannot be empty' });
      sh.getRange(rn.row, 2).setValue(nm);
      return json_({ ok: true, name: nm });
    }

    if (action === 'adminList') {
      if (!requireAdmin_(body.code, body.sessionId)) return json_({ ok: false, error: 'Not admin' });
      return json_({ ok: true, codes: rows_().map(function (r) { delete r.row; return r; }) });
    }

    if (action === 'adminCreate') {
      if (!requireAdmin_(body.code, body.sessionId)) return json_({ ok: false, error: 'Not admin' });
      if (String(body.pwd || '') !== ADMIN_PWD) return json_({ ok: false, error: 'Wrong password' });
      var nc = String(body.newCode || '');
      if (!/^\d{10}$/.test(nc)) return json_({ ok: false, error: 'Code must be 10 digits' });
      if (find_(nc)) return json_({ ok: false, error: 'This code already exists.' });
      sh.appendRow([nc, String(body.name || 'User'), 'user', true, '', '', Date.now(), 0, true]);
      return json_({ ok: true });
    }

    if (action === 'adminSetActive') {
      if (!requireAdmin_(body.code, body.sessionId)) return json_({ ok: false, error: 'Not admin' });
      var t = find_(body.target);
      if (!t || t.role === 'admin') return json_({ ok: false, error: 'Not found' });
      sh.getRange(t.row, 4).setValue(!!body.active);
      if (!body.active) { sh.getRange(t.row, 5).setValue(''); sh.getRange(t.row, 6).setValue(''); }
      return json_({ ok: true });
    }

    if (action === 'adminKick') {
      if (!requireAdmin_(body.code, body.sessionId)) return json_({ ok: false, error: 'Not admin' });
      var k = find_(body.target);
      if (!k) return json_({ ok: false, error: 'Not found' });
      sh.getRange(k.row, 5).setValue(''); sh.getRange(k.row, 6).setValue('');
      return json_({ ok: true });
    }

    if (action === 'adminDelete') {
      if (!requireAdmin_(body.code, body.sessionId)) return json_({ ok: false, error: 'Not admin' });
      if (String(body.pwd || '') !== ADMIN_PWD) return json_({ ok: false, error: 'Wrong password' });
      var d = find_(body.target);
      if (!d || d.role === 'admin') return json_({ ok: false, error: 'Not found' });
      sh.deleteRow(d.row);
      return json_({ ok: true });
    }

    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}
