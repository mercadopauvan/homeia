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
function pctColor(p) { return p < 25 ? '#FF7A59' : p <= 50 ? '#FFB357' : '#39D353'; }
const ICON = {
  inicio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  estoque: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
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
async function bioDesbloquear() {
  try {
    await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: unb64(localStorage.getItem(BIO_KEY)) }],
      userVerification: 'required', timeout: 60000
    } });
    S.unlocked = true; await loadTab(); render();
  } catch (e) { toast('Não reconheceu. Tente de novo.'); }
}

/* ---------- carga de dados ---------- */
async function loadEstoque() {
  const { data, error } = await sb.from('itens_estoque').select('*').eq('ativo', true).order('nome');
  if (error) throw error; S.estoque = data;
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
async function loadTab() {
  try {
    if (S.tab === 'inicio') await Promise.all([loadEstoque(), loadContas(), loadManut()]);
    if (S.tab === 'estoque') await loadEstoque();
    if (S.tab === 'contas') await loadContas();
    if (S.tab === 'manut') await loadManut();
  } catch (e) { fail(e); }
}

/* ---------- cálculo de manutenção ---------- */
function tarefaInfo(t) {
  if (!t.ultima_em) return { pct: 0, color: '#3B5C4C', status: 'Sem registro ainda', late: false, soon: false, resta: null };
  const passou = daysBetween(new Date(t.ultima_em + 'T00:00:00'), today());
  const resta = t.cada_dias - passou;
  const pct = Math.max(0, Math.min(100, Math.round((resta / t.cada_dias) * 100)));
  const late = resta < 0, soon = !late && resta <= Math.max(3, Math.round(t.cada_dias * 0.15));
  return { pct: late ? 100 : pct, color: late ? '#FF7A59' : soon ? '#FFB357' : '#39D353', late, soon, resta,
    status: late ? 'Atrasada ' + -resta + ' dia(s)' : resta === 0 ? 'Vence hoje' : 'Faltam ' + resta + ' dias' };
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
  return `<nav class="tabs">${t('inicio', 'Início', 'inicio')}${t('estoque', 'Estoque', 'estoque')}${t('manut', 'Manutenções', 'manut')}${t('contas', 'Contas', 'contas')}</nav>`;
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
    <button data-act="bio-unlock" aria-label="Entrar com biometria" style="width:84px;height:84px;border-radius:50%;border:2px solid #39D353;background:#0F211A;color:#39D353;display:flex;align-items:center;justify-content:center;margin:26px auto 10px;cursor:pointer">${FP_SVG}</button>
    <div class="b">Toque para entrar</div><div class="mut small">Digital ou rosto</div>
    <button data-act="logout" style="background:none;border:none;color:#6FB8FF;font-size:14px;margin-top:28px;cursor:pointer">Entrar com e-mail e senha</button></div>`;
}
async function oferecerBiometria() {
  if (localStorage.getItem(BIO_KEY) || localStorage.getItem('homeia_bio_skip') || !(await bioDisponivel())) return;
  sheet(`<div style="text-align:center"><div style="width:64px;height:64px;border-radius:50%;border:2px solid #39D353;color:#39D353;display:flex;align-items:center;justify-content:center;margin:4px auto 12px">${FP_SVG.replace(/44/g, '34')}</div>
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
  const falta = S.contasMes ? S.contasMes.lanc.filter((l) => !l.pago).reduce((s, l) => s + Number(l.valor), 0) : 0;
  const semReg = S.manut.reduce((n, a) => n + a.tarefas_manutencao.filter((t) => !t.ultima_em).length, 0);
  const bio = localStorage.getItem(BIO_KEY);
  return `<div class="row" style="margin-bottom:14px"><img src="icons/icon-192.png" alt="HomeIA" style="width:52px;height:52px;border-radius:14px">
      <div><div style="font-size:22px;font-weight:800">${saud}, ${esc(S.membro?.nome || '')}</div><div class="mut small" style="text-transform:capitalize">${esc(data)}</div></div></div>
    <div class="sec">CASA AGORA</div>
    <div class="card mut small">Portão, ar, luzes e alarme aparecem aqui quando o notebook da automação estiver em casa.</div>
    <div class="sec">ATENÇÃO</div>
    ${att.length ? att.map((a) => `<button class="card between" data-act="tab" data-id="${a.tab}" style="width:100%;text-align:left;color:inherit;${a.warn ? 'background:#2A1C0C;border-color:#5A3A14' : ''}">
        <div><div class="b">${esc(a.txt)}</div><div class="small ${a.warn ? '' : 'mut'}" style="${a.warn ? 'color:#FFB357' : ''}">${esc(a.sub)}</div></div><span class="mut">›</span></button>`).join('')
      : '<div class="card mut small">Nada pendente agora. Tudo em dia.</div>'}
    <div class="sec">RESUMO</div>
    <div class="grid2">
      <button class="hero" data-act="tab" data-id="contas" style="text-align:left;color:inherit;margin:0"><div class="mut small">Contas · ${MESES[S.comp.getMonth()]}</div><div class="xb" style="font-size:18px;margin:4px 0">${brl(falta)}</div><div class="mut small">falta pagar</div></button>
      <button class="card" data-act="tab" data-id="estoque" style="text-align:left;color:inherit;margin:0"><div class="mut small">Estoque</div><div class="xb" style="font-size:18px;margin:4px 0">${acabando.length} ${acabando.length === 1 ? 'item' : 'itens'}</div><div class="mut small">para comprar</div></button>
    </div>
    ${semReg ? `<div class="card small mut" style="margin-top:10px">${semReg} tarefa(s) de manutenção ainda sem a data da última vez. Registre em Manutenções para os avisos funcionarem.</div>` : ''}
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
        <div class="between"><span class="b" style="font-size:16px">${esc(s.nome)}</span><span class="mut small">${Number(s.qtd)} de ${Number(s.capacidade)} ${esc(s.unidade)}</span></div>
        <div class="row" style="margin-top:10px">
          <div class="bat"><div class="shell"><div style="width:${Math.min(pct, 100)}%;background:${c}"></div></div><div class="tip"></div></div>
          <span class="xb" style="width:44px;text-align:right;color:${c}">${pct}%</span>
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
      <div style="text-align:right"><div class="xb">${Number(b.qtd)}</div><div class="small" style="color:${b.lancado_plenus_em ? '#7CE85A' : '#FFB357'}">${b.lancado_plenus_em ? 'lançado' : 'pendente'}</div></div></div>`).join('')
      : '<div class="card mut">Nenhuma baixa ainda.</div>'}`;
}

function telaContas() {
  const m = S.contasMes;
  const seg = (id, l) => `<button data-act="contas-tab" data-id="${id}" class="${S.contasTab === id ? 'on' : ''}">${l}</button>`;
  let html = `<div class="between"><div><div class="brand">HOMEIA</div><h1>Contas</h1></div>
    <div class="row"><button class="btn sm ghost" data-act="mes" data-id="-1" aria-label="Mês anterior">‹</button>
    <span class="b" style="min-width:64px;text-align:center">${MESES[S.comp.getMonth()]}/${String(S.comp.getFullYear()).slice(2)}</span>
    <button class="btn sm ghost" data-act="mes" data-id="1" aria-label="Próximo mês">›</button></div></div>
    <div class="seg" style="grid-template-columns:repeat(3,1fr)">${seg('mes', 'Mês')}${seg('cartoes', 'Cartões')}${seg('parc', 'Parcelados')}</div>`;
  if (!m) return html + '<div class="mut">Carregando…</div>';
  if (S.contasTab === 'mes') {
    const totE = m.entradas.reduce((s, e) => s + Number(e.valor), 0);
    const totS = m.lanc.reduce((s, l) => s + Number(l.pago ? l.valor_pago ?? l.valor : l.valor), 0);
    const totP = m.lanc.filter((l) => l.pago).reduce((s, l) => s + Number(l.valor_pago ?? l.valor), 0);
    const abertas = m.lanc.filter((l) => !l.pago).sort((a, b) => (a.contas?.dia_vencimento || 0) - (b.contas?.dia_vencimento || 0));
    const pagas = m.lanc.filter((l) => l.pago);
    html += `<div class="hero"><div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div><div class="mut small">Entradas</div><div class="xb" style="color:#7CE85A">${brl(totE)}</div></div>
        <div><div class="mut small">Saídas</div><div class="xb">${brl(totS)}</div></div>
        <div><div class="mut small">Saldo</div><div class="xb" style="color:#6FB8FF">${brl(totE - totS)}</div></div></div>
      <div class="between small mut" style="margin:12px 0 6px"><span>Pago ${brl(totP)}</span><span>Falta ${brl(totS - totP)}</span></div>
      <div class="bar"><div style="width:${totS ? Math.round(totP / totS * 100) : 0}%;background:#39D353"></div></div></div>
      <div class="sec">A PAGAR</div>
      ${abertas.map((l) => { const i = lancInfo(l); return `<div class="card row">
        <div class="tag" style="background:${i.urg ? '#3A2410' : '#142C22'};color:${i.urg ? '#FFB357' : '#A9C2B5'}"><span>DIA</span><span>${i.dia}</span></div>
        <div style="flex:1;min-width:0"><div class="b">${esc(l.contas?.nome)}</div><div class="small" style="color:${i.urg ? '#FFB357' : '#7E978A'}">${i.diff < 0 ? 'Venceu há ' + -i.diff + ' dia(s)' : i.diff <= 3 ? 'Vence em ' + i.diff + ' dia(s)' : 'Vence dia ' + i.dia}</div></div>
        <div style="text-align:right"><div class="b">${brl(l.valor)}</div><button class="btn sm" data-act="paguei" data-id="${l.id}" style="margin-top:6px">Paguei</button></div></div>`; }).join('') || '<div class="card mut small">Tudo pago neste mês.</div>'}
      ${pagas.length ? '<div class="sec">PAGAS</div>' + pagas.map((l) => `<div class="card between" style="background:none;border-style:dashed">
        <div><div class="b mut">${esc(l.contas?.nome)}</div><div class="small mut2">Pago em ${fmtDate(l.pago_em)} · ${esc(l.quem)}</div></div>
        <div class="row"><span class="mut b">${brl(l.valor_pago ?? l.valor)}</span><button class="btn sm ghost" data-act="desfazer" data-id="${l.id}">Desfazer</button></div></div>`).join('') : ''}
      <div class="sec">ENTRADAS DO MÊS</div>
      ${m.entradas.map((e) => `<div class="between" style="padding:9px 2px;border-bottom:1px solid #16302A"><span>${esc(e.nome)}</span><span class="b" style="color:#7CE85A">${brl(e.valor)}</span></div>`).join('') || '<div class="mut small">Nenhuma entrada lançada.</div>'}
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
      <div class="bar" style="margin:10px 0"><div style="width:${Math.round(d.pagas / d.total_parcelas * 100)}%;background:#6FB8FF"></div></div>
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
        <div class="between small"><span class="b">${esc(t.nome)}</span><span class="b" style="color:${t.ultima_em ? i.color : '#7E978A'}">${i.status}</span></div>
        <div class="row" style="margin-top:6px"><div class="bar" style="height:10px"><div style="width:${i.pct}%;background:${i.color}"></div></div>
        <button class="btn sm ${t.tecnica ? 'blue' : ''}" data-act="${t.tecnica ? 'tecnica' : 'limpei'}" data-id="${t.id}" data-ap="${a.id}">${t.tecnica ? 'Feita' : 'Limpei'}</button></div></div>`; }).join('')}
    </div>`).join('') || '<div class="card mut small">Nada cadastrado aqui ainda.</div>'}
    <button class="btn ghost full" data-act="novo-aparelho">+ Adicionar ${S.manutTab === 'ar' ? 'aparelho' : 'item'}</button>`;
}
let histCache = [];
function telaManutDetalhe() {
  const a = S.manut.find((x) => x.id === S.manutSel);
  if (!a) { S.manutSel = null; return telaManut(); }
  return `<button class="btn sm ghost" data-act="manut-back">‹ Voltar</button>
    <h1 style="margin-top:12px">${esc(a.nome)}</h1><div class="mut small">${esc(a.info || '')}</div>
    <div class="card" style="margin-top:14px"><div class="small b mut">REGRAS DE AVISO</div>
      ${a.tarefas_manutencao.map((t) => `<div class="between" style="margin-top:8px"><span>${esc(t.nome)}</span><span class="b">a cada ${t.cada_dias} dias</span></div>
        <div class="small mut2">Última vez: ${t.ultima_em ? fmtDate(t.ultima_em) : 'sem registro'} <button class="btn sm ghost" data-act="data-ultima" data-id="${t.id}" style="height:28px;font-size:11px;margin-left:6px">Informar data</button></div>`).join('')}</div>
    <div class="sec">HISTÓRICO</div>
    ${histCache.map((h) => `<div class="between" style="padding:10px 0;border-bottom:1px solid #16302A"><div><div class="b">${esc(h.oque)}</div><div class="small mut2">${esc(h.quem)}${h.origem === 'claude' ? ' (Claude)' : ''}</div></div>
      <div style="text-align:right"><div class="b small">${fmtDate(h.feito_em)}</div><div class="small mut">${h.valor != null ? brl(h.valor) : ''}</div></div></div>`).join('') || '<div class="mut small">Sem histórico ainda.</div>'}`;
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
    <video class="cam" id="cam" playsinline muted style="margin:12px 0"></video>
    <div class="mut small" id="camMsg">Aponte a câmera para o código de barras.</div>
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
  let item = S.estoque.find((s) => s.ean === ean);
  if (!item && itemId) {
    item = S.estoque.find((s) => s.id === itemId);
    if (item && !item.ean) { await sb.from('itens_estoque').update({ ean }).eq('id', item.id); item.ean = ean; }
  }
  const controlado = !!item;
  sheet(`<div class="mut small">Código lido: ${esc(ean)}</div>
    ${controlado ? `<div class="xb" style="font-size:20px;margin:6px 0">${esc(item.nome)}</div><div class="small" style="color:#7CE85A">Controlado no estoque da casa</div>`
      : `<div class="small mut" style="margin:6px 0 10px">Produto fora do estoque da casa. Vai só para as baixas de consumo próprio.</div>
         <label class="between" style="padding:12px 14px;border:1px solid #1E3A2E;border-radius:12px;cursor:pointer">
           <span><span class="b">Controlar no estoque da casa</span><br><span class="small mut">Ligue só se quiser acompanhar este item</span></span>
           <input type="checkbox" id="ctrl" style="width:44px;height:24px;accent-color:#39D353"></label>
         <div id="capBox" style="display:none"><label class="lb" for="nomeProd">Nome do produto</label><input class="in" id="nomeProd" placeholder="Ex.: Amaciante">
         <label class="lb" for="cap">Quantidade de "100%" (cheio)</label><input class="in" id="cap" inputmode="decimal" value="2"></div>`}
    <label class="lb" for="qtdIn">Quantos você está pegando?</label>
    <input class="in" id="qtdIn" inputmode="decimal" value="1">
    <button class="btn full" data-act="confirma-leitura" data-ean="${esc(ean)}" data-id="${item?.id || ''}" style="margin-top:14px;height:52px">Confirmar</button>
    <button class="btn ghost full" data-act="fechar" style="margin-top:8px">Cancelar</button>`);
  document.getElementById('ctrl')?.addEventListener('change', (e) => { document.getElementById('capBox').style.display = e.target.checked ? 'block' : 'none'; });
}

/* ---------- ações ---------- */
const actions = {
  async tab(el) { S.tab = el.dataset.id; S.manutSel = null; S.estoqueView = 'lista'; render(); await loadTab(); render(); window.scrollTo(0, 0); },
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

  async usei(el) {
    const s = S.estoque.find((x) => x.id === +el.dataset.id); if (!s || s.qtd <= 0) return toast('Já está zerado');
    s.qtd = Number(s.qtd) - 1; render();
    const r1 = await sb.from('itens_estoque').update({ qtd: s.qtd }).eq('id', s.id);
    const r2 = await sb.from('movimentos_estoque').insert({ item_id: s.id, produto: s.nome, qtd: -1, tipo: 'uso' });
    if (r1.error || r2.error) fail(r1.error || r2.error);
  },
  scan: (el) => abrirScanner(el.dataset.id ? +el.dataset.id : null),
  'ean-ok': (el) => { const v = val('eanIn'); if (v) { stopCam(); posLeitura(v, el.dataset.id ? +el.dataset.id : null); } },
  async 'confirma-leitura'(el) {
    const q = Number(String(val('qtdIn')).replace(',', '.')); if (!(q > 0)) return toast('Quantidade inválida');
    const ean = el.dataset.ean; let item = el.dataset.id ? S.estoque.find((s) => s.id === +el.dataset.id) : null;
    try {
      if (!item) {
        if (document.getElementById('ctrl')?.checked) {
          const nome = val('nomeProd'); if (!nome) return toast('Informe o nome do produto');
          const cap = Number(String(val('cap')).replace(',', '.')) || 1;
          const { data, error } = await sb.from('itens_estoque').insert({ nome, ean, qtd: 0, capacidade: cap }).select().single();
          if (error) throw error; item = data;
        } else {
          const nome = 'Código ' + ean;
          const { error } = await sb.from('movimentos_estoque').insert({ produto: nome, ean, qtd: q, tipo: 'entrada', baixa_consumo: true });
          if (error) throw error; fecharSheetUsuario(); return toast(q + ' un. registrada nas baixas');
        }
      }
      const nova = Number(item.qtd) + q;
      const r1 = await sb.from('itens_estoque').update({ qtd: nova }).eq('id', item.id);
      const r2 = await sb.from('movimentos_estoque').insert({ item_id: item.id, produto: item.nome, ean, qtd: q, tipo: 'entrada', baixa_consumo: true });
      if (r1.error || r2.error) throw r1.error || r2.error;
      closeSheet(); toast('+' + q + ' ' + item.nome + ' · baixa registrada'); await loadEstoque(); render();
    } catch (e) { fail(e); }
  },
  async baixas() {
    const { data, error } = await sb.from('movimentos_estoque').select('*').eq('baixa_consumo', true).order('criado_em', { ascending: false }).limit(60);
    if (error) return fail(error); baixasCache = data; S.estoqueView = 'baixas'; render();
  },
  'estoque-lista': () => { S.estoqueView = 'lista'; render(); },

  'contas-tab': (el) => { S.contasTab = el.dataset.id; render(); },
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
    if (error) return fail(error); histCache = data; render(); window.scrollTo(0, 0);
  },
  'manut-back': () => { S.manutSel = null; render(); },
  async limpei(el) {
    const t = S.manut.flatMap((a) => a.tarefas_manutencao).find((x) => x.id === +el.dataset.id);
    const hoje = isoDate(today());
    const r1 = await sb.from('tarefas_manutencao').update({ ultima_em: hoje }).eq('id', t.id);
    const r2 = await sb.from('historico_manutencao').insert({ aparelho_id: +el.dataset.ap, tarefa_id: t.id, oque: t.nome, feito_em: hoje });
    if (r1.error || r2.error) return fail(r1.error || r2.error);
    toast('Registrado: ' + t.nome.toLowerCase()); await loadManut(); render();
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
  const body = S.tab === 'inicio' ? telaInicio() : S.tab === 'estoque' ? telaEstoque() : S.tab === 'contas' ? telaContas() : telaManut();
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
  else if (S.tab !== 'inicio') { S.tab = 'inicio'; render(); await loadTab(); }
  render(); window.scrollTo(0, 0);
});

let rtTimer = null;
function realtime() {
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
}
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && S.membro && S.unlocked) { await loadTab(); render(); } });
boot();
