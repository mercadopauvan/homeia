import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const sb = createClient('https://wlsqprslxffddzphpska.supabase.co', 'sb_publishable_l4Rca_NMvvG-H6eG6Xgdxg_rVmZ6YEw', {
  auth: { persistSession: true, autoRefreshToken: true }
});

const $view = document.getElementById('view');
const S = {
  session: null, membro: null, tab: 'inicio', unlocked: false,
  estoque: [], contasMes: null, manut: [], comp: firstOfMonth(new Date()),
  contasTab: 'mes', manutTab: 'ar', manutSel: null, estoqueView: 'lista'
};

/* ---------- utilidades ---------- */
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function brl(v) { return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function firstOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function isoDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
function fmtDate(s) { if (!s) return ''; const d = new Date(String(s).length <= 10 ? s + 'T12:00:00' : s); return d.toLocaleDateString('pt-BR'); }
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function fail(e) { console.error(e); toast('Erro: ' + (e?.message || e)); }
function pctColor(p) { return p < 25 ? 'var(--bad)' : p <= 50 ? 'var(--warn)' : 'var(--g)'; }
const ICON = {
  inicio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  estoque: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
  pasta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>',
  manut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg>',
  contas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
  scan: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>'
};

/* ---------- desbloqueio por digital (WebAuthn local) ---------- */
const BIO_KEY = 'homeia_bio_cred';
function b64(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }
function unb64(s) { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }
async function bioDisponivel() {
  try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
}
async function bioAtivar() {
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      rp: { name: 'HomeIA' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: S.session.user.email, displayName: S.membro?.nome || 'HomeIA' },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000
    } });
    localStorage.setItem(BIO_KEY, b64(cred.rawId));
    closeSheet(); toast('Biometria ativada neste celular');
    render();
  } catch (e) { toast('Não foi possível ativar a biometria'); }
}
let bioPedindo = false;
async function bioDesbloquear(auto) {
  if (bioPedindo) return; bioPedindo = true;
  try {
    await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: unb64(localStorage.getItem(BIO_KEY)) }],
      userVerification: 'required', timeout: 60000
    } });
    S.unlocked = true; render(); await loadTab(); realtime(); render();
  } catch (e) { if (!auto) toast('Não reconheceu. Tente de novo.'); }
  finally { bioPedindo = false; }
}

/* ---------- carga de dados ---------- */
async function loadEstoque() {
  const { data, error } = await sb.from('itens_estoque').select('*').eq('ativo', true).order('nome');
  if (error) throw error; S.estoque = data;
  const { data: ie } = await sb.from('item_eans').select('ean, item_id, unid_emb');
  S.eans = {}; S.embs = {}; (ie || []).forEach((r) => { S.eans[r.ean] = r.item_id; if (r.unid_emb) S.embs[r.ean] = Number(r.unid_emb); });
}
// unidades dentro da embalagem, lidas da descrição do cadastro (ex.: "C/16UN", "12 ROLOS")
function unidDaDescricao(d) {
  if (!d) return null;
  const m = d.match(/C\/\s*(\d+)\s*(UN|UNID|UNIDADES|ROLOS?|RL|PCS?)?\b/i) || d.match(/\b(\d+)\s*(UN|UNID|UNIDADES|ROLOS?|RL)\b/i) || d.match(/\bL(\d+)P\d+\b/i);
  const n = m ? +m[1] : null; return n && n > 1 && n <= 500 ? n : null;
}
const itemPorEan = (ean) => S.estoque.find((s) => s.id === S.eans?.[ean]) || S.estoque.find((s) => s.ean === ean);
async function vincularEan(ean, item, descricao, emb) {
  S.eans = S.eans || {}; S.eans[ean] = item.id; S.embs = S.embs || {}; if (emb) S.embs[ean] = emb;
  await sb.from('item_eans').upsert({ ean, item_id: item.id, descricao: descricao || null, unid_emb: emb || null });
}
async function loadContas() {
  const comp = isoDate(S.comp);
  await sb.rpc('gerar_mes', { comp });
  const [l, e, c, cc, p] = await Promise.all([
    sb.from('lancamentos_conta').select('*, contas(nome, dia_vencimento, tipo)').eq('competencia', comp),
    sb.from('entradas').select('*').eq('competencia', comp).order('valor', { ascending: false }),
    sb.from('cartoes').select('*').order('nome'),
    sb.from('compras_cartao').select('*').gte('mes_fatura', comp).order('mes_fatura'),
    sb.from('parcelados').select('*').eq('ativo', true).order('nome')
  ]);
  for (const r of [l, e, c, cc, p]) if (r.error) throw r.error;
  S.contasMes = { lanc: l.data, entradas: e.data, cartoes: c.data, compras: cc.data, parcelados: p.data };
}
async function loadManut() {
  const { data, error } = await sb.from('aparelhos').select('*, tarefas_manutencao(*)').eq('ativo', true).order('id');
  if (error) throw error; S.manut = data;
}
async function loadAbast() {
  const [a, k] = await Promise.all([sb.from('abastecimentos').select('*').order('km'), sb.from('cartoes').select('*').order('id')]);
  if (a.error) throw a.error; abastCache = a.data; cartoesCache = k.data || [];
}
async function loadTab() {
  try {
    if (S.tab === 'inicio') await Promise.all([loadEstoque(), loadContas(), loadManut(), loadCiclo().catch(() => {})]);
    if (S.tab === 'estoque') await loadEstoque();
    if (S.tab === 'contas') await Promise.all([loadContas(), loadConc().catch(() => {})]);
    if (S.tab === 'manut') await loadManut();
    if (S.tab === 'pasta') { await loadPasta(); if (S.pastaArea === 'ciclo') await loadCiclo(); }
  } catch (e) { fail(e); }
}

/* ---------- cálculo de manutenção ---------- */
function emVisita(t) { const h = isoDate(today()); return !!t.visita_de && t.visita_de <= h && (!t.visita_ate || t.visita_ate >= h); }
function tarefaInfo(t) {
  if (!t.ultima_em) return { pct: 0, color: 'var(--batline)', status: 'Sem registro ainda', late: false, soon: false, resta: null };
  const passou = daysBetween(new Date(t.ultima_em + 'T00:00:00'), today());
  const galao = /galão/i.test(t.nome);
  const cada = galao && emVisita(t) && t.cada_dias_visita ? t.cada_dias_visita : t.cada_dias;
  const resta = cada - passou;
  const pct = Math.max(0, Math.min(100, Math.round((resta / cada) * 100)));
  const late = resta < 0, soon = !late && resta <= (galao ? Math.max(0, Math.ceil(cada * 0.15)) : Math.max(3, Math.round(cada * 0.15)));
  return { pct: late ? 100 : pct, color: late ? 'var(--bad)' : soon ? 'var(--warn)' : 'var(--g)', late, soon, resta,
    status: galao && (late || soon) ? 'Acabando: encha o galão reserva' : late ? 'Atrasada ' + -resta + ' dia(s)' : resta === 0 ? 'Vence hoje' : 'Faltam ' + resta + ' dias' };
}
function lancInfo(l) {
  const dia = l.contas?.dia_vencimento || 1;
  const venc = new Date(S.comp.getFullYear(), S.comp.getMonth(), dia);
  const diff = daysBetween(today(), venc);
  return { dia, diff, urg: !l.pago && diff <= 3 };
}

/* ---------- telas ---------- */
function navHtml() {
  const t = (id, label, ic) => `<button data-act="tab" data-id="${id}" class="${S.tab === id ? 'on' : ''}">${ICON[ic]}${label}</button>`;
  return `<nav class="tabs">${t('inicio', 'Início', 'inicio')}${t('estoque', 'Estoque', 'estoque')}${t('manut', 'Manutenção', 'manut')}${t('contas', 'Contas', 'contas')}${t('pasta', 'Pasta', 'pasta')}</nav>`;
}

function telaLogin(msg) {
  return `<div class="center">
    <img src="icons/icon-192.png" alt="HomeIA" style="width:96px;height:96px;border-radius:24px;align-self:center">
    <h1 style="text-align:center">HomeIA</h1>
    ${msg ? `<div class="card small">${esc(msg)}</div>` : ''}
    <label class="lb" for="em">E-mail</label><input class="in" id="em" type="email" autocomplete="email">
    <label class="lb" for="pw">Senha</label><input class="in" id="pw" type="password" autocomplete="current-password">
    <button class="btn full" data-act="login" style="margin-top:12px">Entrar</button>
    <button class="btn ghost full" data-act="signup">Criar meu acesso</button>
  </div>`;
}
function telaAguardando() {
  return `<div class="center"><h1>Quase lá</h1>
    <div class="card">Seu acesso <b>${esc(S.session.user.email)}</b> foi criado. Peça ao Claude para liberar você na HomeIA e depois toque em "Já fui liberado".</div>
    <button class="btn full" data-act="recheck">Já fui liberado</button>
    <button class="btn ghost full" data-act="logout">Sair</button></div>`;
}
const FP_SVG = '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.9 7a8 8 0 0 1 1.1 5v1a6 6 0 0 0 .8 3"/><path d="M8 11a4 4 0 0 1 8 0v1a10 10 0 0 0 2 6"/><path d="M12 11v2a14 14 0 0 0 2.5 8"/><path d="M8 15a18 18 0 0 0 1.8 6"/><path d="M4.9 19a22 22 0 0 1 -.9 -7v-1a8 8 0 0 1 12 -6.95"/></svg>';
function telaBloqueio() {
  return `<div class="center" style="align-items:center;text-align:center">
    <img src="icons/icon-192.png" alt="HomeIA" style="width:72px;height:72px;border-radius:18px">
    <h1 style="margin:10px 0 0">HomeIA</h1><span class="mut small">Olá, ${esc(S.membro?.nome || '')}</span>
    <button data-act="bio-unlock" aria-label="Entrar com biometria" style="width:84px;height:84px;border-radius:50%;border:2px solid var(--g);background:var(--card);color:var(--g);display:flex;align-items:center;justify-content:center;margin:26px auto 10px;cursor:pointer">${FP_SVG}</button>
    <div class="b">Toque para entrar</div><div class="mut small">Digital ou rosto</div>
    <button data-act="logout" style="background:none;border:none;color:var(--blue);font-size:14px;margin-top:28px;cursor:pointer">Entrar com e-mail e senha</button></div>`;
}
async function oferecerBiometria() {
  if (localStorage.getItem(BIO_KEY) || localStorage.getItem('homeia_bio_skip') || !(await bioDisponivel())) return;
  sheet(`<div style="text-align:center"><div style="width:64px;height:64px;border-radius:50%;border:2px solid var(--g);color:var(--g);display:flex;align-items:center;justify-content:center;margin:4px auto 12px">${FP_SVG.replace(/44/g, '34')}</div>
    <div class="xb" style="font-size:18px">Entrar com a biometria?</div>
    <div class="mut small" style="margin-top:6px">Da próxima vez, o app abre com sua digital ou rosto, sem digitar senha.</div></div>
    <button class="btn full" data-act="bio-on" style="margin-top:16px">Ativar biometria</button>
    <button class="btn ghost full" data-act="bio-skip" style="margin-top:8px">Agora não</button>`);
}

function telaInicio() {
  const h = new Date().getHours();
  const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const att = [];
  if (S.contasMes) for (const l of S.contasMes.lanc) {
    const i = lancInfo(l);
    if (!l.pago && i.diff <= 3) att.push({ tab: 'contas', txt: (l.contas?.nome || '') + (i.diff < 0 ? ' venceu' : i.diff === 0 ? ' vence hoje' : i.diff === 1 ? ' vence amanhã' : ' vence em ' + i.diff + ' dias'), sub: brl(l.valor), warn: true });
  }
  const acabando = S.estoque.filter((s) => s.qtd / s.capacidade < 0.25);
  if (acabando.length) att.push({ tab: 'estoque', txt: acabando.length === 1 ? acabando[0].nome + ' acabando' : acabando.length + ' itens acabando', sub: acabando.map((a) => a.nome).slice(0, 4).join(', ') });
  for (const a of S.manut) for (const t of a.tarefas_manutencao) {
    const i = tarefaInfo(t); if (i.late || i.soon) att.push({ tab: 'manut', txt: a.nome + ': ' + t.nome.toLowerCase(), sub: i.status, warn: i.late });
  }
  if (S.ciclo.mens.length) {
    const c = cicloCalc(), hj = today();
    const f = c.prox ? daysBetween(hj, c.prox) : null;
    if (!c.aberta && f != null && f >= 0 && f <= 3) att.push({ tab: 'pasta', txt: 'Ciclo: menstruação prevista ' + (f === 0 ? 'para hoje' : 'em ' + f + ' dia(s)'), sub: 'Amanda · estimativa' });
    else if (c.fertilAtual && daysBetween(hj, c.fertilAtual.ini) <= 2 && hj <= c.fertilAtual.fim) att.push({ tab: 'pasta', txt: hj >= c.fertilAtual.ini ? 'Ciclo: período fértil agora' : 'Ciclo: período fértil começa em ' + daysBetween(hj, c.fertilAtual.ini) + ' dia(s)', sub: 'Amanda · estimativa' });
  }
  const falta = S.contasMes ? S.contasMes.lanc.filter((l) => !l.pago).reduce((s, l) => s + Number(l.valor), 0) : 0;
  const semReg = S.manut.reduce((n, a) => n + a.tarefas_manutencao.filter((t) => !t.ultima_em).length, 0);
  const bio = localStorage.getItem(BIO_KEY);
  return `<div class="row" style="margin-bottom:14px"><img src="icons/icon-192.png" alt="HomeIA" style="width:52px;height:52px;border-radius:14px">
      <div><div style="font-size:22px;font-weight:800">${saud}, ${esc(S.membro?.nome || '')}</div><div class="mut small" style="text-transform:capitalize">${esc(data)}</div></div></div>
    <div class="sec">CASA AGORA</div>
    <div class="card mut small">Portão, ar, luzes e alarme aparecem aqui quando o notebook da automação estiver em casa.</div>
    <div class="sec">ATENÇÃO</div>
    ${att.length ? att.map((a) => `<button class="card between" data-act="tab" data-id="${a.tab}" style="width:100%;text-align:left;color:inherit;${a.warn ? 'background:var(--warnbg);border-color:var(--warnline)' : ''}">
        <div><div class="b">${esc(a.txt)}</div><div class="small ${a.warn ? '' : 'mut'}" style="${a.warn ? 'color:var(--warn)' : ''}">${esc(a.sub)}</div></div><span class="mut">›</span></button>`).join('')
      : '<div class="card mut small">Nada pendente agora. Tudo em dia.</div>'}
    <div class="sec">RESUMO</div>
    <div class="grid2">
      <button class="hero" data-act="tab" data-id="contas" style="text-align:left;color:inherit;margin:0"><div class="mut small">Contas · ${MESES[S.comp.getMonth()]}</div><div class="xb" style="font-size:18px;margin:4px 0">${brl(falta)}</div><div class="mut small">falta pagar</div></button>
      <button class="card" data-act="tab" data-id="estoque" style="text-align:left;color:inherit;margin:0"><div class="mut small">Estoque</div><div class="xb" style="font-size:18px;margin:4px 0">${acabando.length} ${acabando.length === 1 ? 'item' : 'itens'}</div><div class="mut small">para comprar</div></button>
    </div>
    ${semReg ? `<div class="card small mut" style="margin-top:10px">${semReg} tarefa(s) de manutenção ainda sem a data da última vez. Registre em Manutenções para os avisos funcionarem.</div>` : ''}
    <div class="sec">APARÊNCIA NESTE CELULAR</div>
    <div class="seg" style="grid-template-columns:1fr 1fr;margin-top:0"><button data-act="tema" data-id="dark" class="${document.documentElement.dataset.theme === 'light' ? '' : 'on'}">Escura</button><button data-act="tema" data-id="light" class="${document.documentElement.dataset.theme === 'light' ? 'on' : ''}">Clara</button></div>
    ${bio ? '' : '<button class="btn ghost full" data-act="bio-on" style="margin-top:14px">Ativar biometria neste celular</button>'}
    <button class="btn ghost full" data-act="logout" style="margin-top:6px">Sair da conta</button>`;
}

