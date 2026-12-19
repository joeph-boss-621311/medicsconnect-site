/* MedicsConnect: Step 1 (accounts, profiles, matching, connections, safety, verification, admin). Talks to the Supabase project; privacy rules live in the database. */
(function () {
  'use strict';
  var C = window.MCCFG, L = window.L, sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true } });
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var T = function (x) { return window.I18N && I18N.t ? I18N.t(x) : x; };
  var S = { session: null, me: null, urls: {}, lurls: {} };
  var GRAD = ['#0d1b2e,#2a4a7a', '#ff6a55,#c9a45c', '#16294a,#ff6a55', '#7a5230,#c9a45c', '#2a4a7a,#8aa4cf', '#5b2a4a,#ff8a73', '#1f3b57,#c9a45c', '#8a3b2e,#ff6a55'];
  var goalName = function (g) { var f = L.goals.filter(function (x) { return x[0] === g; })[0]; return f ? f[1] : g; };

  /* ---------- helpers ---------- */
  async function rpc(name, args) { var r = await sb.rpc(name, args || {}); if (r.error) { if (/REGISTRATION_REQUIRED/.test(r.error.message)) { S.reg = null; setTimeout(render, 0); throw new Error('Please pay the registration fee to continue.'); } throw new Error(r.error.message); } return r.data; }
  var toastT; function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 3800); }
  async function signed(bucket, paths) {
    var cache = bucket === 'photos' ? S.urls : S.lurls, need = paths.filter(function (p) { return p && !cache[p]; });
    if (need.length) { var r = await sb.storage.from(bucket).createSignedUrls(need, 3600); (r.data || []).forEach(function (x) { if (x.signedUrl) cache[x.path] = x.signedUrl; }); }
    return cache;
  }
  function grad(n) { var h = 0; n = String(n); for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return GRAD[h % GRAD.length]; }
  function ph(m, extra) { var u = m.photo && S.urls[m.photo]; return '<div class="ph ' + (extra || '') + '" style="--g:' + grad(m.name || m.id).split(',')[0] + '">' + (u ? '<img alt="" src="' + esc(u) + '">' : '<span class="ini">' + esc(String(m.name || '?').trim()[0] || '?') + '<i class="fa-solid fa-heart-pulse"></i></span>') + (m.verified ? '<span class="ver"><i class="fa-solid fa-circle-check"></i> Verified</span>' : '') + '</div>'; }
  function ago(ts) { var m = Math.max(1, Math.round((Date.now() - new Date(ts)) / 60000)); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  function tick(m) { return m.verified ? ' <i class="fa-solid fa-circle-check tick" title="Licence verified"></i>' : ''; }
  var pickHtml = function (key, opts, sel) { return '<div class="pick" data-pick="' + key + '">' + opts.map(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<button type="button" data-v="' + esc(v) + '" aria-pressed="' + ((sel || []).indexOf(v) > -1) + '">' + esc(t) + '</button>'; }).join('') + '</div>'; };
  var opt = function (list, val, ph0) { return (ph0 ? '<option value="">' + ph0 + '</option>' : '') + list.map(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join(''); };
  var REQ = ' <span class="req" title="Required"><b aria-hidden="true">*</b><span class="sr"> required</span></span>', OPT = ' <span class="opt">optional</span>';
  var fld = function (label, inner, err) { return '<label><span class="lt">' + label + '</span>' + inner + '<span class="err">' + (err || 'Please check this field.') + '</span></label>'; };

  /* ---------- shell ---------- */
  function backlink(h, t) { return '<a class="backlink" href="' + h + '"><i class="fa-solid fa-chevron-left"></i> ' + t + '</a>'; }
  function hhmm(ts) { return new Date(ts).toLocaleTimeString(window.I18N && I18N.locale, { hour: '2-digit', minute: '2-digit' }); }
  function dshort(ts) { var d = new Date(ts); return d.toDateString() === new Date().toDateString() ? hhmm(ts) : d.toLocaleDateString(window.I18N && I18N.locale, { day: 'numeric', month: 'short' }); }
  function appShell(body, active) {
    if (body.indexOf('<!--chat-->') === 0) return body;
    var tabs = [['#/discover', 'fa-compass', 'Discover'], ['#/chats', 'fa-comment-dots', 'Chats'], ['#/connections', 'fa-heart', 'Connections'], ['#/me', 'fa-user', 'Me']];
    var bar = tabs.map(function (t) { var on = active === t[0]; return '<a href="' + t[0] + '" class="tab' + (on ? ' on' : '') + '"><i class="fa-' + (on ? 'solid' : 'regular') + ' ' + t[1] + '"></i><span>' + t[2] + '</span>' + (t[0] === '#/chats' && S.unread ? '<b class="dot">' + S.unread + '</b>' : '') + (t[0] === '#/discover' && !on && S.newCount > 0 && S.newNotify !== false ? '<b class="dot">' + S.newCount + '</b>' : '') + '</a>'; }).join('');
    var bal = S.wallet ? S.wallet.balance : 0;
    return '<div class="amb" aria-hidden="true"></div><header class="apptop"><a class="logo" href="#/discover"><i class="fa-solid fa-heart-pulse"></i>' + C.brand + '</a><button type="button" class="coinchip" data-act="coininfo" aria-label="Coins: view balance and details"><i class="fa-solid fa-coins"></i><b>' + bal + '</b><i class="fa-solid fa-circle-info coinchip__i"></i></button></header><main class="appmain"><div class="appcol fade">' + body + '</div></main><nav class="tabbar" aria-label="Main">' + bar + '</nav>';
  }
  function shell(body, active) {
    var m = S.me, adm = m && m.is_admin, items;
    if (S.session && m && m.exists && !adm) return appShell(body, active);
    if (!S.session) items = [['#/login', 'Sign in'], ['#/join', 'Join']];
    else if (adm) items = [['#/admin', 'Overview'], ['#/admin/members', 'Members'], ['#/admin/verify', 'Verification'], ['#/admin/reports', 'Reports'], ['#/admin/photos', 'Photos'], ['#/admin/support', 'Support']];
    else items = [];
    var links = items.map(function (i) { return '<a href="' + i[0] + '" class="' + (active === i[0] ? 'on' : '') + '">' + i[1] + '</a>'; }).join('');
    return '<header class="top"><div class="wrap top__in"><a class="logo" href="' + (S.session ? (adm ? '#/admin' : '#/discover') : 'index.html') + '"><i class="fa-solid fa-heart-pulse"></i>' + C.brand + '</a><nav class="nav">' + links + '</nav><div class="top__r">' +
      (S.session ? '<button class="btn btn-line btn-sm" data-act="logout" aria-label="Sign out" title="Sign out"><span class="so-t">Sign out</span><i class="fa-solid fa-right-from-bracket so-i"></i></button>' : '<a class="btn btn-ghost btn-sm" href="index.html">Home</a>') + '<button class="burger" data-act="burger" aria-label="Menu"><i class="fa-solid fa-bars"></i></button></div></div></header><div class="drawer" id="drawer">' + links + '</div>' +
      '<main class="page"><div class="wrap fade">' + body + '</div></main><footer class="footer"><div class="wrap"><span><b>' + C.brand + '</b> · for medical professionals, 18+ only</span><span>Website by <b>JKB Global</b></span></div></footer>';
  }
  function put(html, active) { $('#root').innerHTML = shell(html, active); window.scrollTo(0, 0); }

  /* ---------- auth views ---------- */
  /* SafeGate-style auth: one floating card, brand panel + segmented Sign in / Create account */
  var inp = function (icon, label, name, type, ac, ph0, err, eye) { return '<label><span class="lt">' + label + '</span><span class="inp"><i class="' + icon + '"></i><input name="' + name + '" type="' + type + '" autocomplete="' + ac + '" placeholder="' + ph0 + '">' + (eye ? '<button type="button" class="eye" data-act="eye" aria-label="Show password"><i class="fa-regular fa-eye"></i></button>' : '') + '</span><span class="err">' + err + '</span></label>'; };
  function authView(join) {
    var brand = '<div class="auth__brand"><div><span class="logo"><i class="fa-solid fa-heart-pulse"></i>' + C.brand + '</span><div class="k" style="color:var(--coral2);margin:1.6rem 0 .6rem">For medical professionals</div><h2>Love that <em>understands</em> your shifts.</h2><p>Meet doctors, nurses, pharmacists and others in medicine, around the world.</p></div>' +
      '<div class="flow" aria-hidden="true"><div class="flow__n"><span><i class="fa-solid fa-user-doctor"></i></span><small>You</small></div><div class="flow__line"></div><div class="flow__n big"><span>92%</span><small>Strong match</small></div><div class="flow__line"></div><div class="flow__n"><span><i class="fa-solid fa-heart"></i></span><small>Connected</small></div></div>' +
      '<a class="btn btn-glass btn-sm" href="' + (join ? '#/login' : '#/join') + '" style="align-self:flex-start">' + (join ? 'I already have an account' : 'Create a free account') + '</a></div>';
    var seg = '<div class="seg2"><a href="#/login" class="' + (join ? '' : 'on') + '">Sign in</a><a href="#/join" class="' + (join ? 'on' : '') + '">Create account</a></div>';
    var form = join ?
      '<h1>Create account</h1><p class="sub">Free to join. Next you will build your profile, about 4 minutes.</p><form id="joinform" novalidate>' + inp('fa-regular fa-envelope', 'Email address' + REQ, 'email', 'email', 'email', 'you@example.com', 'Enter a valid email.') + inp('fa-solid fa-lock', 'Password' + REQ, 'password', 'password', 'new-password', 'At least 8 characters', 'At least 8 characters.', true) + inp('fa-solid fa-lock', 'Confirm password' + REQ, 'password2', 'password', 'new-password', 'Type it again', 'The passwords do not match.', true) + '<button type="submit" class="btn btn-coral btn-block btn-lg">Create account</button></form>'
      : '<h1>Welcome back</h1><p class="sub">Sign in to see your matches.</p><form id="loginform" novalidate>' + inp('fa-regular fa-envelope', 'Email address', 'email', 'email', 'email', 'you@example.com', 'Enter your email.') + inp('fa-solid fa-lock', 'Password', 'password', 'password', 'current-password', 'Your password', 'Enter your password.', true) + '<div style="text-align:right;margin:-.5rem 0 1rem"><button type="button" class="ghostlink" data-act="forgot" style="font-size:.85rem">Forgot password?</button></div><button type="submit" class="btn btn-coral btn-block btn-lg">Sign in</button></form>';
    var perks = '<ul class="perks2"><li><i class="fa-solid fa-circle-check"></i>Every licence is checked by a person on our team</li><li><i class="fa-solid fa-eye-slash"></i>Hide your profile from colleagues if you want</li><li><i class="fa-solid fa-lock"></i>Your phone, email and birthday are never shown</li></ul>';
    var test = join ? '' : '<div class="testacc"><b>Test accounts (preview only)</b> · password Demo#Pass2026<div class="tools" style="margin-top:.5rem"><button class="btn btn-line btn-sm" data-act="fill" data-e="demo1@example.com">A woman member</button><button class="btn btn-line btn-sm" data-act="fill" data-e="demo2@example.com">A man member</button><button class="btn btn-navy btn-sm" data-act="fill" data-e="demo-admin@example.com">Admin</button></div></div>';
    return '<div class="authwrap"><div class="authcard">' + brand + '<div class="auth__form">' + seg + form + perks + '</div></div><div class="badges"><span><i class="fa-solid fa-shield-halved"></i>Encrypted connection</span><span><i class="fa-solid fa-user-lock"></i>Adults 18+ only</span><span><i class="fa-solid fa-user-check"></i>Licence verification</span></div><p class="muted" style="text-align:center;font-size:.8rem">By continuing you agree to our Terms and Privacy Policy.</p>' + test + '</div>';
  }
  function loginView() { return authView(false); }
  function joinView() { return authView(true); }
  function resetView() {
    return '<div class="authwrap"><div class="authcard" style="grid-template-columns:1fr;max-width:30rem"><div class="auth__form"><h1>Set a new password</h1><p class="sub">Choose a new password for your account.</p><form id="resetform" novalidate>' + inp('fa-solid fa-lock', 'New password', 'password', 'password', 'new-password', 'At least 8 characters', 'At least 8 characters.', true) + inp('fa-solid fa-lock', 'Confirm password', 'password2', 'password', 'new-password', 'Type it again', 'The passwords do not match.', true) + '<button type="submit" class="btn btn-coral btn-block btn-lg">Save new password</button></form></div></div></div>';
  }

  /* ---------- profile form sections ---------- */
  var reg = { step: 1, d: null, files: [], price: null };
  var DIALS = 'AF:93:Afghanistan|AL:355:Albania|DZ:213:Algeria|AO:244:Angola|AR:54:Argentina|AM:374:Armenia|AU:61:Australia|AT:43:Austria|AZ:994:Azerbaijan|BH:973:Bahrain|BD:880:Bangladesh|BY:375:Belarus|BE:32:Belgium|BJ:229:Benin|BO:591:Bolivia|BA:387:Bosnia|BW:267:Botswana|BR:55:Brazil|BG:359:Bulgaria|BF:226:Burkina Faso|BI:257:Burundi|KH:855:Cambodia|CM:237:Cameroon|CA:1:Canada|CF:236:Central African Rep.|TD:235:Chad|CL:56:Chile|CN:86:China|CO:57:Colombia|CG:242:Congo|CD:243:DR Congo|CR:506:Costa Rica|CI:225:Côte d’Ivoire|HR:385:Croatia|CU:53:Cuba|CY:357:Cyprus|CZ:420:Czechia|DK:45:Denmark|DJ:253:Djibouti|EC:593:Ecuador|EG:20:Egypt|SV:503:El Salvador|GQ:240:Equatorial Guinea|ER:291:Eritrea|EE:372:Estonia|SZ:268:Eswatini|ET:251:Ethiopia|FJ:679:Fiji|FI:358:Finland|FR:33:France|GA:241:Gabon|GM:220:Gambia|GE:995:Georgia|DE:49:Germany|GH:233:Ghana|GR:30:Greece|GT:502:Guatemala|GN:224:Guinea|GW:245:Guinea-Bissau|GY:592:Guyana|HT:509:Haiti|HN:504:Honduras|HK:852:Hong Kong|HU:36:Hungary|IS:354:Iceland|IN:91:India|ID:62:Indonesia|IR:98:Iran|IQ:964:Iraq|IE:353:Ireland|IL:972:Israel|IT:39:Italy|JM:1876:Jamaica|JP:81:Japan|JO:962:Jordan|KZ:7:Kazakhstan|KE:254:Kenya|KW:965:Kuwait|KG:996:Kyrgyzstan|LA:856:Laos|LV:371:Latvia|LB:961:Lebanon|LS:266:Lesotho|LR:231:Liberia|LY:218:Libya|LT:370:Lithuania|LU:352:Luxembourg|MG:261:Madagascar|MW:265:Malawi|MY:60:Malaysia|MV:960:Maldives|ML:223:Mali|MT:356:Malta|MR:222:Mauritania|MU:230:Mauritius|MX:52:Mexico|MD:373:Moldova|MN:976:Mongolia|ME:382:Montenegro|MA:212:Morocco|MZ:258:Mozambique|MM:95:Myanmar|NA:264:Namibia|NP:977:Nepal|NL:31:Netherlands|NZ:64:New Zealand|NI:505:Nicaragua|NE:227:Niger|NG:234:Nigeria|NO:47:Norway|OM:968:Oman|PK:92:Pakistan|PS:970:Palestine|PA:507:Panama|PG:675:Papua New Guinea|PY:595:Paraguay|PE:51:Peru|PH:63:Philippines|PL:48:Poland|PT:351:Portugal|QA:974:Qatar|RO:40:Romania|RU:7:Russia|RW:250:Rwanda|SA:966:Saudi Arabia|SN:221:Senegal|RS:381:Serbia|SL:232:Sierra Leone|SG:65:Singapore|SK:421:Slovakia|SI:386:Slovenia|SO:252:Somalia|ZA:27:South Africa|KR:82:South Korea|SS:211:South Sudan|ES:34:Spain|LK:94:Sri Lanka|SD:249:Sudan|SR:597:Suriname|SE:46:Sweden|CH:41:Switzerland|SY:963:Syria|TW:886:Taiwan|TJ:992:Tajikistan|TZ:255:Tanzania|TH:66:Thailand|TG:228:Togo|TN:216:Tunisia|TR:90:Türkiye|TM:993:Turkmenistan|UG:256:Uganda|UA:380:Ukraine|AE:971:United Arab Emirates|GB:44:United Kingdom|US:1:United States|UY:598:Uruguay|UZ:998:Uzbekistan|VE:58:Venezuela|VN:84:Vietnam|YE:967:Yemen|ZM:260:Zambia|ZW:263:Zimbabwe'.split('|').map(function (s) { var p = s.split(':'); return { iso: p[0], dial: p[1], name: p[2] }; });
  function flagOf(iso) { return String.fromCodePoint(iso.charCodeAt(0) + 127397, iso.charCodeAt(1) + 127397); }
  function splitPhone(v) {
    v = String(v || '').replace(/[^\d+]/g, ''); var iso = '', rest = v;
    if (v.charAt(0) === '+') { var best = null; DIALS.forEach(function (c) { if (v.indexOf('+' + c.dial) === 0 && (!best || c.dial.length > best.dial.length)) best = c; }); if (best) { iso = best.iso; rest = v.slice(best.dial.length + 1); } else rest = v.slice(1); }
    return { iso: iso, num: rest };
  }
  function phoneField(d) {
    var s = splitPhone(d.phone);
    var o = '<option value=""' + (s.iso === '' ? ' selected' : '') + ' disabled hidden>Code</option>' + DIALS.map(function (c) { return '<option value="' + c.iso + '"' + (c.iso === s.iso ? ' selected' : '') + '>' + flagOf(c.iso) + ' ' + esc(c.name) + ' +' + c.dial + '</option>'; }).join('');
    return '<div style="display:flex;gap:.5rem"><select name="phone_cc" aria-label="Country code" style="flex:0 0 42%;min-width:0">' + o + '</select><input name="phone_local" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="9020746508" value="' + esc(s.num) + '" style="flex:1;min-width:0"></div>';
  }
  function joinPhone(form) {
    var cc = form.elements.phone_cc, nl = form.elements.phone_local; if (!cc || !nl) return null;
    var n = nl.value.replace(/\D/g, ''); if (!n) return '';
    if (nl.value.trim().charAt(0) === '+') return '+' + n;
    var c = DIALS.filter(function (x) { return x.iso === cc.value; })[0]; if (!c) return n; /* no country code chosen: nothing is guessed, checkReq asks the member to pick one */
    return '+' + c.dial + n.replace(/^0+/, '');
  }
  function cmToFtIn(cm) { var t = Math.round(cm / 2.54), f = Math.floor(t / 12); return { ft: f, inch: t - f * 12 }; }
  function heightField(d) {
    var cm = d.height_cm == null ? '' : d.height_cm;
    return '<div style="display:flex;gap:.5rem"><select name="height_unit" aria-label="Unit" style="flex:0 0 26%;min-width:0"><option value="cm" selected>cm</option><option value="ft">ft</option></select>' +
      '<input name="height_cm" type="number" inputmode="numeric" min="120" max="230" placeholder="175" value="' + esc(cm) + '" style="flex:1;min-width:0">' +
      '<input name="h_ft" type="number" inputmode="numeric" min="3" max="7" placeholder="ft" style="display:none;flex:1;min-width:0">' +
      '<input name="h_in" type="number" inputmode="numeric" min="0" max="11" placeholder="in" style="display:none;flex:1;min-width:0"></div>';
  }
  function heightUnitSwitch(form, unit) {
    var cmI = form.elements.height_cm, ftI = form.elements.h_ft, inI = form.elements.h_in;
    if (unit === 'ft') {
      var cm = +cmI.value; if (cm) { var x = cmToFtIn(cm); ftI.value = x.ft; inI.value = x.inch; }
      cmI.value = ''; cmI.style.display = 'none'; ftI.style.display = ''; inI.style.display = '';
    } else {
      var f = +ftI.value || 0, i = +inI.value || 0; cmI.value = (f || i) ? Math.round((f * 12 + i) * 2.54) : '';
      ftI.value = ''; inI.value = ''; ftI.style.display = 'none'; inI.style.display = 'none'; cmI.style.display = '';
    }
  }
  function joinHeight(form) {
    var u = form.elements.height_unit; if (!u) return null;
    if (u.value !== 'ft') return form.elements.height_cm.value;
    var f = +form.elements.h_ft.value || 0, i = +form.elements.h_in.value || 0;
    return (f || i) ? String(Math.round((f * 12 + i) * 2.54)) : '';
  }
  function blank() { return { looking_for: [], goals: [], languages: [], hobbies: [], prompts: [{ q: L.prompts[0], a: '' }, { q: L.prompts[1], a: '' }], preferences: { age_min: 21, age_max: 45, professions: [], countries: [], religions: [], marital_statuses: [], children_pref: 'any', verified_only: false } }; }
  function prefCountriesHtml(sel) { return '<div class="chips">' + sel.map(function (c) { return '<button type="button" class="chip on" data-act="rmc" data-v="' + esc(c) + '">' + esc(c) + ' <i class="fa-solid fa-xmark"></i></button>'; }).join('') + '</div><select data-addc style="margin-top:.5rem">' + opt(L.countries.filter(function (c) { return sel.indexOf(c) < 0; }), '', sel.length ? 'Add another country...' : 'Anywhere, or choose a country...') + '</select>'; }
  function fromMe(me) { var p = me.profile, d = JSON.parse(JSON.stringify(p)); d.preferences = me.preferences || blank().preferences; if (!d.preferences.countries) d.preferences.countries = []; d.prompts = (p.prompts && p.prompts.length ? p.prompts : blank().prompts); return d; }
  function secCore(d) {
    var maxdob = new Date(Date.now() - 18 * 365.25 * 864e5).toISOString().slice(0, 10), specs = L.specialties[d.profession] || [];
    return '<div class="row">' + fld('Your first name and initial (shown to others)' + REQ, '<input name="display_name" maxlength="60" placeholder="e.g. Sofia M." value="' + esc(d.display_name) + '">', 'Enter the name to show.') + fld('Gender' + REQ, '<select name="gender">' + opt([['woman', 'Female'], ['man', 'Male']], d.gender || '', 'Choose...') + '</select>', 'Choose one.') + '</div>' +
      '<div class="row">' + fld('Date of birth' + REQ + ' <span class="muted">(never shown, only your age)</span>', '<input name="dob" type="date" max="' + maxdob + '" value="' + esc(d.dob || '') + '"' + (d.dob && d.__edit ? ' disabled' : '') + '>', 'You must be 18 or older.') + fld('Phone or WhatsApp' + OPT + ' <span class="muted">(private)</span>', phoneField(d), '') + '</div>' +
      '<div class="row">' + fld('Country you live in' + REQ, '<select name="country">' + opt(L.countries, d.country || '', 'Choose...') + '</select>', 'Choose your country.') + fld('City or town' + REQ, '<input name="city" value="' + esc(d.city || '') + '">', 'Enter your city.') + '</div>' +
      '<div class="row">' + fld('Profession' + REQ, '<select name="profession">' + opt(L.professions, d.profession || '', 'Choose...') + '</select>', 'Choose your profession.') + fld('Specialty' + REQ, '<select name="specialty">' + opt(specs, d.specialty || '', 'Choose...') + '</select>', 'Choose your specialty.') + '</div>';
  }
  function secWork(d) {
    return fld('State, province or region ' + OPT + '', '<input name="state" value="' + esc(d.state || '') + '">', '') +
      '<div class="row">' + fld('Years in practice', '<input name="years_in_practice" type="number" min="0" max="60" value="' + esc(d.years_in_practice == null ? '' : d.years_in_practice) + '">', '') + fld('Where you work ' + OPT + '', '<select name="work_type">' + opt(L.worktypes, d.work_type || '', 'Choose...') + '</select>', '') + '</div>' +
      fld('Workplace name ' + OPT + ' <span class="muted">(private, used only to hide you from colleagues if you choose)</span>', '<input name="workplace_name" value="' + esc(d.workplace_name || '') + '">', '') +
      '<label class="consent"><input type="checkbox" name="hide_from_workplace"' + (d.hide_from_workplace ? ' checked' : '') + '><span>Hide my profile from people who work at the same place as me</span></label>';
  }
  function secAbout(d) { return secCore(d) + secWork(d); }
  function secLife1(d) {
    return '<div class="row">' + fld('Marital status', '<select name="marital_status">' + opt(L.marital, d.marital_status || '', 'Choose...') + '</select>', 'Choose one.') + fld('Children', '<select name="has_children">' + opt([['none', 'No children'], ['one_or_more', 'I have children']], d.has_children || '', 'Choose...') + '</select>', '') + '</div>' +
      '<div class="row">' + fld('Want children?', '<select name="wants_children">' + opt([['yes', 'Yes'], ['no', 'No'], ['open', 'Open to it']], d.wants_children || '', 'Choose...') + '</select>', '') + fld('Religion', '<select name="religion">' + opt(L.religions, d.religion || '', 'Choose...') + '</select>', '') + '</div>' +
      '<div class="row">' + fld('Denomination or sect ' + OPT + '', '<input name="denomination" value="' + esc(d.denomination || '') + '">', '') + fld('Originally from', '<select name="origin_state">' + opt(L.countries, d.origin_state || '', 'Choose...') + '</select>', '') + '</div>' +
      '<div class="row">' + fld('Height ' + OPT + '', heightField(d), '') + fld('Education', '<select name="education">' + opt(L.education, d.education || '', 'Choose...') + '</select>', '') + '</div>' +
      '<div class="row">' + fld('Smoking', '<select name="smoking">' + opt(['Never', 'Sometimes', 'Regularly'], d.smoking || '', 'Choose...') + '</select>', '') + fld('Drinking', '<select name="drinking">' + opt(['Never', 'Socially', 'Regularly'], d.drinking || '', 'Choose...') + '</select>', '') + '</div>' +
      '<div class="row">' + fld('Open to relocating?', '<select name="relocate">' + opt([['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']], d.relocate || '', 'Choose...') + '</select>', '') + fld('Work pattern', '<select name="shifts">' + opt(['Regular hours', 'Shift work', 'On call'], d.shifts || '', 'Choose...') + '</select>', '') + '</div>';
  }
  function secBio(d) {
    return '<label>Languages you speak</label>' + pickHtml('languages', L.languages, d.languages) + '<label style="margin-top:1rem">Hobbies and interests</label>' + pickHtml('hobbies', L.hobbies, d.hobbies) +
      '<div style="margin-top:1rem">' + fld('About me', '<textarea name="bio" maxlength="600" placeholder="A few honest lines about who you are">' + esc(d.bio || '') + '</textarea>', 'Tell us a little about yourself.') + fld('What I am looking for in a partner ' + OPT + '', '<textarea name="partner_wish" maxlength="600">' + esc(d.partner_wish || '') + '</textarea>', '') + '</div>' +
      d.prompts.map(function (p, i) { return '<label><span class="lt">' + esc(p.q) + OPT + '</span><input data-prompt="' + i + '" maxlength="200" value="' + esc(p.a || '') + '"></label>'; }).join('');
  }
  function secLife(d) { return secLife1(d) + secBio(d); }
  function secWantCore(d) {
    var p = d.preferences;
    return '<label class="inl">I would like to meet' + REQ + '</label>' + pickHtml('looking_for', [['man', 'Male'], ['woman', 'Female']], d.looking_for) + '<span class="err" id="e-look">Choose who you would like to meet.</span>' +
      '<label class="inl" style="margin-top:1rem">What I am looking for' + REQ + ' <span class="muted">(pick any)</span></label>' + pickHtml('goals', L.goals, d.goals) + '<span class="err" id="e-goals">Choose at least one.</span>' +
      '<div class="row" style="margin-top:1rem">' + fld('Age from' + OPT, '<input name="age_min" type="number" min="18" max="99" value="' + esc(p.age_min) + '">', '') + fld('Age to' + OPT, '<input name="age_max" type="number" min="18" max="99" value="' + esc(p.age_max) + '">', '') + '</div>';
  }
  function secWantMore(d) {
    var p = d.preferences;
    return '<label>Professions <span class="muted">(leave empty for any)</span></label>' + pickHtml('pref.professions', L.professions, p.professions) +
      '<label style="margin-top:1rem">Living in <span class="muted">(leave empty for anywhere in the world)</span></label><div id="pcwrap">' + prefCountriesHtml(p.countries || []) + '</div>' +
      '<label class="inl" style="margin-top:1rem">Religion' + OPT + '</label>' + pickHtml('pref.religions', L.religions, p.religions) +
      '<label class="inl" style="margin-top:1rem">Marital status' + OPT + '</label>' + pickHtml('pref.marital_statuses', L.marital, p.marital_statuses) +
      '<div class="row" style="margin-top:1rem">' + fld('Children', '<select name="children_pref">' + opt([['any', 'No preference'], ['none', 'Prefer no children'], ['ok', 'Fine with children']], p.children_pref) + '</select>', '') + '<label class="consent" style="align-self:end"><input type="checkbox" name="verified_only"' + (p.verified_only ? ' checked' : '') + '><span>Show licence-verified members only</span></label></div>';
  }
  function secWant(d) { return secWantCore(d) + secWantMore(d); }
  function readForm(form, d) {
    $$('input,select,textarea', form).forEach(function (el) {
      var n = el.name; if (!n || el.disabled || n === 'phone_cc' || n === 'phone_local' || n === 'height_unit' || n === 'h_ft' || n === 'h_in') return; var v = el.type === 'checkbox' ? el.checked : el.value;
      if (['age_min', 'age_max', 'children_pref', 'verified_only'].indexOf(n) > -1) d.preferences[n] = (n === 'age_min' || n === 'age_max') ? +v : v; else if (n.indexOf('consent') !== 0) d[n] = v;
    });
    $$('[data-prompt]', form).forEach(function (el) { d.prompts[+el.dataset.prompt].a = el.value; });
    var ph = joinPhone(form); if (ph !== null) d.phone = ph;
    var hh = joinHeight(form); if (hh !== null) d.height_cm = hh;
  }
  function checkReq(form, names) { var ok = true; names.forEach(function (n) { var e = form.elements[n]; if (!e) return; var good = e.type === 'checkbox' ? e.checked : !!String(e.value).trim(); if (n === 'dob' && good) good = (Date.now() - new Date(e.value)) / (365.25 * 864e5) >= 18; e.closest('label').classList.toggle('bad', !good); if (!good) ok = false; });
    var pcc = form.elements.phone_cc, pnl = form.elements.phone_local;
    if (pcc && pnl) { var needCc = !!pnl.value.replace(/\D/g, '') && !pcc.value && pnl.value.trim().charAt(0) !== '+'; var pl = pcc.closest('label'); if (pl) pl.classList.toggle('bad', needCc); if (needCc) ok = false; }
    return ok; }
  /* whole-number fields: members type "1.68" (metres) or "5.5" and the database column is an integer, so tidy it here and explain problems in plain words */
  function wholeNumber(v, label, lo, hi, metres) {
    if (v == null || String(v).trim() === '') return '';
    var n = parseFloat(String(v).replace(',', '.'));
    if (isNaN(n)) throw new Error(label + ' must be a number.');
    if (metres && n > 0 && n < 3) n = n * 100;
    n = Math.round(n);
    if (n < lo || n > hi) throw new Error(label + ' must be between ' + lo + ' and ' + hi + (metres ? ' cm (for example 168).' : '.'));
    return n;
  }
  /* height: members may type centimetres (168), metres (1.68), inches (66) or feet and inches (5'6, 5ft 6in); the column stores whole centimetres */
  function heightToCm(v) {
    var t = String(v == null ? '' : v).trim().toLowerCase().replace(/,/g, '.');
    if (!t) return '';
    var ft = t.match(/^(\d)\s*(?:'|\u2019|\u2032|ft|feet|foot)\s*(\d{1,2})?(?:\.\d+)?\s*(?:"|\u201d|\u2033|in|inch|inches)?$/);
    var cm;
    if (ft) cm = Math.round((parseInt(ft[1], 10) * 12 + (ft[2] ? parseInt(ft[2], 10) : 0)) * 2.54);
    else {
      var n = parseFloat(t);
      if (isNaN(n)) throw new Error('Height must be a number, for example 168 (cm), 1.68 (m) or 5\'6 (feet and inches).');
      if (n > 0 && n < 3) cm = Math.round(n * 100);          // metres
      else if (n >= 48 && n <= 84) cm = Math.round(n * 2.54); // inches
      else cm = Math.round(n);                                 // centimetres
    }
    if (cm < 120 || cm > 230) throw new Error('Height must be between 120 and 230 cm (about 3\'11 to 7\'7). Example: 168, 1.68 or 5\'6.');
    return cm;
  }
  function payload(d) { var o = JSON.parse(JSON.stringify(d)); o.prompts = (d.prompts || []).filter(function (p) { return p.a && p.a.trim(); }); delete o.__edit;
    if ('height_cm' in o) o.height_cm = heightToCm(o.height_cm);
    if ('years_in_practice' in o) o.years_in_practice = wholeNumber(o.years_in_practice, 'Years in practice', 0, 60, false);
    return o; }

  /* ---------- onboarding ---------- */
  function onboardView() {
    if (!reg.d) reg.d = blank(); var d = reg.d, st = reg.step, titles = ['About you', 'Who you want to meet', 'Consent and payment'], body = '';
    if (st === 1) body = secCore(d); if (st === 2) body = secWantCore(d);
    if (st === 3) body = (reg.price ? '<div class="gcard" style="margin-bottom:1rem"><div class="sectitle" style="margin-top:0">Registration fee</div>' + regChoice(reg.prices, reg.price) + '<p id="regamt" style="font-size:1.7rem;font-weight:800;margin:.2rem 0">' + money(reg.price) + '</p>' + (reg.price.coins ? '<p class="muted">Includes ' + reg.price.coins + ' welcome coins</p>' : '') + '<p class="muted" style="font-size:.85rem;margin-top:.4rem">One-time and not refundable. You will pay securely with Flutterwave, and your account opens as soon as the payment is confirmed.</p></div>' : '') +
      '<div class="sectitle">Consent</div>' + [['c_adult', 'I am 18 years old or older.'], ['c_priv', 'I agree that my relationship goals and preferences are personal information, and I consent to MedicsConnect using them to show me matches.'], ['c_patient', 'I will never share patient information, and I will treat other members with respect.'], ['c_terms', 'I have read and accept the terms and the privacy policy.']].map(function (c) { return '<label class="consent"><input type="checkbox" name="' + c[0] + '"' + (d[c[0]] ? ' checked' : '') + '><span>' + c[1] + REQ + '</span></label>'; }).join('') + '<span class="err" id="e-con">Please tick every box to continue.</span>' +
      '<p class="lockbox" style="margin-top:1rem">Your phone, email, exact birthday and workplace are never shown to other members.</p>';
    return '<div style="max-width:46rem;margin:1.2rem auto"><div class="k">Step ' + st + ' of 3</div><h1>' + titles[st - 1] + '</h1><div class="steps2">' + titles.map(function (t, i) { return '<div class="' + (i < st ? 'on' : '') + '">' + t + '</div>'; }).join('') + '</div><form class="card" id="obform" novalidate><p class="reqnote">' + REQ.replace(' required</span>','</span>') + ' = required &nbsp;&middot;&nbsp;' + OPT + ' = you can skip it</p>' + body +
      '<div style="display:flex;gap:.7rem;margin-top:1.2rem">' + (st > 1 ? '<button type="button" class="btn btn-line" data-act="ob-back">Back</button>' : '<button type="button" class="btn btn-line" data-act="logout">Sign out</button>') + '<button class="btn btn-coral" style="margin-left:auto">' + (st < 3 ? 'Continue' : reg.price ? 'Pay and finish <span id="regbtnamt">' + money(reg.price) + '</span>' : 'Finish and find matches') + '</button></div></form></div>';
  }
  async function onboardSubmit(form) {
    var d = reg.d, st = reg.step; readForm(form, d);
    if (st === 1 && !checkReq(form, ['display_name', 'gender', 'dob', 'country', 'city', 'profession', 'specialty'])) return toast('Please fix the highlighted fields.');
    if (st === 2) { var a = d.looking_for.length > 0, b = d.goals.length > 0; $('#e-look').style.display = a ? 'none' : 'block'; $('#e-goals').style.display = b ? 'none' : 'block'; if (!a || !b) return toast('Please choose who you want to meet and what you are looking for.'); if (d.preferences.age_min < 18 || d.preferences.age_max < d.preferences.age_min) return toast('Please check the age range.'); }
    if (st < 3) {
      reg.step++;
      if (reg.step === 3 && !reg.price) { try { reg.prices = (await rpc('shop_products')).filter(function (p) { return p.kind === 'registration'; }); reg.price = pickReg(reg.prices, reg.d && reg.d.country) || null; } catch (e) { reg.price = null; reg.prices = []; } }
      return render();
    }
    ['c_adult', 'c_priv', 'c_patient', 'c_terms'].forEach(function (k) { d[k] = form.elements[k].checked; });
    if (!(d.c_adult && d.c_priv && d.c_patient && d.c_terms)) { $('#e-con').style.display = 'block'; return toast('Please tick every consent box.'); }
    var btn = $('button.btn-coral', form), label = btn.innerHTML; btn.disabled = true; btn.textContent = 'Creating your profile...';
    try {
      var o = payload(d); o.consent = true; o.preferences = d.preferences; await rpc('save_profile', { p: o });
      var code = reg.price && reg.price.code;
      reg = { step: 1, d: null, files: [], price: null }; S.me = null; S.reg = null;
      if (code) {
        try { var ck = await callFn('flutterwave-checkout', { product_code: code }); location.href = ck.authorization_url; return; } catch (e2) { toast(e2.message); }
      } else toast('Welcome to MedicsConnect!');
      location.hash = '#/discover'; render();
    } catch (e) { btn.disabled = false; btn.innerHTML = label; toast(e.message); }
  }
  function resize(file, max) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onerror = rej; fr.onload = function () { var im = new Image(); im.onerror = rej; im.onload = function () { var s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(function (b) { b ? res(b) : rej(new Error('image')); }, 'image/jpeg', .85); }; im.src = fr.result; }; fr.readAsDataURL(file); }); }
  async function uploadPhoto(file, uid) { var blob = await resize(file, 1200), path = uid + '/' + crypto.randomUUID() + '.jpg'; var r = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' }); if (r.error) throw r.error; await rpc('add_photo', { p_path: path }); }

  /* ---------- complete your profile (after registration) ---------- */
  function todoItems(me) {
    var p = me.profile || {}, vs = p.verified_status;
    return [
      { t: 'Add photos', ic: 'fa-camera', href: '#/me/edit/photos', done: (me.photos || []).length > 0 },
      { t: 'Licence verification', ic: 'fa-id-badge', href: '#/me/edit/licence', done: !!vs && vs !== 'none' && vs !== 'rejected' },
      { t: 'Your life', ic: 'fa-heart', href: '#/me/edit/life', done: !!(p.marital_status || p.religion || p.education || p.has_children) },
      { t: 'About me', ic: 'fa-pen', href: '#/me/edit/bio', done: !!(p.bio && String(p.bio).trim()) || (p.hobbies || []).length > 0 || (p.languages || []).length > 0 },
      { t: 'Where you work', ic: 'fa-briefcase-medical', href: '#/me/edit/work', done: !!(p.work_type || p.years_in_practice != null) }
    ];
  }
  function todoBanner() {
    if (!S.me || !S.me.profile) return '';
    try { if (localStorage.getItem('mc_todo_off') === '1') return ''; } catch (e) { }
    var it = todoItems(S.me), done = it.filter(function (x) { return x.done; }).length; if (done === it.length) return '';
    return '<div class="gcard" style="display:flex;align-items:center;gap:.7rem;flex-wrap:wrap;margin-bottom:1rem"><div style="flex:1;min-width:10rem"><b>Complete your profile</b><br><small class="muted">' + done + ' of ' + it.length + ' done</small></div><a class="btn btn-glass btn-sm" href="#/complete">Continue</a><button type="button" class="btn btn-ghost btn-sm" data-act="todo-off">Not now</button></div>';
  }
  async function completeView() {
    var me = S.me, it = todoItems(me), done = it.filter(function (x) { return x.done; }).length, pct = Math.round(done / it.length * 100);
    return '<div class="apphead"><div><h1>Complete your profile</h1><p>Your account is open. Add more about yourself to get better matches. You can skip anything and come back later.</p></div></div>' +
      '<div class="gcard strength"><div class="strength__top"><div><small>' + done + ' of ' + it.length + ' done</small><b>' + pct + '%</b></div></div><div class="meter"><i style="width:' + pct + '%"></i></div></div>' +
      '<div class="lrows" style="margin-top:1rem">' + it.map(function (x) { return '<a class="lrow" href="' + x.href + '"><i class="fa-solid ' + x.ic + '"></i><span>' + x.t + '</span>' + (x.done ? '<i class="fa-solid fa-circle-check tick"></i>' : '<i class="fa-solid fa-chevron-right go"></i>') + '</a>'; }).join('') + '</div>' +
      '<a class="btn btn-coral btn-block btn-lg" href="#/discover" style="margin-top:1.2rem">Discover</a>';
  }

  /* ---------- sheets ---------- */
  function sheet(inner, cls) { closeSheet(); var el = document.createElement('div'); el.className = 'sheet ' + (cls || ''); el.innerHTML = '<div class="sheet__bg" data-act="closesheet"></div><div class="sheet__p"><i class="grab"></i>' + inner + '</div>'; document.body.appendChild(el); requestAnimationFrame(function () { el.classList.add('open'); }); return el; }
  function closeSheet() { $$('.sheet').forEach(function (x) { x.remove(); }); }
  function firstName(n) { return String(n || '').split(' ')[0]; }

  /* ---------- discover (swipe deck) ---------- */
  var flt = { q: '', country: '', city: '', profession: '', goal: '', age_min: '', age_max: '', verified_only: false };
  var deck = { list: [], busy: false, done: {} };
  function pctRing(p) { return '<span class="pctring" style="--p:' + p + '"><b>' + p + '</b><small>%</small></span>'; }
  function dcard(m, cls) {
    var mt = m.match || {}, why = (mt.reasons || []).slice(0, 2), u = m.photo && S.urls[m.photo], rel = (m.relation || {}).status;
    var chips = (m.goals || []).slice(0, 2).map(function (g) { return '<span class="gchip">' + esc(goalName(g)) + '</span>'; }).concat(why.map(function (w) { return '<span class="gchip soft">' + esc(w) + '</span>'; })).join('');
    return '<article class="dcard ' + (cls || '') + '" data-id="' + m.id + '">' + (u ? '<img alt="" draggable="false" src="' + esc(u) + '">' : '<div class="dcard__ph" style="--g:' + grad(m.name || m.id).split(',')[0] + '"><span>' + esc(String(m.name || '?').trim()[0] || '?') + '</span><i class="fa-solid fa-heart-pulse"></i></div>') +
      '<a class="dcard__link" href="#/member/' + m.id + '" aria-label="View profile"></a><div class="dcard__top">' + (m.verified ? '<span class="gchip"><i class="fa-solid fa-circle-check"></i> Verified</span>' : '<span></span>') + (mt.pct != null ? pctRing(mt.pct) : '') + '</div>' +
      '<div class="dcard__info">' + (rel === 'incoming' ? '<span class="gchip hot"><i class="fa-solid fa-heart"></i> Likes you</span>' : '') + '<h2>' + esc(m.name) + ', ' + esc(m.age) + '</h2><p>' + '<span>' + esc(m.profession) + '</span>' + ' · ' + '<span>' + esc(m.specialty) + '</span>' + '</p><p class="loc"><i class="fa-solid fa-location-dot"></i> ' + esc(m.city) + ', ' + esc(m.country || m.state) + '</p><div class="chips">' + chips + '</div></div></article>';
  }
  function packInfo(kind) { var w = S.wallet || {}, a = kind + '_pack'; return { size: (w.pack_sizes && w.pack_sizes[a]) || 10, price: (w.prices && w.prices[a] != null) ? w.prices[a] : 6 }; }
  function deckBanner() {
    var m = deck.meta || {}; if (m.source === 'skipped') return '<div class="gcard nudge"><i class="fa-solid fa-rotate-left"></i><span><b>Second look</b><small>You have seen everyone new, so here are people you skipped earlier. Looking again is free.</small></span></div>';
    if (m.level > 0 && m.widened && m.widened.length) return '<div class="gcard nudge"><i class="fa-solid fa-expand"></i><span><b>We widened your search</b><small>Nobody new matched your filters, so we are showing ' + esc(m.widened.join(', ')) + '.</small></span><button class="btn btn-glass btn-sm" data-act="filters">Edit</button></div>';
    return '';
  }
  function endScreen() {
    var on = S.newNotify !== false;
    return '<div class="gcard empty2"><i class="fa-solid fa-heart-circle-check"></i><h3>You have seen everyone for now</h3><p>MedicsConnect is growing, and new doctors and health professionals join all the time. The more colleagues you bring, the more matches you get.</p><div class="tools" style="flex-direction:column;gap:.5rem"><button class="btn btn-coral btn-lg btn-block" data-act="invite"><i class="fa-solid fa-user-plus"></i> Invite colleagues</button><button class="btn btn-glass btn-block" data-act="notifytoggle">' + (on ? '<i class="fa-solid fa-bell"></i> We will tell you when new doctors join (on)' : '<i class="fa-regular fa-bell"></i> Tell me when new doctors join') + '</button><button class="btn btn-ghost btn-sm" data-act="filters">Change filters</button></div></div>';
  }
  function creditsNow() { return S.wallet ? S.wallet.discover_credits || 0 : 0; }
  function restCards() { return deck.list.filter(function (m) { return !deck.done[m.id]; }); }
  function deckHtml() {
    var rest = restCards(), cr = creditsNow(), pk = packInfo('discovery');
    if (!rest.length && cr <= 0) return '<div class="gcard empty2"><i class="fa-solid fa-compass"></i><h3>You have used your profile views</h3><p>Unlock more profiles to keep discovering.</p><div class="tools"><button class="btn btn-coral btn-lg" data-act="buy" data-kind="discovery">Unlock ' + pk.size + ' profiles for ' + pk.price + ' coins</button></div></div>';
    if (!rest.length) return endScreen();
    return deckBanner() + '<div class="deckwrap">' + (rest[1] ? dcard(rest[1], 'back') : '') + dcard(rest[0], 'top') + '</div><div class="dactions"><button class="rbtn" data-act="skip" aria-label="Skip"><i class="fa-solid fa-xmark"></i></button><a class="rbtn sm" href="#/member/' + rest[0].id + '" aria-label="View profile"><i class="fa-solid fa-info"></i></a><button class="rbtn hot" data-act="like" aria-label="Connect"><i class="fa-solid fa-heart"></i></button></div><p class="deckcount">' + rest.length + ' more · swipe or tap</p>';
  }
  async function loadDeck() {
    var r; try { r = await rpc('discover_wide', { p_filters: flt, p_limit: 48 }); } catch (e) { if (!/discover_wide|schema cache|Could not find/i.test(e.message || '')) throw e; r = { cards: await rpc('discover', { p_filters: flt, p_limit: 48, p_offset: 0 }), level: 0, source: 'fresh', widened: [] }; }
    var list = r.cards || []; await signed('photos', list.map(function (m) { return m.photo; })); deck.list = list; deck.done = {}; deck.meta = { level: r.level || 0, source: r.source || 'fresh', widened: r.widened || [] };
  }
  async function refreshDeck() { try { await loadDeck(); var d = $('#deck'); if (d) d.innerHTML = deckHtml(); } catch (e) { toast(e.message); } }
  function advance() { setTimeout(async function () { if (!restCards().length && creditsNow() > 0 && !deck.refilled) { deck.refilled = true; try { await loadDeck(); } catch (e) { } } deck.busy = false; var d = $('#deck'); if (d) d.innerHTML = deckHtml(); }, 280); }
  async function consumeCard(m) {
    try { var r = await rpc('consume_discovery', { p_target: m.id }); if (S.wallet) S.wallet.discover_credits = r.credits; deck.done[m.id] = 1; var v = $('.viewsleft'); if (v) v.textContent = r.credits + ' profile views left'; return true; }
    catch (e) { toast(e.message); await refreshMeta(); return false; }
  }
  async function deckAct(kind) {
    var m = restCards()[0]; if (!m || deck.busy) return; deck.busy = true;
    if (!(await consumeCard(m))) { deck.busy = false; var d0 = $('#deck'); if (d0) d0.innerHTML = deckHtml(); return; }
    var el = $('.dcard.top'); if (el) { el.style.transform = ''; el.classList.add(kind === 'like' ? 'out-r' : 'out-l'); }
    if (kind === 'skip') return advance();
    try { var r = await rpc('send_interest', { p_to: m.id }); advance(); if (r && r.mutual) matchOverlay(m); else toast('Request sent to ' + firstName(m.name) + '.'); }
    catch (e) { toast(e.message); advance(); }
  }
  document.addEventListener('click', async function (e) {
    var a = e.target.closest('.dcard.top .dcard__link, .dactions a.rbtn'); if (!a) return; e.preventDefault();
    var m = restCards()[0]; if (!m || deck.busy) return; deck.busy = true; var ok = await consumeCard(m); deck.busy = false;
    if (ok) location.hash = '#/member/' + m.id; else { var d1 = $('#deck'); if (d1) d1.innerHTML = deckHtml(); }
  });
  function matchOverlay(m) {
    var me = S.me && S.me.photos && S.me.photos.filter(function (p) { return p.status === 'approved'; })[0], mu = me && S.urls[me.path], tu = m.photo && S.urls[m.photo];
    var av = function (u, n) { return '<span class="mav">' + (u ? '<img alt="" src="' + esc(u) + '">' : esc(String(n || '?')[0])) + '</span>'; };
    sheet('<div class="matchpop"><div class="mavs">' + av(mu, S.me.profile.display_name) + '<i class="fa-solid fa-heart"></i>' + av(tu, m.name) + '</div><h2>It is <em>mutual</em></h2><p>You and ' + esc(firstName(m.name)) + ' both want to connect. Say hello.</p><button class="btn btn-coral btn-block btn-lg" data-act="chatwith" data-id="' + m.id + '" data-name="' + esc(m.name) + '">Say hello</button><button class="btn btn-glass btn-block" data-act="closesheet" style="margin-top:.6rem">Keep browsing</button></div>', 'center');
  }
  function filterSheet() {
    sheet('<h3 style="margin-bottom:1rem">Filters</h3><div class="filters2"><label>Name<input data-f="q" value="' + esc(flt.q) + '"></label><label>Country<select data-f="country">' + opt(L.countries, flt.country, 'Anywhere') + '</select></label><label>City<input data-f="city" value="' + esc(flt.city) + '" placeholder="Any"></label><label>Profession<select data-f="profession">' + opt(L.professions, flt.profession, 'Any') + '</select></label><label>Looking for<select data-f="goal">' + opt(L.goals, flt.goal, 'Any') + '</select></label><label>Age<span class="two"><input data-f="age_min" type="number" placeholder="From" value="' + esc(flt.age_min) + '"><input data-f="age_max" type="number" placeholder="To" value="' + esc(flt.age_max) + '"></span></label></div><label class="consent"><input type="checkbox" data-f="verified_only"' + (flt.verified_only ? ' checked' : '') + '><span>Verified members only</span></label><div class="tools"><button class="btn btn-coral" data-act="closesheet">Show results</button><button class="btn btn-glass" data-act="clearfilters">Clear</button></div>');
  }
  async function discoverView() {
    var me = S.me, noPhoto = !(me.photos || []).some(function (p) { return p.status === 'approved'; });
    deck.refilled = false; await loadDeck();
    var nb = S.newCount > 0 && S.newNotify !== false ? '<div class="gcard nudge"><i class="fa-solid fa-user-doctor"></i><span><b>' + S.newCount + (S.newCount === 1 ? ' new person joined' : ' new people joined') + '</b><small>since your last visit. They are in your Discover below.</small></span></div>' : '';
    if (S.newCount > 0) { S.newCount = 0; rpc('mark_new_seen').catch(function () { }); }
    return todoBanner() + nb + '<div class="apphead"><div><h1>Discover</h1><p class="viewsleft">' + creditsNow() + ' profile views left</p></div><div class="hbtns"><button class="iconbtn" data-act="buy" data-kind="discovery" aria-label="Unlock profiles"><i class="fa-solid fa-plus"></i></button><button class="iconbtn" data-act="filters" aria-label="Filters"><i class="fa-solid fa-sliders"></i></button></div></div>' +
      (noPhoto ? '<a class="gcard nudge" href="#/me/edit"><i class="fa-solid fa-camera"></i><span><b>Add a photo</b><small>Profiles with photos get far more replies.</small></span><i class="fa-solid fa-chevron-right"></i></a>' : '') + '<div id="deck">' + deckHtml() + '</div>';
  }
  (function () {
    var st = null;
    document.addEventListener('pointerdown', function (e) { var c = e.target.closest('.dcard.top'); if (!c) return; st = { c: c, x: e.clientX, dx: 0, moved: false }; c.style.transition = 'none'; });
    document.addEventListener('pointermove', function (e) { if (!st) return; st.dx = e.clientX - st.x; if (Math.abs(st.dx) > 10) st.moved = true; if (st.moved) st.c.style.transform = 'translateX(' + st.dx + 'px) rotate(' + (st.dx / 24) + 'deg)'; });
    var end = function () { if (!st) return; var c = st.c, dx = st.dx, mv = st.moved; st = null; c.style.transition = ''; if (mv) { c.dataset.nolink = '1'; setTimeout(function () { delete c.dataset.nolink; }, 50); } if (dx > 110) deckAct('like'); else if (dx < -110) deckAct('skip'); else c.style.transform = ''; };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    document.addEventListener('click', function (e) { var c = e.target.closest('.dcard'); if (c && c.dataset.nolink) { e.preventDefault(); e.stopPropagation(); } }, true);
  })();

  /* ---------- member profile ---------- */
  async function memberView(id) {
    var m = await rpc('get_member', { p_id: id });
    if (!m) return '<div class="gcard empty2"><i class="fa-regular fa-eye-slash"></i><h3>This profile is not available</h3><a class="btn btn-glass" href="#/discover">Back to Discover</a></div>';
    await signed('photos', m.photos); var rel = (m.relation || {}).status, mt = m.match || {}, hu = m.photos[0] && S.urls[m.photos[0]];
    var kv = function (k, v) { return v ? '<div><small>' + k + '</small>' + esc(v) + '</div>' : ''; }, cap = function (x) { return x ? String(x).replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }) : ''; };
    var act = rel === 'self' ? '<a class="btn btn-glass btn-lg btn-block" href="#/me/edit">Edit my profile</a>' : rel === 'connected' ? '<button class="btn btn-coral btn-lg btn-block" data-act="chatwith" data-id="' + m.id + '" data-name="' + esc(m.name) + '"><i class="fa-solid fa-comment-dots"></i> Message ' + esc(firstName(m.name)) + '</button>' : rel === 'sent' ? '<button class="btn btn-glass btn-lg btn-block" disabled>Request sent</button>' : rel === 'incoming' ? '<div class="two"><button class="btn btn-coral btn-lg" data-act="accept" data-id="' + m.relation.interest_id + '">Accept</button><button class="btn btn-glass btn-lg" data-act="decline" data-id="' + m.relation.interest_id + '">Decline</button></div>' : '<button class="btn btn-coral btn-lg btn-block" data-act="interest" data-id="' + m.id + '"><i class="fa-regular fa-heart"></i> Connect with ' + esc(firstName(m.name)) + '</button>';
    var safety = rel === 'self' ? '' : '<div class="menu" id="menu"><button class="iconbtn" data-act="menu" aria-label="More"><i class="fa-solid fa-ellipsis"></i></button><div class="pop"><button data-act="report" data-id="' + m.id + '"><i class="fa-regular fa-flag"></i> Report this profile</button><button data-act="block" data-id="' + m.id + '"><i class="fa-solid fa-ban"></i> Block</button></div></div>';
    var strip = m.photos.length > 1 ? '<div class="strip">' + m.photos.slice(1).map(function (p) { return '<img alt="" src="' + esc(S.urls[p]) + '">'; }).join('') + '</div>' : '';
    return '<div class="prof"><div class="prof__hero" style="' + (hu ? '--img:url(' + esc(hu) + ')' : '--img:linear-gradient(150deg,' + grad(m.name).split(',')[0] + ',#141a2a)') + '"><a class="iconbtn" href="javascript:history.back()" aria-label="Back"><i class="fa-solid fa-chevron-left"></i></a>' + safety + '<div class="prof__id"><h1>' + esc(m.name) + ', ' + esc(m.age) + tick(m) + '</h1><p>' + '<span>' + esc(m.profession) + '</span>' + ' · ' + '<span>' + esc(m.specialty) + '</span>' + '</p><p class="loc"><i class="fa-solid fa-location-dot"></i> ' + esc(m.city) + ', ' + esc(m.country || m.state) + '</p></div></div>' +
      '<div class="stats"><div><b>' + (mt.pct != null ? mt.pct + '%' : '–') + '</b><small>Match</small></div><div><b>' + (m.years_in_practice != null ? m.years_in_practice : '–') + '</b><small>Years in practice</small></div><div><b>' + (m.verified ? 'Yes' : 'Not yet') + '</b><small>Licence verified</small></div></div>' +
      '<div class="actionrow">' + act + '</div>' + strip + '<div class="chips" style="margin:.2rem 0 1rem">' + (m.goals || []).map(function (g) { return '<span class="gchip">' + esc(goalName(g)) + '</span>'; }).join('') + '</div>' +
      (m.bio ? '<div class="gcard"><h3>About</h3><p>' + esc(m.bio) + '</p></div>' : '') + (m.partner_wish ? '<div class="gcard"><h3>Looking for</h3><p>' + esc(m.partner_wish) + '</p></div>' : '') + ((m.prompts || []).length ? m.prompts.map(function (p) { return '<div class="prompt"><b>' + esc(p.q) + '</b>' + esc(p.a) + '</div>'; }).join('') : '') +
      '<div class="gcard"><h3>The details</h3><div class="kv">' + kv('Works at', m.work_type) + kv('Marital status', cap(m.marital_status)) + kv('Children', m.has_children === 'one_or_more' ? 'Has children' : m.has_children === 'none' ? 'No children' : '') + kv('Wants children', cap(m.wants_children)) + kv('Religion', m.religion) + kv('Denomination', m.denomination) + kv('Originally from', m.origin_state) + kv('Languages', (m.languages || []).join(', ')) + kv('Height', m.height_cm ? m.height_cm + ' cm (' + cmToFtIn(m.height_cm).ft + '′' + cmToFtIn(m.height_cm).inch + '″)' : '') + kv('Education', m.education) + kv('Smoking', m.smoking) + kv('Drinking', m.drinking) + kv('Relocate', cap(m.relocate)) + kv('Work pattern', m.shifts) + '</div>' + ((m.hobbies || []).length ? '<div class="hr"></div><div class="chips">' + m.hobbies.map(function (h) { return '<span class="chip">' + esc(h) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
      (mt.reasons && mt.reasons.length ? '<div class="gcard"><h3>Why you match</h3><div class="chips">' + mt.reasons.map(function (r) { return '<span class="chip">' + esc(r) + '</span>'; }).join('') + '</div></div>' : '') + '</div>';
  }

  /* ---------- connections ---------- */
  var tab = 'conn';
  async function connectionsView() {
    var c = await rpc('my_connections'), all = c.connected.concat(c.incoming, c.sent); await signed('photos', all.map(function (x) { return x.member && x.member.photo; }));
    var row = function (x, btns) { var m = x.member; return '<div class="gcard li"><a href="#/member/' + m.id + '" class="av">' + ph(m) + '</a><div class="grow"><b><a href="#/member/' + m.id + '">' + esc(m.name) + ', ' + esc(m.age) + '</a>' + tick(m) + '</b><div class="muted">' + '<span>' + esc(m.profession) + '</span>' + ' · ' + esc(m.city) + ' · ' + '<span>' + ago(x.ts) + '</span>' + '</div></div><div class="btns">' + btns + '</div></div>'; };
    var rows = { conn: c.connected.map(function (x) { return row(x, '<button class="btn btn-coral btn-sm" data-act="chatwith" data-id="' + x.member.id + '" data-name="' + esc(x.member.name) + '"><i class="fa-solid fa-comment-dots"></i> Chat</button>'); }), inc: c.incoming.map(function (x) { return row(x, '<button class="btn btn-coral btn-sm" data-act="accept" data-id="' + x.interest_id + '">Accept</button><button class="btn btn-glass btn-sm" data-act="decline" data-id="' + x.interest_id + '">Decline</button>'); }), sent: c.sent.map(function (x) { return row(x, '<button class="btn btn-glass btn-sm" data-act="cancel" data-id="' + x.interest_id + '">Cancel</button>'); }) };
    var empty = { conn: ['fa-heart', 'No connections yet', 'Find someone in Discover and send a request.'], inc: ['fa-inbox', 'No requests waiting', 'When someone wants to connect, you will see them here.'], sent: ['fa-paper-plane', 'Nothing pending', 'Requests you send will wait here until they reply.'] }[tab];
    return '<div class="apphead"><div><h1>Connections</h1><p>People you are building something with</p></div></div><div class="seg3">' + [['conn', 'Connected', c.connected.length], ['inc', 'Requests', c.incoming.length], ['sent', 'Sent', c.sent.length]].map(function (t) { return '<button data-act="tab" data-t="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + (t[2] ? ' <i>' + t[2] + '</i>' : '') + '</button>'; }).join('') + '</div><div class="list">' + (rows[tab].length ? rows[tab].join('') : '<div class="gcard empty2"><i class="fa-regular ' + empty[0] + '"></i><h3>' + empty[1] + '</h3><p>' + empty[2] + '</p></div>') + '</div>';
  }

  /* ---------- my profile ---------- */
  var meDraft = null;
  async function meEditView(sec) {
    sec = ['photos', 'licence', 'life', 'bio', 'work', 'want'].indexOf(sec) > -1 ? sec : '';
    var me = S.me; if (!meDraft) { meDraft = fromMe(me); meDraft.__edit = true; }
    var d = meDraft, photos = me.photos || []; await signed('photos', photos.map(function (p) { return p.path; }));
    var v = me.verification, vs = me.profile.verified_status;
    var vcard = vs === 'verified' ? '<span class="pill ok">Verified</span><p class="muted" style="margin-top:.6rem">Your licence has been checked. Other members see the blue tick.</p>' : vs === 'pending' ? '<span class="pill wait">Under review</span><p class="muted" style="margin-top:.6rem">Our team is checking your licence. This can take a little while.</p>' :
      (vs === 'rejected' ? '<span class="pill bad">Not approved</span><p class="muted" style="margin:.6rem 0">' + esc((v && v.admin_note) || 'We could not verify this licence.') + ' You can submit again.</p>' : '<p class="muted" style="margin-bottom:.8rem">Verification is required before you can chat (coming in a later step). Submit your practising licence number and a photo of it.</p>') +
      '<form id="verform" novalidate>' + '<div class="row">' + fld('Country that issued it', '<select name="lcountry">' + opt(L.countries, (S.me.profile && S.me.profile.country) || '', 'Choose...') + '</select>', 'Choose the country.') + fld('Licence or registration number', '<input name="licence" placeholder="As printed on your licence">', 'Enter your licence number.') + '</div>' + fld('Licensing or registration body', '<input name="council" placeholder="e.g. General Medical Council, Nursing and Midwifery Council">', 'Enter the body that issued it.') + fld('Photo of the licence or practising certificate', '<input name="doc" type="file" accept="image/*,application/pdf">', 'Please attach the document.') + '<button class="btn btn-navy">Submit for review</button></form>';
    return (sec ? backlink('#/complete', 'Complete your profile') : backlink('#/me', 'Me')) + '<div class="apphead"><div><h1>Edit <em>profile</em></h1><p>Others see your first name and initial, age, and the details below. Phone, email, birthday and workplace stay private.</p></div></div>' +
      (sec && sec !== 'photos' ? '' : '<div class="card"><div class="sectitle" style="margin-top:0">Photos</div><div class="gal">' + photos.map(function (p) { return '<div style="position:relative">' + ph({ name: me.profile.display_name, photo: p.path }) + '<span class="pill ' + (p.status === 'approved' ? 'ok' : 'wait') + ' st">' + (p.status === 'approved' ? 'Live' : 'In review') + '</span><button class="x" data-act="rmphoto" data-id="' + p.id + '" aria-label="Remove">✕</button></div>'; }).join('') + '</div>' + (photos.length < 6 ? '<label class="upload"><i class="fa-solid fa-camera"></i><span><b>Add photos</b><small>Up to 6. They go live after a quick review.</small></span><input type="file" id="addphoto" accept="image/*" multiple></label>' : '') + '</div>') +
      (sec && sec !== 'licence' ? '' : '<div class="card" style="margin-top:1rem"><div class="sectitle" style="margin-top:0">Licence verification</div>' + vcard + '</div>') +
      (sec === 'photos' || sec === 'licence' ? '' : '<form id="meform" data-sec="' + sec + '" novalidate>' + (sec ? '<div class="card" style="margin-top:1rem"><div class="sectitle" style="margin-top:0">' + ({ life: 'Your life', bio: 'About me', work: 'Where you work', want: 'Who you want to meet' })[sec] + '</div>' + ({ life: secLife1, bio: secBio, work: secWork, want: secWantMore })[sec](d) + '</div>' : '<div class="card" style="margin-top:1rem"><div class="sectitle" style="margin-top:0">About you</div>' + secAbout(d) + '</div><div class="card" style="margin-top:1rem"><div class="sectitle" style="margin-top:0">Your life</div>' + secLife(d) + '</div><div class="card" style="margin-top:1rem"><div class="sectitle" style="margin-top:0">Who you want to meet</div>' + secWant(d) + '</div>') + '<div class="savebar"><button class="btn btn-coral btn-lg btn-block"><i class="fa-solid fa-check"></i> Save changes</button></div></form>');
  }

  /* ---------- help and support (member <-> admin messages) ---------- */
  var SUP_CATS = [['account', 'My account'], ['payment', 'Payments and coins'], ['verification', 'Licence verification'], ['safety', 'Safety or another member'], ['privacy', 'Privacy and my data'], ['other', 'Something else']];
  function supStatus(st) { return st === 'answered' ? '<span class="pill ok">Answered</span>' : st === 'closed' ? '<span class="pill">Closed</span>' : '<span class="pill wait">Waiting for a reply</span>'; }
  function supportThreadHtml(td, admin) {
    var t = td.thread, cat = Object.fromEntries(SUP_CATS), back = admin ? '#/admin/support' : '#/support';
    var msgs = td.messages.map(function (m) { var mine = admin ? m.role === 'admin' : m.role === 'member'; return '<div class="sbub ' + (mine ? 'mine' : 'other') + '"><div>' + esc(m.body).replace(/\n/g, '<br>') + '</div><small>' + (m.role === 'admin' ? 'MedicsConnect team' : (admin ? esc(t.member || 'Member') : 'You')) + ' · ' + dshort(m.created_at) + '</small></div>'; }).join('');
    var tools = admin ? '<div class="tools" style="margin-top:.6rem">' + (t.status === 'closed' ? '<button class="btn btn-line btn-sm" data-act="sstatus" data-id="' + t.id + '" data-st="open">Reopen</button>' : '<button class="btn btn-line btn-sm" data-act="sstatus" data-id="' + t.id + '" data-st="closed">Mark closed</button>') + (t.member_id ? '<a class="btn btn-line btn-sm" href="#/admin/members">Members</a>' : '') + '</div>' : '';
    return (admin ? '<a class="backlink" href="' + back + '"><i class="fa-solid fa-chevron-left"></i> Support</a>' : backlink(back, 'Help and support')) +
      '<div class="apphead"><div><h1>' + esc(t.subject) + '</h1><p>' + (admin ? esc(t.member || 'Member') + ' · ' : '') + esc(cat[t.category] || t.category) + ' · ' + supStatus(t.status) + '</p></div></div>' + tools +
      '<div class="card sup-thread" style="margin-top:1rem">' + msgs + '</div>' +
      '<form class="card" id="supportreply" data-thread="' + t.id + '"' + (admin ? ' data-admin="1"' : '') + ' style="margin-top:1rem" novalidate><label>' + (admin ? 'Your reply' : 'Reply') + '<textarea name="b" rows="4" maxlength="2000" placeholder="' + (admin ? 'Write your reply to the member' : 'Write your message') + '"></textarea></label><button class="btn btn-coral btn-block" style="margin-top:.8rem">' + (admin ? 'Send reply' : 'Send') + '</button></form>';
  }
  async function supportView(id) {
    if (id) return supportThreadHtml(await rpc('support_get_thread', { p_thread: id }), false);
    var th = await rpc('support_my_threads');
    return backlink('#/me', 'Me') + '<div class="apphead"><div><h1>Help and <em>support</em></h1><p>Message the MedicsConnect team. We reply here, in the app.</p></div></div>' +
      '<form class="card" id="supportform" novalidate style="margin-top:1rem"><h3 style="margin-bottom:.6rem">New message</h3>' + fld('Topic', '<select name="category">' + opt(SUP_CATS, 'other') + '</select>', '') + fld('Subject', '<input name="subject" maxlength="120" placeholder="What is this about?">', 'Add a short subject.') + fld('Message', '<textarea name="body" rows="5" maxlength="2000" placeholder="Tell us what happened or what you need"></textarea>', 'Write your message.') + '<button class="btn btn-coral btn-block" style="margin-top:.8rem">Send message</button></form>' +
      '<h3 style="margin:1.4rem 0 .6rem">Your conversations</h3><div class="list">' + (th.length ? th.map(function (x) { return '<a class="gcard li sup-li" href="#/support/' + x.id + '"><div class="grow"><b>' + (x.unread ? '<span class="sup-dot"></span>' : '') + esc(x.subject) + '</b><div class="muted">' + ago(x.updated_at) + '</div><p class="sup-snip">' + (x.last_role === 'admin' ? 'Team: ' : 'You: ') + esc(x.last_body || '') + '</p></div>' + supStatus(x.status) + '</a>'; }).join('') : '<p class="muted">No messages yet.</p>') + '</div>';
  }

  async function settingsView() {
    var b = await rpc('my_blocks');
    return backlink('#/me', 'Me') + '<div class="apphead"><div><h1>Privacy and <em>safety</em></h1><p>Blocked members and your account</p></div></div><div class="card" style="margin-top:1rem"><h3 style="margin-bottom:.4rem">New doctors</h3><p class="muted" style="margin-bottom:.6rem">Show a notice when new people who fit your search join.</p><button class="btn btn-glass btn-sm" data-act="notifytoggle2">' + (S.newNotify === false ? 'Turn on' : 'Turn off') + '</button></div><div class="card" style="margin-top:1rem"><h3 style="margin-bottom:.6rem">Blocked members</h3>' + (b.length ? b.map(function (x) { return '<div class="li" style="margin:.5rem 0"><div class="grow"><b>' + esc(x.name) + '</b><div class="muted">Blocked ' + ago(x.since) + '</div></div><button class="btn btn-line btn-sm" data-act="unblock" data-id="' + x.id + '">Unblock</button></div>'; }).join('') : '<p class="muted">You have not blocked anyone.</p>') + '</div>' +
      '<div class="card" style="margin-top:1rem"><h3 style="margin-bottom:.6rem">Delete my account</h3><p class="muted" style="margin-bottom:.8rem">This permanently deletes your profile, photos, chats and licence details, and it cannot be undone. Your coins and Premium are lost: registration and coin purchases are not refundable. Payment records are kept without your name, as accounting rules require. Need help first? <a href="#/support" style="text-decoration:underline">Message the team</a>.</p><button class="btn btn-bad" data-act="delete">Delete my account</button></div><p class="muted" style="margin:1rem 0 0;text-align:center"><a href="terms.html" target="_blank" rel="noopener" style="text-decoration:underline">Terms</a> &middot; <a href="privacy.html" target="_blank" rel="noopener" style="text-decoration:underline">Privacy Policy</a></p>';
  }

  /* ---------- me hub + wallet ---------- */
  var WHY = { purchase: 'Bought coins', discovery_pack: 'Unlocked profile views', message_pack: 'Bought messages', start_chat: 'Opened a chat', daily_bonus: 'Daily bonus', admin_grant: 'Added by our team', admin_adjust: 'Adjusted by our team' };
  async function meHub() {
    var me = S.me, p = me.profile, res = await Promise.all([rpc('my_wallet'), rpc('my_connections'), rpc('support_unread')]), w = res[0], con = res[1], supn = res[2] || 0; S.wallet = w;
    var photos = me.photos || [], ap = photos.filter(function (x) { return x.status === 'approved'; })[0] || photos[0]; await signed('photos', photos.map(function (x) { return x.path; }));
    var u = ap && S.urls[ap.path], vs = p.verified_status, unread = S.unread || 0, inc = con.incoming.length, sent = con.sent.length, conn = con.connected.length;
    var chk = [['A photo', photos.length > 0], ['A bio of a few lines', (p.bio || '').trim().length >= 40], ['What you want in a partner', (p.partner_wish || '').trim().length >= 10], ['A prompt answered', (p.prompts || []).some(function (x) { return x.a && x.a.trim(); })], ['3 or more hobbies', (p.hobbies || []).length >= 3], ['Languages you speak', (p.languages || []).length >= 1], ['Verified licence', vs === 'verified']], done = chk.filter(function (x) { return x[1]; }).length, pct = Math.round(done / chk.length * 100);
    var tile = function (href, icon, n, label, hot, act, t) { return '<a class="mestat' + (hot ? ' hot' : '') + '" href="' + href + '"' + (act ? ' data-act="' + act + '" data-t="' + t + '"' : '') + '><i class="' + icon + '"></i><b>' + n + '</b><small>' + label + '</small></a>'; };
    var todo = [];
    if (inc) todo.push(['fa-solid fa-user-plus', inc + (inc === 1 ? ' person wants' : ' people want') + ' to connect with you', '#/connections', 'gotab', 'inc']);
    if (unread) todo.push(['fa-solid fa-comment-dots', unread + ' unread ' + (unread === 1 ? 'message' : 'messages'), '#/chats']);
    if (photos.some(function (x) { return x.status === 'pending'; })) todo.push(['fa-regular fa-image', 'A photo is waiting for review. It shows once approved.', '#/me/edit']);
    if (!photos.length) todo.push(['fa-regular fa-image', 'Add a photo. Profiles with photos get noticed far more.', '#/me/edit']);
    if (vs === 'none' || !vs) todo.push(['fa-solid fa-shield-heart', 'Get verified: send your licence for the blue tick.', '#/me/edit']);
    if (vs === 'rejected') todo.push(['fa-solid fa-triangle-exclamation', 'Your licence check was declined. You can send it again.', '#/me/edit']);
    if (pct < 100 && !(vs === 'none' && pct >= 86)) todo.push(['fa-solid fa-pen', 'Finish your profile (' + pct + '% done).', '#/me/edit']);
    var attention = todo.length ? '<div class="gcard attn"><h3>Needs your attention</h3>' + todo.slice(0, 4).map(function (x) { return '<a class="attn__row" href="' + x[2] + '"' + (x[3] ? ' data-act="' + x[3] + '" data-t="' + x[4] + '"' : '') + '><i class="' + x[0] + '"></i><span>' + x[1] + '</span><i class="fa-solid fa-chevron-right go"></i></a>'; }).join('') + '</div>' : '<div class="gcard attn ok"><i class="fa-solid fa-circle-check"></i><div><b>You are all set</b><small>Nothing needs your attention right now.</small></div></div>';
    var daysLeft = w.premium && w.premium_until ? Math.max(0, Math.ceil((new Date(w.premium_until) - Date.now()) / 86400000)) : 0;
    var plan = w.premium ? '<div class="gcard plan prem"><div class="plan__top"><span class="plan__badge"><i class="fa-solid fa-crown"></i> Premium</span><b>' + daysLeft + ' days left</b></div><p>Active until ' + new Date(w.premium_until).toLocaleDateString() + '. Profile views and messages cost less, and you can collect bonus coins every day.</p>' + (w.bonus_available ? '<button class="btn btn-coral btn-block" data-act="bonus"><i class="fa-solid fa-gift"></i> Collect today\'s bonus coins</button>' : '<p class="muted">Today\'s bonus is collected. ' + w.bonus_month_left + ' bonus coins still available this month.</p>') + '<button class="btn btn-glass btn-block" data-act="premiumplans" style="margin-top:.5rem">Extend Premium</button></div>' : '<div class="gcard plan"><div class="plan__top"><span class="plan__badge free">Free plan</span></div><p>Go Premium for cheaper profile views and messages, plus 5 bonus coins every day.</p><button class="btn btn-coral btn-block" data-act="premiumplans"><i class="fa-solid fa-crown"></i> See Premium plans</button></div>';
    var vcard = vs === 'verified' ? '<div class="gcard vcard ok"><span class="vic"><i class="fa-solid fa-circle-check"></i></span><div><b>Licence verified</b><small>Your blue tick shows on your profile.</small></div></div>' : vs === 'pending' ? '<div class="gcard vcard wait"><span class="vic"><i class="fa-solid fa-hourglass-half"></i></span><div><b>Licence in review</b><small>A person on our team is checking it. You will get your blue tick once approved.</small></div></div>' : '<div class="gcard vcard"><span class="vic"><i class="fa-solid fa-shield-heart"></i></span><div><b>' + (vs === 'rejected' ? 'Licence declined' : 'Not verified yet') + '</b><small>Send your practising licence to get the blue tick and more trust.</small></div><a class="btn btn-glass btn-sm" href="#/me/edit">' + (vs === 'rejected' ? 'Send again' : 'Verify') + '</a></div>';
    var strength = '<div class="gcard strength"><div class="strength__top"><div><small>Profile strength</small><b>' + pct + '%</b></div><a class="btn btn-glass btn-sm" href="#/me/edit">Improve</a></div><div class="meter"><i style="width:' + pct + '%"></i></div>' + (done < chk.length ? '<div class="todo">' + chk.filter(function (x) { return !x[1]; }).map(function (x) { return '<a href="#/me/edit" class="gchip soft"><i class="fa-solid fa-plus"></i> ' + x[0] + '</a>'; }).join('') + '</div>' : '<p class="muted">Great profile. You are ready to be noticed.</p>') + '</div>';
    var chips = function (arr, cls) { return (arr || []).slice(0, 8).map(function (x) { return '<span class="gchip ' + (cls || '') + '">' + esc(x) + '</span>'; }).join(''); };
    var goals = (p.goals || []).map(goalName);
    var thumbs = photos.length ? '<div class="mythumbs">' + photos.slice(0, 6).map(function (x) { var su = S.urls[x.path]; return '<div class="mythumb">' + (su ? '<img alt="" src="' + esc(su) + '">' : '') + (x.status !== 'approved' ? '<span class="pill wait">In review</span>' : '') + '</div>'; }).join('') + '</div>' : '';
    var prompt = (p.prompts || []).filter(function (x) { return x.a && x.a.trim(); })[0];
    var preview = '<div class="gcard preview"><div class="preview__top"><h3>How others see you</h3><a class="btn btn-glass btn-sm" href="#/me/edit">Edit</a></div>' + thumbs +
      '<p class="preview__line"><b>' + esc(p.display_name) + ', ' + esc(p.age) + '</b>' + (vs === 'verified' ? ' <i class="fa-solid fa-circle-check tick"></i>' : '') + '</p><p class="muted">' + esc(p.profession) + (p.specialty ? ' &middot; ' + esc(p.specialty) : '') + '</p>' +
      (p.bio ? '<p class="preview__bio">' + esc(p.bio) + '</p>' : '<p class="muted">Add a short bio so people get to know you.</p>') +
      (prompt ? '<div class="prompt"><b>' + esc(prompt.q) + '</b><br>' + esc(prompt.a) + '</div>' : '') +
      (goals.length ? '<div class="preview__row"><small>Looking for</small><div>' + chips(goals, 'soft') + '</div></div>' : '') +
      ((p.hobbies || []).length ? '<div class="preview__row"><small>Interests</small><div>' + chips(p.hobbies) + '</div></div>' : '') +
      ((p.languages || []).length ? '<div class="preview__row"><small>Languages</small><div>' + chips(p.languages) + '</div></div>' : '') + '</div>';
    var since = p.created_at ? new Date(p.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
    var row = function (href, icon, t, act) { return (act ? '<button class="lrow" data-act="' + act + '">' : '<a class="lrow" href="' + href + '">') + '<i class="' + icon + '"></i><span>' + t + '</span><i class="fa-solid fa-chevron-right go"></i>' + (act ? '</button>' : '</a>'); };
    return '<div class="mehero" style="' + (u ? '--img:url(' + esc(u) + ')' : '--img:linear-gradient(150deg,' + grad(p.display_name).split(',')[0] + ',#141a2a)') + '"><div class="mehero__in"><span class="bigav">' + (u ? '<img alt="" src="' + esc(u) + '">' : esc(String(p.display_name || '?')[0])) + '</span><div><h1>' + esc(p.display_name) + ', ' + esc(p.age) + (vs === 'verified' ? ' <i class="fa-solid fa-circle-check tick"></i>' : '') + '</h1><p><span>' + esc(p.profession) + '</span> · ' + esc(p.city) + ', ' + esc(p.country) + '</p></div></div></div>' +
      '<div class="mestats">' + tile('#/connections', 'fa-solid fa-heart', conn, 'Connected', false) + tile('#/connections', 'fa-solid fa-user-plus', inc, 'Requests', inc > 0, 'gotab', 'inc') + tile('#/chats', 'fa-solid fa-comment-dots', unread, 'Unread', unread > 0) + tile('#/connections', 'fa-solid fa-paper-plane', sent, 'Sent', false, 'gotab', 'sent') + '</div>' +
      attention + plan + vcard + strength + preview +
      '<div class="lrows">' + row('#/complete', 'fa-solid fa-list-check', 'Complete your profile') + row('#/me/edit', 'fa-regular fa-pen-to-square', 'Edit profile, photos and verification') + row('#/support', 'fa-regular fa-life-ring', 'Help and support' + (supn ? ' <b class="dot">' + supn + '</b>' : '')) + row('#/settings', 'fa-solid fa-shield-halved', 'Privacy, blocked members and account') + row('', 'fa-solid fa-right-from-bracket', 'Sign out', 'logout') + '</div>' +
      (since ? '<p class="muted mesince">Member since ' + since + (S.session && S.session.user ? ' &middot; ' + esc(S.session.user.email) : '') + '</p>' : '');
  }

  /* ---------- chats ---------- */
  var chatQ = '', chatTab = 'all', chatData = { chats: [] };
  function chatListHtml() {
    var q = chatQ.trim().toLowerCase(), list = chatData.chats.filter(function (c) { return (chatTab === 'all' || c.unread > 0) && (!q || c.member.name.toLowerCase().indexOf(q) > -1); });
    if (!list.length) return '<div class="gcard empty2"><i class="fa-regular fa-comments"></i><h3>' + (chatData.chats.length ? 'No chats match' : 'No chats yet') + '</h3><p>' + (chatData.chats.length ? 'Try a different search.' : 'Once you are connected with someone, start a chat from here or from their profile.') + '</p></div>';
    return list.map(function (c) { var m = c.member, l = c.last; return '<a class="crow" href="#/chat/' + c.id + '"><span class="av">' + ph(m) + '</span><div class="grow"><div class="crow__t"><b>' + esc(m.name) + tick(m) + '</b><time>' + (l ? dshort(l.at) : '') + '</time></div><div class="crow__b"><span class="' + (c.unread ? 'strong' : '') + '">' + (l ? (l.mine ? 'You: ' : '') + esc(l.body) : 'Say hello') + '</span>' + (c.unread ? '<i class="ub">' + c.unread + '</i>' : '') + '</div></div></a>'; }).join('');
  }
  async function chatsView() {
    var res = await Promise.all([rpc('my_chats'), rpc('my_connections')]), chats = res[0], con = res[1]; chatData.chats = chats;
    var has = {}; chats.forEach(function (c) { has[c.member.id] = 1; });
    var fresh = con.connected.filter(function (x) { return !has[x.member.id]; });
    await signed('photos', chats.map(function (c) { return c.member.photo; }).concat(fresh.map(function (x) { return x.member.photo; })));
    return '<div class="apphead"><div><h1>Chats</h1><p>Your conversations</p></div></div><label class="searchpill"><i class="fa-solid fa-magnifying-glass"></i><input data-cq placeholder="Search chats" value="' + esc(chatQ) + '"></label>' +
      (fresh.length ? '<h4 class="sech">New connections</h4><div class="stories">' + fresh.map(function (x) { return '<button class="story" data-act="chatwith" data-id="' + x.member.id + '" data-name="' + esc(x.member.name) + '"><span class="ring">' + ph(x.member) + '</span><small>' + esc(firstName(x.member.name)) + '</small></button>'; }).join('') + '</div>' : '') +
      '<div class="seg3 sm"><button data-act="ctab" data-t="all" class="' + (chatTab === 'all' ? 'on' : '') + '">All</button><button data-act="ctab" data-t="unread" class="' + (chatTab === 'unread' ? 'on' : '') + '">Unread</button></div><div id="chatlist">' + chatListHtml() + '</div>';
  }
  /* ---------- coin panel (opened from the coin chip, top right) ---------- */
  async function coinInfo() {
    var w = await rpc('my_wallet'); S.wallet = w;
    var dp = packInfo('discovery'), mp = packInfo('message');
    var bonus = w.premium ? (w.bonus_available ? '<button class="btn btn-coral btn-block" data-act="bonus"><i class="fa-solid fa-gift"></i> Collect today\'s bonus coins</button>' : '<p class="muted">Today\'s bonus is collected. You can still earn ' + w.bonus_month_left + ' bonus coins this month.</p>') : '<div class="upsell"><i class="fa-solid fa-crown"></i><div><b>Premium</b><small>Cheaper profile views and messages, plus 5 bonus coins every day.</small><button class="btn btn-coral btn-sm" data-act="premiumplans" style="margin-top:.6rem">See Premium plans</button></div></div>';
    var hist = (w.history || []).slice(0, 15).map(function (h) { return '<li><span>' + esc(WHY[h.reason] || String(h.reason).replace(/_/g, ' ')) + '<small>' + dshort(h.at) + '</small></span><b class="' + (h.delta > 0 ? 'plus' : 'minus') + '">' + (h.delta > 0 ? '+' : '') + h.delta + '</b></li>'; }).join('');
    sheet('<div class="coinpanel"><div class="wallet__top"><div><small>Coin balance</small><b class="bal"><i class="fa-solid fa-coins"></i> ' + w.balance + '</b></div><button class="btn btn-coral btn-sm" data-act="coins"><i class="fa-solid fa-plus"></i> Buy coins</button></div>' +
      '<div class="prices"><div><small>Profile views</small><b>' + (w.discover_credits || 0) + ' left</b><span class="muted">' + dp.size + ' for ' + dp.price + ' coins</span></div><div><small>Messages</small><b>' + (w.msg_credits || 0) + ' left</b><span class="muted">' + mp.size + ' for ' + mp.price + ' coins</span></div></div>' +
      '<div class="two" style="margin:.6rem 0 1rem"><button class="btn btn-glass btn-sm" data-act="buy" data-kind="discovery">Unlock profiles</button><button class="btn btn-glass btn-sm" data-act="buy" data-kind="message">Get messages</button></div>' + bonus +
      '<h4 style="margin:1.1rem 0 .4rem">How coins work</h4><ul class="coinhow"><li>' + dp.size + ' profile views cost ' + dp.price + ' coins. Each person you see, skip or open uses one view.</li><li>' + mp.size + ' messages cost ' + mp.price + ' coins. Reading messages is always free.</li><li>Coins and credits never expire.</li>' + (w.premium ? '<li>Premium: ' + (w.premium_until ? 'active until ' + new Date(w.premium_until).toLocaleDateString() + '. ' : '') + 'packs cost less, plus bonus coins each day. <button type="button" class="btn btn-glass btn-sm" data-act="premiumplans" style="margin-top:.4rem">Extend Premium</button></li>' : '') + '</ul>' +
      (hist ? '<h4 style="margin:1.1rem 0 .2rem">Recent activity</h4><ul class="hist">' + hist + '</ul>' : '<p class="muted" style="margin-top:1rem">No coin activity yet.</p>') +
      '<button class="btn btn-ghost btn-block" data-act="closesheet" style="margin-top:.8rem">Close</button></div>');
  }

  /* ---------- online payments (Flutterwave, via Edge Functions; Paystack only finishes payments started before the switch) ---------- */
  async function premiumSheet() {
    var list = (await rpc('shop_products')).filter(function (p) { return p.kind === 'premium'; });
    sheet('<div class="startchat"><i class="fa-solid fa-crown big"></i><h3>MedicsConnect Premium</h3><p>Profile views and messages cost less, and you collect 5 bonus coins every day (up to 150 a month). Days add to your current Premium time.</p>' +
      (list.length ? list.map(function (p) { return '<button class="btn btn-glass btn-block btn-lg" data-act="paypack" data-code="' + esc(p.code) + '" style="margin-top:.5rem"><b>' + esc(p.title.replace('Premium, ', '')) + '</b> &middot; ' + money(p) + '</button>'; }).join('') : '<p class="warnline">Premium is not available right now.</p>') +
      '<button class="btn btn-ghost btn-block" data-act="closesheet" style="margin-top:.4rem">Not now</button></div>');
  }
  async function regGateView() {
    var regs = (await rpc('shop_products')).filter(function (p) { return p.kind === 'registration'; }), reg = pickReg(regs, S.me && S.me.profile && S.me.profile.country);
    if (!reg) return '<div class="gcard empty2"><i class="fa-solid fa-circle-info"></i><h3>Registration is not available yet</h3><p>Please try again soon.</p></div>';
    return '<div class="gcard empty2"><i class="fa-solid fa-id-badge"></i><h3>One last step</h3><p>A one-time registration fee of <b>' + money(reg) + '</b> opens your account' + (reg.coins ? ' and includes <b>' + reg.coins + ' welcome coins</b>' : '') + '. It keeps MedicsConnect for real, serious members.</p><div class="tools" style="flex-direction:column;gap:.5rem">' + regs.slice().sort(function (a, b) { return (a.code === reg.code ? -1 : 0) - (b.code === reg.code ? -1 : 0); }).map(function (p, i) { return '<button class="btn ' + (i ? 'btn-glass' : 'btn-coral') + ' btn-lg btn-block" data-act="paypack" data-code="' + esc(p.code) + '">' + regLabel(p) + '</button>'; }).join('') + '</div><p class="muted" style="margin-top:.8rem;font-size:.8rem">The registration fee is not refundable.</p><div class="tools"><a class="btn btn-ghost btn-sm" href="#/settings">Account settings</a></div></div>';
  }

  async function inviteFriends() {
    var url = 'https://medicsconnect.com/', text = 'I am on MedicsConnect, a private community where medical professionals meet for friendship, dating and marriage. Join me: ' + url;
    if (navigator.share) { try { await navigator.share({ title: 'MedicsConnect', text: text, url: url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    sheet('<h3 style="margin-bottom:.4rem">Invite colleagues</h3><p class="muted" style="margin-bottom:.8rem">Share this message with doctors, nurses, pharmacists and other health professionals you know.</p><textarea id="invtext" readonly rows="4" style="width:100%">' + esc(text) + '</textarea><div class="tools" style="flex-direction:column;gap:.5rem;margin-top:.8rem"><a class="btn btn-coral btn-block" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(text) + '"><i class="fa-brands fa-whatsapp"></i> Share on WhatsApp</a><button class="btn btn-glass btn-block" data-act="copyinvite">Copy message</button><button class="btn btn-ghost btn-sm" data-act="closesheet">Close</button></div>');
  }
  async function callFn(name, body) {
    var r = await fetch(C.url + '/functions/v1/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key, Authorization: 'Bearer ' + (S.session ? S.session.access_token : C.key) }, body: JSON.stringify(body || {}) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) throw new Error(j.error || 'Payment service is unavailable. Please try again.');
    return j;
  }
  var money = function (p) { var v = p.amount_minor / 100, n = v % 1 ? v.toFixed(2) : v.toLocaleString('en-US'); return p.currency === 'NGN' ? '\u20a6' + n : p.currency === 'USD' ? '$' + n : p.currency + ' ' + n; };
  function regLabel(p) { return p.currency === 'NGN' ? 'Pay ' + money(p) + ' in Naira <small style="display:block;font-weight:500;opacity:.8">Nigerian cards, bank transfer, USSD</small>' : 'Pay ' + money(p) + ' in US dollars <small style="display:block;font-weight:500;opacity:.8">International cards</small>'; }
  function pickReg(list, country) { if (!list || !list.length) return null; var ng = /^nigeria$/i.test(String(country || '').trim()); return list.filter(function (p) { return ng ? p.currency === 'NGN' : p.currency !== 'NGN'; })[0] || list[0]; }
  function regChoice(list, cur) { if (!list || list.length < 2) return ''; return '<div class="regopts" style="display:grid;gap:.5rem;margin:.3rem 0 .9rem">' + list.map(function (p) { var on = cur && p.code === cur.code; return '<button type="button" class="btn btn-glass btn-block regopt" data-act="regpick" data-code="' + esc(p.code) + '" style="text-align:left;border:2px solid ' + (on ? 'var(--coral,#ff6b6b)' : 'transparent') + '"><b>' + (p.currency === 'NGN' ? 'Pay in Naira' : 'Pay in US dollars') + '</b> &middot; ' + money(p) + '<small style="display:block;font-weight:500;opacity:.8">' + (p.currency === 'NGN' ? 'Nigerian cards, bank transfer, USSD' : 'International cards') + '</small></button>'; }).join('') + '</div>'; }
  async function coinSheet() {
    var list = (await rpc('shop_products')).filter(function (p) { return p.kind === 'coins'; });
    sheet('<div class="startchat"><i class="fa-solid fa-coins big"></i><h3>Buy coins</h3><p>Coins never expire. Pay securely with Flutterwave (card or bank).</p>' +
      (list.length ? list.map(function (p) { return '<button class="btn btn-glass btn-block btn-lg" data-act="paypack" data-code="' + esc(p.code) + '" style="margin-top:.5rem"><b>' + p.coins + ' coins</b> &middot; ' + money(p) + '</button>'; }).join('') : '<p class="warnline">No coin packs are available right now.</p>') +
      '<button class="btn btn-ghost btn-block" data-act="closesheet" style="margin-top:.4rem">Not now</button></div>');
  }
  // Flutterwave sends the member back to app.html?status=...&tx_ref=...&transaction_id=...: confirm the payment with the server, then tidy the address bar.
  // A payment started on Paystack before the switch still comes back as ?reference=... and is finished the old way.
  async function finishPayment() {
    var q = new URLSearchParams(location.search), fRef = q.get('tx_ref'), pRef = q.get('reference') || q.get('trxref'), ref = fRef || pRef;
    if (!ref || !S.session) return;
    history.replaceState(null, '', location.pathname + (location.hash || ''));
    if (fRef && q.get('status') === 'cancelled') { toast('Payment cancelled. Nothing was charged.'); return; }
    try {
      var r = fRef ? await callFn('flutterwave-verify', { reference: fRef, transaction_id: q.get('transaction_id') }) : await callFn('paystack-verify', { reference: pRef });
      if (r.ok && r.kind === 'registration' && !r.already) location.hash = '#/complete';
      toast(!r.ok ? 'Payment not completed (' + (r.status || 'unknown') + ').' : r.already ? 'Payment already added.' : r.kind === 'premium' ? 'Premium is active. ' + r.premium_days + ' days added.' : r.kind === 'registration' ? 'Registration complete. Welcome!' + (r.coins ? ' ' + r.coins + ' coins added.' : '') : 'Payment received. ' + (r.coins ? r.coins + ' coins added.' : 'Thank you.'));
    } catch (er) { toast(er.message); }
  }

  var buyAfter = null;
  async function buySheet(kind, after, name) {
    var w = await rpc('my_wallet'); S.wallet = w; var pk = packInfo(kind), ok = w.balance >= pk.price, isD = kind === 'discovery'; buyAfter = after || null;
    sheet('<div class="startchat"><i class="fa-solid ' + (isD ? 'fa-compass' : 'fa-comment-dots') + ' big"></i><h3>' + (name ? 'Chat with ' + esc(firstName(name)) : (isD ? 'Unlock ' + pk.size + ' profiles' : 'Get ' + pk.size + ' messages')) + '</h3><p>' + (isD ? 'Each person you see, skip or open uses one view. Opening their full profile costs nothing extra.' : 'Chatting is pay as you go: ' + pk.size + ' messages cost ' + pk.price + ' coins. Reading messages is always free.') + '</p><div class="balline"><span>Your balance</span><b><i class="fa-solid fa-coins"></i> ' + w.balance + '</b></div>' +
      (ok ? '<button class="btn btn-coral btn-block btn-lg" data-act="confirmbuy" data-kind="' + kind + '">' + (isD ? 'Unlock ' + pk.size + ' profiles for ' + pk.price + ' coins' : 'Get ' + pk.size + ' messages for ' + pk.price + ' coins') + '</button>' : '<p class="warnline">You need ' + (pk.price - w.balance) + ' more coins.</p><button class="btn btn-coral btn-block btn-lg" data-act="coins">Buy coins</button>') + '<button class="btn btn-ghost btn-block" data-act="closesheet" style="margin-top:.4rem">Not now</button></div>');
  }
  async function startChat(mid, name) {
    var chats = await rpc('my_chats'), f = chats.filter(function (c) { return c.member.id === mid; })[0];
    if (f) { closeSheet(); location.hash = '#/chat/' + f.id; return; }
    var w = await rpc('my_wallet'); S.wallet = w;
    var go = async function () { try { var oc = await rpc('open_chat', { p_to: mid }); closeSheet(); location.hash = '#/chat/' + oc.conversation_id; } catch (er) { toast(er.message); } };
    if ((w.msg_credits || 0) > 0) return go();
    await buySheet('message', go, name);
  }
  function creditHtml() { var n = S.wallet ? S.wallet.msg_credits || 0 : 0, pk = packInfo('message'); return n > 0 ? '<span><i class="fa-solid fa-coins"></i> ' + n + ' messages left</span>' : '<span>No messages left</span><button type="button" class="btn btn-coral btn-sm" data-act="buy" data-kind="message">Get ' + pk.size + ' more for ' + pk.price + ' coins</button>'; }
  function updateChatCredits() { var c = $('#ccredit'); if (c) c.innerHTML = creditHtml(); }

  var chatPoll = null, chatSig = '';
  function msgsHtml(list) {
    var out = '', day = '';
    list.forEach(function (m) { var d = new Date(m.at).toDateString(); if (d !== day) { day = d; out += '<div class="dsep"><span>' + (d === new Date().toDateString() ? 'Today' : new Date(m.at).toLocaleDateString(window.I18N && I18N.locale, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span></div>'; } out += '<div class="b ' + (m.mine ? 'me' : 'them') + '"><p>' + esc(m.body).replace(/\n/g, '<br>') + '</p><time>' + hhmm(m.at) + (m.mine ? (m.read ? ' <i class="fa-solid fa-check-double rd"></i>' : ' <i class="fa-solid fa-check"></i>') : '') + '</time></div>'; });
    return out || '<div class="chatempty"><i class="fa-regular fa-hand"></i><p>Say hello. A kind first message goes a long way.</p></div>';
  }
  function sigOf(list) { return list.length + ':' + (list.length ? list[list.length - 1].id + (list[list.length - 1].read ? 'r' : '') : ''); }
  async function chatView(id) {
    var r = await rpc('get_messages', { p_conv: id }), m = r.member; await signed('photos', [m.photo]); var u = m.photo && S.urls[m.photo]; chatSig = sigOf(r.messages);
    return '<!--chat--><div class="chat"><div class="chat__bg" style="' + (u ? 'background-image:url(' + esc(u) + ')' : 'background-image:linear-gradient(150deg,' + grad(m.name).split(',')[0] + ',#141a2a)') + '"></div><header class="chat__top"><a class="iconbtn" href="#/chats" aria-label="Back"><i class="fa-solid fa-chevron-left"></i></a><a class="chat__who" href="#/member/' + m.id + '"><span class="av">' + ph(m) + '</span><div><b>' + esc(m.name) + tick(m) + '</b><small>' + '<span>' + esc(m.profession) + '</span>' + ' · ' + esc(m.city) + '</small></div></a><div class="menu" id="menu"><button class="iconbtn" data-act="menu" aria-label="More"><i class="fa-solid fa-ellipsis"></i></button><div class="pop"><button data-act="report" data-id="' + m.id + '"><i class="fa-regular fa-flag"></i> Report</button><button data-act="block" data-id="' + m.id + '"><i class="fa-solid fa-ban"></i> Block</button></div></div></header>' +
      '<div class="chat__list" id="msgs" data-conv="' + id + '">' + msgsHtml(r.messages) + '</div><div class="chat__credit" id="ccredit">' + creditHtml() + '</div><form class="chat__in" id="chatform" data-conv="' + id + '"><textarea name="b" rows="1" maxlength="2000" placeholder="Write a message" aria-label="Message"></textarea><button class="send" aria-label="Send"><i class="fa-solid fa-paper-plane"></i></button></form></div>';
  }
  async function pollChat(id, force) {
    var box = $('#msgs'); if (!box || box.dataset.conv !== id) return;
    try { var r = await rpc('get_messages', { p_conv: id }), sg = sigOf(r.messages); if (sg === chatSig && !force) return; var near = box.scrollHeight - box.scrollTop - box.clientHeight < 160; chatSig = sg; box.innerHTML = msgsHtml(r.messages); if (near || force) box.scrollTop = box.scrollHeight; refreshMeta(); } catch (e) { }
  }
  function startChatPoll(id) { clearInterval(chatPoll); var box = $('#msgs'); if (box) box.scrollTop = box.scrollHeight; chatPoll = setInterval(function () { if (!document.hidden) pollChat(id); }, 4000); }
  async function refreshMeta() { try { var r = await Promise.all([rpc('my_wallet'), rpc('unread_total')]); S.wallet = r[0]; S.unread = r[1]; var b = $('.coinchip b'); if (b) b.textContent = S.wallet.balance; } catch (e) { } try { var nm = await rpc('my_new_members'); S.newCount = nm.count || 0; S.newNotify = nm.notify !== false; } catch (e) { } }

  /* ---------- admin ---------- */
  var bar = function (arr) { var mx = Math.max.apply(null, arr.map(function (x) { return x.n; }).concat(1)); return arr.map(function (x) { return '<div class="bar"><span>' + esc(x.k) + '</span><div><i style="width:' + Math.max(4, x.n / mx * 100) + '%"></i></div><b>' + x.n + '</b></div>'; }).join('') || '<p class="muted">No data yet.</p>'; };
  async function adminView(sub, arg) {
    if (sub === 'support') {
      if (arg) { return supportThreadHtml(await rpc('support_get_thread', { p_thread: arg }), true); }
      var sl = await rpc('admin_support_list', { p_status: adminQ.sstatus || null }), stl = { open: ['wait', 'Waiting for a reply'], answered: ['ok', 'Answered'], closed: ['', 'Closed'] };
      return '<div class="k">Admin</div><h1>Member <em>support</em></h1><p class="sub">Messages members send from Me, then Help and support. Your replies appear in their app.</p><div class="card filters" style="margin-top:1rem"><label>Show<select data-aq="sstatus">' + opt([['open', 'Waiting for a reply'], ['answered', 'Answered'], ['closed', 'Closed']], adminQ.sstatus, 'All') + '</select></label></div><div class="list" style="margin-top:1rem">' +
        (sl.length ? sl.map(function (x) { var st = stl[x.status] || ['', x.status]; return '<a class="card li sup-li" href="#/admin/support/' + x.id + '"><div class="grow"><b>' + (x.unread ? '<span class="sup-dot"></span>' : '') + esc(x.subject) + '</b><div class="muted">' + esc(x.member || 'Member') + (x.email ? ' · ' + esc(x.email) : '') + ' · ' + ago(x.updated_at) + '</div><p class="sup-snip">' + (x.last_role === 'admin' ? 'You: ' : '') + esc(x.last_body || '') + '</p></div><span class="pill ' + st[0] + '">' + st[1] + '</span></a>'; }).join('') : '<div class="card muted">No messages here.</div>') + '</div>';
    }
    if (sub === 'members') {
      var q = adminQ, list = await rpc('admin_members', { p_q: q.q || null, p_status: q.status || null, p_limit: 100, p_offset: 0 });
      return '<div class="k">Admin</div><h1>All <em>members</em></h1><div class="card filters" style="margin-top:1rem"><label>Search<input data-aq="q" value="' + esc(q.q) + '" placeholder="Name or email"></label><label>Status<select data-aq="status">' + opt([['active', 'Active'], ['suspended', 'Suspended'], ['deleted', 'Deleted']], q.status, 'All') + '</select></label></div><div class="card tw"><table><thead><tr><th>Member</th><th>Profession</th><th>Location</th><th>Email</th><th>Verified</th><th>Coins</th><th>Plan</th><th>Status</th><th></th></tr></thead><tbody>' +
        list.map(function (u) { return '<tr><td><b>' + esc(u.name) + ', ' + esc(u.age) + '</b>' + (u.is_demo ? ' <span class="pill wait">demo</span>' : '') + '</td><td>' + esc(u.profession) + '</td><td>' + esc(u.city ? u.city + ', ' + u.country : u.country) + '</td><td>' + esc(u.email) + '</td><td>' + ({ verified: '<span class="pill ok">Verified</span>', pending: '<span class="pill wait">Pending</span>', rejected: '<span class="pill bad">Declined</span>', none: '-' }[u.verified_status]) + '</td><td><b>' + (u.coins || 0) + '</b></td><td>' + (u.premium_until ? '<span class="pill ok">Premium to ' + new Date(u.premium_until).toLocaleDateString() + '</span>' : '<span class="muted">Free</span>') + '</td><td>' + (u.status === 'active' ? '<span class="pill ok">Active</span>' : '<span class="pill bad">' + esc(u.status) + '</span>') + '</td><td>' + (u.status !== 'deleted' ? '<button class="btn btn-line btn-sm" data-act="agrant" data-id="' + u.id + '" data-name="' + esc(u.name) + '">Coins</button> <button class="btn btn-line btn-sm" data-act="apremium" data-id="' + u.id + '" data-name="' + esc(u.name) + '">Premium</button> <button class="btn btn-line btn-sm" data-act="astatus" data-id="' + u.id + '" data-s="' + (u.status === 'active' ? 'suspended' : 'active') + '">' + (u.status === 'active' ? 'Suspend' : 'Restore') + '</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    if (sub === 'verify') {
      var q2 = await rpc('admin_verification_queue'); await signed('licences', q2.map(function (x) { return x.doc_path; }));
      return '<div class="k">Admin</div><h1>Verification <em>queue</em></h1><p class="sub">Check each licence number with the regulator and look at the photo before approving.</p><div class="list">' + (q2.length ? q2.map(function (x) { var u = S.lurls[x.doc_path]; return '<div class="card"><div class="li"><div class="grow"><b>' + esc(x.name) + '</b> · ' + esc(x.profession) + '<div class="muted">Licence <b>' + esc(x.licence_number) + '</b> · ' + esc(x.council) + ' · ' + ago(x.created_at) + '</div></div>' + (u ? '<a class="btn btn-line btn-sm" target="_blank" rel="noopener" href="' + esc(u) + '">Open document</a>' : '<span class="muted">No document</span>') + '</div><div class="li" style="margin-top:.8rem"><input data-note="' + x.id + '" placeholder="Note to the member (optional)" style="flex:1;min-width:12rem"><button class="btn btn-ok btn-sm" data-act="vapprove" data-id="' + x.id + '">Approve</button><button class="btn btn-bad btn-sm" data-act="vreject" data-id="' + x.id + '">Decline</button></div></div>'; }).join('') : '<div class="card" style="text-align:center">Nothing waiting. All caught up.</div>') + '</div>';
    }
    if (sub === 'reports') {
      var r = await rpc('admin_reports', { p_status: 'open' }), rn = Object.fromEntries(L.reports);
      return '<div class="k">Admin</div><h1>Open <em>reports</em></h1><div class="list" style="margin-top:1rem">' + (r.length ? r.map(function (x) { return '<div class="card"><div class="li"><div class="grow"><b>' + esc(x.reported) + '</b> was reported by ' + esc(x.reporter) + '<div class="muted">' + esc(rn[x.reason] || x.reason) + ' · ' + ago(x.created_at) + (x.reported_status !== 'active' ? ' · now ' + esc(x.reported_status) : '') + '</div>' + (x.details ? '<p style="margin-top:.4rem">' + esc(x.details) + '</p>' : '') + '</div><a class="btn btn-line btn-sm" href="#/admin/members">Members</a></div><div class="li" style="margin-top:.8rem"><input data-note="' + x.id + '" placeholder="Your note" style="flex:1;min-width:12rem"><button class="btn btn-bad btn-sm" data-act="rsuspend" data-id="' + x.id + '">Suspend member and resolve</button><button class="btn btn-ok btn-sm" data-act="rresolve" data-id="' + x.id + '">Resolve</button><button class="btn btn-line btn-sm" data-act="rdismiss" data-id="' + x.id + '">Dismiss</button></div></div>'; }).join('') : '<div class="card" style="text-align:center">No open reports.</div>') + '</div>';
    }
    if (sub === 'photos') {
      var pq = await rpc('admin_photo_queue'); await signed('photos', pq.map(function (x) { return x.path; }));
      return '<div class="k">Admin</div><h1>Photos <em>to review</em></h1><p class="sub">Approve only clear photos of the member. Decline anything inappropriate, misleading or not them.</p><div class="grid g3">' + (pq.length ? pq.map(function (x) { return '<div class="card">' + ph({ name: x.name, photo: x.path }) + '<p style="margin:.6rem 0"><b>' + esc(x.name) + '</b> · ' + ago(x.created_at) + '</p><div class="tools"><button class="btn btn-ok btn-sm" data-act="papprove" data-id="' + x.id + '">Approve</button><button class="btn btn-bad btn-sm" data-act="preject" data-id="' + x.id + '">Decline</button></div></div>'; }).join('') : '<div class="card" style="text-align:center;grid-column:1/-1">No photos waiting.</div>') + '</div>';
    }
    var o = await rpc('admin_overview'), sc = await rpc('admin_support_open_count'), wm = Math.max.apply(null, o.weekly.concat(1));
    var attn = [o.pending_verifications ? '<a class="btn btn-coral btn-sm" href="#/admin/verify">' + o.pending_verifications + ' verification(s)</a>' : '', o.open_reports ? '<a class="btn btn-bad btn-sm" href="#/admin/reports">' + o.open_reports + ' report(s)</a>' : '', o.pending_photos ? '<a class="btn btn-navy btn-sm" href="#/admin/photos">' + o.pending_photos + ' photo(s)</a>' : '', sc ? '<a class="btn btn-line btn-sm" href="#/admin/support">' + sc + ' support message(s)</a>' : ''].join('');
    return '<div class="k">Admin</div><h1>Network <em>overview</em></h1><div class="grid g4" style="margin:1rem 0"><div class="card kpi"><b>' + o.members + '</b><span>Active members</span></div><div class="card kpi"><b>' + o.new_7d + '</b><span>Joined this week</span></div><div class="card kpi"><b>' + o.verified + '</b><span>Licence verified</span></div><div class="card kpi"><b>' + o.connections + '</b><span>Connections made</span></div></div>' +
      '<div class="card" style="margin-bottom:1rem"><h3 style="margin-bottom:.7rem">Needs your attention</h3><div class="tools">' + (attn || '<span class="muted">All caught up.</span>') + '</div></div><div class="grid g2"><div class="card"><h3 style="margin-bottom:.6rem">By profession</h3>' + bar(o.by_profession) + '</div><div class="card"><h3 style="margin-bottom:.6rem">By country</h3>' + bar(o.by_country) + '</div><div class="card"><h3 style="margin-bottom:.6rem">By gender</h3>' + bar(o.by_gender) + '</div><div class="card"><h3 style="margin-bottom:.8rem">New members per week</h3><svg viewBox="0 0 320 110" width="100%" role="img" aria-label="New members per week">' + o.weekly.map(function (n, i) { var h = n / wm * 80; return '<rect x="' + (i * 40 + 6) + '" y="' + (95 - h) + '" width="28" height="' + h + '" rx="5" fill="' + (i === 7 ? '#ff6a55' : '#c9a45c') + '"/><text x="' + (i * 40 + 20) + '" y="108" font-size="9" text-anchor="middle" fill="#7b8798">W' + (i + 1) + '</text>'; }).join('') + '</svg></div></div>';
  }
  var adminQ = { q: '', status: '' };

  /* ---------- router ---------- */
  var seq = 0;
  async function render() {
    var my = ++seq, h = location.hash.replace(/^#\/?/, ''), p = h.split('/'), a = p[0] || '';
    clearInterval(chatPoll); closeSheet(); document.body.classList.add('app'); /* dark theme everywhere, admin included: it used to flip to the light desk theme only after the profile loaded, so it looked different on first entry vs. after refresh */
    try {
      if (a === 'reset' && S.session) { put(resetView(), ''); return; }
      if (!S.session) { if (a === 'join') put(joinView(), '#/join'); else { if (a !== 'login') location.hash = '#/login'; put(loginView(), '#/login'); } return; }
      if (!S.me) S.me = await rpc('my_profile'); if (my !== seq) return;
      var adm = S.me.is_admin;
      if (adm) { if (a !== 'admin') { location.hash = '#/admin'; return; } var html = await adminView(p[1] || '', p[2]); if (my !== seq) return; put(html, '#/admin' + (p[1] ? '/' + p[1] : '')); return; }
      if (!S.me.exists) { if (a !== 'onboarding') { location.hash = '#/onboarding'; return; } put(onboardView(), ''); return; }
      if (a === 'onboarding' || a === 'login' || a === 'join' || a === '') { location.hash = '#/discover'; return; }
      await refreshMeta(); if (my !== seq) return;
      if (!S.reg) S.reg = await rpc('my_status'); if (my !== seq) return;
      if (S.reg.registration_required && !S.reg.registered && a !== 'settings') { var gv = await regGateView(); if (my !== seq) return; put(gv, ''); return; }
      var v = a === 'discover' ? await discoverView() : a === 'member' ? await memberView(p[1]) : a === 'connections' ? await connectionsView() : a === 'chats' ? await chatsView() : a === 'chat' ? await chatView(p[1]) : a === 'complete' ? await completeView() : a === 'me' ? (p[1] === 'edit' ? await meEditView(p[2]) : await meHub()) : a === 'settings' ? await settingsView() : a === 'support' ? await supportView(p[1]) : null;
      if (v == null) { location.hash = '#/discover'; return; } if (my !== seq) return; put(v, a === 'member' ? '#/discover' : a === 'chat' ? '#/chats' : a === 'settings' || a === 'complete' || a === 'support' ? '#/me' : '#/' + a);
      if (a === 'chat') startChatPoll(p[1]);
    } catch (e) { put('<div class="card"><b>Something went wrong.</b><p class="muted" style="margin:.5rem 0">' + esc(e.message) + '</p><button class="btn btn-line" data-act="reload">Try again</button></div>', ''); }
  }

  /* ---------- events ---------- */
  function curDraft() { return S.session && S.me && S.me.exists ? meDraft : reg.d; }
  var run = async function (fn, ok) { try { var r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message); } };
  document.addEventListener('click', async function (e) {
    var pk = e.target.closest('[data-pick] button');
    if (pk) { var key = pk.parentNode.dataset.pick, v = pk.dataset.v, on = pk.getAttribute('aria-pressed') !== 'true'; pk.setAttribute('aria-pressed', on); var d = S.session && S.me && S.me.exists ? meDraft : reg.d; if (!d) return; var arr = key.indexOf('pref.') === 0 ? d.preferences[key.slice(5)] : d[key]; var i = arr.indexOf(v); if (on && i < 0) arr.push(v); if (!on && i > -1) arr.splice(i, 1); return; }
    var t = e.target.closest('[data-act]'); if (!t) return; var a = t.dataset.act, id = t.dataset.id;
    if (a !== 'menu' && !t.closest('.menu')) $$('.menu.open').forEach(function (m) { m.classList.remove('open'); });
    if (a === 'burger') $('#drawer').classList.toggle('open');
    else if (a === 'todo-off') { try { localStorage.setItem('mc_todo_off', '1'); } catch (x) { } render(); } else if (a === 'logout') { await sb.auth.signOut(); S.me = null; reg = { step: 1, d: null, files: [], price: null }; meDraft = null; location.hash = '#/login'; }
    else if (a === 'fill') { var f = $('#loginform'); f.elements.email.value = t.dataset.e; f.elements.password.value = 'Demo#Pass2026'; }
    else if (a === 'reload') render();
    else if (a === 'closesheet') closeSheet();
    else if (a === 'filters') filterSheet();
    else if (a === 'clearfilters') { flt = { q: '', country: '', city: '', profession: '', goal: '', age_min: '', age_max: '', verified_only: false }; closeSheet(); refreshDeck(); }
    else if (a === 'skip' || a === 'like') deckAct(a);
    else if (a === 'buy') { t.disabled = true; try { await buySheet(t.dataset.kind, t.dataset.kind === 'message' && $('#chatform') ? updateChatCredits : null); } catch (er) { toast(er.message); } t.disabled = false; }
    else if (a === 'premiumplans') { t.disabled = true; try { await premiumSheet(); } catch (er) { toast(er.message); } t.disabled = false; }
    else if (a === 'coininfo') { t.disabled = true; try { await coinInfo(); } catch (er) { toast(er.message); } t.disabled = false; }
    else if (a === 'coins') { t.disabled = true; try { await coinSheet(); } catch (er) { toast(er.message); } t.disabled = false; }
    else if (a === 'copyinvite') { var ti = document.getElementById('invtext'); try { await navigator.clipboard.writeText(ti.value); toast('Copied. Paste it in a chat.'); } catch (er) { ti.select(); document.execCommand('copy'); toast('Copied.'); } }
    else if (a === 'notifytoggle2') { try { var n2 = S.newNotify === false; var r2 = await rpc('set_new_notify', { p: n2 }); S.newNotify = r2.notify; t.textContent = r2.notify ? 'Turn off' : 'Turn on'; toast(r2.notify ? 'Notifications on.' : 'Notifications off.'); } catch (er) { toast(er.message); } }
    else if (a === 'invite') { inviteFriends(); }
    else if (a === 'notifytoggle') { try { var nn = S.newNotify === false; var rr = await rpc('set_new_notify', { p: nn }); S.newNotify = rr.notify; var dd = $('#deck'); if (dd) dd.innerHTML = deckHtml(); toast(nn ? 'We will tell you when new doctors join.' : 'Notifications for new doctors are off.'); } catch (er) { toast(er.message); } }
    else if (a === 'regpick') { var np = (reg.prices || []).filter(function (p) { return p.code === t.dataset.code; })[0]; if (np) { reg.price = np; document.querySelectorAll('.regopt').forEach(function (b) { b.style.borderColor = b.dataset.code === np.code ? 'var(--coral,#ff6b6b)' : 'transparent'; }); var ra = document.getElementById('regamt'), rb = document.getElementById('regbtnamt'); if (ra) ra.textContent = money(np); if (rb) rb.textContent = money(np); } }
    else if (a === 'paypack') { t.disabled = true; try { var ck = await callFn('flutterwave-checkout', { product_code: t.dataset.code }); location.href = ck.authorization_url; } catch (er) { toast(er.message); t.disabled = false; } }
    else if (a === 'confirmbuy') { t.disabled = true; var kd = t.dataset.kind; try { var br = await rpc('buy_pack', { p_kind: kd }); closeSheet(); await refreshMeta(); toast(br.added + (kd === 'discovery' ? ' profiles unlocked.' : ' messages added.')); var fn = buyAfter; buyAfter = null; if (fn) fn(); else if ($('#deck')) { await refreshDeck(); var vl = $('.viewsleft'); if (vl) vl.textContent = creditsNow() + ' profile views left'; } else render(); } catch (er) { toast(er.message); t.disabled = false; } }
    else if (a === 'chatwith') { t.disabled = true; try { await startChat(id, t.dataset.name); } catch (er) { toast(er.message); } t.disabled = false; }
    else if (a === 'confirmchat') { t.disabled = true; try { var oc = await rpc('open_chat', { p_to: id }); closeSheet(); toast(oc.charged ? oc.charged + ' coins used. Chat opened.' : 'Chat opened.'); location.hash = '#/chat/' + oc.conversation_id; } catch (er) { toast(er.message); t.disabled = false; } }
    else if (a === 'bonus') { t.disabled = true; try { var bo = await rpc('claim_daily_bonus'); toast('+' + bo.coins + ' bonus coins'); closeSheet(); await refreshMeta(); render(); } catch (er) { toast(er.message); t.disabled = false; } }
    else if (a === 'ctab') { chatTab = t.dataset.t; $$('[data-act=ctab]').forEach(function (x) { x.classList.toggle('on', x === t); }); $('#chatlist').innerHTML = chatListHtml(); }
    else if (a === 'eye') { var pi = t.parentNode.querySelector('input'), sh = pi.type === 'password'; pi.type = sh ? 'text' : 'password'; t.innerHTML = '<i class="fa-regular fa-eye' + (sh ? '-slash' : '') + '"></i>'; t.setAttribute('aria-label', sh ? 'Hide password' : 'Show password'); }
    else if (a === 'forgot') { var fe = $('#loginform').elements.email, em0 = fe.value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em0)) { fe.closest('label').classList.add('bad'); return toast('Type your email first, then tap Forgot password.'); } var rr = await sb.auth.resetPasswordForEmail(em0, { redirectTo: location.href.split('#')[0] }); toast(rr.error ? rr.error.message : 'If that email has an account, a reset link is on its way.'); }
    else if (a === 'rmc') { var dd = curDraft(); if (dd) { dd.preferences.countries = dd.preferences.countries.filter(function (c) { return c !== t.dataset.v; }); $('#pcwrap').innerHTML = prefCountriesHtml(dd.preferences.countries); } }
    else if (a === 'ob-back') { readForm($('#obform'), reg.d); reg.step--; render(); }
    else if (a === 'tab') { tab = t.dataset.t; render(); }
    else if (a === 'gotab') { tab = t.dataset.t; }
    else if (a === 'menu') t.closest('.menu').classList.toggle('open');
    else if (a === 'interest') { t.disabled = true; var r = await run(function () { return rpc('send_interest', { p_to: id }); }); if (r) { toast(r.mutual ? 'It is mutual! You are now connected.' : 'Request sent.'); render(); } else t.disabled = false; }
    else if (a === 'accept' || a === 'decline') { await run(function () { return rpc('respond_interest', { p_id: id, p_accept: a === 'accept' }); }, a === 'accept' ? 'You are now connected.' : 'Request declined.'); S.me = null; render(); }
    else if (a === 'cancel') { await run(function () { return rpc('cancel_interest', { p_id: id }); }, 'Request cancelled.'); render(); }
    else if (a === 'block') { if (confirm(T('Block this member? You will no longer see each other.'))) { await run(function () { return rpc('block_user', { p_id: id }); }, 'Blocked.'); location.hash = '#/discover'; render(); } }
    else if (a === 'unblock') { await run(function () { return rpc('unblock_user', { p_id: id }); }, 'Unblocked.'); render(); }
    else if (a === 'report') report(id);
    else if (a === 'rmphoto') { if (confirm(T('Remove this photo?'))) { await run(function () { return rpc('remove_photo', { p_id: id }); }, 'Photo removed.'); S.me = null; render(); } }
    else if (a === 'delete') { if (prompt(T('Type DELETE to confirm deleting your account.')) === 'DELETE') { var rr = await sb.functions.invoke('delete-account', { body: {} }); if (rr.error || (rr.data && rr.data.error)) { var dm = 'Could not delete your account. Please try again.'; try { var jb = await rr.error.context.json(); if (jb && jb.error) dm = jb.error; } catch (x) { if (rr.data && rr.data.error) dm = rr.data.error; } toast(dm); } else { try { await sb.auth.signOut(); } catch (x) { } S.me = null; S.reg = null; location.href = 'index.html'; } } }
    else if (a === 'sstatus') { await run(function () { return rpc('admin_support_status', { p_thread: t.dataset.id, p_status: t.dataset.st }); }); render(); }
    else if (a === 'agrant') { var amt = parseInt(prompt('Coins to add for ' + t.dataset.name + ' (use a minus number to remove):', '50'), 10); if (!amt) return; var note = prompt('Reason (kept in the log):', 'Support gift') || null; await run(function () { return rpc('admin_grant_coins', { p_user: id, p_amount: amt, p_note: note }); }, (amt > 0 ? '+' : '') + amt + ' coins for ' + t.dataset.name + '.'); render(); }
    else if (a === 'apremium') { var dd = prompt('Premium days to add for ' + t.dataset.name + ' (0 removes Premium):', '30'); if (dd === null || dd === '') return; var dn = parseInt(dd, 10); if (isNaN(dn) || dn < 0) return toast('Enter a number of days.'); await run(function () { return rpc('admin_set_premium', { p_user: id, p_days: dn }); }, dn ? 'Premium extended by ' + dn + ' days.' : 'Premium removed.'); render(); }
    else if (a === 'astatus') { await run(function () { return rpc('admin_set_status', { p_user: id, p_status: t.dataset.s }); }, 'Updated.'); render(); }
    else if (a === 'vapprove' || a === 'vreject') { var nv = $('[data-note="' + id + '"]'); await run(function () { return rpc('admin_review_verification', { p_id: id, p_approve: a === 'vapprove', p_note: nv ? nv.value : null }); }, a === 'vapprove' ? 'Verified.' : 'Declined.'); render(); }
    else if (a === 'rresolve' || a === 'rdismiss' || a === 'rsuspend') { var nr = $('[data-note="' + id + '"]'); await run(function () { return rpc('admin_resolve_report', { p_id: id, p_outcome: a === 'rdismiss' ? 'dismissed' : 'resolved', p_note: nr ? nr.value : null, p_suspend: a === 'rsuspend' }); }, 'Report closed.'); render(); }
    else if (a === 'papprove' || a === 'preject') { await run(function () { return rpc('admin_review_photo', { p_id: id, p_approve: a === 'papprove' }); }, 'Done.'); render(); }
  });
  function report(id) {
    var m = document.createElement('div'); m.className = 'modal'; m.innerHTML = '<div><h3 style="margin-bottom:.8rem">Report this profile</h3><form id="repform"><label>Reason<select name="reason">' + opt(L.reports, '', 'Choose...') + '</select></label><label>Details (optional)<textarea name="details" maxlength="800"></textarea></label><div class="tools"><button class="btn btn-coral">Send report</button><button type="button" class="btn btn-line" data-close>Cancel</button></div></form></div>';
    document.body.appendChild(m); m.addEventListener('click', function (ev) { if (ev.target === m || ev.target.dataset.close != null) m.remove(); });
    $('#repform', m).addEventListener('submit', async function (ev) { ev.preventDefault(); var f = ev.target; if (!f.elements.reason.value) return toast('Please choose a reason.'); await run(function () { return rpc('report_user', { p_id: id, p_reason: f.elements.reason.value, p_details: f.elements.details.value }); }, 'Thank you. Our team will look into it.'); m.remove(); });
  }
  var ft; document.addEventListener('input', function (e) {
    if (e.target.hasAttribute('data-cq')) { chatQ = e.target.value; var cl = $('#chatlist'); if (cl) cl.innerHTML = chatListHtml(); return; }
    if (e.target.name === 'b' && e.target.closest('#chatform')) { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 130) + 'px'; return; }
    var f = e.target.dataset.f, aq = e.target.dataset.aq; if (!f && !aq) return;
    if (f) { flt[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; clearTimeout(ft); ft = setTimeout(refreshDeck, 350); }
    if (aq) { adminQ[aq] = e.target.value; clearTimeout(ft); ft = setTimeout(render, 400); }
  });
  document.addEventListener('change', async function (e) {
    var el = e.target, form = el.closest('form');
    if (el.name === 'height_unit' && form) { heightUnitSwitch(form, el.value); return; }
    if (el.name === 'profession' && form && (form.id === 'obform' || form.id === 'meform')) { var d = form.id === 'obform' ? reg.d : meDraft; readForm(form, d); d.specialty = ''; var sel = form.elements.specialty; sel.innerHTML = opt(L.specialties[el.value] || [], '', 'Choose...'); }
    if (el.dataset.f && (el.tagName === 'SELECT' || el.type === 'checkbox')) { flt[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; await refreshDeck(); }
    if (el.dataset.aq && el.tagName === 'SELECT') { adminQ[el.dataset.aq] = el.value; render(); }
    if (el.hasAttribute('data-addc') && el.value) { var dc = curDraft(); if (dc) { if (dc.preferences.countries.indexOf(el.value) < 0) dc.preferences.countries.push(el.value); $('#pcwrap').innerHTML = prefCountriesHtml(dc.preferences.countries); } }
    if (el.id === 'regphotos') { reg.files = Array.prototype.slice.call(el.files, 0, 6); $('#regphotoinfo').textContent = reg.files.length + ' photo(s) selected'; }
    if (el.id === 'addphoto') { var n = 0; for (var i = 0; i < el.files.length; i++) { try { await uploadPhoto(el.files[i], S.session.user.id); n++; } catch (er) { toast(er.message || 'Upload failed'); } } if (n) toast(n + ' photo(s) added. They will go live after review.'); S.me = null; render(); }
  });
  document.addEventListener('submit', async function (e) {
    var f = e.target; e.preventDefault();
    if (f.id === 'loginform') { var em = f.elements.email.value.trim(), pw = f.elements.password.value; f.elements.email.closest('label').classList.toggle('bad', !em); f.elements.password.closest('label').classList.toggle('bad', !pw); if (!em || !pw) return; var b = $('button[type=submit]', f); b.disabled = true; b.classList.add('loading'); var r = await sb.auth.signInWithPassword({ email: em, password: pw }); b.disabled = false; b.classList.remove('loading'); if (r.error) return toast(r.error.message === 'Invalid login credentials' ? 'That email or password is not right.' : r.error.message); S.session = r.data.session; S.me = null; location.hash = '#/discover'; render(); }
    else if (f.id === 'joinform') { var e1 = f.elements.email.value.trim(), p1 = f.elements.password.value, p2 = f.elements.password2.value, ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e1); f.elements.email.closest('label').classList.toggle('bad', !ok); f.elements.password.closest('label').classList.toggle('bad', p1.length < 8); f.elements.password2.closest('label').classList.toggle('bad', p1 !== p2); if (!ok || p1.length < 8 || p1 !== p2) return; var bj = $('button[type=submit]', f); bj.disabled = true; bj.classList.add('loading'); var rs = await sb.auth.signUp({ email: e1, password: p1 }); bj.disabled = false; bj.classList.remove('loading'); if (rs.error) return toast(rs.error.message); if (rs.data.session) { S.session = rs.data.session; S.me = null; location.hash = '#/onboarding'; render(); } else { $('#root').innerHTML = shell('<div style="max-width:30rem;margin:3rem auto" class="card"><h2 style="font-size:1.6rem">Check your email</h2><p class="muted" style="margin-top:.6rem">We sent a confirmation link to your email address. Open it, then sign in to build your profile.</p><p style="margin-top:.6rem"><b>' + esc(e1) + '</b></p><a class="btn btn-coral" style="margin-top:1rem" href="#/login">Go to sign in</a></div>', ''); } }
    else if (f.id === 'resetform') { var n1 = f.elements.password.value, n2 = f.elements.password2.value; f.elements.password.closest('label').classList.toggle('bad', n1.length < 8); f.elements.password2.closest('label').classList.toggle('bad', n1 !== n2); if (n1.length < 8 || n1 !== n2) return; var ru = await sb.auth.updateUser({ password: n1 }); if (ru.error) return toast(ru.error.message); toast('Password updated.'); location.hash = '#/discover'; }
    else if (f.id === 'chatform') { var ta = f.elements.b, txt = ta.value.trim(), cv = f.dataset.conv; if (!txt) return; if ((S.wallet && S.wallet.msg_credits || 0) <= 0) { buySheet('message', updateChatCredits); return; } var sb2 = $('button', f); sb2.disabled = true; try { await rpc('send_message', { p_conv: cv, p_body: txt }); ta.value = ''; ta.style.height = 'auto'; await pollChat(cv, true); await refreshMeta(); updateChatCredits(); } catch (er) { toast(er.message); await refreshMeta(); updateChatCredits(); } sb2.disabled = false; ta.focus(); }
    else if (f.id === 'supportform') { var sj = f.elements.subject.value.trim(), sbd = f.elements.body.value.trim(); f.elements.subject.closest('label').classList.toggle('bad', sj.length < 3); f.elements.body.closest('label').classList.toggle('bad', !sbd); if (sj.length < 3 || !sbd) return toast('Please add a subject and a message.'); var bsu = $('button', f); bsu.disabled = true; try { var rsu = await rpc('support_send', { p_thread: null, p_subject: sj, p_category: f.elements.category.value, p_body: sbd }); toast('Message sent. We will reply here.'); location.hash = '#/support/' + rsu.thread_id; } catch (er) { toast(er.message); bsu.disabled = false; } }
    else if (f.id === 'supportreply') { var sbr = f.elements.b.value.trim(); if (!sbr) return toast('Write a message first.'); var bbr = $('button', f); bbr.disabled = true; try { if (f.dataset.admin) await rpc('admin_support_reply', { p_thread: f.dataset.thread, p_body: sbr }); else await rpc('support_send', { p_thread: f.dataset.thread, p_subject: null, p_category: null, p_body: sbr }); await render(); } catch (er) { toast(er.message); bbr.disabled = false; } }
    else if (f.id === 'obform') onboardSubmit(f);
    else if (f.id === 'meform') { readForm(f, meDraft); if (!checkReq(f, ['display_name', 'gender', 'country', 'city', 'profession', 'specialty'])) return toast('Please fix the highlighted fields.'); if (!meDraft.looking_for.length || !meDraft.goals.length) return toast('Choose who you want to meet and what you are looking for.'); try { await rpc('save_profile', { p: Object.assign(payload(meDraft), { preferences: meDraft.preferences }) }); toast('Saved.'); var back = f.dataset.sec; meDraft = null; S.me = null; if (back) location.hash = '#/complete'; render(); } catch (er) { toast(er.message); } }
    else if (f.id === 'verform') { var lic = f.elements.licence.value.trim(), lc = f.elements.lcountry.value, co0 = f.elements.council.value.trim(), co = lc && co0 ? co0 + ' (' + lc + ')' : '', doc = f.elements.doc.files[0]; f.elements.lcountry.closest('label').classList.toggle('bad', !lc); f.elements.licence.closest('label').classList.toggle('bad', lic.length < 4); f.elements.council.closest('label').classList.toggle('bad', !co0); f.elements.doc.closest('label').classList.toggle('bad', !doc); if (lic.length < 4 || !co || !doc) return; var bv = $('button', f); bv.disabled = true; try { var ext = (doc.type === 'application/pdf') ? 'pdf' : 'jpg', up = doc.type === 'application/pdf' ? doc : await resize(doc, 1800), path = S.session.user.id + '/' + crypto.randomUUID() + '.' + ext, ur = await sb.storage.from('licences').upload(path, up, { contentType: doc.type === 'application/pdf' ? 'application/pdf' : 'image/jpeg' }); if (ur.error) throw ur.error; await rpc('submit_verification', { p_licence: lic, p_council: co, p_doc_path: path }); toast('Sent for review.'); S.me = null; render(); } catch (er) { bv.disabled = false; toast(er.message); } }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && e.target.name === 'b' && e.target.closest('#chatform')) { e.preventDefault(); $('#chatform').requestSubmit(); } if (e.key === 'Escape') closeSheet(); });
  window.addEventListener('hashchange', render);
  sb.auth.getSession().then(function (r) { S.session = r.data.session; sb.auth.onAuthStateChange(function (ev, s) { S.session = s; if (ev === 'SIGNED_OUT') { S.me = null; S.reg = null; } if (ev === 'PASSWORD_RECOVERY') location.hash = '#/reset'; }); finishPayment().then(function () { S.reg = null; render(); }); });
})();
