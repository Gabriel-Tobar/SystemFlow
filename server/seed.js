import bcrypt from 'bcryptjs';
import { db, run, get, DEFAULT_SETTINGS } from './db.js';

const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

function baseDay(offset) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
}
function dateAt(offset) {
  const d = baseDay(offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function dtAt(offset, hour = 9, minute = 0) {
  return `${dateAt(offset)}T${pad(hour)}:${pad(minute)}`;
}
function ymd(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function monthDay(monthOffset, day) {
  return new Date(now.getFullYear(), now.getMonth() + monthOffset, day, 12, 0, 0, 0);
}
function insertRow(table, data) {
  const keys = Object.keys(data);
  const placeholders = keys.map(() => '?').join(', ');
  return run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`, ...keys.map((k) => data[k])).lastInsertRowid;
}

export function seedIfEmpty() {
  const existing = get('SELECT COUNT(*) AS count FROM users');
  if (existing.count > 0) return false;

  db.exec('BEGIN');
  try {
    const createdAt = now.toISOString();

    // ───────────────────────────── Settings
    run('INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', JSON.stringify(DEFAULT_SETTINGS));

    // ───────────────────────────── Single owner account
    const passwordHash = bcrypt.hashSync('lei799501', 10);
    insertRow('users', {
      name: 'Gabriel Tobar',
      login_email: 'tobar.s.gabriell@gmail.com',
      recovery_email: 'tobar.s.gabriell@gmail.com',
      password_hash: passwordHash,
      role: 'Fundador & Diretor Criativo',
      bio: 'Estrategista de marca e fundador da SystemFlow. Transformo ideias em fluxos criativos que geram resultado.',
      phone: '+55 (11) 99999-0101',
      location: 'São Paulo, Brasil',
      avatar: null,
      status_label: 'Disponível',
      status_icon: 'Circle',
      status_color: '#a8f06a',
      created_at: createdAt,
    });

    // ───────────────────────────── Employees
    const employeeSeed = [
      { name: 'Gabriel Tobar', role: 'Fundador & Diretor Criativo', department: 'Diretoria', email: 'gabriel@systemflow.agency', phone: '+55 (11) 99999-0101', salary: 14000, status: 'active', hire_date: '2023-03-01', color: '#a8f06a' },
      { name: 'Marina Costa', role: 'Head de Conteúdo', department: 'Conteúdo', email: 'marina@systemflow.agency', phone: '+55 (11) 98888-0102', salary: 9800, status: 'active', hire_date: '2023-08-14', color: '#7cb8ff' },
      { name: 'Lucas Almeida', role: 'Designer Sênior', department: 'Design', email: 'lucas@systemflow.agency', phone: '+55 (11) 97777-0103', salary: 8600, status: 'active', hire_date: '2024-01-22', color: '#f7a8d8' },
      { name: 'Beatriz Rocha', role: 'Social Media', department: 'Social Media', email: 'beatriz@systemflow.agency', phone: '+55 (11) 96666-0104', salary: 6400, status: 'active', hire_date: '2024-06-03', color: '#ffc66d' },
      { name: 'Rafael Lima', role: 'Gestor de Tráfego', department: 'Performance', email: 'rafael@systemflow.agency', phone: '+55 (11) 95555-0105', salary: 7800, status: 'active', hire_date: '2024-09-16', color: '#b9a4ff' },
      { name: 'Júlia Martins', role: 'Analista Financeiro', department: 'Financeiro', email: 'julia@systemflow.agency', phone: '+55 (11) 94444-0106', salary: 5900, status: 'vacation', hire_date: '2025-02-10', color: '#6fe3d2' },
    ];
    const emp = {};
    employeeSeed.forEach((e) => {
      emp[e.name] = insertRow('employees', { ...e, created_at: createdAt });
    });

    // ───────────────────────────── Boards, columns and tasks
    const boardSeed = [
      {
        name: 'Lançamentos & Campanhas',
        description: 'Projetos de lançamento, campanhas e entregas estratégicas dos clientes.',
        color: '#a8f06a',
        columns: [
          {
            title: 'A fazer', isDone: 0,
            tasks: [
              { title: 'Briefing criativo · Aurora Verão', description: 'Consolidar referências, território visual e mensagens-chave para a coleção de verão.', priority: 'high', due: dateAt(2), assignee: 'Marina Costa', labels: ['Conteúdo', 'Cliente'], checklist: [['Mapear referências visuais', true], ['Definir território de marca', false], ['Validar com o cliente', false]] },
              { title: 'Roteiro do Reels de lançamento', description: 'Roteiro de 45s com gancho, desenvolvimento e CTA para o Reels principal da campanha.', priority: 'medium', due: dateAt(4), assignee: 'Beatriz Rocha', labels: ['Social', 'Vídeo'], checklist: [['Escrever gancho', true], ['Detalhar cenas', false]] },
              { title: 'Planejamento de mídia · Janeiro', description: 'Distribuição de verba entre Meta Ads, Google e LinkedIn para o primeiro trimestre.', priority: 'medium', due: dateAt(6), assignee: 'Rafael Lima', labels: ['Ads', 'Planejamento'], checklist: [['Levantar benchmarks', false], ['Montar cenários de verba', false]] },
            ],
          },
          {
            title: 'Em andamento', isDone: 0,
            tasks: [
              { title: 'Landing page · Clínica Vitta', description: 'Página de captação com formulário integrado ao CRM e prova social.', priority: 'urgent', due: dateAt(1), assignee: 'Lucas Almeida', labels: ['Design', 'Cliente'], checklist: [['Wireframe aprovado', true], ['Design desktop', true], ['Adaptar para mobile', false], ['Revisão de conteúdo', false]] },
              { title: 'Grade de posts · Dezembro', description: 'Calendário editorial com temas, formatos e datas de publicação.', priority: 'medium', due: dateAt(3), assignee: 'Beatriz Rocha', labels: ['Conteúdo', 'Planejamento'], checklist: [['Definir pilares', true], ['Distribuir temas na semana', true], ['Aprovar com clientes', false]] },
              { title: 'Copy dos anúncios · Meta Ads', description: 'Variações de copy para testes A/B das campanhas de captação.', priority: 'high', due: dateAt(2), assignee: 'Rafael Lima', labels: ['Ads', 'Copy'], checklist: [['Escrever 3 variações', false], ['Revisar gatilhos', false]] },
            ],
          },
          {
            title: 'Em aprovação', isDone: 0,
            tasks: [
              { title: 'Key visual · Coleção Verão', description: 'Composição principal da campanha para feed, stories e mídia paga.', priority: 'high', due: dateAt(1), assignee: 'Lucas Almeida', labels: ['Design', 'Cliente'], checklist: [['Explorar 3 rotas visuais', true], ['Refinar rota escolhida', true], ['Exportar variações', false]] },
              { title: 'Revisão de identidade · Café Nômade', description: 'Ajustes finais no manual e nas aplicações depois do feedback do cliente.', priority: 'medium', due: dateAt(-1), assignee: 'Lucas Almeida', labels: ['Design'], checklist: [['Ajustar paleta secundária', true], ['Atualizar mockups', false]] },
            ],
          },
          {
            title: 'Concluído', isDone: 1,
            tasks: [
              { title: 'Manual de marca · Casa Aurora', description: 'Manual completo com tom de voz, paleta, tipografia e aplicações.', priority: 'high', due: dateAt(-3), assignee: 'Lucas Almeida', labels: ['Design', 'Cliente'], checklist: [['Diretrizes de marca', true], ['Aplicações', true], ['Entrega final', true]] },
              { title: 'Planejamento editorial · Novembro', description: 'Grade de conteúdo aprovada e publicada.', priority: 'medium', due: dateAt(-18), assignee: 'Marina Costa', labels: ['Conteúdo'], checklist: [['Pauta aprovada', true]] },
              { title: 'Relatório de performance · Outubro', description: 'Consolidado de mídia, alcance e conversões dos clientes.', priority: 'medium', due: dateAt(-22), assignee: 'Rafael Lima', labels: ['Ads', 'Dados'], checklist: [['Extrair métricas', true], ['Montar apresentação', true]] },
            ],
          },
        ],
      },
      {
        name: 'Produção Criativa',
        description: 'Fluxo de criação: design, vídeo, motion e materiais de campanha.',
        color: '#7cb8ff',
        columns: [
          {
            title: 'Backlog', isDone: 0,
            tasks: [
              { title: 'Motion pack · stories Vitta', description: 'Pacote de 6 animações para stories com variações de chamada.', priority: 'low', due: dateAt(7), assignee: 'Lucas Almeida', labels: ['Motion'], checklist: [['Selecionar referências', false], ['Criar animações', false]] },
              { title: 'Templates de propostas 2027', description: 'Novo modelo de proposta comercial com escopo e investimento.', priority: 'medium', due: dateAt(9), assignee: 'Marina Costa', labels: ['Comercial'], checklist: [['Estruturar seções', false], ['Diagramar', false]] },
            ],
          },
          {
            title: 'Produzindo', isDone: 0,
            tasks: [
              { title: 'Carrossel educativo · skincare', description: 'Sequência de 7 cards com dicas práticas e CTA para avaliação.', priority: 'high', due: dateAt(2), assignee: 'Beatriz Rocha', labels: ['Social', 'Copy'], checklist: [['Escrever cards', true], ['Montar layouts', false], ['Revisar copy', false]] },
              { title: 'Thumbnails · YouTube Nova', description: 'Três opções de thumbnail para o vídeo institucional.', priority: 'medium', due: dateAt(5), assignee: 'Lucas Almeida', labels: ['Design', 'Vídeo'], checklist: [['Definir conceito', true], ['Produzir variações', false]] },
            ],
          },
          {
            title: 'Revisão final', isDone: 0,
            tasks: [
              { title: 'Edição do vídeo institucional', description: 'Corte final de 90s com legendas, trilha e identidade da Nova.', priority: 'high', due: dateAt(1), assignee: 'Lucas Almeida', labels: ['Vídeo'], checklist: [['Decupagem', true], ['Corte bruto', true], ['Color e trilha', false]] },
            ],
          },
          {
            title: 'Entregue', isDone: 1,
            tasks: [
              { title: 'Kit de apresentação comercial', description: 'Apresentação institucional atualizada para o time comercial.', priority: 'medium', due: dateAt(-5), assignee: 'Marina Costa', labels: ['Comercial'], checklist: [['Atualizar cases', true], ['Exportar PDF', true]] },
            ],
          },
        ],
      },
      {
        name: 'Operação Interna',
        description: 'Rotinas, contratos, finanças e tudo que mantém o fluxo da agência rodando.',
        color: '#d5dcd6',
        columns: [
          {
            title: 'A fazer', isDone: 0,
            tasks: [
              { title: 'Renovar assinaturas de software', description: 'Revisar plano do pacote Adobe, Figma e ferramentas de automação.', priority: 'medium', due: dateAt(6), assignee: 'Júlia Martins', labels: ['Financeiro'], checklist: [['Conferir cobranças', false], ['Negociar plano anual', false]] },
              { title: 'Planejamento de férias da equipe', description: 'Organizar escala de férias e cobertura de projetos para janeiro.', priority: 'low', due: dateAt(12), assignee: 'Gabriel Tobar', labels: ['Pessoas'], checklist: [['Levantar preferências', false], ['Fechar calendário', false]] },
            ],
          },
          {
            title: 'Em andamento', isDone: 0,
            tasks: [
              { title: 'Atualizar contrato · Clínica Vitta', description: 'Incluir nova fase do projeto e reajuste de escopo.', priority: 'high', due: dateAt(2), assignee: 'Gabriel Tobar', labels: ['Jurídico', 'Cliente'], checklist: [['Revisar escopo', true], ['Enviar para assinatura', false]] },
              { title: 'Organizar banco de referências', description: 'Catalogar referências visuais por segmento no painel interno.', priority: 'low', due: dateAt(5), assignee: 'Lucas Almeida', labels: ['Processos'], checklist: [['Criar categorias', true], ['Migrar arquivos', false]] },
            ],
          },
          {
            title: 'Concluído', isDone: 1,
            tasks: [
              { title: 'Fechamento financeiro · mês anterior', description: 'Conciliação bancária, notas fiscais e relatório de resultado.', priority: 'high', due: dateAt(-10), assignee: 'Júlia Martins', labels: ['Financeiro'], checklist: [['Conciliar lançamentos', true], ['Fechar relatório', true]] },
              { title: 'Onboarding novo freelancer', description: 'Acesso aos sistemas, briefing de marca e contrato assinado.', priority: 'medium', due: dateAt(-4), assignee: 'Marina Costa', labels: ['Pessoas'], checklist: [['Criar acessos', true], ['Sessão de boas-vindas', true]] },
            ],
          },
        ],
      },
    ];

    boardSeed.forEach((board, boardIndex) => {
      const boardId = insertRow('boards', {
        name: board.name,
        description: board.description,
        color: board.color,
        position: boardIndex,
        created_at: createdAt,
      });
      board.columns.forEach((column, columnIndex) => {
        const columnId = insertRow('board_columns', {
          board_id: boardId,
          title: column.title,
          position: columnIndex,
          is_done: column.isDone,
          created_at: createdAt,
        });
        column.tasks.forEach((task, taskIndex) => {
          insertRow('tasks', {
            board_id: boardId,
            column_id: columnId,
            title: task.title,
            description: task.description,
            priority: task.priority,
            due_date: task.due,
            assignee_id: emp[task.assignee] || null,
            labels: JSON.stringify(task.labels || []),
            checklist: JSON.stringify((task.checklist || []).map(([text, done], i) => ({ id: `c${i + 1}`, text, done }))),
            position: taskIndex,
            created_at: createdAt,
          });
        });
      });
    });

    // ───────────────────────────── Event categories and events
    const categorySeed = [
      { name: 'Trabalho', color: '#a8f06a' },
      { name: 'Reuniões', color: '#7cb8ff' },
      { name: 'Marketing', color: '#f7a8d8' },
      { name: 'Financeiro', color: '#ffc66d' },
      { name: 'Pessoal', color: '#b9a4ff' },
    ];
    const cat = {};
    categorySeed.forEach((c, i) => {
      cat[c.name] = insertRow('event_categories', { ...c, position: i });
    });

    const eventSeed = [
      { title: 'Daily criativo', category: 'Reuniões', start: dtAt(0, 9, 30), end: dtAt(0, 10, 15), location: 'Google Meet', description: 'Alinhamento rápido de prioridades e impedimentos do dia.' },
      { title: 'Apresentação · Clínica Vitta', category: 'Trabalho', start: dtAt(0, 11, 0), end: dtAt(0, 12, 0), location: 'Videoconferência', description: 'Apresentar landing page e cronograma da fase 2.' },
      { title: 'Revisão de campanha · Aurora Verão', category: 'Marketing', start: dtAt(0, 15, 0), end: dtAt(0, 16, 30), location: 'Sala Criativa', description: 'Revisar key visual, roteiros e grade de publicação.' },
      { title: 'Check-in financeiro semanal', category: 'Financeiro', start: dtAt(0, 17, 30), end: dtAt(0, 18, 0), location: 'Online', description: 'Contas a pagar, receber e previsão de caixa.' },
      { title: 'Workshop de briefing · Café Nômade', category: 'Reuniões', start: dtAt(1, 10, 0), end: dtAt(1, 11, 30), location: 'Estúdio SystemFlow', description: 'Imersão com o cliente para o novo posicionamento.' },
      { title: 'Gravação de Reels · Estúdio', category: 'Marketing', start: dtAt(2, 14, 0), end: dtAt(2, 16, 0), location: 'Estúdio B', description: 'Captação de conteúdo da coleção de verão.' },
      { title: 'Planejamento semanal', category: 'Trabalho', start: dtAt(3, 8, 30), end: dtAt(3, 9, 30), location: 'Sala de reuniões', description: 'Definir prioridades e distribuir Demandas.' },
      { title: 'Entrega · Landing page Vitta', category: 'Trabalho', start: dtAt(4, 0, 0), end: dtAt(4, 23, 59), allDay: true, location: '', description: 'Marco de entrega da primeira versão para o cliente.' },
      { title: 'Alinhamento com fornecedores', category: 'Financeiro', start: dtAt(5, 16, 0), end: dtAt(5, 17, 0), location: 'Google Meet', description: 'Negociação de prazos e condições para janeiro.' },
      { title: 'Imersão de marca · Casa Aurora', category: 'Reuniões', start: dtAt(7, 10, 0), end: dtAt(7, 12, 0), location: 'Casa Aurora · SP', description: 'Sessão de imersão para o plano de marca de 2027.' },
      { title: 'Aniversário da agência', category: 'Pessoal', start: dtAt(9, 0, 0), end: dtAt(9, 23, 59), allDay: true, location: '', description: 'Três anos de SystemFlow · celebração com a equipe.' },
      { title: 'Publicação do relatório mensal', category: 'Financeiro', start: dtAt(11, 14, 0), end: dtAt(11, 15, 0), location: 'Online', description: 'Fechamento e envio do relatório de resultados.' },
      { title: 'Retrospectiva do mês', category: 'Trabalho', start: dtAt(13, 9, 0), end: dtAt(13, 10, 30), location: 'Sala Criativa', description: 'O que funcionou, o que travou e próximos passos.' },
      { title: 'Confraternização da equipe', category: 'Pessoal', start: dtAt(16, 18, 30), end: dtAt(16, 21, 0), location: 'Restaurante Villa Verde', description: 'Jantar de fim de ano com o time.' },
      { title: 'Planejamento 2027', category: 'Trabalho', start: dtAt(18, 9, 0), end: dtAt(18, 12, 0), location: 'Sala Criativa', description: 'Metas, oferta e estrutura da agência para o próximo ano.' },
      { title: 'Reunião de resultados · Novembro', category: 'Financeiro', start: dtAt(22, 10, 0), end: dtAt(22, 11, 0), location: 'Google Meet', description: 'Apresentação de resultados e próximos passos.' },
      { title: 'Kickoff · Coleção Verão', category: 'Marketing', start: dtAt(-2, 10, 0), end: dtAt(-2, 11, 0), location: 'Estúdio SystemFlow', description: 'Kickoff interno da campanha com todo o time.' },
      { title: 'Reunião de resultados · Outubro', category: 'Financeiro', start: dtAt(-5, 15, 0), end: dtAt(-5, 16, 0), location: 'Google Meet', description: 'Fechamento dos indicadores do mês anterior.' },
      { title: 'Imersão criativa', category: 'Trabalho', start: dtAt(-8, 0, 0), end: dtAt(-8, 23, 59), allDay: true, location: 'Off-site', description: 'Dia dedicado a estudo de referências e concept boards.' },
      { title: 'Gravação · Institucional Nova', category: 'Marketing', start: dtAt(27, 9, 0), end: dtAt(27, 17, 0), location: 'Estúdio Nova', description: 'Diária de gravação do filme institucional.' },
    ];
    eventSeed.forEach((e) => {
      insertRow('events', {
        title: e.title,
        description: e.description || '',
        start_at: e.start,
        end_at: e.end,
        all_day: e.allDay ? 1 : 0,
        category_id: cat[e.category] || null,
        location: e.location || '',
        created_at: createdAt,
      });
    });

    // ───────────────────────────── Campaigns and posts
    const campaignSeed = [
      { name: 'Aurora · Coleção Verão', objective: 'Lançamento de coleção', channel: 'Instagram', budget: 18000, spent: 11200, start_date: dateAt(-12), end_date: dateAt(26), status: 'active', color: '#a8f06a' },
      { name: 'Clínica Vitta · Captação', objective: 'Geração de leads qualificados', channel: 'Meta Ads', budget: 12500, spent: 7400, start_date: dateAt(-20), end_date: dateAt(18), status: 'active', color: '#7cb8ff' },
      { name: 'Nova · Institucional 2027', objective: 'Autoridade de marca', channel: 'LinkedIn', budget: 22000, spent: 3200, start_date: dateAt(5), end_date: dateAt(55), status: 'planning', color: '#b9a4ff' },
      { name: 'Café Nômade · Inauguração', objective: 'Awareness local', channel: 'Instagram', budget: 6500, spent: 6100, start_date: dateAt(-40), end_date: dateAt(-6), status: 'completed', color: '#ffc66d' },
      { name: 'Black Flow · Novembro', objective: 'Conversão e recompra', channel: 'Email', budget: 9000, spent: 8650, start_date: dateAt(-35), end_date: dateAt(-15), status: 'completed', color: '#d5dcd6' },
    ];
    const cmp = {};
    campaignSeed.forEach((c) => {
      cmp[c.name] = insertRow('campaigns', { ...c, created_at: createdAt });
    });

    const postSeed = [
      { title: 'Bastidores: como criamos a identidade da Casa Aurora', channel: 'Instagram', format: 'Reels', status: 'published', scheduled_at: dtAt(-2, 10, 0), campaign: 'Café Nômade · Inauguração', assignee: 'Beatriz Rocha', caption: 'Do primeiro briefing ao manual de marca: um pouco do processo por trás da nova identidade da Casa Aurora.', likes: 842, reach: 18400, clicks: 231 },
      { title: '3 aprendizados de branding em 2026', channel: 'LinkedIn', format: 'Post estático', status: 'published', scheduled_at: dtAt(-4, 9, 0), campaign: 'Nova · Institucional 2027', assignee: 'Marina Costa', caption: 'O que os últimos projetos nos ensinaram sobre marcas que crescem com consistência.', likes: 310, reach: 9200, clicks: 140 },
      { title: 'Antes e depois: Clínica Vitta', channel: 'Instagram', format: 'Carrossel', status: 'published', scheduled_at: dtAt(-6, 18, 0), campaign: 'Clínica Vitta · Captação', assignee: 'Lucas Almeida', caption: 'Deslize para ver como a nova identidade digital transformou a presença da Vitta.', likes: 675, reach: 14200, clicks: 189 },
      { title: 'SystemFlow Letter #12', channel: 'Email', format: 'Newsletter', status: 'published', scheduled_at: dtAt(-9, 11, 0), campaign: 'Black Flow · Novembro', assignee: 'Marina Costa', caption: 'Tendências de marca, bastidores dos projetos e uma leitura recomendada.', likes: 0, reach: 4300, clicks: 218 },
      { title: 'Coleção Verão: o conceito por trás da campanha', channel: 'Instagram', format: 'Reels', status: 'scheduled', scheduled_at: dtAt(0, 19, 0), campaign: 'Aurora · Coleção Verão', assignee: 'Beatriz Rocha', caption: 'Leveza, cor e movimento. Assim nasceu o verão da Aurora.', likes: 0, reach: 0, clicks: 0 },
      { title: 'Case Aurora: estratégia de lançamento', channel: 'LinkedIn', format: 'Post estático', status: 'scheduled', scheduled_at: dtAt(1, 10, 0), campaign: 'Nova · Institucional 2027', assignee: 'Marina Costa', caption: 'Como estruturamos o lançamento da coleção de verão em três frentes.', likes: 0, reach: 0, clicks: 0 },
      { title: '5 sinais de que sua marca precisa de reposicionamento', channel: 'Instagram', format: 'Carrossel', status: 'scheduled', scheduled_at: dtAt(2, 12, 0), campaign: 'Nova · Institucional 2027', assignee: 'Lucas Almeida', caption: 'Se a sua marca se parece com todas as outras, talvez seja hora de rever a rota.', likes: 0, reach: 0, clicks: 0 },
      { title: 'POV: sua marca no feed', channel: 'TikTok', format: 'Vídeo', status: 'scheduled', scheduled_at: dtAt(3, 19, 0), campaign: 'Aurora · Coleção Verão', assignee: 'Beatriz Rocha', caption: 'Um dia de produção com o time da Aurora.', likes: 0, reach: 0, clicks: 0 },
      { title: 'Novidades de dezembro', channel: 'Email', format: 'Newsletter', status: 'scheduled', scheduled_at: dtAt(5, 9, 0), campaign: 'Clínica Vitta · Captação', assignee: 'Marina Costa', caption: 'Novos conteúdos, agenda de janeiro e uma surpresa para os assinantes.', likes: 0, reach: 0, clicks: 0 },
      { title: 'Enquete: qual paleta combina com o verão?', channel: 'Instagram', format: 'Story', status: 'draft', scheduled_at: dtAt(4, 14, 0), campaign: 'Aurora · Coleção Verão', assignee: 'Beatriz Rocha', caption: 'Story interativo com enquete entre duas paletas da coleção.', likes: 0, reach: 0, clicks: 0 },
      { title: 'Making of · Coleção Verão', channel: 'YouTube', format: 'Vídeo', status: 'draft', scheduled_at: dtAt(6, 10, 0), campaign: 'Aurora · Coleção Verão', assignee: 'Lucas Almeida', caption: 'Minidocumentário de 3 minutos sobre a produção da campanha.', likes: 0, reach: 0, clicks: 0 },
      { title: 'Trend: erros de briefing', channel: 'Instagram', format: 'Reels', status: 'idea', scheduled_at: dtAt(8, 10, 0), campaign: null, assignee: 'Marina Costa', caption: 'Formato leve com erros comuns na hora de briefar uma agência.', likes: 0, reach: 0, clicks: 0 },
      { title: 'O modelo de agência que funciona em 2027', channel: 'LinkedIn', format: 'Artigo', status: 'idea', scheduled_at: dtAt(9, 15, 0), campaign: 'Nova · Institucional 2027', assignee: 'Gabriel Tobar', caption: 'Ensaio sobre times pequenos, processos claros e fluxo contínuo.', likes: 0, reach: 0, clicks: 0 },
    ];
    postSeed.forEach((p) => {
      insertRow('posts', {
        title: p.title,
        channel: p.channel,
        format: p.format,
        status: p.status,
        scheduled_at: p.scheduled_at,
        campaign_id: p.campaign ? cmp[p.campaign] : null,
        assignee_id: emp[p.assignee] || null,
        caption: p.caption,
        likes: p.likes,
        reach: p.reach,
        clicks: p.clicks,
        created_at: createdAt,
      });
    });

    // ───────────────────────────── Finance
    const addTx = ({ description, amount, type, category, date, party, method, status, employee_id = null }) => {
      let finalStatus = status;
      if (!finalStatus) finalStatus = date <= todayStr ? 'paid' : 'pending';
      insertRow('transactions', {
        description,
        amount,
        type,
        category,
        status: finalStatus,
        date,
        party: party || '',
        method: method || (type === 'income' ? 'Transferência' : 'Pix'),
        employee_id,
        created_at: createdAt,
      });
    };

    const monthlyIncome = [
      { description: 'Retainer mensal · Casa Aurora', amount: 22000, category: 'Retainer', party: 'Casa Aurora', method: 'Transferência', day: 5 },
      { description: 'Retainer mensal · Clínica Vitta', amount: 18500, category: 'Retainer', party: 'Clínica Vitta', method: 'Transferência', day: 10 },
      { description: 'Retainer mensal · Grupo Nova', amount: 24000, category: 'Retainer', party: 'Grupo Nova', method: 'Pix', day: 12 },
    ];
    const projectsByMonth = {
      '-5': [{ description: 'Landing page · Café Nômade', amount: 12800, category: 'Projetos', party: 'Café Nômade', method: 'Pix', day: 22 }],
      '-4': [{ description: 'Campanha Black Flow', amount: 18400, category: 'Projetos', party: 'Black Flow Store', method: 'Transferência', day: 24 }],
      '-3': [{ description: 'E-commerce · Casa Aurora', amount: 22600, category: 'Projetos', party: 'Casa Aurora', method: 'Transferência', day: 26 }],
      '-2': [{ description: 'Campanha de fim de ano · Vitta', amount: 17500, category: 'Projetos', party: 'Clínica Vitta', method: 'Pix', day: 23 }],
      '-1': [{ description: 'Institucional · Nova (entrada)', amount: 19000, category: 'Projetos', party: 'Grupo Nova', method: 'Transferência', day: 25 }],
      '0': [
        { description: 'Projeto · Clínica Vitta (fase 2)', amount: 14500, category: 'Projetos', party: 'Clínica Vitta', method: 'Pix', day: 3 },
        { description: 'Institucional · Nova (2ª parcela)', amount: 22500, category: 'Projetos', party: 'Grupo Nova', method: 'Transferência', day: 20, status: 'pending' },
      ],
    };
    const monthlyExpenses = [
      { description: 'Folha salarial', amount: 52500, category: 'Folha', party: 'Equipe SystemFlow', method: 'Transferência', day: 5 },
      { description: 'Ferramentas e softwares', amount: 1840, category: 'Ferramentas', party: 'Adobe · Figma · Notion', method: 'Cartão corporativo', day: 8 },
      { description: 'Infraestrutura e cloud', amount: 950, category: 'Infraestrutura', party: 'Google Workspace · Cloud', method: 'Cartão corporativo', day: 12 },
      { description: 'Profissionais terceirizados', amount: 4800, category: 'Terceiros', party: 'Freelancers de produção', method: 'Pix', day: 14 },
      { description: 'Mídia e marketing', amount: 2600, category: 'Marketing', party: 'Verba de aquisição', method: 'Cartão corporativo', day: 18 },
      { description: 'Impostos · Simples Nacional', amount: 6200, category: 'Impostos', party: 'Receita Federal', method: 'Boleto', day: 20 },
    ];

    for (let m = -5; m <= 0; m++) {
      const year = monthDay(m, 1).getFullYear();
      const month = monthDay(m, 1).getMonth();
      const dateOf = (day) => ymd(new Date(year, month, day, 12, 0, 0, 0));

      for (const inc of monthlyIncome) {
        addTx({ ...inc, type: 'income', date: dateOf(inc.day), status: undefined });
      }
      for (const proj of projectsByMonth[String(m)] || []) {
        addTx({ ...proj, type: 'income', date: dateOf(proj.day) });
      }
      for (const exp of monthlyExpenses) {
        addTx({ ...exp, type: 'expense', date: dateOf(exp.day), status: undefined });
      }
      if (m === 0) {
        addTx({ description: 'Assinatura anual · banco de imagens', amount: 1290, type: 'expense', category: 'Ferramentas', party: 'Stock Hub', method: 'Cartão corporativo', date: dateOf(Math.min(now.getDate(), 28)), status: 'paid' });
        addTx({ description: 'Reembolso · deslocamento cliente', amount: 640, type: 'expense', category: 'Terceiros', party: 'Traslados e visitas', method: 'Cartão corporativo', date: dateAt(-4), status: 'overdue' });
      }
    }

    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