function telaEstoque() {
  if (S.estoqueView === 'baixas') return telaBaixas();
  const itens = [...S.estoque].sort((a, b) => a.qtd / a.capacidade - b.qtd / b.capacidade);
  return `<div class="between"><div><div class="brand">HOMEIA</div><h1>Estoque da casa</h1></div>
      <button class="btn sm ghost" data-act="baixas">Baixas</button></div>
    <button class="btn full" data-act="scan" style="height:56px;margin:14px 0;display:flex;align-items:center;justify-content:center;gap:10px;font-size:16px">${ICON.scan}Bipar produto</button>
    ${itens.map((s) => {
      const pct = Math.max(0, Math.round((s.qtd / s.capacidade) * 100));
      const c = pctColor(pct);
      return `<div class="card">
        <div class="between"><span class="b" style="font-size:16px">${esc(s.nome)}</span><span class="mut small">${Number(s.qtd)} de ${Number(s.capacidade)} ${esc(s.unidade)}${s.qtd > s.capacidade ? ` <span style="color:var(--g2)">(+${Number(s.qtd) - Number(s.capacidade)} extra)</span>` : ''}</span></div>
        <div class="row" style="margin-top:10px">
          <div class="bat"><div class="shell"><div style="width:${Math.min(pct, 100)}%;background:${c}"></div></div><div class="tip"></div></div>
          <span class="xb" style="width:44px;text-align:right;color:${c}">${Math.min(pct, 100)}%</span>
          ${pct <= 50 ? `<button class="btn sm" data-act="scan" data-id="${s.id}" aria-label="Bipar ${esc(s.nome)}" style="width:44px;padding:0;display:flex;align-items:center;justify-content:center">${ICON.scan}</button>` : ''}
          <button class="btn sm ghost" data-act="usei" data-id="${s.id}">Usei</button>
        </div></div>`;
    }).join('')}`;
}
let baixasCache = [];
function telaBaixas() {
  return `<button class="btn sm ghost" data-act="estoque-lista">‹ Voltar</button>
    <h1 style="margin-top:12px">Baixas de consumo</h1>
    <p class="mut small">Tudo que foi bipado. Entra junto com as baixas do APPS PAUVAN na hora de lançar no Plenus.</p>
    ${baixasCache.length ? baixasCache.map((b) => `<div class="card between"><div><div class="b">${esc(b.produto)}</div>
      <div class="mut small">${fmtDate(b.criado_em)} · ${esc(b.quem)} · ${b.item_id ? 'estoque da casa' : 'sem controle'}</div></div>
      <div style="text-align:right"><div class="xb">${Number(b.qtd)}</div><div class="small" style="color:${b.lancado_plenus_em ? 'var(--g2)' : 'var(--warn)'}">${b.lancado_plenus_em ? 'lançado' : 'pendente'}</div>
      ${b.lancado_plenus_em ? '' : `<button class="btn sm ghost" data-act="baixa-excluir" data-id="${b.id}" style="margin-top:6px;color:var(--bad);height:30px;font-size:12px">Excluir</button>`}</div></div>`).join('')
      : '<div class="card mut">Nenhuma baixa ainda.</div>'}`;
}

function telaContas() {
  const m = S.contasMes;
  const seg = (id, l) => `<button data-act="contas-tab" data-id="${id}" class="${S.contasTab === id ? 'on' : ''}">${l}</button>`;
  let html = `<div class="between"><div><div class="brand">HOMEIA</div><h1>Contas</h1></div>
    <div class="row"><button class="btn sm ghost" data-act="mes" data-id="-1" aria-label="Mês anterior">‹</button>
    <span class="b" style="min-width:64px;text-align:center">${MESES[S.comp.getMonth()]}/${String(S.comp.getFullYear()).slice(2)}</span>
    <button class="btn sm ghost" data-act="mes" data-id="1" aria-label="Próximo mês">›</button></div></div>
    <div class="seg" style="grid-template-columns:repeat(4,1fr)">${seg('mes', 'Mês')}${seg('cartoes', 'Cartões')}${seg('parc', 'Parcelas')}${seg('conc', 'Conciliar' + (S.conc?.pend?.length ? ' (' + S.conc.pend.length + ')' : ''))}</div>`;
  if (S.contasTab === 'conc') return html + telaConciliacao();
  if (!m) return html + '<div class="mut">Carregando…</div>';
  if (S.contasTab === 'mes') {
    const totE = m.entradas.reduce((s, e) => s + Number(e.valor), 0);
    const totS = m.lanc.reduce((s, l) => s + Number(l.pago ? l.valor_pago ?? l.valor : l.valor), 0);
    const totP = m.lanc.filter((l) => l.pago).reduce((s, l) => s + Number(l.valor_pago ?? l.valor), 0);
    const abertas = m.lanc.filter((l) => !l.pago).sort((a, b) => (a.contas?.dia_vencimento || 0) - (b.contas?.dia_vencimento || 0));
    const pagas = m.lanc.filter((l) => l.pago);
    html += `<div class="hero"><div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div><div class="mut small">Entradas</div><div class="xb" style="color:var(--g2)">${brl(totE)}</div></div>
        <div><div class="mut small">Saídas</div><div class="xb">${brl(totS)}</div></div>
        <div><div class="mut small">Saldo</div><div class="xb" style="color:var(--blue)">${brl(totE - totS)}</div></div></div>
      <div class="between small mut" style="margin:12px 0 6px"><span>Pago ${brl(totP)}</span><span>Falta ${brl(totS - totP)}</span></div>
      <div class="bar"><div style="width:${totS ? Math.round(totP / totS * 100) : 0}%;background:var(--g)"></div></div></div>
      <div class="sec">A PAGAR</div>
      ${abertas.map((l) => { const i = lancInfo(l); return `<div class="card row">
        <div class="tag" style="background:${i.urg ? 'var(--warnbg)' : 'var(--tagbg)'};color:${i.urg ? 'var(--warn)' : 'var(--mut)'}"><span>DIA</span><span>${i.dia}</span></div>
        <div style="flex:1;min-width:0"><div class="b">${esc(l.contas?.nome)}</div><div class="small" style="color:${i.urg ? 'var(--warn)' : 'var(--mut2)'}">${i.diff < 0 ? 'Venceu há ' + -i.diff + ' dia(s)' : i.diff <= 3 ? 'Vence em ' + i.diff + ' dia(s)' : 'Vence dia ' + i.dia}</div></div>
        <div style="text-align:right"><div class="b">${brl(l.valor)}</div><button class="btn sm" data-act="paguei" data-id="${l.id}" style="margin-top:6px">Paguei</button></div></div>`; }).join('') || '<div class="card mut small">Tudo pago neste mês.</div>'}
      ${pagas.length ? '<div class="sec">PAGAS</div>' + pagas.map((l) => `<div class="card between" style="background:none;border-style:dashed">
        <div><div class="b mut">${esc(l.contas?.nome)}</div><div class="small mut2">Pago em ${fmtDate(l.pago_em)} · ${esc(l.quem)}</div></div>
        <div class="row"><span class="mut b">${brl(l.valor_pago ?? l.valor)}</span><button class="btn sm ghost" data-act="desfazer" data-id="${l.id}">Desfazer</button></div></div>`).join('') : ''}
      <div class="sec">ENTRADAS DO MÊS</div>
      ${m.entradas.map((e) => `<div class="between" style="padding:9px 2px;border-bottom:1px solid var(--line)"><span>${esc(e.nome)}</span><span class="b" style="color:var(--g2)">${brl(e.valor)}</span></div>`).join('') || '<div class="mut small">Nenhuma entrada lançada.</div>'}
      <div class="grid2" style="margin-top:14px"><button class="btn ghost" data-act="nova-conta">+ Conta</button><button class="btn ghost" data-act="nova-entrada">+ Entrada</button></div>`;
  } else if (S.contasTab === 'cartoes') {
    html += m.cartoes.map((k) => {
      const lanc = m.lanc.find((l) => (l.contas?.nome || '').toLowerCase() === ('cartão ' + k.nome).toLowerCase());
      const futuras = m.compras.filter((c) => c.cartao_id === k.id);
      return `<div class="card" style="background:linear-gradient(135deg,#1D4E8F,#0E2A4F);border:none">
        <div class="between"><span class="xb" style="font-size:18px">${esc(k.nome)}</span><span class="small">Fecha dia ${k.dia_fechamento} · vence dia ${k.dia_vencimento}</span></div>
        <div class="small" style="margin-top:10px;color:#DCE8F7">Fatura ${MESES[S.comp.getMonth()]}</div><div class="xb" style="font-size:26px">${brl(lanc?.valor_pago ?? lanc?.valor ?? 0)}</div>
        <div style="background:rgba(0,0,0,.25);border-radius:12px;padding:10px 12px;margin-top:10px"><div class="small b" style="color:#DCE8F7">PARCELAS QUE AINDA VÃO CAIR</div>
        ${futuras.map((f) => `<div class="between small" style="margin-top:6px"><span>${esc(f.descricao)} · ${f.parcela}/${f.total_parcelas} · ${MESES[new Date(f.mes_fatura + 'T12:00:00').getMonth()]}</span><span class="b">${brl(f.valor_parcela)}</span></div>`).join('') || '<div class="small" style="margin-top:6px;color:#DCE8F7">Nenhuma lançada.</div>'}</div></div>`;
    }).join('') + '<button class="btn ghost full" data-act="nova-compra">+ Lançar compra no cartão</button>';
  } else {
    html += m.parcelados.map((d) => `<div class="card"><div class="between"><span class="b">${esc(d.nome)}</span><span class="mut small">${d.pagas} de ${d.total_parcelas} pagas</span></div>
      <div class="bar" style="margin:10px 0"><div style="width:${Math.round(d.pagas / d.total_parcelas * 100)}%;background:var(--blue)"></div></div>
      <div class="between small mut"><span>Parcela ${brl(d.valor_parcela)}</span><span>Falta ${brl((d.total_parcelas - d.pagas) * d.valor_parcela)}</span></div>
      <button class="btn full" data-act="parc-pagar" data-id="${d.id}" style="margin-top:10px" ${d.pagas >= d.total_parcelas ? 'disabled' : ''}>Paguei a parcela</button></div>`).join('')
      || '<div class="card mut small">Nenhum parcelamento ou dívida cadastrada.</div>';
    html += '<button class="btn ghost full" data-act="novo-parc">+ Parcelamento / dívida</button>';
  }
  return html;
}

