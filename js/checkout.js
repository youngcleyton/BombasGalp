const $ = s => document.querySelector(s);
const supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);
let pedidoTemp = JSON.parse(localStorage.getItem('galp_pedido_temp'));

// Variáveis do pagamento
let metodoSelecionado = null;
let taxa = CONFIG.retirada.taxa;
let totalFinal = 0;

if(!pedidoTemp) {
  alert('Nenhum pedido em curso.');
  window.location.href = 'pedido.html';
} else {
  totalFinal = pedidoTemp.subtotal + taxa;
}

document.addEventListener('DOMContentLoaded', () => {
  // Preencher o resumo
  $('#resNome').textContent = pedidoTemp.cliente;
  $('#resEstacao').textContent = pedidoTemp.estacao_nome;
  $('#resProduto').textContent = pedidoTemp.produto;
  $('#resQtd').textContent = `${pedidoTemp.quantidade}L`;
  $('#resTotal').textContent = `${totalFinal.toFixed(2)} MT`;
});

// ==========================================
// 1. SELEÇÃO DO MÉTODO
// ==========================================
function selecionarPagamento(metodo, el) {
  document.querySelectorAll('.pd-item').forEach(i => i.classList.remove('selected'));
  el.classList.add('selected');
  metodoSelecionado = metodo;
  
  $('#campoNumero').style.display = 'block';
  validarPagamento();
}

function validarPagamento() {
  const tel = $('#inputTelPagamento').value.trim();
  const telValido = tel.length >= 9;
  $('#btnPagar').disabled = !(metodoSelecionado && telValido);
}

// ==========================================
// 2. PROCESSAR PAGAMENTO (SIMULAÇÃO)
// ==========================================
async function processarPagamento() {
  const tel = $('#inputTelPagamento').value.trim();
  
  // Esconder checkout, mostrar loading
  $('#telaCheckout').style.display = 'none';
  $('#telaProcessando').style.display = 'block';

  try {
    // 1. VERIFICAR STOCK (Segurança)
    const { data: estacaoAtual } = await supabaseClient
      .from('stock_estacoes')
      .select('stock_atual')
      .eq('id', pedidoTemp.estacao_id)
      .single();

    if (!estacaoAtual || estacaoAtual.stock_atual < pedidoTemp.quantidade) {
      alert(`Lamentamos, mas a estação não tem stock suficiente neste momento.`);
      window.location.href = 'pedido.html';
      return;
    }

    // 2. SIMULAR O TEMPO DE RESPOSTA DA OPERADORA (3 segundos)
    await new Promise(resolve => setTimeout(resolve, 3000));

    // 3. GERAR CÓDIGO E GRAVAR PEDIDO
    const codigo = 'G' + Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    
    const pedido = {
      cliente: pedidoTemp.cliente,
      telefone: pedidoTemp.telefone,
      produto: pedidoTemp.produto,
      quantidade: pedidoTemp.quantidade,
      unidade: 'L',
      preco_unit: pedidoTemp.preco,
      subtotal: pedidoTemp.subtotal,
      modo: 'retirada',
      estacao_id: pedidoTemp.estacao_id,
      estacao_nome: pedidoTemp.estacao_nome,
      taxa: taxa,
      total: totalFinal,
      codigo_retirada: codigo,
      status: 'PENDENTE'
    };

    const { error } = await supabaseClient.from('pedidos_galp').insert([pedido]);
    
    if(error) {
      alert("Erro ao gravar o pedido. Tente novamente.");
      window.location.href = 'pedido.html';
      return;
    }

    // 4. DESCONTAR O STOCK (RESERVA)
    const novoStock = Math.max(0, estacaoAtual.stock_atual - pedidoTemp.quantidade);
    await supabaseClient.from('stock_estacoes').update({ stock_atual: novoStock }).eq('id', pedidoTemp.estacao_id);

    // 5. MOSTRAR COMPROVANTE
    $('#telaProcessando').style.display = 'none';
    $('#telaSucesso').style.display = 'block';

    $('#recCodigo').textContent = `#${codigo}`;
    $('#recCliente').textContent = pedidoTemp.cliente;
    $('#recMetodo').textContent = metodoSelecionado === 'mpesa' ? 'M-Pesa' : 'e-Mola';
    $('#recData').textContent = new Date().toLocaleString('pt-PT');
    $('#recValor').textContent = `${totalFinal.toFixed(2)} MT`;

    // Limpar a memória temporária
    localStorage.removeItem('galp_pedido_temp');

  } catch (err) {
    console.error(err);
    alert("Erro na ligação. Tente novamente.");
    window.location.href = 'pedido.html';
  }
}

// ==========================================
// 3. FINALIZAR
// ==========================================
function finalizarTudo() {
  window.location.href = 'index.html';
}