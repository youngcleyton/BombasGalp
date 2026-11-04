const $ = s => document.querySelector(s);
const supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);

document.addEventListener('DOMContentLoaded', () => {
  carregarStock();
  carregarPedidos();
});

function logout() {
  window.location.href = 'index.html';
}

async function carregarStock() {
  const { data, error } = await supabaseClient.from('stock_estacoes').select('*');
  if(error) return console.error(error);

  $('#stockContainer').innerHTML = data.map(e => {
    const porcentagem = (e.stock_atual / e.capacidade_total) * 100;
    let cor = '#2A9D8F'; // Verde
    if(porcentagem <= 10) cor = '#E63946'; // Vermelho
    else if(porcentagem <= 30) cor = '#FFB800'; // Amarelo

    return `
      <div class="stock-card">
        <h3>⛽ ${e.nome}</h3>
        <div class="barra-bg">
          <div class="barra-fill" style="width: ${porcentagem}%; background: ${cor};"></div>
        </div>
        <div class="stock-text">
          <span>${e.stock_atual} L</span>
          <span>${porcentagem.toFixed(1)}%</span>
        </div>
      </div>
    `;
  }).join('');
}

async function carregarPedidos() {
  const { data, error } = await supabaseClient
    .from('pedidos_galp')
    .select('*')
    .eq('status', 'PENDENTE')
    .order('created_at', { ascending: false });

  if(error) return console.error(error);

  if(data.length === 0) {
    $('#pedidosContainer').innerHTML = '<p>Sem pedidos pendentes.</p>';
    return;
  }

  $('#pedidosContainer').innerHTML = data.map(p => `
    <div class="pedido-card">
      <b>#${p.codigo_retirada} - ${p.cliente}</b>
      <p>${p.quantidade}L de ${p.produto} na ${p.estacao_nome}</p>
      <p>Total: ${p.total} MT</p>
      <button class="btn-entregar" onclick="entregarPedido(${p.id}, '${p.estacao_id}', ${p.quantidade})">✅ Marcar como Entregue</button>
    </div>
  `).join('');
}

async function entregarPedido(id, estacaoId, qtd) {
  if(!confirm('Confirmar entrega? O stock da estação será reduzido.')) return;

  // 1. Atualizar status do pedido
  await supabaseClient.from('pedidos_galp').update({ status: 'ENTREGUE' }).eq('id', id);

  // 2. Descontar do Stock
  const { data } = await supabaseClient.from('stock_estacoes').select('stock_atual').eq('id', estacaoId).single();
  const novoStock = Math.max(0, data.stock_atual - qtd);
  
  let disponivel = true;
  if(novoStock === 0) disponivel = false; // Fecha a estação

  await supabaseClient.from('stock_estacoes').update({ stock_atual: novoStock, disponivel: disponivel }).eq('id', estacaoId);

  // Recarregar
  carregarStock();
  carregarPedidos();
}