function telaManut() {
  if (S.manutSel) return telaManutDetalhe();
  const seg = (id, l) => `<button data-act="manut-tab" data-id="${id}" class="${S.manutTab === id ? 'on' : ''}">${l}</button>`;
  const lista = S.manut.filter((a) => a.grupo === S.manutTab);
  return `<div class="brand">HOMEIA</div><h1>Manutenções</h1>
    <div class="seg" style="grid-template-columns:1fr 1fr">${seg('ar', 'Ar-condicionado')}${seg('outros', 'Outros da casa')}</div>
    ${lista.map((a) => `<div class="card">
      <button class="between" data-act="manut-open" data-id="${a.id}" style="width:100%;background:none;border:none;color:inherit;padding:0;text-align:left">
        <div><div class="b" style="font-size:16px">${esc(a.nome)}</div><div class="small mut2">${esc(a.info || '')}</div></div><span class="mut">›</span></button>
      ${a.tarefas_manutencao.sort((x, y) => x.tecnica - y.tecnica).map((t) => { const i = tarefaInfo(t); return `<div style="margin-top:12px">
        <div class="between small"><span class="b">${esc(t.nome)}</span><span class="b" style="color:${t.ultima_em ? i.color : 'var(--mut2)'}">${i.status}</span></div>
        <div class="row" style="margin-top:6px"><div class="bar" style="height:10px"><div style="width:${i.pct}%;background:${i.color}"></div></div>
        <button class="btn sm ${t.tecnica ? 'blue' : ''}" data-act="${t.tecnica ? 'tecnica' : 'limpei'}" data-id="${t.id}" data-ap="${a.id}">${t.tecnica ? 'Feita' : /galão/i.test(t.nome) ? 'Troquei' : /grama/i.test(t.nome) ? 'Cortei' : /lavar/i.test(t.nome) ? 'Lavei' : 'Limpei'}</button></div></div>`; }).join('')}
    </div>`).join('') || '<div class="card mut small">Nada cadastrado aqui ainda.</div>'}
    <button class="btn ghost full" data-act="novo-aparelho">+ Adicionar ${S.manutTab === 'ar' ? 'aparelho' : 'item'}</button>`;
}
let histCache = [], abastCache = [], cartoesCache = [];
const num = (v) => Number(String(v ?? '').trim().replace(/\./g, '').replace(',', '.'));
const fmtN = (v, d = 1) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
function calcCarro(lista, tanque) {
  const ord = [...lista].sort((x, y) => x.km - y.km || new Date(x.data) - new Date(y.data));
  const seg = []; let ini = null, litros = 0, valor = 0, comb = null;
  for (const f of ord) {
    if (ini) { litros += Number(f.litros); valor += Number(f.valor); comb = f.combustivel; }
    if (f.tanque_cheio) {
      if (ini && f.km > ini.km && litros > 0) seg.push({ km: f.km - ini.km, litros, valor, comb, fim: f });
      ini = f; litros = 0; valor = 0;
    }
  }
  const ult = seg[seg.length - 1];
  const mesmo = ult ? seg.filter((s) => s.comb === ult.comb) : [];
  const km = mesmo.reduce((t, s) => t + s.km, 0), l = mesmo.reduce((t, s) => t + s.litros, 0), v = mesmo.reduce((t, s) => t + s.valor, 0);
  const media = l ? km / l : null;
  return { ord, ult, comb: ult?.comb, media, autonomia: media && tanque ? media * tanque : null, custoKm: km ? v / km : null,
    kmAtual: ord.length ? Math.max(...ord.map((f) => f.km)) : null };
}
function blocoCarro(a) {
  const tanque = +((a.info || '').match(/Tanque\s*(\d+)/i)?.[1] || 0);
  const c = calcCarro(abastCache, tanque);
  const hoje = today(); const gastoMes = abastCache.filter((f) => { const d = new Date(f.data); return d.getMonth() === hoje.getMonth() && d.getFullYear() === hoje.getFullYear(); }).reduce((t, f) => t + Number(f.valor), 0);
  const ultEt = c.ord.filter((f) => f.ref_gasolina && f.preco_litro).pop();
  const rel = ultEt ? (ultEt.combustivel === 'Etanol' ? Number(ultEt.preco_litro) / Number(ultEt.ref_gasolina) : null) : null;
  const met = (l, v, s) => `<div class="card" style="margin:0;padding:12px"><div class="small mut">${l}</div><div class="xb" style="font-size:20px">${v}</div>${s ? `<div class="small mut2">${s}</div>` : ''}</div>`;
  return `<div class="mut small" style="margin-top:4px">${c.kmAtual != null ? 'Hodômetro: ' + c.kmAtual.toLocaleString('pt-BR') + ' km' : ''}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">
      ${met('Média ' + (c.comb ? c.comb.toLowerCase() : ''), c.media ? fmtN(c.media) + ' km/l' : '-- km/l', c.media ? '' : 'sai no 2º tanque cheio')}
      ${met('Autonomia cheio', c.autonomia ? Math.round(c.autonomia) + ' km' : '-- km', tanque ? 'tanque de ' + tanque + ' L' : '')}
      ${met('Custo por km', c.custoKm ? brl(c.custoKm) : 'R$ --')}
      ${met('Gasto no mês', brl(gastoMes))}
    </div>
    ${rel ? `<div class="card" style="margin-top:10px;padding:10px 12px;${rel <= 0.7 ? 'color:var(--g2)' : 'color:var(--warn)'}">Etanol a ${Math.round(rel * 100)}% da gasolina: ${rel <= 0.7 ? 'compensa' : 'gasolina rende mais'}</div>` : ''}
    <button class="btn full" data-act="abastecer" data-ap="${a.id}" style="margin-top:12px;height:50px">+ Abastecer</button>
    <div class="sec">ABASTECIMENTOS</div>
    ${[...c.ord].reverse().map((f) => `<div class="between" style="padding:10px 0;border-bottom:1px solid var(--line)"><div><div class="b">${fmtDate(f.data)} · ${esc(f.combustivel)}${f.tanque_cheio ? ' · cheio' : ''}</div>
      <div class="small mut2">${fmtN(f.litros, 2)} L · ${f.preco_litro ? brl(f.preco_litro) + '/L · ' : ''}${Number(f.km).toLocaleString('pt-BR')} km${f.posto ? ' · ' + esc(f.posto) : ''}</div></div>
      <div style="text-align:right"><div class="b small">${brl(f.valor)}</div><button class="btn sm ghost" data-act="abast-del" data-id="${f.id}" style="height:26px;font-size:11px">Excluir</button></div></div>`).join('') || '<div class="mut small">Nenhum abastecimento ainda.</div>'}`;
}
function mesFatura(k, d) {
  let m = d.getMonth() + (d.getDate() >= k.dia_fechamento ? 1 : 0);
  if (k.dia_vencimento <= k.dia_fechamento) m += 1;
  return isoDate(new Date(d.getFullYear(), m, 1));
}
function telaManutDetalhe() {
  const a = S.manut.find((x) => x.id === S.manutSel);
  if (!a) { S.manutSel = null; return telaManut(); }
  return `<button class="btn sm ghost" data-act="manut-back">‹ Voltar</button>
    <h1 style="margin-top:12px">${esc(a.nome)}</h1><div class="mut small">${esc(a.info || '')}</div>
    ${a.nome === 'Carro' ? blocoCarro(a) : ''}
    <div class="card" style="margin-top:14px"><div class="small b mut">REGRAS DE AVISO</div>
      ${a.tarefas_manutencao.map((t) => `<div class="between" style="margin-top:8px"><span>${esc(t.nome)}</span><span class="b">a cada ${t.cada_dias} dias${/galão/i.test(t.nome) && t.cada_dias_visita ? ' · com visita ' + t.cada_dias_visita : ''}</span></div>
        ${/galão/i.test(t.nome) ? `<div class="small mut2" style="margin-top:4px">${emVisita(t) ? 'Modo visita ligado' : t.visita_de && t.visita_de > isoDate(today()) ? 'Modo visita a partir de ' + fmtDate(t.visita_de) : 'Rotina normal'}
          <button class="btn sm ghost" data-act="visita" data-id="${t.id}" data-on="${emVisita(t) ? 0 : 1}" style="height:28px;font-size:11px;margin-left:6px">${emVisita(t) ? 'Encerrar visita' : 'Começar visita hoje'}</button></div>` : ''}
        <div class="small mut2">Última vez: ${t.ultima_em ? fmtDate(t.ultima_em) : 'sem registro'} <button class="btn sm ghost" data-act="data-ultima" data-id="${t.id}" style="height:28px;font-size:11px;margin-left:6px">Informar data</button></div>`).join('')}</div>
    <div class="sec">HISTÓRICO</div>
    ${histCache.map((h) => `<div class="between" style="padding:10px 0;border-bottom:1px solid var(--line)"><div><div class="b">${esc(h.oque)}</div><div class="small mut2">${esc(h.quem)}${h.origem === 'claude' ? ' (Claude)' : ''}</div></div>
      <div style="text-align:right"><div class="b small">${fmtDate(h.feito_em)}</div><div class="small mut">${h.valor != null ? brl(h.valor) : ''}</div></div></div>`).join('') || '<div class="mut small">Sem histórico ainda.</div>'}`;
}

/* ---------- conciliação (extratos OFX da pasta do Drive) ---------- */
const CONC_URL = 'https://script.google.com/macros/s/AKfycbzTlLCIHmP8kbRYxl6F6sH9ynm1kvhca08gRBz37dLPJjtN90lmF277cde0c-JQbuXf/exec';
const CATEGORIAS = ['Pensão', 'Estudos', 'Família', 'Casa', 'Mercado', 'Alimentação', 'Carro', 'Saúde', 'Igreja', 'Lazer', 'Assinaturas', 'Empréstimo', 'Transferência própria', 'Receita', 'Outro'];
async function loadConc() {
  const [c, t, r] = await Promise.all([
    sb.from('contas_fin').select('*').order('nome'),
    sb.from('transacoes').select('*, contas_fin(nome)').eq('status', 'esclarecer').order('data', { ascending: false }),
    sb.from('regras_categoria').select('*')
  ]);
  for (const x of [c, t, r]) if (x.error) throw x.error;
  S.conc = { contas: c.data, pend: t.data, regras: r.data, rodando: S.conc?.rodando || false };
}
function telaConciliacao() {
  const c = S.conc;
  if (!c) return '<div class="mut">Carregando…</div>';
  return `<button class="btn full" data-act="conciliar" style="height:52px;margin-top:4px" ${c.rodando ? 'disabled' : ''}>${c.rodando ? 'Conciliando…' : 'Conciliar agora'}</button>
    <div class="small mut2" style="margin:6px 2px 0">Coloque os extratos (.ofx) na pasta Celio › Conciliação do Drive e toque em Conciliar.</div>
    <div class="sec">CONTAS</div>
    ${c.contas.map((k) => `<div class="card between"><div><div class="b">${esc(k.nome)}</div><div class="small mut2">${k.saldo_em ? (k.tipo === 'cartao' ? 'fatura aberta · até ' : 'saldo em ') + fmtDate(k.saldo_em) : 'sem extrato ainda'}${k.ultimo_arquivo ? ' · ' + esc(k.ultimo_arquivo) : ''}</div></div>
      <div class="b" style="color:${Number(k.saldo) < 0 ? 'var(--bad)' : 'var(--g2)'}">${k.saldo != null ? brl(k.saldo) : ''}</div></div>`).join('') || '<div class="card mut small">Nenhuma conta ainda.</div>'}
    <div class="sec">PARA ESCLARECER${c.pend.length ? ' (' + c.pend.length + ')' : ''}</div>
    ${c.pend.map((t) => `<div class="card" id="esc${t.id}">
      <div class="between"><span class="b" style="flex:1;min-width:0">${esc(nomeMemo(t.memo))}</span><span class="b" style="color:${t.valor < 0 ? 'var(--bad)' : 'var(--g2)'};margin-left:8px">${t.valor < 0 ? '− ' : '+ '}${brl(Math.abs(t.valor))}</span></div>
      <div class="small mut2">${fmtDate(t.data)} · ${esc(t.contas_fin?.nome || '')}</div>
      <div class="chips" style="margin-top:8px">${CATEGORIAS.map((k) => `<button class="chip" data-act="esc-cat" data-id="${t.id}" data-cat="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      <input class="in" id="escObs${t.id}" placeholder="O que foi? (opcional)" style="margin-top:8px">
      <label class="small mut" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="escLem${t.id}" checked> Lembrar para os próximos de ${esc(chaveMemo(t.memo))}</label>
      <button class="btn full" data-act="esc-ok" data-id="${t.id}" style="margin-top:10px">Salvar</button></div>`).join('') || '<div class="card mut small">Nada para esclarecer.</div>'}`;
}
function chaveMemo(m) { m = String(m || ''); const p = m.match(/Pix - (.+?)(?: - | \(|$)/); return (p ? p[1] : m.replace(/ - Parcela.*$/i, '')).trim(); }
function nomeMemo(m) { m = String(m || ''); const p = m.match(/Pix - (.+?)(?: - | \(|$)/); return p ? (/recebid/i.test(m) ? 'Pix recebido' : 'Pix enviado') + ' · ' + p[1].trim() : m; }
function regraPara(memo, regras, valor) { const u = String(memo || '').toUpperCase(); const cand = regras.filter((r) => u.includes(r.padrao.toUpperCase()));
  return cand.find((r) => r.valor != null && mesmoValor(r.valor, Math.abs(valor))) || cand.find((r) => r.valor == null); }
function decodeArq(b64) {
  const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}
function parseOfx(txt) {
  const tag = (src, k) => (src.match(new RegExp('<' + k + '>([^<\\r\\n]+)')) || [])[1]?.trim() || '';
  const dt = (v) => v ? v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6, 8) : null;
  const trs = [...txt.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/g)].map((m) => ({
    fitid: tag(m[1], 'FITID'), data: dt(tag(m[1], 'DTPOSTED')), valor: Number(tag(m[1], 'TRNAMT').replace(',', '.')), memo: tag(m[1], 'MEMO') || tag(m[1], 'NAME') }));
  return { acctid: tag(txt, 'ACCTID'), banco: tag(txt, 'ORG'), cartao: /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/.test(txt),
    saldo: tag(txt, 'BALAMT') ? Number(tag(txt, 'BALAMT')) : null, saldoEm: dt(tag(txt, 'DTASOF')), trs };
}
function parseCsvFatura(txt, nomeArq) {
  const linhas = txt.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas.shift().split(';').map((c) => c.trim().toLowerCase());
  const ix = (n) => cab.indexOf(n);
  const fm = String(nomeArq).match(/(\d{4})-(\d{2})-(\d{2})/);
  const num = (v) => Number(String(v).replace(/[R$\s.]/g, '').replace(',', '.'));
  let total = 0;
  const trs = linhas.map((l) => {
    const c = l.split(';'); const [dd, mm, aa] = c[ix('data')].split('/');
    const val = num(c[ix('valor')]); const par = (c[ix('parcela')] || '').match(/(\d+)\s*de\s*(\d+)/);
    const memo = c[ix('estabelecimento')].replace(/\s+/g, ' ').trim() + (par && +par[2] > 1 ? ' - Parcela ' + par[1] + '/' + par[2] : '');
    if (!/pagamento/i.test(memo)) total += val;
    const data = aa + '-' + mm + '-' + dd;
    return { fitid: 'csv:' + data + '|' + memo + '|' + val.toFixed(2), data, valor: -val, memo };
  });
  return { acctid: 'csv-fatura:' + cab.join(';'), banco: 'Fatura CSV', cartao: true, saldo: -Math.round(total * 100) / 100,
    saldoEm: fm ? fm[1] + '-' + fm[2] + '-' + fm[3] : null, mesFatura: fm ? fm[1] + '-' + fm[2] + '-01' : null, trs };
}
function perguntarConta(info, nomeArq) {
  return new Promise((res) => {
    const cartoes = S.contasMes?.cartoes || [];
    sheet(`<div class="xb" style="font-size:18px">Conta nova no extrato</div>
      <div class="small mut" style="margin-top:4px">${esc(nomeArq)} · ${esc(info.banco || 'banco')} · ${info.cartao ? 'cartão de crédito' : 'conta'}</div>
      <label class="lb" for="cfNome">Nome da conta</label><input class="in" id="cfNome" value="${esc((info.cartao ? 'Cartão ' : '') + (info.banco || '').split(' ')[0])}">
      ${info.cartao ? `<label class="lb" for="cfCart">Qual cartão é?</label><select class="in" id="cfCart">${cartoes.map((k) => `<option value="${k.id}">${esc(k.nome)}</option>`).join('')}</select>` : ''}
      <button class="btn full" id="cfOk" style="margin-top:14px">Salvar e continuar</button>
      <button class="btn ghost full" id="cfPula" style="margin-top:8px">Pular este arquivo</button>`);
    document.getElementById('cfOk').onclick = async () => {
      const nome = val('cfNome'); if (!nome) return toast('Informe o nome');
      const { data, error } = await sb.from('contas_fin').insert({ acctid: info.acctid, banco: info.banco || null, nome, tipo: info.cartao ? 'cartao' : 'banco', cartao_id: info.cartao ? +val('cfCart') : null }).select().single();
      closeSheet(); if (error) { fail(error); res(null); } else res(data);
    };
    document.getElementById('cfPula').onclick = () => { closeSheet(); res(null); };
  });
}
async function chamarScript(acao, extra) {
  const { data } = await sb.auth.getSession();
  const r = await fetch(CONC_URL, { method: 'POST', body: JSON.stringify({ token: data.session?.access_token, acao, ...extra }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.erro || 'Falha no Drive'); return j;
}
const mesmoValor = (a, b) => Math.abs(Number(a) - Number(b)) < 0.05;
async function processarArquivo(arq, regras, cartoes) {
  const txt = decodeArq(arq.base64);
  const info = /\.csv$/i.test(arq.nome) || /^\uFEFF?Data;/i.test(txt) ? parseCsvFatura(txt, arq.nome) : parseOfx(txt);
  if (!info.acctid) return { nome: arq.nome, erro: 'formato não reconhecido (use OFX ou a fatura em CSV)' };
  let { data: conta } = await sb.from('contas_fin').select('*').eq('acctid', info.acctid).maybeSingle();
  if (!conta) conta = await perguntarConta(info, arq.nome);
  if (!conta) return { nome: arq.nome, pulado: true };
  const { data: ja } = await sb.from('transacoes').select('fitid, valor').eq('conta_fin_id', conta.id);
  const chave = (f, v) => f + '|' + Number(v).toFixed(2);
  const vistos = new Set((ja || []).map((t) => chave(t.fitid, t.valor)));
  const novos = info.trs.filter((t) => t.fitid && !vistos.has(chave(t.fitid, t.valor)));
  const cartao = conta.cartao_id ? cartoes.find((k) => k.id === conta.cartao_id) : null;
  let esclarecer = 0; const linhas = []; const pagos = {};
  for (const t of novos) {
    const regra = regraPara(t.memo, regras, t.valor); let categoria = regra?.categoria || null; let status = 'ok';
    if (regra?.parcelado_id && t.valor < 0) { const { data: pc } = await sb.from('parcelados').select('pagas, total_parcelas').eq('id', regra.parcelado_id).maybeSingle(); if (pc && pc.pagas < pc.total_parcelas) await sb.from('parcelados').update({ pagas: pc.pagas + 1, ativo: pc.pagas + 1 < pc.total_parcelas }).eq('id', regra.parcelado_id); }
    if (regra?.conta_id && t.valor < 0) { const k = regra.conta_id + '|' + t.data.slice(0, 7); pagos[k] = (pagos[k] || 0) - t.valor; }
    const d = new Date(t.data + 'T12:00:00');
    if (conta.tipo === 'cartao' && cartao) {
      if (t.valor > 0 && /pagamento/i.test(t.memo)) categoria = categoria || 'Cartão';
      else {
        const pm = t.memo.match(/^(.*?) - Parcela (\d+)\/(\d+)$/i);
        const desc = pm ? pm[1] : t.memo, p = pm ? +pm[2] : 1, n = pm ? +pm[3] : 1, mes = info.mesFatura || mesFatura(cartao, d), v = -t.valor;
        if (pm) {
          const { data: ex } = await sb.from('compras_cartao').select('id').eq('cartao_id', cartao.id).ilike('descricao', desc).eq('parcela', p).eq('total_parcelas', n).is('fitid', null).limit(1);
          if (ex?.length) await sb.from('compras_cartao').update({ fitid: t.fitid }).eq('id', ex[0].id);
          else {
            const rows = []; for (let k = p; k <= n; k++) { const md = new Date(mes + 'T12:00:00'); rows.push({ cartao_id: cartao.id, descricao: desc, detalhe: 'compra parcelada', valor_parcela: v, parcela: k, total_parcelas: n, mes_fatura: isoDate(new Date(md.getFullYear(), md.getMonth() + (k - p), 1)), fitid: k === p ? t.fitid : null }); }
            const r = await sb.from('compras_cartao').insert(rows); if (r.error) throw r.error;
          }
        } else {
          const { data: ex } = await sb.from('compras_cartao').select('id, valor_parcela').eq('cartao_id', cartao.id).eq('mes_fatura', mes).eq('total_parcelas', 1).is('fitid', null);
          const igual = (ex || []).find((c) => mesmoValor(c.valor_parcela, v));
          if (igual) await sb.from('compras_cartao').update({ fitid: t.fitid }).eq('id', igual.id);
          else { const r = await sb.from('compras_cartao').insert({ cartao_id: cartao.id, descricao: desc, detalhe: (t.valor > 0 ? 'estorno em ' : 'compra em ') + d.toLocaleDateString('pt-BR').slice(0, 5), valor_parcela: v, parcela: 1, total_parcelas: 1, mes_fatura: mes, fitid: t.fitid }); if (r.error) throw r.error; }
        }
        if (!categoria && Math.abs(t.valor) >= 300) status = 'esclarecer';
      }
    } else {
      if (/pagamento de fatura/i.test(t.memo)) {
        categoria = 'Cartão';
        const comp = isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
        const { data: lc } = await sb.from('lancamentos_conta').select('id, pago, valor, valor_pago, contas!inner(nome, tipo)').eq('competencia', comp).eq('contas.tipo', 'cartao');
        const banco = (info.banco || '').toUpperCase() + ' ' + (conta.nome || '').toUpperCase();
        const l = (lc || []).find((x) => mesmoValor(x.pago ? x.valor_pago : x.valor, -t.valor))
          || (lc || []).find((x) => !x.pago && cartoes.some((c) => banco.includes(c.nome.toUpperCase()) && x.contas.nome.toUpperCase().includes(c.nome.toUpperCase())));
        if (l && !l.pago) await sb.from('lancamentos_conta').update({ pago: true, pago_em: t.data + 'T12:00:00-04:00', valor: -t.valor, valor_pago: -t.valor }).eq('id', l.id);
        if (!l) status = 'esclarecer';
      } else if (!categoria) status = 'esclarecer';
    }
    if (status === 'esclarecer') esclarecer++;
    linhas.push({ conta_fin_id: conta.id, fitid: t.fitid, data: t.data, valor: t.valor, memo: t.memo, categoria, status, arquivo: arq.nome });
  }
  if (linhas.length) { const r = await sb.from('transacoes').insert(linhas); if (r.error) throw r.error; }
  for (const [k, v] of Object.entries(pagos)) {
    const [contaId, ym] = k.split('|');
    const { data: l } = await sb.from('lancamentos_conta').select('id, valor, valor_pago, pago').eq('conta_id', +contaId).eq('competencia', ym + '-01').maybeSingle();
    if (l) { const vp = Number(l.pago ? l.valor_pago || 0 : l.valor_pago || 0) + v; await sb.from('lancamentos_conta').update({ valor_pago: vp, pago: vp >= Number(l.valor) - 0.05, pago_em: vp >= Number(l.valor) - 0.05 ? new Date().toISOString() : null }).eq('id', l.id); }
  }
  await sb.from('contas_fin').update({ saldo: info.saldo, saldo_em: info.cartao ? info.trs.map((t) => t.data).sort().pop() || info.saldoEm : info.saldoEm, ultimo_arquivo: arq.nome, atualizado_em: new Date().toISOString() }).eq('id', conta.id);
  return { nome: arq.nome, conta: conta.nome, novos: linhas.length, esclarecer, ok: true };
}

/* ---------- folhas (formulários) ---------- */
function sheet(html) {
  closeSheet();
  const bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.id = 'sheet';
  bg.innerHTML = `<div class="sheet">${html}</div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg) fecharSheetUsuario(); });
  document.body.appendChild(bg);
  syncHistory();
}
let camStream = null, camTimer = null;
function closeSheet() { stopCam(); document.getElementById('sheet')?.remove(); }
function stopCam() { if (camTimer) clearInterval(camTimer); camTimer = null; camStream?.getTracks().forEach((t) => t.stop()); camStream = null; }
const val = (id) => document.getElementById(id)?.value?.trim();

