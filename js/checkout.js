const $ = s => document.querySelector(s);
let supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);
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
    alert("Erro ao gravar. Tente novamente.");
    $('#btnEnviar').textContent = "ENVIAR PELO WHATSAPP";
    $('#btnEnviar').disabled = false;
    return;
  }

  let msg = `*NOVO PEDIDO GALP*\n\n🎫 Código: #${codigo}\n👤 Cliente: ${pedidoTemp.cliente}\n📱 Tel: ${pedidoTemp.telefone}\n\n⛽ Estação: ${pedidoTemp.estacao_nome}\n⛽ Produto: ${pedidoTemp.produto}\n💧 Qtd: ${pedidoTemp.quantidade}L\n\nSubtotal: ${pedidoTemp.subtotal} MT\nTaxa: ${taxa} MT\n*TOTAL: ${totalFinal} MT*\n\nApresente o código na estação.`;

  window.open(`https://wa.me/${CONFIG.empresa.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank');
  
  localStorage.removeItem('galp_pedido_temp');
  alert(`✅ Pedido #${codigo} registado! Dirija-se à ${pedidoTemp.estacao_nome}.`);
  window.location.href = 'index.html';
}