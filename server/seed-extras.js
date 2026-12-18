import bcrypt from 'bcryptjs';
import { all, get, run } from './db.js';

const nowIso = () => new Date().toISOString();
const pad = (n) => String(n).padStart(2, '0');
const dateAt = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function insert(table, data) {
  const keys = Object.keys(data);
  const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`;
  return run(sql, ...keys.map((k) => data[k])).lastInsertRowid;
}

function ensureTeamUsers() {
  const owner = get('SELECT * FROM users ORDER BY id LIMIT 1');
  if (!owner) return {};
  run('UPDATE users SET is_admin = 1, approved = 1 WHERE id = ?', owner.id);

  const existing = all('SELECT id, name, login_email FROM users');
  const byEmail = Object.fromEntries(existing.map((u) => [String(u.login_email).toLowerCase(), u.id]));
  const hash = bcrypt.hashSync('lei799501', 10);
  const team = [
    {
      name: 'Marina Costa', email: 'marina@systemflow.agency', role: 'Head de Conteúdo',
      phone: '+55 (11) 98888-0102', location: 'São Paulo, Brasil',
      bio: 'Estratégia editorial, narrativa de marca e conteúdo que conecta.',
      status: 'Disponível', color: '#7cb8ff',
    },
    {
      name: 'Lucas Almeida', email: 'lucas@systemflow.agency', role: 'Designer Sênior',
      phone: '+55 (11) 97777-0103', location: 'São Paulo, Brasil',
      bio: 'Identidade visual, direção de arte e design de produto.',
      status: 'Em reunião', color: '#f7a8d8',
    },
    {
      name: 'Beatriz Rocha', email: 'beatriz@systemflow.agency', role: 'Social Media',
      phone: '+55 (11) 96666-0104', location: 'Rio de Janeiro, Brasil',
      bio: 'Planejamento de social, comunidade e campanhas digitais.',
      status: 'Disponível', color: '#ffc66d',
    },
    {
      name: 'Rafael Lima', email: 'rafael@systemflow.agency', role: 'Gestor de Tráfego',
      phone: '+55 (11) 95555-0105', location: 'Belo Horizonte, Brasil',
      bio: 'Performance, mídia paga e crescimento previsível.',
      status: 'Focado', color: '#b9a4ff',
    },
    {
      name: 'Júlia Martins', email: 'julia@systemflow.agency', role: 'Analista Financeiro',
      phone: '+55 (11) 94444-0106', location: 'Curitiba, Brasil',
      bio: 'Controladoria, fluxo de caixa e inteligência financeira.',
      status: 'Em férias', color: '#6fe3d2',
    },
  ];

  const ids = { owner: owner.id };
  for (const person of team) {
    if (byEmail[person.email]) {
      ids[person.name] = byEmail[person.email];
      continue;
    }
    const id = insert('users', {
      name: person.name,
      login_email: person.email,
      recovery_email: person.email,
      password_hash: hash,
      role: person.role,
      bio: person.bio,
      phone: person.phone,
      location: person.location,
      avatar: null,
      status_label: person.status,
      status_icon: 'Circle',
      status_color: '#a8f06a',
      approved: 1,
      is_admin: 0,
      created_at: nowIso(),
    });
    ids[person.name] = id;
  }
  return ids;
}

function ensureClients() {
  if (get('SELECT COUNT(*) AS c FROM clients').c > 0) return;
  const created = nowIso();
  const rows = [
    {
      company: 'Casa Aurora', name: 'Helena Duarte', email: 'helena@casaaurora.com.br', phone: '+55 (11) 98888-1201',
      status: 'active', segment: 'Moda e lifestyle', monthly_fee: 12500, budget: 18000,
      services: ['Branding', 'Social Media', 'Campanha de lançamento'], tools: ['Meta Ads', 'Instagram', 'Notion'],
      tags: ['Prioridade alta', 'Lançamento'], contract_start: dateAt(-180), contract_end: dateAt(190),
      notes: 'Coleção Verão em produção. Aprovação final dos criativos até dia 20.', color: '#a8f06a',
    },
    {
      company: 'Clínica Vitta', name: 'Dra. Paula Mendes', email: 'paula@clinicavitta.com.br', phone: '+55 (11) 97777-1202',
      status: 'active', segment: 'Saúde', monthly_fee: 9400, budget: 12500,
      services: ['Performance', 'Landing Page', 'Conteúdo'], tools: ['Meta Ads', 'Google Ads', 'CRM Vitta'],
      tags: ['Geração de leads'], contract_start: dateAt(-120), contract_end: dateAt(210),
      notes: 'Campanha de captação com foco em tratamentos estéticos. CPL meta: R$ 38.', color: '#7cb8ff',
    },
    {
      company: 'Grupo Nova', name: 'Ricardo Alves', email: 'ricardo@gruponova.com.br', phone: '+55 (11) 96666-1203',
      status: 'onboarding', segment: 'Incorporação e construção', monthly_fee: 19000, budget: 22000,
      services: ['Institucional', 'Estratégia de marca', 'Relações Públicas'], tools: ['LinkedIn', 'Muck Rack', 'Google Analytics'],
      tags: ['Institucional', 'Onboarding'], contract_start: dateAt(5), contract_end: dateAt(370),
      notes: 'Kickoff marcado. Aguardando acesso aos perfis e aprovação do plano de mídia.', color: '#b9a4ff',
    },
    {
      company: 'Café Nômade', name: 'Camila Reis', email: 'camila@cafenomade.com.br', phone: '+55 (11) 95555-1204',
      status: 'active', segment: 'Alimentação', monthly_fee: 5600, budget: 6500,
      services: ['Identidade visual', 'Social Media'], tools: ['Instagram', 'Canva', 'Google Meu Negócio'],
      tags: ['Local', 'Inauguração'], contract_start: dateAt(-90), contract_end: dateAt(270),
      notes: 'Inauguração da segunda unidade em janeiro. Necessário plano de conteúdo local.', color: '#ffc66d',
    },
    {
      company: 'Black Flow', name: 'Diego Santos', email: 'diego@blackflow.com.br', phone: '+55 (11) 94444-1205',
      status: 'active', segment: 'E-commerce', monthly_fee: 7800, budget: 9000,
      services: ['E-mail marketing', 'Automação', 'CRM'], tools: ['Klaviyo', 'Shopify', 'Meta Ads'],
      tags: ['E-commerce', 'Retainer'], contract_start: dateAt(-240), contract_end: dateAt(120),
      notes: 'Fluxos de recuperação de carrinho e pós-compra. Próxima revisão de réguas em 15 dias.', color: '#6fe3d2',
    },
    {
      company: 'Orbital Tech', name: 'Bianca Souza', email: 'bianca@orbitaltech.io', phone: '+55 (11) 93333-1206',
      status: 'active', segment: 'Tecnologia', monthly_fee: 15800, budget: 16500,
      services: ['Branding', 'Product Design', 'Marketing de produto'], tools: ['Figma', 'HubSpot', 'Google Analytics'],
      tags: ['Tech', 'Retainer'], contract_start: dateAt(-300), contract_end: dateAt(65),
      notes: 'Renovação anual em discussão. Apresentar resultados do trimestre e plano de 2027.', color: '#f7a8d8',
    },
    {
      company: 'Studio Lume', name: 'Marina Lopes', email: 'marina@studiolume.com', phone: '+55 (11) 92222-1207',
      status: 'onboarding', segment: 'Arquitetura', monthly_fee: 6900, budget: 5200,
      services: ['Social Media', 'Fotografia de projeto'], tools: ['Instagram', 'Lightroom', 'Pinterest'],
      tags: ['Novo cliente'], contract_start: dateAt(-10), contract_end: dateAt(355),
      notes: 'Onboarding em andamento. Coleta de portfólio e alinhamento de tom de voz.', color: '#ff8a7a',
    },
    {
      company: 'Verde Vivo', name: 'Thiago Rocha', email: 'thiago@verdevivo.com.br', phone: '+55 (11) 91111-1208',
      status: 'churned', segment: 'Sustentabilidade', monthly_fee: 4800, budget: 3800,
      services: ['Conteúdo', 'SEO'], tools: ['WordPress', 'Semrush'],
      tags: ['Churn', 'Reativação'], contract_start: dateAt(-420), contract_end: dateAt(-30),
      notes: 'Contrato encerrado por orçamento. Contato de reativação planejado para o próximo trimestre.', color: '#9aa39c',
    },
  ];
  for (const row of rows) {
    insert('clients', {
      ...row,
      services: JSON.stringify(row.services),
      tools: JSON.stringify(row.tools),
      tags: JSON.stringify(row.tags),
      created_at: created,
    });
  }
}

function ensureCrm() {
  if (get('SELECT COUNT(*) AS c FROM crm_stages').c > 0) return;
  const created = nowIso();
  const stages = [
    ['Novo lead', '#9aa39c'],
    ['Contato feito', '#7cb8ff'],
    ['Diagnóstico', '#b9a4ff'],
    ['Proposta enviada', '#ffc66d'],
    ['Negociação', '#f7a8d8'],
    ['Ganho', '#a8f06a', 1, 0],
    ['Perdido', '#ff8a7a', 0, 1],
  ];
  const stageIds = {};
  stages.forEach(([name, color, won = 0, lost = 0], i) => {
    stageIds[name] = insert('crm_stages', { name, color, position: i, is_won: won, is_lost: lost });
  });

  const clients = all('SELECT id, company FROM clients');
  const clientIds = Object.fromEntries(clients.map((c) => [c.company, c.id]));
  const users = all('SELECT id, name FROM users');
  const userIds = Object.fromEntries(users.map((u) => [u.name, u.id]));
  const owner = userIds['Gabriel Tobar'] || users[0]?.id || null;

  const deals = [
    { title: 'Campanha Coleção Verão 2027', company: 'Casa Aurora', stage: 'Negociação', owner: owner, value: 42000, priority: 'high', due: dateAt(12), notes: 'Apresentar cronograma de produção e budget de mídia.' },
    { title: 'Rebranding completo', company: 'Casa Aurora', stage: 'Ganho', owner: owner, value: 68000, priority: 'medium', due: dateAt(-20), notes: 'Projeto fechado. Início do diagnóstico na próxima semana.' },
    { title: 'Captação de pacientes 2027', company: 'Clínica Vitta', stage: 'Proposta enviada', owner: userIds['Marina Costa'], value: 54000, priority: 'high', due: dateAt(6), notes: 'Aguardando retorno da Dra. Paula sobre o escopo.' },
    { title: 'Institucional Grupo Nova 2027', company: 'Grupo Nova', stage: 'Diagnóstico', owner: owner, value: 120000, priority: 'urgent', due: dateAt(9), notes: 'Entrevistas com sócios e análise de reputação de marca.' },
    { title: 'Inauguração unidade Vila Madalena', company: 'Café Nômade', stage: 'Contato feito', owner: userIds['Beatriz Rocha'], value: 18000, priority: 'medium', due: dateAt(15), notes: 'Cliente pediu proposta de campanha local com influenciadores.' },
    { title: 'Automação de e-commerce', company: 'Black Flow', stage: 'Negociação', owner: userIds['Rafael Lima'], value: 36000, priority: 'high', due: dateAt(8), notes: 'Definir número de fluxos e integração com o Shopify.' },
    { title: 'Retainer de marca e produto', company: 'Orbital Tech', stage: 'Ganho', owner: owner, value: 96000, priority: 'medium', due: dateAt(-45), notes: 'Renovação anual em negociação separada.' },
    { title: 'Pacote de lançamento', company: 'Studio Lume', stage: 'Novo lead', owner: userIds['Marina Costa'], value: 24000, priority: 'low', due: dateAt(20), notes: 'Primeiro contato feito pelo site.' },
    { title: 'Renovação de conteúdo', company: 'Verde Vivo', stage: 'Perdido', owner: userIds['Beatriz Rocha'], value: 15000, priority: 'low', due: dateAt(-30), notes: 'Orçamento congelado pelo cliente. Retomar no próximo trimestre.' },
  ];
  const dealIds = {};
  deals.forEach((d, i) => {
    dealIds[d.title] = insert('crm_deals', {
      title: d.title,
      client_id: clientIds[d.company] || null,
      stage_id: stageIds[d.stage],
      owner_id: d.owner || null,
      value: d.value,
      priority: d.priority,
      due_date: d.due,
      notes: d.notes,
      position: i,
      created_at: created,
    });
  });

  const activities = [
    { deal: 'Campanha Coleção Verão 2027', client: 'Casa Aurora', kind: 'meeting', title: 'Reunião de alinhamento criativo', note: 'Cliente aprovou território visual e pediu 3 variações de key visual.', at: dateAt(-2), by: owner },
    { deal: 'Campanha Coleção Verão 2027', client: 'Casa Aurora', kind: 'whatsapp', title: 'Follow-up no WhatsApp', note: 'Helena pediu previsão de entrega para a semana que vem.', at: dateAt(-1), by: owner },
    { deal: 'Captação de pacientes 2027', client: 'Clínica Vitta', kind: 'proposal', title: 'Proposta enviada', note: 'Escopo com 12 meses, verba de mídia separada e relatórios quinzenais.', at: dateAt(-3), by: userIds['Marina Costa'] },
    { deal: 'Institucional Grupo Nova 2027', client: 'Grupo Nova', kind: 'call', title: 'Call de diagnóstico', note: 'Mapeamento de pilares de marca e expectativas dos stakeholders.', at: dateAt(-1), by: owner },
    { deal: 'Automação de e-commerce', client: 'Black Flow', kind: 'email', title: 'Escopo revisado por e-mail', note: 'Incluir fluxo de winback e régua de reativação.', at: dateAt(-4), by: userIds['Rafael Lima'] },
    { deal: 'Inauguração unidade Vila Madalena', client: 'Café Nômade', kind: 'note', title: 'Briefing inicial', note: 'Evento de inauguração previsto para fevereiro.', at: dateAt(-5), by: userIds['Beatriz Rocha'] },
  ];
  activities.forEach((a) => {
    insert('crm_activities', {
      deal_id: dealIds[a.deal] || null,
      client_id: clientIds[a.client] || null,
      kind: a.kind,
      title: a.title,
      note: a.note,
      happened_at: a.at,
      created_by: a.by || null,
      created_at: created,
    });
  });
}

function ensureChat(userIds) {
  if (get('SELECT COUNT(*) AS c FROM chat_rooms').c > 0) return;
  const users = all('SELECT id, name FROM users ORDER BY id');
  if (!users.length) return;
  const byName = Object.fromEntries(users.map((u) => [u.name, u.id]));
  const owner = users[0].id;
  const now = Date.now();
  const ts = (minutesAgo) => new Date(now - minutesAgo * 60_000).toISOString();

  const room = insert('chat_rooms', { name: 'Equipe SystemFlow', kind: 'group', created_by: owner, created_at: ts(600) });
  for (const u of users) {
    insert('chat_members', {
      room_id: room, user_id: u.id, nickname: u.id === owner ? 'Gabriel' : '', label: u.id === owner ? 'Admin' : u.name === 'Marina Costa' ? 'Conteúdo' : '', joined_at: ts(600),
    });
  }
  const messages = [
    [byName['Marina Costa'], 'Bom dia, equipe! A grade de conteúdo de dezembro já está aprovada pela Casa Aurora. 🎉', 260],
    [byName['Lucas Almeida'], 'Fechado. Termino os key visuals da Coleção Verão hoje à tarde.', 240],
    [owner, 'Perfeito. Vou revisar o financeiro e subo o resumo da semana aqui no grupo.', 200],
    [byName['Rafael Lima'], 'Otimizei as campanhas da Clínica Vitta ontem: CPL caiu de R$ 46 para R$ 37,80.', 90],
    [byName['Beatriz Rocha'], 'Ótimo número! Já posso incluir no relatório quinzenal?', 60],
  ];
  messages.forEach(([uid, body, ago]) => {
    insert('chat_messages', { room_id: room, user_id: uid, body, created_at: ts(ago) });
  });
  for (const u of users) {
    insert('chat_reads', { room_id: room, user_id: u.id, last_read_at: ts(u.id === owner ? 250 : 30) });
  }

  const directTargets = [
    { name: 'Marina Costa', text: 'Gabriel, preparei o resumo do planejamento editorial para você revisar. Posso te mandar por aqui?', reply: 'Claro, manda sim!', readOwner: true },
    { name: 'Lucas Almeida', text: 'Consegue aprovar a paleta nova da Campanha Verão? Deixei duas opções no Figma.', reply: null, readOwner: false },
  ];
  for (const target of directTargets) {
    const other = byName[target.name];
    if (!other) continue;
    const dm = insert('chat_rooms', { name: '', kind: 'direct', created_by: owner, created_at: ts(180) });
    insert('chat_members', { room_id: dm, user_id: owner, nickname: '', label: '', joined_at: ts(180) });
    insert('chat_members', { room_id: dm, user_id: other, nickname: '', label: '', joined_at: ts(180) });
    insert('chat_messages', { room_id: dm, user_id: other, body: target.text, created_at: ts(50) });
    if (target.reply) insert('chat_messages', { room_id: dm, user_id: owner, body: target.reply, created_at: ts(40) });
    insert('chat_reads', { room_id: dm, user_id: other, last_read_at: ts(30) });
    if (target.readOwner) insert('chat_reads', { room_id: dm, user_id: owner, last_read_at: ts(30) });
  }
}

export function seedExtras() {
  const ids = ensureTeamUsers();
  ensureClients();
  ensureCrm();
  ensureChat(ids);
}