async function abrirScanner(itemId) {
  const alvo = itemId ? S.estoque.find((s) => s.id === itemId) : null;
  sheet(`<div class="between"><span class="b">${alvo ? 'Repor ' + esc(alvo.nome) : 'Bipar produto'}</span><button class="btn sm ghost" data-act="fechar">Fechar</button></div>
    <div class="camwrap"><video class="cam" id="cam" playsinline muted></video><div class="mira"></div><div class="laser"></div></div>
    <div class="mut small" id="camMsg" style="text-align:center">Centralize o código de barras dentro do quadro</div>
    <label class="lb" for="eanIn">Ou digite o código</label>
    <div class="row"><input class="in" id="eanIn" inputmode="numeric"><button class="btn" data-act="ean-ok" data-id="${itemId || ''}">OK</button></div>`);
  if (!('BarcodeDetector' in window)) { document.getElementById('camMsg').textContent = 'Este celular não lê código pela câmera aqui. Digite o código abaixo.'; return; }
  try {
    const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = document.getElementById('cam'); v.srcObject = camStream; await v.play();
    camTimer = setInterval(async () => {
      try { const r = await det.detect(v); if (r[0]?.rawValue) { const code = r[0].rawValue; stopCam(); navigator.vibrate?.(80); posLeitura(code, itemId); } } catch {}
    }, 350);
  } catch { document.getElementById('camMsg').textContent = 'Não consegui abrir a câmera. Digite o código abaixo.'; }
}
async function posLeitura(ean, itemId) {
  let item = itemPorEan(ean);
  const { data: pm } = await sb.from('produtos_mercado').select('descricao, sku').eq('ean', ean).maybeSingle();
  if (!item && itemId) {
    item = S.estoque.find((s) => s.id === itemId);
    if (item) await vincularEan(ean, item, pm?.descricao);
  }
  const controlado = !!item;
  const emb = S.embs?.[ean] || unidDaDescricao(pm?.descricao) || 1;
  const nomeMercado = controlado ? null : pm;
  const opcoes = [...S.estoque].sort((a, b) => a.nome.localeCompare(b.nome)).map((s) => `<option value="${s.id}">${esc(s.nome)}</option>`).join('');
  sheet(`<div class="mut small">Código lido: ${esc(ean)}</div>
    ${nomeMercado ? `<div class="xb" style="font-size:20px;margin:6px 0">${esc(nomeMercado.descricao)}</div><div class="small mut2">SKU ${nomeMercado.sku || ''} no Plenus</div>` : controlado ? '' : '<div class="small" style="color:var(--warn);margin-top:6px">Código não encontrado nos cadastros do mercado. Confira se é o produto certo.</div>'}
    ${controlado ? `<div class="xb" style="font-size:20px;margin:6px 0">${esc(item.nome)}</div><div class="small" style="color:var(--g2)">Controlado no estoque da casa</div>`
      : `<div class="small mut" style="margin:6px 0 10px">Produto fora do estoque da casa. Vai só para as baixas de consumo próprio.</div>
         <label class="between card" style="margin:0;cursor:pointer">
           <span><span class="b">Controlar no estoque da casa</span><br><span class="small mut2" id="ctrlTxt">Desligado: só registra a baixa</span></span>
           <span class="switch"><input type="checkbox" id="ctrl" aria-label="Controlar no estoque da casa"><span></span></span></label>
         <div id="capBox" style="display:none"><label class="lb" for="itemSel">Qual item da casa?</label>
         <select class="in" id="itemSel"><option value="novo">+ Novo item</option>${opcoes}</select>
         <div id="novoBox"><label class="lb" for="nomeProd">Nome do item (ex.: Shampoo Celio)</label><input class="in" id="nomeProd" placeholder="Ex.: Amaciante" value="${esc(nomeMercado?.descricao || '')}">
         <label class="lb" for="cap">Quantidade de "100%" (cheio)</label><input class="in" id="cap" inputmode="decimal" value="2"></div>
         <div class="small mut2" style="margin-top:6px">Qualquer marca vinculada a um item soma no mesmo saldo.</div></div>`}
    <div class="lb" style="text-align:center;margin-top:16px">Quantos pacotes/embalagens?</div>
    <div class="stepper"><button data-act="qtd" data-id="-1" aria-label="Menos" class="menos">−</button><span id="qtdTxt">1</span><button data-act="qtd" data-id="1" aria-label="Mais" class="mais">+</button></div>
    <input type="hidden" id="qtdIn" value="1">
    <div id="embBox" class="card" style="margin:12px 0 0;${controlado ? '' : 'display:none'}">
      <div class="between"><label class="b" for="embIn">Unidades dentro de cada pacote</label>
      <input class="in" id="embIn" inputmode="numeric" value="${emb}" style="width:76px;text-align:center;margin:0"></div>
      <div class="small" style="color:var(--g2);margin-top:6px" id="embTot"></div></div>
    <button class="btn full" data-act="confirma-leitura" data-ean="${esc(ean)}" data-nome="${esc(pm?.descricao || '')}" data-id="${item?.id || ''}" style="margin-top:14px;height:52px">Confirmar</button>
    <button class="btn ghost full" data-act="fechar" style="margin-top:8px">Cancelar</button>`);
  const unidNome = () => { const sel = document.getElementById('itemSel'); const it = item || (sel && sel.value !== 'novo' ? S.estoque.find((s) => s.id === +sel.value) : null); return it?.unidade || 'unid.'; };
  const embTot = () => { const p = +document.getElementById('qtdIn').value || 1, u = +document.getElementById('embIn').value || 1; document.getElementById('embTot').textContent = `Entram no estoque da casa: ${p} × ${u} = ${p * u} ${unidNome()}`; };
  S.embTot = embTot; embTot();
  document.getElementById('embIn').addEventListener('input', embTot);
  document.getElementById('itemSel')?.addEventListener('change', embTot);
  document.getElementById('ctrl')?.addEventListener('change', (e) => { document.getElementById('embBox').style.display = e.target.checked ? 'block' : 'none'; document.getElementById('capBox').style.display = e.target.checked ? 'block' : 'none'; document.getElementById('ctrlTxt').textContent = e.target.checked ? 'Ligado: vai ter bateria no estoque' : 'Desligado: só registra a baixa'; });
  document.getElementById('itemSel')?.addEventListener('change', (e) => { document.getElementById('novoBox').style.display = e.target.value === 'novo' ? 'block' : 'none'; });
}

