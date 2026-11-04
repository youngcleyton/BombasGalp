const $ = s => document.querySelector(s);
const supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);

document.addEventListener('DOMContentLoaded', () => {
  const d = new Date();
  $('#welcomeDate').textContent = d.toLocaleDateString('pt-PT', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  
  carregarTudo();
  setInterval(carregarTudo, 30000);
});

function logout() { window.location.href = 'index.html'; }

function carregarTudo() {
  carregarStock();
  carregarPedidosPendentes();
  carregarHistorico();
}

// ==========================================
// 1. GESTÃO DE TANQUES
// ==========================================
async function carregarStock() {
  const { data } = await supabaseClient.from('stock_estacoes').select('*').order('id');
  if(!data) return;

  $('#stockContainer').innerHTML = data.map(e => {
    const porcentagem = (e.stock_atual / e.capacidade_total) * 100;
    let cor = '#2A9D8F'; let classe = '';
    
    // Alerta aos 20L conforme pediste
    if(e.stock_atual === 0) { cor = '#E30613'; classe = 'esgotado'; }
    else if(e.stock_atual <= 20) { cor = '#FF9800'; classe = 'alerta'; }

    return `
      <div class="stock-card ${classe}">
        <h3>⛽ ${e.nome}</h3>
        
        <div>
          <div class="stock-text" style="margin-bottom:5px;">
            <span>${e.stock_atual.toLocaleString('pt-PT')} L</span>
            <span>${porcentagem.toFixed(1)}%</span>
          </div>
          <div class="barra-bg"><div class="barra-fill" style="width: ${porcentagem}%; background: ${cor};"></div></div>
        </div>
        
        <!-- ÁREA DE REPOSIÇÃO CORRIGIDA -->
        <div class="repor-area">
          <input type="number" id="rep_${e.id}" placeholder="Litros a adicionar..."/>
          <button class="btn-repor" onclick="reporStock('${e.id}')">Repor</button>
        </div>
      </div>
    `;
  }).join('');
}

// FUNÇÃO PARA REPOR O STOCK E REATIVAR A BOMBA
async function reporStock(estacaoId) {
  const qtdAdicionar = Number($(`#rep_${estacaoId}`).value);
  
  if(qtdAdicionar <= 0 || isNaN(qtdAdicionar)) {
    alert("Por favor, insira uma quantidade válida.");
    return;
  }

  // Buscar o stock atual
  const { data } = await supabaseClient.from('stock_estacoes').select('stock_atual').eq('id', estacaoId).single();
  
  if(data) {
    const novoStock = data.stock_atual + qtdAdicionar;
    
    // Atualizar no banco de dados
    await supabaseClient.from('stock_estacoes').update({ 
      stock_atual: novoStock 
    }).eq('id', estacaoId);
    
    alert(`✅ Tanque reabastecido com sucesso! Novo stock: ${novoStock.toLocaleString('pt-PT')} L.`);
    carregarStock(); // Atualiza a tela
  }
}

// ==========================================
// 2. PEDIDOS PENDENTES
// ==========================================
async function carregarPedidosPendentes() {
  const { data } = await supabaseClient.from('pedidos_galp').select('*').eq('status', 'PENDENTE').order('created_at', { ascending: false });
  if(!data) return;

  $('#pendentesCount').textContent = data.length;

  if(data.length === 0) {
    $('#pedidosContainer').innerHTML = '<p class="empty">Nenhum pedido pendente.</p>';
    return;
  }

  $('#pedidosContainer').innerHTML = data.map(p => `
    <div class="pedido-card">
      <div class="p-header">
        <span class="p-id">#${p.codigo_retirada}</span>
        <span class="p-data">${new Date(p.created_at).toLocaleString('pt-PT')}</span>
      </div>
      <div class="p-dados">
        <strong>Cliente:</strong> ${p.cliente} (${p.telefone})<br>
        <strong>Pedido:</strong> ${p.quantidade}L de ${p.produto}<br>
        <strong>Estação:</strong> ${p.estacao_nome}<br>
        <strong>Total:</strong> ${p.total} MT
      </div>
      <div class="p-actions">
        <button class="btn-confirmar" onclick="confirmarEntrega(${p.id}, '${p.estacao_id}', ${p.quantidade})">✅ Confirmar</button>
        <button class="btn-cancelar" onclick="cancelarPedido(${p.id})">❌ Cancelar</button>
      </div>
    </div>
  `).join('');
}

// ==========================================
// 3. HISTÓRICO (PLANILHA)
// ==========================================
let historicoDados = []; 

async function carregarHistorico() {
  const { data } = await supabaseClient.from('pedidos_galp').select('*').in('status', ['ENTREGUE', 'CANCELADO']).order('created_at', { ascending: false });
  if(!data) return;
  
  historicoDados = data;

  if(data.length === 0) {
    $('#tabelaHistorico').innerHTML = '<tr><td colspan="8" class="empty">Sem registos.</td></tr>';
    $('#totalGeral').textContent = '0 MT';
    return;
  }

  $('#tabelaHistorico').innerHTML = data.map(p => `
    <tr>
      <td><b>#${p.codigo_retirada}</b></td>
      <td>${new Date(p.created_at).toLocaleDateString('pt-PT')}</td>
      <td>${p.cliente}</td>
      <td>${p.produto}</td>
      <td>${p.quantidade}L</td>
      <td>${p.estacao_nome}</td>
      <td><b>${p.total} MT</b></td>
      <td><span class="badge badge-${p.status.toLowerCase()}">${p.status}</span></td>
    </tr>
  `).join('');

  const total = data.filter(p => p.status === 'ENTREGUE').reduce((s, p) => s + p.total, 0);
  $('#totalGeral').textContent = `${total.toLocaleString('pt-PT')} MT`;
}

// ==========================================
// 4. AÇÕES (CONFIRMAR / CANCELAR)
// ==========================================
async function confirmarEntrega(id, estacaoId, qtd) {
  if(!confirm(`Confirmar entrega de ${qtd}L? O stock será reduzido.`)) return;

  await supabaseClient.from('pedidos_galp').update({ status: 'ENTREGUE' }).eq('id', id);

  const { data: est } = await supabaseClient.from('stock_estacoes').select('stock_atual').eq('id', estacaoId).single();
  if(est) {
    const novoStock = Math.max(0, est.stock_atual - qtd);
    await supabaseClient.from('stock_estacoes').update({ stock_atual: novoStock }).eq('id', estacaoId);
    if(novoStock === 0) alert("⚠️ A estação esgotou e foi desativada automaticamente.");
  }

  carregarTudo();
}

async function cancelarPedido(id) {
  if(!confirm("Tem a certeza que deseja cancelar este pedido?")) return;
  await supabaseClient.from('pedidos_galp').update({ status: 'CANCELADO' }).eq('id', id);
  carregarTudo();
}

// ==========================================
// 5. IMPRIMIR PDF
// ==========================================
$('#btnImprimir').addEventListener('click', () => {
  if(historicoDados.length === 0) return alert('Sem dados para imprimir.');

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });

  doc.setFillColor(26, 14, 5); doc.rect(0, 0, 297, 22, 'F');
  doc.setFillColor(255, 102, 0); doc.triangle(0, 22, 35, 22, 0, 8, 'F');
  doc.setTextColor(255,255,255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text('GALP QUELIMANE - EXTRATO', 10, 10);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal');
  doc.text('Emitido: ' + new Date().toLocaleString('pt-PT'), 10, 16);

  const linhas = historicoDados.map(p => [
    '#' + p.codigo_retirada, new Date(p.created_at).toLocaleDateString('pt-PT'),
    p.cliente, p.produto, p.quantidade + 'L', p.estacao_nome, p.total + ' MT', p.status
  ]);

  doc.autoTable({
    startY: 30,
    head: [['Código', 'Data', 'Cliente', 'Combustível', 'Qtd', 'Estação', 'Total', 'Estado']],
    body: linhas,
    theme: 'grid',
    styles: { fontSize: 9 },
    headStyles: { fillColor: [255, 102, 0] }
  });

  doc.save('Extrato_GALP.pdf');
});

// ==========================================
// 6. FECHAR O DIA
// ==========================================
$('#btnFecharDia').addEventListener('click', async () => {
  if(!confirm('Fechar o dia? O histórico será apagado.')) return;
  await supabaseClient.from('pedidos_galp').delete().in('status', ['ENTREGUE', 'CANCELADO']);
  alert("✅ Dia fechado!");
  carregarTudo();
});