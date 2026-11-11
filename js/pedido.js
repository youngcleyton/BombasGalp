const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);

let produto = null;
let stocks = {};

document.addEventListener('DOMContentLoaded', async () => {
  await carregarStocks();
  
  // Tempo real: atualiza quando alguém muda stock
  supabaseClient.channel('stocks_cliente')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_combustiveis' }, () => {
      carregarStocks();
    })
    .subscribe();
});

async function carregarStocks() {
  const { data } = await supabaseClient.from('stock_combustiveis').select('*');
  if(!data) return;

  stocks = {};
  data.forEach(s => stocks[s.id] = s);
  
  renderProdutos();
}

function renderProdutos() {
  const div = $('#produtosList');
  if(!div) return;

  div.innerHTML = Object.values(stocks).map(s => {
    const disponivel = s.aberto && s.litros_disponiveis > 0;
    const statusTxt = !s.aberto ? 'FECHADO' : (s.litros_disponiveis > 0 ? 'DISPONÍVEL' : 'ESGOTADO');
    const statusCor = disponivel ? '#2A9D8F' : '#E30613';
    
    return `
      <div class="pd-item" 
           onclick="${disponivel ? `selecionarProduto('${s.id}', ${s.preco_litro}, this)` : ''}"
           style="${!disponivel ? 'opacity:0.5; cursor:not-allowed;' : ''}">
        <span style="font-size:30px;">${s.id === 'gasolina' ? '⛽' : '🛢️'}</span>
        <b style="text-transform:capitalize;">${s.nome}</b>
        <span>${s.preco_litro} MT/L</span>
        <span style="font-size:11px; color:${statusCor}; font-weight:bold; margin-top:5px; display:block;">${statusTxt} · ${s.litros_disponiveis.toLocaleString('pt-PT')}L</span>
      </div>
    `;
  }).join('');
}

function selecionarProduto(id, preco, el) {
  $$('.pd-item').forEach(i => i.classList.remove('selected'));
  el.classList.add('selected');
  produto = { id, nome: stocks[id].nome, preco };
  
  $('#sectionQtd').style.display = 'block';
  calcularTotal();
  window.scrollTo({ top: $('#sectionQtd').offsetTop - 50, behavior: 'smooth' });
}

function alterarQtd(val) {
  const inp = $('#inputQtd');
  let v = Number(inp.value) + val;
  if(v < 1) v = 1;
  if(v > 30) v = 30;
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
  const telValido = tel.length >= 9;

  const stock = stocks[produto?.id];
  const stockOk = stock && stock.aberto && stock.litros_disponiveis >= qtd;
  const qtdOk = (qtd > 0 && qtd <= 30);

  const sub = (produto?.preco || 0) * qtd;
  $('#txtTotal').textContent = `${sub} MT`;
  
  $('#btnConfirmar').disabled = !(produto && qtdOk && stockOk && nome && telValido);
}

function enviarPedido() {
  const qtd = Number($('#inputQtd').value);
  const nome = $('#inputNome').value.trim();
  const tel = $('#inputTelefone').value.trim();
  
  if(!stocks[produto.id].aberto) {
    alert(`O combustível ${produto.nome} está FECHADO de momento.`);
    return;
  }
  
  if(qtd > stocks[produto.id].litros_disponiveis) {
    alert(`Apenas ${stocks[produto.id].litros_disponiveis}L disponíveis.`);
    return;
  }

  localStorage.setItem('galp_pedido_temp', JSON.stringify({
    cliente: nome,
    telefone: tel,
    produto_id: produto.id,
    produto: produto.nome,
    preco: produto.preco,
    quantidade: qtd,
    subtotal: produto.preco * qtd
  }));

  window.location.href = 'checkout.html';
}