/* ---------- ações ---------- */
const actions = {
  async tab(el) { if (el.dataset.id === 'pasta' && S.tab !== 'pasta' && !(await entrarPasta())) return; S.tab = el.dataset.id; S.manutSel = null; S.pastaSel = null; S.estoqueView = 'lista'; render(); await loadTab(); render(); window.scrollTo(0, 0); },
  async login() {
    const { error } = await sb.auth.signInWithPassword({ email: val('em'), password: document.getElementById('pw').value });
    if (error) return toast(error.message.includes('Email not confirmed') ? 'Acesso ainda não liberado. Avise o Claude.' : 'E-mail ou senha incorretos');
    await boot();
    if (S.membro) oferecerBiometria();
  },
  async signup() {
    const email = val('em'), password = document.getElementById('pw').value;
    if (!email || password.length < 6) return toast('Informe e-mail e uma senha com 6 ou mais caracteres');
    const { error } = await sb.auth.signUp({ email, password });
    if (error) return fail(error);
    $view.innerHTML = telaLogin('Acesso criado para ' + email + '. Peça ao Claude para liberar e depois toque em Entrar.');
  },
  async logout() { localStorage.removeItem(BIO_KEY); await sb.auth.signOut(); S.session = null; S.membro = null; render(); },
  async recheck() { await boot(); },
  'bio-on': () => bioAtivar(),
  'bio-off': () => { localStorage.removeItem(BIO_KEY); render(); },
  'bio-skip': () => { localStorage.setItem('homeia_bio_skip', '1'); fecharSheetUsuario(); },
  'bio-unlock': () => bioDesbloquear(),
  fechar: () => fecharSheetUsuario(),

  usei(el) {
    const s = S.estoque.find((x) => x.id === +el.dataset.id); if (!s || s.qtd <= 0) return toast('Já está zerado');
    sheet(`<div class="xb" style="font-size:18px">${esc(s.nome)}</div><div class="small mut">Na despensa: ${Number(s.qtd)} ${esc(s.unidade)}</div>
      <div class="lb" style="text-align:center;margin-top:16px">Quantos está tirando do estoque?</div>
      <div class="stepper"><button data-act="qtd" data-id="-1" aria-label="Menos" class="menos">−</button><span id="qtdTxt">1</span><button data-act="qtd" data-id="1" aria-label="Mais" class="mais">+</button></div>
      <input type="hidden" id="qtdIn" value="1">
      <button class="btn full" data-act="usei-ok" data-id="${s.id}" style="margin-top:14px;height:52px">Confirmar</button>
      <button class="btn ghost full" data-act="fechar" style="margin-top:8px">Cancelar</button>`);
  },
  async 'usei-ok'(el) {
    const s = S.estoque.find((x) => x.id === +el.dataset.id); if (!s) return;
    const q = Math.min(Number(s.qtd), Math.max(1, +val('qtdIn') || 1));
    s.qtd = Number(s.qtd) - q; fecharSheetUsuario(); render();
    const r1 = await sb.from('itens_estoque').update({ qtd: s.qtd }).eq('id', s.id);
    const r2 = await sb.from('movimentos_estoque').insert({ item_id: s.id, produto: s.nome, qtd: -q, tipo: 'uso' });
    if (r1.error || r2.error) return fail(r1.error || r2.error);
    toast('Saíram ' + q + ' ' + s.unidade + ' · ficam ' + Number(s.qtd));
  },
  qtd(el) { const inp = document.getElementById('qtdIn'); const n = Math.max(1, (+inp.value || 1) + +el.dataset.id); inp.value = n; document.getElementById('qtdTxt').textContent = n; if (document.getElementById('embIn')) S.embTot?.(); },
  scan: (el) => abrirScanner(el.dataset.id ? +el.dataset.id : null),
  'ean-ok': (el) => { const v = val('eanIn'); if (v) { stopCam(); posLeitura(v, el.dataset.id ? +el.dataset.id : null); } },
  async 'confirma-leitura'(el) {
    const q = Number(String(val('qtdIn')).replace(',', '.')); if (!(q > 0)) return toast('Quantidade inválida');
    const ean = el.dataset.ean; let item = el.dataset.id ? S.estoque.find((s) => s.id === +el.dataset.id) : null;
    const emb = Math.max(1, Math.round(+String(val('embIn')).replace(',', '.') || 1));
    try {
      if (!item) {
        if (document.getElementById('ctrl')?.checked) {
          const sel = val('itemSel');
          if (sel && sel !== 'novo') item = S.estoque.find((s) => s.id === +sel);
          else {
            const nome = val('nomeProd'); if (!nome) return toast('Informe o nome do item');
            const cap = Number(String(val('cap')).replace(',', '.')) || 1;
            const { data, error } = await sb.from('itens_estoque').insert({ nome, qtd: 0, capacidade: cap }).select().single();
            if (error) throw error; item = data;
          }
          await vincularEan(ean, item, el.dataset.nome, emb);
        } else {
          const nome = el.dataset.nome || 'Código ' + ean;
          const { error } = await sb.from('movimentos_estoque').insert({ produto: nome, ean, qtd: q, tipo: 'entrada', baixa_consumo: true });
          if (error) throw error; fecharSheetUsuario(); return toast(q + ' un. registrada nas baixas');
        }
      }
      if ((S.embs?.[ean] || 1) !== emb) await vincularEan(ean, item, el.dataset.nome, emb);
      const unid = q * emb, nova = Number(item.qtd) + unid;
      const r1 = await sb.from('itens_estoque').update({ qtd: nova }).eq('id', item.id);
      const r2 = await sb.from('movimentos_estoque').insert({ item_id: item.id, produto: el.dataset.nome || item.nome, ean, qtd: q, qtd_unid: unid, tipo: 'entrada', baixa_consumo: true });
      if (r1.error || r2.error) throw r1.error || r2.error;
      closeSheet(); toast('+' + unid + ' ' + item.unidade + ' em ' + item.nome + ' · baixa de ' + q + ' pct'); await loadEstoque(); render();
    } catch (e) { fail(e); }
  },
  async baixas() {
    const { data, error } = await sb.from('movimentos_estoque').select('*').eq('baixa_consumo', true).order('criado_em', { ascending: false }).limit(60);
    if (error) return fail(error); baixasCache = data; S.estoqueView = 'baixas'; render();
  },
  async 'baixa-excluir'(el) {
    if (el.dataset.ok !== '1') { el.dataset.ok = '1'; el.textContent = 'Confirmar'; return; }
    const b = baixasCache.find((x) => x.id === +el.dataset.id); if (!b) return;
    if (b.item_id) {
      const { data: it } = await sb.from('itens_estoque').select('qtd').eq('id', b.item_id).maybeSingle();
      if (it) { const r = await sb.from('itens_estoque').update({ qtd: Math.max(0, Number(it.qtd) - Number(b.qtd)) }).eq('id', b.item_id); if (r.error) return fail(r.error); }
    }
    const { error } = await sb.from('movimentos_estoque').delete().eq('id', b.id); if (error) return fail(error);
    baixasCache = baixasCache.filter((x) => x.id !== b.id); toast('Baixa excluída'); await loadEstoque(); render();
  },
  'estoque-lista': () => { S.estoqueView = 'lista'; render(); },

  async conciliar() {
    if (!CONC_URL) return toast('Conciliação ainda não ligada ao Drive');
    S.conc.rodando = true; render();
    try {
      const { arquivos } = await chamarScript('listar');
      if (!arquivos.length) { toast('Nenhum arquivo na pasta Conciliação'); return; }
      const [{ data: regras }, { data: cartoes }] = await Promise.all([sb.from('regras_categoria').select('*'), sb.from('cartoes').select('*')]);
      const res = [];
      for (const a of arquivos) { try { res.push(await processarArquivo(a, regras || [], cartoes || [])); } catch (e) { console.error(e); res.push({ nome: a.nome, erro: e.message || String(e) }); } }
      const okIds = arquivos.filter((a, i) => res[i]?.ok).map((a) => a.id);
      if (okIds.length) await chamarScript('arquivar', { ids: okIds });
      await Promise.all([loadConc(), loadContas()]);
      sheet(`<div class="xb" style="font-size:18px">Conciliação feita</div>
        ${res.map((r) => `<div class="card" style="margin-top:10px"><div class="b">${esc(r.conta || r.nome)}</div><div class="small ${r.erro ? '' : 'mut'}" style="${r.erro ? 'color:var(--bad)' : ''}">${r.erro ? 'Erro: ' + esc(r.erro) : r.pulado ? 'Pulado' : r.novos + ' lançamento(s) novo(s)' + (r.esclarecer ? ' · ' + r.esclarecer + ' para esclarecer' : '')}</div></div>`).join('')}
        <div class="small mut2" style="margin-top:8px">${okIds.length} arquivo(s) movido(s) para a pasta Feito.</div>
        <button class="btn full" data-act="fechar" style="margin-top:14px">OK</button>`);
    } catch (e) { fail(e); } finally { S.conc.rodando = false; render(); }
  },
  'esc-cat'(el) { el.parentElement.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b === el)); el.closest('.card').dataset.cat = el.dataset.cat; },
  async 'esc-ok'(el) {
    const id = +el.dataset.id, card = document.getElementById('esc' + id), cat = card?.dataset.cat;
    if (!cat) return toast('Escolha uma categoria');
    const t = S.conc.pend.find((x) => x.id === id); const obs = val('escObs' + id) || null;
    const r = await sb.from('transacoes').update({ categoria: cat, obs, status: 'ok' }).eq('id', id); if (r.error) return fail(r.error);
    if (document.getElementById('escLem' + id)?.checked) {
      const padrao = chaveMemo(t.memo);
      const { data: ex } = await sb.from('regras_categoria').select('id').eq('padrao', padrao).is('valor', null).maybeSingle();
      if (ex) await sb.from('regras_categoria').update({ categoria: cat, obs }).eq('id', ex.id); else await sb.from('regras_categoria').insert({ padrao, categoria: cat, obs });
      const outros = S.conc.pend.filter((x) => x.id !== id && String(x.memo).toUpperCase().includes(padrao.toUpperCase())).map((x) => x.id);
      if (outros.length) await sb.from('transacoes').update({ categoria: cat, status: 'ok' }).in('id', outros);
      toast(outros.length ? 'Salvo · mais ' + outros.length + ' igual(is) resolvido(s)' : 'Salvo');
    } else toast('Salvo');
    await loadConc(); render();
  },
  'contas-tab': async (el) => { S.contasTab = el.dataset.id; render(); if (el.dataset.id === 'conc') { await loadConc().catch(fail); render(); } },
  async mes(el) { S.comp = new Date(S.comp.getFullYear(), S.comp.getMonth() + +el.dataset.id, 1); S.contasMes = null; render(); await loadContas().catch(fail); render(); },
  paguei(el) {
    const l = S.contasMes.lanc.find((x) => x.id === +el.dataset.id);
    sheet(`<div class="xb" style="font-size:18px">${esc(l.contas?.nome)}</div><label class="lb" for="vp">Valor pago</label>
      <input class="in" id="vp" inputmode="decimal" value="${String(l.valor).replace('.', ',')}">
      <button class="btn full" data-act="paguei-ok" data-id="${l.id}" style="margin-top:14px">Confirmar pagamento</button>
      <button class="btn ghost full" data-act="fechar" style="margin-top:8px">Cancelar</button>`);
  },
  async 'paguei-ok'(el) {
    const v = Number(String(val('vp')).replace(/\./g, '').replace(',', '.'));
    const { error } = await sb.from('lancamentos_conta').update({ pago: true, pago_em: new Date().toISOString(), valor_pago: v, quem: S.membro.nome, origem: 'app' }).eq('id', +el.dataset.id);
    if (error) return fail(error); closeSheet(); await loadContas(); render();
  },
  async desfazer(el) {
    const { error } = await sb.from('lancamentos_conta').update({ pago: false, pago_em: null, valor_pago: null }).eq('id', +el.dataset.id);
    if (error) return fail(error); await loadContas(); render();
  },
  'nova-conta'() {
    sheet(`<div class="xb" style="font-size:18px">Nova conta</div>
      <label class="lb" for="cn">Nome</label><input class="in" id="cn">
      <label class="lb" for="cv">Valor</label><input class="in" id="cv" inputmode="decimal">
      <label class="lb" for="cd">Dia do vencimento</label><input class="in" id="cd" inputmode="numeric">
      <label class="lb" for="ct">Tipo</label><select class="in" id="ct"><option value="fixa">Fixa (todo mês)</option><option value="avulsa">Só este mês</option></select>
      <button class="btn full" data-act="nova-conta-ok" style="margin-top:14px">Salvar</button>`);
  },
  async 'nova-conta-ok'() {
    const nome = val('cn'), valor = Number(String(val('cv')).replace(/\./g, '').replace(',', '.')), dia = +val('cd'), tipo = val('ct');
    if (!nome || !(valor > 0) || !(dia >= 1 && dia <= 31)) return toast('Preencha nome, valor e dia');
    const { data, error } = await sb.from('contas').insert({ nome, valor_previsto: valor, dia_vencimento: dia, tipo }).select().single();
    if (error) return fail(error);
    if (tipo === 'avulsa') await sb.from('lancamentos_conta').insert({ conta_id: data.id, competencia: isoDate(S.comp), valor });
    closeSheet(); await loadContas(); render();
  },
  'nova-entrada'() {
    sheet(`<div class="xb" style="font-size:18px">Nova entrada</div>
      <label class="lb" for="en">Descrição</label><input class="in" id="en">
      <label class="lb" for="ev">Valor</label><input class="in" id="ev" inputmode="decimal">
      <button class="btn full" data-act="nova-entrada-ok" style="margin-top:14px">Salvar</button>`);
  },
  async 'nova-entrada-ok'() {
    const nome = val('en'), valor = Number(String(val('ev')).replace(/\./g, '').replace(',', '.'));
    if (!nome || !(valor > 0)) return toast('Preencha descrição e valor');
    const { error } = await sb.from('entradas').insert({ nome, valor, competencia: isoDate(S.comp) });
    if (error) return fail(error); closeSheet(); await loadContas(); render();
  },
  'nova-compra'() {
    sheet(`<div class="xb" style="font-size:18px">Compra no cartão</div>
      <label class="lb" for="kc">Cartão</label><select class="in" id="kc">${S.contasMes.cartoes.map((k) => `<option value="${k.id}">${esc(k.nome)}</option>`).join('')}</select>
      <label class="lb" for="kd">Descrição</label><input class="in" id="kd">
      <label class="lb" for="kv">Valor de cada parcela</label><input class="in" id="kv" inputmode="decimal">
      <label class="lb" for="kp">Número de parcelas</label><input class="in" id="kp" inputmode="numeric" value="1">
      <button class="btn full" data-act="nova-compra-ok" style="margin-top:14px">Salvar</button>`);
  },
  async 'nova-compra-ok'() {
    const cartao_id = +val('kc'), descricao = val('kd'), vp = Number(String(val('kv')).replace(/\./g, '').replace(',', '.')), n = Math.max(1, +val('kp') || 1);
    if (!descricao || !(vp > 0)) return toast('Preencha descrição e valor');
    const rows = Array.from({ length: n }, (_, i) => ({ cartao_id, descricao, valor_parcela: vp, parcela: i + 1, total_parcelas: n,
      mes_fatura: isoDate(new Date(S.comp.getFullYear(), S.comp.getMonth() + i, 1)) }));
    const { error } = await sb.from('compras_cartao').insert(rows);
    if (error) return fail(error); closeSheet(); await loadContas(); render();
  },
  'novo-parc'() {
    sheet(`<div class="xb" style="font-size:18px">Parcelamento / dívida</div>
      <label class="lb" for="pn">Nome</label><input class="in" id="pn">
      <label class="lb" for="pv">Valor da parcela</label><input class="in" id="pv" inputmode="decimal">
      <label class="lb" for="pt">Total de parcelas</label><input class="in" id="pt" inputmode="numeric">
      <label class="lb" for="pp">Já pagas</label><input class="in" id="pp" inputmode="numeric" value="0">
      <button class="btn full" data-act="novo-parc-ok" style="margin-top:14px">Salvar</button>`);
  },
  async 'novo-parc-ok'() {
    const nome = val('pn'), v = Number(String(val('pv')).replace(/\./g, '').replace(',', '.')), t = +val('pt'), p = +val('pp') || 0;
    if (!nome || !(v > 0) || !(t > 0)) return toast('Preencha nome, valor e parcelas');
    const { error } = await sb.from('parcelados').insert({ nome, valor_parcela: v, total_parcelas: t, pagas: p });
    if (error) return fail(error); closeSheet(); await loadContas(); render();
  },
  async 'parc-pagar'(el) {
    const d = S.contasMes.parcelados.find((x) => x.id === +el.dataset.id);
    const { error } = await sb.from('parcelados').update({ pagas: d.pagas + 1 }).eq('id', d.id);
    if (error) return fail(error); await loadContas(); render();
  },

  'manut-tab': (el) => { S.manutTab = el.dataset.id; render(); },
  async 'manut-open'(el) {
    S.manutSel = +el.dataset.id;
    const { data, error } = await sb.from('historico_manutencao').select('*').eq('aparelho_id', S.manutSel).order('feito_em', { ascending: false }).limit(50);
    if (error) return fail(error); histCache = data;
    if (S.manut.find((x) => x.id === S.manutSel)?.nome === 'Carro') await loadAbast();
    render(); window.scrollTo(0, 0);
  },
  abastecer(el) {
    const ult = abastCache.length ? [...abastCache].sort((x, y) => y.km - x.km)[0] : null;
    sheet(`<div class="xb" style="font-size:18px">Abastecimento</div>
      <div class="seg" style="grid-template-columns:1fr 1fr;margin-top:10px"><button data-act="abast-comb" data-id="Etanol" class="${(ult?.combustivel || 'Etanol') === 'Etanol' ? 'on' : ''}">Etanol</button><button data-act="abast-comb" data-id="Gasolina" class="${ult?.combustivel === 'Gasolina' ? 'on' : ''}">Gasolina</button></div>
      <input type="hidden" id="abComb" value="${esc(ult?.combustivel || 'Etanol')}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div><label class="lb" for="abL">Litros</label><input class="in" id="abL" inputmode="decimal" placeholder="45,67"></div>
        <div><label class="lb" for="abV">Valor R$</label><input class="in" id="abV" inputmode="decimal" placeholder="216,02"></div></div>
      <label class="lb" for="abK">Km no painel</label><input class="in" id="abK" inputmode="numeric" placeholder="${ult ? ult.km : ''}">
      <label class="between card" style="margin:10px 0 0;cursor:pointer"><span class="b">Encheu o tanque</span><span class="switch"><input type="checkbox" id="abCheio" checked><span></span></span></label>
      <label class="lb" for="abG">Gasolina no posto R$/L (opcional)</label><input class="in" id="abG" inputmode="decimal">
      <label class="lb" for="abP">Posto</label><input class="in" id="abP" value="${esc(ult?.posto || '')}">
      <label class="lb" for="abPg">Pagamento</label><select class="in" id="abPg"><option value="">Pix / dinheiro</option>${cartoesCache.map((k) => `<option value="${k.id}" ${k.nome === 'Nubank' ? 'selected' : ''}>Cartão ${esc(k.nome)}</option>`).join('')}</select>
      <button class="btn full" data-act="abastecer-ok" style="margin-top:14px;height:52px">Salvar</button>
      <button class="btn ghost full" data-act="fechar" style="margin-top:8px">Cancelar</button>`);
  },
  'abast-comb'(el) { document.getElementById('abComb').value = el.dataset.id; el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); },
  async 'abastecer-ok'() {
    const litros = num(val('abL')), valor = num(val('abV')), km = Math.round(num(val('abK'))), g = num(val('abG'));
    if (!(litros > 0) || !(valor > 0) || !(km > 0)) return toast('Preencha litros, valor e km');
    const combustivel = val('abComb'), posto = val('abP') || null, cartao = val('abPg');
    const { error } = await sb.from('abastecimentos').insert({ combustivel, litros, valor, km, preco_litro: Math.round(valor / litros * 1000) / 1000,
      tanque_cheio: document.getElementById('abCheio').checked, posto, ref_gasolina: g > 0 ? g : null });
    if (error) return fail(error);
    if (cartao) {
      const k = cartoesCache.find((x) => x.id === +cartao); const d = today();
      const r = await sb.from('compras_cartao').insert({ cartao_id: k.id, descricao: 'Abastecimento ' + combustivel.toLowerCase(), detalhe: (posto ? posto + ' · ' : '') + fmtN(litros, 2) + ' L · compra em ' + d.toLocaleDateString('pt-BR').slice(0, 5),
        valor_parcela: valor, parcela: 1, total_parcelas: 1, mes_fatura: mesFatura(k, d) });
      if (r.error) return fail(r.error);
    }
    closeSheet(); await loadAbast(); render(); toast('Abastecimento salvo' + (cartao ? ' e lançado no cartão' : ''));
  },
  async 'abast-del'(el) {
    if (el.dataset.ok !== '1') { el.dataset.ok = '1'; el.textContent = 'Toque de novo'; return; }
    const { error } = await sb.from('abastecimentos').delete().eq('id', +el.dataset.id);
    if (error) return fail(error); await loadAbast(); render(); toast('Excluído (se foi no cartão, apague lá em Contas)');
  },
  'manut-back': () => { S.manutSel = null; render(); },
  async limpei(el) {
    const t = S.manut.flatMap((a) => a.tarefas_manutencao).find((x) => x.id === +el.dataset.id);
    const hoje = isoDate(today());
    const r1 = await sb.from('tarefas_manutencao').update({ ultima_em: hoje }).eq('id', t.id);
    const r2 = await sb.from('historico_manutencao').insert({ aparelho_id: +el.dataset.ap, tarefa_id: t.id, oque: t.nome, feito_em: hoje });
    if (r1.error || r2.error) return fail(r1.error || r2.error);
    if (/galão/i.test(t.nome)) {
      const vis = emVisita(t);
      if (vis) await sb.from('historico_manutencao').update({ oque: 'Trocar galão (visita)' }).eq('tarefa_id', t.id).eq('feito_em', hoje);
      const { data: h } = await sb.from('historico_manutencao').select('feito_em, oque').eq('tarefa_id', t.id).order('feito_em', { ascending: false }).limit(20);
      const ds = (h || []).map((x) => ({ d: new Date(x.feito_em + 'T00:00:00'), v: /visita/.test(x.oque) }));
      const gaps = ds.slice(1).map((x, i) => ({ g: daysBetween(x.d, ds[i].d), v: ds[i].v })).filter((x) => x.g > 0 && x.v === vis).slice(0, 5).map((x) => x.g);
      if (gaps.length) { const media = Math.max(1, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)); await sb.from('tarefas_manutencao').update(vis ? { cada_dias_visita: media } : { cada_dias: media }).eq('id', t.id); toast('Galão trocado · média de ' + media + ' dias por galão' + (vis ? ' com visita' : '')); }
      else toast('Galão trocado'); await loadManut(); render(); return;
    }
    toast('Registrado: ' + t.nome.toLowerCase()); await loadManut(); render();
  },
  async visita(el) {
    const h = isoDate(today()); const on = el.dataset.on === '1';
    const ontem = isoDate(new Date(today().getTime() - 86400000));
    const { error } = await sb.from('tarefas_manutencao').update(on ? { visita_de: h, visita_ate: null } : { visita_ate: ontem }).eq('id', +el.dataset.id);
    if (error) return fail(error); toast(on ? 'Modo visita ligado' : 'Voltou à rotina normal'); await loadManut(); render();
  },
  tecnica(el) {
    sheet(`<div class="xb" style="font-size:18px">Manutenção técnica feita</div>
      <label class="lb" for="td">Data</label><input class="in" id="td" type="date" value="${isoDate(today())}">
      <label class="lb" for="tv">Valor pago (opcional)</label><input class="in" id="tv" inputmode="decimal">
      <label class="lb" for="to">Observação (opcional)</label><input class="in" id="to" placeholder="Ex.: higienização completa">
      <button class="btn full" data-act="tecnica-ok" data-id="${el.dataset.id}" data-ap="${el.dataset.ap}" style="margin-top:14px">Salvar</button>`);
  },
  async 'tecnica-ok'(el) {
    const data = val('td') || isoDate(today()); const vTxt = val('tv'); const obs = val('to');
    const valor = vTxt ? Number(vTxt.replace(/\./g, '').replace(',', '.')) : null;
    const r1 = await sb.from('tarefas_manutencao').update({ ultima_em: data }).eq('id', +el.dataset.id);
    const r2 = await sb.from('historico_manutencao').insert({ aparelho_id: +el.dataset.ap, tarefa_id: +el.dataset.id, oque: 'Manutenção técnica' + (obs ? ' · ' + obs : ''), valor, feito_em: data });
    if (r1.error || r2.error) return fail(r1.error || r2.error); closeSheet(); await loadManut(); render();
  },
  'data-ultima'(el) {
    sheet(`<div class="xb" style="font-size:18px">Quando foi a última vez?</div>
      <input class="in" id="du" type="date" value="${isoDate(today())}" style="margin-top:12px">
      <button class="btn full" data-act="data-ultima-ok" data-id="${el.dataset.id}" style="margin-top:14px">Salvar</button>`);
  },
  async 'data-ultima-ok'(el) {
    const d = val('du'); if (!d) return;
    const { error } = await sb.from('tarefas_manutencao').update({ ultima_em: d }).eq('id', +el.dataset.id);
    if (error) return fail(error); closeSheet(); await loadManut(); render();
  },
  'novo-aparelho'() {
    const ar = S.manutTab === 'ar';
    sheet(`<div class="xb" style="font-size:18px">${ar ? 'Novo ar-condicionado' : 'Novo item da casa'}</div>
      <label class="lb" for="an">Nome</label><input class="in" id="an" placeholder="${ar ? 'Ar do escritório' : 'Filtro de água'}">
      <label class="lb" for="ai">Detalhe (opcional)</label><input class="in" id="ai" placeholder="${ar ? '12.000 BTUs · Wi-Fi' : 'Cozinha'}">
      ${ar ? '' : `<label class="lb" for="at">Tarefa</label><input class="in" id="at" placeholder="Trocar refil">
      <label class="lb" for="ac">A cada quantos dias</label><input class="in" id="ac" inputmode="numeric" value="180">`}
      <button class="btn full" data-act="novo-aparelho-ok" style="margin-top:14px">Salvar</button>`);
  },
  async 'novo-aparelho-ok'() {
    const ar = S.manutTab === 'ar'; const nome = val('an'); if (!nome) return toast('Informe o nome');
    const { data, error } = await sb.from('aparelhos').insert({ nome, info: val('ai') || null, grupo: ar ? 'ar' : 'outros' }).select().single();
    if (error) return fail(error);
    const tarefas = ar ? [{ aparelho_id: data.id, nome: 'Limpar telinha (filtro)', cada_dias: 30 }, { aparelho_id: data.id, nome: 'Manutenção técnica', tecnica: true, cada_dias: 180 }]
      : [{ aparelho_id: data.id, nome: val('at') || 'Manutenção', cada_dias: +val('ac') || 180 }];
    const r = await sb.from('tarefas_manutencao').insert(tarefas); if (r.error) return fail(r.error);
    closeSheet(); await loadManut(); render();
  }
};

