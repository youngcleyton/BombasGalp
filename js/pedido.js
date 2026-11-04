const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
let supabaseClient = null;
let produto = null;
let estacao = null;
let estacoesDB = [];

document.addEventListener('DOMContentLoaded', async () => {
  if(window.supabase) {
    supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);
  }
  renderProdutos();
  await carregarEstacoes();
});

function renderProdutos() {
  $('#produtosList').innerHTML = `
    <div class="pd-item" onclick="selecionarProduto('Gasolina', ${CONFIG.precos.gasolina}, this)">
      <span style="font-size:30px;">⛽</span>
      <b>Gasolina</b>
      <span>${CONFIG.precos.gasolina} MT/L</span>
    </div>
    <div class="pd-item" onclick="selecionarProduto('Diesel', ${CONFIG.precos.diesel}, this)">
      <span style="font-size:30px;">🛢️</span>
      <b>Diesel</b>
      <span>${CONFIG.precos.diesel} MT/L</span>
    </div>
  `;
}

function selecionarProduto(nome, preco, el) {
  $$('.pd-item').forEach(i => i.classList.remove('selected'));
  el.classList.add('selected');
  produto = { nome, preco };
  $('#sectionEstacoes').style.display = 'block';
  $('#sectionQtd').style.display = 'none';
  window.scrollTo({ top: $('#sectionEstacoes').offsetTop - 50, behavior: 'smooth' });
}

async function carregarEstacoes() {
  if(!supabaseClient) return;
  const { data } = await supabaseClient.from('stock_estacoes').select('*');
  if(!data) return;
  estacoesDB = data;

  $('#estacoesList').innerHTML = data.map(e => {
    let statusClass = 'ok';
    let statusTxt = 'Disponível';
    let alertaTxt = '';
    
    if (e.stock_atual <= 0) {
      statusClass = 'esgotado'; 
      statusTxt = 'Esgotado';
    } else if (e.stock_atual <= 500) {
      statusClass = 'alerta';   
      statusTxt = 'Atenção';
      alertaTxt = `<div style="color:#E65100; font-size:12px; margin-top:5px; font-weight:700;">⚠️ Apenas ${e.stock_atual}L restantes!</div>`;
    }

    let click = e.stock_atual <= 0 ? '' : `onclick="selecionarEstacao('${e.id}', this)"`;

    return `
      <div class="pd-estacao ${statusClass}" ${click}>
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
  estacao = estacoesDB.find(e => e.id === id);
  $('#sectionQtd').style.display = 'block';
  calcularTotal();
  window.scrollTo({ top: $('#sectionQtd').offsetTop - 50, behavior: 'smooth' });
}

function alterarQtd(val) {
  const inp = $('#inputQtd');
  let v = Number(inp.value) + val;
  if(v < 1) v = 1;
  if(v > 20) v = 20; // Limite de 20L
  inp.value = v;
  calcularTotal();
}

function setQtd(val) {
  $('#inputQtd').value = val;
  calcularTotal();
}

function calcularTotal() {
  const qtd = Number($('#inputQtd').value) || 0;
  const nome = $('#inputNome').value.trim();
  const tel = $('#inputTelefone').value.trim();
  
  // Validação do Telemóvel (9 dígitos)
  const telValido = tel.length >= 9;

  const sub = (produto?.preco || 0) * qtd;
  $('#txtTotal').textContent = `${sub} MT`;
  
  $('#btnConfirmar').disabled = !(produto && estacao && qtd > 0 && qtd <= 20 && nome && telValido);
}

function enviarPedido() {
  const qtd = Number($('#inputQtd').value);
  const nome = $('#inputNome').value.trim();
  const tel = $('#inputTelefone').value.trim();
  
  if(qtd > estacao.stock_atual) {
    alert(`Atenção: A estação só tem ${estacao.stock_atual}L. Reduza a quantidade.`);
    return;
  }

  // Guardar os dados para o Checkout
  localStorage.setItem('galp_pedido_temp', JSON.stringify({
    cliente: nome,
    telefone: tel,
    produto: produto.nome,
    preco: produto.preco,
    quantidade: qtd,
    estacao_id: estacao.id,
    estacao_nome: estacao.nome,
    subtotal: produto.preco * qtd
  }));

  window.location.href = 'checkout.html';
}