const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);

let produtoSelecionado = null;
let estacaoSelecionada = null;
let estacoesDB = [];

// INIT
document.addEventListener('DOMContentLoaded', async () => {
  renderProdutos();
  await carregarEstacoes();
});

// 1. RENDERIZAR PRODUTOS
function renderProdutos() {
  const div = $('#produtosList');
  div.innerHTML = `
    <div class="pd-item" onclick="selecionarProduto('gasolina', ${CONFIG.precos.gasolina}, this)">
      <span style="font-size:30px;">⛽</span>
      <b>Gasolina</b>
      <span>${CONFIG.precos.gasolina} MT/L</span>
    </div>
    <div class="pd-item" onclick="selecionarProduto('diesel', ${CONFIG.precos.diesel}, this)">
      <span style="font-size:30px;">🛢️</span>
      <b>Diesel</b>
      <span>${CONFIG.precos.diesel} MT/L</span>
    </div>
  `;
}

function selecionarProduto(nome, preco, el) {
  $$('.pd-item').forEach(i => i.classList.remove('selected'));
  el.classList.add('selected');
  produtoSelecionado = { nome: nome.charAt(0).toUpperCase() + nome.slice(1), preco: preco };
  
  $('#sectionEstacoes').style.display = 'block';
  $('#sectionQtd').style.display = 'none';
  estacaoSelecionada = null;
  
  window.scrollTo({ top: $('#sectionEstacoes').offsetTop - 50, behavior: 'smooth' });
}

// 2. CARREGAR STOCK DAS ESTAÇÕES
async function carregarEstacoes() {
  const { data, error } = await supabaseClient.from('stock_estacoes').select('*');
  if(error) return console.error(error);
  
  estacoesDB = data;
  const div = $('#estacoesList');
  
  div.innerHTML = estacoesDB.map(e => {
    let statusClass = 'ok';
    let statusTxt = 'Disponível';
    let alertaTxt = '';
    
    if (e.stock_atual === 0) {
      statusClass = 'esgotado';
      statusTxt = 'Esgotado';
    } else if (e.stock_atual <= e.limite_alerta) {
      statusClass = 'alerta';
      statusTxt = 'Atenção';
      alertaTxt = `<div style="color:#E65100; font-size:12px; margin-top:5px; font-weight:700;">⚠️ Apenas ${e.stock_atual}L restantes!</div>`;
    }

    return `
      <div class="pd-estacao ${statusClass}" onclick="${e.stock_atual === 0 ? '' : `selecionarEstacao('${e.id}', this)`}">
        <span class="pd-estacao-status ${statusClass}">${statusTxt}</span>
        <b>⛽ ${e.nome}</b>
        <span>${e.endereco}</span>
        ${alertaTxt}
      </div>
    `;
  }).join('');
}

function selecionarEstacao(id, el) {
  $$('.pd-estacao').forEach(i => i.classList.remove('selected'));
  el.classList.add('selected');
  
  const est = estacoesDB.find(x => x.id === id);
  estacaoSelecionada = est;
  
  $('#sectionQtd').style.display = 'block';
  validarBotaoFinal();
  
  window.scrollTo({ top: $('#sectionQtd').offsetTop - 50, behavior: 'smooth' });
}

// 3. QUANTIDADE E VALIDAÇÃO
function alterarQtd(valor) {
  const input = $('#inputQtd');
  let atual = Number(input.value) || 0;
  let novo = atual + valor;
  if(novo < 1) novo = 1;
  if(novo > 500) novo = 500;
  input.value = novo;
  validarBotaoFinal();
}

function validarBotaoFinal() {
  const qtd = Number($('#inputQtd').value);
  const nome = $('#inputNome').value.trim();
  const tel = $('#inputTelefone').value.trim();
  
  let ok = true;
  if(!produtoSelecionado || !estacaoSelecionada || qtd < 1 || !nome || !tel) ok = false;
  
  $('#btnConfirmar').disabled = !ok;
}

// 4. ENVIAR PEDIDO
async function enviarPedido() {
  const qtd = Number($('#inputQtd').value);
  const nome = $('#inputNome').value.trim();
  const tel = $('#inputTelefone').value.trim();
  
  // Verificação de segurança final
  if(qtd > estacaoSelecionada.stock_atual) {
    alert(`Atenção: A estação só tem ${estacaoSelecionada.stock_atual}L. Reduza a quantidade.`);
    return;
  }

  const sub = produtoSelecionado.preco * qtd;
  const taxa = CONFIG.retirada.taxa;
  const total = sub + taxa;
  const codigo = 'G' + Math.floor(Math.random() * 10000).toString().padStart(4, '0');

  $('#btnConfirmar').textContent = "A processar...";
  $('#btnConfirmar').disabled = true;

  const pedido = {
    cliente: nome,
    telefone: tel,
    produto: produtoSelecionado.nome,
    quantidade: qtd,
    unidade: 'L',
    preco_unit: produtoSelecionado.preco,
    subtotal: sub,
    modo: 'retirada',
    estacao_id: estacaoSelecionada.id,
    estacao_nome: estacaoSelecionada.nome,
    taxa: taxa,
    total: total,
    codigo_retirada: codigo,
    status: 'PENDENTE'
  };

  const { error } = await supabaseClient.from('pedidos_galp').insert([pedido]);
  
  if(error) {
    alert("Erro ao gravar o pedido. Tente novamente.");
    $('#btnConfirmar').textContent = "CONFIRMAR PEDIDO";
    $('#btnConfirmar').disabled = false;
    return;
  }

  // WhatsApp
  let msg = `*NOVO PEDIDO - GALP*\n\n`;
  msg += `🎫 *Código:* #${codigo}\n`;
  msg += `👤 *Cliente:* ${nome}\n📱 *Telefone:* ${tel}\n`;
  msg += `⛽ *Estação:* ${estacaoSelecionada.nome}\n`;
  msg += `⛽ *Produto:* ${produtoSelecionado.nome}\n`;
  msg += `💧 *Quantidade:* ${qtd}L\n`;
  msg += `Subtotal: ${sub} MT\nTaxa: ${taxa} MT\n`;
  msg += `💰 *TOTAL:* ${total} MT\n\n`;
  msg += `Apresente o código #${codigo} na estação.`;

  window.open(`https://wa.me/${CONFIG.empresa.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank');
  
  alert(`✅ Pedido #${codigo} registado! Dirija-se à ${estacaoSelecionada.nome}.`);
  window.location.href = 'index.html';
}