/* ---------- PASTA DA FAMÍLIA (saúde e documentos) ---------- */
const TIPOS = {
  saude: [
    ['Consulta', 'ti-stethoscope', 1], ['Receita', 'ti-prescription', 2], ['Pedido de exame', 'ti-clipboard-list', 1],
    ['Resultado de exame', 'ti-microscope', 3], ['Vacina', 'ti-vaccine', 3], ['Laudo / atestado', 'ti-report-medical', 5], ['Outro', 'ti-file', 4]
  ],
  documento: [
    ['RG', 'ti-id', 4], ['CPF', 'ti-id-badge-2', 4], ['Certidão de nascimento', 'ti-file-certificate', 4], ['Certidão de casamento', 'ti-file-certificate', 4],
    ['CNH', 'ti-car', 4], ['Cartão SUS', 'ti-heart-handshake', 3], ['Convênio / plano de saúde', 'ti-heart-handshake', 3], ['Título de eleitor', 'ti-checkbox', 4], ['Outro', 'ti-file', 4]
  ]
};
function tipoInfo(area, tipo) { return TIPOS[area].find((t) => t[0] === tipo) || TIPOS[area][TIPOS[area].length - 1]; }
const PASTA_TEMPO = 5 * 60 * 1000;
S.pasta = { pessoas: [], regs: [] }; S.pastaPessoa = 'todos'; S.pastaArea = 'saude'; S.pastaBusca = ''; S.pastaSel = null; S.pastaOk = 0;
let anexosCache = [], urlsCache = {};

