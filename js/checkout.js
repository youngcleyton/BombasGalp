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
  $('#resTelefone').textContent = pedidoTemp.telefone;
  $('#resEstacao').textContent = pedidoTemp.estacao_nome;
  $('#resProduto').textContent = pedidoTemp.produto;
  $('#resQtd').textContent = `${pedidoTemp.quantidade}L`;
  $('#resSub').textContent = `${pedidoTemp.subtotal} MT`;
  $('#resTotal').textContent = `${totalFinal} MT`;
});

async function confirmarPedido() {
  const codigo = 'G' + Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  $('#btnEnviar').textContent = "A PROCESSAR...";
  $('#btnEnviar').disabled = true;

  // 1. VERIFICAR SE AINDA HÁ STOCK NO MOMENTO DO CLIQUE
  const { data: estacaoAtual } = await supabaseClient
    .from('stock_estacoes')
    .select('stock_atual')
    .eq('id', pedidoTemp.estacao_id)
    .single();

  if (!estacaoAtual || estacaoAtual.stock_atual < pedidoTemp.quantidade) {
    alert(`Lamentamos, mas a estação não tem stock suficiente neste momento. Por favor, escolha outra estação ou quantidade.`);
    $('#btnEnviar').textContent = "ENVIAR PELO WHATSAPP";
    $('#btnEnviar').disabled = false;
    return;
  }

  // 2. CRIAR O PEDIDO NO BANCO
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

  const { error: erroPedido } = await supabaseClient.from('pedidos_galp').insert([pedido]);
  
  if(erroPedido) {
    alert("Erro ao gravar o pedido. Tente novamente.");
    $('#btnEnviar').textContent = "ENVIAR PELO WHATSAPP";
    $('#btnEnviar').disabled = false;
    return;
  }

  // 3. DESCONTAR O STOCK (RESERVA)
  const novoStock = Math.max(0, estacaoAtual.stock_atual - pedidoTemp.quantidade);
  await supabaseClient.from('stock_estacoes').update({ stock_atual: novoStock }).eq('id', pedidoTemp.estacao_id);

  // 4. ABRIR WHATSAPP
  let msg = `*NOVO PEDIDO GALP*\n\n🎫 Código: #${codigo}\n👤 Cliente: ${pedidoTemp.cliente}\n📱 Tel: ${pedidoTemp.telefone}\n\n⛽ Estação: ${pedidoTemp.estacao_nome}\n⛽ Produto: ${pedidoTemp.produto}\n💧 Qtd: ${pedidoTemp.quantidade}L\n\nSubtotal: ${pedidoTemp.subtotal} MT\nTaxa: ${taxa} MT\n*TOTAL: ${totalFinal} MT*\n\nApresente o código na estação.`;

  window.open(`https://wa.me/${CONFIG.empresa.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank');
  
  localStorage.removeItem('galp_pedido_temp');
  alert(`✅ Pedido #${codigo} registado! O stock foi reservado.\n\nDirija-se à ${pedidoTemp.estacao_nome}.`);
  window.location.href = 'index.html';
}