// ═══════════════════════════════════════════════════════════════════════════
//  CASA HUB — app.js (v1.7)
//  Impegni di casa (urgenza, categorie, ricorrenze, rinvii), energie con la
//  teoria dei cucchiaini, lista della spesa (con negozi e liste da WhatsApp),
//  stanze con icone e ispirazioni da Pinterest
// ═══════════════════════════════════════════════════════════════════════════

// ── Costanti ────────────────────────────────────────────────────────────────
// Tutte le chiavi hanno il prefisso casahub_: su GitHub Pages Study Hub e
// Casa Hub condividono lo stesso localStorage (stesso dominio).
const STORAGE_KEY = 'casahub_data_v1';
// App Android: ponte nativo (null nel browser)
const NATIVE = (typeof window !== 'undefined' && window.CasaHubNative) ? window.CasaHubNative : null;
const APP_KEY = 'casahub_app';

const UI_KEY = 'casahub_ui';
const THEME_KEY = 'casahub_theme';
const SYNC_KEY = 'casahub_sync_url';
const SYNC_STATUS_KEY = 'casahub_sync_status';
// Pastelli caldi: leggibili sia sul cacao (scuro) sia sul burro (chiaro)
const CAT_COLORS = ['#a7bf8f','#8fb4c9','#c3a4d4','#e3a0a8','#d8b98a','#9cbfae','#a9add8','#bba48f'];
const OLD_CAT_COLORS = ['#9ad1ae','#7dd3fc','#c4b5fd','#f9a8d4','#fdba74','#a5b4fc','#99f6e4','#d6d3d1']; // v1.0–1.1
const THEME_COLORS = { dark:'#1c1714', light:'#faf3e8' };
const DOW_SHORT = ['Dom','Lun','Mar','Mer','Gio','Ven','Sab'];
const DOW_FULL = ['Domenica','Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'];
const MONTHS_IT = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
const ISO_DOW_LABELS = { 1:'Lun', 2:'Mar', 3:'Mer', 4:'Gio', 5:'Ven', 6:'Sab', 7:'Dom' };
const URG_LABEL = { 1:'Normale', 2:'Importante', 3:'Urgente' };
const REC_UNITS = ['day','week','month','year'];
const COLLS = ['tasks','taskCats','shopCats','shopItems','days','fixedCosts','settings','rooms','projects','tidy','photos','fridge','fridgeLog','journal','pain','headaches','moves'];
const SECTIONS = ['tasks','tidy','rooms','fridge','shop','diary'];
const TAB_KEYS = ['tidy','rooms','fridge','shop','diary'];          // Impegni resta sempre attiva
const TAB_NAMES = { tidy:'Riordino', rooms:'Stanze', fridge:'Frigo', shop:'Spesa', diary:'Diario' };
const TAB_DESC = { tidy:'15 minuti al giorno, una stanza alla volta', rooms:'Cose da fare, foto e ispirazioni per ogni stanza',
    fridge:'Cosa c’è in frigo e quando scade', shop:'Lista della spesa per reparti e negozi', diary:'Umore e tre cose belle, fibromialgia, cefalee' };
const VIEWS = ['today','day','week','month','list','energy'];
const TASK_COST_MAX = 4, OTHER_COST_MAX = 8;
// Zone dell'inventario (usate anche in normalizeData, quindi definite qui in alto)
const FRIDGE_ZONES = { fridge:'Frigo', freezer:'Freezer', pantry:'Dispensa' };
const DAY_MS = 864e5;

// ── Utility ─────────────────────────────────────────────────────────────────
function $(id){ return document.getElementById(id); }
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function escHtml(s){
    return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
// Argomento sicuro per handler inline: onclick="fn(${jsArg(x)})"
function jsArg(v){ return escHtml(JSON.stringify(String(v))); }
function slug(s){
    return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
function normName(s){ return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }
// Cucchiaini a quarti: 0, 0,25, 0,5 … arrotondati per evitare errori di virgola mobile
function qr(n){ return Math.round((+n || 0) * 4) / 4; }
function normCost(v, min, max){
    if (v === null || v === undefined || v === '') return null;
    const n = +v;
    return isFinite(n) ? clamp(qr(n), min, max) : null;
}
function fmtSp(n){ return String(qr(n)).replace('.', ','); }
function spWord(n){ return qr(n) === 1 ? 'cucchiaino' : 'cucchiaini'; }

function localDateStr(dt){ return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`; }
function todayStr(){ return localDateStr(new Date()); }
function parseLocalDate(iso){ const p = iso.split('-'); return new Date(+p[0], +p[1]-1, +p[2]); }
function isIso(s){
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    return localDateStr(parseLocalDate(s)) === s;
}
function fmtDate(iso){ return iso ? iso.split('-').reverse().join('/') : '—'; }
function shiftDate(s, d){
    const dt = (typeof s === 'string') ? parseLocalDate(s) : new Date(s);
    dt.setDate(dt.getDate() + d);
    return localDateStr(dt);
}
function mondayOf(d){
    const x = new Date(d); x.setHours(0,0,0,0);
    x.setDate(x.getDate() - (isoDow(x) - 1));
    return x;
}
function isoDow(dt){ return dt.getDay() === 0 ? 7 : dt.getDay(); }
function daysBetween(a, b){ return Math.round((parseLocalDate(b) - parseLocalDate(a)) / DAY_MS); }
// "oggi", "domani", "ieri", altrimenti "ven 6/11"
function fmtRel(iso){
    if (!iso) return 'senza data';
    const diff = daysBetween(todayStr(), iso);
    if (diff === 0) return 'oggi';
    if (diff === 1) return 'domani';
    if (diff === -1) return 'ieri';
    const d = parseLocalDate(iso);
    const base = `${DOW_SHORT[d.getDay()].toLowerCase()} ${d.getDate()}/${d.getMonth()+1}`;
    return d.getFullYear() === new Date().getFullYear() ? base : `${base}/${String(d.getFullYear()).slice(2)}`;
}
function parseTimeInput(str){
    const mt = String(str || '').trim().match(/^(\d{1,2})[:.](\d{2})/);
    if (!mt) return null;
    const h = +mt[1], mi = +mt[2];
    if (h > 23 || mi > 59) return null;
    return `${String(h).padStart(2,'0')}:${String(mi).padStart(2,'0')}`;
}

// ── Dati predefiniti (ID fissi: due dispositivi nuovi non creano doppioni) ──
const DEFAULT_TASK_CATS = [
    ['pulizie', 'Pulizie', ['Cucina','Bagno','Camere','Pavimenti','Vetri']],
    ['bucato', 'Bucato', ['Lavatrici','Stiro','Cambio lenzuola']],
    ['cucina', 'Cucina e pasti', ['Pasti','Frigo e dispensa']],
    ['pratiche', 'Bollette e pratiche', ['Bollette','Documenti','Appuntamenti']],
    ['manutenzione', 'Manutenzione', []],
    ['piante', 'Piante e animali', []],
    ['altro', 'Altro', []],
];
// Costo predefinito in cucchiaini: per categoria e, dove cambia, per sottocategoria
const DEFAULT_CAT_COST = { d_tc_pulizie:2, d_tc_bucato:1, d_tc_cucina:2, d_tc_pratiche:1, d_tc_manutenzione:2, d_tc_piante:1, d_tc_altro:2 };
const DEFAULT_SUB_COST = { d_ts_pulizie_bagno:3, d_ts_pulizie_pavimenti:3, d_ts_pulizie_vetri:3, d_ts_bucato_stiro:2,
    d_ts_bucato_cambio_lenzuola:2, d_ts_pratiche_appuntamenti:2 };
// Spese fisse predefinite: [chiave, nome, cucchiaini, giorni ISO (vuoto = tutti)]
const DEFAULT_FIXED = [
    ['igiene', 'Igiene personale', 1, []],
    ['pasti', 'Preparare e mangiare i pasti', 1, []],
    ['lezioni', 'Lezioni', 3, [1,2,3,4,5]],
];
function defaultSettings(){ return { id:'main', spoons:true, max:12, reserve:1, debt:true, calib:true, tidyMin:15, tidyCost:1, tidyDaily:true,
    fridgeRemind:false, fridgeDays:1, fridgeHour:8, fridgeChannel:'calendar', _mod:1 }; }
const DEFAULT_ROOMS = ['Cucina','Bagno','Soggiorno','Camera da letto','Ingresso'];
function defaultRooms(){ return DEFAULT_ROOMS.map((name, i) => ({ id:'d_rm_' + slug(name), name, order:i, _mod:1 })); }
function defaultFixed(){ return DEFAULT_FIXED.map(([k, name, cost, days]) => ({ id:'d_fx_' + k, name, cost, days:[...days], _mod:1 })); }
const DEFAULT_SHOP = [
    ['frutta', 'Frutta e verdura', ['Banane','Mele','Pere','Arance','Limoni','Insalata','Pomodori','Zucchine','Carote','Patate','Cipolle','Aglio']],
    ['pane', 'Pane, pasta e cereali', ['Pane','Pasta','Riso','Farina','Biscotti','Fette biscottate','Cereali']],
    ['latticini', 'Latticini e uova', ['Latte','Yogurt','Burro','Mozzarella','Parmigiano','Uova']],
    ['carne', 'Carne e pesce', ['Pollo','Carne macinata','Prosciutto cotto','Salmone']],
    ['dispensa', 'Dispensa', ["Olio d'oliva",'Passata di pomodoro','Legumi','Tonno in scatola','Sale','Zucchero','Caffè','Tè']],
    ['surgelati', 'Surgelati', ['Verdure surgelate','Pesce surgelato']],
    ['bevande', 'Bevande', ['Acqua','Succhi di frutta']],
    ['pulizia', 'Casa e pulizia', ['Detersivo piatti','Detersivo lavatrice','Carta igienica','Carta da cucina','Sacchi spazzatura','Spugne']],
    ['igiene', 'Igiene personale', ['Shampoo','Bagnoschiuma','Dentifricio','Deodorante']],
];
// Negozi della spesa: salvati dentro le impostazioni (record 'main'), così anche
// una versione vecchia dell'app su un altro dispositivo li conserva in sync.
const DEFAULT_SHOPS = [['super', 'Supermercato'], ['farmacia', 'Farmacia'], ['casalinghi', 'Casalinghi']];
function defaultShops(){ return DEFAULT_SHOPS.map(([k, name], i) => ({ id:'d_shop_' + k, name, color:CAT_COLORS[(i * 3) % CAT_COLORS.length], order:i })); }

// Icone delle stanze: tratto morbido come le icone della barra in basso.
// Ogni icona ha il suo pastello (indice in CAT_COLORS).
const ROOM_ICONS = {
    house:{ n:'Casa', c:4, p:'<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>' },
    pot:{ n:'Cucina', c:4, p:'<path d="M5 10.5h14v5.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M2.8 11.5H5M19 11.5h2.2"/><path d="M9 7.6c-.6-.9.6-1.6 0-2.6M12 7.6c-.6-.9.6-1.6 0-2.6M15 7.6c-.6-.9.6-1.6 0-2.6"/>' },
    bath:{ n:'Bagno', c:1, p:'<path d="M3 12h18v1.5a5.5 5.5 0 0 1-5.5 5.5h-7A5.5 5.5 0 0 1 3 13.5z"/><path d="M6 12V6.2a2.2 2.2 0 0 1 4.2-.9"/><path d="M9 6.5h2.6"/><path d="M7 19l-1.2 1.8M17 19l1.2 1.8"/>' },
    sofa:{ n:'Soggiorno', c:3, p:'<path d="M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11"/><path d="M3 18v-5a2 2 0 0 1 4 0v1.5h10V13a2 2 0 0 1 4 0v5z"/><path d="M5.5 18v1.8M18.5 18v1.8"/>' },
    bed:{ n:'Camera', c:6, p:'<path d="M3 6v13.5M21 13.5v6"/><path d="M3 16.5h18v-3a2.5 2.5 0 0 0-2.5-2.5H10v5.5"/><path d="M5 13.4a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0"/>' },
    teddy:{ n:'Cameretta', c:2, p:'<circle cx="12" cy="13.5" r="6"/><circle cx="6.8" cy="7.6" r="2.2"/><circle cx="17.2" cy="7.6" r="2.2"/><path d="M10.6 15.6c.8.7 2 .7 2.8 0"/><path d="M9.7 12.2h.01M14.3 12.2h.01" stroke-width="2.4"/>' },
    door:{ n:'Ingresso', c:0, p:'<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21"/><path d="M3.5 21h17"/><path d="M14.6 12.5h.01" stroke-width="2.6"/>' },
    desk:{ n:'Studio', c:1, p:'<path d="M3 14h18M5 14v6.5M19 14v6.5"/><rect x="7" y="4" width="10" height="7" rx="1.2"/><path d="M12 11v3"/>' },
    plant:{ n:'Balcone', c:0, p:'<path d="M7 14h10l-1.3 6a1.2 1.2 0 0 1-1.2 1H9.5a1.2 1.2 0 0 1-1.2-1z"/><path d="M12 14V8.5"/><path d="M12 10.5C8.6 10.5 7 8.6 7 5.5c3.4 0 5 1.9 5 5z"/><path d="M12 9.5c0-2.9 1.5-4.5 4.6-4.5 0 2.9-1.6 4.5-4.6 4.5z"/>' },
    washer:{ n:'Lavanderia', c:5, p:'<rect x="4.5" y="3" width="15" height="18" rx="2.5"/><path d="M4.5 7.5h15M7.5 5.3h2"/><circle cx="12" cy="14" r="4"/><path d="M9.8 14.6c1.3-.9 3-.9 4.4 0"/>' },
    table:{ n:'Sala da pranzo', c:4, p:'<circle cx="12" cy="12.5" r="5"/><circle cx="12" cy="12.5" r="2.4"/><path d="M3.5 4.5v4a1.5 1.5 0 0 0 3 0v-4M5 10v9.5"/><path d="M20.5 4.5c-1.6 0-2.6 2-2.6 4.6v2.9h2.6v7.5"/>' },
    wardrobe:{ n:'Armadio', c:7, p:'<rect x="5" y="3" width="14" height="17" rx="1.5"/><path d="M12 3v17M10 10.5v2M14 10.5v2M6.5 20v1.5M17.5 20v1.5"/>' },
    books:{ n:'Libreria', c:2, p:'<path d="M5 4h3v16H5zM9.5 6h3v14h-3z"/><path d="M14.3 6.4l2.9-.8 3.4 13.6-2.9.8z"/><path d="M3 20h18"/>' },
    tv:{ n:'TV', c:6, p:'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8.5 21h7M12 17v4"/>' },
    broom:{ n:'Ripostiglio', c:7, p:'<path d="M17.5 2.5l-5.2 8.6"/><path d="M10.4 10l4.2 2.5-1.2 2.4c-1.3 2.4-3.6 4.4-7.4 5.6.3-3.4 1.7-6.6 4.4-10.5z"/><path d="M8.6 15.4l2.2 1.3"/>' },
    box:{ n:'Cantina', c:7, p:'<path d="M4 8l8-4 8 4v9l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v9"/>' },
    stairs:{ n:'Scale', c:5, p:'<path d="M3.5 20.5h4.5v-4h4v-4h4v-4h4.5"/><path d="M20.5 4v4.5"/>' },
    car:{ n:'Garage', c:1, p:'<path d="M5.2 11l1.4-3.9A1.6 1.6 0 0 1 8.1 6h7.8a1.6 1.6 0 0 1 1.5 1.1l1.4 3.9"/><rect x="3.5" y="11" width="17" height="6.5" rx="2.2"/><path d="M6 17.5v2M18 17.5v2"/><path d="M7.2 14.2h.01M16.8 14.2h.01" stroke-width="2.6"/>' },
    paw:{ n:'Animali', c:3, p:'<path d="M12 12.3c2.4 0 4.6 2.6 4.6 4.8 0 1.6-1.3 2.4-2.6 2.4-.9 0-1.3-.4-2-.4s-1.1.4-2 .4c-1.3 0-2.6-.8-2.6-2.4 0-2.2 2.2-4.8 4.6-4.8z"/><circle cx="6.6" cy="10.4" r="1.7"/><circle cx="9.9" cy="6.4" r="1.7"/><circle cx="14.1" cy="6.4" r="1.7"/><circle cx="17.4" cy="10.4" r="1.7"/>' },
    heart:{ n:'Angolo relax', c:3, p:'<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>' },
};
// Icona proposta in base al nome, finché non ne scegli una tu
const ROOM_ICON_GUESS = [
    [/camerett|bimb|bambin|neonat|nursery/, 'teddy'], [/cucin|cottura|kitchen/, 'pot'], [/bagn|toilet|\bwc\b|servizi|lavand(ino)?$/, 'bath'],
    [/pranzo|tinello|tavolo/, 'table'], [/soggiorn|salott|living|\bsala\b|divano/, 'sofa'], [/camer|letto|matrimonial|notte/, 'bed'],
    [/ingress|corridoi|entrata|androne/, 'door'], [/studio|ufficio|scrivani/, 'desk'], [/balcon|terrazz|giardin|veranda|orto|piante/, 'plant'],
    [/lavanderi|bucato|lavatric/, 'washer'], [/armadi|cabina|guardarob/, 'wardrobe'], [/librer|bibliot|libri/, 'books'],
    [/ripostigl|sgabuzzin|pulizi/, 'broom'], [/garage|\bbox\b|auto|moto/, 'car'], [/cantin|soffitt|mansard|deposit|scatol|trasloc/, 'box'],
    [/scal/, 'stairs'], [/\btv\b|tavern|cinema/, 'tv'], [/animal|\bcane\b|gatt|cuccia|lettiera/, 'paw'], [/relax|lettura|angolo/, 'heart'],
];
function guessRoomIcon(name){
    const n = normName(name);
    const hit = ROOM_ICON_GUESS.find(([re]) => re.test(n));
    return hit ? hit[1] : 'house';
}
function roomIconKey(r){ return r && ROOM_ICONS[r.icon] ? r.icon : guessRoomIcon(r ? r.name : ''); }
function roomIconSvg(key, cls){
    const ic = ROOM_ICONS[key] || ROOM_ICONS.house;
    return `<span class="ricon ${cls || ''}" style="--ic:${CAT_COLORS[ic.c % CAT_COLORS.length]}"><svg viewBox="0 0 24 24" aria-hidden="true">${ic.p}</svg></span>`;
}
function roomIconHtml(r, cls){ return roomIconSvg(roomIconKey(r), cls); }

// ── Diario: costanti (qui in alto perché servono già al caricamento dei dati) ──
const MOODS = [
    { v:1, e:'😞', l:'Molto giù' }, { v:2, e:'🙁', l:'Giù' }, { v:3, e:'😐', l:'Così così' },
    { v:4, e:'🙂', l:'Bene' }, { v:5, e:'😄', l:'Molto bene' }];
const MOOD_COLOR = { 1:'#c98299', 2:'#d9a08a', 3:'#d8c08a', 4:'#b3c98f', 5:'#8fc3a3' };
const FEELINGS = ['Serena','Grata','Contenta','Carica','Affettuosa','Orgogliosa','Stanca','Ansiosa','Triste','Irritabile','Sopraffatta','Sola','Annoiata'];
const GOOD_PH = ['Es. il primo caffè in silenzio', 'Es. un messaggio che mi ha fatto ridere', 'Es. sono uscita a prendere un po’ di sole'];
const STIFF_OPTS = ['Nessuna', 'Meno di 30 min', '30–60 min', 'Più di un’ora'];
const FOG_OPTS = ['Assente', 'Lieve', 'Moderata', 'Forte'];
const SLEEP_OPTS = ['Ristoratore', 'Così così', 'Non ristoratore'];
const HEAD_INT = { 1:'Lieve', 2:'Moderata', 3:'Forte' };
const HEAD_INT_COLOR = { 1:'#d8c08a', 2:'#e3a070', 3:'#d9657f' };
const HEAD_ACT = ['Ho fatto tutto', 'Ho dovuto rallentare', 'Ho dovuto fermarmi'];
const DOSE_EFFECT = { ok:'Ha funzionato', part:'Un po’', no:'Niente' };
// Voci predefinite delle liste a scelta multipla (si possono nascondere o aggiungere)
const DIARY_LISTS = {
    fibroAreas:   { t:'Fibro: dove fa male', items:['Collo','Spalle','Schiena alta','Zona lombare','Braccia','Mani e polsi','Petto','Anche','Glutei','Gambe','Ginocchia','Piedi','Mascella','Testa'] },
    fibroTriggers:{ t:'Fibro: possibili fattori', items:['Freddo o umidità','Cambio di tempo','Stress','Sforzo fisico','Poco sonno','Troppo ferma','Ciclo','Malanno','Viaggio'] },
    fibroHelps:   { t:'Fibro: cosa ha aiutato', items:['Calore','Riposo','Stretching','Camminata','Doccia calda','Massaggio','Respiro o meditazione','Dosare le energie'] },
    headWhere:    { t:'Cefalea: dove', items:['Tutta la testa','Fronte','Tempie','Dietro gli occhi','Nuca','Lato sinistro','Lato destro','A fascia'] },
    headKind:     { t:'Cefalea: com’è il dolore', items:['Pulsante','Pressione o peso','Trafittivo','Bruciore'] },
    headSymptoms: { t:'Cefalea: sintomi', items:['Nausea','Vomito','Fastidio alla luce','Fastidio ai rumori','Fastidio agli odori','Aura (luci, zig-zag)','Peggiora muovendomi','Vertigini','Collo contratto','Lacrimazione o naso chiuso'] },
    headTriggers: { t:'Cefalea: possibili fattori', items:['Stress','Poco sonno','Troppo sonno','Pasto saltato','Poca acqua','Ciclo','Schermi','Luce forte','Odori forti','Alcol','Caffeina','Cambio di tempo','Postura','Fine di un periodo di stress'] },
    meds:         { t:'Farmaci', items:[] },
};

function emptyData(){ return { v:1, tasks:[], taskCats:[], shopCats:[], shopItems:[], days:[], fixedCosts:[], settings:[], rooms:[], projects:[], tidy:[], fridge:[], fridgeLog:[], photos:[], journal:[], pain:[], headaches:[], moves:[], deleted:{}, lastModified:0 }; }
function seedDefaults(d){
    d.taskCats = DEFAULT_TASK_CATS.map(([k, name, subs], i) => ({
        id:'d_tc_' + k, name, color:CAT_COLORS[i % CAT_COLORS.length], order:i,
        subs:subs.map(s => ({ id:`d_ts_${k}_${slug(s)}`, name:s })), _mod:1 }));
    d.shopCats = DEFAULT_SHOP.map(([k, name], i) => ({ id:'d_sc_' + k, name, order:i, _mod:1 }));
    d.shopItems = [];
    DEFAULT_SHOP.forEach(([k, , items]) => items.forEach(n => d.shopItems.push({
        id:`d_si_${k}_${slug(n)}`, catId:'d_sc_' + k, name:n, need:false, qty:'', _mod:1 })));
    d.fixedCosts = defaultFixed();
    d.settings = [defaultSettings()];
    d.rooms = defaultRooms();
    return d;
}

// ── Caricamento e normalizzazione ───────────────────────────────────────────
function normRec(r){
    if (!r || typeof r !== 'object' || !REC_UNITS.includes(r.unit)) return null;
    const days = Array.isArray(r.days) ? [...new Set(r.days.map(Number).filter(n => n >= 1 && n <= 7))].sort((a, b) => a - b) : [];
    return { unit:r.unit, every:clamp(parseInt(r.every, 10) || 1, 1, 99),
        days:(r.unit === 'week' && !r.fromDone) ? days : [], fromDone:!!r.fromDone };
}
function normalizeData(d){
    const base = emptyData();
    if (!d || typeof d !== 'object') d = {};
    // Dati della v1.0 (senza energie): aggiunge le spese fisse predefinite una volta sola
    const migrateFixed = d.fixedCosts === undefined;
    const migrateRooms = d.rooms === undefined; // dati precedenti alla v1.3
    for (const k in base) if (d[k] === undefined) d[k] = base[k];
    if (!d.deleted || typeof d.deleted !== 'object') d.deleted = {};
    COLLS.forEach(c => {
        if (!Array.isArray(d[c])) d[c] = [];
        const seen = new Set();
        d[c] = d[c].filter(r => {
            if (!r || typeof r !== 'object') return false;
            if (!r.id) r.id = uid();
            r.id = String(r.id);
            if (seen.has(r.id)) return false;
            seen.add(r.id);
            if (typeof r._mod !== 'number') r._mod = 0;
            return true;
        });
    });
    d.tasks.forEach(t => {
        t.title = String(t.title || '').trim() || 'Senza titolo';
        t.urg = [1, 2, 3].includes(+t.urg) ? +t.urg : 1;
        t.catId = t.catId ? String(t.catId) : null;
        t.subId = t.subId ? String(t.subId) : null;
        t.date = isIso(t.date) ? t.date : null;
        t.time = parseTimeInput(t.time);
        t.notes = typeof t.notes === 'string' ? t.notes : '';
        t.rec = normRec(t.rec);
        if (t.rec && !t.date) t.date = todayStr();
        t.sched = isIso(t.sched) ? t.sched : t.date;
        t.anchor = isIso(t.anchor) ? t.anchor : t.sched;
        t.postponed = Math.max(0, parseInt(t.postponed, 10) || 0);
        t.log = Array.isArray(t.log) ? t.log.filter(isIso).slice(0, 20) : [];
        t.done = !!t.done && !t.rec;
        t.doneAt = isIso(t.doneAt) ? t.doneAt : null;
        t.cost = normCost(t.cost, 0, TASK_COST_MAX); // null = predefinito della categoria; 0 = non costa energie
        t.projectId = t.projectId ? String(t.projectId) : null;
        t.roomId = t.roomId ? String(t.roomId) : null;
        t.order = typeof t.order === 'number' ? t.order : (t.created || 0);
    });
    d.taskCats.forEach((c, i) => {
        c.name = String(c.name || '').trim() || 'Categoria';
        if (!c.color) c.color = CAT_COLORS[i % CAT_COLORS.length];
        const oldIdx = OLD_CAT_COLORS.indexOf(String(c.color).toLowerCase());
        if (oldIdx >= 0) c.color = CAT_COLORS[oldIdx]; // nuova palette, stessa posizione
        if (typeof c.order !== 'number') c.order = i;
        const cc = normCost(c.cost, 0, TASK_COST_MAX);
        c.cost = cc === null ? (DEFAULT_CAT_COST[c.id] || 2) : cc;
        c.subs = Array.isArray(c.subs) ? c.subs.filter(s => s && s.name).map(s => {
            const id = String(s.id || uid());
            let cost = s.cost === undefined ? (DEFAULT_SUB_COST[id] || null) : s.cost;
            cost = normCost(cost, 0, TASK_COST_MAX); // null = come la categoria
            return { id, name:String(s.name), cost };
        }) : [];
    });
    d.shopCats.forEach((c, i) => {
        c.name = String(c.name || '').trim() || 'Reparto';
        if (typeof c.order !== 'number') c.order = i;
    });
    d.shopItems.forEach(it => {
        it.name = String(it.name || '').trim() || 'Prodotto';
        it.need = !!it.need;
        it.qty = typeof it.qty === 'string' ? it.qty : '';
        it.catId = it.catId ? String(it.catId) : null;
        it.shops = Array.isArray(it.shops) ? [...new Set(it.shops.filter(Boolean).map(String))] : [];
    });
    // ── Energie ──
    if (migrateFixed && !d.fixedCosts.length) d.fixedCosts = defaultFixed();
    d.fixedCosts.forEach(f => {
        f.name = String(f.name || '').trim() || 'Spesa fissa';
        f.cost = normCost(f.cost, 0.25, OTHER_COST_MAX) ?? 1;
        f.days = Array.isArray(f.days) ? [...new Set(f.days.map(Number).filter(n => n >= 1 && n <= 7))].sort((a, b) => a - b) : [];
    });
    if (!d.settings.some(s => s.id === 'main')) d.settings.push(defaultSettings());
    d.settings = d.settings.filter(s => s.id === 'main');
    const st = d.settings[0];
    st.max = clamp(parseInt(st.max, 10) || 12, 4, 40);
    st.reserve = clamp(parseInt(st.reserve, 10) || 0, 0, 10);
    st.debt = st.debt !== false;
    st.calib = st.calib !== false;
    st.tidyMin = clamp(parseInt(st.tidyMin, 10) || 15, 5, 60);
    st.tidyCost = normCost(st.tidyCost, 0, TASK_COST_MAX) ?? 1;
    st.tidyDaily = st.tidyDaily !== false;
    st.spoons = st.spoons !== false;                 // teoria dei cucchiaini attiva (disattivabile)
    st.fridgeRemind = !!st.fridgeRemind;             // promemoria scadenze tramite lo script Google
    st.fridgeDays = st.fridgeDays === undefined ? 1 : clamp(parseInt(st.fridgeDays, 10) || 0, 0, 7); // giorni di anticipo
    st.fridgeHour = clamp(parseInt(st.fridgeHour, 10) || 8, 5, 22);
    st.fridgeChannel = ['calendar','email','both'].includes(st.fridgeChannel) ? st.fridgeChannel : 'calendar';
    // Negozi (v1.6): [{ id, name, color, order }] + negozio principale
    if (!Array.isArray(st.shops)) st.shops = defaultShops();
    const seenShop = new Set();
    st.shops = st.shops.filter(x => x && x.id && !seenShop.has(String(x.id)) && seenShop.add(String(x.id))).map((x, i) => ({
        id:String(x.id), name:String(x.name || '').trim().slice(0, 40) || 'Negozio',
        color:/^#[0-9a-f]{6}$/i.test(x.color) ? x.color : CAT_COLORS[i % CAT_COLORS.length],
        order:typeof x.order === 'number' ? x.order : i }));
    normDiarySettings(st);                           // diari (v1.7)
    const tb = (st.tabs && typeof st.tabs === 'object') ? st.tabs : {};   // schede attive (v1.7)
    st.tabs = {}; TAB_KEYS.forEach(k => { st.tabs[k] = tb[k] !== false; });
    if (!st.shops.some(x => x.id === st.mainShop)) st.mainShop = st.shops.length ? [...st.shops].sort((a, b) => a.order - b.order)[0].id : null;
    // ── Frigo ──
    d.fridge = d.fridge.filter(x => x && x.name);
    d.fridge.forEach(x => {
        x.name = String(x.name).trim() || 'Prodotto';
        x.qty = typeof x.qty === 'string' ? x.qty : '';
        x.zone = FRIDGE_ZONES[x.zone] ? x.zone : 'fridge';
        x.expiry = isIso(x.expiry) ? x.expiry : null;
        x.openedAt = isIso(x.openedAt) ? x.openedAt : null;
        x.openDays = x.openedAt ? clamp(parseInt(x.openDays, 10) || 3, 1, 60) : null;
        x.added = isIso(x.added) ? x.added : todayStr();
    });
    d.fridgeLog = d.fridgeLog.filter(x => x && x.name && isIso(x.date));
    d.fridgeLog.forEach(x => {
        x.outcome = x.outcome === 'wasted' ? 'wasted' : 'eaten';
        x.days = (typeof x.days === 'number' && x.days >= 0) ? Math.round(x.days) : null;
    });
    // ── Stanze, progetti, riordino ──
    if (migrateRooms && !d.rooms.length) d.rooms = defaultRooms();
    // v1.4: i Progetti diventano liste delle Stanze. ID fissi e _mod:1, così ogni
    // dispositivo fa la stessa conversione senza creare doppioni in sync.
    d.tasks.forEach(t => {
        if (!t.projectId || t.roomId) return;
        const pj = d.projects.find(x => x.id === t.projectId);
        if (pj && pj.roomId && d.rooms.some(r => r.id === pj.roomId)) t.roomId = pj.roomId;
        else if (pj) {
            const rid = 'pr_' + pj.id;
            if (!d.rooms.some(r => r.id === rid)) d.rooms.push({ id:rid, name:pj.name, order:d.rooms.length, notes:pj.goal || '', _mod:1 });
            t.roomId = rid;
        }
        t.projectId = null;
    });
    d.projects.forEach(pj => {
        const r = pj.roomId && d.rooms.find(x => x.id === pj.roomId);
        if (r && pj.goal && !r.notes && !pj.goalMoved) { r.notes = pj.goal; pj.goalMoved = true; }
    });
    d.rooms.forEach((r, i) => {
        r.name = String(r.name || '').trim() || 'Stanza';
        if (typeof r.order !== 'number') r.order = i;
        r.notes = typeof r.notes === 'string' ? r.notes : '';
        r.icon = ROOM_ICONS[r.icon] ? r.icon : null;   // null = proposta dal nome
        r.pins = Array.isArray(r.pins) ? r.pins.filter(x => x && typeof x.url === 'string' && /^https:\/\/[^\s]+$/i.test(x.url))
            .map(x => ({ id:String(x.id || uid()), url:x.url.slice(0, 600), title:String(x.title || '').slice(0, 80) })) : [];
    });
    const roomIds = new Set(d.rooms.map(r => r.id));
    d.photos = d.photos.filter(ph => ph.roomId && roomIds.has(String(ph.roomId)));
    const hex = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffd54a';
    const num = (v, def) => { const n = +v; return isFinite(n) ? n : def; };
    d.photos.forEach(ph => {
        ph.roomId = String(ph.roomId);
        ph.kind = ['now','goal','idea'].includes(ph.kind) ? ph.kind : 'now';
        ph.caption = String(ph.caption || '').slice(0, 120);
        ph.w = clamp(parseInt(ph.w, 10) || 1200, 1, 5000);
        ph.h = clamp(parseInt(ph.h, 10) || 900, 1, 5000);
        ph.driveId = ph.driveId ? String(ph.driveId) : null;
        ph.created = num(ph.created, 0);
        ph.strokes = Array.isArray(ph.strokes) ? ph.strokes.filter(x => x && Array.isArray(x.pts) && x.pts.length)
            .map(x => ({ c:hex(x.c), w:clamp(num(x.w, 4), 0.2, 200), pts:x.pts.filter(q => Array.isArray(q) && q.length >= 2).map(q => [num(q[0], 0), num(q[1], 0)]) }))
            .filter(x => x.pts.length) : [];
        ph.texts = Array.isArray(ph.texts) ? ph.texts.filter(x => x && x.t).map(x => ({ x:num(x.x, 0), y:num(x.y, 0), t:String(x.t).slice(0, 80), c:hex(x.c), fs:clamp(num(x.fs, 40), 2, 600) })) : [];
    });
    d.projects.forEach((p, i) => {
        p.name = String(p.name || '').trim() || 'Progetto';
        p.roomId = p.roomId ? String(p.roomId) : null;
        p.goal = typeof p.goal === 'string' ? p.goal : '';
        p.status = ['active','paused','done'].includes(p.status) ? p.status : 'active';
        if (typeof p.order !== 'number') p.order = i;
        p.doneAt = isIso(p.doneAt) ? p.doneAt : null;
    });
    d.tidy = d.tidy.filter(x => isIso(x.date));
    d.tidy.forEach(x => {
        x.roomId = x.roomId ? String(x.roomId) : null;
        x.roomName = String(x.roomName || '');
        x.minutes = clamp(parseInt(x.minutes, 10) || 1, 1, 180);
        x.cost = normCost(x.cost, 0, OTHER_COST_MAX) ?? 0;
    });
    d.days = d.days.filter(x => isIso(x.id));
    const lvl = v => (v === null || v === undefined || v === '') ? null : clamp(parseInt(v, 10) || 0, 0, 3);
    d.days.forEach(x => {
        x.sleep = lvl(x.sleep); x.body = lvl(x.body); x.mind = lvl(x.mind);
        x.spoons = (typeof x.spoons === 'number' && x.spoons >= 0) ? Math.round(x.spoons) : null;
        x.debt = Math.max(0, parseInt(x.debt, 10) || 0);
        x.extras = Array.isArray(x.extras) ? x.extras.filter(e => e && e.name).map(e => ({ id:String(e.id || uid()), name:String(e.name), cost:normCost(e.cost, 0.25, OTHER_COST_MAX) ?? 1 })) : [];
        x.done = Array.isArray(x.done) ? x.done.filter(e => e && e.title).map(e => ({ ts:Number(e.ts) || 0, taskId:String(e.taskId || ''), title:String(e.title), cost:normCost(e.cost, 0, OTHER_COST_MAX) ?? 0 })) : [];
        x.skipFixed = Array.isArray(x.skipFixed) ? x.skipFixed.map(String) : [];
    });
    normDiary(d);
    normMoves(d);
    return d;
}
let _loadError = false;
function loadData(){
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedDefaults(emptyData());
    try { return JSON.parse(raw); }
    catch (e) {
        try { localStorage.setItem(STORAGE_KEY + '_corrupt_' + Date.now(), raw); } catch (_) {}
        _loadError = true;
        return emptyData();
    }
}
let data = normalizeData(loadData());

function loadUi(){
    let u = {};
    try { u = JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch (_) {}
    return {
        section: u.section === 'projects' ? 'rooms' : SECTIONS.includes(u.section) ? u.section : 'tasks',
        view: VIEWS.includes(u.view) ? u.view : 'today',
        shopFilter: u.shopFilter === 'need' ? 'need' : 'all',
        shopId: typeof u.shopId === 'string' ? u.shopId : null,   // negozio scelto nel filtro (null = tutti)
        pinPreview: u.pinPreview !== false,
        collapsed: (u.collapsed && typeof u.collapsed === 'object') ? u.collapsed : {},
        showDone: !!u.showDone,
        lastShopCat: u.lastShopCat || null,
        checkinSkip: u.checkinSkip || null,
        roomId: u.roomId || null,
        photoFilter: ['all','now','goal','idea'].includes(u.photoFilter) ? u.photoFilter : 'all',
        tourSeen: !!u.tourSeen,
        fridgeZone: u.fridgeZone || 'all',
        penColor: u.penColor || null, penSize: [1, 2, 4].includes(u.penSize) ? u.penSize : 2, penOnly: !!u.penOnly,
        showDoneProjects: !!u.showDoneProjects,
        tidyRoom: u.tidyRoom || null,
        timer: (u.timer && typeof u.timer === 'object' && u.timer.total) ? u.timer : null,
        diaryTab: ['mood','fibro','move','head','trend'].includes(u.diaryTab) ? u.diaryTab : 'mood',
    };
}
let ui = loadUi();
function saveUi(){ try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (_) {} }

let weekOffset = 0, selectedDayOffset = null, monthOffset = 0;

// ── Salvataggio: timestamp PER RECORD (base del merge di sync) ─────────────
// Ogni impegno, categoria, reparto e prodotto ha il suo _mod: in sync vince la
// versione più recente di ciascun elemento, non dell'intero database.
let _sig = {};
function recSig(r){ const { _mod, ...rest } = r; return JSON.stringify(rest); }
function snapshotSigs(){
    _sig = {};
    COLLS.forEach(c => data[c].forEach(r => { _sig[c + ':' + r.id] = recSig(r); }));
}
function persist(){
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (e) { showToast('⚠ Memoria piena: esporta un backup'); }
}
function save(){
    const now = Date.now();
    let changed = false;
    const seen = new Set();
    COLLS.forEach(c => data[c].forEach(r => {
        const k = c + ':' + r.id, sg = recSig(r);
        seen.add(k);
        if (_sig[k] !== sg) { r._mod = now; _sig[k] = sg; changed = true; delete data.deleted[k]; }
    }));
    Object.keys(_sig).forEach(k => {
        if (!seen.has(k)) { delete _sig[k]; data.deleted[k] = now; changed = true; }
    });
    if (changed) { data.lastModified = now; scheduleAutoSync(); }
    persist();
    updateBadges();
    nativePush();
}
snapshotSigs();

// ── Toast & modali ──────────────────────────────────────────────────────────
let _toastTimer = null;
function showToast(msg, action){
    const x = $('toast');
    if (!x) return;
    x.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = msg;
    x.appendChild(span);
    if (action) {
        const b = document.createElement('button');
        b.className = 'toast-action';
        b.textContent = action.label;
        b.onclick = () => { x.className = ''; clearTimeout(_toastTimer); action.fn(); };
        x.appendChild(b);
    }
    x.className = '';
    void x.offsetWidth; // riavvia l'animazione
    x.className = action ? 'show long' : 'show';
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => { x.className = ''; }, action ? 5300 : 3300);
}
function openModal(id){
    const m = $(id);
    m.classList.remove('hidden');
    const first = m.querySelector('input[type="text"]');
    if (first && window.matchMedia('(hover:hover)').matches) setTimeout(() => first.focus(), 30);
}
function closeModal(id){
    $(id).classList.add('hidden');
    flushPendingRender();
}
function anyModalOpen(){ return !!document.querySelector('.modal-overlay:not(.hidden)') || (typeof vw !== 'undefined' && !!vw); }
function confirmDialog(opts, onOk){
    const { title = 'Eliminare?', msg = 'Questa azione non è reversibile.', ok = 'Elimina', danger = true } = opts || {};
    const t = $('confirmTitle');
    t.textContent = title;
    t.style.color = danger ? 'var(--danger)' : 'var(--accent)';
    $('confirmMsg').textContent = msg;
    const btn = $('confirmOkBtn');
    btn.textContent = ok;
    btn.className = 'btn ' + (danger ? 'btn-danger-solid' : 'btn-primary');
    btn.onclick = () => { closeModal('modalConfirm'); onOk(); };
    openModal('modalConfirm');
}

// ── Render "sicuro": non distruggere ciò che l'utente sta scrivendo ─────────
let _pendingRender = false, _renderDay = todayStr();
function isTyping(){
    const a = document.activeElement;
    if (!a) return false;
    return a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !['checkbox','file','button'].includes(a.type));
}
function renderWhenIdle(){
    if (isTyping() || anyModalOpen()) { _pendingRender = true; return; }
    render();
}
function flushPendingRender(){
    setTimeout(() => {
        if (_pendingRender && !isTyping() && !anyModalOpen()) { _pendingRender = false; render(); }
    }, 60);
}

// ── Tema ────────────────────────────────────────────────────────────────────
function applyThemeIcon(){
    const light = document.body.classList.contains('light');
    const b = $('themeBtn');
    if (b) { b.textContent = light ? '☀' : '☾'; b.title = light ? 'Passa al tema sera' : 'Passa al tema giorno'; }
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', light ? THEME_COLORS.light : THEME_COLORS.dark);
    if (NATIVE) { try { NATIVE.setBars(light); } catch (_) {} }
}
function toggleTheme(){
    document.body.classList.toggle('light');
    localStorage.setItem(THEME_KEY, document.body.classList.contains('light') ? 'light' : 'dark');
    applyThemeIcon();
}

// ── Navigazione ─────────────────────────────────────────────────────────────
// Schede attivabili dalla rotellina ⚙ (Impegni sempre attiva)
function tabOn(k){
    if (k === 'tasks') return true;
    const st = data.settings[0];
    if (st && st.tabs && st.tabs[k] === false) return false;
    return k === 'diary' ? diaryAny() : true;
}
function setTab(k, on){
    settings().tabs[k] = !!on;
    save(); renderSettings(); render();
    showToast(on ? `${TAB_NAMES[k]} attiva` : `${TAB_NAMES[k]} nascosta: i dati restano`);
}
function setSection(s){
    flushDiarySave();
    if (!tabOn(s)) s = 'tasks';
    if (s === 'rooms' && ui.section === 'rooms') ui.roomId = null; // secondo tocco: torna all'elenco
    ui.section = s; saveUi();
    window.scrollTo(0, 0);
    render();
}
function setView(v){
    const fromOtherSection = ui.section !== 'tasks';
    ui.view = v; ui.section = 'tasks'; saveUi();
    weekOffset = 0; selectedDayOffset = null; monthOffset = 0;
    if (fromOtherSection) render(); else renderTasks($('appContent'));
}
function render(){
    _pendingRender = false;
    if (diaryDate === _renderDay && _renderDay !== todayStr()) diaryDate = todayStr(); // passata la mezzanotte: il diario va a oggi
    _renderDay = todayStr();
    if (!tabOn(ui.section)) ui.section = 'tasks';
    TAB_KEYS.forEach(k => { const b = $('nav_' + k); if (b) b.classList.toggle('hidden', !tabOn(k)); });
    SECTIONS.forEach(sec => { const b = $('nav_' + sec); if (b) b.classList.toggle('active', ui.section === sec); });
    $('fabAdd').classList.toggle('hidden', ui.section !== 'tasks');
    const app = $('appContent');
    if (ui.section === 'shop') renderShop(app);
    else if (ui.section === 'rooms') renderRooms(app);
    else if (ui.section === 'tidy') renderTidy(app);
    else if (ui.section === 'fridge') renderFridge(app);
    else if (ui.section === 'diary') renderDiary(app);
    else renderTasks(app);
    updateBadges();
}
function updateBadges(){
    const today = todayStr();
    const open = openTasks();
    const late = open.filter(t => t.date && t.date < today).length;
    const due = open.filter(t => t.date && t.date <= today).length;
    const bt = $('badgeTasks'), bs = $('badgeShop'), bd = $('badgeTidy');
    if (bt) { bt.textContent = due || ''; bt.classList.toggle('alert', late > 0); bt.title = late ? `${late} in ritardo` : ''; }
    if (bs) { const n = data.shopItems.filter(i => i.need).length; bs.textContent = n || ''; }
    if (bd) { bd.textContent = tidyBadgeText(); bd.classList.toggle('ok', !!tidyOn(today).length && !ui.timer); }
    const bf = $('badgeFridge');
    if (bf) {
        const urgent = data.fridge.filter(x => { const d = daysToExpiry(x); return d !== null && d <= 1; });
        bf.textContent = urgent.length || '';
        bf.classList.toggle('alert', urgent.some(x => daysToExpiry(x) < 0));
    }
    diaryBadge();
}

// ═══════════════════════════════════════════════════════════════════════════
//  IMPEGNI
// ═══════════════════════════════════════════════════════════════════════════
function sortedCats(){ return [...data.taskCats].sort((a, b) => a.order - b.order); }
function getCat(id){ return id ? data.taskCats.find(c => c.id === id) || null : null; }
function getSub(cat, sid){ return cat && sid ? cat.subs.find(s => s.id === sid) || null : null; }
function findTask(id){ return data.tasks.find(t => t.id === id) || null; }
function openTasks(){ return data.tasks.filter(t => !t.done); }
function taskColor(t){
    if (t.urg === 3) return 'var(--danger)';
    if (t.urg === 2) return 'var(--warning)';
    const c = getCat(t.catId);
    return c ? c.color : 'var(--accent)';
}
function cmpUrgTime(a, b){
    if (a.urg !== b.urg) return b.urg - a.urg;
    if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
    if (a.time && !b.time) return -1;
    if (!a.time && b.time) return 1;
    return a.title.localeCompare(b.title, 'it');
}
function cmpDateUrg(a, b){
    if (a.date !== b.date) {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return a.date.localeCompare(b.date);
    }
    return cmpUrgTime(a, b);
}

// ── Ricorrenze ──────────────────────────────────────────────────────────────
function addMonthsClamped(iso, n, dom){
    const d = parseLocalDate(iso);
    const y = d.getFullYear(), m = d.getMonth() + n;
    const last = new Date(y, m + 1, 0).getDate();
    return localDateStr(new Date(y, m, Math.min(dom, last)));
}
// Prossima occorrenza dopo "from". "anchor" = data di partenza della regola
// (serve per il giorno del mese e per l'allineamento "ogni 2 settimane").
function nextOcc(rec, from, anchor){
    const N = clamp(rec.every | 0, 1, 99);
    const anc = (!rec.fromDone && anchor) ? anchor : from;
    switch (rec.unit) {
        case 'day': return shiftDate(from, N);
        case 'week': {
            if (rec.days.length && !rec.fromDone) {
                const aMon = mondayOf(parseLocalDate(anc));
                for (let i = 1; i <= 7 * N + 7; i++) {
                    const ds = shiftDate(from, i), dd = parseLocalDate(ds);
                    const wk = Math.round((mondayOf(dd) - aMon) / (7 * DAY_MS));
                    if (((wk % N) + N) % N === 0 && rec.days.includes(isoDow(dd))) return ds;
                }
            }
            return shiftDate(from, 7 * N);
        }
        case 'month': return addMonthsClamped(from, N, parseLocalDate(anc).getDate());
        case 'year': return addMonthsClamped(from, 12 * N, parseLocalDate(anc).getDate());
    }
    return shiftDate(from, 1);
}
function recLabel(rec){
    if (!rec) return '';
    const N = rec.every;
    const names = { day:['ogni giorno','giorni'], week:['ogni settimana','settimane'], month:['ogni mese','mesi'], year:['ogni anno','anni'] }[rec.unit];
    let s = N === 1 ? names[0] : `ogni ${N} ${names[1]}`;
    if (rec.unit === 'week' && rec.days.length) s += ` (${rec.days.map(d => ISO_DOW_LABELS[d].toLowerCase()).join(', ')})`;
    if (rec.fromDone) s += ' dal completamento';
    return s;
}

// ── Indice per data (impegni reali + prossime occorrenze previste) ─────────
function buildIndex(from, to){
    const map = new Map();
    const push = (d, item) => { if (!map.has(d)) map.set(d, []); map.get(d).push(item); };
    openTasks().forEach(t => {
        if (t.date && t.date >= from && t.date <= to) push(t.date, { t, ghost:false });
        // Le ricorrenze "dal completamento" non si possono prevedere: si mostra solo la prossima
        if (t.rec && !t.rec.fromDone && t.date) {
            let occ = t.sched || t.date, guard = 0;
            while (guard++ < 600) {
                occ = nextOcc(t.rec, occ, t.anchor);
                if (occ > to) break;
                if (occ >= from && occ !== t.date && occ > t.date) push(occ, { t, ghost:true, date:occ });
            }
        }
    });
    map.forEach(list => list.sort((a, b) => (a.ghost - b.ghost) || cmpUrgTime(a.t, b.t)));
    return map;
}

// ── Schede ──────────────────────────────────────────────────────────────────
function taskMetaHtml(t, opts = {}){
    const parts = [];
    const today = todayStr();
    if (spoonsOn()) parts.push(`<span class="m-spoon" title="Cucchiaini">🥄${fmtSp(effectiveCost(t))}</span>`);
    const rm = t.roomId ? getRoom(t.roomId) : null;
    if (rm) parts.push(`<span>⌂ ${escHtml(rm.name)}</span>`);
    if (opts.showDate && t.date) {
        const late = t.date < today;
        parts.push(`<span class="${late ? 'm-late' : ''}">${late ? 'scaduto ' : ''}${escHtml(fmtRel(t.date))}${t.time ? ' ' + t.time : ''}</span>`);
    }
    if (opts.showCat !== false) {
        const c = getCat(t.catId), s = getSub(c, t.subId);
        if (c) parts.push(`<span>${escHtml(c.name)}${s ? ' › ' + escHtml(s.name) : ''}</span>`);
    }
    if (t.rec) parts.push(`<span>↻ ${escHtml(recLabel(t.rec))}</span>`);
    if (t.postponed > 0) parts.push(`<span class="m-post">rimandato ${t.postponed}×</span>`);
    return parts.length ? `<span class="task-meta">${parts.join('')}</span>` : '';
}
function taskCardHtml(t, opts = {}){
    const color = taskColor(t);
    const ghost = !!opts.ghost;
    const urgTag = t.urg > 1 ? `<span class="urg-tag" style="color:${color}">${URG_LABEL[t.urg]}</span>` : '';
    const open = ghost ? `openTaskSheet(${jsArg(t.id)},${jsArg(opts.ghostDate)})` : `openTaskSheet(${jsArg(t.id)})`;
    const check = t.done
        ? `<button class="task-check checked" onclick="reopenTask(${jsArg(t.id)})" title="Riapri" aria-label="Riapri">✓</button>`
        : `<button class="task-check" onclick="completeTask(${jsArg(t.id)})" title="Segna come fatto" aria-label="Segna come fatto"></button>`;
    return `<div class="task-card${ghost ? ' ghost' : ''}${t.done ? ' done' : ''}" style="--c:${color}">
        ${check}
        <div class="task-body" onclick="${open}">
            ${t.time && !opts.hideTime ? `<span class="task-time">${t.time}</span>` : ''}
            <span class="task-name">${escHtml(t.title)}${urgTag}</span>
            ${taskMetaHtml(t, opts)}
        </div>
    </div>`;
}
function itemsHtml(items, empty = 'Niente in programma'){
    if (!items || !items.length) return `<div class="empty-note">${empty}</div>`;
    return items.map(it => taskCardHtml(it.t, it.ghost ? { ghost:true, ghostDate:it.date } : {})).join('');
}

// ── Schermata Impegni ───────────────────────────────────────────────────────
function renderTasks(app){
    const v = ui.view;
    const vb = (id, label) => `<button class="view-btn${v === id ? ' active' : ''}" onclick="setView('${id}')">${label}</button>`;
    app.innerHTML = `<div class="view-toggle">${vb('today','Oggi')}${vb('day','Giorno')}${vb('week','Settimana')}${vb('month','Mese')}${vb('list','Elenco')}${spoonsOn() ? vb('energy','Energia') : ''}${helpBtn(ui.view === 'energy' ? 'energy' : 'tasks')}</div>
        <div id="tasksArea"></div>`;
    const tg = app.querySelector('.view-toggle'), act = tg && tg.querySelector('.view-btn.active');
    if (act) tg.scrollLeft = Math.max(0, act.offsetLeft - tg.offsetLeft - 24);
    renderTasksArea();
}
function renderTasksArea(){
    const area = $('tasksArea');
    if (!area) return;
    if (ui.view === 'energy' && !spoonsOn()) { ui.view = 'today'; saveUi(); }
    if (ui.view === 'today') renderToday(area);
    else if (ui.view === 'day') renderDayView(area);
    else if (ui.view === 'week') renderWeekView(area);
    else if (ui.view === 'month') renderMonthView(area);
    else if (ui.view === 'energy') renderEnergyView(area);
    else renderListView(area);
}

// ── Oggi ────────────────────────────────────────────────────────────────────
function greeting(){
    const h = new Date().getHours();
    return h >= 5 && h < 13 ? 'Buongiorno' : h >= 13 && h < 18 ? 'Buon pomeriggio' : 'Buonasera';
}
function renderToday(area){
    const today = todayStr(), tomorrow = shiftDate(today, 1), now = new Date();
    const open = openTasks();
    const late = open.filter(t => t.date && t.date < today).sort(cmpDateUrg);
    const todays = open.filter(t => t.date === today).sort(cmpUrgTime);
    const undated = open.filter(t => !t.date && (!t.roomId || !tabOn('rooms'))).sort(cmpUrgTime);
    const tomorrows = open.filter(t => t.date === tomorrow).sort(cmpUrgTime);
    const often = open.filter(t => t.postponed >= 3).sort((a, b) => b.postponed - a.postponed);
    const summary = [];
    summary.push(`<b>${todays.length}</b> ${todays.length === 1 ? 'impegno' : 'impegni'} oggi`);
    if (late.length) summary.push(`<span class="late"><b style="color:var(--danger)">${late.length}</b> in ritardo</span>`);
    area.innerHTML = `
        <div class="today-head">
            <div><div class="today-greet">${greeting()}</div><div class="today-date">${DOW_FULL[now.getDay()]} ${now.getDate()} ${MONTHS_IT[now.getMonth()].toLowerCase()}</div></div>
            <div class="today-summary">${summary.join('<br>')}</div>
        </div>
        ${energyCardHtml()}
        ${diaryEveningHtml()}
        ${tabOn('fridge') ? fridgeTodayHtml() : ''}
        ${late.length + todays.length ? `<button class="imprevisto-btn" onclick="openImprevisto()">Imprevisto: rimanda a domani</button>` : ''}
        ${late.length ? `<div class="block"><div class="block-title late"><span>In ritardo</span><span class="count">${late.length}</span></div>
            ${late.map(t => taskCardHtml(t, { showDate:true })).join('')}</div>` : ''}
        <div class="block"><div class="block-title"><span>Oggi</span><span class="count">${todays.length || ''}</span></div>
            ${todays.length ? todays.map(t => taskCardHtml(t)).join('') : `<div class="empty-note">Niente in programma per oggi. Se ti viene in mente qualcosa, tocca +.</div>`}</div>
        ${tomorrows.length ? `<div class="block"><div class="block-title"><span>Domani</span><span class="count">${tomorrows.length}</span></div>
            ${tomorrows.map(t => taskCardHtml(t)).join('')}</div>` : ''}
        ${undated.length ? `<div class="block"><div class="block-title"><span>Quando capita</span><span class="count">${undated.length}</span></div>
            ${undated.map(t => taskCardHtml(t)).join('')}</div>` : ''}
        ${often.length ? `<div class="block"><div class="block-title late"><span>Rimandati spesso</span><span class="count">${often.length}</span></div>
            ${often.map(t => taskCardHtml(t, { showDate:true })).join('')}</div>` : ''}`;
}

// ── Giorno (striscia settimanale) ───────────────────────────────────────────
function weekDays(){
    const monday = mondayOf(new Date()); monday.setDate(monday.getDate() + weekOffset * 7);
    const days = [];
    for (let i = 0; i < 7; i++) { const d = new Date(monday); d.setDate(monday.getDate() + i); days.push(d); }
    return days;
}
function selectedDayIso(){
    const days = weekDays(), todayISO = todayStr();
    let idx = selectedDayOffset;
    if (idx === null) idx = weekOffset === 0 ? days.findIndex(d => localDateStr(d) === todayISO) : 0;
    return localDateStr(days[clamp(idx, 0, 6)]);
}
function renderDayView(area){
    const days = weekDays(), todayISO = todayStr();
    const selStr = selectedDayIso(), selDay = parseLocalDate(selStr);
    const idx = buildIndex(localDateStr(days[0]), localDateStr(days[6]));
    area.innerHTML = `<div class="gcal-wrapper">
        <div class="gcal-nav">
            <button class="gcal-arrow" onclick="changeWeek(-1)" aria-label="Settimana precedente">❮</button>
            <div class="gcal-nav-label">${MONTHS_IT[selDay.getMonth()]} ${selDay.getFullYear()}</div>
            <button class="gcal-arrow" onclick="changeWeek(1)" aria-label="Settimana successiva">❯</button>
        </div>
        <div class="gcal-weekstrip">${days.map((d, i) => {
            const ds = localDateStr(d);
            const dots = (idx.get(ds) || []).slice(0, 4).map(it => `<div class="gcal-dot" style="background:${taskColor(it.t)};${it.ghost ? 'opacity:.4' : ''}"></div>`).join('');
            return `<button class="gcal-day-btn${ds === selStr ? ' selected' : ''}${ds === todayISO ? ' today-marker' : ''}" onclick="selectDay(${i})">
                <span class="dow">${DOW_SHORT[d.getDay()]}</span><div class="dom">${d.getDate()}</div><div class="dot-row">${dots}</div></button>`;
        }).join('')}</div>
        <div class="gcal-day-events">
            <div class="gcal-date-header">${selDay.getDate()} ${MONTHS_IT[selDay.getMonth()]}, ${DOW_FULL[selDay.getDay()]}</div>
            ${dayLoadLine(selStr, idx)}
            ${itemsHtml(idx.get(selStr))}
        </div>
    </div>`;
}
function changeWeek(dir){ weekOffset += dir; selectedDayOffset = null; renderTasksArea(); }
function selectDay(i){ selectedDayOffset = i; renderTasksArea(); }

// ── Settimana ───────────────────────────────────────────────────────────────
function renderWeekView(area){
    const days = weekDays(), todayISO = todayStr();
    const idx = buildIndex(localDateStr(days[0]), localDateStr(days[6]));
    area.innerHTML = `<div class="gcal-wrapper"><div class="gcal-nav">
        <button class="gcal-arrow" onclick="changeWeek(-1)" aria-label="Settimana precedente">❮</button>
        <div class="gcal-nav-label">Dal ${days[0].getDate()}/${days[0].getMonth() + 1}</div>
        <button class="gcal-arrow" onclick="changeWeek(1)" aria-label="Settimana successiva">❯</button>
    </div><div style="padding:12px 12px 2px;">${days.map(d => {
        const ds = localDateStr(d);
        return `<div class="day-section"><div class="day-title${ds === todayISO ? ' today' : ''}">
            <span>${d.getDate()} ${MONTHS_IT[d.getMonth()].slice(0, 3)} <span style="font-size:.68rem;opacity:.5;">${DOW_FULL[d.getDay()]}</span></span>
            ${loadTagHtml(ds, idx)}</div>
            ${itemsHtml(idx.get(ds), 'Libero')}</div>`;
    }).join('')}</div></div>`;
}

// ── Mese ────────────────────────────────────────────────────────────────────
function renderMonthView(area){
    const today = new Date(); today.setHours(0,0,0,0);
    const base = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
    const year = base.getFullYear(), month = base.getMonth(), todayISO = localDateStr(today);
    const firstDow = isoDow(base), dim = new Date(year, month + 1, 0).getDate();
    const cellsDates = [];
    for (let i = 1; i < firstDow; i++) cellsDates.push([new Date(year, month, 1 - (firstDow - i)), true]);
    for (let d = 1; d <= dim; d++) cellsDates.push([new Date(year, month, d), false]);
    while (cellsDates.length % 7) { const last = cellsDates[cellsDates.length - 1][0]; const n = new Date(last); n.setDate(n.getDate() + 1); cellsDates.push([n, true]); }
    const idx = buildIndex(localDateStr(cellsDates[0][0]), localDateStr(cellsDates[cellsDates.length - 1][0]));
    const cells = cellsDates.map(([d, other]) => {
        const ds = localDateStr(d), items = idx.get(ds) || [];
        const pills = items.slice(0, 3).map(it => `<div class="month-event-pill${it.ghost ? ' ghost' : ''}" style="background:${taskColor(it.t)}">${escHtml(it.t.title)}</div>`).join('');
        const extra = items.length > 3 ? `<div class="month-more">+${items.length - 3}</div>` : '';
        return `<div class="month-cell${other ? ' other-month' : ''}${ds === todayISO ? ' today-cell' : ''}" onclick="openDayFromDate('${ds}')"><div class="month-cell-num">${d.getDate()}</div>${pills}${extra}</div>`;
    }).join('');
    area.innerHTML = `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <button class="gcal-arrow" onclick="changeMonth(-1)" aria-label="Mese precedente">❮</button>
        <div class="gcal-nav-label">${MONTHS_IT[month]} ${year}</div>
        <button class="gcal-arrow" onclick="changeMonth(1)" aria-label="Mese successivo">❯</button>
    </div>
    <div class="month-dow-header">${['L','M','M','G','V','S','D'].map(d => `<div class="month-dow-label">${d}</div>`).join('')}</div>
    <div class="month-grid">${cells}</div></div>`;
}
function changeMonth(dir){ monthOffset += dir; renderTasksArea(); }
function openDayFromDate(ds){
    const target = parseLocalDate(ds);
    weekOffset = Math.round((mondayOf(target) - mondayOf(new Date())) / (7 * DAY_MS));
    selectedDayOffset = isoDow(target) - 1;
    ui.view = 'day'; saveUi();
    renderTasks($('appContent'));
}

// ── Elenco per categoria ────────────────────────────────────────────────────
function renderListView(area){
    const open = openTasks().filter(t => t.date || !t.roomId);
    const cats = sortedCats();
    const catIds = new Set(cats.map(c => c.id));
    let html = '';
    const groupHtml = (title, color, tasks, subs) => {
        if (!tasks.length) return '';
        let inner = '';
        const subIds = new Set(subs.map(s => s.id));
        const loose = tasks.filter(t => !t.subId || !subIds.has(t.subId)).sort(cmpDateUrg);
        inner += loose.map(t => taskCardHtml(t, { showDate:true, showCat:false })).join('');
        subs.forEach(s => {
            const st = tasks.filter(t => t.subId === s.id).sort(cmpDateUrg);
            if (st.length) inner += `<div class="sub-head">${escHtml(s.name)}</div>` + st.map(t => taskCardHtml(t, { showDate:true, showCat:false })).join('');
        });
        return `<div class="cat-block"><div class="cat-head"><span class="cat-swatch" style="background:${color}"></span>${escHtml(title)}<span class="count">${tasks.length}</span></div>${inner}</div>`;
    };
    cats.forEach(c => { html += groupHtml(c.name, c.color, open.filter(t => t.catId === c.id), c.subs); });
    html += groupHtml('Senza categoria', 'var(--text-dim)', open.filter(t => !t.catId || !catIds.has(t.catId)), []);
    if (!html) html = `<div class="empty-note">Nessun impegno aperto. Tocca + per aggiungerne uno.</div>`;

    const done = data.tasks.filter(t => t.done && !t.roomId).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
    const doneHtml = done.length ? `<div class="block" style="margin-top:8px;">
        <div class="block-title"><button class="link-btn" onclick="toggleShowDone()">${ui.showDone ? '▾' : '▸'} Completati (${done.length})</button>
            ${ui.showDone ? `<button class="link-btn danger" onclick="clearDoneTasks()">Svuota</button>` : ''}</div>
        ${ui.showDone ? done.map(t => taskCardHtml(t, { showCat:true })).join('') : ''}</div>` : '';

    area.innerHTML = html + doneHtml + `<button class="btn btn-secondary" onclick="openCatsModal()">Gestisci categorie</button>`;
}
function toggleShowDone(){ ui.showDone = !ui.showDone; saveUi(); renderTasksArea(); }
function clearDoneTasks(){
    // Le cose fatte delle Stanze restano lì: servono per l'avanzamento della stanza
    const n = data.tasks.filter(t => t.done && !t.roomId).length;
    confirmDialog({ title:'Svuotare?', msg:`Elimino ${n} ${n === 1 ? 'impegno completato' : 'impegni completati'}. Quelli ricorrenti e le liste delle stanze non vengono toccati.`, ok:'Svuota' }, () => {
        data.tasks = data.tasks.filter(t => !t.done || t.roomId);
        save(); renderTasksArea();
    });
}

// ── Azioni sugli impegni ────────────────────────────────────────────────────
function cloneTask(t){ return JSON.parse(JSON.stringify(t)); }
function restoreTask(snapshot){
    const i = data.tasks.findIndex(x => x.id === snapshot.id);
    if (i >= 0) data.tasks[i] = snapshot; else data.tasks.push(snapshot);
    save(); render();
}
// Calcola la prossima data "a calendario", saltando le occorrenze già passate
function nextFutureOcc(t){
    const today = todayStr();
    let next = nextOcc(t.rec, t.sched || t.date, t.anchor), guard = 0;
    while (next <= today && guard++ < 2000) next = nextOcc(t.rec, next, t.anchor);
    return next;
}
function snapDay(iso){ const d = dayRec(iso); return d ? JSON.parse(JSON.stringify(d)) : null; }
function restoreDay(iso, snap){
    data.days = data.days.filter(x => x.id !== iso);
    if (snap) data.days.push(snap);
}
function completeTask(id){
    const t = findTask(id);
    if (!t) return;
    const today = todayStr();
    const before = cloneTask(t), dayBefore = snapDay(today);
    // i cucchiaini spesi restano registrati sul giorno in cui lo fai
    const expected = effectiveCost(t);
    const entry = { ts:Date.now(), taskId:t.id, title:t.title, cost:expected };
    ensureDay(today).done.push(entry);
    let msg;
    if (t.rec) {
        t.log = [today, ...t.log].slice(0, 20);
        const next = t.rec.fromDone ? nextOcc(t.rec, today, null) : nextFutureOcc(t);
        t.date = t.sched = next;
        t.postponed = 0;
        msg = `✓ Fatto. Prossima volta: ${fmtRel(next)}`;
    } else {
        t.done = true; t.doneAt = today;
        msg = '✓ Fatto';
    }
    save(); closeModal('modalSheet'); render();
    showToast(msg, { label:'Annulla', fn:() => {
        closeModal('modalCalib');
        restoreDay(today, dayBefore);
        restoreTask(before);
    } });
    if (spoonsOn() && settings().calib) openCalib(t.id, entry.ts, expected);
}
function reopenTask(id){
    const t = findTask(id);
    if (!t) return;
    const d = t.doneAt ? dayRec(t.doneAt) : null;
    if (d) d.done = d.done.filter(e => e.taskId !== t.id);
    t.done = false; t.doneAt = null;
    save(); closeModal('modalSheet'); render();
    showToast('Impegno riaperto');
}
function skipTask(id){
    const t = findTask(id);
    if (!t || !t.rec) return;
    const before = cloneTask(t);
    const next = t.rec.fromDone ? nextOcc(t.rec, todayStr(), null) : nextFutureOcc(t);
    t.date = t.sched = next;
    t.postponed = 0;
    save(); closeModal('modalSheet'); render();
    showToast(`Saltato. Prossima volta: ${fmtRel(next)}`, { label:'Annulla', fn:() => restoreTask(before) });
}
function postponeTo(id, iso){
    const t = findTask(id);
    if (!t || !isIso(iso)) return;
    const before = cloneTask(t);
    t.date = iso;
    t.postponed++;
    // la data "a calendario" (sched) resta invariata: la ricorrenza non slitta
    save(); closeModal('modalSheet'); render();
    showToast(`Rimandato a ${fmtRel(iso)}`, { label:'Annulla', fn:() => restoreTask(before) });
}
function postponeBy(id, days){
    const t = findTask(id);
    if (!t) return;
    const today = todayStr();
    const base = t.date && t.date > today ? t.date : today;
    postponeTo(id, shiftDate(base, days));
}
// Dare una data a un impegno che non l'aveva non è un rinvio
function planTo(id, iso){
    const t = findTask(id);
    if (!t || !isIso(iso)) return;
    const before = cloneTask(t);
    t.date = iso;
    if (t.rec) { t.sched = iso; t.anchor = iso; }
    save(); closeModal('modalSheet'); render();
    const over = loadOn(iso) - budgetOn(iso);
    showToast(spoonsOn() && over > 0 ? `In programma ${fmtRel(iso)}, ma sfori di ${fmtSp(over)} 🥄` : `In programma ${fmtRel(iso)}`, { label:'Annulla', fn:() => restoreTask(before) });
}
function planTask(id, days){ planTo(id, shiftDate(todayStr(), days)); }
function planPicked(id){
    const v = $('sheetDate') && $('sheetDate').value;
    if (!isIso(v) || v < todayStr()) { showToast('⚠ Scegli una data da oggi in poi'); return; }
    planTo(id, v);
}
function postponePicked(id){
    const v = $('sheetDate') && $('sheetDate').value;
    if (!isIso(v)) { showToast('⚠ Scegli una data'); return; }
    if (v < todayStr()) { showToast('⚠ La data è già passata'); return; }
    postponeTo(id, v);
}

// ── Foglio azioni (tocco su un impegno) ─────────────────────────────────────
function openTaskSheet(id, ghostDate){
    const t = findTask(id);
    if (!t) return;
    const c = getCat(t.catId), s = getSub(c, t.subId), today = todayStr();
    const rows = [];
    rows.push(['Quando', t.date ? escHtml(`${fmtRel(t.date)} (${fmtDate(t.date)})${t.time ? ', ore ' + t.time : ''}`) : 'Senza data']);
    if (t.date && t.date < today && !t.done) rows.push(['Stato', '<span style="color:var(--danger)">In ritardo</span>']);
    rows.push(['Categoria', c ? escHtml(c.name + (s ? ' › ' + s.name : '')) : 'Nessuna']);
    rows.push(['Urgenza', `<span style="color:${taskColor(t)}">${URG_LABEL[t.urg]}</span>`]);
    if (spoonsOn()) rows.push(['Cucchiaini', `🥄 ${fmtSp(effectiveCost(t))}${t.cost !== null ? '' : ' <span style="color:var(--text-dim)">(predefinito)</span>'}`]);
    const rm = t.roomId ? getRoom(t.roomId) : null;
    if (rm) rows.push(['Stanza', escHtml(rm.name)]);
    if (t.rec) rows.push(['Si ripete', escHtml(recLabel(t.rec))]);
    if (t.log.length) rows.push(['Ultima volta', escHtml(fmtDate(t.log[0]))]);
    if (t.postponed) rows.push(['Rimandato', `<span style="color:var(--warning)">${t.postponed} ${t.postponed === 1 ? 'volta' : 'volte'}</span>`]);
    if (t.done && t.doneAt) rows.push(['Fatto il', escHtml(fmtDate(t.doneAt))]);
    const a = jsArg(t.id);
    $('sheetBody').innerHTML = `
        <div class="sheet-name">${escHtml(t.title)}</div>
        ${ghostDate ? `<div class="sheet-info">Il ${escHtml(fmtDate(ghostDate))} è un'occorrenza prevista. I comandi qui sotto valgono per la prossima, ${escHtml(fmtRel(t.date))}.</div>` : ''}
        <div class="sheet-rows">${rows.map(([k, v]) => `<div class="sheet-row"><span>${k}</span><span>${v}</span></div>`).join('')}</div>
        ${t.notes ? `<div class="sheet-note">${escHtml(t.notes)}</div>` : ''}
        ${t.done ? `<button class="btn btn-primary" onclick="reopenTask(${a})">Riapri</button>` : `
            <button class="btn btn-primary" onclick="completeTask(${a})">✓ Fatto</button>
            ${t.date ? `<div class="field-label">Rimanda</div>
            <div class="postpone-grid">
                <button class="btn btn-secondary" onclick="postponeBy(${a},1)">+1 giorno</button>
                <button class="btn btn-secondary" onclick="postponeBy(${a},3)">+3 giorni</button>
                <button class="btn btn-secondary" onclick="postponeBy(${a},7)">+1 settimana</button>
                <button class="btn btn-secondary" onclick="$('sheetPick').classList.toggle('hidden')">Scegli data</button>
            </div>` : `<div class="field-label">Pianifica</div>
            <div class="postpone-grid">
                <button class="btn btn-secondary" onclick="planTask(${a},0)">Oggi</button>
                <button class="btn btn-secondary" onclick="planTask(${a},1)">Domani</button>
                <button class="btn btn-secondary" onclick="planTask(${a},7)">Tra una settimana</button>
                <button class="btn btn-secondary" onclick="$('sheetPick').classList.toggle('hidden')">Scegli data</button>
            </div>`}
            <div id="sheetPick" class="hidden field-row" style="margin-top:8px;">
                <input type="date" id="sheetDate" min="${today}" value="${shiftDate(today, 1)}" style="margin-bottom:0;">
                <button class="add-btn" style="flex:0 0 auto;" onclick="${t.date ? `postponePicked(${a})` : `planPicked(${a})`}">${t.date ? 'Rimanda' : 'Pianifica'}</button>
            </div>
            ${t.rec ? `<button class="btn btn-secondary" onclick="skipTask(${a})">Salta questa volta</button>` : ''}`}
        <div class="modal-btns" style="margin-top:9px;">
            <button class="btn btn-secondary" onclick="closeModal('modalSheet');openTaskModal(${a})">Modifica</button>
            <button class="btn btn-secondary" onclick="closeModal('modalSheet')">Chiudi</button>
        </div>`;
    openModal('modalSheet');
}

// ── Imprevisto ──────────────────────────────────────────────────────────────
function openImprevisto(){
    const today = todayStr();
    const due = openTasks().filter(t => t.date && t.date <= today);
    const soft = due.filter(t => t.urg < 3);
    $('imprevistoBody').innerHTML = `
        <div class="modal-title" style="color:var(--danger);">Imprevisto</div>
        <p class="confirm-msg">Sposto a domani gli impegni di oggi e quelli in ritardo. La loro ricorrenza non cambia.</p>
        <button class="btn btn-primary" onclick="applyImprevisto(false)">Tutti (${due.length})</button>
        <button class="btn btn-secondary" onclick="applyImprevisto(true)" ${soft.length && soft.length !== due.length ? '' : 'disabled'}>Solo i non urgenti (${soft.length})</button>
        <button class="btn btn-secondary" onclick="closeModal('modalImprevisto')">Annulla</button>`;
    openModal('modalImprevisto');
}
function applyImprevisto(onlySoft){
    const today = todayStr(), tomorrow = shiftDate(today, 1);
    const list = openTasks().filter(t => t.date && t.date <= today && (!onlySoft || t.urg < 3));
    if (!list.length) { closeModal('modalImprevisto'); return; }
    const before = list.map(cloneTask);
    list.forEach(t => { t.date = tomorrow; t.postponed++; });
    save(); closeModal('modalImprevisto'); render();
    showToast(`${list.length} ${list.length === 1 ? 'impegno spostato' : 'impegni spostati'} a domani`, {
        label:'Annulla', fn:() => { before.forEach(b => { const i = data.tasks.findIndex(x => x.id === b.id); if (i >= 0) data.tasks[i] = b; }); save(); render(); }
    });
}

// ── Modulo nuovo / modifica impegno ─────────────────────────────────────────
let editingTaskId = null, formUrg = 1, formDays = [], formCost = null;
function fillCatSelect(selected){
    $('tCat').innerHTML = `<option value="">Senza categoria</option>` +
        sortedCats().map(c => `<option value="${escHtml(c.id)}"${c.id === selected ? ' selected' : ''}>${escHtml(c.name)}</option>`).join('');
}
function fillSubSelect(selected){
    const c = getCat($('tCat').value);
    const sel = $('tSub');
    if (!c || !c.subs.length) { sel.innerHTML = ''; sel.classList.add('hidden'); renderFormCost(); return; }
    sel.classList.remove('hidden');
    sel.innerHTML = `<option value="">Generale</option>` +
        c.subs.map(s => `<option value="${escHtml(s.id)}"${s.id === selected ? ' selected' : ''}>${escHtml(s.name)}</option>`).join('');
    renderFormCost();
}
// Costo in cucchiaini: "predefinito" segue la (sotto)categoria scelta nel modulo
function formDefaultCost(){
    const c = getCat($('tCat').value);
    const s = c && !$('tSub').classList.contains('hidden') ? getSub(c, $('tSub').value) : null;
    if (s && s.cost !== null && s.cost !== undefined) return s.cost;
    return c ? c.cost : 2;
}
function renderFormCost(){
    const box = $('tCost');
    if (!box) return;
    const def = formDefaultCost();
    const cur = formCost === null ? def : formCost;
    const custom = formCost !== null && formCost !== 0;
    box.innerHTML = `<button type="button" class="chip${formCost === null ? ' on' : ''}" onclick="setFormCost(null)">Predefinito · ${fmtSp(def)}</button>
        <button type="button" class="chip${formCost === 0 ? ' on' : ''}" onclick="setFormCost(0)">Zero</button>
        <div class="sp-stepper${custom ? ' on' : ''}">
            <button type="button" onclick="stepFormCost(-1)" aria-label="Un quarto in meno">−</button>
            <span>🥄 ${fmtSp(cur)}</span>
            <button type="button" onclick="stepFormCost(1)" aria-label="Un quarto in più">+</button>
        </div>`;
    $('tCostHint').textContent = costHint(cur);
}
function setFormCost(n){ formCost = n; renderFormCost(); }
// ± un quarto di cucchiaino partendo dal valore mostrato
function stepFormCost(dir){
    const base = formCost === null ? formDefaultCost() : formCost;
    formCost = clamp(qr(base + dir * 0.25), 0, TASK_COST_MAX);
    renderFormCost();
}
function renderFormUrg(){
    const colors = { 1:'var(--accent)', 2:'var(--warning)', 3:'var(--danger)' };
    $('tUrg').innerHTML = [1, 2, 3].map(n => `<div class="t-dot${formUrg === n ? ' active' : ''}" style="background:${colors[n]}" onclick="setFormUrg(${n})">${URG_LABEL[n]}</div>`).join('');
}
function setFormUrg(n){ formUrg = n; renderFormUrg(); }
function setTaskDateQuick(n){
    $('tDate').value = n === null ? '' : shiftDate(todayStr(), n);
    if (n === null && $('tRecUnit').value) showToast('Gli impegni ricorrenti hanno bisogno di una data');
    updateRecUI();
}
function toggleFormDay(d){
    formDays = formDays.includes(d) ? formDays.filter(x => x !== d) : [...formDays, d].sort((a, b) => a - b);
    updateRecUI();
}
function formRec(){
    const unit = $('tRecUnit').value;
    if (!unit) return null;
    const fromDone = $('tRecFromDone').checked;
    return normRec({ unit, every:$('tRecEvery').value, days:formDays, fromDone });
}
function updateRecUI(){
    const unit = $('tRecUnit').value, fromDone = $('tRecFromDone').checked;
    $('tRecEvery').classList.toggle('hidden', !unit);
    $('tRecFromDoneRow').classList.toggle('hidden', !unit);
    const daysBox = $('tRecDays');
    if (unit === 'week' && !fromDone) {
        daysBox.classList.remove('hidden');
        daysBox.innerHTML = [1,2,3,4,5,6,7].map(d => `<button type="button" class="chip${formDays.includes(d) ? ' on' : ''}" onclick="toggleFormDay(${d})">${ISO_DOW_LABELS[d]}</button>`).join('');
    } else { daysBox.classList.add('hidden'); daysBox.innerHTML = ''; }
    const rec = formRec();
    let hint = '';
    if (rec) {
        hint = 'Si ripete ' + recLabel(rec);
        if (!$('tDate').value) hint += ', a partire da oggi';
        if (rec.fromDone) hint += ': la prossima data si calcola quando lo segni come fatto.';
    }
    $('tRecHint').textContent = hint;
}
function openTaskModal(id){
    const t = id ? findTask(id) : null;
    editingTaskId = t ? t.id : null;
    $('taskModalTitle').textContent = t ? 'Modifica impegno' : 'Nuovo impegno';
    $('tCostWrap').classList.toggle('hidden', !spoonsOn());
    $('tTitle').value = t ? t.title : '';
    formCost = t ? t.cost : null;
    fillRoomSelect(t ? t.roomId : (ui.section === 'rooms' ? ui.roomId : null));
    $('tRoom').classList.toggle('hidden', !tabOn('rooms'));
    fillCatSelect(t ? t.catId : '');
    fillSubSelect(t ? t.subId : '');
    formUrg = t ? t.urg : 1;
    renderFormUrg();
    let defDate = todayStr();
    if (!t && ui.section === 'tasks' && ui.view === 'day') defDate = selectedDayIso();
    if (!t && ui.section === 'rooms' && ui.roomId) defDate = ''; // le cose di una stanza nascono senza data
    $('tDate').value = t ? (t.date || '') : defDate;
    $('tTime').value = t && t.time ? t.time : '';
    $('tRecUnit').value = t && t.rec ? t.rec.unit : '';
    $('tRecEvery').value = t && t.rec ? t.rec.every : 1;
    $('tRecFromDone').checked = !!(t && t.rec && t.rec.fromDone);
    formDays = t && t.rec ? [...t.rec.days] : [];
    $('tNotes').value = t ? t.notes : '';
    $('tDeleteBtn').classList.toggle('hidden', !t);
    updateRecUI();
    openModal('modalTask');
}
function saveTask(){
    const title = $('tTitle').value.trim();
    if (!title) { showToast('⚠ Scrivi cosa c\'è da fare'); $('tTitle').focus(); return; }
    const rec = formRec();
    let date = isIso($('tDate').value) ? $('tDate').value : null;
    if (rec && !date) date = todayStr();
    // Settimanale con giorni scelti: la prima data deve cadere in uno di quei giorni
    if (rec && rec.unit === 'week' && rec.days.length && !rec.days.includes(isoDow(parseLocalDate(date)))) {
        date = nextOcc(rec, shiftDate(date, -1), date);
    }
    const catId = $('tCat').value || null;
    const subId = catId && !$('tSub').classList.contains('hidden') ? ($('tSub').value || null) : null;
    const roomId = $('tRoom').value || null;
    const fields = { title, catId, subId, urg:formUrg, cost:formCost, roomId, date, time:parseTimeInput($('tTime').value), notes:$('tNotes').value.trim(), rec };
    if (editingTaskId) {
        const t = findTask(editingTaskId);
        if (!t) { closeModal('modalTask'); return; }
        const schedChanged = t.date !== date || JSON.stringify(t.rec) !== JSON.stringify(rec);
        Object.assign(t, fields);
        if (schedChanged) { t.sched = date; t.anchor = date; }
        if (rec) { t.done = false; t.doneAt = null; }
    } else {
        data.tasks.push({ id:uid(), ...fields, sched:date, anchor:date, postponed:0, log:[], done:false, doneAt:null, created:Date.now(), order:Date.now() });
    }
    save(); closeModal('modalTask'); render();
    // Avvisa subito se quel giorno supera le energie disponibili
    const over = spoonsOn() && date && date >= todayStr() ? loadOn(date) - budgetOn(date) : 0;
    if (over > 0) showToast(`${editingTaskId ? 'Aggiornato' : 'Aggiunto'}, ma ${fmtRel(date)} sfori di ${fmtSp(over)} 🥄`);
    else showToast(editingTaskId ? 'Impegno aggiornato' : 'Impegno aggiunto');
    editingTaskId = null;
}
function deleteTaskFromModal(){
    const t = findTask(editingTaskId);
    if (!t) return;
    confirmDialog({ title:'Eliminare?', msg:`“${t.title}” verrà eliminato${t.rec ? ', con tutte le sue ripetizioni' : ''}.` }, () => {
        const before = cloneTask(t);
        data.tasks = data.tasks.filter(x => x.id !== t.id);
        editingTaskId = null;
        save(); closeModal('modalTask'); render();
        showToast('Impegno eliminato', { label:'Annulla', fn:() => restoreTask(before) });
    });
}

// ── Gestione categorie ──────────────────────────────────────────────────────
function openCatsModal(){ renderCatsBody(); openModal('modalCats'); }
function renderCatsBody(){
    const cats = sortedCats();
    const costOpts = (sel, withInherit, inh) => (withInherit ? `<option value=""${sel === null ? ' selected' : ''}>= ${fmtSp(inh)}</option>` : '') +
        COST_STEPS.map(n => `<option value="${n}"${sel === n ? ' selected' : ''}>🥄${fmtSp(n)}</option>`).join('');
    $('catsBody').innerHTML = `<p class="confirm-msg" style="font-size:.76rem;margin-bottom:4px;">🥄 = cucchiaini che un impegno di quella categoria costa di solito. “=” vuol dire: come la categoria.</p>` + cats.map((c, i) => {
        const a = jsArg(c.id);
        return `<div class="mg-cat">
            <div class="mg-row">
                <button class="mg-swatch" style="background:${c.color}" onclick="cycleCatColor(${a})" title="Cambia colore" aria-label="Cambia colore"></button>
                <input type="text" value="${escHtml(c.name)}" maxlength="40" onchange="renameCat(${a},this.value)" aria-label="Nome categoria">
                <select class="mg-cost" onchange="setCatCost(${a},null,this.value)" aria-label="Cucchiaini predefiniti">
                    ${costOpts(c.cost, false)}</select>
                <button class="mg-btn" onclick="moveCat(${a},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Sposta su">▲</button>
                <button class="mg-btn" onclick="moveCat(${a},1)" ${i === cats.length - 1 ? 'disabled' : ''} aria-label="Sposta giù">▼</button>
                <button class="mg-btn danger" onclick="deleteCat(${a})" aria-label="Elimina">✕</button>
            </div>
            <div class="mg-subs">
                ${c.subs.map(s => `<div class="mg-row">
                    <input type="text" value="${escHtml(s.name)}" maxlength="40" onchange="renameSub(${a},${jsArg(s.id)},this.value)" aria-label="Nome sottocategoria">
                    <select class="mg-cost" onchange="setCatCost(${a},${jsArg(s.id)},this.value)" aria-label="Cucchiaini">
                        ${costOpts(s.cost, true, c.cost)}</select>
                    <button class="mg-btn danger" onclick="deleteSub(${a},${jsArg(s.id)})" aria-label="Elimina">✕</button></div>`).join('')}
                <div class="mg-row"><input type="text" id="newSub_${escHtml(c.id)}" placeholder="+ sottocategoria" maxlength="40" onkeydown="if(event.key==='Enter'){event.preventDefault();addSub(${a});}">
                    <button class="mg-btn" onclick="addSub(${a})" aria-label="Aggiungi sottocategoria">+</button></div>
            </div>
        </div>`;
    }).join('') + `<div class="mg-row" style="margin-top:14px;">
        <input type="text" id="newCatName" placeholder="Nuova categoria" maxlength="40" onkeydown="if(event.key==='Enter'){event.preventDefault();addCat();}">
        <button class="add-btn" onclick="addCat()">Aggiungi</button></div>`;
}
function catsChanged(){ save(); renderCatsBody(); _pendingRender = true; }
function setCatCost(catId, subId, v){
    const c = getCat(catId);
    if (!c) return;
    const n = normCost(v, 0, TASK_COST_MAX);
    if (subId) { const s = getSub(c, subId); if (s) s.cost = n; }
    else if (n !== null) c.cost = n;
    catsChanged();
}
function addCat(){
    const name = $('newCatName').value.trim();
    if (!name) return;
    const maxO = data.taskCats.reduce((m, c) => Math.max(m, c.order), -1);
    data.taskCats.push({ id:uid(), name, color:CAT_COLORS[data.taskCats.length % CAT_COLORS.length], order:maxO + 1, cost:2, subs:[] });
    catsChanged();
}
function renameCat(id, v){
    const c = getCat(id); v = String(v).trim();
    if (!c || !v) return;
    c.name = v; save(); _pendingRender = true;
}
function cycleCatColor(id){
    const c = getCat(id);
    if (!c) return;
    c.color = CAT_COLORS[(CAT_COLORS.indexOf(c.color) + 1) % CAT_COLORS.length];
    catsChanged();
}
function moveCat(id, dir){
    const cats = sortedCats(), i = cats.findIndex(c => c.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= cats.length) return;
    [cats[i], cats[j]] = [cats[j], cats[i]];
    cats.forEach((c, k) => { if (c.order !== k) c.order = k; });
    catsChanged();
}
function deleteCat(id){
    const c = getCat(id);
    if (!c) return;
    const n = data.tasks.filter(t => t.catId === id).length;
    confirmDialog({ title:'Eliminare?', msg:`La categoria “${c.name}” verrà eliminata.${n ? ` I suoi ${n} impegni restano, senza categoria.` : ''}` }, () => {
        data.tasks.forEach(t => { if (t.catId === id) { t.catId = null; t.subId = null; } });
        data.taskCats = data.taskCats.filter(x => x.id !== id);
        catsChanged();
    });
}
function addSub(catId){
    const c = getCat(catId), inp = $('newSub_' + catId);
    if (!c || !inp) return;
    const name = inp.value.trim();
    if (!name) return;
    c.subs.push({ id:uid(), name, cost:null });
    catsChanged();
    const again = $('newSub_' + catId);
    if (again) again.focus();
}
function renameSub(catId, subId, v){
    const s = getSub(getCat(catId), subId); v = String(v).trim();
    if (!s || !v) return;
    s.name = v; save(); _pendingRender = true;
}
function deleteSub(catId, subId){
    const c = getCat(catId);
    if (!c) return;
    data.tasks.forEach(t => { if (t.catId === catId && t.subId === subId) t.subId = null; });
    c.subs = c.subs.filter(s => s.id !== subId);
    catsChanged();
}

// ═══════════════════════════════════════════════════════════════════════════
//  ENERGIE (teoria dei cucchiaini)
// ═══════════════════════════════════════════════════════════════════════════
const COST_STEPS = Array.from({ length:TASK_COST_MAX * 4 + 1 }, (_, i) => i / 4);       // 0 … 4 a quarti
const OTHER_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8];   // spese fisse ed extra
function costHint(v){
    if (v === 0) return 'Zero: non pesa sulle energie (es. cambiare la pellicola al telefono).';
    if (v < 1) return 'Quasi niente: pochi minuti, poca fatica.';
    if (v < 2) return 'Leggero: si fa senza pensarci (pagare online, innaffiare).';
    if (v < 3) return 'Medio: richiede un po’ di impegno (una lavatrice da stendere, la cucina).';
    if (v < 4) return 'Pesante: fatica fisica o tempo lungo (bagno a fondo, pavimenti).';
    return 'Molto pesante: ti lascia stanca (cambio di stagione, pulizie grandi).';
}
const CHECKIN_QS = [
    { key:'sleep', label:'Come hai dormito?', opts:['Bene','Così così','Poco o male','Malissimo'] },
    { key:'body', label:'Come sta il corpo?', opts:['In forma','Un po’ di stanchezza','Dolori o fatica','Molto provato'] },
    { key:'mind', label:'E la testa?', opts:['Lucida','Un po’ carica','Sotto stress','Annebbiata'] },
];
function settings(){ return data.settings[0]; }
function spoonsOn(){ return settings().spoons !== false; }
// Un cucchiaino disegnato: coppa ovale + manico
const SPOON_SVG = '<svg viewBox="0 0 12 34" aria-hidden="true"><path class="sp-fill" d="M6 1.2c2.9 0 4.8 2.6 4.8 6.1 0 3-1.6 5.3-3.6 5.9v18.3c0 .7-.5 1.3-1.2 1.3s-1.2-.6-1.2-1.3V13.2C2.8 12.6 1.2 10.3 1.2 7.3 1.2 3.8 3.1 1.2 6 1.2z"/></svg>';
function effectiveCost(t){
    if (t.cost !== null && t.cost !== undefined) return t.cost;
    const c = getCat(t.catId), s = getSub(c, t.subId);
    if (s && s.cost !== null && s.cost !== undefined) return s.cost;
    return c ? c.cost : 2;
}
function dayRec(iso){ return data.days.find(d => d.id === iso) || null; }
function ensureDay(iso){
    let d = dayRec(iso);
    if (!d) { d = { id:iso, sleep:null, body:null, mind:null, spoons:null, debt:0, extras:[], done:[], skipFixed:[] }; data.days.push(d); }
    return d;
}
function hasCheckin(iso){ const d = dayRec(iso); return !!(d && typeof d.spoons === 'number'); }
function fixedFor(iso){
    const dow = isoDow(parseLocalDate(iso)), d = dayRec(iso), skip = d ? d.skipFixed : [];
    return data.fixedCosts.filter(f => !f.days.length || f.days.includes(dow)).map(f => ({ f, skipped:skip.includes(f.id) }));
}
function fixedSum(iso){ return qr(fixedFor(iso).reduce((n, x) => n + (x.skipped ? 0 : x.f.cost), 0)); }
function extrasSum(iso){ const d = dayRec(iso); return d ? qr(d.extras.reduce((n, e) => n + e.cost, 0)) : 0; }
function doneSum(iso){ const d = dayRec(iso); return d ? qr(d.done.reduce((n, e) => n + e.cost, 0)) : 0; }
function spentOn(iso){ return qr(fixedSum(iso) + extrasSum(iso) + doneSum(iso) + tidySum(iso)); }
// Energia "tipica": media degli ultimi 14 check-in (servono almeno 3), altrimenti il massimo
function typicalSpoons(){
    const today = todayStr();
    const recs = data.days.filter(d => typeof d.spoons === 'number' && d.id < today).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 14);
    if (recs.length < 3) return settings().max;
    return Math.round(recs.reduce((n, d) => n + d.spoons, 0) / recs.length);
}
function availableOn(iso){ return hasCheckin(iso) ? dayRec(iso).spoons : typicalSpoons(); }
function budgetOn(iso){ return Math.max(0, availableOn(iso) - settings().reserve); }
function openLoadToday(){
    const today = todayStr();
    return qr(openTasks().filter(t => t.date && t.date <= today).reduce((n, t) => n + effectiveCost(t), 0) + tidyPlannedOn(today));
}
// Carico di un giorno. Oggi: già speso + in programma (compresi i ritardi).
// Giorni futuri: spese fisse + impegni + ricorrenze previste. Passati: speso.
function loadOn(iso, idx){
    const today = todayStr();
    if (iso < today) return spentOn(iso);
    if (iso === today) return spentOn(iso) + openLoadToday();
    const items = (idx && idx.has(iso)) ? idx.get(iso) : (buildIndex(iso, iso).get(iso) || []);
    return qr(spentOn(iso) + items.reduce((n, it) => n + effectiveCost(it.t), 0) + tidyPlannedOn(iso));
}
function loadTagHtml(iso, idx){
    if (!spoonsOn()) return '';
    const today = todayStr();
    if (iso < today && !hasCheckin(iso)) return '';
    const load = loadOn(iso, idx);
    if (iso < today) {
        const av = dayRec(iso).spoons;
        return `<span class="load-tag${load > av ? ' over' : ''}" title="Spesi su disponibili">🥄 ${fmtSp(load)}/${av}</span>`;
    }
    const bud = budgetOn(iso);
    const est = iso === today && hasCheckin(iso) ? '' : '≈';
    return `<span class="load-tag${load > bud ? ' over' : ''}" title="Carico previsto su energie (riserva esclusa)">🥄 ${fmtSp(load)}/${est}${fmtSp(bud)}</span>`;
}
function dayLoadLine(iso, idx){
    if (!spoonsOn()) return '';
    const today = todayStr();
    if (iso < today) {
        if (!hasCheckin(iso)) return '';
        const av = dayRec(iso).spoons, sp = spentOn(iso);
        return `<div class="day-load${sp > av ? ' over' : ''}">Spesi ${fmtSp(sp)} cucchiaini su ${av}</div>`;
    }
    const load = loadOn(iso, idx), bud = budgetOn(iso);
    const what = iso === today && hasCheckin(iso) ? 'disponibili oggi' : 'tipici';
    const over = load - bud;
    return `<div class="day-load${over > 0 ? ' over' : ''}">Carico ${fmtSp(load)} cucchiaini su ${fmtSp(bud)} ${what} (riserva esclusa)${over > 0 ? `: sfori di ${fmtSp(over)}` : ''}</div>`;
}

// ── Check-in del mattino ────────────────────────────────────────────────────
function debtFor(iso){
    if (!settings().debt) return 0;
    const y = shiftDate(iso, -1);
    if (!hasCheckin(y)) return 0;
    const over = Math.round(spentOn(y) - dayRec(y).spoons);
    return clamp(over, 0, Math.ceil(settings().max * 0.25));
}
// Ogni risposta toglie una parte del massimo: tutto "bene" = massimo, tutto "male" = un quarto
function proposeSpoons(ans, debt){
    const max = settings().max;
    const sum = CHECKIN_QS.reduce((n, q) => n + (ans[q.key] || 0), 0);
    const raw = Math.round(max * (1 - (sum / 9) * 0.75));
    return { max, penalty:max - raw, result:Math.max(1, raw - debt) };
}
let ci = null;
function isFirstCheckin(){ return !data.days.some(d => typeof d.spoons === 'number'); }
function maybeCheckin(){
    if (document.querySelector('#modalImport:not(.hidden), #modalPin:not(.hidden)')) { setTimeout(maybeCheckin, 4000); return; }
    if (!spoonsOn()) return;
    const today = todayStr();
    if (hasCheckin(today) || ui.checkinSkip === today || anyModalOpen()) return;
    openCheckin();
}
function openCheckin(){
    const today = todayStr(), d = dayRec(today);
    const redo = hasCheckin(today);
    ci = { ans:{ sleep:d ? d.sleep : null, body:d ? d.body : null, mind:d ? d.mind : null },
        debt:redo ? d.debt : debtFor(today), manual:redo ? d.spoons : null, first:isFirstCheckin() };
    renderCheckin();
    openModal('modalCheckin');
}
function renderCheckin(){
    const p = proposeSpoons(ci.ans, ci.debt);
    const value = ci.manual !== null ? ci.manual : p.result;
    const answered = CHECKIN_QS.every(q => ci.ans[q.key] !== null);
    const parts = [`massimo ${p.max}`];
    if (p.penalty) parts.push(`−${p.penalty} per come stai`);
    if (ci.debt) parts.push(`−${ci.debt} per ieri`);
    if (ci.manual !== null && ci.manual !== p.result) parts.push(`${ci.manual > p.result ? '+' : '−'}${Math.abs(ci.manual - p.result)} correzione tua`);
    $('checkinBody').innerHTML = `
        <div class="modal-title">Come va oggi? ${helpBtn('checkin')}</div>
        ${ci.first ? `<div class="ci-first">
            <p>Prima volta: quanti cucchiaini hai in una giornata <b>buona</b>? Di solito si parte da 12. Puoi cambiarlo quando vuoi in Energia.</p>
            <div class="stepper"><button onclick="stepSetting('max',-1,true)" aria-label="Meno">−</button><span>${settings().max}</span><button onclick="stepSetting('max',1,true)" aria-label="Più">+</button></div>
        </div>` : ''}
        ${CHECKIN_QS.map(q => `<div class="ci-q"><div class="field-label">${q.label}</div>
            <div class="ci-opts">${q.opts.map((o, i) => `<button type="button" class="chip${ci.ans[q.key] === i ? ' on' : ''}" onclick="setCiAns('${q.key}',${i})">${o}</button>`).join('')}</div></div>`).join('')}
        <div class="ci-result${answered ? '' : ' dim'}">
            <button class="ci-step" onclick="stepCi(-1)" aria-label="Meno">−</button>
            <div><div class="ci-num">${value}</div><div class="ci-unit">cucchiaini oggi</div></div>
            <button class="ci-step" onclick="stepCi(1)" aria-label="Più">+</button>
        </div>
        <div class="ci-break">${parts.join(', ')}</div>
        ${ci.debt ? `<div class="sheet-info" style="text-align:center;">Ieri hai sforato: parti con ${ci.debt} in meno. Oggi vacci piano.</div>` : ''}
        <button class="btn btn-primary" onclick="saveCheckin()">${hasCheckin(todayStr()) ? 'Aggiorna' : 'Inizia la giornata'}</button>
        <button class="btn btn-secondary" onclick="skipCheckin()">${hasCheckin(todayStr()) ? 'Annulla' : 'Salta per oggi'}</button>`;
}
function setCiAns(k, i){ ci.ans[k] = i; ci.manual = null; renderCheckin(); }
function stepCi(dir){
    const p = proposeSpoons(ci.ans, ci.debt);
    const cur = ci.manual !== null ? ci.manual : p.result;
    ci.manual = clamp(cur + dir, 0, settings().max + 5);
    renderCheckin();
}
function saveCheckin(){
    const today = todayStr(), d = ensureDay(today);
    const p = proposeSpoons(ci.ans, ci.debt);
    d.sleep = ci.ans.sleep; d.body = ci.ans.body; d.mind = ci.ans.mind;
    d.debt = ci.debt;
    d.spoons = ci.manual !== null ? ci.manual : p.result;
    save(); closeModal('modalCheckin'); render();
    const over = loadOn(today) - budgetOn(today);
    showToast(over > 0 ? `${d.spoons} cucchiaini. Oggi sfori di ${fmtSp(over)}: guarda i consigli` : `${d.spoons} cucchiaini per oggi`);
}
function skipCheckin(){
    if (!hasCheckin(todayStr())) { ui.checkinSkip = todayStr(); saveUi(); }
    closeModal('modalCheckin');
}

// ── Scheda energie in "Oggi" e consigli ─────────────────────────────────────
// Sceglie cosa spostare: mai gli urgenti; prima i meno urgenti; tra questi il
// compito più piccolo che basta a rientrare, altrimenti il più pesante.
function suggestMoves(){
    const today = todayStr();
    if (!hasCheckin(today)) return { excess:0, moves:[] };
    let excess = loadOn(today) - budgetOn(today);
    if (excess <= 0) return { excess:0, moves:[] };
    const pool = openTasks().filter(t => t.date && t.date <= today && t.urg < 3 && effectiveCost(t) > 0);
    const idx = buildIndex(shiftDate(today, 1), shiftDate(today, 21));
    const added = new Map(), moves = [];
    while (excess > 0 && pool.length) {
        const minUrg = Math.min(...pool.map(t => t.urg));
        const group = pool.filter(t => t.urg === minUrg);
        const enough = group.filter(t => effectiveCost(t) >= excess).sort((a, b) => effectiveCost(a) - effectiveCost(b));
        const pick = enough[0] || group.sort((a, b) => effectiveCost(b) - effectiveCost(a))[0];
        pool.splice(pool.indexOf(pick), 1);
        const c = effectiveCost(pick);
        let target = null, best = null, bestFree = -Infinity;
        for (let i = 1; i <= 21; i++) {
            const d = shiftDate(today, i);
            const free = budgetOn(d) - loadOn(d, idx) - (added.get(d) || 0);
            if (free >= c) { target = d; break; }
            if (free > bestFree) { bestFree = free; best = d; }
        }
        target = target || best;
        added.set(target, (added.get(target) || 0) + c);
        moves.push({ t:pick, target, cost:c });
        excess = qr(excess - c);
    }
    return { excess:Math.max(0, excess), moves };
}
function energyCardHtml(){
    if (!spoonsOn()) return '';
    const today = todayStr(), st = settings();
    if (!hasCheckin(today)) return `<div class="energy-card"><div class="energy-empty">
        <span>Fai il check-in per sapere quanti cucchiaini hai oggi.</span>
        <button class="add-btn" onclick="openCheckin()">Check-in</button></div></div>`;
    const S = dayRec(today).spoons, R = Math.min(st.reserve, S);
    const used = spentOn(today), planned = openLoadToday(), total = used + planned;
    const n = Math.max(S, Math.ceil(total - 0.001));
    // Ogni cucchiaino si riempie dal basso: grigio = speso, miele = in programma
    // (albicocca se tocca la riserva, lampone oltre il totale), vuoto = libero.
    const cells = Array.from({ length:n }, (_, i) => {
        const a = clamp(used - i, 0, 1) * 100, b = clamp(total - i, 0, 1) * 100;
        const kind = i >= S ? 'over' : i >= S - R ? 'reserve' : 'norm';
        return `<span class="spoon ${kind}" style="--a:${a}%;--b:${b}%"></span>`;
    }).join('');
    const left = S - used, freeBeyond = S - R - total;
    const { excess, moves } = suggestMoves();
    let status;
    if (moves.length || excess > 0) {
        const tot = total - (S - R);
        status = `<div class="energy-over"><div class="eo-title">Oggi sfori di ${fmtSp(tot)} ${spWord(tot)}${R ? ', riserva compresa' : ''}</div>
            ${moves.length ? `<div class="eo-sub">Ti suggerisco di spostare:</div>
            ${moves.map(m => `<div class="eo-row"><span class="eo-name">${escHtml(m.t.title)} <span class="m-spoon">🥄${fmtSp(m.cost)}</span></span>
                <button class="add-btn" onclick="applyMove(${jsArg(m.t.id)},${jsArg(m.target)})">${escHtml(fmtRel(m.target))}</button></div>`).join('')}
            ${moves.length > 1 ? `<button class="btn btn-secondary" style="margin-top:8px;" onclick="applyAllMoves()">Sposta tutti</button>` : ''}` : ''}
            ${excess > 0 ? `<div class="eo-note">${moves.length ? 'Anche così resti oltre di ' + fmtSp(excess) + ': il resto è urgente.' : 'Quello che resta è urgente.'} Fai solo l’indispensabile e, se puoi, chiedi una mano.</div>` : ''}
        </div>`;
    } else if (freeBeyond >= 0) {
        status = `<div class="energy-ok">${freeBeyond ? `Hai ancora ${fmtSp(freeBeyond)} ${qr(freeBeyond) === 1 ? 'cucchiaino libero' : 'cucchiaini liberi'} oltre la riserva.` : 'Giornata piena ma sostenibile: la riserva è intatta.'}</div>`;
    } else status = '';
    return `<div class="energy-card">
        <div class="energy-top">
            <div><span class="energy-num">${fmtSp(Math.max(0, left))}</span><span class="energy-of">${qr(left) === 1 ? 'cucchiaino rimasto' : 'cucchiaini rimasti'} su ${S}</span></div>
            <span class="energy-acts">${helpBtn('energy')}<button class="link-btn" onclick="setView('energy')">Dettagli</button></span>
        </div>
        <div class="spoon-bar" aria-label="Spesi ${fmtSp(used)}, in programma ${fmtSp(planned)}, disponibili ${S}">${cells}</div>
        <div class="energy-legend"><span><i class="lg spent"></i>Spesi ${fmtSp(used)}</span><span><i class="lg planned"></i>In programma ${fmtSp(planned)}</span><span><i class="lg free"></i>Liberi</span>${R ? `<span><i class="lg reserve"></i>Riserva ${R}</span>` : ''}</div>
        ${status}
        <button class="link-btn" onclick="openExtraQuick()">+ Altro che ti ha stancato oggi</button>
    </div>`;
}
function applyMove(id, iso){
    const t = findTask(id);
    if (!t || !isIso(iso)) return;
    const before = cloneTask(t);
    t.date = iso; t.postponed++;
    save(); render();
    showToast(`Spostato a ${fmtRel(iso)}`, { label:'Annulla', fn:() => restoreTask(before) });
}
function applyAllMoves(){
    const { moves } = suggestMoves();
    if (!moves.length) return;
    const before = moves.map(m => cloneTask(m.t));
    moves.forEach(m => { m.t.date = m.target; m.t.postponed++; });
    save(); render();
    showToast(`${moves.length} impegni spostati`, { label:'Annulla', fn:() => {
        before.forEach(b => { const i = data.tasks.findIndex(x => x.id === b.id); if (i >= 0) data.tasks[i] = b; });
        save(); render();
    } });
}

// ── Calibrazione dei costi ──────────────────────────────────────────────────
function openCalib(taskId, ts, expected){
    const t = findTask(taskId);
    if (!t) return;
    $('calibBody').innerHTML = `
        <div class="modal-title">Quanto ti è costato?</div>
        <p class="confirm-msg" style="margin-bottom:12px;">${escHtml(t.title)}: avevo previsto ${fmtSp(expected)} ${spWord(expected)}.</p>
        <div class="calib-grid">${[0, 0.5, 1, 1.5, 2, 2.5, 3, 4].map(n => `<button class="btn ${n === expected ? 'btn-primary' : 'btn-secondary'}" onclick="calibrate(${jsArg(taskId)},${ts},${n},${expected})">${fmtSp(n)}</button>`).join('')}</div>
        <div class="calib-fine"><span>Altro valore</span>
            <div class="sp-stepper on"><button type="button" onclick="stepCalib(-1)" aria-label="Meno">−</button><span id="calibVal">🥄 ${fmtSp(expected)}</span><button type="button" onclick="stepCalib(1)" aria-label="Più">+</button></div>
            <button class="add-btn" onclick="calibrate(${jsArg(taskId)},${ts},calibVal,${expected})">Salva</button></div>
        <button class="btn btn-secondary" onclick="closeModal('modalCalib')">Come previsto</button>`;
    calibVal = expected;
    openModal('modalCalib');
}
let calibVal = 0;
function stepCalib(dir){ calibVal = clamp(qr(calibVal + dir * 0.25), 0, OTHER_COST_MAX); $('calibVal').textContent = '🥄 ' + fmtSp(calibVal); }
function calibrate(taskId, ts, n, expected){
    n = qr(n);
    const today = todayStr(), d = dayRec(today);
    const entry = d && d.done.find(e => e.ts === ts);
    closeModal('modalCalib');
    if (!entry || n === expected) return;
    entry.cost = n;
    const t = findTask(taskId);
    // Gli impegni che si ripetono imparano il costo vero per la prossima volta
    if (t && t.rec) t.cost = clamp(n, 0, TASK_COST_MAX);
    save(); render();
    showToast(t && t.rec ? `Segnato ${fmtSp(n)}. La prossima volta lo conto ${fmtSp(clamp(n, 0, TASK_COST_MAX))}` : `Segnato: ${fmtSp(n)} ${spWord(n)}`);
}

// ── Vista Energia ───────────────────────────────────────────────────────────
function costOptions(sel){ return OTHER_STEPS.map(n => `<option value="${n}"${n === sel ? ' selected' : ''}>🥄 ${fmtSp(n)}</option>`).join(''); }
function renderEnergyView(area){
    const today = todayStr(), st = settings(), d = dayRec(today), checked = hasCheckin(today);
    const ans = checked ? CHECKIN_QS.filter(q => d[q.key] !== null).map(q => `${q.label.replace('?', '')}: ${q.opts[d[q.key]].toLowerCase()}`) : [];
    const fixed = fixedFor(today);
    const extras = d ? d.extras : [], done = d ? d.done : [];
    area.innerHTML = `
        <div class="block card">
            <div class="block-title"><span>Oggi</span><span class="count">${checked ? `${spentOn(today)} spesi su ${d.spoons}` : ''}</span></div>
            ${checked ? `<div class="e-summary">${ans.length ? escHtml(ans.join('. ')) + '.' : ''}${d.debt ? ` Debito da ieri: −${d.debt}.` : ''}</div>
                <button class="btn btn-secondary" style="margin-top:0;" onclick="openCheckin()">Rifai il check-in</button>`
                : `<button class="btn btn-primary" style="margin-top:0;" onclick="openCheckin()">Fai il check-in</button>`}
            <div class="field-label">Spese fisse di oggi</div>
            ${fixed.length ? fixed.map(x => `<div class="e-row${x.skipped ? ' off' : ''}" onclick="toggleFixedToday(${jsArg(x.f.id)})" role="checkbox" aria-checked="${!x.skipped}">
                <span class="shop-box"></span><span class="e-name">${escHtml(x.f.name)}</span><span class="m-spoon">🥄${fmtSp(x.f.cost)}</span></div>`).join('')
                + `<div class="e-hint">Togli la spunta a quello che oggi non fai (es. niente lezioni).</div>`
                : `<div class="empty-note">Nessuna spesa fissa per oggi.</div>`}
            <div class="field-label">Altro che ti ha stancato oggi</div>
            ${extras.map(e => `<div class="e-row static"><span class="e-name">${escHtml(e.name)}</span><span class="m-spoon">🥄${fmtSp(e.cost)}</span>
                <button class="shop-edit" onclick="removeExtra(${jsArg(e.id)})" aria-label="Elimina">✕</button></div>`).join('')}
            <div class="e-add">
                <input type="text" id="exName" placeholder="Visita, viaggio, esame…" maxlength="50" onkeydown="if(event.key==='Enter'){event.preventDefault();addExtra();}">
                <select class="styled-select" id="exCost" aria-label="Cucchiaini">${costOptions(1)}</select>
                <button class="add-btn" onclick="addExtra()">Aggiungi</button>
            </div>
            ${done.length ? `<div class="field-label">Fatti oggi</div>${done.map(e => `<div class="e-row static"><span class="e-name">${escHtml(e.title)}</span><span class="m-spoon">🥄${fmtSp(e.cost)}</span></div>`).join('')}` : ''}
        </div>
        <div class="block card"><div class="block-title"><span>Andamento</span><span class="count">14 giorni</span></div>${energyChartHtml()}</div>
        <div class="block card"><div class="block-title"><span>Spese fisse</span></div>
            ${data.fixedCosts.map(f => `<div class="e-row" onclick="openFixedModal(${jsArg(f.id)})"><span class="e-name">${escHtml(f.name)}
                <span class="e-days">${f.days.length ? f.days.map(n => ISO_DOW_LABELS[n].toLowerCase()).join(', ') : 'ogni giorno'}</span></span><span class="m-spoon">🥄${fmtSp(f.cost)}</span></div>`).join('')
                || `<div class="empty-note">Nessuna spesa fissa. Aggiungi le cose che fai quasi ogni giorno: igiene, lezioni, lavoro.</div>`}
            <button class="btn btn-secondary" onclick="openFixedModal()">+ Spesa fissa</button>
        </div>
        <div class="block card"><div class="block-title"><span>Impostazioni</span></div>
            <div class="set-row"><div><div class="set-name">Giornata buona</div><div class="set-desc">Cucchiaini quando stai bene</div></div>
                <div class="stepper"><button onclick="stepSetting('max',-1)" aria-label="Meno">−</button><span>${st.max}</span><button onclick="stepSetting('max',1)" aria-label="Più">+</button></div></div>
            <div class="set-row"><div><div class="set-name">Riserva</div><div class="set-desc">Cucchiaini da non pianificare mai</div></div>
                <div class="stepper"><button onclick="stepSetting('reserve',-1)" aria-label="Meno">−</button><span>${st.reserve}</span><button onclick="stepSetting('reserve',1)" aria-label="Più">+</button></div></div>
            <label class="check-row set-check"><input type="checkbox" ${st.debt ? 'checked' : ''} onchange="setSettingFlag('debt',this.checked)">
                <span><b>Debito</b>: se sfori, il giorno dopo parti con qualche cucchiaino in meno (al massimo un quarto)</span></label>
            <label class="check-row set-check"><input type="checkbox" ${st.calib ? 'checked' : ''} onchange="setSettingFlag('calib',this.checked)">
                <span><b>Calibrazione</b>: dopo ogni impegno fatto, chiedimi quanto mi è costato davvero</span></label>
        </div>`;
}
function energyChartHtml(){
    const today = todayStr(), st = settings();
    const days = Array.from({ length:14 }, (_, i) => shiftDate(today, i - 13));
    const recs = days.map(iso => ({ iso, av:hasCheckin(iso) ? dayRec(iso).spoons : null, sp:spentOn(iso) }));
    const withData = recs.filter(r => r.av !== null);
    if (withData.length < 2) return `<div class="empty-note">Il grafico compare dopo qualche giorno di check-in.</div>`;
    const top = Math.max(st.max, ...withData.map(r => Math.max(r.av, r.sp)), 1);
    const bars = recs.map(r => {
        const dt = parseLocalDate(r.iso);
        const lbl = `<span class="ch-lbl${r.iso === today ? ' today' : ''}">${dt.getDate()}</span>`;
        if (r.av === null) return `<div class="ch-col">${'<div class="ch-area"></div>'}${lbl}</div>`;
        const over = r.sp > r.av;
        return `<div class="ch-col" title="${fmtDate(r.iso)}: spesi ${r.sp} su ${r.av}"><div class="ch-area">
            <div class="ch-av" style="height:${r.av / top * 100}%"></div>
            <div class="ch-sp${over ? ' over' : ''}" style="height:${Math.min(r.sp, top) / top * 100}%"></div></div>${lbl}</div>`;
    }).join('');
    const avg = withData.reduce((n, r) => n + r.av, 0) / withData.length;
    const overDays = withData.filter(r => r.sp > r.av).length;
    // Giorno della settimana più faticoso (ultime 8 settimane, servono dati sufficienti)
    let pattern = '';
    const since = shiftDate(today, -56);
    const byDow = {};
    data.days.filter(d => typeof d.spoons === 'number' && d.id >= since).forEach(d => {
        const w = isoDow(parseLocalDate(d.id));
        (byDow[w] = byDow[w] || []).push(d.spoons);
    });
    const dows = Object.keys(byDow).filter(k => byDow[k].length >= 2);
    if (dows.length >= 4) {
        const avgOf = k => byDow[k].reduce((a, b) => a + b, 0) / byDow[k].length;
        const worst = dows.reduce((a, b) => avgOf(a) <= avgOf(b) ? a : b);
        const all = dows.reduce((n, k) => n + avgOf(k), 0) / dows.length;
        if (all - avgOf(worst) >= 1) pattern = `<div class="e-hint">Di solito il giorno con meno energie è ${+worst === 7 ? 'la' : 'il'} ${DOW_FULL[worst % 7].toLowerCase()} (in media ${avgOf(worst).toFixed(1).replace('.', ',')}). Tienilo leggero.</div>`;
    }
    return `<div class="chart">${bars}</div>
        <div class="energy-legend"><span><i class="lg avail"></i>Disponibili</span><span><i class="lg spent-fill"></i>Spesi</span><span><i class="lg over"></i>Sforato</span></div>
        <div class="e-hint">Media disponibili: ${avg.toFixed(1).replace('.', ',')}. Giorni sforati: ${overDays} su ${withData.length}.</div>${pattern}`;
}
function stepSetting(key, dir, inCheckin){
    const st = settings();
    if (key === 'max') st.max = clamp(st.max + dir, 4, 40);
    else st.reserve = clamp(st.reserve + dir, 0, Math.min(10, st.max - 1));
    save();
    if (inCheckin) { ci.manual = null; renderCheckin(); _pendingRender = true; }
    else render();
}
function setSettingFlag(key, val){ settings()[key] = !!val; save(); }
function toggleFixedToday(id){
    const d = ensureDay(todayStr());
    d.skipFixed = d.skipFixed.includes(id) ? d.skipFixed.filter(x => x !== id) : [...d.skipFixed, id];
    save(); render();
}
function addExtra(){
    const name = $('exName').value.trim();
    if (!name) { $('exName').focus(); return; }
    ensureDay(todayStr()).extras.push({ id:uid(), name, cost:normCost($('exCost').value, 0.25, OTHER_COST_MAX) ?? 1 });
    save(); render();
    showToast(`${name} aggiunto`);
}
function removeExtra(id){
    const d = dayRec(todayStr());
    if (!d) return;
    d.extras = d.extras.filter(e => e.id !== id);
    save(); render();
}
function openExtraQuick(){ setView('energy'); setTimeout(() => { const i = $('exName'); if (i) { i.scrollIntoView({ block:'center' }); i.focus(); } }, 50); }

// ── Spese fisse ─────────────────────────────────────────────────────────────
let editingFixedId = null, fxDays = [], fxCost = 1;
function openFixedModal(id){
    const f = id ? data.fixedCosts.find(x => x.id === id) : null;
    editingFixedId = f ? f.id : null;
    fxDays = f ? [...f.days] : [];
    fxCost = f ? f.cost : 1;
    $('fxTitle').textContent = f ? 'Spesa fissa' : 'Nuova spesa fissa';
    $('fxName').value = f ? f.name : '';
    $('fxDelete').classList.toggle('hidden', !f);
    renderFixedForm();
    openModal('modalFixed');
}
function renderFixedForm(){
    $('fxCost').innerHTML = [0.5, 1, 2, 3].map(n => `<button type="button" class="chip${fxCost === n ? ' on' : ''}" onclick="fxCost=${n};renderFixedForm()">${fmtSp(n)}</button>`).join('') +
        `<div class="sp-stepper on"><button type="button" onclick="fxCost=clamp(qr(fxCost-0.25),0.25,OTHER_COST_MAX);renderFixedForm()" aria-label="Meno">−</button><span>🥄 ${fmtSp(fxCost)}</span><button type="button" onclick="fxCost=clamp(qr(fxCost+0.25),0.25,OTHER_COST_MAX);renderFixedForm()" aria-label="Più">+</button></div>`;
    $('fxDays').innerHTML = [1,2,3,4,5,6,7].map(d => `<button type="button" class="chip${fxDays.includes(d) ? ' on' : ''}" onclick="toggleFxDay(${d})">${ISO_DOW_LABELS[d]}</button>`).join('');
    $('fxHint').textContent = fxDays.length ? '' : 'Nessun giorno scelto: vale tutti i giorni.';
}
function toggleFxDay(d){ fxDays = fxDays.includes(d) ? fxDays.filter(x => x !== d) : [...fxDays, d].sort((a, b) => a - b); renderFixedForm(); }
function saveFixed(){
    const name = $('fxName').value.trim();
    if (!name) { showToast('⚠ Dai un nome alla spesa fissa'); return; }
    if (editingFixedId) {
        const f = data.fixedCosts.find(x => x.id === editingFixedId);
        if (f) Object.assign(f, { name, cost:fxCost, days:[...fxDays] });
    } else data.fixedCosts.push({ id:uid(), name, cost:fxCost, days:[...fxDays] });
    save(); closeModal('modalFixed'); render();
}
function deleteFixed(){
    const f = data.fixedCosts.find(x => x.id === editingFixedId);
    if (!f) return;
    confirmDialog({ title:'Eliminare?', msg:`“${f.name}” non verrà più conteggiata.` }, () => {
        data.fixedCosts = data.fixedCosts.filter(x => x.id !== f.id);
        save(); closeModal('modalFixed'); render();
    });
}

// ═══════════════════════════════════════════════════════════════════════════
//  STANZE (condivise tra Progetti e Riordino)
// ═══════════════════════════════════════════════════════════════════════════
function sortedRooms(){ return [...data.rooms].sort((a, b) => a.order - b.order); }
function getRoom(id){ return id ? data.rooms.find(r => r.id === id) || null : null; }
function openRoomsModal(){ renderRoomsBody(); openModal('modalRooms'); }
function renderRoomsBody(){
    const rooms = sortedRooms();
    $('roomsBody').innerHTML = rooms.map((r, i) => {
        const a = jsArg(r.id);
        return `<div class="mg-cat"><div class="mg-row">
            <button class="mg-icon" onclick="openRoomIcon(${a})" aria-label="Cambia icona">${roomIconHtml(r, 'sm')}</button>
            <input type="text" value="${escHtml(r.name)}" maxlength="40" onchange="renameRoom(${a},this.value)" aria-label="Nome stanza">
            <button class="mg-btn" onclick="moveRoom(${a},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Sposta su">▲</button>
            <button class="mg-btn" onclick="moveRoom(${a},1)" ${i === rooms.length - 1 ? 'disabled' : ''} aria-label="Sposta giù">▼</button>
            <button class="mg-btn danger" onclick="deleteRoom(${a})" aria-label="Elimina">✕</button>
        </div></div>`;
    }).join('') + `<div class="mg-row" style="margin-top:14px;">
        <input type="text" id="newRoom" placeholder="Nuova stanza (es. balcone, cameretta)" maxlength="40" onkeydown="if(event.key==='Enter'){event.preventDefault();addRoom();}">
        <button class="add-btn" onclick="addRoom()">Aggiungi</button></div>`;
}
function roomsChanged(){ save(); renderRoomsBody(); _pendingRender = true; }
function addRoom(){
    const name = $('newRoom').value.trim();
    if (!name) return;
    const maxO = data.rooms.reduce((m, r) => Math.max(m, r.order), -1);
    data.rooms.push({ id:uid(), name, order:maxO + 1, notes:'', icon:null, pins:[] });
    roomsChanged();
}
// Rinominando una stanza con l'icona automatica, l'icona segue il nome nuovo
function renameRoom(id, v){ const r = getRoom(id); v = String(v).trim(); if (r && v) { r.name = v; save(); _pendingRender = true; if (!r.icon && $('roomsBody')) renderRoomsBody(); } }

// ── Icona della stanza ──────────────────────────────────────────────────────
let iconRoomId = null;
function openRoomIcon(id){
    const r = getRoom(id);
    if (!r) return;
    iconRoomId = id;
    const cur = r.icon, guess = guessRoomIcon(r.name);
    $('roomIconBody').innerHTML = `<div class="modal-title">Icona di “${escHtml(r.name)}”</div>
        <div class="icon-grid">${Object.keys(ROOM_ICONS).map(k => `<button class="icon-pick${cur === k ? ' on' : ''}" onclick="setRoomIcon(${jsArg(k)})">${roomIconSvg(k)}<span>${escHtml(ROOM_ICONS[k].n)}</span></button>`).join('')}</div>
        <button class="btn btn-secondary${cur ? '' : ' is-on'}" onclick="setRoomIcon(null)">${cur ? 'Torna a quella automatica' : 'Automatica, dal nome'} ${roomIconSvg(guess, 'xs')}</button>
        <button class="btn btn-secondary" onclick="closeModal('modalRoomIcon')">Chiudi</button>`;
    openModal('modalRoomIcon');
}
function setRoomIcon(k){
    const r = getRoom(iconRoomId);
    if (!r) return;
    r.icon = k && ROOM_ICONS[k] ? k : null;
    save(); closeModal('modalRoomIcon');
    if (!$('modalRooms').classList.contains('hidden')) renderRoomsBody();
    _pendingRender = true; flushPendingRender();
}
function moveRoom(id, dir){
    const rooms = sortedRooms(), i = rooms.findIndex(r => r.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= rooms.length) return;
    [rooms[i], rooms[j]] = [rooms[j], rooms[i]];
    rooms.forEach((r, k) => { if (r.order !== k) r.order = k; });
    roomsChanged();
}
function deleteRoom(id){
    const r = getRoom(id);
    if (!r) return;
    const nt = data.tasks.filter(t => t.roomId === id).length, np = data.photos.filter(p => p.roomId === id).length;
    const what = [nt ? `${nt} ${nt === 1 ? 'cosa da fare' : 'cose da fare'}` : '', np ? `${np} foto` : ''].filter(Boolean).join(' e ');
    confirmDialog({ title:'Eliminare?', msg:`La stanza “${r.name}” verrà eliminata${what ? `, con ${what}` : ''}. Lo storico del riordino resta.` }, () => {
        data.projects.forEach(p => { if (p.roomId === id) p.roomId = null; });
        data.tasks = data.tasks.filter(t => t.roomId !== id);
        data.photos.filter(p => p.roomId === id).forEach(p => { idbDel('blobs', p.id); idbDel('thumbs', p.id); deleteDrivePhoto(p.driveId); });
        data.photos = data.photos.filter(p => p.roomId !== id);
        if (ui.roomId === id) { ui.roomId = null; saveUi(); }
        data.rooms = data.rooms.filter(x => x.id !== id);
        if (ui.tidyRoom === id) { ui.tidyRoom = null; saveUi(); }
        roomsChanged();
    });
}

// ═══════════════════════════════════════════════════════════════════════════
//  STANZE: cose da fare, foto, disegni e scritte sopra le foto
// ═══════════════════════════════════════════════════════════════════════════
const PHOTO_KINDS = { now:'Adesso', goal:'Obiettivo', idea:'Idea' };
const PEN_COLORS = ['#ffffff','#ffd54a','#ff5a5f','#7ed957','#4aa8ff','#111111'];
const PEN_SIZES = { 1:'Fine', 2:'Medio', 4:'Grosso' };
function roomTasks(id){ return data.tasks.filter(t => t.roomId === id).sort((a, b) => (a.order - b.order) || ((a.created || 0) - (b.created || 0))); }
function roomPhotos(id){ return data.photos.filter(p => p.roomId === id).sort((a, b) => b.created - a.created); }
function roomCover(id){ const ph = roomPhotos(id); return ph.find(p => p.kind === 'goal') || ph.find(p => p.kind === 'idea') || ph[0] || null; }
function roomStats(id){
    const ts = roomTasks(id), open = ts.filter(t => !t.done);
    return { total:ts.length, open:open.length, done:ts.length - open.length, left:qr(open.reduce((n, t) => n + effectiveCost(t), 0)) };
}
function getPhoto(id){ return data.photos.find(p => p.id === id) || null; }
function fillRoomSelect(selected){
    const sel = $('tRoom');
    sel.innerHTML = `<option value="">Nessuna stanza</option>` + sortedRooms().map(r => `<option value="${escHtml(r.id)}"${r.id === selected ? ' selected' : ''}>${escHtml(r.name)}</option>`).join('');
}
function openRoom(id){ ui.roomId = id; saveUi(); window.scrollTo(0, 0); render(); }
function closeRoom(){ ui.roomId = null; saveUi(); render(); }

function renderRooms(app){
    const r = getRoom(ui.roomId);
    if (r) { renderRoomDetail(app, r); return; }
    if (ui.roomId) { ui.roomId = null; saveUi(); }
    const rooms = sortedRooms();
    app.innerHTML = `
        <div class="sec-head"><div><div class="sec-title">Stanze ${helpBtn('rooms')}</div><div class="sec-sub">Cosa fare in ogni stanza, con le foto di com’è e di come la vorresti</div></div>
            <button class="add-btn" onclick="openRoomsModal()">Modifica</button></div>
        <div class="room-list">${rooms.map(x => {
            const st = roomStats(x.id), cover = roomCover(x.id), nph = roomPhotos(x.id).length;
            const pct = st.total ? Math.round(st.done / st.total * 100) : 0;
            return `<div class="room-tile" onclick="openRoom(${jsArg(x.id)})">
                <div class="room-cover${cover ? '' : ' no-photo'}" style="--ic:${CAT_COLORS[(ROOM_ICONS[roomIconKey(x)] || ROOM_ICONS.house).c % CAT_COLORS.length]}">${cover ? photoMediaHtml(cover, 'thumb') + roomIconHtml(x, 'badge') : roomIconHtml(x, 'big')}</div>
                <div class="room-info"><div class="room-tname">${escHtml(x.name)}</div>
                    <div class="room-tmeta">${st.open ? `${st.open} da fare` : st.total ? 'tutto fatto ✓' : 'niente in lista'}${nph ? ` · ${nph} foto` : ''}${x.pins.length ? ` · ${x.pins.length} ${x.pins.length === 1 ? 'ispirazione' : 'ispirazioni'}` : ''}</div>
                    ${st.total ? `<div class="progress"><span style="width:${pct}%"></span></div>` : ''}</div></div>`;
        }).join('') || `<div class="empty-note">Nessuna stanza. Tocca “Modifica” per aggiungerne.</div>`}</div>`;
    hydratePhotos(app);
}
// Foto + disegni sovrapposti (stessa resa nelle miniature e nel visore)
function photoMediaHtml(p, size){
    return `<img data-photo="${escHtml(p.id)}" data-size="${size}" alt="">
        <svg class="annot" viewBox="0 0 ${p.w} ${p.h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${annotInner(p)}</svg>`;
}
function photoTileHtml(p){
    const drawn = p.strokes.length || p.texts.length;
    return `<div class="photo-tile" onclick="openViewer(${jsArg(p.id)})">${photoMediaHtml(p, 'thumb')}
        <span class="photo-kind k-${p.kind}">${PHOTO_KINDS[p.kind]}</span>${drawn ? '<span class="photo-drawn">✎</span>' : ''}
        ${p.caption ? `<span class="photo-cap">${escHtml(p.caption)}</span>` : ''}</div>`;
}
function stepRowHtml(t, i, n){
    const a = jsArg(t.id);
    const meta = spoonsOn() ? [`🥄${fmtSp(effectiveCost(t))}`] : [];
    if (t.date) meta.push(fmtRel(t.date) + (t.time ? ' ' + t.time : ''));
    if (t.rec) meta.push('↻ ' + recLabel(t.rec));
    return `<div class="step-row${t.done ? ' done' : ''}">
        <button class="task-check${t.done ? ' checked' : ''}" style="--c:var(--accent)" onclick="${t.done ? `reopenTask(${a})` : `completeTask(${a})`}" aria-label="${t.done ? 'Riapri' : 'Fatto'}">${t.done ? '✓' : ''}</button>
        <div class="step-body" onclick="openTaskSheet(${a})"><div class="step-title">${escHtml(t.title)}</div><div class="task-meta">${meta.map(m => `<span>${escHtml(m)}</span>`).join('')}</div></div>
        ${t.done ? '' : `<div class="step-move"><button onclick="moveStep(${a},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Sposta su">▲</button><button onclick="moveStep(${a},1)" ${i === n - 1 ? 'disabled' : ''} aria-label="Sposta giù">▼</button></div>`}
    </div>`;
}
let stepCost = 1;
function renderRoomDetail(app, r){
    const a = jsArg(r.id);
    const tasks = roomTasks(r.id), open = tasks.filter(t => !t.done), done = tasks.filter(t => t.done);
    const photos = roomPhotos(r.id), filt = ui.photoFilter || 'all';
    const shown = filt === 'all' ? photos : photos.filter(p => p.kind === filt);
    const st = roomStats(r.id);
    const cnt = k => k === 'all' ? photos.length : photos.filter(p => p.kind === k).length;
    app.innerHTML = `
        <button class="link-btn back" onclick="closeRoom()">‹ Stanze</button>
        <div class="sec-head" style="margin-top:4px;"><div class="room-head"><button class="room-head-icon" onclick="openRoomIcon(${a})" aria-label="Cambia icona">${roomIconHtml(r, 'md')}</button><div><div class="sec-title">${escHtml(r.name)} ${helpBtn('room')}</div>
            <div class="sec-sub">${st.total ? `${st.done} di ${st.total} fatte${st.left && spoonsOn() ? ` · mancano ${fmtSp(st.left)} cucchiaini` : ''}` : 'Aggiungi foto e cose da fare'}</div></div></div></div>
        <div class="block card">
            <div class="block-title"><span>Foto</span><button class="add-btn" onclick="pickPhoto()">+ Foto</button></div>
            ${photos.length ? `<div class="chip-row">${['all','now','goal','idea'].map(k => `<button class="chip${filt === k ? ' on' : ''}" onclick="ui.photoFilter='${k}';saveUi();render()">${k === 'all' ? 'Tutte' : PHOTO_KINDS[k]} · ${cnt(k)}</button>`).join('')}</div>
                <div class="photo-grid">${shown.map(photoTileHtml).join('') || `<div class="empty-note">Nessuna foto di questo tipo.</div>`}</div>`
                : `<div class="empty-note">Fotografa com’è adesso e aggiungi immagini di come la vorresti. Sopra puoi scrivere e disegnare, anche con la pennina.</div>`}
        </div>
        ${pinsBlockHtml(r)}
        <div class="block card">
            <div class="block-title"><span>Da fare</span><span class="count">${open.length || ''}</span></div>
            ${open.map((t, i) => stepRowHtml(t, i, open.length)).join('') || `<div class="empty-note">Niente in lista.</div>`}
            <div class="step-add">
                <input type="text" id="stepTitle" placeholder="Cosa c’è da fare? (es. montare il Kallax)" maxlength="140" onkeydown="if(event.key==='Enter'){event.preventDefault();addRoomTask();}">
                <div class="sp-stepper on${spoonsOn() ? '' : ' hidden'}"><button type="button" onclick="stepCost=clamp(qr(stepCost-0.25),0,TASK_COST_MAX);$('stepCostVal').textContent='🥄 '+fmtSp(stepCost)" aria-label="Meno">−</button><span id="stepCostVal">🥄 ${fmtSp(stepCost)}</span><button type="button" onclick="stepCost=clamp(qr(stepCost+0.25),0,TASK_COST_MAX);$('stepCostVal').textContent='🥄 '+fmtSp(stepCost)" aria-label="Più">+</button></div>
                <button class="add-btn" onclick="addRoomTask()">Aggiungi</button>
            </div>
            <div class="e-hint">Le cose senza data restano qui. Toccane una e scegli un giorno: finirà negli impegni e nelle energie.</div>
        </div>
        ${done.length ? `<div class="block card"><div class="block-title"><span>Fatte</span><button class="link-btn danger" onclick="clearRoomDone(${a})">Svuota</button></div>${done.map((t, i) => stepRowHtml(t, i, done.length)).join('')}</div>` : ''}
        <div class="block card"><div class="block-title"><span>Note</span></div>
            <textarea id="roomNotes" placeholder="Come la vorresti? Misure, colori, idee…" onchange="saveRoomNotes(${a},this.value)">${escHtml(r.notes)}</textarea></div>`;
    hydratePhotos(app);
    buildPinEmbeds();
}
function addRoomTask(){
    const inp = $('stepTitle'), title = inp ? inp.value.trim() : '';
    if (!title) { if (inp) inp.focus(); return; }
    const r = getRoom(ui.roomId);
    if (!r) return;
    const now = Date.now();
    data.tasks.push({ id:uid(), title, catId:null, subId:null, urg:1, cost:stepCost, roomId:r.id, projectId:null, date:null, time:null, notes:'',
        rec:null, sched:null, anchor:null, postponed:0, log:[], done:false, doneAt:null, created:now, order:now });
    save(); render();
    const again = $('stepTitle'); if (again) again.focus();
}
function moveStep(id, dir){
    const t = findTask(id);
    if (!t || !t.roomId) return;
    const open = roomTasks(t.roomId).filter(x => !x.done);
    const i = open.findIndex(x => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= open.length) return;
    [open[i], open[j]] = [open[j], open[i]];
    open.forEach((x, k) => { x.order = k; });
    save(); render();
}
function clearRoomDone(roomId){
    const n = roomTasks(roomId).filter(t => t.done).length;
    confirmDialog({ title:'Svuotare?', msg:`Tolgo ${n} ${n === 1 ? 'cosa fatta' : 'cose fatte'} dalla lista di questa stanza.`, ok:'Svuota' }, () => {
        data.tasks = data.tasks.filter(t => !(t.roomId === roomId && t.done));
        save(); render();
    });
}
function saveRoomNotes(id, v){ const r = getRoom(id); if (r) { r.notes = String(v); save(); } }

// ═══════════════════════════════════════════════════════════════════════════
//  ISPIRAZIONI: bacheche e Pin di Pinterest (o altri link) per ogni stanza
// ═══════════════════════════════════════════════════════════════════════════
const PIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#e60023"/><path fill="#fff" d="M12.3 5.5c-3.8 0-5.8 2.6-5.8 4.9 0 1.4.5 2.6 1.6 3 .2.1.3 0 .4-.2l.2-.6c0-.2 0-.3-.1-.5-.3-.4-.6-.9-.6-1.7 0-2.1 1.6-4 4.2-4 2.3 0 3.5 1.4 3.5 3.2 0 2.4-1.1 4.5-2.7 4.5-.9 0-1.5-.7-1.3-1.6.3-1 .7-2.2.7-2.9 0-.7-.4-1.2-1.1-1.2-.9 0-1.6.9-1.6 2.2 0 .8.3 1.3.3 1.3l-1.1 4.6c-.3 1.4 0 3 0 3.2 0 .1.1.1.2 0 .1-.1 1.1-1.4 1.4-2.6l.6-2.2c.3.5 1.1 1 2 1 2.6 0 4.3-2.4 4.3-5.5 0-2.4-2-4.6-5.1-4.6z"/></svg>';
const LINK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="var(--accent-dim)"/><path d="M10.5 13.5l3-3M9.2 11.2l-1.4 1.4a2.5 2.5 0 0 0 3.6 3.6l1.4-1.4M14.8 12.8l1.4-1.4a2.5 2.5 0 0 0-3.6-3.6l-1.4 1.4" fill="none" stroke="var(--accent-ink)" stroke-width="1.6" stroke-linecap="round"/></svg>';
// Prende il primo link da un testo condiviso ("Guarda questo Pin… https://pin.it/abc")
function extractUrl(text){
    const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i) || String(text || '').match(/\b(?:pin\.it|(?:[a-z]{2,3}\.)?pinterest\.[a-z.]{2,8})\/[^\s<>"']+/i);
    if (!m) return '';
    let u = m[0].replace(/[).,;!?]+$/, '');
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u.replace(/^http:\/\//i, 'https://');
}
function isPinterestUrl(u){ return /^https:\/\/(?:[a-z0-9-]+\.)*(?:pinterest\.[a-z.]{2,8}|pin\.it)\//i.test(u); }
// board | pin | short | profile | other — l'anteprima funziona solo con bacheche e Pin col link completo
function pinInfo(url){
    let u;
    try { u = new URL(url); } catch (_) { return { kind:'other', label:'Link', host:'' }; }
    const host = u.hostname.replace(/^www\./, '');
    if (!isPinterestUrl(url)) return { kind:'other', label:host, host };
    if (/^pin\.it$/i.test(host)) return { kind:'short', label:'Link breve di Pinterest', host };
    const seg = u.pathname.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (_) { return x; } });
    if (seg[0] === 'pin' && /^\d+$/.test(seg[1] || '')) return { kind:'pin', label:'Pin', host, embed:`https://www.pinterest.com/pin/${seg[1]}/` };
    const reserved = ['pin','search','ideas','today','explore','_','categories','topics','settings','business'];
    if (seg.length >= 2 && !reserved.includes(seg[0])) {
        const name = seg[1].replace(/[-_]+/g, ' ').trim();
        return { kind:'board', label:'Bacheca', host, name:name.charAt(0).toUpperCase() + name.slice(1),
            embed:`https://www.pinterest.com/${encodeURIComponent(seg[0])}/${encodeURIComponent(seg[1])}/${seg[2] && !['pins','more_ideas'].includes(seg[2]) ? encodeURIComponent(seg[2]) + '/' : ''}` };
    }
    if (seg.length === 1 && !reserved.includes(seg[0])) return { kind:'profile', label:'Profilo', host, name:seg[0] };
    return { kind:'other', label:'Pinterest', host };
}
function pinTitle(p){ const inf = pinInfo(p.url); return p.title || inf.name || (inf.kind === 'pin' ? 'Un Pin' : inf.kind === 'short' ? 'Ispirazione da Pinterest' : inf.host || 'Link'); }
function pinsBlockHtml(r){
    const a = jsArg(r.id), w = Math.max(220, Math.min(560, (document.documentElement.clientWidth || 380) - 72));
    const canPreview = r.pins.some(p => pinInfo(p.url).embed);
    return `<div class="block card">
        <div class="block-title"><span>Ispirazioni</span><button class="add-btn" onclick="openPinModal(null,${a})">+ Pinterest</button></div>
        ${r.pins.length ? r.pins.map(p => {
            const inf = pinInfo(p.url), pa = jsArg(p.id);
            const embed = ui.pinPreview && inf.embed
                ? `<div class="pin-embed">${inf.kind === 'board'
                    ? `<a data-pin-do="embedBoard" data-pin-board-width="${w}" data-pin-scale-height="${Math.round(w * 0.62)}" data-pin-scale-width="80" href="${escHtml(inf.embed)}">Anteprima non disponibile adesso: apri la bacheca.</a>`
                    : `<a data-pin-do="embedPin" data-pin-width="medium" href="${escHtml(inf.embed)}">Anteprima non disponibile adesso: apri il Pin.</a>`}</div>` : '';
            return `<div class="pin-card">
                <div class="pin-head">
                    <span class="pin-logo">${inf.host && isPinterestUrl(p.url) ? PIN_SVG : LINK_SVG}</span>
                    <div class="pin-txt"><b>${escHtml(pinTitle(p))}</b><small>${escHtml(inf.label)}${inf.kind === 'short' && ui.pinPreview ? ', senza anteprima' : ''}</small></div>
                    <a class="add-btn" href="${escHtml(p.url)}" target="_blank" rel="noopener">Apri</a>
                    <button class="shop-edit" onclick="openPinModal(${pa},${a})" aria-label="Modifica">⋯</button>
                </div>${embed}</div>`;
        }).join('') + (canPreview ? `<button class="link-btn pin-toggle" onclick="ui.pinPreview=!ui.pinPreview;saveUi();render()">${ui.pinPreview ? 'Nascondi le anteprime' : 'Mostra le anteprime'}</button>` : '')
        : `<div class="empty-note">Collega le bacheche di Pinterest con le idee per questa stanza: le apri con un tocco e, se sono pubbliche, le vedi anche qui. Dall’app Pinterest puoi anche <b>condividere</b> una bacheca o un Pin direttamente a Casa Hub.</div>`}
    </div>`;
}
// Script ufficiale di Pinterest per le anteprime: caricato solo se servono
let _pinJs = null;
function loadPinterest(){
    if (_pinJs) return _pinJs;
    _pinJs = new Promise((res, rej) => {
        const sc = document.createElement('script');
        sc.async = true; sc.src = 'https://assets.pinterest.com/js/pinit.js';
        sc.setAttribute('data-pin-build', 'casaPinBuild');
        sc.onload = res;
        sc.onerror = () => { _pinJs = null; sc.remove(); rej(new Error('pinit')); };
        document.head.appendChild(sc);
    });
    return _pinJs;
}
function buildPinEmbeds(){
    if (!ui.pinPreview || !navigator.onLine || !document.querySelector('a[data-pin-do]')) return;
    loadPinterest().then(() => {
        if (typeof window.casaPinBuild === 'function') window.casaPinBuild();
        else if (window.PinUtils && typeof window.PinUtils.build === 'function') window.PinUtils.build();
    }).catch(() => {});
}

let editingPin = null; // { roomId, pinId }
function openPinModal(pinId, roomId, preset){
    const r = getRoom(roomId);
    const p = r && pinId ? r.pins.find(x => x.id === pinId) : null;
    editingPin = { roomId:r ? r.id : null, pinId:p ? p.id : null };
    $('pinUrl').value = p ? p.url : (preset && preset.url) || '';
    $('pinTitle').value = p ? p.title : (preset && preset.title) || '';
    const rooms = sortedRooms();
    let pre = r;
    if (!pre && preset) {
        const hay = normName(`${preset.title || ''} ${pinInfo(preset.url).name || ''}`);
        pre = rooms.find(x => hay.includes(normName(x.name))) || rooms.find(x => { const w = normName(x.name).split(/\s+/)[0]; return w.length >= 4 && hay.includes(w); }) || null;
    }
    $('pinRoom').innerHTML = (r ? '' : `<option value=""${pre ? '' : ' selected'}>In quale stanza?</option>`) + rooms.map(x => `<option value="${escHtml(x.id)}"${pre && x.id === pre.id ? ' selected' : ''}>${escHtml(x.name)}</option>`).join('');
    $('pinRoomWrap').classList.toggle('hidden', !!r && !p && !preset); // modificando puoi spostarla in un'altra stanza
    $('pinModalTitle').textContent = p ? 'Ispirazione' : preset ? 'Salva in una stanza' : 'Nuova ispirazione';
    $('pinDelete').classList.toggle('hidden', !p);
    updatePinHint();
    openModal('modalPin');
}
function updatePinHint(){
    const u = extractUrl($('pinUrl').value), inf = u ? pinInfo(u) : null;
    $('pinHint').textContent = !u ? 'Su Pinterest: apri la bacheca, tocca Condividi → Copia link e incollalo qui.'
        : inf.kind === 'board' ? `Bacheca “${inf.name}”: se è pubblica la vedi in anteprima.`
        : inf.kind === 'pin' ? 'Un Pin: lo vedi in anteprima.'
        : inf.kind === 'short' ? 'Link breve: si apre nell’app Pinterest. Per l’anteprima serve il link completo della bacheca (dal browser).'
        : inf.kind === 'profile' ? 'Profilo Pinterest: si apre con un tocco.'
        : 'Link salvato: si apre con un tocco.';
}
function savePin(){
    const url = extractUrl($('pinUrl').value);
    if (!url) { showToast('⚠ Incolla un link (https://…)'); return; }
    const roomId = $('pinRoom').value || editingPin.roomId;
    const r = getRoom(roomId);
    if (!r) { showToast('⚠ Scegli la stanza'); return; }
    const title = $('pinTitle').value.trim().slice(0, 80);
    const old = editingPin.roomId ? getRoom(editingPin.roomId) : null;
    let p = old && editingPin.pinId ? old.pins.find(x => x.id === editingPin.pinId) : null;
    if (p && old !== r) { old.pins = old.pins.filter(x => x !== p); r.pins.push(p); }  // spostato in un'altra stanza
    if (!p) {
        if (r.pins.some(x => x.url === url)) { showToast('Questo link c’è già'); closeModal('modalPin'); return; }
        p = { id:uid() }; r.pins.push(p);
    }
    p.url = url; p.title = title;
    save(); closeModal('modalPin');
    if (ui.section !== 'rooms' || ui.roomId !== r.id) { ui.section = 'rooms'; ui.roomId = r.id; saveUi(); window.scrollTo(0, 0); }
    render();
}
function deletePin(){
    const r = getRoom(editingPin && editingPin.roomId);
    const p = r && r.pins.find(x => x.id === editingPin.pinId);
    if (!p) return;
    confirmDialog({ title:'Togliere?', msg:`“${pinTitle(p)}” non sarà più collegata a ${r.name}. Su Pinterest non cambia nulla.`, ok:'Togli' }, () => {
        r.pins = r.pins.filter(x => x !== p);
        save(); closeModal('modalPin'); render();
    });
}

// ═══════════════════════════════════════════════════════════════════════════
//  CONDIVIDI A CASA HUB (menu Condividi di Android, app installata)
//  WhatsApp → lista della spesa; Pinterest → ispirazione di una stanza
// ═══════════════════════════════════════════════════════════════════════════
function readSharedParams(){
    const q = new URLSearchParams(location.search);
    if (!q.has('text') && !q.has('url') && !q.has('title')) return null;
    const shared = { title:(q.get('title') || '').trim(), text:(q.get('text') || '').trim(), url:(q.get('url') || '').trim() };
    // Pulisce l'indirizzo: ricaricando la pagina non si rimporta la stessa lista
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (_) {}
    return (shared.title || shared.text || shared.url) ? shared : null;
}
function handleShared(sh){
    const all = [sh.url, sh.text, sh.title].filter(Boolean).join('\n');
    const url = extractUrl(sh.url) || extractUrl(sh.text);
    // Un link di Pinterest (o un link da solo) va nelle ispirazioni
    const onlyLink = url && !sh.text.replace(/https?:\/\/\S+/g, '').replace(/[\s\-–:]+/g, '').length;
    if (url && (isPinterestUrl(url) || onlyLink) && tabOn('rooms')) {
        const t = sh.title && !/^https?:/i.test(sh.title) && !/pinterest/i.test(sh.title) ? sh.title : '';
        openPinModal(null, null, { url, title:t.slice(0, 80) });
        return;
    }
    if (!tabOn('shop')) { showToast('⚠ La scheda Spesa è nascosta: riattivala dalla rotellina ⚙'); return; }
    ui.section = 'shop'; saveUi(); render();
    openImport([sh.text, sh.title].filter(Boolean).join('\n') || all);
}

// ── Archivio immagini (IndexedDB: regge molte più foto del localStorage) ────
let _idbP = null;
function idb(){
    return _idbP = _idbP || new Promise((res, rej) => {
        const rq = indexedDB.open('casahub-img', 1);
        rq.onupgradeneeded = () => { rq.result.createObjectStore('blobs'); rq.result.createObjectStore('thumbs'); };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => rej(rq.error);
    });
}
function idbReq(store, mode, fn){
    return idb().then(db => new Promise((res, rej) => {
        const tx = db.transaction(store, mode), q = fn(tx.objectStore(store));
        tx.oncomplete = () => res(q && 'result' in q ? q.result : undefined);
        tx.onerror = () => rej(tx.error);
    }));
}
const idbGet = (s, k) => idbReq(s, 'readonly', st => st.get(k)).then(v => v || null).catch(() => null);
const idbPut = (s, k, v) => idbReq(s, 'readwrite', st => st.put(v, k));
const idbDel = (s, k) => idbReq(s, 'readwrite', st => st.delete(k)).catch(() => {});
const idbKeys = s => idbReq(s, 'readonly', st => st.getAllKeys()).catch(() => []);
function loadImage(src){ return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; }); }
async function resizeBlob(src, maxSide, quality){
    const url = URL.createObjectURL(src);
    try {
        const im = await loadImage(url);
        const sc = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
        const w = Math.max(1, Math.round(im.naturalWidth * sc)), h = Math.max(1, Math.round(im.naturalHeight * sc));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', quality));
        return { blob, w, h };
    } finally { URL.revokeObjectURL(url); }
}
function blobToB64(blob){ return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); }); }
function b64ToBlob(b64, mime){ const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type:mime || 'image/jpeg' }); }
const _urls = new Map(), _downloads = new Map();
async function getPhotoUrl(id, size){
    const key = id + '|' + size;
    if (_urls.has(key)) return _urls.get(key);
    let blob = await idbGet(size === 'thumb' ? 'thumbs' : 'blobs', id);
    if (!blob && size === 'thumb') {
        const full = await idbGet('blobs', id);
        if (full) { blob = (await resizeBlob(full, 480, 0.72)).blob; idbPut('thumbs', id, blob).catch(() => {}); }
    }
    if (!blob) {
        const full = await downloadPhoto(id);
        if (!full) return null;
        blob = size === 'thumb' ? (await idbGet('thumbs', id)) || full : full;
    }
    const url = URL.createObjectURL(blob);
    _urls.set(key, url);
    return url;
}
function hydratePhotos(root){
    root.querySelectorAll('img[data-photo]').forEach(async img => {
        if (img.dataset.done) return;
        img.dataset.done = '1';
        const url = await getPhotoUrl(img.dataset.photo, img.dataset.size || 'thumb');
        if (url) img.src = url;
        else { const box = img.closest('.photo-tile,.room-cover'); if (box) box.classList.add('missing'); }
    });
}
// Foto creata su un altro dispositivo: la scarica da Drive tramite lo script, una volta sola
function downloadPhoto(id){
    const p = getPhoto(id);
    if (!p || !p.driveId || !syncUrl || !navigator.onLine) return Promise.resolve(null);
    if (_downloads.has(id)) return _downloads.get(id);
    const job = (async () => {
        try {
            const res = await fetch(`${syncUrl}?action=imgget&id=${encodeURIComponent(p.driveId)}&t=${Date.now()}`, { cache:'no-store' });
            const j = await res.json();
            if (!j || !j.ok || !j.data) return null;
            const blob = b64ToBlob(j.data, j.mime);
            await idbPut('blobs', id, blob);
            const thumb = (await resizeBlob(blob, 480, 0.72)).blob;
            await idbPut('thumbs', id, thumb);
            return blob;
        } catch (_) { return null; }
        finally { _downloads.delete(id); }
    })();
    _downloads.set(id, job);
    return job;
}
let _uploading = false, _photoSyncError = '';
async function uploadPending(){
    if (_uploading || !syncUrl || !navigator.onLine) return;
    _uploading = true;
    try {
        for (const p of data.photos.filter(x => !x.driveId)) {
            const blob = await idbGet('blobs', p.id);
            if (!blob) continue;
            const res = await fetch(`${syncUrl}?action=imgput`, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' },
                body:JSON.stringify({ kind:'img', id:p.id, mime:blob.type || 'image/jpeg', data:await blobToB64(blob) }) });
            let j = null;
            try { j = await res.json(); } catch (_) {}
            if (!j || !j.ok || !j.fileId) {
                const old = !j || /dati non validi|unknown/i.test(j.error || '');
                _photoSyncError = old ? 'Per salvare le foto su Drive aggiorna lo script Google (Sync → Script Google).' : 'Foto non caricate: ' + (j.error || 'errore');
                break;
            }
            _photoSyncError = '';
            const cur = getPhoto(p.id);
            if (cur) { cur.driveId = j.fileId; save(); }
            else deleteDrivePhoto(j.fileId); // eliminata nel frattempo
        }
    } catch (e) { _photoSyncError = 'Foto non caricate: ' + (e.message || 'errore di rete'); }
    finally { _uploading = false; }
}
function deleteDrivePhoto(fileId){
    if (!fileId || !syncUrl) return;
    fetch(`${syncUrl}?action=imgdel`, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body:JSON.stringify({ kind:'imgdel', fileId }) }).catch(() => {});
}
// Pulizia: immagini locali di foto che non esistono più (eliminate anche da un altro dispositivo)
async function gcPhotos(){
    const ids = new Set(data.photos.map(p => p.id));
    for (const s of ['blobs', 'thumbs']) for (const k of await idbKeys(s)) if (!ids.has(k)) idbDel(s, k);
}

// ── Aggiunta di una foto ────────────────────────────────────────────────────
let _newPhoto = null;
function pickPhoto(){ const i = $('photoInput'); i.value = ''; i.click(); }
async function handlePhotoPick(ev){
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    showToast('Preparo la foto…');
    try {
        const full = await resizeBlob(file, 1600, 0.82);
        const thumb = await resizeBlob(full.blob, 480, 0.72);
        _newPhoto = { blob:full.blob, thumb:thumb.blob, w:full.w, h:full.h, kind:'now' };
        $('npPreview').src = URL.createObjectURL(thumb.blob);
        $('npCaption').value = '';
        renderNewPhotoKinds();
        openModal('modalNewPhoto');
    } catch (e) { showToast('⚠ Immagine non leggibile'); }
}
function renderNewPhotoKinds(){
    $('npKinds').innerHTML = Object.entries(PHOTO_KINDS).map(([k, v]) => `<button type="button" class="chip${_newPhoto.kind === k ? ' on' : ''}" onclick="_newPhoto.kind='${k}';renderNewPhotoKinds()">${v}</button>`).join('');
}
async function saveNewPhoto(){
    if (!_newPhoto || !getRoom(ui.roomId)) { closeModal('modalNewPhoto'); return; }
    const id = uid();
    try {
        await idbPut('blobs', id, _newPhoto.blob);
        await idbPut('thumbs', id, _newPhoto.thumb);
    } catch (e) { showToast('⚠ Spazio insufficiente per salvare la foto'); return; }
    data.photos.push({ id, roomId:ui.roomId, kind:_newPhoto.kind, caption:$('npCaption').value.trim(), w:_newPhoto.w, h:_newPhoto.h,
        driveId:null, strokes:[], texts:[], created:Date.now() });
    URL.revokeObjectURL($('npPreview').src);
    _newPhoto = null;
    // chiede al browser di non cancellare mai l'archivio delle foto per liberare spazio
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) {}
    save(); closeModal('modalNewPhoto'); render();
    showToast('Foto aggiunta: toccala per scriverci sopra');
    uploadPending();
}

// ── Disegni: tratti e scritte in coordinate della foto ─────────────────────
const isHex = c => /^#[0-9a-f]{6}$/i.test(c);
function haloFor(c){
    const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (r * 0.299 + g * 0.587 + b * 0.114) > 140 ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.85)';
}
function strokePath(pts){
    if (!pts.length) return '';
    const f = v => Math.round(v * 10) / 10;
    if (pts.length === 1) return `M${f(pts[0][0])} ${f(pts[0][1])}l0.1 0`;
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
        d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(mx)} ${f(my)}`;
    }
    const l = pts[pts.length - 1];
    return d + `L${f(l[0])} ${f(l[1])}`;
}
function annotInner(p){
    return p.strokes.map(s => `<path d="${strokePath(s.pts)}" stroke="${s.c}" stroke-width="${s.w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
        p.texts.map(t => `<text x="${t.x}" y="${t.y}" font-size="${t.fs}" fill="${t.c}" stroke="${haloFor(t.c)}" stroke-width="${t.fs * 0.16}" paint-order="stroke" stroke-linejoin="round" font-family="Nunito, Segoe UI, sans-serif" font-weight="800">${escHtml(t.t)}</text>`).join('');
}

// ── Visore / editor a schermo intero ────────────────────────────────────────
let vw = null;
function viewerOpen(){ return !!vw; }
function openViewer(id){
    const p = getPhoto(id);
    if (!p) return;
    vw = { id, editing:false, tool:'pen', color:ui.penColor || '#ffd54a', size:ui.penSize || 2, penOnly:!!ui.penOnly,
        s:1, tx:0, ty:0, fit:1, pointers:new Map(), drawing:null, pinch:null, pan:null, erase:null, tap:null, history:[] };
    $('vwCaption').value = p.caption;
    $('vwKind').innerHTML = Object.entries(PHOTO_KINDS).map(([k, v]) => `<option value="${k}"${p.kind === k ? ' selected' : ''}>${v}</option>`).join('');
    const cv = $('vwCanvas'), img = $('vwImg'), svg = $('vwSvg');
    cv.style.width = p.w + 'px'; cv.style.height = p.h + 'px';
    img.removeAttribute('src'); img.style.width = p.w + 'px'; img.style.height = p.h + 'px';
    svg.setAttribute('viewBox', `0 0 ${p.w} ${p.h}`); svg.setAttribute('width', p.w); svg.setAttribute('height', p.h);
    $('vwMissing').classList.add('hidden');
    $('photoViewer').classList.remove('hidden');
    document.body.classList.add('no-scroll');
    renderViewerBar(); renderAnnot(); requestAnimationFrame(fitView);
    getPhotoUrl(id, 'full').then(url => { if (!vw || vw.id !== id) return; if (url) img.src = url; else $('vwMissing').classList.remove('hidden'); });
    try { history.pushState({ casahubViewer:1 }, ''); } catch (_) {}
}
function closeViewer(fromPop){
    if (!vw) return;
    const p = getPhoto(vw.id);
    if (p) {
        const cap = $('vwCaption').value.trim(), kind = $('vwKind').value;
        if (cap !== p.caption || (PHOTO_KINDS[kind] && kind !== p.kind)) { p.caption = cap; if (PHOTO_KINDS[kind]) p.kind = kind; save(); }
    }
    vw = null;
    $('photoViewer').classList.add('hidden');
    document.body.classList.remove('no-scroll');
    if (!fromPop) { try { if (history.state && history.state.casahubViewer) history.back(); } catch (_) {} }
    render();
}
window.addEventListener('popstate', () => { if (vw) closeViewer(true); });
function fitView(){
    if (!vw) return;
    const p = getPhoto(vw.id), st = $('vwStage').getBoundingClientRect();
    const s = Math.min(st.width / p.w, st.height / p.h);
    vw.fit = vw.s = s; vw.tx = (st.width - p.w * s) / 2; vw.ty = (st.height - p.h * s) / 2;
    applyView();
}
function applyView(){ $('vwCanvas').style.transform = `translate(${vw.tx}px,${vw.ty}px) scale(${vw.s})`; }
function renderAnnot(){ const p = getPhoto(vw.id); if (p) $('vwSvg').innerHTML = annotInner(p); }
function renderViewerBar(){
    const bar = $('vwBar');
    if (!vw.editing) {
        bar.innerHTML = `<div class="vw-row">
            <button class="vw-btn primary" onclick="setEditing(true)">✎ Scrivi e disegna</button>
            <button class="vw-btn" onclick="exportPhoto()">Condividi</button>
            <button class="vw-btn danger" onclick="deletePhoto()">Elimina</button></div>
            <div class="vw-hint">Due dita per ingrandire · ${'⤢'} per tornare a tutta foto</div>`;
        return;
    }
    const tool = (k, label) => `<button class="vw-btn${vw.tool === k ? ' on' : ''}" onclick="vw.tool='${k}';renderViewerBar()">${label}</button>`;
    bar.innerHTML = `<div class="vw-row">${tool('pen', '✎ Penna')}${tool('text', 'T Testo')}${tool('eraser', '⌫ Gomma')}
            <button class="vw-btn" onclick="undoAnnot()" ${vw.history.length ? '' : 'disabled'} aria-label="Annulla">↶</button></div>
        <div class="vw-row">${PEN_COLORS.map(c => `<button class="swatch${vw.color === c ? ' on' : ''}" style="background:${c}" onclick="setPen('color','${c}')" aria-label="Colore"></button>`).join('')}
            <span class="vw-sep"></span>${Object.entries(PEN_SIZES).map(([n, l]) => `<button class="size-dot${vw.size === +n ? ' on' : ''}" onclick="setPen('size',${n})" aria-label="${l}"><i style="width:${4 + n * 3}px;height:${4 + n * 3}px"></i></button>`).join('')}</div>
        <div class="vw-row">
            <label class="vw-check"><input type="checkbox" ${vw.penOnly ? 'checked' : ''} onchange="setPen('penOnly',this.checked)"> Solo pennina</label>
            <button class="vw-btn" onclick="clearAnnot()">Cancella tutto</button>
            <button class="vw-btn primary" onclick="setEditing(false)">Fatto</button></div>
        <div class="vw-hint">${vw.penOnly ? 'Scrivi con la pennina; con le dita sposti e ingrandisci.' : 'Un dito disegna; due dita spostano e ingrandiscono.'}</div>`;
}
function setEditing(on){ vw.editing = on; renderViewerBar(); }
function setPen(k, v){
    vw[k] = v;
    if (k === 'color') ui.penColor = v; else if (k === 'size') ui.penSize = v; else ui.penOnly = v;
    saveUi(); renderViewerBar();
}
function annotSnapshot(){ const p = getPhoto(vw.id); return JSON.stringify({ s:p.strokes, t:p.texts }); }
function pushHistory(){ vw.history.push(annotSnapshot()); if (vw.history.length > 40) vw.history.shift(); }
function undoAnnot(){
    const snap = vw.history.pop(), p = getPhoto(vw.id);
    if (!snap || !p) return;
    const o = JSON.parse(snap); p.strokes = o.s; p.texts = o.t;
    save(); renderAnnot(); renderViewerBar();
}
function clearAnnot(){
    const p = getPhoto(vw.id);
    if (!p || (!p.strokes.length && !p.texts.length)) return;
    pushHistory(); p.strokes = []; p.texts = [];
    save(); renderAnnot(); renderViewerBar();
    showToast('Disegni cancellati', { label:'Annulla', fn:undoAnnot });
}
function toImg(e){
    const r = $('vwStage').getBoundingClientRect();
    return [(e.clientX - r.left - vw.tx) / vw.s, (e.clientY - r.top - vw.ty) / vw.s];
}
// spessore e testo pensati "a schermo": se sei ingrandita, il tratto resta fine
function zoomK(){ return vw.fit / vw.s; }
function initViewerGestures(){
    const stage = $('vwStage');
    stage.addEventListener('pointerdown', e => {
        if (!vw) return;
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}
        vw.pointers.set(e.pointerId, { x:e.clientX, y:e.clientY });
        if (vw.pointers.size === 2) { cancelStroke(); vw.erase = null; vw.tap = null; startPinch(); return; }
        if (vw.pointers.size > 2) return;
        const canDraw = vw.editing && (!vw.penOnly || e.pointerType === 'pen' || e.pointerType === 'mouse');
        if (!canDraw) { vw.pan = { id:e.pointerId, x:e.clientX, y:e.clientY, tx:vw.tx, ty:vw.ty }; return; }
        const pt = toImg(e), p = getPhoto(vw.id);
        if (vw.tool === 'pen') {
            const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            const w = Math.max(0.5, p.w * 0.0035 * vw.size * zoomK());
            el.setAttribute('stroke', vw.color); el.setAttribute('stroke-width', w); el.setAttribute('fill', 'none');
            el.setAttribute('stroke-linecap', 'round'); el.setAttribute('stroke-linejoin', 'round');
            $('vwSvg').appendChild(el);
            vw.drawing = { id:e.pointerId, pts:[pt], w, el };
            el.setAttribute('d', strokePath(vw.drawing.pts));
        } else if (vw.tool === 'eraser') { vw.erase = { snap:annotSnapshot(), hit:false }; eraseAt(pt); }
        else vw.tap = { id:e.pointerId, x:e.clientX, y:e.clientY, pt };
    });
    stage.addEventListener('pointermove', e => {
        if (!vw || !vw.pointers.has(e.pointerId)) return;
        vw.pointers.set(e.pointerId, { x:e.clientX, y:e.clientY });
        if (vw.pinch) { updatePinch(); return; }
        if (vw.drawing && vw.drawing.id === e.pointerId) {
            const pt = toImg(e), last = vw.drawing.pts[vw.drawing.pts.length - 1];
            if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) * vw.s < 1.5) return;
            vw.drawing.pts.push(pt);
            vw.drawing.el.setAttribute('d', strokePath(vw.drawing.pts));
        } else if (vw.erase) eraseAt(toImg(e));
        else if (vw.pan && vw.pan.id === e.pointerId) { vw.tx = vw.pan.tx + e.clientX - vw.pan.x; vw.ty = vw.pan.ty + e.clientY - vw.pan.y; applyView(); }
        else if (vw.tap && Math.hypot(e.clientX - vw.tap.x, e.clientY - vw.tap.y) > 10) vw.tap = null;
    });
    const end = e => {
        if (!vw || !vw.pointers.has(e.pointerId)) return;
        vw.pointers.delete(e.pointerId);
        if (vw.drawing && vw.drawing.id === e.pointerId) endStroke();
        if (vw.erase && !vw.pointers.size) {
            if (vw.erase.hit) { vw.history.push(vw.erase.snap); save(); renderViewerBar(); }
            vw.erase = null;
        }
        if (vw.tap && vw.tap.id === e.pointerId && e.type === 'pointerup') textTap(vw.tap.pt);
        vw.tap = null;
        if (vw.pointers.size < 2) vw.pinch = null;
        if (vw.pointers.size === 1) { const [id, q] = [...vw.pointers.entries()][0]; vw.pan = { id, x:q.x, y:q.y, tx:vw.tx, ty:vw.ty }; }
        if (!vw.pointers.size) vw.pan = null;
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', e => {
        if (!vw) return;
        e.preventDefault();
        const r = stage.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
        zoomAround(cx, cy, vw.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    }, { passive:false });
    window.addEventListener('resize', () => { if (vw) fitView(); });
}
function zoomAround(cx, cy, ns){
    ns = clamp(ns, vw.fit * 0.8, vw.fit * 10);
    const ix = (cx - vw.tx) / vw.s, iy = (cy - vw.ty) / vw.s;
    vw.s = ns; vw.tx = cx - ix * ns; vw.ty = cy - iy * ns;
    applyView();
}
function startPinch(){
    const [a, b] = [...vw.pointers.values()], r = $('vwStage').getBoundingClientRect();
    vw.pan = null;
    vw.pinch = { d:Math.hypot(a.x - b.x, a.y - b.y) || 1, cx:(a.x + b.x) / 2 - r.left, cy:(a.y + b.y) / 2 - r.top, s:vw.s, tx:vw.tx, ty:vw.ty };
}
function updatePinch(){
    const [a, b] = [...vw.pointers.values()], r = $('vwStage').getBoundingClientRect(), pc = vw.pinch;
    const ns = clamp(pc.s * Math.hypot(a.x - b.x, a.y - b.y) / pc.d, vw.fit * 0.8, vw.fit * 10);
    const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
    const ix = (pc.cx - pc.tx) / pc.s, iy = (pc.cy - pc.ty) / pc.s;
    vw.s = ns; vw.tx = cx - ix * ns; vw.ty = cy - iy * ns;
    applyView();
}
function cancelStroke(){ if (vw && vw.drawing) { vw.drawing.el.remove(); vw.drawing = null; } }
function endStroke(){
    const d = vw.drawing, p = getPhoto(vw.id);
    vw.drawing = null;
    if (!d || !p) return;
    pushHistory();
    p.strokes.push({ c:vw.color, w:Math.round(d.w * 10) / 10, pts:d.pts.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]) });
    save(); renderAnnot(); renderViewerBar();
}
function textBox(t){ return { x0:t.x, x1:t.x + t.t.length * t.fs * 0.58, y0:t.y - t.fs, y1:t.y + t.fs * 0.25 }; }
function eraseAt(pt){
    const p = getPhoto(vw.id), tol = 16 / vw.s;
    const before = p.strokes.length + p.texts.length;
    p.strokes = p.strokes.filter(s => !s.pts.some(q => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < tol + s.w / 2));
    p.texts = p.texts.filter(t => { const b = textBox(t); return !(pt[0] > b.x0 - tol && pt[0] < b.x1 + tol && pt[1] > b.y0 - tol && pt[1] < b.y1 + tol); });
    if (p.strokes.length + p.texts.length !== before) { vw.erase.hit = true; renderAnnot(); }
}
let _textEdit = null;
function textTap(pt){
    const p = getPhoto(vw.id);
    const idx = p.texts.findIndex(t => { const b = textBox(t); return pt[0] > b.x0 && pt[0] < b.x1 && pt[1] > b.y0 && pt[1] < b.y1; });
    _textEdit = { idx, pt };
    $('txtInput').value = idx >= 0 ? p.texts[idx].t : '';
    $('txtDelete').classList.toggle('hidden', idx < 0);
    openModal('modalText');
    setTimeout(() => $('txtInput').focus(), 50);
}
function saveText(){
    const p = vw && getPhoto(vw.id), v = $('txtInput').value.trim();
    closeModal('modalText');
    if (!p || !_textEdit) return;
    pushHistory();
    if (_textEdit.idx >= 0) { if (v) p.texts[_textEdit.idx].t = v; else p.texts.splice(_textEdit.idx, 1); }
    else if (v) p.texts.push({ x:Math.round(_textEdit.pt[0]), y:Math.round(_textEdit.pt[1]), t:v.slice(0, 80), c:vw.color, fs:Math.round(p.w * 0.032 * (0.75 + vw.size * 0.25) * zoomK() * 10) / 10 });
    else vw.history.pop();
    _textEdit = null;
    save(); renderAnnot(); renderViewerBar();
}
function deleteText(){ $('txtInput').value = ''; saveText(); }
async function exportPhoto(){
    const p = getPhoto(vw.id);
    const url = p && await getPhotoUrl(p.id, 'full');
    if (!url) { showToast('⚠ Foto non disponibile su questo dispositivo'); return; }
    try {
        const im = await loadImage(url), c = document.createElement('canvas');
        c.width = p.w; c.height = p.h;
        const ctx = c.getContext('2d');
        ctx.drawImage(im, 0, 0, p.w, p.h);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        p.strokes.forEach(s => { ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.stroke(new Path2D(strokePath(s.pts))); });
        p.texts.forEach(t => {
            ctx.font = `800 ${t.fs}px Nunito, "Segoe UI", sans-serif`;
            ctx.lineWidth = t.fs * 0.16; ctx.strokeStyle = haloFor(t.c); ctx.strokeText(t.t, t.x, t.y);
            ctx.fillStyle = t.c; ctx.fillText(t.t, t.x, t.y);
        });
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
        const room = getRoom(p.roomId);
        const name = slug(`${room ? room.name : 'stanza'} ${p.caption || PHOTO_KINDS[p.kind]}`) + '.jpg';
        const file = new File([blob], name, { type:'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files:[file] })) {
            await navigator.share({ files:[file], title:p.caption || 'Casa Hub' }).catch(() => {});
        } else {
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
            document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
    } catch (e) { showToast('⚠ Non riesco a esportare la foto'); }
}
function deletePhoto(){
    const p = getPhoto(vw.id);
    if (!p) return;
    confirmDialog({ title:'Eliminare la foto?', msg:'Spariscono anche i disegni e le scritte.' }, () => {
        const driveId = p.driveId, id = p.id;
        data.photos = data.photos.filter(x => x.id !== id);
        idbDel('blobs', id); idbDel('thumbs', id);
        ['thumb', 'full'].forEach(s => { const u = _urls.get(id + '|' + s); if (u) { URL.revokeObjectURL(u); _urls.delete(id + '|' + s); } });
        deleteDrivePhoto(driveId);
        save(); closeViewer();
    });
}

// ═══════════════════════════════════════════════════════════════════════════
//  GUIDA: tour al primo avvio e "?" nelle schermate
// ═══════════════════════════════════════════════════════════════════════════
const HELP = {
    checkin:{ t:'Il check-in del mattino', b:[
        'Tre domande veloci: come hai dormito, come sta il corpo, come sta la testa. Da qui l’app stima quanti <b>cucchiaini</b> hai oggi.',
        'Il numero è una proposta: con <b>−</b> e <b>+</b> lo correggi tu. Conta come ti senti davvero.',
        'Se ieri hai sforato e il <b>debito</b> è attivo, oggi parti con qualche cucchiaino in meno.',
        'Il massimo di una giornata buona, la riserva e il debito si cambiano in Impegni → Energia.'] },
    task:{ t:'Un impegno', b:[
        '<b>Urgenza</b>: gli urgenti non vengono mai proposti da spostare quando sfori.',
        '<b>Cucchiaini</b>: “Predefinito” usa il valore della categoria; “Zero” per le cose che non pesano; con − e + vai a quarti (1,25 · 1,5 · 1,75).',
        '<b>Senza data</b>: finisce in “Quando capita” (o nella sua stanza) e non pesa sulle energie finché non lo pianifichi.',
        '<b>Ripetizione</b>: ogni N giorni, settimane, mesi o anni. “Conta dal giorno in cui lo completo” è utile per cose come “filtro cappa ogni 3 mesi”.',
        '<b>Stanza</b>: se lo colleghi a una stanza, lo ritrovi anche nella sua lista di cose da fare.'] },
    tasks:{ t:'Impegni', b:[
        'Tocca <b>+</b> per aggiungere un impegno: scegli categoria, urgenza (normale, importante, urgente), data e, se serve, una ripetizione.',
        'Tocca il <b>cerchio</b> per segnarlo come fatto. Tocca il nome per vedere i dettagli, rimandarlo o pianificarlo.',
        '<b>Imprevisto</b> sposta a domani tutto quello che è di oggi o in ritardo.',
        'In alto passi tra le viste: Oggi, Giorno, Settimana, Mese, Elenco (per categoria) ed Energia.'] },
    energy:{ t:'Energie e cucchiaini', b:[
        'Ogni mattina il <b>check-in</b> ti chiede come hai dormito, come sta il corpo e la testa, e propone quanti cucchiaini hai. Puoi correggere con − e +.',
        'Ogni impegno costa dei cucchiaini, anche <b>0</b> o a quarti (1,25 · 1,5 · 1,75). Contano anche le spese fisse (igiene, lezioni…) e il riordino.',
        'La fila di cucchiaini mostra: <b>grigio</b> spesi, <b>miele</b> in programma, <b>salvia</b> liberi, <b>tratteggiato</b> riserva, <b>lampone</b> oltre il limite.',
        'Se sfori, l’app ti suggerisce cosa spostare (mai gli urgenti) e in quale giorno c’è spazio.'] },
    tidy:{ t:'Riordino', b:[
        'Il metodo FlyLady: <b>15 minuti al giorno</b>, una stanza alla volta. Non serve che sia perfetto.',
        'Scegli la stanza (ti viene suggerita quella trascurata da più tempo) e avvia il timer. Lo schermo resta acceso; alla fine suona.',
        'Se finisci prima, tocca “Ho finito”: conta i minuti fatti e i cucchiaini in proporzione.'] },
    rooms:{ t:'Stanze', b:[
        'Ogni stanza ha la sua <b>lista di cose da fare</b>, le sue <b>foto</b>, le <b>ispirazioni</b> da Pinterest e uno spazio per le note.',
        'L’icona viene scelta dal nome della stanza; per cambiarla tocca l’icona in “Modifica” o in cima alla stanza.',
        'La copertina è la foto “Obiettivo” più recente. La barra mostra quante cose hai già fatto.',
        'Con “Modifica” aggiungi, rinomini, riordini o elimini le stanze (le stesse del Riordino).'] },
    room:{ t:'Una stanza', b:[
        '<b>+ Foto</b>: scatta o scegli un’immagine e dille se è com’è <b>adesso</b>, l’<b>obiettivo</b> o un’<b>idea</b>.',
        'Tocca una foto per ingrandirla, poi <b>Scrivi e disegna</b> per annotarla: per esempio scrivi “phon, piastra, spazzole” sopra un cubo del Kallax.',
        'Le cose da fare senza data restano qui. Toccane una e scegli un giorno: comparirà negli impegni e nelle energie.',
        '<b>Ispirazioni</b>: incolla il link di una bacheca o di un Pin di Pinterest. Si apre nell’app Pinterest con un tocco e, se la bacheca è pubblica e hai il link completo (quello del browser, non “pin.it”), la vedi anche in anteprima.',
        'Dall’app Pinterest: <b>Condividi → Casa Hub</b> e scegli la stanza. Serve l’app installata sul telefono (Chrome → menu ⋮ → Aggiungi a schermata Home).'] },
    photo:{ t:'Scrivere sulle foto', b:[
        '<b>Penna</b>: disegna o scrivi a mano. <b>Testo</b>: tocca un punto e scrivi un’etichetta (tocca un’etichetta per modificarla). <b>Gomma</b>: passa sopra a un tratto o a una scritta per toglierli.',
        'Con <b>due dita</b> ingrandisci e sposti. Da ingrandita il tratto resta fine: comodo per scrivere su dettagli piccoli.',
        '<b>Solo pennina</b>: disegna solo la pennina, le dita servono per spostarti (e puoi appoggiare il palmo).',
        '<b>Condividi</b> crea un’immagine con i disegni “stampati” sopra, da mandare su WhatsApp o salvare.'] },
    fridge:{ t:'Frigo', b:[
        'Scrivi cosa metti dentro e scegli tra quanto scade: “Di solito” propone la durata tipica, “Come l’altra volta” quella che hai usato tu.',
        'Tocca un prodotto per cambiarlo o segnarlo come <b>aperto</b>: latte, sughi e affettati aperti durano pochi giorni, e la scadenza si accorcia da sola.',
        'Quando esce dal frigo: <b>✓ Consumato</b> o <b>Buttato</b>. Puoi rimetterlo nella lista della spesa con un tocco. In fondo vedi quanto hai buttato questo mese.',
        'Dopo “Spesa fatta” l’app ti propone di mettere in frigo i prodotti freschi appena comprati.',
        'I <b>promemoria</b> si attivano con 🔔: arrivano come notifica del Calendario o email anche ad app chiusa.'] },
    remind:{ t:'Come funzionano i promemoria', b:[
        'Un’app web non può mandare notifiche affidabili quando è chiusa. Per questo il controllo lo fa il tuo script Google, ogni giorno all’ora scelta.',
        'Se qualcosa sta per scadere, crea un evento nel calendario <b>“Casa Hub”</b> con un avviso: la notifica arriva dall’app Google Calendar dopo circa 5 minuti. Oppure ti manda un’email.',
        'La prima volta: aggiorna lo script (Sync → Script Google), poi nell’editor scegli la funzione <b>autorizza</b> e premi Esegui, accettando i permessi. Fai il deployment di una nuova versione e torna qui ad attivare.',
        'Nell’app Google Calendar controlla che il calendario “Casa Hub” sia visibile e sincronizzato. “Manda una prova adesso” verifica che tutto funzioni.'] },
    shop:{ t:'Spesa', b:[
        'Tocca un prodotto per segnarlo <b>da comprare</b>; con ⋯ aggiungi quantità, note e i <b>negozi</b> dove si compra. Scrivi nel campo in alto per cercare o aggiungere.',
        '<b>Negozi</b>: tocca un negozio in alto per vedere solo ciò che si compra lì. Un prodotto può stare in più negozi (il detersivo al supermercato e da Tiger): quando lo compri in uno, sparisce da tutti. Quello che non ha un negozio scelto va nel <b>principale</b> (★ in “Gestisci negozi”).',
        '<b>Stampa / PDF</b>, <b>Google Doc</b> e <b>Invia</b> esportano il negozio scelto, oppure tutto con “Tutti i negozi” (accanto ai prodotti degli altri negozi c’è scritto dove prenderli). Anche “Spesa fatta” azzera solo il negozio scelto.',
        '<b>Da WhatsApp</b>: copia il messaggio e tocca “Incolla una lista”, oppure dal messaggio <b>Condividi → Casa Hub</b>. L’app trova i prodotti (anche “2 kg di patate e il pane”) e te li fa controllare prima di aggiungerli.',
        'Metti i reparti nell’ordine del tuo supermercato con “Gestisci reparti”. Dopo la spesa tocca “Spesa fatta”.'] },
    diary:{ t:'Diario dell’umore', b:[
        'Ogni giorno: <b>come ti senti</b> (da molto giù a molto bene), le emozioni che provi e <b>tre cose belle</b>, anche piccolissime. Scrivere le cose belle la sera aiuta ad accorgersene di più durante il giorno.',
        'Si salva da solo mentre scrivi. Con ❮ ❯ torni ai giorni passati: puoi compilare ieri sera anche stamattina.',
        'Il <b>barattolo delle cose belle</b> ti ripesca una cosa bella di un altro giorno. Utile nelle giornate storte.',
        'Se usi i cucchiaini, in alto vedi il check-in e le energie di quel giorno. Dopo le 19, in Impegni → Oggi, compare un invito a scrivere (si spegne dalla rotellina ⚙).'] },
    fibro:{ t:'Diario della fibromialgia', b:[
        'Una scheda al giorno: <b>dolore</b> e <b>stanchezza</b> da 0 a 10, le zone, la rigidità al risveglio, la nebbia mentale, il sonno e se è una giornata di <b>riacutizzazione</b>.',
        'Segna anche i <b>possibili fattori</b>, <b>cosa ha aiutato</b> e i <b>farmaci</b>. Con “+ Altro” aggiungi voci tue; dalla rotellina ⚙ → Voci e farmaci nascondi quelle che non ti servono.',
        'Tocca di nuovo un valore per toglierlo. Se oggi il dolore arriva a 7 o segni un flare, l’app ti propone di rifare il check-in dei cucchiaini.',
        'In <b>Mese</b> vedi il mese, i collegamenti con sonno e cucchiaini e puoi stampare un resoconto per il medico.'] },
    move:{ t:'Movimento', b:[
        'Nel diario della fibro segna il movimento del giorno: tipo, minuti e intensità (moderata = riesci a parlare ma non a cantare). Per i giorni senza niente tocca “Oggi riposo”, così contano anche quelli.',
        'Nell’app Android i dati del Fitbit arrivano da <b>Health Connect</b>: passi, minuti per intensità calcolati dal battito e allenamenti. Se il Fitbit scambia le pulizie per cardio, tocca l’attività e correggila: vale solo per i tuoi confronti.',
        '<b>Quanto movimento ti fa bene</b>: il dolore (o la stanchezza) medio nelle varie fasce di movimento, lo stesso giorno, il giorno dopo o due giorni dopo. Nella fibromialgia l’effetto di uno sforzo spesso arriva il giorno dopo.',
        'Servono circa 3 settimane di dati per vedere qualcosa. Sono correlazioni, non prove di causa. I <b>consigli</b> seguono le linee guida della Società Brasiliana di Reumatologia: da concordare con medico o fisioterapista.'] },
    head:{ t:'Diario delle cefalee', b:[
        'Quando inizia, tocca <b>+ Mal di testa</b>: è già impostato su adesso e “ce l’ho ancora”. Quando passa, tocca <b>È passato</b>.',
        'Per un mal di testa già finito togli la spunta “Ce l’ho ancora” e scrivi quando è finito (se è passato la mezzanotte, l’app lo capisce da sola).',
        '<b>Farmaci</b>: ogni tocco aggiunge una dose con l’ora; poi segna se ha funzionato. I giorni con farmaci si contano a parte: da 10 al mese in su (15 per paracetamolo o antinfiammatori da soli) conviene parlarne con il medico.',
        'Intensità, sede, tipo di dolore, sintomi e quanto ti ha limitato sono le stesse voci dei diari delle cefalee usati dai neurologi.'] },
    trend:{ t:'Il mese', b:[
        'Il mese in un colpo d’occhio: l’umore giorno per giorno, il dolore della fibro con i giorni di mal di testa, i farmaci e cosa ha funzionato. Tocca un giorno per aprirlo.',
        '<b>Collegamenti</b>: semplici confronti sui tuoi ultimi 90 giorni (per esempio il dolore dopo una notte storta). Compaiono quando ci sono abbastanza dati.',
        '<b>Stampa o PDF per il medico</b>: un resoconto con le tabelle del mese o degli ultimi 3 mesi. L’umore è facoltativo e non include mai le cose belle e le note.'] },
    sync:{ t:'Sync e backup', b:[
        'Collegando uno script Google (le istruzioni sono qui sotto) usi l’app su più dispositivi: i dati stanno in un tuo Foglio Google, le foto in una cartella del tuo Drive.',
        'Senza sync tutto resta su questo dispositivo. Il backup esporta i dati in un file, ma non le foto.'] },
};
function helpBtn(topic){ return `<button class="help-btn" onclick="event.stopPropagation();openHelp('${topic}')" aria-label="Aiuto">?</button>`; }
function openHelp(topic){
    const h = HELP[topic];
    if (!h) return;
    $('helpBody').innerHTML = `<div class="modal-title">${h.t}</div>${h.b.map(x => `<p class="help-p">${x}</p>`).join('')}
        <button class="btn btn-primary" onclick="closeModal('modalHelp')">Ho capito</button>
        <button class="btn btn-secondary" onclick="closeModal('modalHelp');openTour()">Rivedi la guida completa</button>`;
    openModal('modalHelp');
}
const TOUR = [
    { i:'⌂', t:'Ti do il benvenuto in Casa Hub', b:'Impegni di casa, energie, riordino, stanze e spesa in un posto solo. In un minuto ti mostro come funziona. Puoi ritrovare tutto toccando i <b>?</b> nelle schermate.' },
    { i:'☰', t:'Scegli le tue schede', tabs:true, b:'Tieni solo quello che ti serve. Le schede spente spariscono dalla barra in basso, ma i dati restano: puoi riaccenderle quando vuoi dalla rotellina ⚙.' },
    { i:'✓', t:'Impegni', b:'Con <b>+</b> aggiungi un impegno, con urgenza, data e ripetizione. Tocca il cerchio quando l’hai fatto, oppure tocca il nome per rimandarlo. Se arriva un imprevisto, un tasto sposta tutto a domani.' },
    { i:'🥄', t:'Le tue energie', spoons:true, b:'Ogni mattina un piccolo check-in stima i tuoi <b>cucchiaini</b>. Ogni impegno ne costa un po’ (anche zero o a quarti). Se la giornata è troppo piena, l’app ti dice cosa spostare.' },
    { i:'◷', t:'Riordino', tab:'tidy', b:'15 minuti al giorno, una stanza alla volta, con un timer. Niente perfezionismo: quando suona, ti fermi.' },
    { i:'▣', t:'Stanze', tab:'rooms', b:'Per ogni stanza: la lista delle cose da fare, le foto di com’è e di come la vorresti e le bacheche di <b>Pinterest</b> con le idee. Sulle foto puoi <b>scrivere e disegnare</b>, anche con la pennina.' },
    { i:'❄', t:'Frigo', tab:'fridge', b:'Segna cosa c’è e quando scade: l’app ti mostra cosa consumare per primo e, se colleghi la sync, ti manda un promemoria ogni mattina. Dopo la spesa ti propone di mettere via i prodotti freschi.' },
    { i:'✎', t:'Diario', tab:'diary', b:'Come ti senti e <b>tre cose belle</b> al giorno, il diario del <b>dolore della fibro</b> e quello delle <b>cefalee</b>, collegati ai cucchiaini. In Mese vedi il mese e stampi un resoconto per il medico.' },
    { i:'🛒', t:'Spesa', tab:'shop', b:'Spunta quello che serve, anche negozio per negozio: la lista si stampa divisa per reparti, diventa un Google Doc o parte su WhatsApp. E se qualcuno ti scrive cosa comprare, condividi il messaggio a Casa Hub.' },
    { i:'☁', t:'Su più dispositivi', b:'Dal tasto con la nuvoletta in alto colleghi la sincronizzazione con Google: dati e foto restano tuoi, nel tuo Drive. Fatto questo, si comincia!' },
];
let tourIdx = 0;
function openTour(){ tourIdx = 0; renderTour(); openModal('modalTour'); }
function tourSteps(){ return TOUR.filter(x => !x.tab || tabOn(x.tab)); }
function renderTour(){
    const steps = tourSteps();
    tourIdx = clamp(tourIdx, 0, steps.length - 1);
    const s = steps[tourIdx], last = tourIdx === steps.length - 1;
    $('tourBody').innerHTML = `
        <button class="tour-skip" onclick="finishTour()">Salta</button>
        <div class="tour-icon">${s.i}</div>
        <div class="modal-title" style="text-align:center;">${s.t}</div>
        <p class="tour-text">${s.b}</p>
        ${s.spoons ? `<label class="check-row tour-toggle"><input type="checkbox" ${spoonsOn() ? 'checked' : ''} onchange="settings().spoons=this.checked;save();_pendingRender=true;">
            <span>Voglio usare i cucchiaini (si può cambiare quando vuoi dalla rotellina ⚙)</span></label>` : ''}
        ${s.tabs ? `<div class="tour-tabs">${TAB_KEYS.map(k => `<label class="check-row"><input type="checkbox" ${settings().tabs[k] ? 'checked' : ''} onchange="settings().tabs[${jsArg(k)}]=this.checked;save();_pendingRender=true;">
            <span><b>${TAB_NAMES[k]}</b> · ${TAB_DESC[k]}</span></label>`).join('')}</div>` : ''}
        <div class="tour-dots">${steps.map((_, i) => `<i class="${i === tourIdx ? 'on' : ''}"></i>`).join('')}</div>
        <div class="modal-btns">
            ${tourIdx ? `<button class="btn btn-secondary" onclick="tourIdx--;renderTour()">Indietro</button>` : ''}
            <button class="btn btn-primary" onclick="${last ? 'finishTour()' : 'tourIdx++;renderTour()'}">${last ? 'Iniziamo' : 'Avanti'}</button>
        </div>`;
}
function finishTour(){
    const first = !ui.tourSeen;
    ui.tourSeen = true; saveUi();
    closeModal('modalTour');
    if (first) setTimeout(maybeCheckin, 350);
    if (first && NATIVE && !appPrefs().asked && notifState() === 'ask') setTimeout(askNotifications, 1200);
}

// ═══════════════════════════════════════════════════════════════════════════
//  RIORDINO (metodo FlyLady: un timer, una stanza, niente perfezionismo)
// ═══════════════════════════════════════════════════════════════════════════
function tidyOn(iso){ return data.tidy.filter(x => x.date === iso); }
function tidySum(iso){ return qr(tidyOn(iso).reduce((n, x) => n + x.cost, 0)); }
// Se il riordino quotidiano è attivo, conta come "in programma" finché non lo fai
function tidyPlannedOn(iso){
    const st = settings();
    if (!st.tidyDaily || !tabOn('tidy') || iso < todayStr() || tidyOn(iso).length) return 0;
    return st.tidyCost;
}
function lastTidyOf(roomId){
    let last = null;
    data.tidy.forEach(x => { if (x.roomId === roomId && (!last || x.date > last)) last = x.date; });
    return last;
}
function suggestedRoom(){
    const rooms = sortedRooms();
    if (!rooms.length) return null;
    return rooms.reduce((best, r) => {
        const a = lastTidyOf(r.id) || '0000', b = lastTidyOf(best.id) || '0000';
        return a < b ? r : best;
    }, rooms[0]);
}
function tidyStreak(){
    const dates = new Set(data.tidy.map(x => x.date));
    let d = todayStr();
    if (!dates.has(d)) d = shiftDate(d, -1);
    let n = 0;
    while (dates.has(d) && n < 3650) { n++; d = shiftDate(d, -1); }
    return n;
}
function relDays(iso){
    if (!iso) return 'mai';
    const n = daysBetween(iso, todayStr());
    return n === 0 ? 'oggi' : n === 1 ? 'ieri' : `${n} giorni fa`;
}
function timerLeft(){
    const tm = ui.timer;
    if (!tm) return 0;
    return tm.endAt ? Math.max(0, Math.round((tm.endAt - Date.now()) / 1000)) : tm.left;
}
function fmtClock(sec){ return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
function tidyBadgeText(){
    if (ui.timer) return `${Math.ceil(timerLeft() / 60)}′`;
    return tidyOn(todayStr()).length ? '✓' : '';
}
function renderTidy(app){
    const st = settings(), today = todayStr(), tm = ui.timer;
    const rooms = sortedRooms(), sug = suggestedRoom();
    if (!getRoom(ui.tidyRoom)) ui.tidyRoom = sug ? sug.id : null;
    const sel = getRoom(ui.tidyRoom);
    const doneToday = tidyOn(today), streak = tidyStreak();
    const recent = [...data.tidy].sort((a, b) => b.date.localeCompare(a.date) || 0).slice(0, 7);
    let timerHtml;
    if (tm) {
        const left = timerLeft(), frac = tm.total ? left / tm.total : 0;
        const room = getRoom(tm.roomId);
        const C = 2 * Math.PI * 88;
        timerHtml = `<div class="timer-card">
            <div class="timer-room">${escHtml(room ? room.name : tm.roomName || 'Riordino')}</div>
            <div class="ring"><svg viewBox="0 0 200 200"><circle class="ring-bg" cx="100" cy="100" r="88"/>
                <circle class="ring-fg" id="tidyRing" cx="100" cy="100" r="88" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/></svg>
                <div class="ring-clock" id="tidyClock">${fmtClock(left)}</div></div>
            <div class="timer-note">${tm.endAt ? 'Non serve che sia perfetto: quando suona, ti fermi.' : 'In pausa'}</div>
            <div class="modal-btns">
                ${tm.endAt ? `<button class="btn btn-secondary" onclick="pauseTidy()">Pausa</button>` : `<button class="btn btn-primary" onclick="resumeTidy()">Riprendi</button>`}
                <button class="btn btn-secondary" onclick="finishTidy(false)">Ho finito</button>
            </div>
            <button class="link-btn danger" style="margin-top:10px;" onclick="cancelTidy()">Annulla senza salvare</button>
        </div>`;
    } else {
        timerHtml = `<div class="timer-card">
            ${doneToday.length ? `<div class="tidy-done">Oggi hai già riordinato: ${escHtml(doneToday.map(x => (getRoom(x.roomId) || {}).name || x.roomName).join(', '))}. Basta così, oppure un altro giro se ti va.</div>` : ''}
            <div class="field-label" style="margin-top:0;">Dove oggi?</div>
            <div class="room-grid">${rooms.map(r => {
                const last = lastTidyOf(r.id);
                return `<button class="room-card${r.id === ui.tidyRoom ? ' on' : ''}" onclick="ui.tidyRoom=${jsArg(r.id)};saveUi();render()">
                    <span class="room-name">${roomIconHtml(r, 'xs')}${escHtml(r.name)}</span><span class="room-last">${r.id === (sug && sug.id) && last !== today ? 'suggerita · ' : ''}${relDays(last)}</span></button>`;
            }).join('') || `<div class="empty-note">Aggiungi le tue stanze.</div>`}</div>
            <button class="btn btn-primary big-start" onclick="startTidy()" ${sel ? '' : 'disabled'}>Inizia ${st.tidyMin} minuti${sel ? ' in ' + escHtml(sel.name.toLowerCase()) : ''}</button>
        </div>`;
    }
    app.innerHTML = `
        <div class="sec-head"><div><div class="sec-title">Riordino ${helpBtn('tidy')}</div><div class="sec-sub">${st.tidyMin} minuti al giorno, una stanza alla volta</div></div>
            ${streak ? `<span class="streak">${streak} ${streak === 1 ? 'giorno' : 'giorni'} di fila</span>` : ''}</div>
        ${timerHtml}
        ${recent.length ? `<div class="block card"><div class="block-title"><span>Ultime volte</span></div>
            ${recent.map(x => `<div class="e-row static"><span class="e-name">${escHtml((getRoom(x.roomId) || {}).name || x.roomName || 'Stanza')}<span class="e-days">${escHtml(relDays(x.date))}, ${x.minutes} min</span></span>
                ${spoonsOn() ? `<span class="m-spoon">🥄${fmtSp(x.cost)}</span>` : ''}<button class="shop-edit" onclick="deleteTidy(${jsArg(x.id)})" aria-label="Elimina">✕</button></div>`).join('')}</div>` : ''}
        <div class="block card"><div class="block-title"><span>Impostazioni</span></div>
            <div class="set-row"><div><div class="set-name">Durata</div></div>
                <div class="chip-row" style="margin:0;">${[10, 15, 20, 30].map(n => `<button class="chip${st.tidyMin === n ? ' on' : ''}" onclick="setTidyMin(${n})">${n}′</button>`).join('')}</div></div>
            <div class="set-row${spoonsOn() ? '' : ' hidden'}"><div><div class="set-name">Cucchiaini</div><div class="set-desc">Quanto ti costa un giro completo</div></div>
                <div class="sp-stepper on"><button onclick="stepTidyCost(-1)" aria-label="Meno">−</button><span>🥄 ${fmtSp(st.tidyCost)}</span><button onclick="stepTidyCost(1)" aria-label="Più">+</button></div></div>
            <label class="check-row set-check${spoonsOn() ? '' : ' hidden'}"><input type="checkbox" ${st.tidyDaily ? 'checked' : ''} onchange="settings().tidyDaily=this.checked;save();">
                <span><b>Mettilo in programma ogni giorno</b>: finché non lo fai conta tra le energie previste</span></label>
            <button class="btn btn-secondary" onclick="openRoomsModal()">Gestisci stanze</button>
        </div>`;
    if (tm && tm.endAt) startTick();
}
function setTidyMin(n){ settings().tidyMin = n; save(); render(); }
function stepTidyCost(dir){ const st = settings(); st.tidyCost = clamp(qr(st.tidyCost + dir * 0.25), 0, TASK_COST_MAX); save(); render(); }

// ── Timer ───────────────────────────────────────────────────────────────────
let _tick = null, _wake = null, _audio = null;
function startTick(){
    clearInterval(_tick);
    _tick = setInterval(() => {
        if (!ui.timer || !ui.timer.endAt) { clearInterval(_tick); return; }
        const left = timerLeft();
        const clock = $('tidyClock'), ring = $('tidyRing');
        if (clock) clock.textContent = fmtClock(left);
        if (ring) { const C = 2 * Math.PI * 88; ring.setAttribute('stroke-dashoffset', C * (1 - left / ui.timer.total)); }
        const bd = $('badgeTidy'); if (bd) bd.textContent = tidyBadgeText();
        if (left <= 0) finishTidy(true);
    }, 1000);
}
async function keepAwake(on){
    try {
        if (on && 'wakeLock' in navigator && !_wake) { _wake = await navigator.wakeLock.request('screen'); _wake.addEventListener('release', () => { _wake = null; }); }
        if (!on && _wake) { await _wake.release(); _wake = null; }
    } catch (_) { _wake = null; }
}
function startTidy(){
    const r = getRoom(ui.tidyRoom);
    if (!r) return;
    // l'audio va "sbloccato" con un tocco, così il segnale finale può suonare
    try { _audio = _audio || new (window.AudioContext || window.webkitAudioContext)(); _audio.resume(); } catch (_) {}
    const total = settings().tidyMin * 60;
    ui.timer = { roomId:r.id, roomName:r.name, total, endAt:Date.now() + total * 1000, left:total };
    saveUi(); keepAwake(true); render();
}
function pauseTidy(){
    if (!ui.timer || !ui.timer.endAt) return;
    ui.timer.left = timerLeft(); ui.timer.endAt = null;
    saveUi(); keepAwake(false); clearInterval(_tick); render();
}
function resumeTidy(){
    if (!ui.timer || ui.timer.endAt) return;
    ui.timer.endAt = Date.now() + ui.timer.left * 1000;
    saveUi(); keepAwake(true); render();
}
function cancelTidy(){
    confirmDialog({ title:'Annullare?', msg:'Il giro di riordino non verrà salvato.', ok:'Annulla il giro' }, () => {
        ui.timer = null; saveUi(); clearInterval(_tick); keepAwake(false); render();
    });
}
function chime(){
    try {
        const ctx = _audio || new (window.AudioContext || window.webkitAudioContext)();
        ctx.resume();
        [659.25, 783.99, 1046.5].forEach((f, i) => {
            const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * 0.22;
            o.type = 'sine'; o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
            o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 0.65);
        });
    } catch (_) {}
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (_) {}
}
// auto = il tempo è scaduto; altrimenti "Ho finito" (conta i minuti fatti davvero)
function finishTidy(auto, silent){
    const tm = ui.timer;
    if (!tm) return;
    clearInterval(_tick);
    const elapsed = auto ? tm.total : tm.total - timerLeft();
    const minutes = clamp(Math.round(elapsed / 60), 1, 180);
    const st = settings();
    const full = tm.total / 60;
    const cost = qr(st.tidyCost * Math.min(1, minutes / full)) || (st.tidyCost ? 0.25 : 0);
    const room = getRoom(tm.roomId);
    // la data è quella in cui il giro è finito (anche se l'app era chiusa)
    const endDate = auto && tm.endAt ? localDateStr(new Date(Math.min(tm.endAt, Date.now()))) : todayStr();
    const rec = { id:uid(), date:endDate, roomId:tm.roomId, roomName:room ? room.name : tm.roomName, minutes, cost };
    data.tidy.push(rec);
    ui.timer = null; saveUi(); keepAwake(false);
    if (auto && !silent) chime();
    save(); render();
    showToast(`✨ ${minutes} minuti in ${(rec.roomName || 'casa').toLowerCase()}. Ben fatto!`, { label:'Annulla', fn:() => {
        data.tidy = data.tidy.filter(x => x.id !== rec.id); save(); render();
    } });
}
function deleteTidy(id){
    data.tidy = data.tidy.filter(x => x.id !== id);
    save(); render();
}
// All'avvio o al ritorno nell'app: se il tempo è finito mentre eri altrove, salva il giro
function resumeTimerState(){
    if (!ui.timer || !ui.timer.endAt) return;
    if (timerLeft() <= 0) finishTidy(true, true); // eri altrove: niente suono, solo il salvataggio
    else { startTick(); keepAwake(true); }
}

// ═══════════════════════════════════════════════════════════════════════════
//  FRIGO (inventario con scadenze)
// ═══════════════════════════════════════════════════════════════════════════
// Durate tipiche in giorni, usate solo se non c'è ancora uno storico per quel prodotto
const COMMON_SHELF = { latte:7, yogurt:14, mozzarella:5, burrata:3, ricotta:5, stracchino:6, panna:7, burro:30, uova:21,
    parmigiano:30, formaggio:14, prosciutto:5, affettati:5, mortadella:5, salame:20, pollo:2, tacchino:2, macinata:2,
    carne:3, pesce:2, salmone:2, insalata:4, rucola:3, spinaci:4, fragole:3, frutti:3, banane:5, pomodori:6, zucchine:7,
    funghi:4, pane:3, sugo:5, pesto:7, hummus:5, tofu:7, succo:7, avanzi:3 };
const OPEN_CHIPS = [1, 2, 3, 5, 7, 14];
function fridgeExpiry(x){
    let e = x.expiry;
    if (x.openedAt && x.openDays) { const o = shiftDate(x.openedAt, x.openDays); if (!e || o < e) e = o; }
    return e;
}
function daysToExpiry(x){ const e = fridgeExpiry(x); return e ? daysBetween(todayStr(), e) : null; }
function expLevel(d){ return d === null ? 'none' : d < 0 ? 'gone' : d <= 1 ? 'soon' : d <= 3 ? 'near' : 'ok'; }
function expText(d){
    if (d === null) return 'senza scadenza';
    if (d < -1) return `scaduto da ${-d} giorni`;
    if (d === -1) return 'scaduto ieri';
    if (d === 0) return 'scade oggi';
    if (d === 1) return 'scade domani';
    return `scade tra ${d} giorni`;
}
// Quanto dura di solito: prima lo storico (mediana delle ultime 3 volte), poi la tabella
function typicalShelf(name){
    const n = normName(name);
    if (!n) return null;
    const past = data.fridgeLog.filter(l => normName(l.name) === n && l.days !== null)
        .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map(l => l.days).sort((a, b) => a - b);
    if (past.length) return { days:past[Math.floor(past.length / 2)], from:'storico' };
    const key = Object.keys(COMMON_SHELF).find(k => n.includes(k));
    return key ? { days:COMMON_SHELF[key], from:'tipico' } : null;
}
function zoneForShopCat(catId){
    if (/surgelati/.test(catId || '')) return 'freezer';
    if (/dispensa|pane|bevande|pulizia|igiene/.test(catId || '')) return 'pantry';
    return 'fridge';
}
function freshShopCat(catId){ return /frutta|latticini|carne|surgelati/.test(catId || ''); }
function fridgeSoon(){
    return data.fridge.map(x => ({ x, d:daysToExpiry(x) })).filter(o => o.d !== null && o.d <= Math.max(1, settings().fridgeDays))
        .sort((a, b) => a.d - b.d);
}
// Scheda in "Oggi": cosa consumare per primo
function fridgeTodayHtml(){
    const soon = fridgeSoon();
    if (!soon.length) return '';
    return `<div class="fridge-alert" onclick="setSection('fridge')">
        <div class="fa-title">Da consumare presto</div>
        <div class="fa-list">${soon.slice(0, 5).map(o => `<span class="fa-item lvl-${expLevel(o.d)}">${escHtml(o.x.name)} · ${escHtml(expText(o.d).replace('scade ', ''))}</span>`).join('')}
            ${soon.length > 5 ? `<span class="fa-item">+${soon.length - 5}</span>` : ''}</div></div>`;
}

let fz = { zone:'fridge', expiry:null, chip:null };
function renderFridge(app){
    const zf = ui.fridgeZone || 'all';
    const items = data.fridge.filter(x => zf === 'all' || x.zone === zf).map(x => ({ x, d:daysToExpiry(x) }));
    const groups = [
        ['gone', 'Scaduti'], ['soon', 'Oggi e domani'], ['near', 'Entro 3 giorni'], ['ok', 'Più avanti'], ['none', 'Senza scadenza'] ];
    const month = todayStr().slice(0, 7);
    const logM = data.fridgeLog.filter(l => l.date.slice(0, 7) === month);
    const eaten = logM.filter(l => l.outcome === 'eaten').length, wasted = logM.filter(l => l.outcome === 'wasted');
    const st = settings();
    app.innerHTML = `
        <div class="sec-head"><div><div class="sec-title">Frigo ${helpBtn('fridge')}</div><div class="sec-sub">Cosa c’è e cosa scade per primo</div></div>
            <button class="add-btn" onclick="openSettings('fridge')">${st.fridgeRemind ? '🔔 Attivi' : '🔔 Promemoria'}</button></div>
        <div class="card fridge-add">
            <input type="text" id="fzName" list="fzNames" placeholder="Cosa metti dentro? (es. yogurt)" maxlength="60" autocomplete="off"
                oninput="fridgeNameInput()" onkeydown="if(event.key==='Enter'){event.preventDefault();addFridgeItem();}">
            <datalist id="fzNames">${fridgeNameSuggestions().map(n => `<option value="${escHtml(n)}">`).join('')}</datalist>
            <div class="fz-row">
                <input type="text" id="fzQty" placeholder="Quantità (facoltativa)" maxlength="30">
                <div class="seg">${Object.entries(FRIDGE_ZONES).map(([k, v]) => `<button class="${fz.zone === k ? 'on' : ''}" onclick="fz.zone='${k}';renderFridgeChips()">${v}</button>`).join('')}</div>
            </div>
            <div class="field-label" style="margin-top:10px;">Scade</div>
            <div class="chip-row" id="fzChips"></div>
            <input type="date" id="fzDate" class="hidden" onchange="fz.expiry=this.value||null;fz.chip='date';renderFridgeChips()">
            <button class="btn btn-primary" onclick="addFridgeItem()">Aggiungi</button>
        </div>
        <div class="shop-toolbar"><div class="seg">
            ${[['all', 'Tutto'], ...Object.entries(FRIDGE_ZONES)].map(([k, v]) => `<button class="${zf === k ? 'on' : ''}" onclick="ui.fridgeZone='${k}';saveUi();render()">${v}</button>`).join('')}
        </div></div>
        ${items.length ? groups.map(([lvl, title]) => {
            const g = items.filter(o => expLevel(o.d) === lvl).sort((a, b) => (a.d ?? 9999) - (b.d ?? 9999) || a.x.name.localeCompare(b.x.name, 'it'));
            if (!g.length) return '';
            return `<div class="block"><div class="block-title${lvl === 'gone' ? ' late' : ''}"><span>${title}</span><span class="count">${g.length}</span></div>
                ${g.map(o => fridgeRowHtml(o.x, o.d, zf === 'all')).join('')}</div>`;
        }).join('') : `<div class="empty-note">${zf === 'all' ? 'Vuoto. Aggiungi qui sopra quello che hai, soprattutto le cose che scadono presto. Dopo “Spesa fatta” te lo propongo io.' : 'Niente qui.'}</div>`}
        ${logM.length ? `<div class="block card"><div class="block-title"><span>Questo mese</span></div>
            <div class="e-summary">${eaten} ${eaten === 1 ? 'prodotto consumato' : 'prodotti consumati'}, ${wasted.length} ${wasted.length === 1 ? 'buttato' : 'buttati'}.${wasted.length ? ` Buttati: ${escHtml([...new Set(wasted.map(l => l.name))].slice(0, 6).join(', '))}.` : ' Ottimo, niente sprechi.'}</div></div>` : ''}`;
    renderFridgeChips();
}
function fridgeRowHtml(x, d, showZone){
    const a = jsArg(x.id), lvl = expLevel(d);
    const extra = [];
    if (x.qty) extra.push(escHtml(x.qty));
    if (showZone && x.zone !== 'fridge') extra.push(FRIDGE_ZONES[x.zone]);
    if (x.openedAt) extra.push(`aperto ${escHtml(fmtRel(x.openedAt))}`);
    return `<div class="fz-item lvl-${lvl}" onclick="openFridgeItem(${a})">
        <span class="fz-dot"></span>
        <div class="fz-body"><div class="fz-name">${escHtml(x.name)}</div>
            <div class="task-meta"><span class="fz-exp">${escHtml(expText(d))}</span>${extra.map(e => `<span>${e}</span>`).join('')}</div></div>
        <button class="fz-done" onclick="event.stopPropagation();finishFridge(${a},'eaten')" aria-label="Consumato" title="Consumato">✓</button>
    </div>`;
}
function fridgeNameSuggestions(){
    const set = new Set();
    data.fridgeLog.slice(-80).forEach(l => set.add(l.name));
    data.shopItems.filter(i => freshShopCat(i.catId)).forEach(i => set.add(i.name));
    return [...set].sort((a, b) => a.localeCompare(b, 'it'));
}
function fridgeNameInput(){
    const typ = typicalShelf($('fzName').value);
    if (fz.chip === 'auto' || fz.chip === null) { fz.expiry = typ ? shiftDate(todayStr(), typ.days) : null; fz.chip = typ ? 'auto' : null; }
    renderFridgeChips();
}
function renderFridgeChips(){
    const box = $('fzChips');
    if (!box) return;
    document.querySelectorAll('.fridge-add .seg button').forEach((b, i) => b.classList.toggle('on', Object.keys(FRIDGE_ZONES)[i] === fz.zone));
    const typ = typicalShelf($('fzName') ? $('fzName').value : '');
    const today = todayStr();
    const chips = [];
    if (typ) chips.push(['auto', `${typ.from === 'storico' ? 'Come l’altra volta' : 'Di solito'} · ${typ.days} gg`, shiftDate(today, typ.days)]);
    [[1, 'Domani'], [3, '3 giorni'], [7, '1 settimana'], [30, '1 mese']].forEach(([n, l]) => chips.push(['d' + n, l, shiftDate(today, n)]));
    box.innerHTML = chips.map(([k, l, v]) => `<button type="button" class="chip${fz.chip === k ? ' on' : ''}" onclick="fz.chip='${k}';fz.expiry='${v}';renderFridgeChips()">${l}</button>`).join('')
        + `<button type="button" class="chip${fz.chip === 'date' ? ' on' : ''}" onclick="const i=$('fzDate');i.classList.remove('hidden');i.showPicker&&i.showPicker();">${fz.chip === 'date' && fz.expiry ? escHtml(fmtDate(fz.expiry)) : 'Data…'}</button>`
        + `<button type="button" class="chip${fz.chip === 'none' ? ' on' : ''}" onclick="fz.chip='none';fz.expiry=null;renderFridgeChips()">Nessuna</button>`;
}
function addFridgeItem(){
    const inp = $('fzName'), name = inp ? inp.value.trim() : '';
    if (!name) { if (inp) inp.focus(); return; }
    const nice = name.charAt(0).toUpperCase() + name.slice(1);
    data.fridge.push({ id:uid(), name:nice, qty:$('fzQty').value.trim(), zone:fz.zone, expiry:fz.expiry, openedAt:null, openDays:null, added:todayStr() });
    save();
    const exp = fz.expiry;
    fz = { zone:fz.zone, expiry:null, chip:null };
    render();
    showToast(`${nice} aggiunto${exp ? `: ${expText(daysBetween(todayStr(), exp))}` : ''}`);
    const again = $('fzName'); if (again) again.focus();
}
let editingFridgeId = null;
function openFridgeItem(id){
    const x = data.fridge.find(i => i.id === id);
    if (!x) return;
    editingFridgeId = id;
    const d = daysToExpiry(x), a = jsArg(id);
    $('fridgeBody').innerHTML = `
        <div class="modal-title">${escHtml(x.name)}</div>
        <div class="fz-status lvl-${expLevel(d)}">${escHtml(expText(d))}${x.openedAt && x.openDays ? ` · aperto ${escHtml(fmtRel(x.openedAt))}, si conserva ${x.openDays} giorni` : ''}</div>
        <input type="text" id="fiName" value="${escHtml(x.name)}" maxlength="60" aria-label="Nome">
        <div class="field-row">
            <input type="text" id="fiQty" value="${escHtml(x.qty)}" placeholder="Quantità" maxlength="30" aria-label="Quantità">
            <select class="styled-select" id="fiZone" aria-label="Zona">${Object.entries(FRIDGE_ZONES).map(([k, v]) => `<option value="${k}"${x.zone === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
        </div>
        <div class="field-label">Scadenza sulla confezione</div>
        <input type="date" id="fiDate" value="${x.expiry || ''}">
        <div class="field-label">${x.openedAt ? 'Aperto: dura ancora…' : 'L’hai aperto?'}</div>
        <div class="chip-row">${OPEN_CHIPS.map(n => `<button type="button" class="chip${x.openedAt && x.openDays === n ? ' on' : ''}" onclick="setOpened(${a},${n})">${n} ${n === 1 ? 'giorno' : 'giorni'}</button>`).join('')}
            ${x.openedAt ? `<button type="button" class="chip" onclick="setOpened(${a},0)">Non aperto</button>` : ''}</div>
        <div class="e-hint" style="margin-top:0;">${x.openedAt ? `Aperto il ${escHtml(fmtDate(x.openedAt))}. ` : ''}Dopo l’apertura molti prodotti durano pochi giorni: la scadenza si accorcia da sola.</div>
        <label class="check-row" style="margin-top:10px;"><input type="checkbox" id="fiToShop"> Finito: rimettilo nella lista della spesa</label>
        <div class="modal-btns">
            <button class="btn btn-primary" onclick="finishFridge(${a},'eaten')">✓ Consumato</button>
            <button class="btn btn-secondary" onclick="finishFridge(${a},'wasted')">Buttato</button>
        </div>
        <div class="modal-btns">
            <button class="btn btn-secondary" onclick="saveFridgeItem()">Salva modifiche</button>
            <button class="btn btn-secondary" onclick="closeModal('modalFridge')">Chiudi</button>
        </div>
        <button class="link-btn danger" style="margin-top:10px;" onclick="deleteFridgeItem(${a})">Elimina (inserito per sbaglio)</button>`;
    openModal('modalFridge');
}
function readFridgeForm(x){
    const name = $('fiName').value.trim();
    if (name) x.name = name;
    x.qty = $('fiQty').value.trim();
    x.zone = $('fiZone').value;
    x.expiry = isIso($('fiDate').value) ? $('fiDate').value : null;
}
function saveFridgeItem(){
    const x = data.fridge.find(i => i.id === editingFridgeId);
    if (!x) { closeModal('modalFridge'); return; }
    readFridgeForm(x);
    save(); closeModal('modalFridge'); render();
}
function setOpened(id, n){
    const x = data.fridge.find(i => i.id === id);
    if (!x) return;
    readFridgeForm(x);
    if (n) { x.openedAt = x.openedAt || todayStr(); x.openDays = n; }
    else { x.openedAt = null; x.openDays = null; }
    save(); render(); openFridgeItem(id);
}
function finishFridge(id, outcome){
    const x = data.fridge.find(i => i.id === id);
    if (!x) return;
    const toShop = $('fiToShop') && editingFridgeId === id && $('fiToShop').checked;
    if (editingFridgeId === id && $('fiName')) readFridgeForm(x);
    const before = JSON.parse(JSON.stringify(x));
    const today = todayStr();
    const exp = x.expiry || fridgeExpiry(x);
    const log = { id:uid(), name:x.name, zone:x.zone, added:x.added, date:today, outcome,
        days:exp && x.added ? Math.max(0, daysBetween(x.added, exp)) : null };
    data.fridge = data.fridge.filter(i => i.id !== id);
    data.fridgeLog.push(log);
    // lo storico serve per le durate tipiche: bastano gli ultimi 300 movimenti
    if (data.fridgeLog.length > 300) data.fridgeLog = data.fridgeLog.slice(-300);
    let shopMsg = '';
    if (toShop) shopMsg = addNameToShopping(x.name) ? ' e rimesso in lista' : '';
    save(); closeModal('modalFridge'); render();
    showToast(`${outcome === 'eaten' ? '✓ Consumato' : 'Buttato'}: ${x.name}${shopMsg}`, { label:'Annulla', fn:() => {
        data.fridgeLog = data.fridgeLog.filter(l => l.id !== log.id);
        data.fridge.push(before); save(); render();
    } });
}
function deleteFridgeItem(id){
    data.fridge = data.fridge.filter(i => i.id !== id);
    save(); closeModal('modalFridge'); render();
}
// Ritorna true se il prodotto è stato segnato "da comprare"
function addNameToShopping(name){
    const n = normName(name);
    let it = data.shopItems.find(i => normName(i.name) === n);
    if (!it) {
        const cat = sortedShopCats()[0];
        it = { id:uid(), catId:cat ? cat.id : null, name, need:false, qty:'', shops:[] };
        data.shopItems.push(it);
    }
    it.need = true;
    return true;
}

// ── Dalla spesa al frigo ────────────────────────────────────────────────────
let toFridge = [];
function openToFridge(bought){
    toFridge = bought.map(i => {
        const typ = typicalShelf(i.name);
        return { name:i.name, qty:i.qty || '', zone:zoneForShopCat(i.catId), on:freshShopCat(i.catId), days:typ ? typ.days : (freshShopCat(i.catId) ? 5 : 0) };
    });
    if (!toFridge.length) return;
    renderToFridge();
    openModal('modalToFridge');
}
function renderToFridge(){
    const opts = [0, 2, 3, 5, 7, 10, 14, 30, 90];
    $('toFridgeBody').innerHTML = `
        <div class="modal-title">Metti via la spesa?</div>
        <p class="confirm-msg">Spunta quello che vuoi tenere d’occhio nel frigo e scegli tra quanto scade. Le cose fresche sono già spuntate.</p>
        <div class="tf-list">${toFridge.map((r, i) => `<div class="tf-row${r.on ? ' on' : ''}">
            <button class="shop-box" onclick="toFridge[${i}].on=!toFridge[${i}].on;renderToFridge()" aria-label="Includi ${escHtml(r.name)}"></button>
            <span class="tf-name" onclick="toFridge[${i}].on=!toFridge[${i}].on;renderToFridge()">${escHtml(r.name)}<small>${FRIDGE_ZONES[r.zone]}</small></span>
            <select class="mg-cost" onchange="toFridge[${i}].days=+this.value;toFridge[${i}].on=true;renderToFridge()" aria-label="Scadenza">
                ${opts.map(n => `<option value="${n}"${r.days === n ? ' selected' : ''}>${n ? (n < 30 ? n + ' gg' : n === 30 ? '1 mese' : '3 mesi') : 'nessuna'}</option>`).join('')}
            </select></div>`).join('')}</div>
        <div class="modal-btns">
            <button class="btn btn-primary" onclick="saveToFridge()">Aggiungi (${toFridge.filter(r => r.on).length})</button>
            <button class="btn btn-secondary" onclick="closeModal('modalToFridge')">No, grazie</button>
        </div>`;
}
function saveToFridge(){
    const today = todayStr();
    const sel = toFridge.filter(r => r.on);
    sel.forEach(r => data.fridge.push({ id:uid(), name:r.name, qty:r.qty, zone:r.zone, expiry:r.days ? shiftDate(today, r.days) : null, openedAt:null, openDays:null, added:today }));
    save(); closeModal('modalToFridge'); render();
    if (sel.length) showToast(`${sel.length} ${sel.length === 1 ? 'prodotto' : 'prodotti'} nel frigo`);
}

// ═══════════════════════════════════════════════════════════════════════════
//  DIARIO: umore ("tre cose belle"), fibromialgia, cefalee
//  Un record al giorno per umore e fibro (id = data), un record per attacco
//  di mal di testa. Stessa sync per elemento del resto dell'app.
// ═══════════════════════════════════════════════════════════════════════════
// ── Normalizzazione (chiamata da normalizeData) ─────────────────────────────
function normDiary(d){
    const strList = (a, max) => Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 60)))].slice(0, max || 40) : [];
    const lvl = (v, max) => (v === null || v === undefined || v === '') ? null : clamp(parseInt(v, 10) || 0, 0, max);
    d.journal = d.journal.filter(x => isIso(x.id));
    d.journal.forEach(x => {
        x.mood = (x.mood === null || x.mood === undefined) ? null : clamp(parseInt(x.mood, 10) || 3, 1, 5);
        x.feel = strList(x.feel);
        const g = Array.isArray(x.good) ? x.good : [];
        x.good = [0, 1, 2].map(i => typeof g[i] === 'string' ? g[i].slice(0, 300) : '');
        x.proud = typeof x.proud === 'string' ? x.proud.slice(0, 300) : '';
        x.note = typeof x.note === 'string' ? x.note.slice(0, 4000) : '';
    });
    d.pain = d.pain.filter(x => isIso(x.id));
    d.pain.forEach(x => {
        x.level = lvl(x.level, 10); x.fatigue = lvl(x.fatigue, 10);
        x.stiff = lvl(x.stiff, 3); x.fog = lvl(x.fog, 3); x.sleep = lvl(x.sleep, 2);
        x.flare = !!x.flare;
        x.areas = strList(x.areas); x.triggers = strList(x.triggers); x.helps = strList(x.helps); x.meds = strList(x.meds);
        x.note = typeof x.note === 'string' ? x.note.slice(0, 4000) : '';
    });
    d.headaches = d.headaches.filter(x => isIso(x.date));
    d.headaches.forEach(x => {
        x.start = parseTimeInput(x.start);
        x.ongoing = !!x.ongoing;
        x.endDate = !x.ongoing && isIso(x.endDate) && x.endDate >= x.date ? x.endDate : (x.ongoing ? null : x.date);
        x.end = x.ongoing ? null : parseTimeInput(x.end);
        x.intensity = [1, 2, 3].includes(+x.intensity) ? +x.intensity : 2;
        x.activity = lvl(x.activity, 2);
        x.where = strList(x.where); x.kind = strList(x.kind); x.symptoms = strList(x.symptoms); x.triggers = strList(x.triggers);
        x.doses = Array.isArray(x.doses) ? x.doses.filter(z => z && typeof z.name === 'string' && z.name.trim()).slice(0, 12).map(z => ({
            id:String(z.id || uid()), name:z.name.trim().slice(0, 60), date:isIso(z.date) ? z.date : x.date,
            time:parseTimeInput(z.time), effect:DOSE_EFFECT[z.effect] ? z.effect : null })) : [];
        x.note = typeof x.note === 'string' ? x.note.slice(0, 4000) : '';
        x.created = typeof x.created === 'number' ? x.created : 0;
    });
}
function normDiarySettings(st){
    const dy = (st.diary && typeof st.diary === 'object') ? st.diary : {};
    st.diary = { mood:dy.mood !== false, fibro:dy.fibro !== false, head:dy.head !== false, evening:dy.evening !== false, move:dy.move !== false };
    st.hcAt = typeof st.hcAt === 'number' ? st.hcAt : 0;
    st.age = (st.age === null || st.age === undefined || st.age === '' || isNaN(+st.age)) ? null : clamp(Math.round(+st.age), 10, 100);
    const obj = o => (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    const add = obj(st.diaryAdd), hide = obj(st.diaryHide);
    st.diaryAdd = {}; st.diaryHide = {};
    Object.keys(DIARY_LISTS).forEach(k => {
        const a = Array.isArray(add[k]) ? add[k] : [], h = Array.isArray(hide[k]) ? hide[k] : [];
        st.diaryAdd[k] = [...new Set(a.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 60)))];
        st.diaryHide[k] = [...new Set(h.filter(x => typeof x === 'string'))];
    });
}

// ── Accesso ai dati ─────────────────────────────────────────────────────────
function diaryOn(k){ return settings().diary[k] !== false; }
function diaryAny(){ return ['mood', 'fibro', 'head'].some(diaryOn); }
function journalRec(iso){ return data.journal.find(x => x.id === iso) || null; }
function ensureJournal(iso){
    let j = journalRec(iso);
    if (!j) { j = { id:iso, mood:null, feel:[], good:['', '', ''], proud:'', note:'' }; data.journal.push(j); }
    return j;
}
function painRec(iso){ return data.pain.find(x => x.id === iso) || null; }
function ensurePain(iso){
    let p = painRec(iso);
    if (!p) { p = { id:iso, level:null, fatigue:null, stiff:null, fog:null, sleep:null, flare:false, areas:[], triggers:[], helps:[], meds:[], note:'' }; data.pain.push(p); }
    return p;
}
function goodCount(j){ return j ? j.good.filter(s => s.trim()).length : 0; }
function journalFilled(j){ return !!(j && (j.mood !== null || goodCount(j) || j.feel.length || j.proud.trim() || j.note.trim())); }
function painFilled(p){ return !!(p && (p.level !== null || p.fatigue !== null || p.areas.length || p.flare || p.note.trim())); }
function listItems(key){
    const st = settings(), hidden = new Set(st.diaryHide[key] || []);
    return [...DIARY_LISTS[key].items.filter(x => !hidden.has(x)), ...(st.diaryAdd[key] || []).filter(x => !DIARY_LISTS[key].items.includes(x))];
}
function ongoingHeadaches(){ return data.headaches.filter(h => h.ongoing).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''))); }
function nowTime(){ const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; }
// Durata in minuti (null se mancano gli orari)
function headMinutes(h){
    if (!h.start) return null;
    let endD = h.endDate || h.date, endT = h.end;
    if (h.ongoing) { endD = todayStr(); endT = nowTime(); }
    if (!endT) return null;
    const toMin = (d, t) => daysBetween(h.date, d) * 1440 + (+t.slice(0, 2)) * 60 + (+t.slice(3, 5));
    const m = toMin(endD, endT) - toMin(h.date, h.start);
    return m >= 0 ? m : null;
}
function fmtDur(m){
    if (m === null || m === undefined) return '';
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60), r = m % 60;
    if (h >= 48) return `${Math.round(h / 24 * 10) / 10} giorni`.replace('.', ',');
    return r ? `${h} h ${r} min` : `${h} h`;
}
// Giorni toccati da un attacco (dalla data di inizio alla fine, o a oggi se in corso)
function headDays(h){
    const last = h.ongoing ? todayStr() : (h.endDate || h.date), out = [];
    for (let d = h.date; d <= last && out.length < 31; d = shiftDate(d, 1)) out.push(d);
    return out;
}
function monthRange(off){
    const now = new Date(), b = new Date(now.getFullYear(), now.getMonth() + off, 1);
    return { from:localDateStr(b), to:localDateStr(new Date(b.getFullYear(), b.getMonth() + 1, 0)), y:b.getFullYear(), m:b.getMonth() };
}
function headStats(from, to){
    const eps = data.headaches.filter(h => headDays(h).some(d => d >= from && d <= to));
    const days = new Set(), medDays = new Set();
    eps.forEach(h => {
        headDays(h).forEach(d => { if (d >= from && d <= to) days.add(d); });
        h.doses.forEach(z => { if (z.date >= from && z.date <= to) medDays.add(z.date); });
    });
    return { eps, days, medDays, strong:eps.filter(h => h.intensity === 3).length };
}

// ── Salvataggio dei campi di testo (mentre scrivi, senza ridisegnare) ──────
let _diaryTimer = null;
function diaryText(kind, field, val, idx){
    const iso = diaryDate;
    const r = kind === 'pain' ? ensurePain(iso) : ensureJournal(iso);
    if (field === 'good') r.good[idx] = String(val).slice(0, 300);
    else r[field] = String(val).slice(0, field === 'note' ? 4000 : 300);
    clearTimeout(_diaryTimer);
    _diaryTimer = setTimeout(flushDiarySave, 700);
    if (field === 'good') { const c = $('goodCount'); if (c) c.textContent = `${goodCount(r)}/3`; }
}
function flushDiarySave(){
    if (!_diaryTimer) return;
    clearTimeout(_diaryTimer); _diaryTimer = null;
    save();
}

// ── Sezione ─────────────────────────────────────────────────────────────────
let diaryDate = todayStr(), diaryMonth = 0, jarPick = null, _heavyToastDay = null;
function diaryTabs(){
    return [['mood', 'Umore'], ['fibro', 'Fibro'], ['move', 'Movimento'], ['head', 'Cefalee'], ['trend', 'Mese']]
        .filter(([k]) => k === 'trend' || (k === 'move' ? moveOn() : diaryOn(k)));
}
function setDiaryTab(k){ flushDiarySave(); ui.diaryTab = k; saveUi(); window.scrollTo(0, 0); renderDiary($('appContent')); }
function renderDiary(app){
    const tabs = diaryTabs();
    if (!tabs.some(t => t[0] === ui.diaryTab)) ui.diaryTab = tabs[0][0];
    if (diaryDate > todayStr()) diaryDate = todayStr();
    const helpTopic = { mood:'diary', fibro:'fibro', move:'move', head:'head', trend:'trend' }[ui.diaryTab];
    app.innerHTML = `<div class="view-toggle dy-tabs">${tabs.map(([k, l]) => `<button class="view-btn${ui.diaryTab === k ? ' active' : ''}" onclick="setDiaryTab('${k}')">${l}</button>`).join('')}${helpBtn(helpTopic)}</div>
        <div id="diaryArea"></div>`;
    renderDiaryArea();
}
function renderDiaryArea(){
    const area = $('diaryArea');
    if (!area) return;
    if (ui.diaryTab === 'mood') renderMoodPage(area);
    else if (ui.diaryTab === 'fibro') renderFibroPage(area);
    else if (ui.diaryTab === 'head') renderHeadPage(area);
    else if (ui.diaryTab === 'move') { renderMovePage(area); hcAutoImport(); }
    else renderTrendPage(area);
}
function shiftDiaryDate(n){
    flushDiarySave();
    const d = shiftDate(diaryDate, n);
    if (d > todayStr()) return;
    diaryDate = d; jarPick = null; renderDiaryArea();
}
function setDiaryDate(iso){ flushDiarySave(); diaryDate = iso > todayStr() ? todayStr() : iso; jarPick = null; renderDiaryArea(); }
function openDiaryDay(tab, iso){
    if (iso > todayStr()) return;
    flushDiarySave();
    diaryDate = iso; ui.section = 'diary'; ui.diaryTab = tab; saveUi();
    window.scrollTo(0, 0); render();
}
function diaryDateNav(){
    const t = todayStr(), d = diaryDate, dt = parseLocalDate(d);
    const label = d === t ? 'Oggi' : d === shiftDate(t, -1) ? 'Ieri' : `${DOW_FULL[dt.getDay()]}`;
    return `<div class="dy-nav">
        <button class="gcal-arrow" onclick="shiftDiaryDate(-1)" aria-label="Giorno prima">❮</button>
        <div class="dy-nav-mid"><div class="gcal-nav-label">${label}</div><div class="dy-nav-sub">${dt.getDate()} ${MONTHS_IT[dt.getMonth()].toLowerCase()} ${dt.getFullYear()}</div></div>
        <button class="gcal-arrow" onclick="shiftDiaryDate(1)" aria-label="Giorno dopo" ${d >= t ? 'disabled' : ''}>❯</button>
    </div>${d !== t ? `<button class="link-btn dy-today" onclick="setDiaryDate(todayStr())">Torna a oggi</button>` : ''}`;
}
function monthNav(){
    const r = monthRange(diaryMonth);
    return `<div class="dy-nav">
        <button class="gcal-arrow" onclick="diaryMonth--;renderDiaryArea()" aria-label="Mese precedente">❮</button>
        <div class="dy-nav-mid"><div class="gcal-nav-label">${MONTHS_IT[r.m]} ${r.y}</div></div>
        <button class="gcal-arrow" onclick="diaryMonth++;renderDiaryArea()" aria-label="Mese successivo" ${diaryMonth >= 0 ? 'disabled' : ''}>❯</button>
    </div>`;
}
// Riga del check-in e dei cucchiaini di quel giorno (per vedere i collegamenti)
function dayContextHtml(iso){
    if (!spoonsOn() || !hasCheckin(iso)) return '';
    const d = dayRec(iso), bits = [];
    const names = { sleep:'sonno', body:'corpo', mind:'testa' };
    CHECKIN_QS.forEach(q => { if (d[q.key] !== null) bits.push(`${names[q.key] || q.key}: ${q.opts[d[q.key]].toLowerCase()}`); });
    const spent = spentOn(iso);
    return `<div class="dy-context">🥄 ${iso === todayStr() ? `${fmtSp(spent)} spesi finora su ${d.spoons}` : `${fmtSp(spent)} spesi su ${d.spoons}`}${bits.length ? ` · ${escHtml(bits.join(' · '))}` : ''}</div>`;
}
// Chip a scelta multipla. target: 'journal' | 'pain' | 'hf' (modulo cefalea)
function chipsHtml(listKey, selected, target, field){
    const items = listKey === 'feel' ? FEELINGS : listItems(listKey);
    const all = [...items, ...selected.filter(x => !items.includes(x))];
    return `<div class="chip-row">${all.map(x => `<button type="button" class="chip${selected.includes(x) ? ' on' : ''}" onclick="toggleDiaryChip('${target}','${field}',${jsArg(x)})">${escHtml(x)}</button>`).join('')}
        ${listKey !== 'feel' ? `<button type="button" class="chip chip-add" onclick="openDiaryAdd('${listKey}','${target}','${field}')">+ ${listKey === 'meds' ? 'Farmaco' : 'Altro'}</button>` : ''}</div>`;
}
function toggleDiaryChip(target, field, val){
    if (target === 'hf') { readHeadForm(); hfToggle(field, val); return; }
    flushDiarySave();
    const r = target === 'pain' ? ensurePain(diaryDate) : ensureJournal(diaryDate);
    r[field] = r[field].includes(val) ? r[field].filter(x => x !== val) : [...r[field], val];
    save(); keepScroll(renderDiaryArea);
}
// Ridisegna senza far saltare la pagina
function keepScroll(fn){ const y = window.scrollY; fn(); window.scrollTo(0, y); }

// ── Aggiunta di una voce alle liste ─────────────────────────────────────────
let _dyAdd = null;
function openDiaryAdd(listKey, target, field){
    if (target === 'hf') readHeadForm();
    _dyAdd = { listKey, target, field };
    $('dyAddTitle').textContent = listKey === 'meds' ? 'Nuovo farmaco' : 'Nuova voce';
    $('dyAddInput').value = '';
    $('dyAddInput').placeholder = listKey === 'meds' ? 'Es. Paracetamolo 1000 mg' : 'Scrivi la voce';
    $('dyAddHint').textContent = listKey === 'meds' ? 'Resta nell’elenco dei farmaci, sia per la fibro sia per le cefalee.' : `La ritrovi la prossima volta in “${DIARY_LISTS[listKey].t}”.`;
    openModal('modalDiaryAdd');
    setTimeout(() => $('dyAddInput').focus(), 60);
}
function saveDiaryAdd(){
    const v = $('dyAddInput').value.trim().slice(0, 60);
    if (!v || !_dyAdd) { $('dyAddInput').focus(); return; }
    const { listKey, target, field } = _dyAdd, st = settings();
    if (DIARY_LISTS[listKey].items.includes(v)) st.diaryHide[listKey] = st.diaryHide[listKey].filter(x => x !== v);
    else if (!st.diaryAdd[listKey].some(x => normName(x) === normName(v))) st.diaryAdd[listKey].push(v);
    const name = listItems(listKey).find(x => normName(x) === normName(v)) || v;
    closeModal('modalDiaryAdd');
    _dyAdd = null;
    if (target === 'hf') {
        save();
        if (field === 'doses') hfAddDose(name);
        else { if (!hf[field].includes(name)) hf[field].push(name); renderHeadForm(); }
        return;
    }
    if (target === 'list') { save(); renderDiaryLists(); return; }
    const r = target === 'pain' ? ensurePain(diaryDate) : ensureJournal(diaryDate);
    if (!r[field].includes(name)) r[field].push(name);
    save(); keepScroll(renderDiaryArea);
}

// ── Umore e tre cose belle ──────────────────────────────────────────────────
function renderMoodPage(area){
    const iso = diaryDate, j = journalRec(iso);
    const mood = j ? j.mood : null, feel = j ? j.feel : [], good = j ? j.good : ['', '', ''];
    // Barattolo: una cosa bella di un altro giorno
    const pool = [];
    data.journal.forEach(x => { if (x.id !== iso) x.good.forEach(s => { if (s.trim()) pool.push({ iso:x.id, s }); }); });
    let jar = '';
    if (pool.length >= 3) {
        if (jarPick === null || jarPick >= pool.length) jarPick = Math.floor(Math.random() * pool.length);
        const p = pool[jarPick];
        jar = `<div class="block card jar-card"><div class="jar-head"><span class="jar-ico" aria-hidden="true">🫙</span><span>Dal barattolo delle cose belle</span></div>
            <div class="jar-text">“${escHtml(p.s)}”</div>
            <div class="jar-foot"><span>${escHtml(fmtRel(p.iso))}</span><button class="link-btn" onclick="jarPick=(jarPick+1+Math.floor(Math.random()*${Math.max(1, pool.length - 1)}))%${pool.length};keepScroll(renderDiaryArea)">Un’altra</button></div></div>`;
    }
    const streak = goodStreak();
    area.innerHTML = `${diaryDateNav()}
        ${dayContextHtml(iso)}
        <div class="block card">
            <div class="dy-q">Come ti senti${iso === todayStr() ? ' oggi' : ''}?</div>
            <div class="mood-row">${MOODS.map(m => `<button type="button" class="mood-btn${mood === m.v ? ' on' : ''}" style="--mc:${MOOD_COLOR[m.v]}" onclick="setMood(${m.v})" aria-pressed="${mood === m.v}">
                <span class="mood-e">${m.e}</span><span class="mood-l">${m.l}</span></button>`).join('')}</div>
            <div class="field-label">Cosa provi? <span class="dy-dim">(anche più di una cosa)</span></div>
            ${chipsHtml('feel', feel, 'journal', 'feel')}
        </div>
        <div class="block card good-card">
            <div class="block-title"><span>Tre cose belle</span><span class="count" id="goodCount">${goodCount(j)}/3</span></div>
            <p class="e-hint" style="margin-top:0;">Anche piccolissime. Non devono essere grandi: devono essere vere.</p>
            ${[0, 1, 2].map(i => `<div class="good-row"><span class="good-n">${i + 1}</span>
                <textarea class="good-in" rows="2" maxlength="300" placeholder="${escHtml(GOOD_PH[i])}" oninput="diaryText('journal','good',this.value,${i})">${escHtml(good[i])}</textarea></div>`).join('')}
            <div class="field-label">Una cosa che ho fatto bene <span class="dy-dim">(facoltativa)</span></div>
            <input type="text" maxlength="300" placeholder="Es. ho chiesto aiuto invece di fare tutto da sola" value="${escHtml(j ? j.proud : '')}" oninput="diaryText('journal','proud',this.value)">
            <div class="field-label">Note libere</div>
            <textarea maxlength="4000" placeholder="Quello che vuoi ricordare di oggi" oninput="diaryText('journal','note',this.value)">${escHtml(j ? j.note : '')}</textarea>
            ${streak > 1 ? `<div class="dy-streak">${streak} giorni di fila con le tue tre cose belle</div>` : ''}
        </div>
        ${jar}`;
}
function setMood(v){
    flushDiarySave();
    const j = ensureJournal(diaryDate);
    j.mood = j.mood === v ? null : v;
    save(); keepScroll(renderDiaryArea);
}
function goodStreak(){
    let d = todayStr(), n = 0;
    if (goodCount(journalRec(d)) < 3) d = shiftDate(d, -1);
    while (goodCount(journalRec(d)) >= 3 && n < 3650) { n++; d = shiftDate(d, -1); }
    return n;
}

// ── Fibromialgia ────────────────────────────────────────────────────────────
function scaleHtml(field, val, lowLbl, highLbl){
    return `<div class="scale-row">${Array.from({ length:11 }, (_, i) => `<button type="button" class="scale-btn${val === i ? ' on' : ''}" style="--sc:${scaleColor(i)}" onclick="setPainField('${field}',${i})" aria-label="${i}">${i}</button>`).join('')}</div>
        <div class="scale-lbls"><span>${lowLbl}</span><span>${highLbl}</span></div>`;
}
function scaleColor(i){ return i <= 3 ? '#a7bf8f' : i <= 6 ? '#e2b36a' : i <= 8 ? '#e88e6a' : '#d9657f'; }
function optsHtml(field, opts, val){
    return `<div class="chip-row">${opts.map((o, i) => `<button type="button" class="chip${val === i ? ' on' : ''}" onclick="setPainField('${field}',${i})">${o}</button>`).join('')}</div>`;
}
function renderFibroPage(area){
    const iso = diaryDate, p = painRec(iso) || { level:null, fatigue:null, stiff:null, fog:null, sleep:null, flare:false, areas:[], triggers:[], helps:[], meds:[], note:'' };
    area.innerHTML = `${diaryDateNav()}
        ${dayContextHtml(iso)}
        <div class="block card">
            <div class="field-label" style="margin-top:0;">Dolore</div>
            ${scaleHtml('level', p.level, 'Nessuno', 'Il peggiore')}
            <div class="field-label">Stanchezza</div>
            ${scaleHtml('fatigue', p.fatigue, 'Nessuna', 'Esausta')}
            <label class="check-row flare-row"><input type="checkbox" ${p.flare ? 'checked' : ''} onchange="setPainField('flare',this.checked)">
                <span><b>Riacutizzazione</b> (giornata di flare)</span></label>
        </div>
        ${moveCardHtml(iso)}
        <div class="block card">
            <div class="field-label" style="margin-top:0;">Dove fa male</div>
            ${chipsHtml('fibroAreas', p.areas, 'pain', 'areas')}
            <div class="field-label">Rigidità al risveglio</div>
            ${optsHtml('stiff', STIFF_OPTS, p.stiff)}
            <div class="field-label">Nebbia mentale</div>
            ${optsHtml('fog', FOG_OPTS, p.fog)}
            <div class="field-label">Sonno</div>
            ${optsHtml('sleep', SLEEP_OPTS, p.sleep)}
        </div>
        <div class="block card">
            <div class="field-label" style="margin-top:0;">Possibili fattori</div>
            ${chipsHtml('fibroTriggers', p.triggers, 'pain', 'triggers')}
            <div class="field-label">Cosa ha aiutato</div>
            ${chipsHtml('fibroHelps', p.helps, 'pain', 'helps')}
            <div class="field-label">Farmaci presi</div>
            ${chipsHtml('meds', p.meds, 'pain', 'meds')}
            <div class="field-label">Note</div>
            <textarea maxlength="4000" placeholder="Es. dolore alle spalle dopo aver steso il bucato" oninput="diaryText('pain','note',this.value)">${escHtml(p.note)}</textarea>
        </div>
        ${painWeekHtml(iso)}`;
}
function setPainField(field, v){
    flushDiarySave();
    const p = ensurePain(diaryDate);
    if (field === 'flare') p.flare = !!v;
    else p[field] = p[field] === v ? null : v;
    save(); keepScroll(renderDiaryArea);
    // Giornata pesante oggi: proponi di ricalcolare i cucchiaini
    const today = todayStr();
    if (diaryDate === today && spoonsOn() && hasCheckin(today) && _heavyToastDay !== today
        && ((field === 'level' && p.level >= 7) || (field === 'flare' && p.flare))) {
        _heavyToastDay = today;
        showToast('Giornata pesante: vuoi rifare il check-in?', { label:'Check-in', fn:openCheckin });
    }
}
// Ultimi 7 giorni a colpo d'occhio
function painWeekHtml(iso){
    const days = Array.from({ length:7 }, (_, i) => shiftDate(iso, i - 6));
    if (!days.some(d => d !== iso && painFilled(painRec(d)))) return '';
    return `<div class="block card"><div class="block-title"><span>Ultimi 7 giorni</span></div>
        <div class="mini-week">${days.map(d => {
            const p = painRec(d), dt = parseLocalDate(d), v = p ? p.level : null;
            return `<button class="mw-day${d === iso ? ' sel' : ''}" onclick="setDiaryDate('${d}')">
                <span class="mw-dow">${DOW_SHORT[dt.getDay()]}</span>
                <span class="mw-val${v === null ? ' none' : ''}" style="--sc:${v === null ? 'transparent' : scaleColor(v)}">${v === null ? '·' : v}</span>
                ${p && p.flare ? '<span class="mw-flare">flare</span>' : '<span class="mw-flare"></span>'}</button>`;
        }).join('')}</div></div>`;
}

// ── Cefalee ─────────────────────────────────────────────────────────────────
function headRowHtml(h){
    const dur = headMinutes(h);
    const time = h.start ? `dalle ${h.start}${h.ongoing ? '' : h.end ? ` alle ${h.end}${h.endDate && h.endDate !== h.date ? ` (${fmtRel(h.endDate)})` : ''}` : ''}` : '';
    const doses = h.doses.map(z => `${z.name}${z.effect ? ` (${DOSE_EFFECT[z.effect].toLowerCase()})` : ''}`);
    return `<div class="head-row" onclick="openHeadForm(${jsArg(h.id)})">
        <span class="head-int" style="--hc:${HEAD_INT_COLOR[h.intensity]}">${HEAD_INT[h.intensity]}</span>
        <span class="e-name">${escHtml(fmtRel(h.date))}${h.ongoing ? ' <b class="head-live">in corso</b>' : ''}
            <span class="e-days">${escHtml([time, dur !== null ? fmtDur(dur) : ''].filter(Boolean).join(' · ') || 'Orari non segnati')}</span>
            ${doses.length ? `<span class="e-days">💊 ${escHtml(doses.join(', '))}</span>` : ''}</span>
    </div>`;
}
function renderHeadPage(area){
    const r = monthRange(diaryMonth), today = todayStr();
    const s = headStats(r.from, r.to);
    const live = ongoingHeadaches();
    const eps = [...s.eps].sort((a, b) => (b.date + (b.start || '')).localeCompare(a.date + (a.start || '')));
    // Mini calendario del mese
    const first = parseLocalDate(r.from), firstDow = isoDow(first), dim = +r.to.slice(8);
    const cells = [];
    for (let i = 1; i < firstDow; i++) cells.push('<div class="hc-cell empty"></div>');
    for (let d = 1; d <= dim; d++) {
        const iso = `${r.from.slice(0, 8)}${String(d).padStart(2, '0')}`;
        const hs = s.eps.filter(h => headDays(h).includes(iso));
        const top = hs.length ? Math.max(...hs.map(h => h.intensity)) : 0;
        cells.push(`<div class="hc-cell${iso === today ? ' today' : ''}${top ? ' on' : ''}"${top ? ` style="--hc:${HEAD_INT_COLOR[top]}"` : ''}>
            <span>${d}</span>${s.medDays.has(iso) ? '<i class="hc-pill" title="Farmaci"></i>' : ''}</div>`);
    }
    const md = s.medDays.size;
    area.innerHTML = `
        ${live.map(h => `<div class="live-card">
            <div class="live-top"><span class="head-live">In corso</span> ${h.start ? `dalle ${h.start}` : ''}${h.date !== today ? ` di ${escHtml(fmtRel(h.date))}` : ''}${headMinutes(h) !== null ? ` · ${fmtDur(headMinutes(h))}` : ''}</div>
            <div class="modal-btns"><button class="btn btn-primary" onclick="endHeadache(${jsArg(h.id)})">È passato</button><button class="btn btn-secondary" onclick="openHeadForm(${jsArg(h.id)})">Farmaci e dettagli</button></div>
        </div>`).join('')}
        <button class="btn btn-primary big-start" style="margin:0 0 16px;" onclick="openHeadForm()">+ Mal di testa</button>
        <div class="block card">
            ${monthNav()}
            <div class="head-stats">
                <div><b>${s.days.size}</b><span>${s.days.size === 1 ? 'giorno' : 'giorni'} con mal di testa</span></div>
                <div><b>${md}</b><span>${md === 1 ? 'giorno' : 'giorni'} con farmaci</span></div>
                <div><b>${s.eps.length}</b><span>${s.eps.length === 1 ? 'attacco' : 'attacchi'}${s.strong ? `, ${s.strong} ${s.strong === 1 ? 'forte' : 'forti'}` : ''}</span></div>
            </div>
            <div class="month-dow-header">${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map(d => `<div class="month-dow-label">${d}</div>`).join('')}</div>
            <div class="hc-grid">${cells.join('')}</div>
            <div class="energy-legend"><span><i class="lg" style="background:${HEAD_INT_COLOR[1]}"></i>Lieve</span><span><i class="lg" style="background:${HEAD_INT_COLOR[2]}"></i>Moderata</span><span><i class="lg" style="background:${HEAD_INT_COLOR[3]}"></i>Forte</span><span><i class="hc-pill inline"></i>Farmaci</span></div>
            ${md >= 10 ? `<div class="sheet-info" style="margin:10px 0 0;">Questo mese i giorni con antidolorifici sono ${md}. Da 10 giorni al mese in su (15 se prendi solo paracetamolo o antinfiammatori) c’è il rischio di cefalea da uso eccessivo di farmaci: vale la pena parlarne con il medico.</div>` : md >= 8 ? `<div class="e-hint">Tieni d’occhio i giorni con farmaci: oltre i 10 al mese conviene parlarne con il medico.</div>` : ''}
        </div>
        <div class="block"><div class="block-title"><span>Attacchi del mese</span><span class="count">${eps.length || ''}</span></div>
            ${eps.length ? `<div class="card" style="padding:6px 12px;">${eps.map(headRowHtml).join('')}</div>` : `<div class="empty-note">Nessun mal di testa segnato in questo mese.</div>`}</div>`;
}
function endHeadache(id){
    const h = data.headaches.find(x => x.id === id);
    if (!h) return;
    h.ongoing = false; h.endDate = todayStr(); h.end = nowTime();
    save(); render();
    showToast(`Finito${headMinutes(h) !== null ? ` dopo ${fmtDur(headMinutes(h))}` : ''}`, h.doses.some(z => !z.effect) ? { label:'Com’è andato il farmaco?', fn:() => openHeadForm(id) } : null);
}

// Modulo di un attacco
let hf = null;
function openHeadForm(id){
    const h = id ? data.headaches.find(x => x.id === id) : null;
    hf = h ? JSON.parse(JSON.stringify(h)) : { id:null, date:todayStr(), start:nowTime(), ongoing:true, endDate:null, end:null, intensity:2,
        where:[], kind:[], symptoms:[], triggers:[], activity:null, doses:[], note:'' };
    hf._isNew = !h;
    renderHeadForm();
    openModal('modalHead');
}
function readHeadForm(){
    if (!hf || !$('hfDate')) return;
    const dv = $('hfDate').value;
    if (isIso(dv) && dv <= todayStr()) hf.date = dv;
    hf.start = parseTimeInput($('hfStart').value);
    if (!hf.ongoing) {
        const ed = $('hfEndDate').value;
        hf.endDate = isIso(ed) ? ed : hf.date;
        hf.end = parseTimeInput($('hfEnd').value);
    }
    hf.doses.forEach((z, i) => { const t = $('dz' + i); if (t) z.time = parseTimeInput(t.value); });
    hf.note = $('hfNote').value;
}
function hfToggle(field, val){
    hf[field] = hf[field].includes(val) ? hf[field].filter(x => x !== val) : [...hf[field], val];
    renderHeadForm();
}
function hfSet(field, v){
    readHeadForm();
    if (field === 'ongoing') {
        hf.ongoing = !!v;
        if (!hf.ongoing && !hf.end) {
            const fromToday = hf.date >= shiftDate(todayStr(), -1) && !hf._isNew; // attacco in corso da ieri o oggi: finisce adesso
            hf.endDate = hf.date === todayStr() || fromToday ? todayStr() : hf.date;
            hf.end = hf.date === todayStr() || fromToday ? nowTime() : null;
        }
    } else hf[field] = (field === 'activity' && hf[field] === v) ? null : v;
    renderHeadForm();
}
function hfAddDose(name){
    readHeadForm();
    hf.doses.push({ id:uid(), name, date:null, time:hf.date === todayStr() ? nowTime() : hf.start, effect:null });
    renderHeadForm();
}
function hfDoseEffect(i, e){ readHeadForm(); const z = hf.doses[i]; if (z) z.effect = z.effect === e ? null : e; renderHeadForm(); }
function hfRemoveDose(i){ readHeadForm(); hf.doses.splice(i, 1); renderHeadForm(); }
function renderHeadForm(){
    const sc = $('headBody').scrollTop;
    const meds = listItems('meds');
    $('headBody').innerHTML = `
        <div class="modal-title">${hf._isNew ? 'Mal di testa' : 'Modifica mal di testa'} ${helpBtn('head')}</div>
        <div class="field-row">
            <div><div class="field-label" style="margin-top:0;">Giorno</div><input type="date" id="hfDate" value="${hf.date}" max="${todayStr()}"></div>
            <div><div class="field-label" style="margin-top:0;">Inizio</div><input type="time" id="hfStart" value="${hf.start || ''}"></div>
        </div>
        <label class="check-row"><input type="checkbox" ${hf.ongoing ? 'checked' : ''} onchange="hfSet('ongoing',this.checked)"> Ce l’ho ancora</label>
        ${hf.ongoing ? '' : `<div class="field-row">
            <div><div class="field-label" style="margin-top:4px;">Finito il</div><input type="date" id="hfEndDate" value="${hf.endDate || hf.date}" max="${todayStr()}"></div>
            <div><div class="field-label" style="margin-top:4px;">Alle</div><input type="time" id="hfEnd" value="${hf.end || ''}"></div>
        </div>`}
        <div class="field-label">Intensità</div>
        <div class="int-row">${[1, 2, 3].map(n => `<button type="button" class="int-btn${hf.intensity === n ? ' on' : ''}" style="--hc:${HEAD_INT_COLOR[n]}" onclick="hfSet('intensity',${n})">${HEAD_INT[n]}</button>`).join('')}</div>
        <div class="field-label">Dove</div>
        ${chipsHtml('headWhere', hf.where, 'hf', 'where')}
        <div class="field-label">Com’è il dolore</div>
        ${chipsHtml('headKind', hf.kind, 'hf', 'kind')}
        <div class="field-label">Altri sintomi</div>
        ${chipsHtml('headSymptoms', hf.symptoms, 'hf', 'symptoms')}
        <div class="field-label">Quanto ti ha limitato</div>
        <div class="chip-row">${HEAD_ACT.map((l, i) => `<button type="button" class="chip${hf.activity === i ? ' on' : ''}" onclick="hfSet('activity',${i})">${l}</button>`).join('')}</div>
        <div class="field-label">Farmaci <span class="dy-dim">(tocca per aggiungere una dose)</span></div>
        <div class="chip-row">${meds.map(m => `<button type="button" class="chip" onclick="hfAddDose(${jsArg(m)})">${escHtml(m)}</button>`).join('')}
            <button type="button" class="chip chip-add" onclick="openDiaryAdd('meds','hf','doses')">+ Farmaco</button></div>
        ${hf.doses.map((z, i) => `<div class="dose-row">
            <div class="dose-top"><span class="dose-name">💊 ${escHtml(z.name)}</span><input type="time" id="dz${i}" value="${z.time || ''}" aria-label="Ora della dose"><button class="shop-edit" onclick="hfRemoveDose(${i})" aria-label="Togli">✕</button></div>
            <div class="chip-row" style="margin:6px 0 0;">${Object.entries(DOSE_EFFECT).map(([k, l]) => `<button type="button" class="chip sm${z.effect === k ? ' on' : ''}" onclick="hfDoseEffect(${i},'${k}')">${l}</button>`).join('')}</div>
        </div>`).join('')}
        <div class="field-label">Possibili fattori</div>
        ${chipsHtml('headTriggers', hf.triggers, 'hf', 'triggers')}
        <div class="field-label">Note</div>
        <textarea id="hfNote" maxlength="4000" placeholder="Es. iniziato dopo il turno in biblioteca">${escHtml(hf.note)}</textarea>
        <div class="modal-btns">
            <button class="btn btn-primary" onclick="saveHeadForm()">Salva</button>
            <button class="btn btn-secondary" onclick="closeModal('modalHead')">Annulla</button>
        </div>
        ${hf._isNew ? '' : `<button class="btn btn-danger-ghost" onclick="deleteHeadache()">Elimina</button>`}`;
    $('headBody').scrollTop = sc;
}
function saveHeadForm(){
    readHeadForm();
    if (!isIso(hf.date)) { showToast('⚠ Scegli il giorno'); return; }
    if (!hf.ongoing) {
        if (!hf.endDate || hf.endDate < hf.date) hf.endDate = hf.date;
        if (hf.start && hf.end && hf.endDate === hf.date && hf.end < hf.start) hf.endDate = shiftDate(hf.date, 1); // passato la mezzanotte
        if (hf.endDate > todayStr()) hf.endDate = todayStr();
    }
    // Giorno di ogni dose: se l'ora è prima dell'inizio, era il giorno dopo
    hf.doses.forEach(z => {
        const crosses = hf.ongoing ? hf.date < todayStr() : (hf.endDate || hf.date) > hf.date;
        z.date = (z.time && hf.start && z.time < hf.start && crosses) ? shiftDate(hf.date, 1) : hf.date;
        if (z.date > todayStr()) z.date = todayStr();
    });
    const isNew = hf._isNew;
    const rec = { id:hf.id || uid(), date:hf.date, start:hf.start, ongoing:hf.ongoing, endDate:hf.ongoing ? null : hf.endDate, end:hf.ongoing ? null : hf.end,
        intensity:hf.intensity, where:hf.where, kind:hf.kind, symptoms:hf.symptoms, triggers:hf.triggers, activity:hf.activity,
        doses:hf.doses.map(z => ({ id:z.id, name:z.name, date:z.date, time:z.time, effect:z.effect })), note:String(hf.note || '').slice(0, 4000),
        created:hf.created || Date.now() };
    const i = data.headaches.findIndex(x => x.id === rec.id);
    if (i >= 0) data.headaches[i] = Object.assign(data.headaches[i], rec); else data.headaches.push(rec);
    save(); closeModal('modalHead'); render();
    const today = todayStr();
    if (isNew && headDays(rec).includes(today) && spoonsOn() && hasCheckin(today) && _heavyToastDay !== today && (rec.intensity === 3 || rec.activity === 2)) {
        _heavyToastDay = today;
        showToast('Segnato. Con un mal di testa così, vuoi rifare il check-in?', { label:'Check-in', fn:openCheckin });
    } else showToast(isNew ? (rec.ongoing ? 'Segnato. Quando passa, tocca “È passato”' : 'Segnato') : 'Salvato');
}
function deleteHeadache(){
    const id = hf && hf.id;
    if (!id) return;
    confirmDialog({ title:'Eliminare questo mal di testa?', msg:'Sparisce dal diario e dai riepiloghi.' }, () => {
        const before = data.headaches.find(x => x.id === id);
        data.headaches = data.headaches.filter(x => x.id !== id);
        save(); closeModal('modalHead'); render();
        if (before) showToast('Eliminato', { label:'Annulla', fn:() => { data.headaches.push(before); save(); render(); } });
    });
}

// ── Andamento ───────────────────────────────────────────────────────────────
function avgOf(arr){ return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null; }
function fmt1(n){ return n === null ? '—' : (Math.round(n * 10) / 10).toString().replace('.', ','); }
function topCounts(lists, n){
    const m = new Map();
    lists.forEach(l => l.forEach(x => m.set(x, (m.get(x) || 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n || 3);
}
function topHtml(label, arr){
    return arr.length ? `<div class="tr-row"><span class="tr-lbl">${label}</span><span>${arr.map(([k, c]) => `${escHtml(k)} <i>${c}</i>`).join(', ')}</span></div>` : '';
}
function renderTrendPage(area){
    const r = monthRange(diaryMonth), today = todayStr();
    const days = [];
    for (let d = r.from; d <= r.to; d = shiftDate(d, 1)) days.push(d);
    const pains = days.map(painRec).filter(painFilled);
    const journals = days.map(journalRec).filter(j => j && j.mood !== null);
    const hs = headStats(r.from, r.to);
    let html = monthNav();
    // Umore: un quadratino colorato per giorno
    if (diaryOn('mood')) {
        const first = isoDow(parseLocalDate(r.from));
        const cells = [];
        for (let i = 1; i < first; i++) cells.push('<div class="mc-cell empty"></div>');
        days.forEach(d => {
            const j = journalRec(d), m = j ? j.mood : null;
            cells.push(`<button class="mc-cell${d === today ? ' today' : ''}${d > today ? ' future' : ''}"${m ? ` style="--mc:${MOOD_COLOR[m]}"` : ''} onclick="openDiaryDay('mood','${d}')" ${d > today ? 'disabled' : ''}>
                <span>${+d.slice(8)}</span>${m ? `<i>${MOODS[m - 1].e}</i>` : goodCount(j) ? '<i>·</i>' : ''}</button>`);
        });
        const avg = avgOf(journals.map(j => j.mood));
        const feelTop = topCounts(days.map(journalRec).filter(Boolean).map(j => j.feel), 4);
        const goodDays = days.filter(d => goodCount(journalRec(d)) >= 3).length;
        html += `<div class="block card"><div class="block-title"><span>Umore</span><span class="count">${journals.length ? `media ${fmt1(avg)} su 5` : ''}</span></div>
            <div class="month-dow-header">${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map(d => `<div class="month-dow-label">${d}</div>`).join('')}</div>
            <div class="mc-grid">${cells.join('')}</div>
            ${journals.length ? `<div class="tr-list">${topHtml('Emozioni più frequenti', feelTop)}
                <div class="tr-row"><span class="tr-lbl">Giorni con tre cose belle</span><span>${goodDays}</span></div></div>` : `<div class="empty-note" style="margin-top:10px;">Niente ancora in questo mese.</div>`}
        </div>`;
    }
    // Fibro: barre del dolore, con i giorni di mal di testa sotto
    if (diaryOn('fibro')) {
        const bars = days.map(d => {
            const p = painRec(d), v = p ? p.level : null, hd = hs.days.has(d);
            return `<div class="ch-col" title="${fmtDate(d)}${v !== null ? `: dolore ${v}` : ''}${hd ? ', mal di testa' : ''}" onclick="openDiaryDay('fibro','${d}')">
                <div class="ch-area">${v !== null ? `<div class="pb${p.flare ? ' flare' : ''}" style="height:${Math.max(4, v * 10)}%;--sc:${scaleColor(v)}"></div>` : ''}</div>
                <span class="pb-head${hd ? ' on' : ''}"></span>
                <span class="ch-lbl${d === today ? ' today' : ''}">${+d.slice(8) % 5 === 0 || +d.slice(8) === 1 ? +d.slice(8) : ''}</span></div>`;
        }).join('');
        html += `<div class="block card"><div class="block-title"><span>Fibro</span><span class="count">${pains.length} ${pains.length === 1 ? 'giorno segnato' : 'giorni segnati'}</span></div>
            ${pains.length ? `<div class="chart pain-chart">${bars}</div>
            <div class="energy-legend"><span><i class="lg" style="background:#a7bf8f"></i>0–3</span><span><i class="lg" style="background:#e2b36a"></i>4–6</span><span><i class="lg" style="background:#d9657f"></i>7–10</span><span><i class="lg flare-lg"></i>Flare</span>${diaryOn('head') ? '<span><i class="pb-head on inline"></i>Mal di testa</span>' : ''}</div>
            <div class="tr-list">
                <div class="tr-row"><span class="tr-lbl">Dolore medio</span><span>${fmt1(avgOf(pains.filter(p => p.level !== null).map(p => p.level)))}</span></div>
                <div class="tr-row"><span class="tr-lbl">Stanchezza media</span><span>${fmt1(avgOf(pains.filter(p => p.fatigue !== null).map(p => p.fatigue)))}</span></div>
                <div class="tr-row"><span class="tr-lbl">Giorni di flare</span><span>${pains.filter(p => p.flare).length}</span></div>
                ${topHtml('Zone più colpite', topCounts(pains.map(p => p.areas)))}
                ${topHtml('Fattori più segnati', topCounts(pains.map(p => p.triggers)))}
                ${topHtml('Cosa ha aiutato', topCounts(pains.map(p => p.helps)))}
            </div>` : `<div class="empty-note">Niente ancora in questo mese.</div>`}
        </div>`;
    }
    if (diaryOn('head')) {
        const doses = [];
        hs.eps.forEach(h => h.doses.forEach(z => doses.push(z)));
        const byMed = new Map();
        doses.forEach(z => { const e = byMed.get(z.name) || { n:0, ok:0, part:0, no:0 }; e.n++; if (z.effect) e[z.effect]++; byMed.set(z.name, e); });
        html += `<div class="block card"><div class="block-title"><span>Cefalee</span><span class="count">${hs.days.size} ${hs.days.size === 1 ? 'giorno' : 'giorni'}</span></div>
            ${hs.eps.length ? `<div class="tr-list">
                <div class="tr-row"><span class="tr-lbl">Attacchi</span><span>${hs.eps.length} (${[1, 2, 3].map(n => `${hs.eps.filter(h => h.intensity === n).length} ${HEAD_INT[n].toLowerCase()}`).join(', ')})</span></div>
                <div class="tr-row"><span class="tr-lbl">Durata media</span><span>${fmtDur((() => { const m = hs.eps.map(headMinutes).filter(x => x !== null); return m.length ? Math.round(avgOf(m)) : null; })()) || '—'}</span></div>
                <div class="tr-row"><span class="tr-lbl">Giorni con farmaci</span><span>${hs.medDays.size}</span></div>
                ${[...byMed.entries()].map(([k, e]) => `<div class="tr-row"><span class="tr-lbl">💊 ${escHtml(k)}</span><span>${e.n} ${e.n === 1 ? 'dose' : 'dosi'}${e.ok + e.part + e.no ? `: ha funzionato ${e.ok}, un po’ ${e.part}, niente ${e.no}` : ''}</span></div>`).join('')}
                ${topHtml('Sintomi più frequenti', topCounts(hs.eps.map(h => h.symptoms)))}
                ${topHtml('Fattori più segnati', topCounts(hs.eps.map(h => h.triggers)))}
            </div>` : `<div class="empty-note">Nessun mal di testa in questo mese.</div>`}
        </div>`;
    }
    const ins = insightsHtml();
    if (ins) html += `<div class="block card"><div class="block-title"><span>Collegamenti</span><span class="count">ultimi 90 giorni</span></div>${ins}</div>`;
    html += `<button class="btn btn-secondary" onclick="openReportModal()">Stampa o PDF per il medico</button>`;
    area.innerHTML = html;
}
// Confronti semplici sui dati degli ultimi 90 giorni (solo se ci sono abbastanza giorni)
function insightsHtml(){
    const today = todayStr(), since = shiftDate(today, -90), out = [], MIN = 4;
    const days = [];
    for (let d = since; d <= today; d = shiftDate(d, 1)) days.push(d);
    const sleepBad = d => { const p = painRec(d); if (p && p.sleep !== null) return p.sleep === 2; const c = dayRec(d); return c && c.sleep !== null ? c.sleep >= 2 : null; };
    const pains = days.map(d => ({ d, p:painRec(d) })).filter(x => x.p && x.p.level !== null);
    if (diaryOn('fibro')) {
        const bad = pains.filter(x => sleepBad(x.d) === true).map(x => x.p.level), good = pains.filter(x => sleepBad(x.d) === false).map(x => x.p.level);
        if (bad.length >= MIN && good.length >= MIN && Math.abs(avgOf(bad) - avgOf(good)) >= 1)
            out.push(`Dopo una notte storta il dolore è in media <b>${fmt1(avgOf(bad))}</b>, dopo una notte buona <b>${fmt1(avgOf(good))}</b>.`);
        if (spoonsOn()) {
            const next = pains.map(x => { const y = shiftDate(x.d, -1); return hasCheckin(y) ? { over:spentOn(y) > dayRec(y).spoons, v:x.p.level } : null; }).filter(Boolean);
            const o = next.filter(x => x.over).map(x => x.v), n = next.filter(x => !x.over).map(x => x.v);
            if (o.length >= MIN && n.length >= MIN && avgOf(o) - avgOf(n) >= 1)
                out.push(`Il giorno dopo aver sforato con i cucchiaini il dolore sale in media a <b>${fmt1(avgOf(o))}</b> (contro <b>${fmt1(avgOf(n))}</b>).`);
        }
    }
    if (diaryOn('mood') && diaryOn('fibro')) {
        const pairs = pains.map(x => ({ v:x.p.level, j:journalRec(x.d) })).filter(x => x.j && x.j.mood !== null);
        const hi = pairs.filter(x => x.v >= 6).map(x => x.j.mood), lo = pairs.filter(x => x.v <= 3).map(x => x.j.mood);
        if (hi.length >= MIN && lo.length >= MIN && Math.abs(avgOf(hi) - avgOf(lo)) >= 0.7)
            out.push(`Nei giorni con dolore alto l’umore è in media <b>${fmt1(avgOf(hi))}</b> su 5, in quelli con poco dolore <b>${fmt1(avgOf(lo))}</b>.`);
    }
    if (diaryOn('head')) {
        const hDays = new Set(); data.headaches.forEach(h => headDays(h).forEach(d => { if (d >= since) hDays.add(d); }));
        const known = days.filter(d => sleepBad(d) !== null && d < today);
        const after = known.filter(d => sleepBad(d)), afterGood = known.filter(d => !sleepBad(d));
        if (hDays.size >= MIN && after.length >= MIN && afterGood.length >= MIN) {
            const pa = after.filter(d => hDays.has(d)).length / after.length, pg = afterGood.filter(d => hDays.has(d)).length / afterGood.length;
            if (pa - pg >= 0.15) out.push(`Il mal di testa compare nel <b>${Math.round(pa * 100)}%</b> dei giorni dopo una notte storta, nel <b>${Math.round(pg * 100)}%</b> degli altri.`);
        }
    }
    if (!out.length) return '';
    return out.map(s => `<p class="tr-insight">${s}</p>`).join('') + `<div class="e-hint">Sono solo confronti sui tuoi dati, non una diagnosi: utili da portare al medico.</div>`;
}

// ── Stampa / PDF per il medico ──────────────────────────────────────────────
function openReportModal(){
    const r = monthRange(diaryMonth);
    $('reportBody').innerHTML = `
        <div class="modal-title">Resoconto per il medico</div>
        <p class="confirm-msg" style="margin-bottom:8px;">${MONTHS_IT[r.m]} ${r.y}. Dalla finestra di stampa puoi anche salvarlo come PDF.</p>
        <div class="field-label">Periodo</div>
        <div class="chip-row" id="repPeriod">${[[1, 'Questo mese'], [3, 'Ultimi 3 mesi']].map(([n, l], i) => `<button type="button" class="chip${i === 0 ? ' on' : ''}" data-n="${n}" onclick="this.parentNode.querySelectorAll('.chip').forEach(c=>c.classList.toggle('on',c===this))">${l}</button>`).join('')}</div>
        ${diaryOn('fibro') ? `<label class="check-row"><input type="checkbox" id="repFibro" checked> Fibromialgia</label>` : ''}
        ${diaryOn('head') ? `<label class="check-row"><input type="checkbox" id="repHead" checked> Cefalee</label>` : ''}
        ${diaryOn('mood') ? `<label class="check-row"><input type="checkbox" id="repMood"> Umore (solo il punteggio, senza le cose belle e le note)</label>` : ''}
        <div class="modal-btns">
            <button class="btn btn-primary" onclick="printReport()">Stampa</button>
            <button class="btn btn-secondary" onclick="closeModal('modalReport')">Annulla</button>
        </div>`;
    openModal('modalReport');
}
function printReport(){
    const on = id => { const el = $(id); return !!(el && el.checked); };
    const per = $('repPeriod').querySelector('.chip.on'), months = per ? +per.dataset.n : 1;
    const end = monthRange(diaryMonth), start = monthRange(diaryMonth - months + 1);
    const from = start.from, to = end.to > todayStr() ? todayStr() : end.to;
    const days = [];
    for (let d = from; d <= to; d = shiftDate(d, 1)) days.push(d);
    const fd = iso => { const d = parseLocalDate(iso); return `${DOW_SHORT[d.getDay()].toLowerCase()} ${d.getDate()}/${d.getMonth() + 1}`; };
    const e = escHtml, join = a => e(a.join(', '));
    const periodLbl = months === 1 ? `${MONTHS_IT[end.m]} ${end.y}` : `${MONTHS_IT[start.m]} ${start.y} – ${MONTHS_IT[end.m]} ${end.y}`;
    let html = `<div class="p-title">Diario della salute</div><div class="p-meta">${e(periodLbl)} · stampato ${e(listTitleDate().toLowerCase())}</div>`;
    let any = false;
    if (on('repFibro')) {
        const ps = days.map(d => ({ d, p:painRec(d) })).filter(x => painFilled(x.p));
        if (ps.length) {
            any = true;
            const lv = ps.filter(x => x.p.level !== null).map(x => x.p.level), fa = ps.filter(x => x.p.fatigue !== null).map(x => x.p.fatigue);
            html += `<h2 class="p-h2">Fibromialgia</h2>
                <div class="p-sum">Giorni segnati: ${ps.length} · dolore medio ${fmt1(avgOf(lv))}/10 (max ${lv.length ? Math.max(...lv) : '—'}) · stanchezza media ${fmt1(avgOf(fa))}/10 · giorni di riacutizzazione: ${ps.filter(x => x.p.flare).length}</div>
                <table class="p-table"><thead><tr><th>Giorno</th><th>Dolore</th><th>Stanch.</th><th>Rigidità</th><th>Nebbia</th><th>Sonno</th><th>Zone</th><th>Fattori / cosa ha aiutato</th><th>Movimento</th><th>Farmaci</th><th>Note</th></tr></thead><tbody>
                ${ps.map(({ d, p }) => `<tr${p.flare ? ' class="p-flare"' : ''}><td>${fd(d)}${p.flare ? ' <b>flare</b>' : ''}</td><td>${p.level ?? '—'}</td><td>${p.fatigue ?? '—'}</td>
                    <td>${p.stiff !== null ? e(STIFF_OPTS[p.stiff]) : '—'}</td><td>${p.fog !== null ? e(FOG_OPTS[p.fog]) : '—'}</td><td>${p.sleep !== null ? e(SLEEP_OPTS[p.sleep]) : '—'}</td>
                    <td>${join(p.areas)}</td><td>${join(p.triggers)}${p.helps.length ? `${p.triggers.length ? '<br>' : ''}<i>Aiuto: ${join(p.helps)}</i>` : ''}</td><td>${moveReportCell(d)}</td><td>${join(p.meds)}</td><td>${e(p.note)}</td></tr>`).join('')}
                </tbody></table>`;
        }
    }
    if (on('repHead')) {
        const hs = headStats(from, to);
        const eps = [...hs.eps].sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
        if (eps.length) {
            any = true;
            html += `<h2 class="p-h2">Cefalee</h2>
                <div class="p-sum">Giorni con cefalea: ${hs.days.size} · attacchi: ${eps.length} (${[1, 2, 3].map(n => `${eps.filter(h => h.intensity === n).length} ${HEAD_INT[n].toLowerCase()}`).join(', ')}) · giorni con farmaci sintomatici: ${hs.medDays.size}</div>
                <table class="p-table"><thead><tr><th>Giorno</th><th>Orario e durata</th><th>Intensità</th><th>Sede e tipo</th><th>Sintomi</th><th>Farmaci (effetto)</th><th>Limitazione</th><th>Fattori</th><th>Note</th></tr></thead><tbody>
                ${eps.map(h => `<tr><td>${fd(h.date)}</td><td>${h.start ? e(h.start) : ''}${h.ongoing ? ' – in corso' : h.end ? ` – ${e(h.end)}${h.endDate && h.endDate !== h.date ? ` (${fd(h.endDate)})` : ''}` : ''}${headMinutes(h) !== null ? `<br>${e(fmtDur(headMinutes(h)))}` : ''}</td>
                    <td>${HEAD_INT[h.intensity]}</td><td>${join([...h.where, ...h.kind])}</td><td>${join(h.symptoms)}</td>
                    <td>${e(h.doses.map(z => `${z.name}${z.time ? ' ' + z.time : ''}${z.effect ? ` (${DOSE_EFFECT[z.effect].toLowerCase()})` : ''}`).join('; '))}</td>
                    <td>${h.activity !== null ? e(HEAD_ACT[h.activity]) : ''}</td><td>${join(h.triggers)}</td><td>${e(h.note)}</td></tr>`).join('')}
                </tbody></table>`;
        }
    }
    if (on('repMood')) {
        const js = days.map(d => ({ d, j:journalRec(d) })).filter(x => x.j && x.j.mood !== null);
        if (js.length) {
            any = true;
            html += `<h2 class="p-h2">Umore</h2><div class="p-sum">Giorni segnati: ${js.length} · media ${fmt1(avgOf(js.map(x => x.j.mood)))}/5 (1 = molto giù, 5 = molto bene)</div>
                <table class="p-table narrow"><thead><tr><th>Giorno</th><th>Umore</th><th>Emozioni</th></tr></thead><tbody>
                ${js.map(({ d, j }) => `<tr><td>${fd(d)}</td><td>${j.mood} – ${e(MOODS[j.mood - 1].l)}</td><td>${join(j.feel)}</td></tr>`).join('')}</tbody></table>`;
        }
    }
    if (!any) { showToast('⚠ Niente da stampare in questo periodo'); return; }
    closeModal('modalReport');
    $('printArea').innerHTML = `<div class="p-report">${html}</div>`;
    setTimeout(() => window.print(), 80);
}

// ── Scheda della sera in Impegni → Oggi ─────────────────────────────────────
function diaryEveningHtml(){
    if (!diaryOn('mood') || !settings().diary.evening) return '';
    const h = new Date().getHours(), j = journalRec(todayStr());
    if (h < 19 || goodCount(j) >= 3) return '';
    return `<div class="evening-card" onclick="openDiaryDay('mood',todayStr())">
        <span class="ev-ico" aria-hidden="true">✎</span>
        <span><b>Com’è andata oggi?</b><br>${goodCount(j) ? `Ti mancano ${3 - goodCount(j)} ${3 - goodCount(j) === 1 ? 'cosa bella' : 'cose belle'}.` : 'Tre cose belle, anche piccole.'}</span>
        <span class="ev-go">›</span></div>`;
}
function diaryBadge(){
    const b = $('badgeDiary');
    if (!b) return;
    const live = diaryOn('head') && ongoingHeadaches().length;
    const done = diaryOn('mood') && goodCount(journalRec(todayStr())) >= 3;
    b.textContent = live ? '!' : done ? '✓' : '';
    b.classList.toggle('alert', !!live);
    b.classList.toggle('ok', !live && done);
    b.title = live ? 'Mal di testa in corso' : '';
}

// ── Impostazioni dei diari ──────────────────────────────────────────────────
function diarySettingsHtml(){
    const dy = settings().diary;
    const row = (k, name, desc) => `<label class="check-row set-check"><input type="checkbox" ${dy[k] ? 'checked' : ''} onchange="setDiaryFlag('${k}',this.checked)"><span><b>${name}</b><br>${desc}</span></label>`;
    return `<div class="set-block">
        <div class="set-name">Diario ${helpBtn('diary')}</div>
        <p class="e-hint" style="margin-top:4px;">Scegli quali diari usare: per esempio togli la fibromialgia se non ti serve.</p>
        ${row('mood', 'Umore e tre cose belle', 'Come ti senti, le emozioni del giorno e tre cose belle.')}
        ${row('fibro', 'Fibromialgia', 'Dolore, stanchezza, zone, rigidità, nebbia mentale, sonno, fattori e farmaci.')}
        ${dy.fibro ? row('move', 'Movimento', 'Attività e dati del Fitbit confrontati con il dolore, con i consigli delle linee guida.') : ''}
        ${dy.fibro && dy.move ? `<div class="set-row" style="margin:2px 0 10px 28px;"><span class="set-desc" style="flex:1;">La tua età, per calcolare le zone del battito (facoltativa)</span>
            <input type="number" min="10" max="100" inputmode="numeric" style="width:76px;margin:0;" value="${settings().age ?? ''}" onchange="settings().age=this.value?clamp(Math.round(+this.value),10,100):null;save();"></div>` : ''}
        ${row('head', 'Cefalee', 'Ogni attacco con orari, intensità, sintomi, farmaci ed effetto.')}
        ${row('evening', 'Promemoria della sera', 'Dopo le 19, in Impegni → Oggi, un invito a scrivere le tre cose belle.')}
        <button class="btn btn-secondary" onclick="openDiaryLists()">Voci e farmaci</button>
        <p class="e-hint">I diari sono salvati con gli altri dati e, se colleghi la sync, nel tuo Foglio Google. Non condividere l’URL dello script.</p>
    </div>`;
}
function setDiaryFlag(k, on){
    settings().diary[k] = !!on;
    save(); _pendingRender = true; renderSettings();
    render();
}
function openDiaryLists(){ renderDiaryLists(); openModal('modalDiaryLists'); }
function renderDiaryLists(){
    const st = settings();
    $('diaryListsBody').innerHTML = `<div class="modal-title">Voci e farmaci</div>
        <p class="confirm-msg" style="margin-bottom:6px;font-size:.8rem;">Tocca una voce per nasconderla o rimetterla. Le voci tue si eliminano con ✕. Quelle già usate nei giorni passati restano lì.</p>
        ${Object.entries(DIARY_LISTS).map(([k, L]) => {
            const hidden = new Set(st.diaryHide[k]), mine = st.diaryAdd[k].filter(x => !L.items.includes(x));
            return `<div class="field-label">${L.t}</div><div class="chip-row">
                ${L.items.map(x => `<button type="button" class="chip${hidden.has(x) ? ' chip-off' : ' on'}" onclick="toggleListItem('${k}',${jsArg(x)})">${escHtml(x)}</button>`).join('')}
                ${mine.map(x => `<span class="chip on chip-mine">${escHtml(x)}<button type="button" onclick="removeListItem('${k}',${jsArg(x)})" aria-label="Elimina">✕</button></span>`).join('')}
                <button type="button" class="chip chip-add" onclick="openDiaryAdd('${k}','list','')">+ ${k === 'meds' ? 'Farmaco' : 'Aggiungi'}</button></div>`;
        }).join('')}
        <button class="btn btn-secondary" onclick="closeModal('modalDiaryLists')">Fatto</button>`;
}
function toggleListItem(k, x){
    const st = settings();
    st.diaryHide[k] = st.diaryHide[k].includes(x) ? st.diaryHide[k].filter(y => y !== x) : [...st.diaryHide[k], x];
    save(); _pendingRender = true; renderDiaryLists();
}
function removeListItem(k, x){
    const st = settings();
    st.diaryAdd[k] = st.diaryAdd[k].filter(y => y !== x);
    save(); _pendingRender = true; renderDiaryLists();
}

// ═══════════════════════════════════════════════════════════════════════════
//  MOVIMENTO (fibromialgia): attività a mano + dati del Fitbit da Health
//  Connect (solo app Android), confronto con il dolore e consigli basati
//  sulle linee guida SBR (Società Brasiliana di Reumatologia) 2025.
// ═══════════════════════════════════════════════════════════════════════════
const MOVE_TYPES = {
    walk:{ l:'Camminata', c:'aer' }, cardio:{ l:'Cardio / aerobica', c:'aer' }, bike:{ l:'Bici', c:'aer' }, dance:{ l:'Ballo', c:'aer' },
    water:{ l:'In acqua', c:'aqua' }, strength:{ l:'Forza / pesi', c:'str' }, taichi:{ l:'Tai chi', c:'mind' }, yoga:{ l:'Yoga / pilates', c:'mind' },
    stretch:{ l:'Stretching', c:'flex' }, cleanL:{ l:'Pulizie leggere', c:'daily' }, cleanH:{ l:'Pulizie intense', c:'daily' },
    house:{ l:'Faccende, spesa', c:'daily' }, other:{ l:'Altro', c:'other' } };
const MOVE_INT = { 1:'Leggera', 2:'Moderata', 3:'Intensa' };
const MOVE_INT_HINT = { 1:'respiri normalmente, potresti cantare', 2:'riesci a parlare ma non a cantare', 3:'fai fatica a dire una frase intera' };
const MOVE_COLORS = { l:'#c9d6b4', m:'#e2b36a', v:'#d9657f' };
const SBR_REF = 'Linee guida della Società Brasiliana di Reumatologia sulla fibromialgia, parte I (Adv Rheumatol 2026;66:10, consenso 2025)';

// ── Dati ────────────────────────────────────────────────────────────────────
// moves: un record al giorno (id = data)
//   man:  attività segnate a mano [{id,type,min,int}]   rest: giorno di riposo
//   hc:   riepilogo da Health Connect {steps,light,mod,vig,rest,sleep,sessions:[{id,type,title,min,int,hr,start}],at}
//   fix:  correzioni alle sessioni del Fitbit {idSessione:{type,int,del}}
function normMoves(d){
    const num = (v, max) => (v === null || v === undefined || v === '' || isNaN(+v)) ? null : clamp(Math.round(+v), 0, max);
    d.moves = d.moves.filter(x => isIso(x.id));
    d.moves.forEach(x => {
        x.man = Array.isArray(x.man) ? x.man.filter(a => a && MOVE_TYPES[a.type]).slice(0, 20).map(a => ({
            id:String(a.id || uid()), type:a.type, min:clamp(parseInt(a.min, 10) || 0, 0, 1440), int:[1, 2, 3].includes(+a.int) ? +a.int : 2 })) : [];
        x.rest = !!x.rest;
        if (x.hc && typeof x.hc === 'object') {
            const h = x.hc;
            x.hc = { steps:num(h.steps, 200000), light:num(h.light, 1440) || 0, mod:num(h.mod, 1440) || 0, vig:num(h.vig, 1440) || 0,
                rest:num(h.rest, 250), sleep:num(h.sleep, 1440),
                sessions:Array.isArray(h.sessions) ? h.sessions.filter(s => s && s.id).slice(0, 30).map(s => ({
                    id:String(s.id), type:MOVE_TYPES[s.type] ? s.type : 'other', title:typeof s.title === 'string' ? s.title.slice(0, 60) : '',
                    min:clamp(parseInt(s.min, 10) || 0, 0, 1440), int:[1, 2, 3].includes(+s.int) ? +s.int : null, hr:num(s.hr, 250),
                    start:parseTimeInput(s.start) })) : [],
                at:typeof h.at === 'number' ? h.at : 0 };
        } else x.hc = null;
        const fx = (x.fix && typeof x.fix === 'object' && !Array.isArray(x.fix)) ? x.fix : {};
        x.fix = {};
        Object.keys(fx).slice(0, 30).forEach(k => {
            const f = fx[k] || {};
            x.fix[k] = { type:MOVE_TYPES[f.type] ? f.type : null, int:[1, 2, 3].includes(+f.int) ? +f.int : null, del:!!f.del };
        });
    });
}
function moveOn(){ return diaryOn('fibro') && settings().diary.move !== false; }
function moveRec(iso){ return data.moves.find(x => x.id === iso) || null; }
function ensureMove(iso){
    let m = moveRec(iso);
    if (!m) { m = { id:iso, man:[], rest:false, hc:null, fix:{} }; data.moves.push(m); }
    return m;
}
// Attività del giorno: sessioni del Fitbit (con le tue correzioni) + quelle a mano
function dayActs(iso){
    const m = moveRec(iso);
    if (!m) return [];
    const out = [];
    if (m.hc) m.hc.sessions.forEach(s => {
        const f = m.fix[s.id] || {};
        if (f.del) return;
        out.push({ src:'fit', id:s.id, type:f.type || s.type, int:f.int || s.int || 2, min:s.min, title:s.title, start:s.start, hr:s.hr, fixed:!!(f.type || f.int) });
    });
    m.man.forEach(a => out.push({ src:'man', id:a.id, type:a.type, int:a.int, min:a.min }));
    return out;
}
// Minuti per intensità del giorno (dal battito se c'è il Fitbit, se no dalle attività)
function dayMinutes(iso){
    const m = moveRec(iso);
    if (!m) return null;
    const acts = dayActs(iso);
    const byInt = { l:0, m:0, v:0 };
    acts.forEach(a => { byInt[a.int === 3 ? 'v' : a.int === 2 ? 'm' : 'l'] += a.min; });
    if (m.hc) {
        // Il battito copre anche le pulizie e il movimento non registrato: prendi il massimo per non contare due volte
        return { l:Math.max(m.hc.light, byInt.l), m:Math.max(m.hc.mod, byInt.m), v:Math.max(m.hc.vig, byInt.v), steps:m.hc.steps, fit:true };
    }
    if (!acts.length && !m.rest) return null;
    return { ...byInt, steps:null, fit:false };
}
function moveMetric(iso, metric){
    const d = dayMinutes(iso);
    if (!d) return null;
    if (metric === 'steps') return d.steps;
    return d.m + d.v;
}

// ── Scheda Movimento nel diario della fibro (giorno per giorno) ────────────
function moveCardHtml(iso){
    if (!moveOn()) return '';
    const m = moveRec(iso), acts = dayActs(iso), d = dayMinutes(iso);
    const fit = m && m.hc;
    const fitLine = fit ? `<div class="mv-fit">⌚ ${[fit.steps !== null ? `${fit.steps.toLocaleString('it-IT')} passi` : '', `${fit.mod} min moderati`, `${fit.vig} intensi`].filter(Boolean).join(' · ')}</div>` : '';
    return `<div class="block card">
        <div class="block-title" style="margin-top:0;"><span>Movimento</span>${d ? `<span class="count">${d.m + d.v} min attivi</span>` : ''}</div>
        ${fitLine}
        ${acts.length ? acts.map(a => `<div class="mv-row" onclick="openMoveEdit(${jsArg(a.src)},${jsArg(a.id)})">
            <span class="mv-dot" style="background:${a.int === 3 ? MOVE_COLORS.v : a.int === 2 ? MOVE_COLORS.m : MOVE_COLORS.l}"></span>
            <span class="e-name">${escHtml(MOVE_TYPES[a.type].l)} · ${a.min} min
                <span class="e-days">${MOVE_INT[a.int]}${a.src === 'fit' ? ` · dal Fitbit${a.start ? ` alle ${a.start}` : ''}${a.title && a.title !== MOVE_TYPES[a.type].l ? ` (${escHtml(a.title)})` : ''}${a.fixed ? ' · corretta' : ''}` : ''}</span></span>
            <span class="mv-edit">›</span></div>`).join('') : (m && m.rest ? '<div class="e-hint" style="margin:4px 0 8px;">Giorno di riposo.</div>' : '')}
        <div class="modal-btns" style="margin-top:10px;">
            <button class="btn btn-secondary" onclick="openMoveEdit('man','')">+ Movimento</button>
            ${acts.length ? '' : `<button class="btn btn-secondary${m && m.rest ? ' on' : ''}" onclick="toggleRestDay()">${m && m.rest ? '✓ Riposo' : 'Oggi riposo'}</button>`}
        </div>
    </div>`;
}
function toggleRestDay(){
    flushDiarySave();
    const m = ensureMove(diaryDate);
    m.rest = !m.rest;
    save(); keepScroll(renderDiaryArea);
}
// Modulo: nuova attività o correzione di una sessione del Fitbit
let mf = null;
function openMoveEdit(src, id){
    flushDiarySave();
    const m = moveRec(diaryDate);
    if (src === 'fit') {
        const s = m && m.hc ? m.hc.sessions.find(x => x.id === id) : null;
        if (!s) return;
        const f = m.fix[id] || {};
        mf = { src, id, type:f.type || s.type, int:f.int || s.int || 2, min:s.min, title:s.title, origType:s.type, origInt:s.int, hr:s.hr };
    } else {
        const a = m && id ? m.man.find(x => x.id === id) : null;
        mf = a ? { src, id, type:a.type, int:a.int, min:a.min } : { src, id:'', type:'walk', int:2, min:30 };
    }
    renderMoveForm();
    openModal('modalMove');
}
function mfSet(k, v){ if (k === 'min') v = clamp(parseInt(v, 10) || 0, 0, 1440); mf[k] = v; if (k !== 'min') renderMoveForm(); }
function renderMoveForm(){
    const fit = mf.src === 'fit';
    $('moveBody').innerHTML = `
        <div class="modal-title">${fit ? 'Attività dal Fitbit' : mf.id ? 'Modifica movimento' : 'Movimento'}</div>
        ${fit ? `<p class="confirm-msg" style="margin-bottom:6px;">${escHtml(mf.title || MOVE_TYPES[mf.origType].l)} · ${mf.min} min${mf.hr ? ` · battito medio ${mf.hr}` : ''}. Se il Fitbit l’ha capita male (per esempio le pulizie come cardio), correggila qui: vale solo per i tuoi confronti, non cambia i dati del Fitbit.</p>` : ''}
        <div class="field-label">Che cosa</div>
        <div class="chip-row">${Object.entries(MOVE_TYPES).map(([k, t]) => `<button type="button" class="chip${mf.type === k ? ' on' : ''}" onclick="mfSet('type','${k}')">${t.l}</button>`).join('')}</div>
        ${fit ? '' : `<div class="field-label">Quanti minuti</div>
            <div class="chip-row">${[10, 20, 30, 45, 60, 90].map(n => `<button type="button" class="chip${mf.min === n ? ' on' : ''}" onclick="mfSet('min',${n});renderMoveForm()">${n}</button>`).join('')}
            <input type="number" id="mfMin" class="mv-min" min="1" max="600" inputmode="numeric" value="${mf.min}" oninput="mfSet('min',this.value)" aria-label="Minuti"></div>`}
        <div class="field-label">Intensità</div>
        <div class="int-row">${[1, 2, 3].map(n => `<button type="button" class="int-btn${mf.int === n ? ' on' : ''}" style="--hc:${n === 3 ? MOVE_COLORS.v : n === 2 ? MOVE_COLORS.m : '#a7bf8f'}" onclick="mfSet('int',${n})">${MOVE_INT[n]}</button>`).join('')}</div>
        <div class="e-hint">${MOVE_INT[mf.int]}: ${MOVE_INT_HINT[mf.int]}.</div>
        <div class="modal-btns">
            <button class="btn btn-primary" onclick="saveMoveForm()">Salva</button>
            <button class="btn btn-secondary" onclick="closeModal('modalMove')">Annulla</button>
        </div>
        ${fit ? `<button class="btn btn-danger-ghost" onclick="saveMoveForm('del')">Non contarla</button>${mf.type !== mf.origType || (mf.origInt && mf.int !== mf.origInt) ? `<button class="link-btn" style="display:block;margin:8px auto 0;" onclick="saveMoveForm('reset')">Torna a come l’ha registrata il Fitbit</button>` : ''}`
              : mf.id ? `<button class="btn btn-danger-ghost" onclick="saveMoveForm('del')">Elimina</button>` : ''}`;
}
function saveMoveForm(mode){
    const m = ensureMove(diaryDate);
    if (mf.src === 'fit') {
        if (mode === 'reset') delete m.fix[mf.id];
        else m.fix[mf.id] = mode === 'del' ? { type:null, int:null, del:true }
            : { type:mf.type !== mf.origType ? mf.type : null, int:mf.int !== mf.origInt ? mf.int : null, del:false };
    } else if (mode === 'del') {
        m.man = m.man.filter(a => a.id !== mf.id);
    } else {
        const el = $('mfMin');
        const min = clamp(parseInt(el ? el.value : mf.min, 10) || 0, 0, 1440);
        if (!min) { showToast('⚠ Quanti minuti?'); return; }
        const rec = { id:mf.id || uid(), type:mf.type, int:mf.int, min };
        const i = m.man.findIndex(a => a.id === rec.id);
        if (i >= 0) m.man[i] = rec; else m.man.push(rec);
        m.rest = false;
    }
    save(); closeModal('modalMove'); keepScroll(renderDiaryArea);
}

// ── Analisi ─────────────────────────────────────────────────────────────────
let mvLag = 1, mvMetric = 'active', mvOut = 'level';
const MV_BINS = {
    steps:{ lbl:'passi', edges:[3000, 6000, 9000], names:['meno di 3.000', '3.000–6.000', '6.000–9.000', 'più di 9.000'] },
    active:{ lbl:'minuti moderati o intensi', edges:[10, 30, 60], names:['meno di 10 min', '10–29 min', '30–59 min', '60 min o più'] } };
function outcome(iso){ const p = painRec(shiftDate(iso, mvLag)); return p && p[mvOut] !== null ? p[mvOut] : null; }
function analysisDays(n){
    const today = todayStr(), out = [];
    for (let i = n; i >= 0; i--) {
        const d = shiftDate(today, -i);
        if (shiftDate(d, mvLag) > today) continue;
        out.push(d);
    }
    return out;
}
function binIndex(v, edges){ let i = 0; while (i < edges.length && v >= edges[i]) i++; return i; }
function moveAnalysis(){
    const days = analysisDays(180);
    const B = MV_BINS[mvMetric];
    const bins = B.names.map(() => []);
    const pairs = [];
    days.forEach(d => {
        const v = moveMetric(d, mvMetric), o = outcome(d);
        if (v === null || o === null) return;
        bins[binIndex(v, B.edges)].push(o);
        pairs.push({ d, v, o });
    });
    // Per tipo di attività: dolore dopo i giorni con quell'attività vs giorni senza attività strutturate
    const base = [], byType = {};
    days.forEach(d => {
        const o = outcome(d);
        if (o === null || !dayMinutes(d)) return;
        const acts = dayActs(d).filter(a => MOVE_TYPES[a.type].c !== 'daily');
        if (!acts.length) { base.push(o); return; }
        const seen = new Set();
        acts.forEach(a => {
            const k = a.type + '|' + a.int;
            if (seen.has(k)) return; seen.add(k);
            (byType[a.type] = byType[a.type] || { all:[], 1:[], 2:[], 3:[] });
            byType[a.type][a.int].push(o);
            if (!seen.has(a.type)) { byType[a.type].all.push(o); seen.add(a.type); }
        });
    });
    // Sforzi oltre la tua media (boom-bust): molto più del solito rispetto ai 14 giorni prima
    const bursts = [];
    days.forEach(d => {
        const v = moveMetric(d, 'active');
        if (v === null || v < 20) return;
        const prev = [];
        for (let i = 1; i <= 14; i++) { const x = moveMetric(shiftDate(d, -i), 'active'); if (x !== null) prev.push(x); }
        if (prev.length < 7) return;
        const med = [...prev].sort((a, b) => a - b)[Math.floor(prev.length / 2)];
        const p0 = painRec(d), p1 = painRec(shiftDate(d, 1));
        if (v >= Math.max(20, med * 1.6) && p0 && p1 && p0.level !== null && p1.level !== null) bursts.push(p1.level - p0.level);
    });
    return { bins, pairs, base, byType, bursts };
}
function moveTypeStats(){
    // Ultimi 7 e 14 giorni, per i consigli
    const today = todayStr(), w = { aer30:0, aerMin:0, str:0, mind:0, aqua:0, flex:0, any:0, active:[] };
    for (let i = 0; i < 7; i++) {
        const d = shiftDate(today, -i), acts = dayActs(d);
        let aerDay = 0, s = false, mi = false, aq = false, fl = false;
        acts.forEach(a => {
            const c = MOVE_TYPES[a.type].c;
            if ((c === 'aer' || c === 'aqua') && a.int >= 2) aerDay += a.min;
            if (c === 'str') s = true; if (c === 'mind') mi = true; if (c === 'aqua') aq = true; if (c === 'flex') fl = true;
        });
        if (aerDay >= 30) w.aer30++;
        w.aerMin += aerDay;
        if (s) w.str++; if (mi) w.mind++; if (aq) w.aqua++; if (fl) w.flex++;
        if (acts.length) w.any++;
        const a = moveMetric(d, 'active'); if (a !== null) w.active.push(a);
    }
    return w;
}

// ── Pagina Movimento ────────────────────────────────────────────────────────
function renderMovePage(area){
    const a = moveAnalysis(), B = MV_BINS[mvMetric];
    const outName = mvOut === 'level' ? 'dolore' : 'stanchezza';
    const lagName = ['lo stesso giorno', 'il giorno dopo', 'due giorni dopo'][mvLag];
    const stats = a.bins.map((b, i) => ({ i, n:b.length, avg:avgOf(b) }));
    const valid = stats.filter(s => s.n >= 3);
    const best = valid.length >= 2 ? valid.reduce((x, y) => y.avg < x.avg ? y : x) : null;
    const total = a.pairs.length, NEED = 21;
    const binsHtml = stats.map(s => `<div class="mv-bin${best && s.i === best.i ? ' best' : ''}">
        <div class="mv-bin-top"><span>${B.names[s.i]}</span><span class="dy-dim">${s.n} ${s.n === 1 ? 'giorno' : 'giorni'}</span></div>
        <div class="mv-bin-bar"><i style="width:${s.n >= 3 ? Math.max(4, s.avg * 10) : 0}%;background:${s.n >= 3 ? scaleColor(Math.round(s.avg)) : 'transparent'}"></i>
            <b>${s.n >= 3 ? fmt1(s.avg) : 'pochi dati'}</b></div>
        ${best && s.i === best.i ? `<div class="mv-best">★ la tua zona migliore finora</div>` : ''}</div>`).join('');
    // Tipi di attività
    const baseAvg = a.base.length >= 3 ? avgOf(a.base) : null;
    const types = Object.entries(a.byType).filter(([, v]) => v.all.length >= 3).sort((x, y) => avgOf(x[1].all) - avgOf(y[1].all));
    const typeHtml = types.length ? types.map(([k, v]) => {
        const av = avgOf(v.all), diff = baseAvg !== null ? av - baseAvg : null;
        const ints = [1, 2, 3].filter(n => v[n].length >= 3).map(n => `${MOVE_INT[n].toLowerCase()} ${fmt1(avgOf(v[n]))} (${v[n].length})`);
        return `<div class="tr-row"><span class="tr-lbl">${escHtml(MOVE_TYPES[k].l)} <i>${v.all.length} giorni</i></span>
            <span>${fmt1(av)}${diff !== null && Math.abs(diff) >= 0.5 ? ` <em class="${diff < 0 ? 'mv-good' : 'mv-bad'}">${diff < 0 ? '▼' : '▲'} ${fmt1(Math.abs(diff))}</em>` : ''}${ints.length > 1 ? `<br><i>${ints.join(' · ')}</i>` : ''}</span></div>`;
    }).join('') : `<div class="empty-note">Servono almeno 3 giorni con lo stesso tipo di attività e il ${outName} segnato ${lagName}.</div>`;
    const burstAvg = a.bursts.length >= 3 ? avgOf(a.bursts) : null;
    area.innerHTML = `
        ${healthCardHtml()}
        <div class="block card">
            <div class="block-title" style="margin-top:0;"><span>Ultime 3 settimane</span></div>
            ${moveChartSvg()}
            <div class="energy-legend"><span><i class="lg" style="background:${MOVE_COLORS.l}"></i>Leggero</span><span><i class="lg" style="background:${MOVE_COLORS.m}"></i>Moderato</span><span><i class="lg" style="background:${MOVE_COLORS.v}"></i>Intenso</span><span><i class="mv-pain-lg"></i>Dolore</span></div>
        </div>
        <div class="block card">
            <div class="block-title" style="margin-top:0;"><span>Quanto movimento ti fa bene</span></div>
            <div class="chip-row">${[['active', 'Minuti attivi'], ['steps', 'Passi']].map(([k, l]) => `<button class="chip sm${mvMetric === k ? ' on' : ''}" onclick="mvMetric='${k}';keepScroll(renderDiaryArea)">${l}</button>`).join('')}
                <span class="mv-sep"></span>${[['level', 'Dolore'], ['fatigue', 'Stanchezza']].map(([k, l]) => `<button class="chip sm${mvOut === k ? ' on' : ''}" onclick="mvOut='${k}';keepScroll(renderDiaryArea)">${l}</button>`).join('')}</div>
            <div class="chip-row">${[0, 1, 2].map(n => `<button class="chip sm${mvLag === n ? ' on' : ''}" onclick="mvLag=${n};keepScroll(renderDiaryArea)">${['Stesso giorno', 'Giorno dopo', 'Dopo 2 giorni'][n]}</button>`).join('')}</div>
            <p class="e-hint" style="margin:2px 0 10px;">${outName[0].toUpperCase() + outName.slice(1)} medio ${lagName}, in base ai ${B.lbl}. Più basso è meglio.</p>
            ${binsHtml}
            ${total < NEED ? `<div class="mv-progress"><i style="width:${Math.round(total / NEED * 100)}%"></i></div>
                <div class="e-hint">Hai ${total} ${total === 1 ? 'giorno utile' : 'giorni utili'} su circa ${NEED} per iniziare a vedere qualcosa di affidabile (movimento + ${outName} ${lagName}).</div>` : ''}
        </div>
        <div class="block card">
            <div class="block-title" style="margin-top:0;"><span>Tipi di attività</span>${baseAvg !== null ? `<span class="count">senza attività: ${fmt1(baseAvg)}</span>` : ''}</div>
            <p class="e-hint" style="margin:0 0 6px;">${outName[0].toUpperCase() + outName.slice(1)} medio ${lagName}. ▼ = meno dei giorni senza attività. Pulizie e faccende sono escluse qui ma contano nei minuti attivi.</p>
            <div class="tr-list">${typeHtml}</div>
            ${burstAvg !== null ? `<div class="tr-row" style="margin-top:6px;"><span class="tr-lbl">Dopo i giorni con molto più movimento del solito <i>${a.bursts.length}</i></span><span>${burstAvg > 0 ? '+' : ''}${fmt1(burstAvg)} di dolore</span></div>` : ''}
        </div>
        <div class="block card">
            <div class="block-title" style="margin-top:0;"><span>Consigli</span></div>
            ${moveAdviceHtml(best, burstAvg)}
        </div>`;
}
function moveChartSvg(){
    const today = todayStr(), N = 21, W = 340, H = 150, top = 8, bot = 22, ch = H - top - bot;
    const days = Array.from({ length:N }, (_, i) => shiftDate(today, i - N + 1));
    const mins = days.map(dayMinutes);
    const maxM = Math.max(60, ...mins.map(m => m ? m.l + m.m + m.v : 0));
    const bw = W / N;
    let bars = '', pts = [], labels = '';
    days.forEach((d, i) => {
        const m = mins[i], x = i * bw + bw * 0.18, w = bw * 0.64;
        if (m) {
            let y = top + ch;
            [['v', m.v], ['m', m.m], ['l', m.l]].reverse().forEach(([k, v]) => {
                if (!v) return;
                const h = v / maxM * ch; y -= h;
                bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="${MOVE_COLORS[k]}"/>`;
            });
        }
        const p = painRec(d);
        if (p && p.level !== null) pts.push([i * bw + bw / 2, top + ch - p.level / 10 * ch, p.level]);
        const dn = +d.slice(8);
        if (i % 3 === 0 || i === N - 1) labels += `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="mv-ax">${dn}</text>`;
    });
    const line = pts.length > 1 ? `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="var(--text)" stroke-width="1.6" stroke-linejoin="round" opacity=".75"/>` : '';
    const dots = pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4" fill="${scaleColor(p[2])}" stroke="var(--bg2)" stroke-width="1.2"/>`).join('');
    return `<svg class="mv-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Movimento e dolore delle ultime 3 settimane">
        <line x1="0" x2="${W}" y1="${top + ch}" y2="${top + ch}" stroke="var(--border)"/>
        <text x="2" y="${top + 9}" class="mv-ax" text-anchor="start">${maxM} min · dolore 10</text>
        ${bars}${line}${dots}${labels}</svg>`;
}
function moveAdviceHtml(best, burstAvg){
    const w = moveTypeStats(), tips = [];
    // Aerobico: moderato, 30–60 min, almeno 2 volte a settimana
    if (w.aer30 >= 2) tips.push(['✓', `Aerobico: ${w.aer30} giorni con almeno 30 minuti moderati negli ultimi 7. In linea con la linea guida (moderato, 30–60 minuti, almeno 2 volte a settimana).`]);
    else tips.push(['◦', `Aerobico (camminata, bici, ballo, acquagym): la linea guida indica un’intensità moderata, 30–60 minuti, almeno 2 volte a settimana. Negli ultimi 7 giorni: ${w.aer30} ${w.aer30 === 1 ? 'volta' : 'volte'}. Nessun tipo è migliore degli altri: scegli quello che ti pesa meno.`]);
    // Forza
    if (w.str >= 2) tips.push(['✓', `Forza: ${w.str} sessioni negli ultimi 7 giorni. Continua ad aumentare il carico poco alla volta.`]);
    else tips.push(['◦', `Forza: consigliata 2–3 volte a settimana, partendo leggera (circa il 40% del massimo che riesci a sollevare) e aumentando gradualmente. Partire piano è associato anche a un umore migliore. Negli ultimi 7 giorni: ${w.str}.`]);
    // Combinato
    if (w.aer30 >= 1 && w.str >= 1) tips.push(['✓', 'Stai combinando aerobico e forza: secondo la linea guida è la combinazione più efficace.']);
    else tips.push(['◦', 'La combinazione di aerobico e forza funziona meglio dei due da soli (programmi di 13–24 settimane, sedute di 30–60 minuti, intensità che cresce).']);
    if (w.flex >= 2 && w.str === 0 && w.aer30 === 0) tips.push(['!', 'Lo stretching da solo ha meno effetto di aerobico e forza: tienilo, ma prova ad affiancargli uno dei due.']);
    if (w.aqua === 0) tips.push(['◦', 'In acqua: utile per dolore, funzione e sonno. Parti sotto le tue possibilità e resta su un’intensità bassa o moderata, almeno 2 volte a settimana.']);
    if (w.mind === 0) tips.push(['◦', 'Tai chi: raccomandato, con effetti che nel lungo periodo possono pareggiare l’aerobico.']);
    // Personali
    if (best) tips.push(['★', `Nei tuoi dati il ${mvOut === 'level' ? 'dolore' : 'la stanchezza'} è più basso con <b>${MV_BINS[mvMetric].names[best.i]}</b> (${MV_BINS[mvMetric].lbl}). Usalo come base e sali poco alla volta.`]);
    if (burstAvg !== null && burstAvg >= 1) tips.push(['!', `Dopo i giorni con molto più movimento del solito il dolore sale in media di ${fmt1(burstAvg)}. Meglio distribuire lo sforzo su più giorni (pacing): è la stessa logica dei cucchiaini.`]);
    return tips.map(([i, t]) => `<div class="mv-tip"><span class="mv-tip-i${i === '✓' ? ' ok' : i === '!' ? ' warn' : i === '★' ? ' star' : ''}">${i}</span><span>${t}</span></div>`).join('') +
        `<p class="e-hint" style="margin-top:10px;">Fonte: ${SBR_REF}. Sono indicazioni generali: programma con il medico o il fisioterapista. I confronti sui tuoi dati sono correlazioni, non prove di causa.</p>`;
}

// ── Health Connect (solo app Android) ───────────────────────────────────────
function healthCardHtml(){
    const last = settings().hcAt || 0;
    if (!NATIVE || typeof NATIVE.hcSdk !== 'function') {
        const any = data.moves.some(m => m.hc);
        return `<div class="sheet-info" style="margin:0 0 14px;">${any ? `⌚ Dati del Fitbit importati dall’app Android${last ? ` (ultimo import ${escHtml(fmtRel(localDateStr(new Date(last))))})` : ''}.` : 'I dati del Fitbit (passi, battito, allenamenti) arrivano dall’app Android tramite Health Connect. Qui puoi segnare il movimento a mano nel diario della fibro.'}</div>`;
    }
    const sdk = String(NATIVE.hcSdk());
    if (sdk === 'unavailable') return `<div class="sheet-info" style="margin:0 0 14px;">Health Connect non è disponibile su questo dispositivo. Puoi segnare il movimento a mano.</div>`;
    return `<div class="block card hc-card">
        <div class="block-title" style="margin-top:0;"><span>⌚ Fitbit · Health Connect</span></div>
        <p class="e-hint" style="margin:0 0 8px;">${last ? `Ultimo aggiornamento: ${escHtml(fmtRel(localDateStr(new Date(last))))} alle ${new Date(last).toTimeString().slice(0, 5)}.` : 'Nell’app Fitbit attiva la condivisione con Health Connect, poi collega Casa Hub. I dati restano sul telefono.'}</p>
        <div class="modal-btns" style="margin:0;">
            ${sdk === 'update' ? `<button class="btn btn-primary" onclick="NATIVE.hcConnect()">Aggiorna Health Connect</button>`
                : `<button class="btn btn-primary" onclick="hcImport(${last ? 14 : 30}, true)">${last ? 'Aggiorna' : 'Collega e importa'}</button>
                   <button class="btn btn-secondary" onclick="NATIVE.hcConnect()">Permessi</button>`}
        </div></div>`;
}
let _hcBusy = false;
function hcImport(days, loud){
    if (!NATIVE || typeof NATIVE.hcRefresh !== 'function' || _hcBusy) return;
    _hcBusy = true;
    const age = settings().age;
    const maxHr = age ? Math.round(208 - 0.7 * age) : 190;
    if (loud) showToast('Lettura da Health Connect…');
    window._hcLoud = !!loud;
    NATIVE.hcRefresh(days, maxHr);
    setTimeout(() => { _hcBusy = false; }, 60000);
}
// Risposta di Android: { error } oppure { days: { 'YYYY-MM-DD': {...} } }
window.hcResult = function(json){
    _hcBusy = false;
    let r = null;
    try { r = typeof json === 'string' ? JSON.parse(json) : json; } catch (_) {}
    const loud = window._hcLoud;
    if (!r) { if (loud) showToast('⚠ Risposta non valida da Health Connect'); return; }
    if (r.error) {
        if (r.error === 'perm') { if (loud) { showToast('Consenti a Casa Hub di leggere i dati'); NATIVE.hcConnect(); } }
        else if (loud) showToast(r.error === 'unavailable' ? '⚠ Health Connect non disponibile' : r.error === 'update' ? '⚠ Aggiorna Health Connect' : `⚠ ${String(r.error).slice(0, 80)}`);
        return;
    }
    let n = 0;
    Object.entries(r.days || {}).forEach(([iso, h]) => {
        if (!isIso(iso) || iso > todayStr()) return;
        const m = ensureMove(iso);
        m.hc = { steps:h.steps ?? null, light:h.light || 0, mod:h.mod || 0, vig:h.vig || 0, rest:h.rest ?? null, sleep:h.sleep ?? null,
            sessions:Array.isArray(h.sessions) ? h.sessions : [], at:Date.now() };
        n++;
    });
    settings().hcAt = Date.now();
    normMoves(data);
    save();
    if (ui.section === 'diary') keepScroll(renderDiaryArea);
    if (loud) showToast(n ? `✓ Importati ${n} ${n === 1 ? 'giorno' : 'giorni'} dal Fitbit` : 'Nessun dato nuovo in Health Connect');
};
window.hcPerm = function(granted){
    if (granted) hcImport(30, true);
    else showToast('Permessi non concessi: puoi darli da “Permessi”');
};
// All'apertura dell'app: aggiorna in silenzio se sono passate più di 3 ore
function hcAutoImport(){
    if (!NATIVE || typeof NATIVE.hcSdk !== 'function' || !moveOn()) return;
    const last = settings().hcAt || 0;
    if (!last || Date.now() - last < 3 * 3600 * 1000) return;
    if (String(NATIVE.hcSdk()) !== 'ok') return;
    hcImport(7, false);
}
function moveReportCell(iso){
    const d = dayMinutes(iso);
    if (!d) return '';
    const acts = dayActs(iso).map(a => `${MOVE_TYPES[a.type].l.toLowerCase()} ${a.min}′ ${MOVE_INT[a.int].toLowerCase()}`);
    return escHtml([d.steps !== null ? `${d.steps} passi` : '', `${d.m + d.v}′ mod./int.`, ...acts].filter(Boolean).join('; ')) || 'riposo';
}

// ═══════════════════════════════════════════════════════════════════════════
//  APP ANDROID (Kotlin): ponte con le funzioni del telefono
//  Nel browser NATIVE è null e tutto funziona come prima.
// ═══════════════════════════════════════════════════════════════════════════
function isApp(){ return !!NATIVE; }
function blobToB64Any(blob){ return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(blob); }); }
// Dentro l'app WebView mancano condivisione, stampa, download e wake lock: li fa Android
if (NATIVE) {
    try {
        navigator.share = async (d) => {
            d = d || {};
            if (d.files && d.files.length) {
                const f = d.files[0];
                NATIVE.shareFile(f.name || 'casahub.jpg', f.type || 'application/octet-stream', await blobToB64Any(f));
            } else NATIVE.shareText(d.title || 'Casa Hub', [d.text, d.url].filter(Boolean).join('\n'));
        };
        navigator.canShare = () => true;
        Object.defineProperty(navigator, 'clipboard', { configurable:true, value:{
            writeText:t => { NATIVE.copy(String(t)); return Promise.resolve(); },
            readText:() => Promise.resolve(String(NATIVE.readClipboard() || '')) } });
        Object.defineProperty(navigator, 'wakeLock', { configurable:true, value:{
            request:async () => { NATIVE.keepScreenOn(true); const ls = [];
                return { release:async () => { NATIVE.keepScreenOn(false); ls.forEach(f => { try { f(); } catch (_) {} }); }, addEventListener:(ev, f) => { if (ev === 'release') ls.push(f); } }; } } });
        window.print = () => NATIVE.print(document.title || 'Casa Hub');
        window.open = (url) => { if (url) NATIVE.openUrl(String(url)); return {}; };
        // Link con "download" (backup, foto): li salva Android nella cartella Download
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function(){
            if (this.download && /^blob:/.test(this.href)) {
                const name = this.download;
                fetch(this.href).then(r => r.blob()).then(async b => {
                    const ok = NATIVE.saveFile(name, b.type || 'application/octet-stream', await blobToB64Any(b));
                    showToast(ok === 'ok' ? `✓ Salvato in Download: ${name}` : '⚠ Salvataggio non riuscito');
                }).catch(() => showToast('⚠ Salvataggio non riuscito'));
                return;
            }
            return origClick.call(this);
        };
    } catch (e) { console.warn('Ponte app:', e); }
}

// ── Preferenze delle notifiche (per dispositivo, non sincronizzate) ────────
function appPrefs(){
    let p = {};
    try { p = JSON.parse(localStorage.getItem(APP_KEY)) || {}; } catch (_) {}
    const pick = (v, list, def) => list.includes(v) ? v : def;
    return {
        evening:p.evening !== false, eveningHour:pick(p.eveningHour, [19, 20, 21, 22], 21),
        fridge:p.fridge === undefined ? !settings().fridgeRemind : !!p.fridge, fridgeHour:pick(p.fridgeHour, [8, 9, 12, 18], 9), fridgeDays:pick(p.fridgeDays, [0, 1, 2], 1),
        head:p.head !== false, headHours:pick(p.headHours, [2, 3, 4, 6], 3),
        asked:!!p.asked,
    };
}
function setAppPref(k, v){
    const p = appPrefs(); p[k] = v;
    try { localStorage.setItem(APP_KEY, JSON.stringify(p)); } catch (_) {}
    if (['evening', 'fridge', 'head'].includes(k) && v && notifState() !== 'granted') askNotifications();
    nativePush(); renderSettings();
}
function notifState(){ try { return NATIVE ? String(NATIVE.notifPermission()) : 'denied'; } catch (_) { return 'denied'; } }
function askNotifications(){
    const p = appPrefs(); p.asked = true;
    try { localStorage.setItem(APP_KEY, JSON.stringify(p)); } catch (_) {}
    if (NATIVE) NATIVE.requestNotifPermission();
}
window.nativePermResult = function(granted){
    showToast(granted ? '🔔 Notifiche attive' : 'Notifiche non consentite: puoi attivarle dalle impostazioni di Android');
    if ($('modalSettings') && !$('modalSettings').classList.contains('hidden')) renderSettings();
};
// Stato che serve ad Android per notifiche e widget anche ad app chiusa
function nativeState(){
    const ap = appPrefs(), today = todayStr();
    const moodOn = tabOn('diary') && diaryOn('mood'), headOn = tabOn('diary') && diaryOn('head');
    return {
        evening:{ on:ap.evening && moodOn, hour:ap.eveningHour },
        fridge:{ on:ap.fridge && tabOn('fridge'), hour:ap.fridgeHour, days:ap.fridgeDays,
            items:data.fridge.map(x => ({ n:x.name, e:fridgeExpiry(x) })).filter(x => x.e) },
        head:{ on:ap.head && headOn, hours:ap.headHours,
            live:ongoingHeadaches().map(h => ({ id:h.id, date:h.date, start:h.start || '00:00' })) },
        goodDone:goodCount(journalRec(today)) >= 3 ? today : '',
        widget:{ head:headOn, diary:moodOn, checkin:spoonsOn() },
    };
}
let _nativeTimer = null;
function nativePush(){
    if (!NATIVE) return;
    clearTimeout(_nativeTimer);
    _nativeTimer = setTimeout(() => { try { NATIVE.setState(JSON.stringify(nativeState())); } catch (e) { console.warn(e); } }, 400);
}
// Azioni che arrivano da notifiche, widget e "Condividi"
window.nativeAction = function(){
    if (!NATIVE) return;
    let a = null;
    try { a = JSON.parse(NATIVE.pullAction() || 'null'); } catch (_) {}
    if (!a || !a.a || a.a === 'open') return;
    const today = todayStr();
    if (a.a === 'share') { handleShared({ title:String(a.title || '').trim(), text:String(a.text || '').trim(), url:'' }); return; }
    [...document.querySelectorAll('.modal-overlay:not(.hidden)')].forEach(m => { if (m.id !== 'modalHead') closeModal(m.id); });
    if (vw) closeViewer();
    if (a.a === 'checkin') { setSection('tasks'); if (spoonsOn()) openCheckin(); return; }
    if (a.a === 'fridge') { setSection('fridge'); return; }
    if (!tabOn('diary')) { setSection('tasks'); return; }
    if (a.a === 'diary' && diaryOn('mood')) { openDiaryDay('mood', today); return; }
    if (!diaryOn('head')) return;
    if (a.a === 'head-new') { openDiaryDay('head', today); openHeadForm(); }
    else if (a.a === 'head-end') { openDiaryDay('head', today); if (data.headaches.some(h => h.id === a.id && h.ongoing)) endHeadache(String(a.id)); }
    else if (a.a === 'head') openDiaryDay('head', today);
};
// Tasto Indietro di Android: chiude prima quello che è aperto
window.nativeBack = function(){
    const open = [...document.querySelectorAll('.modal-overlay:not(.hidden)')].pop();
    if (open) { closeModal(open.id); return true; }
    if (vw) { closeViewer(); return true; }
    if (ui.section === 'rooms' && ui.roomId) { closeRoom(); return true; }
    if (ui.section !== 'tasks') { setSection('tasks'); return true; }
    if (ui.view !== 'today') { setView('today'); return true; }
    return false;
};
function appSettingsHtml(){
    if (!NATIVE) return '';
    const ap = appPrefs(), perm = notifState();
    const moodOn = tabOn('diary') && diaryOn('mood'), headOn = tabOn('diary') && diaryOn('head'), fridgeOn = tabOn('fridge');
    const chips = (k, list, fmt) => `<div class="chip-row" style="margin:6px 0 0 28px;">${list.map(v => `<button type="button" class="chip sm${ap[k] === v ? ' on' : ''}" onclick="setAppPref('${k}',${v})">${fmt(v)}</button>`).join('')}</div>`;
    const row = (k, name, desc, extra) => `<div class="set-check app-notif"><label class="check-row" style="margin:0;"><input type="checkbox" ${ap[k] ? 'checked' : ''} onchange="setAppPref('${k}',this.checked)">
        <span><b>${name}</b><br>${desc}</span></label>${ap[k] ? extra : ''}</div>`;
    return `<div class="set-block">
        <div class="set-name">Notifiche dell’app</div>
        ${perm === 'granted' ? '' : `<div class="sheet-info" style="margin:8px 0;">Le notifiche non sono ancora consentite su questo dispositivo.</div>
            <button class="btn btn-primary" style="margin:0 0 8px;" onclick="askNotifications()">Consenti le notifiche</button>`}
        ${moodOn ? row('evening', 'Diario della sera', 'Se non hai ancora scritto le tre cose belle.', chips('eveningHour', [19, 20, 21, 22], v => `${v}:00`)) : ''}
        ${fridgeOn ? row('fridge', 'Scadenze del frigo', 'Cosa consumare, senza bisogno dello script Google.',
            chips('fridgeHour', [8, 9, 12, 18], v => `${v}:00`) + chips('fridgeDays', [0, 1, 2], v => v === 0 ? 'Il giorno stesso' : v === 1 ? '1 giorno prima' : '2 giorni prima')) : ''}
        ${headOn ? row('head', 'Mal di testa in corso', 'Ti chiede se è passato, così la durata resta giusta.', chips('headHours', [2, 3, 4, 6], v => `ogni ${v} ore`)) : ''}
        <button class="btn btn-secondary" onclick="NATIVE.testNotification()" ${perm === 'granted' ? '' : 'disabled'}>Manda una notifica di prova</button>
        <p class="e-hint">Le notifiche valgono solo per questo dispositivo. <b>Widget</b>: tieni premuto sulla schermata Home → Widget → Casa Hub. I pulsanti seguono le schede e i diari attivi.</p>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════
//  IMPOSTAZIONI (cucchiaini, promemoria scadenze, guida, sync)
// ═══════════════════════════════════════════════════════════════════════════
function openSettings(focus){
    renderSettings();
    openModal('modalSettings');
    if (focus === 'fridge') setTimeout(() => { const el = $('setFridge'); if (el) el.scrollIntoView({ block:'start', behavior:'smooth' }); }, 60);
}
function renderSettings(){
    const st = settings();
    const hours = [6, 7, 8, 9, 10, 12, 18, 20];
    $('settingsBody').innerHTML = `
        <div class="modal-title">Impostazioni</div>
        <div class="set-block">
            <label class="check-row set-check" style="border:none;padding-top:0;"><input type="checkbox" ${st.spoons ? 'checked' : ''} onchange="setSpoons(this.checked)">
                <span><b>Teoria dei cucchiaini</b><br>Check-in del mattino, costo degli impegni, consigli quando sfori. Se la spegni, i dati restano: riaccendendola ritrovi tutto.</span></label>
        </div>
        <div class="set-block">
            <div class="set-name">Schede</div>
            <p class="e-hint" style="margin-top:4px;">Spegni quelle che non usi: spariscono dalla barra in basso, ma i dati restano. Impegni c’è sempre.</p>
            ${TAB_KEYS.map(k => `<label class="check-row set-check"><input type="checkbox" ${st.tabs[k] ? 'checked' : ''} onchange="setTab('${k}',this.checked)">
                <span><b>${TAB_NAMES[k]}</b><br>${TAB_DESC[k]}</span></label>`).join('')}
        </div>
        ${st.tabs.diary ? diarySettingsHtml() : ''}
        ${appSettingsHtml()}
        <div class="set-block${st.tabs.fridge ? '' : ' hidden'}" id="setFridge">
            <div class="set-name">Promemoria scadenze ${helpBtn('remind')}</div>
            <p class="e-hint" style="margin-top:4px;">Ogni giorno all’ora scelta lo script Google controlla il frigo e, se qualcosa sta per scadere, ti avvisa con una notifica del Calendario (o un’email), anche ad app chiusa.</p>
            ${syncUrl ? '' : `<div class="sheet-info">Serve la sync con Google collegata.</div>`}
            <div class="field-label">Avvisami</div>
            <div class="chip-row">${[[0, 'Il giorno stesso'], [1, '1 giorno prima'], [2, '2 giorni prima'], [3, '3 giorni prima']].map(([n, l]) => `<button class="chip${st.fridgeDays === n ? ' on' : ''}" onclick="settings().fridgeDays=${n};save();renderSettings()">${l}</button>`).join('')}</div>
            <div class="field-label">Alle</div>
            <div class="chip-row">${hours.map(h => `<button class="chip${st.fridgeHour === h ? ' on' : ''}" onclick="settings().fridgeHour=${h};save();settings().fridgeRemind?setRemind(true):renderSettings()">${h}:00</button>`).join('')}</div>
            <div class="field-label">Come</div>
            <div class="chip-row">${[['calendar', 'Notifica Calendario'], ['email', 'Email'], ['both', 'Entrambi']].map(([k, l]) => `<button class="chip${st.fridgeChannel === k ? ' on' : ''}" onclick="settings().fridgeChannel='${k}';save();renderSettings()">${l}</button>`).join('')}</div>
            <div class="remind-state ${st.fridgeRemind ? 'on' : ''}">${st.fridgeRemind ? `Attivi: ogni giorno verso le ${st.fridgeHour}` : 'Non attivi'}</div>
            <div class="modal-btns">
                <button class="btn btn-primary" onclick="setRemind(true)" ${syncUrl ? '' : 'disabled'}>${st.fridgeRemind ? 'Aggiorna' : 'Attiva'}</button>
                ${st.fridgeRemind ? `<button class="btn btn-secondary" onclick="setRemind(false)">Disattiva</button>` : ''}
            </div>
            <button class="btn btn-secondary" onclick="testRemind()" ${syncUrl ? '' : 'disabled'}>Manda una prova adesso</button>
        </div>
        <div class="set-block">
            <button class="btn btn-secondary" style="margin-top:0;" onclick="closeModal('modalSettings');openTour()">Rivedi la guida</button>
            <button class="btn btn-secondary" onclick="closeModal('modalSettings');openSyncModal()">Sync e backup</button>
        </div>
        <button class="btn btn-secondary" onclick="closeModal('modalSettings')">Chiudi</button>`;
}
function setSpoons(on){
    settings().spoons = !!on;
    save(); _pendingRender = true; renderSettings();
    showToast(on ? 'Cucchiaini attivi' : 'Cucchiaini spenti: i dati restano');
}
async function remindCall(action, body){
    const res = await fetch(`${syncUrl}?action=${action}`, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body:JSON.stringify(body) });
    let j = null;
    try { j = await res.json(); } catch (_) {}
    if (!j || !j.ok) {
        const err = (j && j.error) || '';
        if (!j || /dati non validi|unknown/i.test(err)) throw new Error('aggiorna lo script Google (Sync → Script Google)');
        if (/autorizz|authoriz|permission|permess/i.test(err)) throw new Error('nello script esegui una volta “autorizza” (vedi istruzioni)');
        throw new Error(err || 'errore');
    }
    return j;
}
async function setRemind(on){
    if (!syncUrl) return;
    const st = settings();
    try {
        showToast(on ? 'Attivo i promemoria…' : 'Disattivo…');
        await doSync(true); // lo script legge le impostazioni e il frigo dal foglio
        const j = await remindCall('remind', { kind:'remind', on, hour:st.fridgeHour });
        st.fridgeRemind = !!on; save();
        doSync(true);
        renderSettings();
        showToast(on ? `🔔 Attivi, ogni giorno verso le ${st.fridgeHour}${j.tz && j.tz !== 'Europe/Rome' ? ` (fuso dello script: ${j.tz})` : ''}` : 'Promemoria disattivati');
    } catch (e) { showToast('⚠ ' + e.message); }
}
async function testRemind(){
    if (!syncUrl) return;
    try {
        showToast('Mando la prova…');
        await doSync(true);
        const j = await remindCall('remindtest', { kind:'remindtest' });
        const ch = settings().fridgeChannel;
        showToast(`✓ Inviata: ${ch === 'email' ? 'controlla la posta' : 'la notifica arriva tra circa 5 minuti'}${typeof j.sent === 'number' && j.sent ? ` (${j.sent} in scadenza)` : ''}`);
    } catch (e) { showToast('⚠ ' + e.message); }
}

// ═══════════════════════════════════════════════════════════════════════════
//  SPESA
// ═══════════════════════════════════════════════════════════════════════════
function sortedShopCats(){ return [...data.shopCats].sort((a, b) => a.order - b.order); }
function getShopCat(id){ return id ? data.shopCats.find(c => c.id === id) || null : null; }
function itemsOf(catId){
    return data.shopItems.filter(i => i.catId === catId).sort((a, b) => a.name.localeCompare(b.name, 'it'));
}
function orphanItems(){
    const ids = new Set(data.shopCats.map(c => c.id));
    return data.shopItems.filter(i => !i.catId || !ids.has(i.catId)).sort((a, b) => a.name.localeCompare(b.name, 'it'));
}
// ── Negozi ──────────────────────────────────────────────────────────────────
// Un prodotto senza negozi scelti si compra nel negozio principale.
function shopsList(){ return [...settings().shops].sort((a, b) => a.order - b.order); }
function getShop(id){ return id ? settings().shops.find(x => x.id === id) || null : null; }
function mainShopId(){ const m = settings().mainShop; return getShop(m) ? m : null; }
function itemShops(it){
    const ids = (it.shops || []).filter(id => getShop(id));
    if (ids.length) return ids;
    const m = mainShopId();
    return m ? [m] : [];
}
function itemInShop(it, sid){ return !sid || itemShops(it).includes(sid); }
function activeShop(){ return getShop(ui.shopId) ? ui.shopId : null; }
// Aggiunge il negozio a un prodotto senza togliergli quello principale implicito
function addShopToItem(it, sid){
    if (!sid || itemInShop(it, sid)) return false;
    const cur = (it.shops || []).filter(id => getShop(id));
    it.shops = cur.length ? [...cur, sid] : [mainShopId(), sid].filter(Boolean);
    return true;
}
function neededIn(sid){ return data.shopItems.filter(i => i.need && itemInShop(i, sid)).length; }
// Negozi da indicare accanto a un prodotto nella lista (solo quelli diversi dal principale)
function shopTagsFor(it, active){
    const main = mainShopId();
    let ids;
    if (!active) ids = (it.shops || []).filter(id => getShop(id) && id !== main);
    else if (!itemInShop(it, active)) ids = itemShops(it);
    else ids = [];
    return ids.map(getShop).filter(Boolean);
}
function shopTagHtml(x){ return `<span class="store-tag" style="--sc:${escHtml(x.color)}">${escHtml(x.name)}</span>`; }

// Sezioni per stampa / Doc / messaggio: solo prodotti spuntati del negozio scelto
// (o di tutti), nell'ordine dei reparti. Con "Tutti i negozi" ogni prodotto che
// non si compra nel principale riporta dove prenderlo.
function neededSections(sid){
    if (sid === undefined) sid = activeShop();
    const main = mainShopId();
    const note = i => {
        if (sid) return '';
        const ids = itemShops(i);
        return ids.includes(main) ? '' : ids.map(id => getShop(id).name).join(', ');
    };
    const wrap = items => items.filter(i => i.need && itemInShop(i, sid)).map(i => ({ name:i.name, qty:i.qty, where:note(i) }));
    const out = [];
    sortedShopCats().forEach(c => {
        const items = wrap(itemsOf(c.id));
        if (items.length) out.push({ name:c.name, items });
    });
    const orph = wrap(orphanItems());
    if (orph.length) out.push({ name:'Altro', items:orph });
    return out;
}
function itemLabel(i){ return i.name + (i.qty ? ` (${i.qty})` : '') + (i.where ? ` → ${i.where}` : ''); }
function listTitle(){ const x = getShop(activeShop()); return x ? `Lista della spesa: ${x.name}` : 'Lista della spesa'; }

function renderShop(app){
    const cats = sortedShopCats();
    const sid = activeShop();
    if (ui.shopId && !sid) { ui.shopId = null; saveUi(); }
    const n = neededIn(sid);
    const lastCat = getShopCat(ui.lastShopCat) ? ui.lastShopCat : (cats[0] && cats[0].id);
    app.innerHTML = `
        <div class="shop-head"><span class="shop-count-num" id="shopCount">${n}</span><span class="shop-count-label" id="shopCountLabel">${shopCountLabel(sid)}</span>${helpBtn('shop')}</div>
        <div class="store-row" id="shopStores"></div>
        <div class="shop-actions">
            <button class="btn btn-primary" onclick="printShopping()">Stampa / PDF</button>
            <button class="btn btn-secondary" id="docBtn" onclick="createShoppingDoc()">Google Doc</button>
            <button class="btn btn-secondary" onclick="shareShopping()">Invia</button>
        </div>
        <div class="shop-toolbar">
            <div class="seg">
                <button class="${ui.shopFilter === 'all' ? 'on' : ''}" onclick="setShopFilter('all')">Tutti</button>
                <button class="${ui.shopFilter === 'need' ? 'on' : ''}" onclick="setShopFilter('need')">Da comprare</button>
            </div>
            <button class="link-btn" onclick="clearShopping()">Spesa fatta</button>
        </div>
        <button class="paste-btn" onclick="openImport()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4.5h-2A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5h-2"/><rect x="8.5" y="3" width="7" height="3.2" rx="1"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/></svg>
            <span><b>Incolla una lista</b><small>Da un messaggio di WhatsApp o da un’altra app</small></span></button>
        <div class="shop-add">
            <input type="text" id="shopQuery" placeholder="Cerca o aggiungi un prodotto" maxlength="80" autocomplete="off"
                oninput="renderShopList()" onkeydown="if(event.key==='Enter'){event.preventDefault();quickAddShop();}">
            <select class="styled-select" id="shopAddCat" aria-label="Reparto" onchange="ui.lastShopCat=this.value;saveUi();">
                ${cats.map(c => `<option value="${escHtml(c.id)}"${c.id === lastCat ? ' selected' : ''}>${escHtml(c.name)}</option>`).join('')}
            </select>
            <button class="add-btn" onclick="quickAddShop()">Aggiungi</button>
        </div>
        <div id="shopList"></div>
        <div class="modal-btns">
            <button class="btn btn-secondary" onclick="openShopCatsModal()">Gestisci reparti</button>
            <button class="btn btn-secondary" onclick="openShopsModal()">Gestisci negozi</button>
        </div>`;
    renderShopStores();
    renderShopList();
}
function shopCountLabel(sid){
    const x = getShop(sid);
    return x ? `da comprare <span class="store-tag big" style="--sc:${escHtml(x.color)}">${escHtml(x.name)}</span>` : 'da comprare';
}
function renderShopStores(){
    const box = $('shopStores');
    if (!box) return;
    const sid = activeShop();
    const all = data.shopItems.filter(i => i.need).length;
    box.innerHTML = `<button class="store-chip${sid ? '' : ' on'}" onclick="setShop(null)">Tutti i negozi${all ? ` <b>${all}</b>` : ''}</button>`
        + shopsList().map(x => {
            const c = neededIn(x.id);
            return `<button class="store-chip${sid === x.id ? ' on' : ''}" style="--sc:${escHtml(x.color)}" onclick="setShop(${jsArg(x.id)})"><i class="store-dot"></i>${escHtml(x.name)}${c ? ` <b>${c}</b>` : ''}</button>`;
        }).join('')
        + `<button class="store-chip ghost" onclick="openShopsModal()" aria-label="Gestisci negozi">+ Negozio</button>`;
    const on = box.querySelector('.store-chip.on');
    if (on && (on.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth || on.offsetLeft < box.scrollLeft)) box.scrollLeft = on.offsetLeft - 16;
}
function setShop(id){
    ui.shopId = id; saveUi();
    renderShop($('appContent'));
}
function shopItemHtml(i){
    const tags = shopTagsFor(i, activeShop());
    return `<div class="shop-item${i.need ? ' on' : ''}" onclick="toggleNeed(${jsArg(i.id)})" role="checkbox" aria-checked="${i.need}">
        <span class="shop-box"></span>
        <span class="shop-name">${escHtml(i.name)}${tags.length ? `<span class="store-tags">${tags.map(shopTagHtml).join('')}</span>` : ''}</span>
        ${i.qty ? `<span class="shop-qty">${escHtml(i.qty)}</span>` : ''}
        <button class="shop-edit" onclick="event.stopPropagation();openShopItem(${jsArg(i.id)})" aria-label="Modifica ${escHtml(i.name)}">⋯</button>
    </div>`;
}
function renderShopList(){
    const box = $('shopList');
    if (!box) return;
    const q = normName($('shopQuery') ? $('shopQuery').value : '');
    const onlyNeed = ui.shopFilter === 'need';
    const sid = activeShop();
    // Mentre cerchi vedi tutto il catalogo, anche i prodotti di altri negozi
    const inShop = list => (sid && !q) ? list.filter(i => itemInShop(i, sid)) : list;
    const groups = sortedShopCats().map(c => ({ c, items:inShop(itemsOf(c.id)) }));
    const orph = inShop(orphanItems());
    if (orph.length) groups.push({ c:{ id:'__orphan', name:'Altro' }, items:orph });
    let html = '';
    groups.forEach(({ c, items }) => {
        if (sid && !q && !items.length) return;
        const total = items.length, needN = items.filter(i => i.need).length;
        let shown = items;
        if (onlyNeed) shown = shown.filter(i => i.need);
        if (q) shown = shown.filter(i => normName(i.name).includes(q));
        if (!shown.length && (q || onlyNeed)) return;
        const collapsed = !q && !!ui.collapsed[c.id];
        html += `<section class="shop-cat${collapsed ? ' collapsed' : ''}">
            <div class="shop-cat-head" onclick="toggleShopCat(${jsArg(c.id)})">
                <span class="chev">▾</span><span class="shop-cat-name">${escHtml(c.name)}</span>
                <span class="shop-cat-count">${needN ? `<b>${needN}</b> / ` : ''}${total}</span>
            </div>
            ${collapsed ? '' : (shown.length ? shown.map(shopItemHtml).join('') : `<div class="empty-note">Nessun prodotto in questo reparto.</div>`)}
        </section>`;
    });
    const raw = $('shopQuery') ? $('shopQuery').value.trim() : '';
    const exact = q && data.shopItems.some(i => normName(i.name) === q);
    if (raw && !exact) {
        const cat = getShopCat($('shopAddCat') && $('shopAddCat').value);
        const shop = getShop(sid);
        html = `<div class="shop-new" onclick="quickAddShop()">+ Aggiungi “${escHtml(raw)}”${cat ? ` in ${escHtml(cat.name)}` : ''}${shop && sid !== mainShopId() ? `, da ${escHtml(shop.name)}` : ''}</div>` + html;
    }
    if (!html) html = onlyNeed
        ? `<div class="empty-note">${sid ? `Niente da comprare qui.` : `Non hai ancora spuntato niente.`} Passa a “Tutti” e tocca ciò che serve.</div>`
        : sid ? `<div class="empty-note">Nessun prodotto si compra qui. Scrivi un prodotto qui sopra, oppure apri un prodotto con ⋯ e scegli i negozi.</div>`
        : `<div class="empty-note">Il catalogo è vuoto. Scrivi un prodotto qui sopra per aggiungerlo.</div>`;
    box.innerHTML = html;
}
function refreshShopCounts(){
    const el = $('shopCount');
    if (el) el.textContent = neededIn(activeShop());
    renderShopStores();
}
function toggleNeed(id){
    const it = data.shopItems.find(i => i.id === id);
    if (!it) return;
    it.need = !it.need;
    save(); renderShopList(); refreshShopCounts();
}
function toggleShopCat(id){
    if (ui.collapsed[id]) delete ui.collapsed[id]; else ui.collapsed[id] = true;
    saveUi(); renderShopList();
}
function setShopFilter(f){ ui.shopFilter = f; saveUi(); renderShop($('appContent')); }
function quickAddShop(){
    const inp = $('shopQuery');
    const name = inp ? inp.value.trim() : '';
    if (!name) { if (inp) inp.focus(); return; }
    const existing = data.shopItems.find(i => normName(i.name) === normName(name));
    const sid = activeShop(), shop = getShop(sid);
    if (existing) {
        existing.need = true;
        const added = addShopToItem(existing, sid);
        showToast(added ? `“${existing.name}” da comprare, anche da ${shop.name}` : `“${existing.name}” segnato da comprare`);
    } else {
        let catId = $('shopAddCat') ? $('shopAddCat').value : null;
        if (!getShopCat(catId)) catId = null;
        data.shopItems.push({ id:uid(), catId, name:name.charAt(0).toUpperCase() + name.slice(1), need:true, qty:'',
            shops:(sid && sid !== mainShopId()) ? [sid] : [] });
        if (catId) delete ui.collapsed[catId];
        showToast(`“${name}” aggiunto`);
    }
    inp.value = '';
    save(); renderShopList(); refreshShopCounts();
}
function clearShopping(){
    const sid = activeShop(), shop = getShop(sid);
    const list = data.shopItems.filter(i => i.need && itemInShop(i, sid));
    const n = list.length;
    if (!n) { showToast('Non c\'è niente da azzerare'); return; }
    const others = data.shopItems.filter(i => i.need).length - n;
    const msg = `Tolgo la spunta e la quantità da ${n} ${n === 1 ? 'prodotto' : 'prodotti'}${shop ? ` di ${shop.name}` : ''}.`
        + (others ? ` Gli altri ${others} restano in lista.` : '') + ` Il catalogo resta com'è.`;
    confirmDialog({ title:'Spesa fatta?', msg, ok:'Azzera', danger:false }, () => {
        const before = list.map(i => ({ id:i.id, qty:i.qty }));
        const bought = list.map(i => ({ name:i.name, qty:i.qty, catId:i.catId }));
        list.forEach(i => { i.need = false; i.qty = ''; });
        save(); render();
        if (tabOn('fridge')) setTimeout(() => openToFridge(bought), 250);
        showToast('Lista azzerata', { label:'Annulla', fn:() => {
            before.forEach(b => { const it = data.shopItems.find(i => i.id === b.id); if (it) { it.need = true; it.qty = b.qty; } });
            save(); render();
        } });
    });
}

// ── Modifica prodotto ───────────────────────────────────────────────────────
let editingItemId = null;
function openShopItem(id){
    const it = data.shopItems.find(i => i.id === id);
    if (!it) return;
    editingItemId = id;
    $('siName').value = it.name;
    $('siQty').value = it.qty;
    $('siNeed').checked = it.need;
    $('siCat').innerHTML = sortedShopCats().map(c => `<option value="${escHtml(c.id)}"${c.id === it.catId ? ' selected' : ''}>${escHtml(c.name)}</option>`).join('')
        + (getShopCat(it.catId) ? '' : `<option value="" selected>Altro (senza reparto)</option>`);
    formShops = (it.shops || []).filter(id => getShop(id));
    renderItemShops();
    openModal('modalShopItem');
}
let formShops = [];
function renderItemShops(){
    const main = getShop(mainShopId());
    $('siShops').innerHTML = shopsList().map(x => `<button type="button" class="chip store-pick${formShops.includes(x.id) ? ' on' : ''}" style="--sc:${escHtml(x.color)}" onclick="toggleItemShop(${jsArg(x.id)})"><i class="store-dot"></i>${escHtml(x.name)}</button>`).join('')
        || `<span class="hint" style="color:var(--text-dim);">Nessun negozio: aggiungili da “Gestisci negozi”.</span>`;
    $('siShopsHint').textContent = formShops.length ? (formShops.length > 1 ? 'Compare nella lista di ognuno: quando lo compri in uno, sparisce da tutti.' : '')
        : (main ? `Nessuno scelto: si compra da ${main.name}, il negozio principale.` : '');
}
function toggleItemShop(id){
    formShops = formShops.includes(id) ? formShops.filter(x => x !== id) : [...formShops, id];
    renderItemShops();
}
function saveShopItem(){
    const it = data.shopItems.find(i => i.id === editingItemId);
    if (!it) { closeModal('modalShopItem'); return; }
    const name = $('siName').value.trim();
    if (!name) { showToast('⚠ Il nome non può essere vuoto'); return; }
    const dup = data.shopItems.find(i => i.id !== it.id && normName(i.name) === normName(name));
    if (dup) { showToast(`⚠ “${dup.name}” esiste già`); return; }
    const qty = $('siQty').value.trim();
    // Scrivere (o cambiare) una quantità significa che il prodotto serve
    it.need = $('siNeed').checked || (!!qty && qty !== it.qty);
    it.name = name;
    it.qty = qty;
    it.catId = $('siCat').value || null;
    // Solo il principale scelto equivale a nessuna scelta
    const main = mainShopId();
    it.shops = shopsList().map(x => x.id).filter(id => formShops.includes(id));
    if (it.shops.length === 1 && it.shops[0] === main) it.shops = [];
    save(); closeModal('modalShopItem'); render();
}
function deleteShopItem(){
    const it = data.shopItems.find(i => i.id === editingItemId);
    if (!it) return;
    confirmDialog({ title:'Eliminare?', msg:`“${it.name}” sparisce dal catalogo.` }, () => {
        data.shopItems = data.shopItems.filter(i => i.id !== it.id);
        save(); closeModal('modalShopItem'); render();
    });
}

// ── Gestione reparti ────────────────────────────────────────────────────────
function openShopCatsModal(){ renderShopCatsBody(); openModal('modalShopCats'); }
function renderShopCatsBody(){
    const cats = sortedShopCats();
    $('shopCatsBody').innerHTML = cats.map((c, i) => {
        const a = jsArg(c.id), n = data.shopItems.filter(x => x.catId === c.id).length;
        return `<div class="mg-cat"><div class="mg-row">
            <input type="text" value="${escHtml(c.name)}" maxlength="40" onchange="renameShopCat(${a},this.value)" aria-label="Nome reparto">
            <span style="font-size:.7rem;color:var(--text-dim);min-width:22px;text-align:right;">${n}</span>
            <button class="mg-btn" onclick="moveShopCat(${a},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Sposta su">▲</button>
            <button class="mg-btn" onclick="moveShopCat(${a},1)" ${i === cats.length - 1 ? 'disabled' : ''} aria-label="Sposta giù">▼</button>
            <button class="mg-btn danger" onclick="deleteShopCat(${a})" aria-label="Elimina">✕</button>
        </div></div>`;
    }).join('') + `<div class="mg-row" style="margin-top:14px;">
        <input type="text" id="newShopCat" placeholder="Nuovo reparto" maxlength="40" onkeydown="if(event.key==='Enter'){event.preventDefault();addShopCat();}">
        <button class="add-btn" onclick="addShopCat()">Aggiungi</button></div>`;
}
function shopCatsChanged(){ save(); renderShopCatsBody(); _pendingRender = true; }
function addShopCat(){
    const name = $('newShopCat').value.trim();
    if (!name) return;
    const maxO = data.shopCats.reduce((m, c) => Math.max(m, c.order), -1);
    data.shopCats.push({ id:uid(), name, order:maxO + 1 });
    shopCatsChanged();
}
function renameShopCat(id, v){
    const c = getShopCat(id); v = String(v).trim();
    if (!c || !v) return;
    c.name = v; save(); _pendingRender = true;
}
function moveShopCat(id, dir){
    const cats = sortedShopCats(), i = cats.findIndex(c => c.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= cats.length) return;
    [cats[i], cats[j]] = [cats[j], cats[i]];
    cats.forEach((c, k) => { if (c.order !== k) c.order = k; });
    shopCatsChanged();
}
function deleteShopCat(id){
    const c = getShopCat(id);
    if (!c) return;
    const n = data.shopItems.filter(i => i.catId === id).length;
    confirmDialog({ title:'Eliminare?', msg:`Il reparto “${c.name}” verrà eliminato${n ? ` insieme ai suoi ${n} prodotti` : ''}.` }, () => {
        data.shopItems = data.shopItems.filter(i => i.catId !== id);
        data.shopCats = data.shopCats.filter(x => x.id !== id);
        if (ui.lastShopCat === id) { ui.lastShopCat = null; saveUi(); }
        shopCatsChanged();
    });
}

// ── Gestione negozi ─────────────────────────────────────────────────────────
function openShopsModal(){ renderShopsBody(); openModal('modalShops'); }
function renderShopsBody(){
    const list = shopsList(), main = mainShopId();
    $('shopsBody').innerHTML = list.map((x, i) => {
        const a = jsArg(x.id), n = data.shopItems.filter(it => (it.shops || []).includes(x.id)).length;
        const isMain = x.id === main;
        return `<div class="mg-cat"><div class="mg-row">
            <button class="mg-swatch" style="background:${escHtml(x.color)}" onclick="cycleShopColor(${a})" aria-label="Cambia colore"></button>
            <input type="text" value="${escHtml(x.name)}" maxlength="40" onchange="renameShop(${a},this.value)" aria-label="Nome negozio">
            <button class="mg-btn star${isMain ? ' on' : ''}" onclick="setMainShop(${a})" aria-label="${isMain ? 'Negozio principale' : 'Rendi principale'}" title="${isMain ? 'Negozio principale' : 'Rendi principale'}">${isMain ? '★' : '☆'}</button>
            <button class="mg-btn" onclick="moveShop(${a},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Sposta su">▲</button>
            <button class="mg-btn" onclick="moveShop(${a},1)" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Sposta giù">▼</button>
            <button class="mg-btn danger" onclick="deleteShop(${a})" aria-label="Elimina">✕</button>
        </div><div class="mg-note">${isMain ? 'Principale: qui finisce tutto ciò che non ha un negozio scelto' : n ? `${n} ${n === 1 ? 'prodotto' : 'prodotti'}` : 'Ancora nessun prodotto'}</div></div>`;
    }).join('') + `<div class="mg-row" style="margin-top:14px;">
        <input type="text" id="newShop" placeholder="Nuovo negozio (es. Tiger, Ikea, mercato)" maxlength="40" onkeydown="if(event.key==='Enter'){event.preventDefault();addShop();}">
        <button class="add-btn" onclick="addShop()">Aggiungi</button></div>`;
}
function shopsChanged(){ save(); renderShopsBody(); _pendingRender = true; }
function addShop(){
    const inp = $('newShop'), name = inp.value.trim();
    if (!name) return;
    const st = settings();
    if (st.shops.some(x => normName(x.name) === normName(name))) { showToast(`⚠ “${name}” esiste già`); return; }
    const maxO = st.shops.reduce((m, x) => Math.max(m, x.order), -1);
    st.shops.push({ id:uid(), name, color:CAT_COLORS[st.shops.length % CAT_COLORS.length], order:maxO + 1 });
    if (!getShop(st.mainShop)) st.mainShop = st.shops[0].id;
    shopsChanged();
    const again = $('newShop'); if (again) again.focus();
}
function renameShop(id, v){ const x = getShop(id); v = String(v).trim(); if (x && v) { x.name = v.slice(0, 40); save(); _pendingRender = true; } }
function cycleShopColor(id){
    const x = getShop(id);
    if (!x) return;
    x.color = CAT_COLORS[(CAT_COLORS.indexOf(x.color) + 1) % CAT_COLORS.length];
    shopsChanged();
}
function moveShop(id, dir){
    const list = shopsList(), i = list.findIndex(x => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((x, k) => { x.order = k; });
    shopsChanged();
}
function setMainShop(id){
    const st = settings(), old = mainShopId();
    if (!getShop(id) || id === old) return;
    // I prodotti che non avevano un negozio scelto restano dove si compravano
    const keep = data.shopItems.filter(it => !(it.shops || []).some(s => getShop(s)));
    confirmDialog({ title:'Cambiare il principale?', danger:false, ok:'Cambia',
        msg:`Da ora i prodotti nuovi senza negozio finiscono in “${getShop(id).name}”.` + (old && keep.length ? ` I ${keep.length} prodotti che si compravano in “${getShop(old).name}” restano lì.` : '') }, () => {
        if (old) keep.forEach(it => { it.shops = [old]; });
        st.mainShop = id;
        data.shopItems.forEach(it => { if (it.shops && it.shops.length === 1 && it.shops[0] === id) it.shops = []; });
        shopsChanged();
    });
}
function deleteShop(id){
    const st = settings(), x = getShop(id);
    if (!x) return;
    const only = data.shopItems.filter(it => { const s = (it.shops || []).filter(getShop); return s.length === 1 && s[0] === id; }).length;
    const isMain = id === mainShopId();
    const rest = shopsList().filter(y => y.id !== id);
    const nextMain = isMain ? (rest[0] || null) : getShop(mainShopId());
    let msg = `Il negozio “${x.name}” verrà eliminato. I prodotti restano nel catalogo.`;
    if (only && nextMain) msg += ` ${only === 1 ? 'Il prodotto che si comprava solo lì passa' : `I ${only} prodotti che si compravano solo lì passano`} a “${nextMain.name}”.`;
    if (isMain && nextMain) msg += ` Il nuovo principale sarà “${nextMain.name}”: lì finiranno anche i prodotti senza un negozio scelto.`;
    confirmDialog({ title:'Eliminare?', msg }, () => {
        data.shopItems.forEach(it => { if (it.shops && it.shops.includes(id)) it.shops = it.shops.filter(s => s !== id); });
        st.shops = st.shops.filter(y => y.id !== id);
        if (isMain) {
            st.mainShop = nextMain ? nextMain.id : null;
            if (nextMain) data.shopItems.forEach(it => { if (it.shops && it.shops.length === 1 && it.shops[0] === nextMain.id) it.shops = []; });
        }
        if (ui.shopId === id) { ui.shopId = null; saveUi(); }
        shopsChanged();
    });
}

// ═══════════════════════════════════════════════════════════════════════════
//  LISTA DA WHATSAPP: incolla o condividi un messaggio, l'app trova i prodotti
// ═══════════════════════════════════════════════════════════════════════════
const QTY_UNIT = 'kg|g|gr|grammi|hg|etti|etto|l|lt|litri|litro|ml|cl|pz|pezzi|pezzo|conf|confezioni|confezione|pacchi|pacco|pacchetti|pacchetto|bottiglie|bottiglia|vasetti|vasetto|vasi|vaso|scatole|scatola|scatolette|scatoletta|buste|busta|vaschette|vaschetta|rotoli|rotolo|barattoli|barattolo|dozzina|dozzine|cespi|cespo|mazzi|mazzo|fette|tubetti|tubetto|flaconi|flacone|lattine|lattina|brick';
const NUM_WORDS = { un:1, uno:1, una:1, due:2, tre:3, quattro:4, cinque:5, sei:6, sette:7, otto:8, nove:9, dieci:10, dodici:12, mezzo:'½', mezza:'½' };
const NUM_RE = '(\\d+(?:[.,]\\d+)?|un[oa]?|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|mezz[oa])';
const RE_QTY_HEAD = new RegExp('^' + NUM_RE + '\\s*(' + QTY_UNIT + ')?\\.?\\s+(?:di\\s+|d[\'’]\\s*)?(.+)$', 'i');
const RE_QTY_TAIL = new RegExp('^(.+?)\\s+(?:x\\s*)?(\\d+(?:[.,]\\d+)?)\\s*(' + QTY_UNIT + ')?\\.?$', 'i');
const RE_LEAD = /^(ciao|ehi|hey|allora|poi|anche|inoltre|e|ah|ok|per favore|perfavore|per piacere|mi raccomando|quando passi|se passi|puoi prendere|puoi comprare|potresti prendere|potresti comprare|mi prendi|mi compri|ci prendi|prendi|prendere|compra|comprare|compri|ricordati|ricorda|ci serve|ci servono|mi serve|mi servono|serve|servono|manca|mancano|è finito|è finita|sono finiti|sono finite|finito|finita|lista( della spesa)?|spesa|da comprare|anche)\b[\s:,!.\-]*/i;
// Articoli: le parole intere vogliono uno spazio dopo ("i" non deve mangiarsi l'inizio di "insalata")
const RE_ARTICLE = /^(?:(?:un po['’]? di|un po['’]?|il|lo|la|i|gli|le|del|dello|della|dei|degli|delle|qualche|uno|una|un)\s+|(?:l|dell|un|nell|all)['’]\s*)/i;
const IMPORT_STOP = new Set(['grazie','grazie mille','ciao','baci','bacio','bacioni','un bacio','ok','okay','va bene','si','sì','no','tutto','tutto qui','basta','niente altro','nientaltro','nient altro',
    'a dopo','dopo','a stasera','stasera','oggi','domani','tvb','grz','pls','per favore','ecc','eccetera','etc','amore','tesoro','cara','caro','mamma','papa','papà']);

function parseShoppingText(text){
    const out = [], seen = new Set();
    String(text || '').replace(/\r/g, '').split('\n').forEach(line => {
        line = line
            .replace(/^\s*\[[^\]]{4,40}\]\s*[^:]{1,40}:\s*/, '')                                  // [01/11/26, 10:32] Mamma:
            .replace(/^\s*\d{1,2}[/.]\d{1,2}[/.]\d{2,4},?\s+\d{1,2}[:.]\d{2}\s*-\s*[^:]{1,40}:\s*/, '') // 01/11/26, 10:32 - Mamma:
            .replace(/https?:\/\/\S+/g, ' ')
            .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ');
        line.split(/[,;•·|!?]|\.\s+|\s+e\s+|\s+ed\s+|\s+\+\s+|\s+poi\s+|\s+anche\s+/i).forEach(part => {
            let s = part.replace(/^[\s\-–—*▢☐☑✔✓>_~"“”]+/, '').replace(/^\d+[.)]\s+/, '').replace(/[*_~"“”]/g, '').trim();
            for (let k = 0; k < 4; k++) { const t = s.replace(RE_LEAD, ''); if (t === s) break; s = t.trim(); }
            s = s.replace(/\s*(per favore|perfavore|grazie|pls|please|ecc\.?|eccetera)\s*$/i, '').replace(/[\s.!?…:]+$/, '').trim();
            // frasi lunghe (domande, saluti) non sono prodotti
            if (!s || IMPORT_STOP.has(normName(s)) || s.length < 2 || s.length > 60 || s.split(/\s+/).length > 6) return;
            let qty = '', name = s, m;
            if ((m = s.match(/^(.+?)\s*\(([^)]{1,25})\)$/))) { name = m[1]; qty = m[2]; }
            else if ((m = s.match(RE_QTY_HEAD))) {
                const w = normName(m[1]), num = NUM_WORDS[w] !== undefined ? NUM_WORDS[w] : m[1];
                if (m[2] || /\d/.test(m[1]) || (typeof num === 'number' && num > 1)) { qty = `${num}${m[2] ? ' ' + m[2].toLowerCase() : ''}`; name = m[3]; }
                // "una mozzarella", "un po' di zucchero": niente quantità, l'articolo lo toglie RE_ARTICLE
            } else if ((m = s.match(RE_QTY_TAIL))) { name = m[1]; qty = `${m[2]}${m[3] ? ' ' + m[3].toLowerCase() : ''}`; }
            name = name.replace(RE_ARTICLE, '').replace(/^(di|da)\s+/i, '').trim();
            if (!name || name.length < 2 || IMPORT_STOP.has(normName(name))) return;
            name = name.charAt(0).toUpperCase() + name.slice(1);
            const key = normName(name);
            if (seen.has(key)) return;
            seen.add(key);
            out.push({ name, qty:qty.trim() });
        });
    });
    return out;
}
// Trova il prodotto nel catalogo anche al singolare/plurale (mela → Mele, uovo → Uova)
function stemWord(w){ return w.replace(/(che|ghe|chi|ghi)$/, m => m.charAt(0)).replace(/[aeio]$/, ''); }
function stemName(s){ return stemWord(normName(s).replace(/[^a-z0-9 ]/g, '')); }
// Chiave per parole: "Detersivo per lavatrice" e "detersivo lavatrice" sono lo stesso prodotto
const MATCH_SKIP = new Set(['per','di','da','del','della','dei','delle','al','alla','ai','alle','il','lo','la','i','gli','le','e','in','con','a','d','l']);
function wordKey(s){ return normName(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !MATCH_SKIP.has(w)).map(stemWord).join(' '); }
function findCatalogItem(name){
    const n = normName(name);
    const exact = data.shopItems.find(i => normName(i.name) === n);
    if (exact) return exact;
    const st = stemName(name);
    const byStem = st.length >= 3 ? data.shopItems.find(i => stemName(i.name) === st) : null;
    if (byStem) return byStem;
    const wk = wordKey(name);
    return wk.length >= 3 ? data.shopItems.find(i => wordKey(i.name) === wk) || null : null;
}

let imp = null;
async function openImport(prefill){
    imp = { step:'paste', text:prefill || '', rows:[], shop:activeShop() || mainShopId(), from:prefill ? 'share' : 'paste' };
    if (prefill) { buildImportRows(); if (!imp.rows.length) imp.step = 'paste'; }
    else if (navigator.clipboard && navigator.clipboard.readText) {
        try { const t = await navigator.clipboard.readText(); if (t && t.trim().length < 4000) imp.text = t.trim(); } catch (_) {}
    }
    renderImport();
    openModal('modalImport');
}
function buildImportRows(){
    imp.rows = parseShoppingText(imp.text).map(r => {
        const it = findCatalogItem(r.name);
        return { name:it ? it.name : r.name, qty:r.qty, itemId:it ? it.id : null, catId:it ? it.catId : null, on:true };
    });
    imp.step = 'review';
}
function readImport(){
    const ta = $('impText');
    imp.text = ta ? ta.value : imp.text;
    buildImportRows();
    if (!imp.rows.length) { imp.step = 'paste'; showToast('⚠ Non ho trovato prodotti: uno per riga o separati da virgole'); }
    renderImport();
}
function renderImport(){
    const box = $('importBody');
    if (imp.step === 'paste') {
        box.innerHTML = `<div class="modal-title">Incolla una lista</div>
            <p class="confirm-msg">Su WhatsApp tieni premuto il messaggio, tocca <b>Copia</b> e incollalo qui. Vanno bene anche più messaggi insieme: tolgo io data e nome di chi scrive.</p>
            <textarea id="impText" class="imp-text" placeholder="Es. latte, 6 uova, pane e detersivo per la lavatrice">${escHtml(imp.text)}</textarea>
            <div class="modal-btns">
                <button class="btn btn-primary" onclick="readImport()">Trova i prodotti</button>
                <button class="btn btn-secondary" onclick="closeModal('modalImport')">Annulla</button>
            </div>
            <p class="e-hint">Puoi anche <b>condividere</b> il messaggio direttamente a Casa Hub dal menu di WhatsApp, se hai installato l’app sul telefono.</p>`;
        return;
    }
    const cats = sortedShopCats(), n = imp.rows.filter(r => r.on).length;
    const cnt = `${imp.rows.length} ${imp.rows.length === 1 ? 'prodotto' : 'prodotti'}`;
    box.innerHTML = `<div class="modal-title">${imp.from === 'share' ? `${cnt} dal messaggio` : `Ho trovato ${cnt}`}</div>
        <p class="confirm-msg">Controlla i nomi e togli la spunta a ciò che non serve. I prodotti nuovi entrano nel catalogo.</p>
        <div class="imp-list">${imp.rows.map((r, i) => {
            const it = r.itemId ? data.shopItems.find(x => x.id === r.itemId) : null;
            const cat = it ? getShopCat(it.catId) : null;
            return `<div class="imp-row${r.on ? ' on' : ''}">
                <button class="shop-box" onclick="imp.rows[${i}].on=!imp.rows[${i}].on;renderImport()" aria-label="Includi"></button>
                <div class="imp-main">
                    <div class="imp-fields">
                        <input type="text" value="${escHtml(r.name)}" maxlength="80" aria-label="Nome" onchange="importRename(${i},this.value)">
                        <input type="text" class="imp-qty" value="${escHtml(r.qty)}" maxlength="40" placeholder="Quantità" aria-label="Quantità" onchange="imp.rows[${i}].qty=this.value.trim()">
                    </div>
                    ${it ? `<div class="imp-note">${it.need ? 'già in lista' : 'nel catalogo'}${cat ? `, ${escHtml(cat.name)}` : ''}</div>`
                        : `<select class="imp-cat" aria-label="Reparto" onchange="imp.rows[${i}].catId=this.value||null">
                            <option value="">Nuovo: scegli il reparto</option>
                            ${cats.map(c => `<option value="${escHtml(c.id)}"${c.id === r.catId ? ' selected' : ''}>${escHtml(c.name)}</option>`).join('')}
                        </select>`}
                </div></div>`;
        }).join('')}</div>
        ${shopsList().length > 1 ? `<div class="field-label">Da comprare in</div>
            <div class="chip-row">${shopsList().map(x => `<button type="button" class="chip store-pick${imp.shop === x.id ? ' on' : ''}" style="--sc:${escHtml(x.color)}" onclick="imp.shop=${jsArg(x.id)};renderImport()"><i class="store-dot"></i>${escHtml(x.name)}</button>`).join('')}</div>` : ''}
        <div class="modal-btns">
            <button class="btn btn-primary" onclick="saveImport()" ${n ? '' : 'disabled'}>Aggiungi alla lista (${n})</button>
            <button class="btn btn-secondary" onclick="imp.step='paste';renderImport()">Modifica il testo</button>
        </div>`;
}
function importRename(i, v){
    const r = imp.rows[i]; v = String(v).trim();
    if (!r || !v) return;
    const it = findCatalogItem(v);
    r.name = it ? it.name : v.charAt(0).toUpperCase() + v.slice(1);
    const was = r.itemId;
    r.itemId = it ? it.id : null;
    if (it) r.catId = it.catId;
    if (was !== r.itemId) renderImport();
}
function saveImport(){
    const rows = imp.rows.filter(r => r.on);
    if (!rows.length) return;
    const sid = getShop(imp.shop) ? imp.shop : null, main = mainShopId();
    let added = 0, marked = 0;
    rows.forEach(r => {
        let it = r.itemId ? data.shopItems.find(x => x.id === r.itemId) : findCatalogItem(r.name);
        if (it) { it.need = true; if (r.qty) it.qty = r.qty; addShopToItem(it, sid); marked++; }
        else {
            data.shopItems.push({ id:uid(), catId:getShopCat(r.catId) ? r.catId : null, name:r.name, need:true, qty:r.qty || '',
                shops:(sid && sid !== main) ? [sid] : [] });
            added++;
        }
    });
    save(); closeModal('modalImport');
    ui.section = 'shop'; ui.shopFilter = 'need'; saveUi(); render();
    showToast(`${rows.length} ${rows.length === 1 ? 'prodotto' : 'prodotti'} in lista` + (added ? `, ${added} ${added === 1 ? 'nuovo' : 'nuovi'}` : ''));
}

// ── Stampa / PDF ────────────────────────────────────────────────────────────
function listTitleDate(){
    const d = new Date();
    return `${DOW_FULL[d.getDay()]} ${d.getDate()} ${MONTHS_IT[d.getMonth()].toLowerCase()} ${d.getFullYear()}`;
}
function countNeeded(sections){ return sections.reduce((n, s) => n + s.items.length, 0); }
function printShopping(){
    const sections = neededSections();
    if (!sections.length) { showToast('⚠ Spunta almeno un prodotto'); return; }
    const n = countNeeded(sections);
    $('printArea').innerHTML = `
        <div class="p-title">${escHtml(listTitle())}</div>
        <div class="p-meta">${escHtml(listTitleDate())}, ${n} ${n === 1 ? 'prodotto' : 'prodotti'}</div>
        <div class="p-cols">${sections.map(s => `<div class="p-sec"><h2>${escHtml(s.name)}</h2><ul>
            ${s.items.map(i => `<li><span>${escHtml(i.name)}${i.qty ? ` <i>(${escHtml(i.qty)})</i>` : ''}${i.where ? ` <i>→ ${escHtml(i.where)}</i>` : ''}</span></li>`).join('')}
        </ul></div>`).join('')}</div>`;
    // piccolo ritardo: lascia al browser il tempo di impaginare l'area di stampa
    setTimeout(() => window.print(), 80);
}

// ── Invia come messaggio (WhatsApp o altre app) ─────────────────────────────
function shoppingText(sections){
    const d = new Date();
    let txt = `🛒 *${listTitle()}* (${DOW_SHORT[d.getDay()].toLowerCase()} ${d.getDate()}/${d.getMonth() + 1})\n`;
    sections.forEach(s => {
        txt += `\n*${s.name}*\n` + s.items.map(i => `▢ ${itemLabel(i)}`).join('\n') + '\n';
    });
    return txt.trim();
}
function openWhatsApp(text){
    // niente 'noopener' tra le opzioni: farebbe restituire sempre null a window.open
    const w = window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
    if (w) { try { w.opener = null; } catch (_) {} }
    else copyText(text, 'Testo copiato: incollalo su WhatsApp');
}
function copyText(text, okMsg){
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(okMsg), () => showToast('⚠ Copia non riuscita'));
    } else showToast('⚠ Copia non disponibile su questo browser');
}
function shareShopping(){
    const sections = neededSections();
    if (!sections.length) { showToast('⚠ Spunta almeno un prodotto'); return; }
    const text = shoppingText(sections);
    // Sul telefono si apre il pannello di condivisione (WhatsApp, Telegram, email…)
    if (navigator.share) {
        navigator.share({ title:listTitle(), text }).catch(err => { if (err && err.name !== 'AbortError') openWhatsApp(text); });
    } else openWhatsApp(text);
}

// ── Google Doc (tramite lo stesso Apps Script della sync) ──────────────────
let lastDocUrl = '', docBusy = false;
async function createShoppingDoc(){
    const sections = neededSections();
    if (!sections.length) { showToast('⚠ Spunta almeno un prodotto'); return; }
    if (!syncUrl) { showToast('Collega prima lo script Google'); openSyncModal(); return; }
    if (!navigator.onLine) { showToast('⚠ Sei offline: usa Stampa / PDF o Invia'); return; }
    if (docBusy) return;
    docBusy = true;
    const btn = $('docBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Creo…'; }
    const d = new Date();
    const payload = {
        kind:'doc',
        title:`${getShop(activeShop()) ? 'Spesa ' + getShop(activeShop()).name : 'Lista spesa'} ${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`,
        subtitle:`${listTitleDate()}, ${countNeeded(sections)} prodotti`,
        sections:sections.map(s => ({ name:s.name, items:s.items.map(itemLabel) })),
    };
    try {
        const res = await fetch(`${syncUrl}?action=doc`, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body:JSON.stringify(payload) });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        let j = null;
        try { j = await res.json(); } catch (_) { throw new Error('risposta non valida'); }
        if (!j || !j.ok || !j.url) throw new Error((j && j.error) || 'documento non creato (script aggiornato?)');
        lastDocUrl = j.url;
        $('docBody').innerHTML = `
            <div class="modal-title">Documento pronto</div>
            <p class="confirm-msg">È nel tuo Google Drive, nella cartella “Casa Hub - Liste spesa”. Le liste più vecchie di 60 giorni finiscono nel cestino da sole.</p>
            <a class="btn btn-primary" href="${escHtml(j.url)}" target="_blank" rel="noopener">Apri e stampa</a>
            <button class="btn btn-secondary" onclick="shareDocLink()">Invia il link</button>
            <button class="btn btn-secondary" onclick="closeModal('modalDoc')">Chiudi</button>`;
        openModal('modalDoc');
    } catch (e) {
        showToast('⚠ Google Doc: ' + (e.message || 'errore'));
    } finally {
        docBusy = false;
        const b = $('docBtn');
        if (b) { b.disabled = false; b.textContent = 'Google Doc'; }
    }
}
function shareDocLink(){
    if (!lastDocUrl) return;
    if (navigator.share) {
        navigator.share({ title:'Lista della spesa', url:lastDocUrl }).catch(err => { if (err && err.name !== 'AbortError') openWhatsApp(lastDocUrl); });
    } else openWhatsApp('Lista della spesa: ' + lastDocUrl);
}

// ═══════════════════════════════════════════════════════════════════════════
//  SYNC, BACKUP, SCRIPT
// ═══════════════════════════════════════════════════════════════════════════
const APPS_SCRIPT_CODE = `// Casa Hub — Apps Script v3 (sync + liste della spesa in Google Docs + foto delle stanze + promemoria scadenze)
// Dopo averlo incollato: scegli la funzione "autorizza" in alto e premi Esegui una volta.
// Crealo da un Foglio Google tutto suo: Estensioni → Apps Script.
const SHEET_NAME = 'CasaHub';
const CHUNK = 45000;
const FOLDER_NAME = 'Casa Hub - Liste spesa';
const KEEP_DAYS = 60; // le liste più vecchie finiscono nel cestino
const PHOTO_FOLDER = 'Casa Hub - Foto';

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'read') return out(readDataText());
  if (e && e.parameter && e.parameter.action === 'imgget') return getImage(e.parameter.id);
  return out(JSON.stringify({ error: 'unknown action' }));
}

function doPost(e) {
  if (e && e.parameter && e.parameter.action === 'doc') return createShoppingDoc(e);
  if (e && e.parameter && e.parameter.action === 'imgput') return putImage(e);
  if (e && e.parameter && e.parameter.action === 'imgdel') return deleteImage(e);
  if (e && e.parameter && e.parameter.action === 'remind') return setReminder(e);
  if (e && e.parameter && e.parameter.action === 'remindtest') return testReminder();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = e.postData.contents;
    const obj = JSON.parse(body);
    // protezione: scrive solo dati di Casa Hub, mai una richiesta di documento
    if (!obj || obj.kind || !Array.isArray(obj.tasks)) throw new Error('dati non validi');
    const sheet = getSheet();
    const rows = [];
    for (let i = 0; i < body.length; i += CHUNK) rows.push(['~' + body.substring(i, i + CHUNK)]);
    sheet.clearContents();
    const range = sheet.getRange(1, 1, rows.length, 1);
    range.setNumberFormat('@');
    range.setValues(rows);
    return out(JSON.stringify({ ok: true, chunks: rows.length }));
  } catch (err) {
    return out(JSON.stringify({ error: String(err && err.message || err) }));
  } finally {
    lock.releaseLock();
  }
}

function createShoppingDoc(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    const doc = DocumentApp.create(p.title || 'Lista della spesa');
    const body = doc.getBody();
    body.setMarginTop(40).setMarginBottom(40).setMarginLeft(50).setMarginRight(50);
    const first = body.getParagraphs()[0];
    first.setText(p.title || 'Lista della spesa');
    first.setHeading(DocumentApp.ParagraphHeading.TITLE);
    if (p.subtitle) body.appendParagraph(p.subtitle).setHeading(DocumentApp.ParagraphHeading.SUBTITLE);
    (p.sections || []).forEach(function (s) {
      body.appendParagraph(String(s.name)).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      (s.items || []).forEach(function (it) {
        body.appendParagraph('☐  ' + it).setHeading(DocumentApp.ParagraphHeading.NORMAL).setSpacingBefore(0).setSpacingAfter(2);
      });
    });
    doc.saveAndClose();
    const file = DriveApp.getFileById(doc.getId());
    try { file.moveTo(getFolder()); } catch (err) {}
    // chi riceve il link (es. su WhatsApp) può aprirlo senza chiedere l'accesso
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) {}
    cleanupOldLists();
    return out(JSON.stringify({ ok: true, url: doc.getUrl(), id: doc.getId() }));
  } catch (err) {
    return out(JSON.stringify({ error: String(err && err.message || err) }));
  }
}

function getFolder() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function cleanupOldLists() {
  try {
    const limit = Date.now() - KEEP_DAYS * 864e5;
    const files = getFolder().getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (f.getDateCreated().getTime() < limit) f.setTrashed(true);
    }
  } catch (err) {}
}

// ── Foto delle stanze: file JPEG nella cartella "Casa Hub - Foto" del tuo Drive ──
function getPhotoFolder() {
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
}

// sicurezza: lo script legge o cancella SOLO file che stanno nella cartella delle foto
function photoFile(id) {
  const f = DriveApp.getFileById(String(id));
  const folderId = getPhotoFolder().getId();
  const parents = f.getParents();
  while (parents.hasNext()) if (parents.next().getId() === folderId) return f;
  throw new Error('file non consentito');
}

function putImage(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    if (!p || p.kind !== 'img' || !p.data) throw new Error('immagine mancante');
    const blob = Utilities.newBlob(Utilities.base64Decode(p.data), p.mime || 'image/jpeg', String(p.id || 'foto') + '.jpg');
    const f = getPhotoFolder().createFile(blob);
    return out(JSON.stringify({ ok: true, fileId: f.getId() }));
  } catch (err) {
    return out(JSON.stringify({ error: String(err && err.message || err) }));
  }
}

function getImage(id) {
  try {
    const b = photoFile(id).getBlob();
    return out(JSON.stringify({ ok: true, mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) }));
  } catch (err) {
    return out(JSON.stringify({ error: String(err && err.message || err) }));
  }
}

function deleteImage(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    photoFile(p.fileId).setTrashed(true);
    return out(JSON.stringify({ ok: true }));
  } catch (err) {
    return out(JSON.stringify({ error: String(err && err.message || err) }));
  }
}

function readDataText() {
  const sheet = getSheet();
  const last = sheet.getLastRow();
  if (last < 1) return '{}';
  return sheet.getRange(1, 1, last, 1).getValues()
    .map(function (r) { const v = String(r[0]); return v.charAt(0) === '~' ? v.slice(1) : v; })
    .join('') || '{}';
}

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

function out(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}

// ── Promemoria delle scadenze del frigo ─────────────────────────────────────
const REMIND_CAL = 'Casa Hub';

// Da eseguire UNA volta dall'editor (scegli "autorizza" in alto e premi Esegui):
// concede i permessi per Calendario, email e promemoria automatici.
function autorizza() {
  CalendarApp.getDefaultCalendar();
  ScriptApp.getProjectTriggers();
  MailApp.getRemainingDailyQuota();
  return 'ok';
}

function setReminder(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'dailyFridgeCheck') ScriptApp.deleteTrigger(t);
    });
    if (p.on) {
      const h = Math.max(0, Math.min(23, Number(p.hour) || 8));
      ScriptApp.newTrigger('dailyFridgeCheck').timeBased().everyDays(1).atHour(h).create();
    }
    return out(JSON.stringify({ ok: true, on: !!p.on, tz: Session.getScriptTimeZone() }));
  } catch (err) {
    return out(JSON.stringify({ error: String(err && err.message || err) }));
  }
}

function testReminder() {
  try { return out(JSON.stringify({ ok: true, sent: dailyFridgeCheck(true) })); }
  catch (err) { return out(JSON.stringify({ error: String(err && err.message || err) })); }
}

function isoOf(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function daysBetweenIso(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function fridgeExpiry(x) {
  let e = x.expiry || null;
  if (x.openedAt && x.openDays) {
    const d = new Date(x.openedAt + 'T12:00:00');
    d.setDate(d.getDate() + Number(x.openDays));
    const o = isoOf(d);
    if (!e || o < e) e = o;
  }
  return e;
}

// Gira ogni giorno all'ora scelta. force = prova manuale dall'app.
function dailyFridgeCheck(force) {
  force = force === true;
  const data = JSON.parse(readDataText());
  const st = (data.settings || [])[0] || {};
  if (!st.fridgeRemind && !force) return 0;
  const today = isoOf(new Date());
  const ahead = st.fridgeDays === undefined ? 1 : Number(st.fridgeDays) || 0;
  const items = (data.fridge || []).map(function (x) {
    const e = fridgeExpiry(x);
    return e ? { name: x.name, d: daysBetweenIso(today, e) } : null;
  }).filter(function (x) { return x && x.d <= ahead; })
    .sort(function (a, b) { return a.d - b.d; });
  if (!items.length && !force) return 0;
  const label = function (x) {
    return x.name + ' (' + (x.d < 0 ? 'scaduto' : x.d === 0 ? 'oggi' : x.d === 1 ? 'domani' : 'tra ' + x.d + ' giorni') + ')';
  };
  const title = items.length
    ? 'Da consumare: ' + items.slice(0, 4).map(label).join(', ') + (items.length > 4 ? ' e altro' : '')
    : 'Prova promemoria Casa Hub: niente in scadenza';
  const body = items.length ? items.map(function (x) { return '- ' + label(x); }).join('\\n') : 'Le notifiche funzionano.';
  const ch = st.fridgeChannel || 'calendar';
  if (ch === 'calendar' || ch === 'both') {
    const cals = CalendarApp.getCalendarsByName(REMIND_CAL);
    const cal = cals.length ? cals[0] : CalendarApp.createCalendar(REMIND_CAL);
    // evento tra 15 minuti con avviso 10 minuti prima: la notifica arriva dopo circa 5 minuti
    const start = new Date(Date.now() + 15 * 60000);
    const ev = cal.createEvent(title, start, new Date(start.getTime() + 15 * 60000), { description: body });
    ev.removeAllReminders();
    ev.addPopupReminder(10);
    cal.getEvents(new Date(Date.now() - 90 * 864e5), new Date(Date.now() - 14 * 864e5))
      .forEach(function (x) { x.deleteEvent(); });
  }
  if (ch === 'email' || ch === 'both') {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Casa Hub - ' + title, body + '\\n\\nCasa Hub');
  }
  return items.length;
}`;

let syncUrl = localStorage.getItem(SYNC_KEY) || '', syncInProgress = false, lastSyncAt = 0, _autoSyncTimer = null;

function syncPayloadSig(d){ return JSON.stringify(COLLS.map(c => d[c]).concat([d.deleted])); }
function isDefaultKey(k){ return k.includes(':d_'); }
// Unione PER ELEMENTO: per ogni impegno/categoria/prodotto vince la versione
// modificata più di recente; le eliminazioni viaggiano come "lapidi".
function mergeData(local, remoteRaw){
    const remote = normalizeData(JSON.parse(JSON.stringify(remoteRaw || {})));
    const out = { ...local, deleted:{} };
    const tombs = { ...remote.deleted };
    Object.entries(local.deleted).forEach(([k, ts]) => { tombs[k] = Math.max(ts, tombs[k] || 0); });
    COLLS.forEach(c => {
        const L = new Map(local[c].map(r => [r.id, r]));
        const R = new Map(remote[c].map(r => [r.id, r]));
        const ids = [...L.keys(), ...[...R.keys()].filter(id => !L.has(id))];
        out[c] = [];
        ids.forEach(id => {
            const l = L.get(id), r = R.get(id);
            let pick = !l ? r : !r ? l : ((r._mod || 0) > (l._mod || 0) ? r : l);
            if (c === 'days' && l && r) pick = mergeDay(pick, pick === l ? r : l);
            if (pick && (pick._mod || 0) > (tombs[c + ':' + id] || 0)) out[c].push(pick);
        });
    });
    // Le lapidi scadono dopo 90 giorni, tranne quelle degli elementi predefiniti
    // (altrimenti un dispositivo nuovo li farebbe ricomparire)
    const cutoff = Date.now() - 90 * DAY_MS;
    Object.entries(tombs).forEach(([k, ts]) => {
        const [c, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
        const alive = out[c] && out[c].some(r => r.id === id);
        if (!alive && (ts > cutoff || isDefaultKey(k))) out.deleted[k] = ts;
    });
    out.lastModified = Math.max(local.lastModified || 0, remote.lastModified || 0);
    return { merged: normalizeData(out), remote };
}

// Stesso giorno toccato da due dispositivi (es. check-in sul telefono, impegno fatto
// sul PC): parte dalla versione più recente ma non perde i compiti fatti né il check-in.
function mergeDay(newer, older){
    const m = JSON.parse(JSON.stringify(newer));
    const seen = new Set(m.done.map(e => e.ts + ':' + e.taskId));
    older.done.forEach(e => { if (!seen.has(e.ts + ':' + e.taskId)) m.done.push(e); });
    if (typeof m.spoons !== 'number' && typeof older.spoons === 'number') {
        ['sleep','body','mind','spoons','debt'].forEach(k => { m[k] = older[k]; });
    }
    return m;
}
function getSyncStatus(){ return localStorage.getItem(SYNC_STATUS_KEY) || 'none'; }
function setSyncStatus(s){ localStorage.setItem(SYNC_STATUS_KEY, s); updateSyncBtn(s); }
function updateSyncBtn(status){
    const dot = $('syncDot'), lbl = $('syncLabel');
    if (!dot || !lbl) return;
    dot.className = 'sync-status-dot';
    if (!syncUrl) { lbl.textContent = 'Collega'; return; }
    if (status === 'syncing') lbl.textContent = '… Sync';
    else if (status === 'ok') { lbl.textContent = 'Sync'; dot.classList.add('connected'); }
    else if (status === 'error') { lbl.textContent = 'Sync'; dot.classList.add('error'); }
    else lbl.textContent = 'Sync';
}
function scheduleAutoSync(){
    if (!syncUrl) return;
    clearTimeout(_autoSyncTimer);
    _autoSyncTimer = setTimeout(() => { if (!syncInProgress) doSync(true); }, 20000);
}
async function doSync(silent){
    if (!syncUrl || syncInProgress) return;
    flushDiarySave(); // il testo appena scritto nel diario parte con questa sync
    if (!navigator.onLine) { if (!silent) showToast('⚠ Offline: sync rimandata'); return; }
    syncInProgress = true; setSyncStatus('syncing');
    try {
        const res = await fetch(`${syncUrl}?action=read&t=${Date.now()}`, { method:'GET', cache:'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        let remoteRaw;
        try { remoteRaw = await res.json(); }
        catch (_) { throw new Error('risposta non valida (accesso “Chiunque”?)'); }
        if (remoteRaw && remoteRaw.error) throw new Error(remoteRaw.error);

        const before = syncPayloadSig(data);
        const { merged, remote } = mergeData(data, remoteRaw);
        const changedLocally = syncPayloadSig(merged) !== before;
        data = merged;
        snapshotSigs();   // ciò che arriva dal remoto NON conta come modifica locale
        persist();
        updateBadges();
        if (changedLocally) renderWhenIdle();

        if (syncPayloadSig(merged) !== syncPayloadSig(remote)) {
            const wr = await fetch(syncUrl, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body:JSON.stringify(data) });
            if (!wr.ok) throw new Error('scrittura HTTP ' + wr.status);
            let ack = null;
            try { ack = await wr.json(); } catch (_) {}
            if (!ack || !ack.ok) throw new Error((ack && ack.error) || 'scrittura non confermata');
        }
        lastSyncAt = Date.now();
        setSyncStatus('ok');
        uploadPending();
        if (!silent) showToast(`✓ Sincronizzato alle ${new Date().toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit' })}`);
    } catch (e) {
        setSyncStatus('error');
        if (!silent) showToast('⚠ Errore sync: ' + (e.message || 'controlla l\'URL'));
    } finally {
        syncInProgress = false;
    }
}
function openSyncModal(){
    const urlShort = syncUrl.length > 54 ? syncUrl.substring(0, 54) + '…' : syncUrl;
    $('syncModalBody').innerHTML = (_photoSyncError ? `<div class="sheet-info">${escHtml(_photoSyncError)}</div>` : '') + (syncUrl ? `
        <div class="sync-info-row"><span class="sync-status-dot ${getSyncStatus() === 'error' ? 'error' : 'connected'}"></span><span class="sync-info-text">${escHtml(urlShort)}</span></div>
        <p class="confirm-msg" style="font-size:.78rem;">Collegato. Ogni impegno e ogni prodotto si unisce singolarmente: vince la modifica più recente. Sync automatica 20 secondi dopo ogni modifica, ogni 5 minuti e quando torni nell'app.</p>
        <button class="btn btn-primary" onclick="closeModal('modalSync');doSync(false)">Sincronizza ora</button>
        <div class="modal-btns"><button class="btn btn-secondary" onclick="changeSyncUrl()">Cambia URL</button><button class="btn btn-secondary" onclick="disconnectSync()">Scollega</button></div>` : `
        <p class="confirm-msg" style="font-size:.78rem;">Incolla l'URL dell'Apps Script: serve per sincronizzare telefono e PC e per creare la lista della spesa come Google Doc.</p>
        <input type="text" id="inSyncUrl" placeholder="https://script.google.com/macros/s/…/exec" data-enter="saveSyncUrl">
        <button class="btn btn-primary" onclick="saveSyncUrl()">Collega</button>`) + `
        <div class="field-label" style="margin-top:20px;">Backup</div>
        <div class="modal-btns" style="margin-top:0;">
            <button class="btn btn-secondary" onclick="exportData()">Esporta</button>
            <button class="btn btn-secondary" onclick="$('importFileInput').click()">Importa</button>
        </div>
        <div class="field-label" style="margin-top:20px;">Script Google</div>
        <button class="btn btn-secondary" style="margin-top:0;" onclick="$('scriptBox').classList.toggle('hidden')">Mostra istruzioni e codice</button>
        <div id="scriptBox" class="hidden" style="margin-top:10px;">
            <div class="help"><ol>
                <li>Crea un nuovo Foglio Google (per esempio “Casa Hub”), separato da quello di Study Hub.</li>
                <li>Dal foglio: Estensioni → Apps Script. Cancella il contenuto, incolla il codice qui sotto e salva.</li>
                <li>Esegui il deployment → Nuovo deployment → tipo App web. Esegui come: Me. Chi ha accesso: Chiunque.</li>
                <li>Autorizza (Google chiede accesso a Fogli, Documenti e Drive: servono per sync e liste) e copia l'URL che finisce con /exec.</li>
            </ol><b>Hai già lo script della versione precedente?</b> Incolla il nuovo codice al posto del vecchio, salva, poi Esegui il deployment → Gestisci deployment → ✎ Modifica → Versione: Nuova versione → Esegui il deployment. Autorizza di nuovo se Google lo chiede. L'URL resta lo stesso.</div>
            <button class="btn btn-secondary" style="margin:0 0 8px;" onclick="copyText(APPS_SCRIPT_CODE,'Codice copiato')">Copia il codice</button>
            <textarea readonly onclick="this.select()" class="mono" style="font-size:.62rem;min-height:160px;color:var(--text-dim);">${escHtml(APPS_SCRIPT_CODE)}</textarea>
        </div>
        <button class="btn btn-secondary" style="margin-top:14px;" onclick="closeModal('modalSync')">Chiudi</button>`;
    openModal('modalSync');
}
function changeSyncUrl(){
    $('syncModalBody').innerHTML = `<p class="confirm-msg" style="font-size:.78rem;">Nuovo URL:</p>
        <input type="text" id="inSyncUrl" placeholder="https://script.google.com/macros/s/…/exec" data-enter="saveSyncUrl" value="${escHtml(syncUrl)}">
        <div class="modal-btns"><button class="btn btn-primary" onclick="saveSyncUrl()">Salva</button><button class="btn btn-secondary" onclick="openSyncModal()">Indietro</button></div>`;
}
function saveSyncUrl(){
    const val = $('inSyncUrl').value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(val)) { showToast('⚠ URL non valido (script.google.com)'); return; }
    syncUrl = val; localStorage.setItem(SYNC_KEY, syncUrl);
    closeModal('modalSync'); updateSyncBtn('none'); doSync(false);
}
function disconnectSync(){
    confirmDialog({ title:'Scollegare?', msg:'I dati restano su questo dispositivo, ma smettono di sincronizzarsi.', ok:'Scollega', danger:false }, () => {
        syncUrl = ''; localStorage.removeItem(SYNC_KEY); localStorage.removeItem(SYNC_STATUS_KEY);
        clearTimeout(_autoSyncTimer);
        closeModal('modalSync'); updateSyncBtn('none'); showToast('Scollegato');
    });
}

// ── Backup JSON ─────────────────────────────────────────────────────────────
function exportData(){
    const blob = new Blob([JSON.stringify(data, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `casahub_backup_${todayStr()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('✓ Backup esportato');
}
function handleImport(event){
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const r = new FileReader();
    r.onload = e => {
        let imp;
        try { imp = JSON.parse(e.target.result); if (!imp || !Array.isArray(imp.tasks)) throw 0; }
        catch (_) { showToast('⚠ File non valido'); return; }
        confirmDialog({ title:'Sostituire i dati?', msg:`Il backup contiene ${imp.tasks.length} impegni e ${Array.isArray(imp.shopItems) ? imp.shopItems.length : 0} prodotti e sostituirà tutti i dati attuali, anche sugli altri dispositivi dopo la sync.`, ok:'Importa' }, () => {
            Object.keys(_sig).forEach(k => { _sig[k] = '#'; }); // tutto ciò che arriva conta come modifica
            data = normalizeData(imp);
            save(); closeModal('modalSync'); render(); showToast('✓ Backup importato');
        });
    };
    r.readAsText(file);
}

// ── Eventi globali ──────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        const open = [...document.querySelectorAll('.modal-overlay:not(.hidden)')].pop();
        if (open) closeModal(open.id);
        else if (vw) closeViewer();
        return;
    }
    if (e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.enter) {
        e.preventDefault();
        const fn = window[e.target.dataset.enter];
        if (typeof fn === 'function') fn();
    }
});
document.addEventListener('focusout', flushPendingRender);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
        flushDiarySave();
        if (NATIVE) { clearTimeout(_nativeTimer); try { NATIVE.setState(JSON.stringify(nativeState())); } catch (_) {} }
        return;
    }
    if (_renderDay !== todayStr()) { renderWhenIdle(); setTimeout(maybeCheckin, 300); } // è passata la mezzanotte
    resumeTimerState();
    if (syncUrl && !syncInProgress && Date.now() - lastSyncAt > 60000) doSync(true);
});
window.addEventListener('pagehide', flushDiarySave);
window.addEventListener('online', () => { if (syncUrl) doSync(true); });
window.addEventListener('afterprint', () => { const p = $('printArea'); if (p) p.innerHTML = ''; });

// ── Avvio ───────────────────────────────────────────────────────────────────
function init(){
    if (localStorage.getItem(THEME_KEY) === 'light') document.body.classList.add('light');
    applyThemeIcon();
    // Chiudi i modali toccando lo sfondo (solo se anche il tocco è iniziato sullo sfondo)
    document.querySelectorAll('.modal-overlay').forEach(m => {
        let downOnBackdrop = false;
        m.addEventListener('pointerdown', e => { downOnBackdrop = e.target === m; });
        m.addEventListener('click', e => { if (e.target === m && downOnBackdrop) closeModal(m.id); });
    });
    const shared = readSharedParams();
    render();
    resumeTimerState();
    updateSyncBtn(getSyncStatus());
    if (shared) setTimeout(() => handleShared(shared), 150);
    if (_loadError) showToast('⚠ Dati locali illeggibili: copia salvata, ripristina da sync o backup');
    // Il check-in parte dopo la prima sync, così non lo rifai se l'hai già fatto sull'altro dispositivo
    initViewerGestures();
    if (!ui.tourSeen && !shared) setTimeout(openTour, 300); // primo utilizzo: prima la guida, poi il check-in
    if (syncUrl) setTimeout(async () => { await doSync(true); if (ui.tourSeen) maybeCheckin(); }, 1200);
    else if (ui.tourSeen) setTimeout(maybeCheckin, 400);
    setTimeout(gcPhotos, 8000);
    setInterval(() => {
        if (syncUrl && !syncInProgress && document.visibilityState === 'visible') doSync(true);
        if (_renderDay !== todayStr()) renderWhenIdle();
    }, 5 * 60 * 1000);
    if (NATIVE) {   // app Android: i file sono già dentro l'app, niente service worker
        nativePush();
        setTimeout(window.nativeAction, 700);
        setTimeout(hcAutoImport, 1500);
        if (ui.tourSeen && !appPrefs().asked && notifState() === 'ask') setTimeout(askNotifications, 2500);
    }
    else if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW non registrato:', err));
    }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
