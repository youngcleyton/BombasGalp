const $ = s => document.querySelector(s);
const supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);
let pedidoTemp = JSON.parse(localStorage.getItem('galp_pedido_temp'));

if(!pedidoTemp) {
  alert('Nenhum pedido em curso.');
  window.location.href = 'pedido.html';
}

const taxa = CONFIG.retirada.taxa;
const totalFinal = pedidoTemp.subtotal + taxa;

document.addEventListener('DOMContentLoaded', () => {
  $('#resNome').textContent = pedidoTemp.cliente;
  $('#resEstacao').textContent = pedidoTemp.estacao_nome || 'GALP Quelimane';
  $('#resProduto').textContent = pedidoTemp.produto;
  $('#resQtd').textContent = `${pedidoTemp.quantidade}L`;
  $('#resTotal').textContent = `${totalFinal.toFixed(2)} MT`;
});

let metodoSelecionado = null;
function selecionarPagamento(metodo, el) {
  document.querySelectorAll('.pd-item').forEach(i => i.classList.remove('selected'));
  el.classList.add('selected');
  metodoSelecionado = metodo;
  $('#campoNumero').style.display = 'block';
  validarPagamento();
}
function validarPagamento() {
  const tel = $('#inputTelPagamento').value.trim();
  $('#btnPagar').disabled = !(metodoSelecionado && tel.length >= 9);
}

async function processarPagamento() {
  $('#telaCheckout').style.display = 'none';
  $('#telaProcessando').style.display = 'block';

  try {
    // 1. RESERVAR STOCK via RPC (transação segura)
    const codigo = 'G' + Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    
    const { error: stockErr } = await supabaseClient.rpc('reservar_stock_online', { 
      comb: pedidoTemp.produto_id, 
      qtd: pedidoTemp.quantidade, 
      resp: pedidoTemp.cliente, 
      detalhe_pedido: `Pedido #${codigo}` 
    });

    if (stockErr) {
      alert(`❌ ${stockErr.message}`);
      window.location.href = 'pedido.html';
      return;
    }

    // 2. SIMULAR PAGAMENTO (3s)
    await new Promise(r => setTimeout(r, 3000));

    // 3. CRIAR PEDIDO
    const pedido = {
      cliente: pedidoTemp.cliente,
      telefone: pedidoTemp.telefone,
      produto: pedidoTemp.produto,
      quantidade: pedidoTemp.quantidade,
      unidade: 'L',
      preco_unit: pedidoTemp.preco,
      subtotal: pedidoTemp.subtotal,
      modo: 'retirada',
      estacao_nome: 'GALP Quelimane',
      taxa: taxa,
      total: totalFinal,
      codigo_retirada: codigo,
      status: 'PENDENTE'
    };
    await supabaseClient.from('pedidos_galp').insert([pedido]);

    // 4. MOSTRAR COMPROVANTE
    $('#telaProcessando').style.display = 'none';
    $('#telaSucesso').style.display = 'block';
    $('#recCodigo').textContent = `#${codigo}`;
    $('#recCliente').textContent = pedidoTemp.cliente;
    $('#recMetodo').textContent = metodoSelecionado === 'mpesa' ? 'M-Pesa' : 'e-Mola';
    $('#recData').textContent = new Date().toLocaleString('pt-PT');
    $('#recValor').textContent = `${totalFinal.toFixed(2)} MT`;

    localStorage.removeItem('galp_pedido_temp');
  } catch (err) {
    alert("Erro na ligação: " + err.message);
    window.location.href = 'pedido.html';
  }
}

function finalizarTudo() {
  window.location.href = 'index.html';
}