async function bioVerificar() {
  const id = localStorage.getItem(BIO_KEY); if (!id) return true;
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: unb64(id) }], userVerification: 'required', timeout: 60000 } });
    return true;
  } catch { return false; }
}
async function loadPasta() {
  const [p, r] = await Promise.all([
    sb.from('pessoas').select('*').eq('ativo', true).order('ordem'),
    sb.from('pasta_registros').select('*, pasta_anexos(count)').order('data', { ascending: false, nullsFirst: false }).order('id', { ascending: false })
  ]);
  if (p.error) throw p.error; if (r.error) throw r.error;
  S.pasta = { pessoas: p.data, regs: r.data };
}
function nomePessoa(id) { return S.pasta.pessoas.find((p) => p.id === id)?.nome || ''; }
function pastaFiltrados() {
  const q = S.pastaBusca.trim().toLowerCase();
  return S.pasta.regs.filter((r) => {
    if (S.pastaPessoa !== 'todos' && r.pessoa_id !== S.pastaPessoa) return false;
    if (!q && r.area !== S.pastaArea) return false;
    if (!q) return true;
    return [r.tipo, r.titulo, r.profissional, r.obs, nomePessoa(r.pessoa_id)].some((x) => (x || '').toLowerCase().includes(q));
  });
}
function cardRegistro(r) {
  const [, ic, cor] = tipoInfo(r.area, r.tipo);
  const n = r.pasta_anexos?.[0]?.count || 0;
  const sub = [r.data ? fmtDate(r.data) : '', S.pastaPessoa === 'todos' || S.pastaBusca ? nomePessoa(r.pessoa_id) : '', r.profissional || '', n ? n + (n === 1 ? ' anexo' : ' anexos') : 'sem anexo'].filter(Boolean).join(' · ');
  return `<button class="card row" data-act="pasta-open" data-id="${r.id}" style="width:100%;text-align:left;color:inherit">
    <div class="pi" style="background:var(--i${cor}bg);color:var(--i${cor})"><i class="ti ${ic}" aria-hidden="true"></i></div>
    <div style="flex:1;min-width:0"><div class="b">${esc(r.tipo)}${r.titulo ? ' · ' + esc(r.titulo) : ''}</div><div class="small mut2">${esc(sub)}</div></div>
    <span class="mut">›</span></button>`;
}
function pastaListaHtml() {
  const regs = pastaFiltrados();
  if (!regs.length) return `<div class="card mut small">${S.pastaBusca ? 'Nada encontrado para essa busca.' : S.pastaArea === 'saude' ? 'Nenhum registro de saúde ainda. Toque em + para adicionar uma consulta, receita ou exame.' : 'Nenhum documento ainda. Toque em + para guardar RG, CPF, certidão…'}</div>`;
  if (S.pastaArea === 'documento' && !S.pastaBusca) return regs.map(cardRegistro).join('');
  let html = '', mes = '';
  for (const r of regs) {
    const m = r.data ? MESES[new Date(r.data + 'T12:00:00').getMonth()].toUpperCase() + ' ' + r.data.slice(0, 4) : 'SEM DATA';
    if (m !== mes) { html += `<div class="sec">${m}</div>`; mes = m; }
    html += cardRegistro(r);
  }
  return html;
}
function telaPasta() {
  if (S.pastaSel) return telaPastaDetalhe();
  const chip = (id, nome) => `<button class="chip ${S.pastaPessoa === id ? 'on' : ''}" data-act="pasta-pessoa" data-id="${id}">${esc(nome)}</button>`;
  const seg = (id, l) => `<button data-act="pasta-area" data-id="${id}" class="${S.pastaArea === id ? 'on' : ''}">${l}</button>`;
  return `<div class="between"><div><div class="brand">HOMEIA</div><h1>Pasta da família</h1></div>
      <button class="btn" data-act="pasta-novo" aria-label="Novo registro" style="width:44px;padding:0;font-size:22px"><i class="ti ti-plus" aria-hidden="true"></i></button></div>
    ${S.pastaArea === 'ciclo' ? '' : `<input class="in" id="pastaBusca" type="search" placeholder="Buscar: receita, hemograma, RG…" value="${esc(S.pastaBusca)}" style="margin-top:14px">`}
    <div class="chips">${chip('todos', 'Todos')}${S.pasta.pessoas.map((p) => chip(p.id, p.nome)).join('')}</div>
    ${S.pastaPessoa === amandaId() ? (S.pastaArea === 'ciclo' ? telaCiclo() : `<div class="seg" style="grid-template-columns:1fr 1fr 1fr">${seg('saude', 'Saúde')}${seg('documento', 'Documentos')}${seg('ciclo', 'Ciclo')}</div><div id="pastaLista">${pastaListaHtml()}</div>`)
      : `<div class="seg" style="grid-template-columns:1fr 1fr">${seg('saude', 'Saúde')}${seg('documento', 'Documentos')}</div><div id="pastaLista">${pastaListaHtml()}</div>`}`;
}
function telaPastaDetalhe() {
  const r = S.pasta.regs.find((x) => x.id === S.pastaSel);
  if (!r) { S.pastaSel = null; return telaPasta(); }
  const [, ic, cor] = tipoInfo(r.area, r.tipo);
  const vinc = r.vinculo_id ? S.pasta.regs.find((x) => x.id === r.vinculo_id) : null;
  const filhos = S.pasta.regs.filter((x) => x.vinculo_id === r.id);
  const linha = (l, v) => v ? `<div class="between" style="padding:9px 0;border-bottom:1px solid var(--line)"><span class="mut small">${l}</span><span style="text-align:right">${v}</span></div>` : '';
  const imgs = anexosCache.filter((a) => (a.mime || '').startsWith('image/'));
  const outros = anexosCache.filter((a) => !(a.mime || '').startsWith('image/'));
  return `<button class="btn sm ghost" data-act="pasta-back">‹ Voltar</button>
    <div class="row" style="margin-top:14px"><div class="pi" style="background:var(--i${cor}bg);color:var(--i${cor});width:48px;height:48px;font-size:24px"><i class="ti ${ic}" aria-hidden="true"></i></div>
      <div><h1 style="font-size:22px">${esc(r.tipo)}</h1><div class="mut small">${esc(nomePessoa(r.pessoa_id))}</div></div></div>
    <div class="card" style="margin-top:14px;padding-top:4px;padding-bottom:4px">
      ${linha('Descrição', esc(r.titulo))}${linha('Data', r.data ? fmtDate(r.data) : '')}${linha(r.area === 'saude' ? 'Médico / local' : 'Número / órgão', esc(r.profissional))}
      ${linha('Ligado a', vinc ? `<button class="btn sm ghost" data-act="pasta-open" data-id="${vinc.id}">${esc(vinc.tipo)} ${vinc.data ? fmtDate(vinc.data) : ''}</button>` : '')}
      ${r.obs ? `<div style="padding:10px 0"><div class="mut small">Observação</div><div style="white-space:pre-wrap;margin-top:4px">${esc(r.obs)}</div></div>` : ''}
      <div class="small mut2" style="padding:8px 0">Registrado por ${esc(r.quem || '')} em ${fmtDate(r.criado_em)}</div></div>
    ${filhos.length ? `<div class="sec">LIGADOS A ESTE REGISTRO</div>${filhos.map(cardRegistro).join('')}` : ''}
    <div class="between"><div class="sec">ANEXOS</div><button class="btn sm" data-act="pasta-anexar" data-id="${r.id}"><i class="ti ti-paperclip" aria-hidden="true"></i> Anexar</button></div>
    ${imgs.length ? `<div class="thumbs">${imgs.map((a) => `<button data-act="pasta-ver" data-id="${a.id}" style="padding:0;border:none;background:none"><img src="${urlsCache[a.caminho] || ''}" alt="${esc(a.nome)}"></button>`).join('')}</div>` : ''}
    ${outros.map((a) => `<button class="card row" data-act="pasta-ver" data-id="${a.id}" style="width:100%;text-align:left;color:inherit;margin-top:8px"><i class="ti ti-file-type-pdf" style="font-size:24px;color:var(--bad)" aria-hidden="true"></i><span style="flex:1">${esc(a.nome)}</span><span class="mut">Abrir</span></button>`).join('')}
    ${anexosCache.length ? '' : '<div class="card mut small">Nenhum anexo ainda. Tire uma foto ou escolha um PDF.</div>'}
    <div class="grid2" style="margin-top:18px"><button class="btn ghost" data-act="pasta-editar" data-id="${r.id}">Editar</button><button class="btn ghost" data-act="pasta-excluir" data-id="${r.id}" style="color:var(--bad)">Excluir</button></div>`;
}
async function abrirDetalhe(id) {
  S.pastaSel = id; anexosCache = [];
  const { data, error } = await sb.from('pasta_anexos').select('*').eq('registro_id', id).order('id');
  if (error) return fail(error);
  anexosCache = data;
  const imgs = data.filter((a) => (a.mime || '').startsWith('image/') && !urlsCache[a.caminho]);
  if (imgs.length) {
    const { data: urls } = await sb.storage.from('pasta').createSignedUrls(imgs.map((a) => a.caminho), 600);
    (urls || []).forEach((u) => { if (u.signedUrl) urlsCache[u.path] = u.signedUrl; });
    setTimeout(() => { urlsCache = {}; }, 9 * 60 * 1000);
  }
  render(); window.scrollTo(0, 0);
}
async function comprimir(file) {
  if (!file.type.startsWith('image/') || file.size < 900000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
async function enviarAnexos(regId, files) {
  let ok = 0;
  for (const f0 of files) {
    const f = await comprimir(f0);
    const nomeSeguro = f.name.normalize('NFD').replace(/[^\w.\-]+/g, '_').slice(-60);
    const caminho = `${regId}/${Date.now()}_${nomeSeguro}`;
    const up = await sb.storage.from('pasta').upload(caminho, f, { contentType: f.type || 'application/octet-stream' });
    if (up.error) { fail(up.error); continue; }
    const ins = await sb.from('pasta_anexos').insert({ registro_id: regId, caminho, nome: f0.name, mime: f.type, tamanho: f.size });
    if (ins.error) { fail(ins.error); continue; }
    ok++;
  }
  return ok;
}
function formRegistro(r) {
  const area = r?.area || S.pastaArea;
  const pessoaPadrao = r?.pessoa_id || (S.pastaPessoa !== 'todos' ? S.pastaPessoa : S.pasta.pessoas.find((p) => p.nome === S.membro?.nome)?.id);
  const consultas = S.pasta.regs.filter((x) => x.area === 'saude' && x.tipo === 'Consulta' && x.id !== r?.id);
  sheet(`<div class="xb" style="font-size:18px">${r ? 'Editar registro' : 'Novo registro'}</div>
    <label class="lb" for="fpP">Pessoa</label><select class="in" id="fpP">${S.pasta.pessoas.map((p) => `<option value="${p.id}" ${p.id === pessoaPadrao ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
    <label class="lb" for="fpA">Onde guardar</label><select class="in" id="fpA" ${r ? 'disabled' : ''}><option value="saude" ${area === 'saude' ? 'selected' : ''}>Saúde</option><option value="documento" ${area === 'documento' ? 'selected' : ''}>Documentos</option></select>
    <label class="lb" for="fpT">Tipo</label><select class="in" id="fpT"></select>
    <label class="lb" for="fpTi">Descrição (opcional)</label><input class="in" id="fpTi" value="${esc(r?.titulo || '')}" placeholder="Ex.: clínico geral, hemograma, frente e verso">
    <label class="lb" for="fpD">Data</label><input class="in" id="fpD" type="date" value="${r?.data || (r ? '' : isoDate(today()))}">
    <label class="lb" for="fpPr" id="fpPrL">Médico / local</label><input class="in" id="fpPr" value="${esc(r?.profissional || '')}">
    <div id="fpVBox"><label class="lb" for="fpV">Ligar a uma consulta (opcional)</label><select class="in" id="fpV"><option value="">Nenhuma</option>${consultas.map((c) => `<option value="${c.id}" data-p="${c.pessoa_id}" ${r?.vinculo_id === c.id ? 'selected' : ''}>${esc(nomePessoa(c.pessoa_id))} · ${c.data ? fmtDate(c.data) : ''} ${esc(c.titulo || '')}</option>`).join('')}</select></div>
    <label class="lb" for="fpO">Observação (opcional)</label><textarea class="in" id="fpO" placeholder="O que o médico disse, remédios, próximos passos…">${esc(r?.obs || '')}</textarea>
    ${r ? '' : `<label class="lb" for="fpF">Anexos (foto ou PDF)</label><input class="in" id="fpF" type="file" accept="image/*,application/pdf" multiple style="padding-top:10px">`}
    <button class="btn full" data-act="pasta-salvar" data-id="${r?.id || ''}" style="margin-top:16px;height:52px">Salvar</button>
    <button class="btn ghost full" data-act="fechar" style="margin-top:8px">Cancelar</button>`);
  const ajusta = () => {
    const a = document.getElementById('fpA').value;
    document.getElementById('fpT').innerHTML = TIPOS[a].map(([t]) => `<option ${t === r?.tipo ? 'selected' : ''}>${t}</option>`).join('');
    document.getElementById('fpPrL').textContent = a === 'saude' ? 'Médico / local' : 'Número / órgão emissor (opcional)';
    document.getElementById('fpVBox').style.display = a === 'saude' ? 'block' : 'none';
  };
  document.getElementById('fpA').addEventListener('change', ajusta); ajusta();
}
async function entrarPasta() {
  if (localStorage.getItem(BIO_KEY) && Date.now() - S.pastaOk > PASTA_TEMPO) {
    if (!(await bioVerificar())) { toast('Biometria necessária para abrir a Pasta'); return false; }
  }
  S.pastaOk = Date.now(); return true;
}
document.addEventListener('input', (e) => {
  if (e.target.id !== 'pastaBusca') return;
  S.pastaBusca = e.target.value;
  const box = document.getElementById('pastaLista'); if (box) box.innerHTML = pastaListaHtml();
});
Object.assign(actions, {
  'pasta-pessoa': (el) => { S.pastaPessoa = el.dataset.id === 'todos' ? 'todos' : +el.dataset.id; if (S.pastaArea === 'ciclo' && S.pastaPessoa !== amandaId()) S.pastaArea = 'saude'; render(); },
  'pasta-area': async (el) => { S.pastaArea = el.dataset.id; if (S.pastaArea === 'ciclo') { S.pastaBusca = ''; await loadCiclo().catch(fail); } render(); },
  'pasta-novo': () => formRegistro(null),
  'pasta-open': async (el) => { await abrirDetalhe(+el.dataset.id); },
  'pasta-back': () => { S.pastaSel = null; render(); },
  'pasta-editar': (el) => formRegistro(S.pasta.regs.find((x) => x.id === +el.dataset.id)),
  async 'pasta-salvar'(el) {
    const id = el.dataset.id ? +el.dataset.id : null;
    const area = document.getElementById('fpA').value;
    const row = { pessoa_id: +val('fpP'), tipo: val('fpT'), titulo: val('fpTi') || null, data: val('fpD') || null,
      profissional: val('fpPr') || null, obs: document.getElementById('fpO').value.trim() || null,
      vinculo_id: area === 'saude' && val('fpV') ? +val('fpV') : null };
    if (!id) row.area = area;
    const files = [...(document.getElementById('fpF')?.files || [])];
    el.textContent = files.length ? 'Enviando anexos…' : 'Salvando…';
    const q = id ? sb.from('pasta_registros').update(row).eq('id', id).select().single() : sb.from('pasta_registros').insert(row).select().single();
    const { data, error } = await q; if (error) return fail(error);
    if (files.length) await enviarAnexos(data.id, files);
    fecharSheetUsuario(); toast('Salvo'); await loadPasta(); await abrirDetalhe(data.id);
  },
  'pasta-anexar'(el) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,application/pdf'; inp.multiple = true;
    inp.onchange = async () => {
      if (!inp.files.length) return;
      toast('Enviando ' + inp.files.length + ' arquivo(s)…');
      const n = await enviarAnexos(+el.dataset.id, [...inp.files]);
      if (n) toast(n + ' anexo(s) salvo(s)');
      await loadPasta(); await abrirDetalhe(+el.dataset.id);
    };
    inp.click();
  },
  async 'pasta-ver'(el) {
    const a = anexosCache.find((x) => x.id === +el.dataset.id); if (!a) return;
    const { data, error } = await sb.storage.from('pasta').createSignedUrl(a.caminho, 300);
    if (error) return fail(error);
    sheet(`<div class="between"><span class="b">${esc(a.nome)}</span><button class="btn sm ghost" data-act="fechar">Fechar</button></div>
      ${(a.mime || '').startsWith('image/') ? `<img src="${data.signedUrl}" alt="" style="width:100%;border-radius:12px;margin-top:12px">` : ''}
      <a class="btn full" href="${data.signedUrl}" target="_blank" rel="noopener" style="display:flex;align-items:center;justify-content:center;margin-top:12px;text-decoration:none">Abrir em tela cheia</a>
      <button class="btn ghost full" data-act="pasta-del-anexo" data-id="${a.id}" style="margin-top:8px;color:var(--bad)">Excluir este anexo</button>
      <div class="small mut2" style="margin-top:8px;text-align:center">O link deste arquivo vale por 5 minutos.</div>`);
  },
  async 'pasta-del-anexo'(el) {
    if (el.dataset.ok !== '1') { el.dataset.ok = '1'; el.textContent = 'Toque de novo para confirmar'; return; }
    const a = anexosCache.find((x) => x.id === +el.dataset.id);
    await sb.storage.from('pasta').remove([a.caminho]);
    const { error } = await sb.from('pasta_anexos').delete().eq('id', a.id); if (error) return fail(error);
    fecharSheetUsuario(); toast('Anexo excluído'); await loadPasta(); await abrirDetalhe(a.registro_id);
  },
  async 'pasta-excluir'(el) {
    if (el.dataset.ok !== '1') { el.dataset.ok = '1'; el.textContent = 'Confirmar exclusão'; return; }
    const id = +el.dataset.id;
    const { data: ax } = await sb.from('pasta_anexos').select('caminho').eq('registro_id', id);
    if (ax?.length) await sb.storage.from('pasta').remove(ax.map((x) => x.caminho));
    const { error } = await sb.from('pasta_registros').delete().eq('id', id); if (error) return fail(error);
    S.pastaSel = null; toast('Registro excluído'); await loadPasta(); render();
  },
  tema(el) {
    const t = el.dataset.id;
    try { localStorage.setItem('homeia_tema', t); } catch {}
    if (t === 'light') document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
    document.querySelector('meta[name=theme-color]').content = t === 'light' ? '#F3F6F4' : '#08130F';
    render();
  }
});

/* ---------- CICLO (Amanda) e relações ---------- */
S.ciclo = { mens: [], rel: [] }; S.cicloMes = firstOfMonth(new Date());
function amandaId() { return S.pasta.pessoas.find((p) => p.nome === 'Amanda')?.id; }
const dISO = (d) => isoDate(d);
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const pD = (s) => new Date(s + 'T00:00:00');
async function loadCiclo() {
  const [m, r] = await Promise.all([
    sb.from('ciclo_menstruacao').select('*, pessoas!inner(nome)').eq('pessoas.nome', 'Amanda').order('inicio'),
    sb.from('relacoes').select('*').order('data')
  ]);
  if (m.error) throw m.error; if (r.error) throw r.error;
  S.ciclo = { mens: m.data, rel: r.data };
}
function cicloCalc() {
  const ms = S.ciclo.mens;
  const starts = ms.map((m) => pD(m.inicio));
  const gaps = []; for (let i = 1; i < starts.length; i++) { const g = daysBetween(starts[i - 1], starts[i]); if (g >= 18 && g <= 45) gaps.push(g); }
  const ult = gaps.slice(-6);
  const media = ult.length ? Math.round(ult.reduce((a, b) => a + b, 0) / ult.length) : 28;
  const durs = ms.filter((m) => m.fim).map((m) => daysBetween(pD(m.inicio), pD(m.fim)) + 1).filter((d) => d > 0 && d <= 12).slice(-6);
  const dur = durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : 5;
  const previstos = [];
  if (starts.length) { let s = addD(starts[starts.length - 1], media); for (let i = 0; i < 8; i++) { previstos.push(s); s = addD(s, media); } }
  const todos = [...starts, ...previstos];
  const ferteis = [];
  for (let i = 1; i < todos.length; i++) { const ov = addD(todos[i], -14); ferteis.push({ ini: addD(ov, -5), fim: addD(ov, 1), ov }); }
  const hoje = today();
  const ultimo = starts[starts.length - 1];
  const prox = previstos.find((p) => p >= hoje) || previstos[0];
  const fertilAtual = ferteis.find((f) => f.fim >= hoje);
  const aberta = ms.length && !ms[ms.length - 1].fim && daysBetween(pD(ms[ms.length - 1].inicio), hoje) <= 12 ? ms[ms.length - 1] : null;
  return { starts, previstos, ferteis, media, dur, ultimo, prox, fertilAtual, aberta, n: ms.length, dia: ultimo ? daysBetween(ultimo, hoje) + 1 : null };
}
function diaInfo(d, c) {
  const k = dISO(d);
  let mens = false, prev = false, fert = false, ov = false;
  for (const m of S.ciclo.mens) { const fim = m.fim ? pD(m.fim) : addD(pD(m.inicio), c.dur - 1); if (d >= pD(m.inicio) && d <= fim) mens = true; }
  if (!mens) for (const p of c.previstos) if (d >= p && d <= addD(p, c.dur - 1)) prev = true;
  for (const f of c.ferteis) { if (d >= f.ini && d <= f.fim) fert = true; if (dISO(f.ov) === k) ov = true; }
  const rels = S.ciclo.rel.filter((r) => r.data === k);
  return { mens, prev, fert, ov, rels };
}
function telaCiclo() {
  const c = cicloCalc();
  const hoje = today();
  const fmtC = (d) => d ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') : '';
  let resumo;
  if (!c.n) resumo = `<div class="b" style="font-size:18px">Comece registrando</div><div class="small">Toque em "Menstruação" no primeiro dia da próxima. Com 2 ou 3 ciclos, as previsões ficam bem mais certas.</div>`;
  else {
    const faltam = c.prox ? daysBetween(hoje, c.prox) : null;
    const fert = c.fertilAtual ? (hoje >= c.fertilAtual.ini ? `Período fértil agora (até ${fmtC(c.fertilAtual.fim)})` : `Período fértil previsto: ${fmtC(c.fertilAtual.ini)} a ${fmtC(c.fertilAtual.fim)}`) : '';
    resumo = `<div class="small">Hoje · ${hoje.getDate()} de ${hoje.toLocaleDateString('pt-BR', { month: 'long' })}</div>
      <div class="xb" style="font-size:24px;margin:2px 0">${c.aberta ? 'Menstruada · dia ' + (daysBetween(pD(c.aberta.inicio), hoje) + 1) : 'Dia ' + c.dia + ' do ciclo'}</div>
      <div class="small">${[fert, faltam != null ? (faltam > 0 ? `próxima menstruação em ~${faltam} dias (${fmtC(c.prox)})` : faltam === 0 ? 'menstruação prevista para hoje' : `menstruação atrasada ${-faltam} dia(s)`) : ''].filter(Boolean).join(' · ')}</div>`;
  }
  const m = S.cicloMes, primeiro = new Date(m.getFullYear(), m.getMonth(), 1), nDias = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  let cal = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => `<div class="mut2" style="font-size:11px">${x}</div>`).join('');
  for (let i = 0; i < primeiro.getDay(); i++) cal += '<div></div>';
  for (let d = 1; d <= nDias; d++) {
    const dt = new Date(m.getFullYear(), m.getMonth(), d), inf = diaInfo(dt, c);
    let st = 'height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;position:relative;border:none;font-size:13px;color:var(--txt);background:none;padding:0;';
    if (inf.mens) st += 'background:var(--i5bg);color:var(--i5);font-weight:700;';
    else if (inf.ov) st += 'background:var(--g2);color:var(--onG);font-weight:700;';
    else if (inf.fert) st += 'background:var(--i3bg);color:var(--i3);';
    if (inf.prev) st += 'outline:1.5px dashed var(--i5);outline-offset:-2px;color:var(--i5);';
    if (dISO(dt) === dISO(hoje)) st += 'box-shadow:inset 0 0 0 2px var(--txt);';
    const semP = inf.rels.some((r) => !r.preservativo);
    const dot = inf.rels.length ? `<span style="position:absolute;bottom:3px;width:6px;height:6px;border-radius:50%;${semP ? 'background:none;border:1.5px solid #C23F7A' : 'background:#C23F7A'}"></span>` : '';
    cal += `<button data-act="ciclo-dia" data-id="${dISO(dt)}" style="${st}">${d}${dot}</button>`;
  }
  const leg = (sw, t) => `<span class="row" style="gap:5px">${sw}${t}</span>`;
  return `<div class="seg" style="grid-template-columns:1fr 1fr 1fr">${['saude:Saúde', 'documento:Documentos', 'ciclo:Ciclo'].map((x) => { const [id, l] = x.split(':'); return `<button data-act="pasta-area" data-id="${id}" class="${S.pastaArea === id ? 'on' : ''}">${l}</button>`; }).join('')}</div>
    <div class="card" style="background:var(--i5bg);border-color:transparent;color:var(--i5)">${resumo}</div>
    <div class="grid2" style="margin-bottom:10px">
      <button class="btn" data-act="ciclo-mens" style="background:#C23F3F;color:#fff"><i class="ti ti-droplet" aria-hidden="true"></i> ${c.aberta ? 'Menstruação terminou' : 'Menstruação começou'}</button>
      <button class="btn ghost" data-act="ciclo-rel" data-id="${dISO(hoje)}" style="color:#C23F7A;border-color:#C23F7A"><i class="ti ti-heart" aria-hidden="true"></i> Relação</button></div>
    <div class="card">
      <div class="between" style="margin-bottom:10px"><button class="btn sm ghost" data-act="ciclo-mes" data-id="-1" aria-label="Mês anterior">‹</button>
        <span class="b" style="text-transform:capitalize">${m.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span>
        <button class="btn sm ghost" data-act="ciclo-mes" data-id="1" aria-label="Próximo mês">›</button></div>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center">${cal}</div>
      <div class="row small mut" style="flex-wrap:wrap;gap:10px;margin-top:12px">
        ${leg('<i style="width:10px;height:10px;border-radius:3px;background:var(--i5bg);border:1px solid var(--i5)"></i>', 'Menstruação')}
        ${leg('<i style="width:10px;height:10px;border-radius:3px;background:var(--i3bg)"></i>', 'Fértil')}
        ${leg('<i style="width:10px;height:10px;border-radius:3px;background:var(--g2)"></i>', 'Ovulação')}
        ${leg('<i style="width:10px;height:10px;border-radius:3px;border:1.5px dashed var(--i5)"></i>', 'Prevista')}
        ${leg('<i style="width:6px;height:6px;border-radius:50%;background:#C23F7A"></i>', 'Relação')}
        ${leg('<i style="width:7px;height:7px;border-radius:50%;border:1.5px solid #C23F7A"></i>', 'Sem preservativo')}</div></div>
    <div class="grid2"><div class="card" style="margin:0"><div class="small mut">Ciclo médio</div><div class="xb" style="font-size:18px">${c.media} dias</div></div>
      <div class="card" style="margin:0"><div class="small mut">Duração média</div><div class="xb" style="font-size:18px">${c.dur} dias</div></div></div>
    <div class="small mut2" style="margin-top:10px">${c.n < 2 ? 'Médias padrão (28 e 5 dias) até ter mais registros. ' : ''}Previsões são estimativas e não servem como método para evitar gravidez.</div>`;
}
Object.assign(actions, {
  'ciclo-mes': (el) => { S.cicloMes = new Date(S.cicloMes.getFullYear(), S.cicloMes.getMonth() + +el.dataset.id, 1); render(); },
  'ciclo-mens'() {
    const c = cicloCalc();
    if (c.aberta) sheet(`<div class="xb" style="font-size:18px">Menstruação terminou</div><label class="lb" for="cmD">Último dia</label><input class="in" id="cmD" type="date" value="${dISO(today())}">
      <button class="btn full" data-act="ciclo-mens-ok" data-id="${c.aberta.id}" style="margin-top:14px">Salvar</button>`);
    else sheet(`<div class="xb" style="font-size:18px">Menstruação começou</div><label class="lb" for="cmD">Primeiro dia</label><input class="in" id="cmD" type="date" value="${dISO(today())}">
      <label class="lb" for="cmO">Observação (opcional)</label><input class="in" id="cmO" placeholder="Cólica, fluxo intenso…">
      <button class="btn full" data-act="ciclo-mens-ok" style="margin-top:14px">Salvar</button>`);
  },
  async 'ciclo-mens-ok'(el) {
    const d = val('cmD'); if (!d) return toast('Informe a data');
    const r = el.dataset.id ? await sb.from('ciclo_menstruacao').update({ fim: d }).eq('id', +el.dataset.id)
      : await sb.from('ciclo_menstruacao').insert({ pessoa_id: amandaId(), inicio: d, obs: val('cmO') || null });
    if (r.error) return fail(r.error);
    fecharSheetUsuario(); toast('Registrado'); await loadCiclo(); render();
  },
  'ciclo-rel'(el) {
    sheet(`<div class="xb" style="font-size:18px">Registrar relação</div>
      <label class="lb" for="crD">Data</label><input class="in" id="crD" type="date" value="${el.dataset.id || dISO(today())}">
      <label class="lb">Preservativo</label>
      <div class="seg" style="grid-template-columns:1fr 1fr;margin:0"><button data-act="ciclo-prs" data-id="1" class="on">Com</button><button data-act="ciclo-prs" data-id="0">Sem</button></div>
      <label class="lb" for="crO">Observação (opcional)</label><input class="in" id="crO">
      <button class="btn full" data-act="ciclo-rel-ok" style="margin-top:14px">Salvar</button>`);
  },
  'ciclo-prs'(el) { el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); },
  async 'ciclo-rel-ok'() {
    const d = val('crD'); if (!d) return toast('Informe a data');
    const prs = document.querySelector('[data-act="ciclo-prs"].on')?.dataset.id !== '0';
    const { error } = await sb.from('relacoes').insert({ data: d, preservativo: prs, obs: val('crO') || null });
    if (error) return fail(error);
    fecharSheetUsuario(); toast('Registrado'); await loadCiclo(); render();
  },
  'ciclo-dia'(el) {
    const k = el.dataset.id, d = pD(k);
    const ms = S.ciclo.mens.filter((m) => m.inicio === k || m.fim === k);
    const rs = S.ciclo.rel.filter((r) => r.data === k);
    sheet(`<div class="between"><div class="xb" style="font-size:18px">${fmtDate(k)}</div><button class="btn sm ghost" data-act="fechar">Fechar</button></div>
      ${ms.map((m) => `<div class="card between" style="margin-top:10px"><span>${m.inicio === k ? 'Início da menstruação' : 'Fim da menstruação'}</span><button class="btn sm ghost" data-act="ciclo-del" data-t="m" data-id="${m.id}" data-f="${m.inicio === k ? 'inicio' : 'fim'}" style="color:var(--bad)">Excluir</button></div>`).join('')}
      ${rs.map((r) => `<div class="card between" style="margin-top:10px"><span>Relação · ${r.preservativo ? 'com' : 'sem'} preservativo${r.obs ? ' · ' + esc(r.obs) : ''}</span><button class="btn sm ghost" data-act="ciclo-del" data-t="r" data-id="${r.id}" style="color:var(--bad)">Excluir</button></div>`).join('')}
      ${ms.length || rs.length ? '' : '<div class="mut small" style="margin-top:10px">Nada registrado neste dia.</div>'}
      <div class="grid2" style="margin-top:14px"><button class="btn ghost" data-act="ciclo-mens-dia" data-id="${k}">Menstruação começou</button><button class="btn ghost" data-act="ciclo-rel" data-id="${k}">Relação</button></div>`);
  },
  async 'ciclo-mens-dia'(el) {
    const { error } = await sb.from('ciclo_menstruacao').insert({ pessoa_id: amandaId(), inicio: el.dataset.id });
    if (error) return fail(error); fecharSheetUsuario(); toast('Registrado'); await loadCiclo(); render();
  },
  async 'ciclo-del'(el) {
    if (el.dataset.ok !== '1') { el.dataset.ok = '1'; el.textContent = 'Confirmar'; return; }
    let r;
    if (el.dataset.t === 'r') r = await sb.from('relacoes').delete().eq('id', +el.dataset.id);
    else if (el.dataset.f === 'fim') r = await sb.from('ciclo_menstruacao').update({ fim: null }).eq('id', +el.dataset.id);
    else r = await sb.from('ciclo_menstruacao').delete().eq('id', +el.dataset.id);
    if (r.error) return fail(r.error); fecharSheetUsuario(); toast('Excluído'); await loadCiclo(); render();
  }
});

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = actions[el.dataset.act]; if (!fn) return;
  e.preventDefault();
  if (el.tagName === 'BUTTON') el.disabled = true;
  try { await fn(el); } catch (err) { fail(err); } finally { if (el.isConnected && el.tagName === 'BUTTON') el.disabled = false; }
});

/* ---------- render e início ---------- */
function render() {
  if (!S.session) { $view.innerHTML = telaLogin(); return; }
  if (!S.membro) { $view.innerHTML = telaAguardando(); return; }
  if (localStorage.getItem(BIO_KEY) && !S.unlocked) { $view.innerHTML = telaBloqueio(); document.querySelector('nav.tabs')?.remove(); return; }
  const body = S.tab === 'inicio' ? telaInicio() : S.tab === 'estoque' ? telaEstoque() : S.tab === 'contas' ? telaContas() : S.tab === 'pasta' ? telaPasta() : telaManut();
  $view.innerHTML = body;
  document.querySelector('nav.tabs')?.remove();
  document.getElementById('app').insertAdjacentHTML('beforeend', navHtml());
  syncHistory();
}

/* ---------- botão voltar do celular: sempre volta um nível, até a tela Início ---------- */
let guarded = false;
function naRaiz() { return S.tab === 'inicio' && !document.getElementById('sheet'); }
function syncHistory() {
  if (!S.membro || !S.unlocked) return;
  if (!naRaiz() && !guarded) { history.pushState({ homeia: 1 }, ''); guarded = true; }
}
function fecharSheetUsuario() {
  closeSheet();
  if (naRaiz() && guarded) { history.back(); }
}
window.addEventListener('popstate', async () => {
  guarded = false;
  if (document.getElementById('sheet')) { closeSheet(); }
  else if (S.tab === 'estoque' && S.estoqueView !== 'lista') { S.estoqueView = 'lista'; }
  else if (S.tab === 'manut' && S.manutSel) { S.manutSel = null; }
  else if (S.tab === 'pasta' && S.pastaSel) { S.pastaSel = null; }
  else if (S.tab !== 'inicio') { S.tab = 'inicio'; render(); await loadTab(); }
  render(); window.scrollTo(0, 0);
});

let rtTimer = null, rtOn = false;
function realtime() {
  if (rtOn) return; rtOn = true;
  sb.channel('homeia').on('postgres_changes', { event: '*', schema: 'public' }, () => {
    clearTimeout(rtTimer);
    rtTimer = setTimeout(async () => { if (document.getElementById('sheet')) return; await loadTab(); render(); }, 600);
  }).subscribe();
}

async function boot() {
  const { data } = await sb.auth.getSession();
  S.session = data.session;
  if (S.session) {
    const { data: m } = await sb.from('membros').select('*').eq('user_id', S.session.user.id).maybeSingle();
    S.membro = m;
    if (m && !localStorage.getItem(BIO_KEY)) S.unlocked = true;
    if (m && S.unlocked) { await loadTab(); realtime(); }
  }
  render();
  if (S.membro && !S.unlocked && localStorage.getItem(BIO_KEY)) setTimeout(() => bioDesbloquear(true), 250);
}
let escondidoEm = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') { escondidoEm = Date.now(); return; }
  if (!S.membro) return;
  if (S.unlocked && localStorage.getItem(BIO_KEY) && escondidoEm && Date.now() - escondidoEm > 60000) {
    S.unlocked = false; closeSheet(); render(); setTimeout(() => bioDesbloquear(true), 250); return;
  }
  if (S.unlocked) { await loadTab(); render(); }
});
boot();
